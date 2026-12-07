// SPDX-License-Identifier: AGPL-3.0-or-later
// Cœur métier : réservation de places, paiement, émission des billets, remboursement.
//
// Garanties :
//  * Jamais de survente : chaque réservation est un INSERT ... SELECT conditionnel (une seule instruction SQL,
//    sérialisée par D1) qui vérifie quota - (payé + réservé non expiré) >= quantité demandée.
//  * Un paiement n'émet les billets qu'une fois (UPDATE ... WHERE status = 'pending' + garde sur le nombre de billets).
//  * Numérotation des factures sans trou ni doublon, calculée dans l'UPDATE lui-même (+ index UNIQUE).
//  * Un paiement reçu après expiration de la réservation tente de re-réserver ; sinon remboursement automatique.

import type { Env, Lang } from '../env';
import { newOrderToken, newTicketCode } from '../lib/ids';
import { redactForLog } from '../lib/text';
import { addMinutesIso, dayKey, nowIso } from '../lib/time';
import { audit } from './audit';
import { refundEmail, ticketsEmail } from './emails';
import { getEventById, takenSql } from './events';
import { deliver, queueMail } from './mail';
import { getProvider, providerFor, type CheckoutLine } from './payments';
import { getSettings, type Settings } from './settings';
import type {
  EventRow,
  OrderChannel,
  OrderItemNamed,
  OrderRow,
  PaymentMethod,
  TicketType,
  TicketWithType,
} from './types';
import { typeName } from './types';

/** Durée de garde des places pendant le paiement. Doit rester > durée de vie de la session Stripe (31 min). */
export const HOLD_MINUTES = 32;
const STRIPE_SESSION_MINUTES = 31; // Stripe impose ≥ 30 min
export const MAX_STAFF_ORDER_QTY = 100;

export interface Waiter {
  waitUntil(p: Promise<unknown>): void;
}

export interface CartLine {
  ticketTypeId: number;
  qty: number;
}

export interface NewOrderInput {
  event: EventRow;
  settings: Settings;
  /** Toutes les catégories de l'événement. */
  types: TicketType[];
  lines: CartLine[];
  email: string;
  name: string;
  lang: Lang;
  billing?: { name: string; vat: string; address: string };
  channel?: OrderChannel;
  paymentMethod?: PaymentMethod;
  createdBy?: string | null;
  ipHash?: string | null;
  now?: Date;
}

export type NewOrderResult =
  | { ok: true; order: OrderRow; items: { type: TicketType; qty: number; unitCents: number }[] }
  | { ok: false; reason: 'empty' | 'too_many' | 'soldout' | 'invalid'; typeName?: string; max?: number };

/** Réserve les places et crée la commande (statut "pending"). Ne touche pas au paiement. */
export async function createOrder(db: D1Database, input: NewOrderInput): Promise<NewOrderResult> {
  const channel = input.channel ?? 'online';
  const now = input.now ?? new Date();
  const staff = channel !== 'online';

  // Fusionne les lignes par catégorie et valide.
  const merged = new Map<number, number>();
  for (const l of input.lines) {
    if (!Number.isInteger(l.ticketTypeId) || !Number.isInteger(l.qty) || l.qty < 0) return { ok: false, reason: 'invalid' };
    if (l.qty > 0) merged.set(l.ticketTypeId, (merged.get(l.ticketTypeId) ?? 0) + l.qty);
  }
  if (merged.size === 0) return { ok: false, reason: 'empty' };

  const items: { type: TicketType; qty: number; unitCents: number }[] = [];
  let totalQty = 0;
  for (const [id, qty] of merged) {
    const type = input.types.find((x) => x.id === id && x.event_id === input.event.id);
    if (!type || (!staff && !type.online)) return { ok: false, reason: 'invalid' };
    items.push({ type, qty, unitCents: channel === 'guest' ? 0 : type.price_cents });
    totalQty += qty;
  }
  const maxQty = staff ? MAX_STAFF_ORDER_QTY : input.event.max_per_order;
  if (totalQty > maxQty) return { ok: false, reason: 'too_many', max: maxQty };

  const total = items.reduce((s, i) => s + i.qty * i.unitCents, 0);
  const vatBp = input.event.vat_rate_bp ?? input.settings.default_vat_bp;
  const method: PaymentMethod = input.paymentMethod ?? (total === 0 ? 'free' : 'online');
  const holdMinutes = staff ? 5 : HOLD_MINUTES;
  const nowStr = nowIso(now);
  const token = newOrderToken();

  const ins = await db
    .prepare(
      `INSERT INTO orders (token, event_id, status, channel, payment_method, email, name, lang,
         billing_name, billing_vat, billing_address, total_cents, vat_rate_bp, currency, created_by, ip_hash, expires_at, created_at)
       VALUES (?1, ?2, 'pending', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)`,
    )
    .bind(
      token,
      input.event.id,
      channel,
      method,
      input.email,
      input.name,
      input.lang,
      input.billing?.name ?? '',
      input.billing?.vat ?? '',
      input.billing?.address ?? '',
      total,
      vatBp,
      input.settings.currency,
      input.createdBy ?? null,
      input.ipHash ?? null,
      addMinutesIso(nowStr, holdMinutes),
      nowStr,
    )
    .run();
  const orderId = Number(ins.meta.last_row_id);

  // Réservation atomique de chaque ligne : n'insère que s'il reste assez de places.
  const holdSql = `INSERT INTO order_items (order_id, ticket_type_id, qty, unit_price_cents)
    SELECT ?1, tt.id, ?3, ?4 FROM ticket_types tt
    WHERE tt.id = ?2 AND tt.event_id = ?5 AND tt.price_cents = ?6
      AND tt.quota - ${takenSql('tt.id', '?7', '?1')} >= ?3`;
  const results = await db.batch(
    items.map((i) => db.prepare(holdSql).bind(orderId, i.type.id, i.qty, i.unitCents, input.event.id, i.type.price_cents, nowStr)),
  );
  const failed = results.findIndex((r) => r.meta.changes !== 1);
  if (failed !== -1) {
    await db.batch([
      db.prepare('DELETE FROM order_items WHERE order_id = ?1').bind(orderId),
      db.prepare("DELETE FROM orders WHERE id = ?1 AND status = 'pending'").bind(orderId),
    ]);
    return { ok: false, reason: 'soldout', typeName: typeName(items[failed]!.type, input.lang) };
  }

  const order = await getOrderById(db, orderId);
  if (!order) throw new Error('order vanished after insert');
  return { ok: true, order, items };
}

// ---------- Lecture ----------

export async function getOrderById(db: D1Database, id: number): Promise<OrderRow | null> {
  return db.prepare('SELECT * FROM orders WHERE id = ?1').bind(id).first<OrderRow>();
}

export async function getOrderByToken(db: D1Database, token: string): Promise<OrderRow | null> {
  return db.prepare('SELECT * FROM orders WHERE token = ?1').bind(token).first<OrderRow>();
}

export async function getOrderItems(db: D1Database, orderId: number): Promise<OrderItemNamed[]> {
  const { results } = await db
    .prepare(
      `SELECT oi.*, tt.name_fr, tt.name_en, tt.name_nl FROM order_items oi
       JOIN ticket_types tt ON tt.id = oi.ticket_type_id WHERE oi.order_id = ?1 ORDER BY tt.sort, tt.id`,
    )
    .bind(orderId)
    .all<OrderItemNamed>();
  return results;
}

export async function getOrderTickets(db: D1Database, orderId: number): Promise<TicketWithType[]> {
  const { results } = await db
    .prepare(
      `SELECT t.*, tt.name_fr, tt.name_en, tt.name_nl, tt.note FROM tickets t
       JOIN ticket_types tt ON tt.id = t.ticket_type_id WHERE t.order_id = ?1 ORDER BY tt.sort, t.id`,
    )
    .bind(orderId)
    .all<TicketWithType>();
  return results;
}

// ---------- Paiement ----------

export type CheckoutResult =
  | { kind: 'redirect'; url: string }
  | { kind: 'paid'; order: OrderRow }
  | { kind: 'unavailable' };

/** Lance le paiement d'une commande "pending" : redirection vers le fournisseur, ou validation directe si gratuit. */
export async function startCheckout(
  env: Env,
  order: OrderRow,
  event: EventRow,
  items: { type: TicketType; qty: number; unitCents: number }[],
  baseUrl: string,
  waiter?: Waiter,
): Promise<CheckoutResult> {
  if (order.total_cents === 0) {
    const r = await fulfillOrder(env, order.id, { baseUrl, waiter });
    return r.kind === 'paid' || r.kind === 'already' ? { kind: 'paid', order: r.order } : { kind: 'unavailable' };
  }
  const provider = getProvider(env);
  if (!provider) {
    await recordPaymentError(env.DB, order.id, 'Paiement non configuré (clé API du prestataire absente ?)');
    await cancelOrder(env, order, 'cancelled');
    return { kind: 'unavailable' };
  }
  const lines: CheckoutLine[] = items.map((i) => ({
    name: `${event.title} — ${typeName(i.type, order.lang)}`.slice(0, 250),
    qty: i.qty,
    unitCents: i.unitCents,
  }));
  let session: { sessionId: string; url: string } | null = null;
  try {
    session = await provider.createCheckout({
      orderId: order.id,
      token: order.token,
      email: order.email,
      lang: order.lang,
      lines,
      currency: order.currency,
      baseUrl,
      // depuis « maintenant » (et non created_at) : Stripe exige ≥ 30 min dans le futur, même si la création de session a tardé
      expiresAtUnix: Math.floor(Date.now() / 1000) + STRIPE_SESSION_MINUTES * 60,
      description: `The Swamp #${order.id} — ${event.title}`.slice(0, 250),
    });
    await env.DB.prepare('UPDATE orders SET provider = ?2, provider_session_id = ?3, checkout_url = ?4 WHERE id = ?1')
      .bind(order.id, provider.name, session.sessionId, session.url)
      .run();
    return { kind: 'redirect', url: session.url };
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    console.error('createCheckout failed', order.id, redactForLog(reason));
    // Paiement créé chez le prestataire mais pas relié à la commande : on le ferme, pour qu'il ne puisse plus être payé (B-02).
    if (session) {
      await provider
        .expireSession(session.sessionId)
        .catch((err: unknown) => console.error('expireSession failed', order.id, redactForLog(err instanceof Error ? err.message : String(err))));
    }
    await recordPaymentError(env.DB, order.id, reason);
    await cancelOrder(env, order, 'cancelled');
    return { kind: 'unavailable' };
  }
}

/** Garde la raison d'un échec de paiement pour le back-office (les messages des prestataires ne contiennent pas nos clés). */
async function recordPaymentError(db: D1Database, orderId: number, reason: string): Promise<void> {
  await db.prepare('UPDATE orders SET provider_error = ?2 WHERE id = ?1').bind(orderId, reason.slice(0, 300)).run();
}

/** Libère les places d'une commande en attente (annulation par l'acheteur, ou échec technique). */
export async function cancelOrder(env: Env, order: OrderRow, status: 'cancelled' | 'expired'): Promise<void> {
  const r = await env.DB.prepare("UPDATE orders SET status = ?2 WHERE id = ?1 AND status = 'pending'")
    .bind(order.id, status)
    .run();
  if (r.meta.changes === 1 && order.provider_session_id) {
    const p = providerFor(env, order.provider);
    if (p) await p.expireSession(order.provider_session_id).catch((e) => console.error('expireSession failed', e));
  }
}

export type FulfillResult =
  | { kind: 'paid'; order: OrderRow; justPaid: boolean }
  | { kind: 'already'; order: OrderRow }
  | { kind: 'refunded'; order: OrderRow } // payé trop tard, plus de place : remboursé automatiquement
  | { kind: 'missing' };

export interface FulfillOpts {
  baseUrl: string;
  providerPaymentId?: string | null;
  waiter?: Waiter;
  now?: Date;
}

/**
 * Marque la commande payée et émet les billets. Idempotent : peut être appelé par le webhook ET par la page
 * de retour en parallèle sans doublon.
 */
export async function fulfillOrder(env: Env, orderId: number, opts: FulfillOpts): Promise<FulfillResult> {
  const db = env.DB;
  const now = opts.now ?? new Date();
  const nowStr = nowIso(now);
  let order = await getOrderById(db, orderId);
  if (!order) return { kind: 'missing' };
  if (order.status === 'paid' || order.status === 'refunded') return { kind: 'already', order };

  // Réservation perdue (expirée/annulée) ? On tente de la reprendre si les places sont encore libres.
  const lapsed = order.status === 'expired' || order.status === 'cancelled' || (order.expires_at !== null && order.expires_at <= nowStr);
  if (lapsed) {
    const re = await db
      .prepare(
        `UPDATE orders SET status = 'pending', expires_at = ?2
         WHERE id = ?1 AND (status IN ('expired', 'cancelled') OR (status = 'pending' AND expires_at <= ?3))
           AND NOT EXISTS (
             SELECT 1 FROM order_items oi JOIN ticket_types tt ON tt.id = oi.ticket_type_id
             WHERE oi.order_id = ?1 AND tt.quota - ${takenSql('tt.id', '?3', '?1')} < oi.qty)`,
      )
      .bind(orderId, addMinutesIso(nowStr, 5), nowStr)
      .run();
    if (re.meta.changes !== 1) {
      // Plus assez de places : on rembourse et on prévient.
      const paymentId = opts.providerPaymentId ?? order.provider_payment_id;
      if (paymentId && order.provider !== 'none') {
        const provider = providerFor(env, order.provider);
        if (!provider) throw new Error(`fournisseur ${order.provider} indisponible : remboursement impossible (commande ${orderId})`);
        await provider.refund(paymentId, `pnk-oversold-${orderId}`);
      }
      await db
        .prepare("UPDATE orders SET status = 'refunded', refunded_at = ?2, provider_payment_id = COALESCE(?3, provider_payment_id) WHERE id = ?1 AND status != 'paid'")
        .bind(orderId, nowStr, paymentId ?? null)
        .run();
      order = (await getOrderById(db, orderId))!;
      await notifyRefund(env, order, 'oversold', opts);
      await audit(db, 'system', 'order.auto_refund_oversold', 'order', orderId);
      return { kind: 'refunded', order };
    }
  }

  const settings = await getSettings(db);
  const year = Number(dayKey(nowStr, settings.timezone).slice(0, 4));
  const { results: items } = await db
    .prepare('SELECT ticket_type_id, qty FROM order_items WHERE order_id = ?1')
    .bind(orderId)
    .all<{ ticket_type_id: number; qty: number }>();

  // Tous les billets en UNE instruction (json_each) : atomique, et une seule requête D1 même pour 100 places.
  // La garde NOT EXISTS (évaluée avant les insertions) + paid_at identique empêchent toute émission en double.
  const ticketSql = `INSERT INTO tickets (code, order_id, event_id, ticket_type_id)
    SELECT json_extract(j.value, '$[0]'), ?2, ?3, json_extract(j.value, '$[1]') FROM json_each(?1) j
    WHERE EXISTS (SELECT 1 FROM orders WHERE id = ?2 AND status = 'paid' AND paid_at = ?4)
      AND NOT EXISTS (SELECT 1 FROM tickets WHERE order_id = ?2)`;
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE orders SET status = 'paid', paid_at = ?2,
           provider_payment_id = COALESCE(?3, provider_payment_id),
           invoice_year = CASE WHEN total_cents > 0 THEN ?4 END,
           invoice_seq = CASE WHEN total_cents > 0
             THEN (SELECT COALESCE(MAX(invoice_seq), 0) + 1 FROM orders WHERE invoice_year = ?4) END
         WHERE id = ?1 AND status = 'pending'`,
      )
      .bind(orderId, nowStr, opts.providerPaymentId ?? null, year),
  ];
  const codes: [string, number][] = [];
  for (const it of items) for (let n = 0; n < it.qty; n++) codes.push([newTicketCode(), it.ticket_type_id]);
  if (codes.length) stmts.push(db.prepare(ticketSql).bind(JSON.stringify(codes), orderId, order.event_id, nowStr));
  const res = await db.batch(stmts);
  const justPaid = res[0]!.meta.changes === 1;
  order = (await getOrderById(db, orderId))!;
  if (order.status !== 'paid') {
    // Statut inattendu (ex. remboursé entre-temps) : on ne touche à rien.
    return { kind: 'already', order };
  }
  if (justPaid) await notifyPaid(env, order, opts);
  return { kind: 'paid', order, justPaid };
}

async function notifyPaid(env: Env, order: OrderRow, opts: { baseUrl: string; waiter?: Waiter }): Promise<void> {
  if (!order.email) return;
  try {
    const [event, tickets, settings] = await Promise.all([
      getEventById(env.DB, order.event_id),
      getOrderTickets(env.DB, order.id),
      getSettings(env.DB),
    ]);
    if (!event) return;
    const mail = ticketsEmail({
      order,
      event,
      tickets,
      orgName: settings.org_name,
      timezone: settings.timezone,
      baseUrl: opts.baseUrl,
      hasInvoice: order.invoice_seq !== null,
    });
    const id = await queueMail(env.DB, { to: order.email, orderId: order.id, ...mail });
    const p = deliver(env, id);
    if (opts.waiter) opts.waiter.waitUntil(p);
    else await p;
  } catch (e) {
    // La commande est payée et les billets existent : un souci d'email ne doit jamais faire échouer ça.
    console.error('notifyPaid failed', order.id, redactForLog(e instanceof Error ? e.message : String(e)));
  }
}

async function notifyRefund(env: Env, order: OrderRow, reason: 'refund' | 'oversold', opts: { waiter?: Waiter }): Promise<void> {
  if (!order.email) return;
  try {
    const [event, settings] = await Promise.all([getEventById(env.DB, order.event_id), getSettings(env.DB)]);
    if (!event) return;
    const mail = refundEmail({ order, event, orgName: settings.org_name, reason });
    const id = await queueMail(env.DB, { to: order.email, orderId: order.id, ...mail });
    const p = deliver(env, id);
    if (opts.waiter) opts.waiter.waitUntil(p);
    else await p;
  } catch (e) {
    console.error('notifyRefund failed', order.id, redactForLog(e instanceof Error ? e.message : String(e)));
  }
}

/** Renvoie l'email de confirmation (billets + facture) à l'adresse de la commande. */
export async function resendTicketsEmail(env: Env, order: OrderRow, baseUrl: string): Promise<boolean> {
  if (order.status !== 'paid' || !order.email) return false;
  await notifyPaid(env, order, { baseUrl });
  return true;
}

export type RefundResult = { ok: true; warnCheckedIn: number } | { ok: false; error: string };

/** Un remboursement resté à moitié fait est repris par la tâche planifiée après ce délai (B-06). */
export const REFUND_LEASE_MINUTES = 5;

/**
 * Verrou de remboursement : une seule demande à la fois pour une commande (B-06). Renvoie false si un autre remboursement
 * tient déjà le verrou (moins de REFUND_LEASE_MINUTES minutes).
 */
async function claimRefund(db: D1Database, orderId: number, now: Date): Promise<boolean> {
  const staleBefore = new Date(now.getTime() - REFUND_LEASE_MINUTES * 60_000).toISOString();
  const r = await db
    .prepare("UPDATE orders SET refund_started_at = ?2 WHERE id = ?1 AND status = 'paid' AND (refund_started_at IS NULL OR refund_started_at <= ?3)")
    .bind(orderId, nowIso(now), staleBefore)
    .run();
  return r.meta.changes === 1;
}

/** Rembourse le montant restant chez le prestataire. Idempotent : un second appel ne rembourse rien de plus. */
async function refundAtProvider(env: Env, order: OrderRow): Promise<void> {
  const provider = providerFor(env, order.provider);
  if (!provider || !order.provider_payment_id) throw new Error('fournisseur ou référence de paiement indisponible');
  try {
    await provider.refund(order.provider_payment_id, `pnk-refund-${order.id}`);
  } catch (e) {
    // Déjà remboursé chez le fournisseur : l'argent est rendu, on finalise quand même la commande.
    if (!/charge_already_refunded/.test(e instanceof Error ? e.message : String(e))) throw e;
  }
}

/** Étape finale, idempotente : billets invalidés, commande marquée remboursée, journal et email. */
async function finishRefund(env: Env, orderId: number, actor: string, opts: { waiter?: Waiter }): Promise<RefundResult> {
  const order = await getOrderById(env.DB, orderId);
  const checked = await env.DB.prepare('SELECT COUNT(*) AS n FROM tickets WHERE order_id = ?1 AND checked_in_at IS NOT NULL')
    .bind(orderId)
    .first<{ n: number }>();
  await env.DB.batch([
    env.DB
      .prepare("UPDATE orders SET status = 'refunded', refunded_at = ?2, refund_started_at = NULL WHERE id = ?1 AND status = 'paid'")
      .bind(orderId, nowIso()),
    env.DB.prepare("UPDATE tickets SET status = 'void' WHERE order_id = ?1").bind(orderId),
  ]);
  await audit(env.DB, actor, 'order.refund', 'order', orderId, { total_cents: order?.total_cents ?? null });
  const fresh = await getOrderById(env.DB, orderId);
  if (fresh) await notifyRefund(env, fresh, 'refund', opts);
  return { ok: true, warnCheckedIn: checked?.n ?? 0 };
}

/**
 * Rembourse une commande payée (via le fournisseur si paiement en ligne) et invalide ses billets.
 * Ordre : verrou, remboursement chez le prestataire (idempotent), puis finalisation. Si la finalisation est interrompue,
 * le verrou expire et la tâche planifiée la termine (resumeInterruptedRefunds) : plus de commande « payée » oubliée (B-06).
 */
export async function refundOrder(env: Env, order: OrderRow, actor: string, opts: { waiter?: Waiter } = {}): Promise<RefundResult> {
  if (order.status !== 'paid') return { ok: false, error: 'Seule une commande payée peut être remboursée.' };
  const viaProvider = order.total_cents > 0 && order.provider !== 'none' && order.payment_method === 'online';
  if (viaProvider) {
    if (!order.provider_payment_id) return { ok: false, error: 'Référence de paiement introuvable : rembourse depuis le tableau de bord du fournisseur.' };
    if (!providerFor(env, order.provider)) return { ok: false, error: 'Fournisseur de paiement non configuré.' };
  }
  if (!(await claimRefund(env.DB, order.id, new Date()))) {
    return { ok: false, error: 'Un remboursement est déjà en cours pour cette commande.' };
  }
  if (viaProvider) {
    try {
      await refundAtProvider(env, order);
    } catch (e) {
      // Le prestataire n'a rien remboursé : on libère le verrou, un nouvel essai est possible tout de suite.
      await env.DB.prepare('UPDATE orders SET refund_started_at = NULL WHERE id = ?1').bind(order.id).run();
      return { ok: false, error: `Le fournisseur a refusé le remboursement : ${e instanceof Error ? e.message : String(e)}` };
    }
  }
  try {
    return await finishRefund(env, order.id, actor, opts);
  } catch (e) {
    // Remboursement fait chez le prestataire, commande pas encore finalisée : le verrou reste, la tâche planifiée termine.
    console.error('finishRefund failed', order.id, redactForLog(e instanceof Error ? e.message : String(e)));
    return { ok: false, error: 'Le remboursement chez le prestataire est fait, mais la commande n’a pas pu être mise à jour : elle le sera automatiquement.' };
  }
}

/**
 * Reprend les remboursements interrompus : verrou expiré, le remboursement a pu être fait chez le prestataire sans que la
 * commande soit finalisée (B-06). Renvoie le nombre de commandes finalisées. Un échec reste en place : nouvel essai au passage suivant.
 */
export async function resumeInterruptedRefunds(env: Env, now = new Date(), limit = 20): Promise<number> {
  const staleBefore = new Date(now.getTime() - REFUND_LEASE_MINUTES * 60_000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT * FROM orders WHERE status = 'paid' AND refund_started_at IS NOT NULL AND refund_started_at <= ?1 ORDER BY refund_started_at ASC LIMIT ?2",
  )
    .bind(staleBefore, limit)
    .all<OrderRow>();
  let done = 0;
  for (const order of results) {
    if (!(await claimRefund(env.DB, order.id, now))) continue;
    try {
      const viaProvider = order.total_cents > 0 && order.provider !== 'none' && order.payment_method === 'online';
      if (viaProvider) await refundAtProvider(env, order);
      await finishRefund(env, order.id, 'system', {});
      done++;
    } catch (e) {
      console.error('resumeInterruptedRefunds failed', order.id, redactForLog(e instanceof Error ? e.message : String(e)));
    }
  }
  return done;
}

/** Passe en "expired" les réservations dont le délai est dépassé. Renvoie le nombre libéré. */
export async function expireStaleOrders(db: D1Database, nowStr: string): Promise<number> {
  const r = await db
    .prepare("UPDATE orders SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?1")
    .bind(nowStr)
    .run();
  return r.meta.changes;
}

/** Nombre d'essais de fermeture avant abandon. La tâche planifiée tourne toutes les 10 min : environ 4 h d'essais (B-05). */
export const MAX_CLOSE_ATTEMPTS = 24;

/**
 * Ferme chez le prestataire les paiements des réservations expirées (Mollie : expiration non réglable, un acheteur pourrait
 * encore payer 1 h après). File équitable (B-05) : les paiements qui ont le moins échoué passent d'abord, un paiement qui
 * échoue sans cesse ne bloque plus les autres, et l'abandon après MAX_CLOSE_ATTEMPTS évite les essais sans fin
 * (un paiement resté ouvert reste couvert par la réconciliation, B-02). Renvoie le nombre de paiements fermés.
 */
export async function closeExpiredProviderSessions(env: Env, limit = 20): Promise<number> {
  const { results } = await env.DB.prepare(
    `SELECT id, provider, provider_session_id, provider_close_attempts FROM orders
     WHERE status = 'expired' AND provider_closed = 0 AND provider_session_id IS NOT NULL
       AND provider IN ('mollie', 'stripe') AND provider_close_attempts < ?2
     ORDER BY provider_close_attempts ASC, id ASC LIMIT ?1`,
  )
    .bind(limit, MAX_CLOSE_ATTEMPTS)
    .all<{ id: number; provider: string; provider_session_id: string; provider_close_attempts: number }>();
  let closed = 0;
  for (const o of results) {
    const provider = providerFor(env, o.provider);
    let failure: string | null = provider ? null : 'prestataire non configuré';
    if (provider) {
      try {
        await provider.expireSession(o.provider_session_id);
      } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
      }
    }
    if (failure === null) {
      await env.DB.prepare('UPDATE orders SET provider_closed = 1 WHERE id = ?1').bind(o.id).run();
      closed++;
      continue;
    }
    const attempts = o.provider_close_attempts + 1;
    await env.DB.prepare('UPDATE orders SET provider_close_attempts = ?2 WHERE id = ?1').bind(o.id, attempts).run();
    console.error('closeExpiredProviderSessions failed', o.id, attempts, redactForLog(failure));
    if (attempts >= MAX_CLOSE_ATTEMPTS) {
      await audit(env.DB, 'system', 'payment.close_abandoned', 'order', o.id, { provider: o.provider, attempts });
    }
  }
  return closed;
}

// ---------- Anti-abus ----------

/** Compteur par fenêtre de temps. Renvoie true si la limite est dépassée. */
export async function rateLimited(db: D1Database, key: string, limit: number, windowSec: number, nowMs = Date.now()): Promise<boolean> {
  const win = Math.floor(nowMs / 1000 / windowSec);
  const row = await db
    .prepare(
      'INSERT INTO rate_limits (key, window, count) VALUES (?1, ?2, 1) ON CONFLICT(key, window) DO UPDATE SET count = count + 1 RETURNING count',
    )
    .bind(key, win)
    .first<{ count: number }>();
  return (row?.count ?? 1) > limit;
}

export async function purgeOldRateLimits(db: D1Database, nowMs = Date.now()): Promise<void> {
  const cutoff = new Date(nowMs - 2 * 86400_000).toISOString();
  await db.prepare('DELETE FROM rate_limits WHERE at < ?1').bind(cutoff).run();
}
