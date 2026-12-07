// SPDX-License-Identifier: AGPL-3.0-or-later
// Durcissement : secret d'anti-abus obligatoire en production (B-03) et journaux sans donnée personnelle (B-04).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { envGaps } from '../src/lib/auth';
import { ipHash, MissingSecretError } from '../src/lib/security';
import { redactForLog } from '../src/lib/text';
import { deliver, flushOutbox, queueMail } from '../src/services/mail';
import type { Env } from '../src/env';
import { e, formBody, http, json, resetData, seedEvent } from './helpers';

const env = e as unknown as Record<string, unknown>;
const count = async (sql: string, ...b: unknown[]) => (await e.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;
const req = (ip = '203.0.113.7') => new Request('http://localhost/', { headers: { 'cf-connecting-ip': ip } });

const saved = { ...env };
beforeEach(async () => {
  await resetData();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const k of ['ENVIRONMENT', 'HASH_SECRET', 'PAYMENT_PROVIDER', 'MOLLIE_API_KEY', 'MAIL_DRIVER', 'RESEND_API_KEY', 'MAIL_FROM']) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

describe('B-03 : secret d’anti-abus (HASH_SECRET)', () => {
  it('en production sans secret : on refuse de hacher l’adresse IP (pas de sel public)', async () => {
    env.ENVIRONMENT = 'production';
    delete env.HASH_SECRET;
    await expect(ipHash(e as unknown as Env, req())).rejects.toBeInstanceOf(MissingSecretError);
  });

  it('en développement sans secret : empreinte locale, stable pour une même adresse', async () => {
    env.ENVIRONMENT = 'development';
    delete env.HASH_SECRET;
    const a = await ipHash(e as unknown as Env, req());
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await ipHash(e as unknown as Env, req())).toBe(a);
    expect(await ipHash(e as unknown as Env, req('198.51.100.9'))).not.toBe(a);
  });

  it('avec secret : empreinte dépendante du secret', async () => {
    env.ENVIRONMENT = 'production';
    env.HASH_SECRET = 'secret-un-test-long-et-aleatoire';
    const a = await ipHash(e as unknown as Env, req());
    env.HASH_SECRET = 'secret-deux-test-long-et-aleatoire';
    expect(await ipHash(e as unknown as Env, req())).not.toBe(a);
  });

  it('achat en production sans secret : refusé (503), aucune commande, cause journalisée sans donnée personnelle', async () => {
    const s = await seedEvent();
    env.ENVIRONMENT = 'production';
    env.PAYMENT_PROVIDER = 'mollie';
    env.MOLLIE_API_KEY = 'test_hardening';
    delete env.HASH_SECRET;
    const fetchSpy = vi.fn(async () => json({}, 500));
    vi.stubGlobal('fetch', fetchSpy);
    const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
    expect(res.status).toBe(503);
    expect(logs.mock.calls.flat().join(' ')).toContain('HASH_SECRET');
    expect(await count('SELECT COUNT(*) AS n FROM orders')).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('même achat avec le secret posé : accepté et redirigé vers Mollie', async () => {
    const s = await seedEvent();
    env.ENVIRONMENT = 'production';
    env.PAYMENT_PROVIDER = 'mollie';
    env.MOLLIE_API_KEY = 'test_hardening';
    env.HASH_SECRET = 'secret-un-test-long-et-aleatoire';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ id: 'tr_hs1', status: 'open', _links: { checkout: { href: 'https://www.mollie.com/checkout/select-method/hs1' } } }, 201)),
    );
    const res = await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://www.mollie.com/checkout/select-method/hs1');
  });

  it('le tableau de bord signale le secret manquant en production', () => {
    const gaps = envGaps({ ...(e as unknown as Env), ENVIRONMENT: 'production', HASH_SECRET: undefined, PAYMENT_PROVIDER: 'mollie', MOLLIE_API_KEY: 'live_x' });
    expect(gaps).toContain('HASH_SECRET (anti-abus)');
  });
});

describe('B-04 : journaux sans adresse email ni jeton de commande', () => {
  it('redactForLog retire les adresses et les jetons de commande, garde le reste', () => {
    const token = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    const out = redactForLog(`échec pour jean.dupont@example.com sur /o/${token}/invoice (commande 42)`);
    expect(out).not.toContain('@');
    expect(out).not.toContain(token);
    expect(out).toContain('/o/[jeton]/invoice');
    expect(out).toContain('(commande 42)');
    expect(redactForLog('/e/les-sales-gosses?lang=fr')).toBe('/e/les-sales-gosses?lang=fr');
  });

  it('le pilote d’envoi journalise le sujet, jamais l’adresse du destinataire', async () => {
    env.MAIL_DRIVER = 'log';
    env.MAIL_FROM = 'The Swamp <billets@swamp.test>';
    const id = await queueMail(e.DB, { to: 'jean.dupont@example.com', orderId: null, subject: 'Tes billets', html: '<p>x</p>', text: 'x' });
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await flushOutbox(e as unknown as Env, new Date(Date.now() + 3_600_000).toISOString())).toBe(1);
    const printed = logs.mock.calls.flat().join(' ');
    expect(printed).toContain('Tes billets');
    expect(printed).not.toContain('@');
    expect(printed).not.toContain('jean.dupont');
    expect(id).toBeGreaterThan(0);
  });

  it('une erreur d’envoi qui cite une adresse est journalisée sans elle', async () => {
    env.MAIL_DRIVER = 'resend';
    env.RESEND_API_KEY = 're_test_hardening';
    env.MAIL_FROM = 'The Swamp <billets@swamp.test>';
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Invalid recipient jean.dupont@example.com', { status: 422 })));
    const id = await queueMail(e.DB, { to: 'jean.dupont@example.com', orderId: null, subject: 'Tes billets', html: '<p>x</p>', text: 'x' });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await deliver(e as unknown as Env, id)).toBe(false);
    const printed = errors.mock.calls.flat().join(' ');
    expect(printed).toContain('mail delivery failed');
    expect(printed).not.toContain('@');
    expect(printed).not.toContain('jean.dupont');
  });
});
