// SPDX-License-Identifier: AGPL-3.0-or-later
// Paiements « inconnus » (B-02) : un paiement est reçu alors qu'aucune commande ne le porte (lien jamais enregistré,
// second paiement pour la même commande…). Règle : l'argent d'un paiement payé ne reste jamais sans billet.
//  - s'il porte notre marque et désigne une commande encore ouverte (en attente, expirée, annulée), il la règle si des places restent ;
//  - sinon il est remboursé, et la décision est tracée dans le journal d'audit ;
//  - un paiement sans notre marque n'est jamais touché : le compte du prestataire peut servir à autre chose.

import type { Env } from '../env';
import { redactForLog } from '../lib/text';
import { audit } from './audit';
import { fulfillOrder, getOrderById, type Waiter } from './orders';
import type { PaymentProvider, PaymentRecord } from './payments/types';

/** Paiements inconnus relus par fenêtre de 5 minutes, toutes origines confondues. Au-delà, le webhook répond 503 et le prestataire réessaie. */
export const STRAY_LOOKUPS_PER_WINDOW = 120;
export const STRAY_WINDOW_SEC = 300;

export type StrayOutcome = 'ignored' | 'linked' | 'refunded';

/**
 * Traite un paiement payé qu'aucune commande ne porte. Lève une erreur si le prestataire ne répond pas
 * (le webhook renvoie 500 et le prestataire rejoue la notification).
 */
export async function reconcileStrayPayment(
  env: Env,
  provider: PaymentProvider,
  rec: PaymentRecord,
  opts: { baseUrl: string; waiter?: Waiter },
): Promise<StrayOutcome> {
  if (!rec.paid) return 'ignored';
  if (!rec.ours || rec.orderId === null) {
    console.warn('paiement inconnu sans marque de la billetterie : non traité', provider.name, rec.paymentId);
    return 'ignored';
  }
  const db = env.DB;
  const order = await getOrderById(db, rec.orderId);
  if (!order) return refundStray(env, provider, rec, 'orphan');
  if (order.provider !== 'none' && order.provider !== provider.name) {
    // Commande réglée (ou à régler) chez un autre prestataire : on ne la touche pas, mais l'argent reçu est rendu.
    return refundStray(env, provider, rec, 'other_provider');
  }
  if (order.status === 'paid' && order.provider_payment_id === rec.paymentId) return 'ignored'; // déjà traité
  if (order.status === 'paid' || order.status === 'refunded') return refundStray(env, provider, rec, 'duplicate');

  // Commande encore ouverte : le premier paiement reçu la règle. Le UPDATE ne réussit que si elle est toujours ouverte.
  const previous = order.provider_session_id;
  const linked = await db
    .prepare("UPDATE orders SET provider = ?2, provider_session_id = ?3 WHERE id = ?1 AND status IN ('pending', 'expired', 'cancelled')")
    .bind(order.id, provider.name, rec.sessionId)
    .run();
  if (linked.meta.changes !== 1) return refundStray(env, provider, rec, 'duplicate');

  if (previous && previous !== rec.sessionId) {
    // L'ancienne session est peut-être encore ouverte : on la ferme pour qu'elle ne puisse plus être payée.
    await provider
      .expireSession(previous)
      .catch((err: unknown) => console.error('expireSession failed', order.id, redactForLog(err instanceof Error ? err.message : String(err))));
  }
  await audit(db, 'system', 'payment.linked', 'order', order.id, { provider: provider.name, payment: rec.paymentId, previous: previous ?? null });

  const out = await fulfillOrder(env, order.id, { baseUrl: opts.baseUrl, providerPaymentId: rec.paymentId, waiter: opts.waiter });
  if (out.kind === 'refunded') return 'refunded'; // places épuisées entre-temps : fulfillOrder l'a remboursé
  const ours = (out.kind === 'paid' || out.kind === 'already') && out.order.status === 'paid' && out.order.provider_payment_id === rec.paymentId;
  // Une autre demande a réglé la commande pendant ce temps : ce paiement-ci est en double, on le rend.
  return ours ? 'linked' : refundStray(env, provider, rec, 'duplicate');
}

async function refundStray(env: Env, provider: PaymentProvider, rec: PaymentRecord, reason: 'orphan' | 'duplicate' | 'other_provider'): Promise<'refunded'> {
  await provider.refund(rec.paymentId, `pnk-stray-${rec.paymentId}`);
  await audit(env.DB, 'system', `payment.${reason}_refunded`, 'payment', rec.paymentId, { provider: provider.name, order: rec.orderId });
  return 'refunded';
}
