// SPDX-License-Identifier: AGPL-3.0-or-later
// B-07 : lire la page de commande ne modifie rien (GET, HEAD) ; la vérification d'un paiement en attente se fait en POST,
// refusée hors de notre origine et limitée à 150 par commande sur 10 minutes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { e, fakeFetch, formBody, http, json, resetData, seedEvent, type Call } from './helpers';

const env = e as unknown as Record<string, unknown>;
const saved = { ...env };

const count = async (sql: string, ...b: unknown[]) => (await e.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;
const latestOrder = () => e.DB.prepare('SELECT id, token, status FROM orders ORDER BY id DESC').first<{ id: number; token: string; status: string }>();
const statusOf = async (id: number) => (await e.DB.prepare('SELECT status FROM orders WHERE id = ?1').bind(id).first<{ status: string }>())!.status;

/** Faux Mollie : création de paiement, puis lecture avec le statut que le test choisit. Renvoie les appels enregistrés. */
function mollieAt(status: () => string) {
  let seq = 0;
  const f = fakeFetch((c: Call) => {
    if (c.method === 'POST' && c.url.endsWith('/payments')) {
      const id = `tr_b7_${++seq}`;
      return json({ id, status: 'open', _links: { checkout: { href: `https://www.mollie.com/checkout/select-method/${id}` } } }, 201);
    }
    const m = /\/payments\/(tr_[A-Za-z0-9_]+)/.exec(c.url);
    if (c.method === 'GET' && m) return json({ id: m[1], status: status(), amount: { currency: 'EUR', value: '30.00' } });
    return json({ status: 404, title: 'Not Found' }, 404);
  });
  vi.stubGlobal('fetch', f.fn);
  return f.calls;
}

/** Une commande en attente chez Mollie, créée par le vrai parcours d'achat. */
async function pendingOrder() {
  const s = await seedEvent();
  const res = await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
  expect(res.status).toBe(303);
  return (await latestOrder())!;
}

beforeEach(async () => {
  await resetData();
  env.PAYMENT_PROVIDER = 'mollie';
  env.MOLLIE_API_KEY = 'test_b7_return';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of ['PAYMENT_PROVIDER', 'MOLLIE_API_KEY']) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

describe('B-07 : lire la page de commande ne change rien', () => {
  it('GET et HEAD n’appellent jamais le prestataire, même si le paiement est déjà réglé', async () => {
    const calls = mollieAt(() => 'paid');
    const o = await pendingOrder();
    const before = calls.length;
    expect((await http(`/o/${o.token}`)).status).toBe(200);
    expect((await http(`/o/${o.token}`, { method: 'HEAD' })).status).toBe(200);
    expect(calls.length).toBe(before);
    expect(await statusOf(o.id)).toBe('pending');
    expect(await count('SELECT COUNT(*) AS n FROM tickets')).toBe(0);
  });

  it('la page en attente porte le bouton de vérification et le rafraîchissement en POST, sans compter la vue', async () => {
    mollieAt(() => 'open');
    const o = await pendingOrder();
    const html = await (await http(`/o/${o.token}`)).text();
    expect(html).toContain(`data-verify-url="/o/${o.token}/verify"`);
    expect(html).toContain('data-refresh="5"');
    expect(html).toContain(`action="/o/${o.token}/verify"`);
    expect(html).toContain('Vérifier mon paiement');
    expect(html).not.toContain('/px.gif?p=order'); // une commande en attente se rafraîchit : pas de vue comptée
  });
});

describe('vérification en POST', () => {
  it('réglée chez Mollie : commande payée, billets émis, redirection 303 vers la page', async () => {
    mollieAt(() => 'paid');
    const o = await pendingOrder();
    const res = await http(`/o/${o.token}/verify`, { method: 'POST' });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/o/${o.token}`);
    expect(await statusOf(o.id)).toBe('paid');
    expect(await count('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1', o.id)).toBe(2);
    const page = await (await http(`/o/${o.token}`)).text();
    expect(page).toContain('t’es dedans');
    expect(page).toContain('src="/px.gif?p=order"'); // page de commande réglée : comptée, sans jeton dans l’adresse du pixel
  });

  it('toujours ouverte chez Mollie : rien ne change', async () => {
    mollieAt(() => 'open');
    const o = await pendingOrder();
    expect((await http(`/o/${o.token}/verify`, { method: 'POST' })).status).toBe(303);
    expect(await statusOf(o.id)).toBe('pending');
  });

  it('expirée chez Mollie : la commande passe expirée, aucun billet', async () => {
    mollieAt(() => 'expired');
    const o = await pendingOrder();
    expect((await http(`/o/${o.token}/verify`, { method: 'POST' })).status).toBe(303);
    expect(await statusOf(o.id)).toBe('expired');
    expect(await count('SELECT COUNT(*) AS n FROM tickets')).toBe(0);
  });

  it('origine étrangère : refusée (403), Mollie n’est pas interrogé', async () => {
    const calls = mollieAt(() => 'paid');
    const o = await pendingOrder();
    const before = calls.length;
    const res = await http(`/o/${o.token}/verify`, { method: 'POST', headers: { Origin: 'https://autre-site.test' } });
    expect(res.status).toBe(403);
    expect(calls.length).toBe(before);
    expect(await statusOf(o.id)).toBe('pending');
  });

  it('jeton inconnu : 404, rien n’est interrogé', async () => {
    const calls = mollieAt(() => 'paid');
    const before = calls.length;
    expect((await http(`/o/${'a'.repeat(32)}/verify`, { method: 'POST' })).status).toBe(404);
    expect(calls.length).toBe(before);
  });

  it('limite : 150 vérifications par commande, au-delà Mollie n’est plus interrogé', async () => {
    const calls = mollieAt(() => 'open');
    const o = await pendingOrder();
    const lookups = () => calls.filter((c) => c.method === 'GET').length;
    for (let i = 0; i < 150; i++) expect((await http(`/o/${o.token}/verify`, { method: 'POST' })).status).toBe(303);
    expect(lookups()).toBe(150);
    expect((await http(`/o/${o.token}/verify`, { method: 'POST' })).status).toBe(303);
    expect(lookups()).toBe(150);
  }, 60_000);

  it('prestataire en panne : redirection, commande inchangée, cause journalisée sans jeton', async () => {
    mollieAt(() => 'open');
    const o = await pendingOrder();
    vi.stubGlobal('fetch', async () => json({ status: 500, title: 'Internal Server Error' }, 500));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await http(`/o/${o.token}/verify`, { method: 'POST' })).status).toBe(303);
    expect(await statusOf(o.id)).toBe('pending');
    const printed = errors.mock.calls.flat().join(' ');
    expect(printed).toContain('payment verification failed');
    expect(printed).not.toContain(o.token);
  });
});
