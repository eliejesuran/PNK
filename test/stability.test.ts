// SPDX-License-Identifier: AGPL-3.0-or-later
// Tests de stabilité : rafales simultanées, requêtes mal formées en série, tâches planifiées en parallèle.
// Ils ne remplacent pas un test de charge sur une vraie adresse (voir scripts/stress.mjs), mais ils attrapent les
// régressions qui font répondre 500 ou qui laissent un invariant se casser sous concurrence.
import { exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { runScheduled } from '../src/index';
import type { OrderRow } from '../src/services/types';
import { fulfillOrder } from '../src/services/orders';
import { e, formBody, http, resetData, seedEvent } from './helpers';

const env = e as unknown as Record<string, string | undefined>;
const worker = () => (exports as unknown as { default: { fetch(r: Request): Promise<Response> } }).default;
const count = async (sql: string, ...b: unknown[]) => (await e.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

/** Générateur pseudo-aléatoire déterministe (mulberry32) : un échec se rejoue avec la même graine. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 _-.,;:!?&=%+/\\"\'<>[]{}()éèàçüß’«»€日本🙂';

async function lastOrder(): Promise<OrderRow> {
  return (await e.DB.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 1').first<OrderRow>())!;
}

beforeEach(async () => {
  await resetData();
  env.DEV_USER_EMAIL = 'owner@swamp.test';
});

describe('rafales simultanées', () => {
  it('60 commandes en même temps pour 9 places : jamais de survente, une réservation par place', async () => {
    const s = await seedEvent({ standardQuota: 9, capacity: 500 });
    const responses = await Promise.all(
      Array.from({ length: 60 }, () => http(`/e/${s.slug}/checkout`, { form: formBody(s, { [`qty_${s.standardId}`]: '1' }) })),
    );
    for (const r of responses) expect([303, 409]).toContain(r.status);
    const taken = await count("SELECT COALESCE(SUM(oi.qty), 0) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status IN ('pending', 'paid')");
    expect(taken).toBeLessThanOrEqual(9);
    expect(taken).toBe(responses.filter((r) => r.status === 303).length);
  });

  it('50 scans simultanés du même billet : un seul « ok », les autres « déjà entré »', async () => {
    const s = await seedEvent({ standardQuota: 10 });
    await http('/admin/door', { form: { type_id: String(s.standardId), qty: '1', mode: 'guest', name: 'Zoé' } });
    const code = (await e.DB.prepare('SELECT code FROM tickets ORDER BY id DESC LIMIT 1').first<{ code: string }>())!.code;
    const results = await Promise.all(
      Array.from({ length: 50 }, () => http('/api/scan', { json: { code, eventId: s.eventId } }).then((r) => r.json() as Promise<{ result: string }>)),
    );
    expect(results.filter((r) => r.result === 'ok')).toHaveLength(1);
    expect(results.every((r) => r.result === 'ok' || r.result === 'already')).toBe(true);
  });

  it('20 validations simultanées d’une même commande : une seule entrée en facture, billets émis une fois', async () => {
    const s = await seedEvent({ standardQuota: 50 });
    const r = await http(`/e/${s.slug}/checkout`, { form: formBody(s, { [`qty_${s.standardId}`]: '2' }) });
    expect(r.status).toBe(303);
    const order = await lastOrder();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => fulfillOrder(e, order.id, { baseUrl: 'http://localhost', providerPaymentId: `mockpay_${order.id}` })),
    );
    expect(results.filter((x) => x.kind === 'paid' && x.justPaid)).toHaveLength(1);
    expect((await lastOrder()).status).toBe('paid');
    expect(await count('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1', order.id)).toBe(2);
    expect(await count('SELECT COUNT(*) AS n FROM orders WHERE invoice_seq IS NOT NULL')).toBe(1);
  });

  it('5 passages simultanés des tâches planifiées : pas d’erreur, numérotation des factures sans trou', async () => {
    const s = await seedEvent({ standardQuota: 50 });
    for (let i = 0; i < 3; i++) {
      await http(`/e/${s.slug}/checkout`, { form: formBody(s, { [`qty_${s.standardId}`]: '1' }) });
      const order = await lastOrder();
      await fulfillOrder(e, order.id, { baseUrl: 'http://localhost', providerPaymentId: `mockpay_${order.id}` });
    }
    await Promise.all(Array.from({ length: 5 }, () => runScheduled(e)));
    const seqs = (await e.DB.prepare('SELECT invoice_seq AS s FROM orders WHERE invoice_seq IS NOT NULL ORDER BY invoice_seq').all<{ s: number }>()).results.map((r) => r.s);
    expect(seqs).toEqual([1, 2, 3]);
  });
});

describe('requêtes mal formées', () => {
  it('400 requêtes aléatoires sur toutes les routes : jamais de 500, jamais de trace d’erreur dans la page', async () => {
    const r = rng(20261207);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
    const text = (max: number) => Array.from({ length: Math.floor(r() * max) }, () => pick([...ALPHABET])).join('');
    const paths = [
      '/', '/cgu', '/cgu?lang=en', '/e/x', '/e/x/checkout', '/o/abc', '/o/abc/cancel', '/o/abc/invoice', '/q/abc.png',
      '/pay/mock/abc', '/admin', '/admin/settings', '/admin/events', '/admin/orders', '/admin/door', '/admin/staff',
      '/admin/audit', '/scan', '/api/scan', '/api/scan/stats', '/webhooks/mollie', '/webhooks/stripe', '/healthz',
      '/assets/swamp.css', '/nope',
    ];
    const methods = ['GET', 'POST', 'HEAD', 'PUT', 'DELETE'];
    let failures = 0;
    for (let i = 0; i < 400; i++) {
      const method = pick(methods);
      const path = pick(paths) + (r() < 0.4 ? `?lang=${pick(['fr', 'en', 'nl', 'de', '', text(12)])}&x=${encodeURIComponent(text(20))}` : '');
      const headers: Record<string, string> = { 'Accept-Language': pick(['fr', 'nl-BE,nl;q=0.9', 'xx;q=abc', ';;', '']), Cookie: `swamp_lang=${pick(['en', 'zz', '%%%', ''])}` };
      let body: string | undefined;
      if (method === 'POST' || method === 'PUT') {
        const kind = r();
        if (kind < 0.4) {
          headers['Content-Type'] = 'application/x-www-form-urlencoded';
          body = new URLSearchParams(Array.from({ length: Math.floor(r() * 8) }, () => [text(12), text(300)] as [string, string])).toString();
        } else if (kind < 0.7) {
          headers['Content-Type'] = 'application/json';
          body = pick(['{"code":', '{"code":123,"eventId":"x"}', '[]', 'null', `{"code":"${text(40)}","eventId":${Math.floor(r() * 5)}}`, '']);
        } else {
          headers['Content-Type'] = pick(['text/plain', 'multipart/form-data; boundary=zz', 'application/octet-stream']);
          body = text(200);
        }
      }
      const res = await http(path, { method, headers, body });
      // 503 = service non configuré (ex. Mollie sans clé en test) : attendu. Seul le 500 signale une panne.
      if (res.status === 500) {
        failures++;
        console.error('500 sur', method, path, headers['Content-Type'], JSON.stringify(body ?? '').slice(0, 300));
      }
      if (res.headers.get('content-type')?.includes('text/html')) {
        const html = await res.text();
        expect(html, `${method} ${path} : trace visible`).not.toMatch(/\bat \S+ \(|Error: |stack/);
      }
    }
    expect(failures).toBe(0);
  });

  it('corps énormes, octets non UTF-8, JSON cassé : refus propre, jamais de 500', async () => {
    const huge = await http('/e/x/checkout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `name=${'x'.repeat(2_000_000)}` });
    expect(huge.status).toBeLessThan(500);
    const bytes = await http('/e/x/checkout', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new Uint8Array([0xff, 0xfe, 0x00, 0x41, 0xc3]) });
    expect(bytes.status).toBeLessThan(500);
    const json = await http('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"broken":' });
    expect(json.status).toBe(400);
  });

  it('en-têtes hostiles : langue illisible, cookie cassé, origine étrangère refusée', async () => {
    const res = await http('/', { headers: { 'Accept-Language': 'xx;q=0.9, ;;;, en;q=abc', Cookie: 'swamp_lang=%%%; x=1' } });
    expect(res.status).toBe(200);
    const bad = await http('/admin/settings', { form: {}, headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
  });
});

describe('charge simulée', () => {
  it('200 lectures simultanées (accueil, concert, conditions) : toutes en 200', async () => {
    await seedEvent({ slug: 'charge' });
    const urls = Array.from({ length: 200 }, (_, i) => ['/', '/e/charge', '/cgu'][i % 3]!);
    const statuses = await Promise.all(urls.map((u) => http(u).then((r) => r.status)));
    expect(statuses.filter((s) => s !== 200)).toEqual([]);
  });
});
