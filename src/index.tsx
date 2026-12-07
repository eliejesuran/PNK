// SPDX-License-Identifier: AGPL-3.0-or-later
// The Swamp — point d'entrée du Worker : assemblage des routes, sécurité, tâches planifiées.

import { Hono } from 'hono';
import { appContext, viewCtx } from './ctx';
import type { AppEnv, Env } from './env';
import { t } from './i18n';
import { sameOriginOnly, securityHeaders } from './lib/security';
import { redactForLog } from './lib/text';
import { requireRole } from './middleware';
import { adminRoutes } from './routes/admin';
import { opsRoutes } from './routes/admin-ops';
import { publicRoutes } from './routes/public';
import { webhookRoutes } from './routes/webhooks';
import { flushOutbox } from './services/mail';
import { closeExpiredProviderSessions, expireStaleOrders, purgeOldRateLimits, resumeInterruptedRefunds } from './services/orders';
import { ErrorView } from './views/errors';

const app = new Hono<AppEnv>();

app.use('*', securityHeaders);
app.use('*', sameOriginOnly);
app.use('*', appContext);

// Formulaire illisible (multipart cassé, octets invalides) : réponse 400 propre au lieu d'une panne 500.
// Hono garde le résultat du premier parsing : les routes relisent ensuite le même corps sans le relire.
app.use('*', async (c, next) => {
  const writes = c.req.method === 'POST' || c.req.method === 'PUT' || c.req.method === 'PATCH';
  const isForm = /multipart\/form-data|application\/x-www-form-urlencoded/i.test(c.req.header('content-type') ?? '');
  if (writes && isForm && !/^\/(webhooks|api)\//.test(c.req.path)) {
    try {
      await c.req.parseBody();
    } catch {
      const lang = c.get('lang') ?? 'fr';
      return c.html(<ErrorView {...viewCtx(c)} code={400} title={t(lang, 'err.bad_title')} text={t(lang, 'err.bad_text')} />, 400);
    }
  }
  return next();
});

app.route('/', webhookRoutes);

// Site public séparé : le back-office n'existe pas ici (404, sans même révéler qu'il existe). Il vit sur une autre
// adresse protégée par Cloudflare Access (voir docs/DEPLOY.md, « Sans nom de domaine »).
const BACKOFFICE_PATHS = /^\/(admin|scan|api)(\/|$)/;
app.use('*', async (c, next) => {
  if (c.env.SITE_ROLE === 'public' && BACKOFFICE_PATHS.test(c.req.path)) return c.notFound();
  return next();
});

// Gardes d'accès (Cloudflare Access + rôle). Tout ce qui n'est pas listé ici est public.
const manager = requireRole('manager');
const owner = requireRole('owner');
const scanner = requireRole('scanner');
app.use('/admin', manager);
app.use('/admin/*', manager);
app.use('/admin/settings', owner);
app.use('/admin/staff', owner);
app.use('/admin/staff/*', owner);
app.use('/admin/audit', owner);
app.use('/scan', scanner);
app.use('/api/*', scanner);

app.route('/', adminRoutes);
app.route('/', opsRoutes);
app.route('/', publicRoutes);

app.notFound((c) => {
  const lang = c.get('lang') ?? 'fr';
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'not_found' }, 404);
  return c.html(
    <ErrorView {...viewCtx(c)} code={404} title={t(lang, 'err.not_found_title')} text={t(lang, 'err.not_found_text')} />,
    404,
  );
});

app.onError((err, c) => {
  // Chemin et message journalisés sans jeton de commande ni adresse email (B-04).
  console.error('unhandled error', c.req.method, redactForLog(c.req.path), redactForLog(err instanceof Error ? (err.stack ?? err.message) : String(err)));
  const lang = c.get('lang') ?? 'fr';
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'server_error' }, 500);
  try {
    return c.html(
      <ErrorView {...viewCtx(c)} code={500} title={t(lang, 'err.server_title')} text={t(lang, 'err.server_text')} />,
      500,
    );
  } catch {
    return c.text('Erreur serveur', 500);
  }
});

export async function runScheduled(env: Env): Promise<{ expired: number; mailed: number; closed: number; refunds: number }> {
  const now = new Date();
  const expired = await expireStaleOrders(env.DB, now.toISOString());
  const mailed = await flushOutbox(env, now.toISOString());
  const closed = await closeExpiredProviderSessions(env);
  // Remboursements restés à moitié faits (verrou expiré) : on les termine (B-06).
  const refunds = await resumeInterruptedRefunds(env, now);
  await purgeOldRateLimits(env.DB, now.getTime());
  return { expired, mailed, closed, refunds };
}

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduled(env).then((r) => console.log('cron', JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;
