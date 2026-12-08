// SPDX-License-Identifier: AGPL-3.0-or-later
// Garde d'accès du back-office : identité (Cloudflare Access) + rôle minimum requis.

import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Role } from './env';
import { hasRole, identify, resolveStaff } from './lib/auth';
import { DEFAULT_TZ, dayKey } from './lib/time';
import { AdminDenied } from './views/errors';

export function requireRole(min: Role): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const wantsJson = c.req.path.startsWith('/api/');
    const deny = (status: 401 | 403 | 503, message: string) =>
      wantsJson ? c.json({ error: message }, status) : c.html(<AdminDenied code={status} message={message} />, status);

    const id = await identify(c.env, c.req.raw);
    if (!id.ok) return deny(id.status, id.message);
    const nowIso = new Date().toISOString();
    const today = dayKey(nowIso, c.get('settings')?.timezone || DEFAULT_TZ);
    const access = await resolveStaff(c.env, id.email, nowIso, today);
    if (!access.ok) {
      if (access.reason === 'suspended') return deny(403, `L’accès de ${id.email} est suspendu. Un propriétaire peut le rétablir dans Équipe.`);
      if (access.reason === 'expired') {
        const [y, m, d] = (access.until ?? '').split('-');
        return deny(403, `L’accès de ${id.email} a pris fin le ${d}/${m}/${y}. Un propriétaire peut le prolonger dans Équipe.`);
      }
      return deny(403, `${id.email} ne fait pas partie de l’équipe. Demande à un propriétaire de t’ajouter.`);
    }
    const staff = access.staff;
    if (!hasRole(staff, min)) return deny(403, `Ton rôle (${staff.role}) ne permet pas d’accéder à cette page.`);
    c.set('staff', staff);
    return next();
  };
}
