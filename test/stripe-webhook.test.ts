// SPDX-License-Identifier: AGPL-3.0-or-later
// Webhook Stripe : paiement reçu pour une session qu'aucune commande ne porte (B-02). Stripe est simulé ; les
// évènements sont signés avec le secret de test, comme le fait Stripe.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hmacHex } from '../src/lib/ids';
import { getEventById } from '../src/services/events';
import { createOrder } from '../src/services/orders';
import { getSettings } from '../src/services/settings';
import type { OrderRow, TicketType } from '../src/services/types';
import { e, fakeFetch, formBody, http, json, resetData, seedEvent, type Call, type Seed } from './helpers';

const env = e as unknown as Record<string, unknown>;
const count = async (sql: string, ...b: unknown[]) => (await e.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;
const byId = async (id: number) => (await e.DB.prepare('SELECT * FROM orders WHERE id = ?1').bind(id).first<OrderRow>())!;

const saved = { ...env };
beforeEach(async () => {
  await resetData();
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of ['PAYMENT_PROVIDER', 'STRIPE_SECRET_KEY', 'ENVIRONMENT']) {
    if (saved[k] === undefined) delete env[k];
    else env[k] = saved[k];
  }
});

/** Stripe simulé : sessions connues, remboursements et fermetures journalisés. */
function stripeSim(sessions: Record<string, unknown>) {
  const refunds: { pi: string; key?: string }[] = [];
  const expired: string[] = [];
  const state = { down: false };
  const f = fakeFetch((c: Call) => {
    if (state.down) return json({ error: { code: 'api_error', message: 'down' } }, 500);
    const u = new URL(c.url);
    const get = /^\/v1\/checkout\/sessions\/(cs_\w+)$/.exec(u.pathname);
    if (c.method === 'GET' && get) {
      const s = sessions[get[1]!];
      return s ? json(s) : json({ error: { code: 'resource_missing', message: 'No such checkout session' } }, 404);
    }
    if (c.method === 'POST' && u.pathname === '/v1/checkout/sessions') {
      return json({ id: 'cs_new', url: 'https://checkout.stripe.com/c/pay/cs_new' });
    }
    if (c.method === 'POST' && u.pathname === '/v1/refunds') {
      refunds.push({ pi: c.body!.get('payment_intent') ?? '', key: c.headers['idempotency-key'] });
      return json({ id: 're_test' });
    }
    const exp = /^\/v1\/checkout\/sessions\/(cs_\w+)\/expire$/.exec(u.pathname);
    if (c.method === 'POST' && exp) {
      expired.push(exp[1]!);
      return json({ id: exp[1], status: 'expired' });
    }
    return json({}, 404);
  });
  return { ...f, refunds, expired, state };
}

function useStripe(sessions: Record<string, unknown>) {
  env.PAYMENT_PROVIDER = 'stripe';
  env.STRIPE_SECRET_KEY = 'sk_test_flow';
  const sim = stripeSim(sessions);
  vi.stubGlobal('fetch', sim.fn);
  return sim;
}

/** Session Checkout telle que Stripe la renvoie (et telle que la copie l'évènement). */
function session(id: string, orderId: number | null, o: { paid?: boolean; ours?: boolean; pi?: string } = {}) {
  const metadata: Record<string, string> = orderId === null ? {} : { order_id: String(orderId) };
  if (orderId !== null && o.ours !== false) metadata.app = 'swamp';
  return {
    id,
    object: 'checkout.session',
    status: 'complete',
    payment_status: o.paid === false ? 'unpaid' : 'paid',
    payment_intent: o.pi ?? `pi_${id.slice(3)}`,
    client_reference_id: orderId === null ? null : String(orderId),
    metadata,
  };
}

async function send(type: string, object: Record<string, unknown>, id = `evt_${Math.random().toString(36).slice(2, 10)}`, secret = String(e.STRIPE_WEBHOOK_SECRET)) {
  const body = JSON.stringify({ id, type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const v1 = await hmacHex(secret, `${t}.${body}`);
  return http('/webhooks/stripe', { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${t},v1=${v1}` } });
}

/** Commande en attente créée en base, sans paiement : elle n'est reliée à rien. */
async function openOrder(s: Seed, qty = 2) {
  const event = (await getEventById(e.DB, s.eventId))!;
  const types = (await e.DB.prepare('SELECT * FROM ticket_types WHERE event_id = ?1').bind(s.eventId).all<TicketType>()).results;
  const res = await createOrder(e.DB, {
    event,
    settings: await getSettings(e.DB),
    types,
    lines: [{ ticketTypeId: s.standardId, qty }],
    email: 'jean@example.com',
    name: 'Jean Test',
    lang: 'fr',
  });
  if (!res.ok) throw new Error(`commande impossible : ${res.reason}`);
  return res.order;
}

describe('webhook Stripe : paiement inconnu (B-02)', () => {
  it('session inconnue, commande ouverte : reliée au paiement, réglée, billets émis', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_1: session('cs_1', placed.id) });
    expect((await send('checkout.session.completed', session('cs_1', placed.id))).status).toBe(200);
    expect(await byId(placed.id)).toMatchObject({ status: 'paid', provider: 'stripe', provider_session_id: 'cs_1', provider_payment_id: 'pi_1' });
    expect(await count('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1', placed.id)).toBe(2);
    expect(sim.refunds).toEqual([]);
  });

  it('commande déjà réglée par un autre paiement : le second est remboursé, la commande ne change pas', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_1: session('cs_1', placed.id), cs_2: session('cs_2', placed.id) });
    expect((await send('checkout.session.completed', session('cs_1', placed.id))).status).toBe(200);
    expect((await send('checkout.session.completed', session('cs_2', placed.id))).status).toBe(200);
    expect(await byId(placed.id)).toMatchObject({ status: 'paid', provider_payment_id: 'pi_1' });
    expect(sim.refunds).toEqual([{ pi: 'pi_2', key: 'pnk-stray-pi_2' }]);
    expect(await count('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1', placed.id)).toBe(2);
  });

  it('session sans la marque de la billetterie : jamais remboursée, jamais rattachée', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_3: session('cs_3', placed.id, { ours: false }) });
    expect((await send('checkout.session.completed', session('cs_3', placed.id, { ours: false }))).status).toBe(200);
    expect(sim.refunds).toEqual([]);
    expect((await byId(placed.id)).status).toBe('pending');
  });

  it('session qui désigne une commande inexistante : paiement remboursé', async () => {
    const sim = useStripe({ cs_4: session('cs_4', 999999) });
    expect((await send('checkout.session.completed', session('cs_4', 999999))).status).toBe(200);
    expect(sim.refunds).toEqual([{ pi: 'pi_4', key: 'pnk-stray-pi_4' }]);
    expect(await count("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'payment.orphan_refunded'")).toBe(1);
  });

  it('paiement différé pas encore reçu : rien à faire', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_5: session('cs_5', placed.id, { paid: false }) });
    expect((await send('checkout.session.completed', session('cs_5', placed.id, { paid: false }))).status).toBe(200);
    expect((await byId(placed.id)).status).toBe('pending');
    expect(sim.refunds).toEqual([]);
  });

  it('évènement rejoué : traité une seule fois', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    useStripe({ cs_6: session('cs_6', placed.id) });
    const id = 'evt_replay_1';
    expect(await (await send('checkout.session.completed', session('cs_6', placed.id), id)).json()).toEqual({ received: true });
    expect(await (await send('checkout.session.completed', session('cs_6', placed.id), id)).json()).toEqual({ received: true, duplicate: true });
    expect(await count('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1', placed.id)).toBe(2);
    expect(await count('SELECT COUNT(*) AS n FROM orders WHERE invoice_seq IS NOT NULL')).toBe(1);
  });

  it('Stripe ne répond pas pendant la relecture : 500, Stripe réessaiera', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_7: session('cs_7', placed.id) });
    sim.state.down = true;
    expect((await send('checkout.session.completed', session('cs_7', placed.id))).status).toBe(500);
    expect((await byId(placed.id)).status).toBe('pending');
    sim.state.down = false;
    expect((await send('checkout.session.completed', session('cs_7', placed.id))).status).toBe(200);
    expect((await byId(placed.id)).status).toBe('paid');
  });

  it('signature invalide : rejeté avant tout traitement', async () => {
    const placed = await openOrder(await seedEvent({ standardQuota: 10 }));
    const sim = useStripe({ cs_8: session('cs_8', placed.id) });
    expect((await send('checkout.session.completed', session('cs_8', placed.id), undefined, 'whsec_autre')).status).toBe(400);
    expect(sim.calls.length).toBe(0);
    expect((await byId(placed.id)).status).toBe('pending');
  });

  it('achat Stripe : la session envoyée à Stripe porte la marque de la billetterie et la commande y est reliée', async () => {
    const s = await seedEvent({ standardQuota: 10 });
    const sim = useStripe({});
    const res = await http(`/e/${s.slug}/checkout`, { form: formBody(s) });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://checkout.stripe.com/c/pay/cs_new');
    const create = sim.calls.find((c) => c.url.endsWith('/checkout/sessions') && c.method === 'POST');
    expect(create?.body?.get('metadata[app]')).toBe('swamp');
    expect(create?.body?.get('metadata[order_id]')).toBeTruthy();
    const last = (await e.DB.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 1').first<OrderRow>())!;
    expect(last).toMatchObject({ provider: 'stripe', provider_session_id: 'cs_new' });
  });
});
