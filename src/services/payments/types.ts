// SPDX-License-Identifier: AGPL-3.0-or-later
// Interface commune des fournisseurs de paiement (Stripe, mock de développement).

import type { Lang } from '../../env';

export interface CheckoutLine {
  name: string;
  qty: number;
  unitCents: number;
}

export interface CreateCheckoutArgs {
  orderId: number;
  token: string;
  email: string;
  lang: Lang;
  lines: CheckoutLine[];
  currency: string;
  baseUrl: string;
  /** Expiration de la session de paiement (timestamp Unix en secondes). */
  expiresAtUnix: number;
  description: string;
}

export interface SessionState {
  paid: boolean;
  expired: boolean;
  paymentId: string | null;
}

/** Marque posée sur chaque paiement créé par la billetterie (metadata.app). Sans elle, un paiement n'est jamais remboursé automatiquement. */
export const PAYMENT_APP_TAG = 'swamp';

/** Ce que le fournisseur dit d'un paiement, relu chez lui (rapprochement des paiements qu'aucune commande ne porte). */
export interface PaymentRecord {
  /** Identifiant stocké dans orders.provider_session_id (Mollie : tr_…, Stripe : cs_…). */
  sessionId: string;
  /** Identifiant utilisé pour rembourser (Mollie : tr_…, Stripe : pi_…). */
  paymentId: string;
  paid: boolean;
  /** Créé par cette billetterie (marque posée à la création). */
  ours: boolean;
  /** Commande désignée à la création du paiement (metadata.order_id). */
  orderId: number | null;
}

/** Lit les métadonnées posées à la création du paiement. Tolère les nombres et les chaînes ("42"). */
export function readPaymentMetadata(meta: unknown): { ours: boolean; orderId: number | null } {
  const m = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : {};
  const raw = m.order_id;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d{1,12}$/.test(raw) ? Number(raw) : Number.NaN;
  return { ours: m.app === PAYMENT_APP_TAG, orderId: Number.isSafeInteger(n) && n > 0 ? n : null };
}

export interface PaymentProvider {
  readonly name: 'stripe' | 'mollie' | 'mock';
  createCheckout(args: CreateCheckoutArgs): Promise<{ sessionId: string; url: string }>;
  /** Interroge le fournisseur pour savoir si la session est payée (filet de sécurité si le webhook tarde). */
  retrieveSession(sessionId: string): Promise<SessionState>;
  /** Relit un paiement inconnu de nos commandes : payé ou non, et à quelle commande il est destiné. */
  retrievePayment(sessionId: string): Promise<PaymentRecord>;
  /** Rembourse intégralement un paiement. Idempotent grâce à la clé fournie. */
  refund(paymentId: string, idempotencyKey: string): Promise<void>;
  /** Ferme la session pour qu'on ne puisse plus la payer. */
  expireSession(sessionId: string): Promise<void>;
}

export class PaymentError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'PaymentError';
  }
}
