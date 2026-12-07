// SPDX-License-Identifier: AGPL-3.0-or-later
// Webhooks de paiement (Stripe, Mollie) : confirment les paiements (source de vérité), idempotents.
// Un paiement qu'aucune commande ne porte est relu chez le prestataire puis rapproché ou remboursé (B-02, services/reconcile.ts).

import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { baseUrlOf } from '../lib/security';
import { cancelOrder, fulfillOrder, getOrderById, rateLimited } from '../services/orders';
import { reconcileStrayPayment, STRAY_LOOKUPS_PER_WINDOW, STRAY_WINDOW_SEC } from '../services/reconcile';
import { PaymentError, providerFor, type PaymentProvider, type PaymentRecord } from '../services/payments';
import type { OrderRow } from '../services/types';
import { verifyStripeSignature, type StripeEvent } from '../services/payments/stripe';

export const webhookRoutes = new Hono<AppEnv>();

/**
 * Paiement qu'aucune commande ne porte : relu chez le prestataire (on ne fait jamais confiance au contenu de la notification),
 * puis rapproché d'une commande ouverte ou remboursé. 'busy' = trop de relectures en ce moment : le prestataire réessaiera.
 */
async function reconcileUnknown(c: Context<AppEnv>, provider: PaymentProvider, sessionId: string): Promise<'done' | 'busy'> {
  if (await rateLimited(c.env.DB, `webhook:stray:${provider.name}`, STRAY_LOOKUPS_PER_WINDOW, STRAY_WINDOW_SEC)) return 'busy';
  let rec: PaymentRecord;
  try {
    rec = await provider.retrievePayment(sessionId);
  } catch (e) {
    // Identifiant inconnu de ce compte : rien à faire, et inutile que le prestataire réessaie.
    if (e instanceof PaymentError && e.status === 404) return 'done';
    throw e; // panne du prestataire : 500, il réessaiera
  }
  await reconcileStrayPayment(c.env, provider, rec, { baseUrl: baseUrlOf(c.env, c.req.raw), waiter: c.executionCtx });
  return 'done';
}

webhookRoutes.post('/webhooks/stripe', async (c) => {
  const secret = c.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return c.text('webhook non configuré', 503);

  const payload = await c.req.text();
  if (!(await verifyStripeSignature(payload, c.req.header('stripe-signature'), secret))) {
    return c.text('signature invalide', 400);
  }
  let evt: StripeEvent;
  try {
    evt = JSON.parse(payload) as StripeEvent;
  } catch {
    return c.text('JSON invalide', 400);
  }
  if (!evt.id || !evt.type) return c.text('évènement invalide', 400);

  const db = c.env.DB;
  const seen = await db.prepare("SELECT 1 AS x FROM webhook_events WHERE provider = 'stripe' AND event_id = ?1").bind(evt.id).first();
  if (seen) return c.json({ received: true, duplicate: true });

  const obj = evt.data?.object ?? {};
  const orderId = Number.parseInt(String(obj.client_reference_id ?? (obj.metadata as Record<string, string> | undefined)?.order_id ?? ''), 10);
  const baseUrl = baseUrlOf(c.env, c.req.raw);
  const paidEvent = evt.type === 'checkout.session.completed' || evt.type === 'checkout.session.async_payment_succeeded';

  if (Number.isInteger(orderId)) {
    const order = await getOrderById(db, orderId);
    // Sécurité : la session de l'évènement doit être celle que nous avons créée pour cette commande.
    if (order && order.provider === 'stripe' && order.provider_session_id === obj.id) {
      const paymentId = typeof obj.payment_intent === 'string' ? obj.payment_intent : null;
      switch (evt.type) {
        case 'checkout.session.completed':
          if (obj.payment_status === 'paid') {
            await fulfillOrder(c.env, order.id, { baseUrl, providerPaymentId: paymentId, waiter: c.executionCtx });
          }
          break; // "unpaid" = moyen de paiement différé : on attend async_payment_succeeded
        case 'checkout.session.async_payment_succeeded':
          await fulfillOrder(c.env, order.id, { baseUrl, providerPaymentId: paymentId, waiter: c.executionCtx });
          break;
        case 'checkout.session.expired':
        case 'checkout.session.async_payment_failed':
          if (order.status === 'pending') await cancelOrder(c.env, order, 'expired');
          break;
        default:
          break;
      }
    } else if (paidEvent && typeof obj.id === 'string') {
      // Paiement reçu pour une session qu'aucune commande ne porte (B-02) : relu chez Stripe, rapproché ou remboursé.
      const provider = providerFor(c.env, 'stripe');
      if (provider && (await reconcileUnknown(c, provider, obj.id)) === 'busy') {
        return c.text('trop de rapprochements en cours, réessaie plus tard', 503);
      }
    } else {
      console.warn('stripe webhook: commande inconnue ou session différente', evt.id, orderId);
    }
  }

  await db.prepare("INSERT OR IGNORE INTO webhook_events (provider, event_id) VALUES ('stripe', ?1)").bind(evt.id).run();
  return c.json({ received: true });
});

// ---------- Mollie ----------
// Mollie envoie « id=tr_xxx » (formulaire) et RIEN d'autre, sans signature. C'est sûr par construction : on relit le paiement chez
// Mollie avec notre clé et on n'agit que sur une commande qui porte cet identifiant. Une fausse requête ne peut valider aucune commande.
// Réponse : 200 (Mollie le recommande, même pour un identifiant inconnu) ; une erreur d'API chez Mollie renvoie 500 pour qu'il réessaie.
// Paiement inconnu de nos commandes : relu et rapproché d'une commande ouverte, ou remboursé s'il porte notre marque (B-02).
webhookRoutes.post('/webhooks/mollie', async (c) => {
  const provider = providerFor(c.env, 'mollie');
  if (!provider) return c.text('mollie non configuré', 503);
  const form = (await c.req.parseBody().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof form.id === 'string' ? form.id : '';
  if (!/^tr_[A-Za-z0-9]{1,40}$/.test(id)) return c.text('ok');

  const order = await c.env.DB.prepare("SELECT * FROM orders WHERE provider = 'mollie' AND provider_session_id = ?1").bind(id).first<OrderRow>();
  if (!order) {
    if ((await reconcileUnknown(c, provider, id)) === 'busy') return c.text('trop de rapprochements en cours, réessaie plus tard', 503);
    return c.text('ok');
  }

  const st = await provider.retrieveSession(id);
  if (st.paid) {
    await fulfillOrder(c.env, order.id, { baseUrl: baseUrlOf(c.env, c.req.raw), providerPaymentId: st.paymentId, waiter: c.executionCtx });
  } else if (st.expired && order.status === 'pending') {
    await cancelOrder(c.env, order, 'expired');
  }
  return c.text('ok');
});
