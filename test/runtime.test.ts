// SPDX-License-Identifier: AGPL-3.0-or-later
// Contraintes du vrai runtime Cloudflare que les faux `fetch` ordinaires des tests ne voient pas.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MollieProvider } from '../src/services/payments/mollie';
import { StripeProvider } from '../src/services/payments/stripe';
import { e, formBody, http, json, locationOf, resetData, seedEvent } from './helpers';

const env = e as unknown as Record<string, unknown>;
const saved = { ...env };

/** Comme sur Cloudflare : appeler `fetch` avec un autre `this` que le global lève « Illegal invocation ». */
function strictFetch(handler: (url: string) => Response) {
  return async function (this: unknown, input: RequestInfo | URL): Promise<Response> {
    if (this !== undefined && this !== globalThis) {
      throw new TypeError('Illegal invocation: function called with incorrect `this` reference.');
    }
    return handler(String(input));
  };
}

const mollie = () => json({ id: 'tr_strict1', status: 'open', _links: { checkout: { href: 'https://www.mollie.com/checkout/select-method/x' } } }, 201);
const stripe = () => json({ id: 'cs_strict', url: 'https://checkout.stripe.com/c/pay/cs_strict' });

beforeEach(async () => {
  await resetData();
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of ['PAYMENT_PROVIDER', 'MOLLIE_API_KEY', 'STRIPE_SECRET_KEY']) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

describe('appels HTTP sortants dans le runtime Workers (régression « Illegal invocation »)', () => {
  const args = { orderId: 1, token: 'T'.repeat(32), email: 'a@b.co', lang: 'fr' as const, lines: [{ name: 'x', qty: 1, unitCents: 1500 }], currency: 'EUR', baseUrl: 'https://x.example', expiresAtUnix: 0, description: 'd' };

  it('Mollie et Stripe appellent fetch sans détourner son `this`', async () => {
    vi.stubGlobal('fetch', strictFetch(mollie));
    await expect(new MollieProvider('test_k').createCheckout(args)).resolves.toMatchObject({ sessionId: 'tr_strict1' });
    vi.stubGlobal('fetch', strictFetch(stripe));
    await expect(new StripeProvider('sk_test_k').createCheckout(args)).resolves.toMatchObject({ sessionId: 'cs_strict' });
  });

  it('un achat complet via le site redirige bien vers le prestataire (cas qui échouait en production)', async () => {
    env.PAYMENT_PROVIDER = 'mollie';
    env.MOLLIE_API_KEY = 'test_k';
    vi.stubGlobal('fetch', strictFetch(mollie));
    const s = await seedEvent();
    const res = await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
    expect(res.status).toBe(303);
    expect(locationOf(res)).toBe('https://www.mollie.com/checkout/select-method/x');
  });
});

describe('échec de paiement : la raison est visible au back-office', () => {
  it('enregistrée sur la commande, affichée au tableau de bord et sur la fiche, puis retirée après un succès', async () => {
    env.PAYMENT_PROVIDER = 'mollie';
    env.MOLLIE_API_KEY = 'test_secretkey';
    let ok = false;
    vi.stubGlobal('fetch', strictFetch(() => (ok ? mollie() : json({ status: 401, title: 'Unauthorized Request', detail: 'Missing authentication, or failed to authenticate' }, 401))));
    const s = await seedEvent();
    expect((await http(`/e/${s.slug}/checkout`, { form: formBody(s) })).status).toBe(503);
    const o = (await e.DB.prepare('SELECT id, status, provider_error FROM orders').first<{ id: number; status: string; provider_error: string }>())!;
    expect(o.status).toBe('cancelled');
    expect(o.provider_error).toContain('failed to authenticate');
    expect(o.provider_error).not.toContain('test_secretkey');
    expect(await (await http('/admin')).text()).toContain('Dernier échec de paiement');
    expect(await (await http(`/admin/orders/${o.id}`)).text()).toContain('failed to authenticate');
    // la page publique ne divulgue rien
    const pub = await (await http(`/e/${s.slug}/checkout`, { form: formBody(s) })).text();
    expect(pub).not.toContain('authenticate');
    // un paiement réussi ensuite fait disparaître le bandeau
    ok = true;
    await e.DB.prepare("UPDATE orders SET created_at = '2000-01-01T00:00:00.000Z'").run();
    await http('/admin/door', { form: { type_id: String(s.standardId), qty: '1', mode: 'guest' } });
    expect(await (await http('/admin')).text()).not.toContain('Dernier échec de paiement');
  });

  it('sans clé : la raison le dit', async () => {
    env.PAYMENT_PROVIDER = 'mollie';
    delete env.MOLLIE_API_KEY;
    const s = await seedEvent();
    await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
    expect((await e.DB.prepare('SELECT provider_error FROM orders').first<{ provider_error: string }>())!.provider_error).toContain('Paiement non configuré');
  });
});

describe('site public séparé du back-office (sans nom de domaine)', () => {
  afterEach(() => {
    delete env.SITE_ROLE;
  });

  it('rôle « public » : le back-office n’existe pas (404), le public et les notifications fonctionnent', async () => {
    const s = await seedEvent();
    env.SITE_ROLE = 'public';
    for (const path of ['/admin', '/admin/', '/admin/settings', '/admin/export/orders.csv', '/scan', '/api/scan/stats?event=1']) {
      const r = await http(path);
      expect(r.status, path).toBe(404);
      expect(await r.text(), path).not.toContain('Tableau de bord');
    }
    expect((await http('/api/scan', { json: { code: 'x', eventId: 1 } })).status).toBe(404);
    expect((await http('/admin/door', { form: { type_id: String(s.standardId), qty: '5', mode: 'guest' } })).status).toBe(404);
    expect((await e.DB.prepare('SELECT COUNT(*) AS n FROM orders').first<{ n: number }>())!.n).toBe(0);
    expect((await http('/')).status).toBe(200);
    expect((await http(`/e/${s.slug}`)).status).toBe(200);
    expect((await http('/webhooks/mollie', { method: 'POST', body: 'id=tr_x', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status).not.toBe(404);
  });

  it('rôle « backoffice » : tout fonctionne, et Turnstile n’y est plus réclamé', async () => {
    env.SITE_ROLE = 'backoffice';
    expect((await http('/admin')).status).toBe(200);
    const { envGaps } = await import('../src/lib/auth');
    expect(envGaps({ ENVIRONMENT: 'production', SITE_ROLE: 'backoffice' } as never).join('|')).not.toContain('Turnstile');
    expect(envGaps({ ENVIRONMENT: 'production' } as never).join('|')).toContain('Turnstile');
  });
});
