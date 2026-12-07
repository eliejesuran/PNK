// SPDX-License-Identifier: AGPL-3.0-or-later
// Mesure d'audience anonyme (pixel de suivi first-party) : compteurs de pages vues par jour, type de page et référence
// (identifiant du concert). Aucun identifiant de visiteur, aucune adresse IP, aucun témoin : seulement des totaux.

export const PIXEL_KINDS = ['home', 'event', 'cgu', 'order'] as const;
export type PixelKind = (typeof PIXEL_KINDS)[number];

export interface Pixel {
  kind: PixelKind;
  /** Identifiant du concert pour kind = 'event', vide sinon. */
  ref: string;
}

const KINDS = new Set<string>(PIXEL_KINDS);

/** Valide les paramètres du pixel. Renvoie null si la requête ne correspond à aucune vue de page reconnue. */
export function parsePixel(kind: string | undefined, ref: string | undefined): Pixel | null {
  if (!kind || !KINDS.has(kind)) return null;
  if (kind === 'event') return /^[1-9][0-9]{0,9}$/.test(ref ?? '') ? { kind: 'event', ref: ref! } : null;
  if (ref) return null; // une référence n'a de sens que pour un concert
  return { kind: kind as PixelKind, ref: '' };
}

/** Compte une vue de page pour le jour donné (AAAA-MM-JJ). Ne lève jamais d'erreur : le pixel doit toujours répondre. */
export async function countPageView(db: D1Database, day: string, pixel: Pixel): Promise<void> {
  try {
    // Un concert qui n'existe pas n'a pas de page : on ne le compte pas, sinon n'importe quel numéro remplirait la table.
    if (pixel.kind === 'event' && !(await db.prepare('SELECT 1 AS ok FROM events WHERE id = ?1').bind(Number(pixel.ref)).first())) return;
    await db
      .prepare('INSERT INTO page_views (day, kind, ref, views) VALUES (?1, ?2, ?3, 1) ON CONFLICT(day, kind, ref) DO UPDATE SET views = views + 1')
      .bind(day, pixel.kind, pixel.ref)
      .run();
  } catch (e) {
    console.error('page view not counted', e instanceof Error ? e.message : String(e));
  }
}

export interface AudienceStats {
  total: number;
  /** Une ligne par type de page, même à zéro. */
  byKind: { kind: PixelKind; views: number }[];
  /** Les cinq concerts les plus consultés sur la période. */
  topEvents: { id: number; title: string | null; views: number }[];
}

/** Totaux sur la période (sinceDay inclus, AAAA-MM-JJ ; null = depuis le début). */
export async function audienceStats(db: D1Database, sinceDay: string | null): Promise<AudienceStats> {
  const since = sinceDay ?? '0000-00-00';
  const kinds = await db
    .prepare('SELECT kind, SUM(views) AS views FROM page_views WHERE day >= ?1 GROUP BY kind')
    .bind(since)
    .all<{ kind: string; views: number }>();
  const byKindMap = new Map(kinds.results.map((r) => [r.kind, Number(r.views)]));
  const byKind = PIXEL_KINDS.map((kind) => ({ kind, views: byKindMap.get(kind) ?? 0 }));
  const top = await db
    .prepare(
      `SELECT CAST(pv.ref AS INTEGER) AS id, e.title AS title, SUM(pv.views) AS views
       FROM page_views pv LEFT JOIN events e ON e.id = CAST(pv.ref AS INTEGER)
       WHERE pv.kind = 'event' AND pv.day >= ?1
       GROUP BY pv.ref ORDER BY views DESC, id ASC LIMIT 5`,
    )
    .bind(since)
    .all<{ id: number; title: string | null; views: number }>();
  return {
    total: byKind.reduce((n, k) => n + k.views, 0),
    byKind,
    topEvents: top.results.map((r) => ({ id: r.id, title: r.title, views: Number(r.views) })),
  };
}
