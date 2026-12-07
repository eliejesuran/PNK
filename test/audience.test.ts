// SPDX-License-Identifier: AGPL-3.0-or-later
// Pixel de suivi anonyme (first-party) : un compteur par jour et par type de page, sans témoin, sans adresse IP, sans identifiant.
import { beforeEach, describe, expect, it } from 'vitest';
import { dayKey } from '../src/lib/time';
import { audienceStats } from '../src/services/audience';
import { e, http, resetData, seedEvent } from './helpers';

const env = e as unknown as Record<string, string | undefined>;
const TZ = 'Europe/Brussels';
const today = () => dayKey(new Date().toISOString(), TZ);
const views = async (kind: string, ref = '') =>
  (await e.DB.prepare('SELECT views FROM page_views WHERE day = ?1 AND kind = ?2 AND ref = ?3').bind(today(), kind, ref).first<{ views: number }>())?.views ?? 0;
const total = async () => (await e.DB.prepare('SELECT COALESCE(SUM(views), 0) AS n FROM page_views').first<{ n: number }>())!.n;
const px = (query: string, headers: Record<string, string> = {}) => http(`/px.gif${query}`, { headers });

beforeEach(async () => {
  await resetData();
  env.DEV_USER_EMAIL = 'owner@swamp.test';
});

describe('comptage', () => {
  it('une vue est comptée pour le jour courant ; l’image 1×1 est renvoyée sans témoin', async () => {
    const res = await px('?p=home');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/gif');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(Array.from(new Uint8Array(await res.arrayBuffer()).slice(0, 3))).toEqual([0x47, 0x49, 0x46]); // « GIF »
    await px('?p=home');
    expect(await views('home')).toBe(2);
  });

  it('chaque type de page a son propre compteur', async () => {
    await px('?p=home');
    await px('?p=cgu');
    await px('?p=order');
    expect([await views('home'), await views('cgu'), await views('order')]).toEqual([1, 1, 1]);
    expect(await total()).toBe(3);
  });

  it('un concert est compté avec son identifiant', async () => {
    const s = await seedEvent({ slug: 'pixel-concert' });
    await px(`?p=event&e=${s.eventId}`);
    await px(`?p=event&e=${s.eventId}`);
    expect(await views('event', String(s.eventId))).toBe(2);
  });

  it('une référence invalide, inutile ou inconnue n’est jamais comptée, mais l’image est toujours renvoyée', async () => {
    await seedEvent({ slug: 'pixel-ref' });
    const queries = ['?p=event', '?p=event&e=abc', '?p=event&e=0', '?p=event&e=-3', '?p=event&e=1.5', '?p=event&e=987654', '?p=home&e=5', '?p=order&e=7', '?p=admin', '?p=', ''];
    for (const q of queries) expect((await px(q)).status, q).toBe(200);
    expect(await total()).toBe(0);
  });

  it('« Ne pas suivre » (DNT) ou GPC : rien n’est compté, l’image est tout de même renvoyée', async () => {
    expect((await px('?p=home', { DNT: '1' })).status).toBe(200);
    expect((await px('?p=home', { 'Sec-GPC': '1' })).status).toBe(200);
    expect(await total()).toBe(0);
    await px('?p=home', { DNT: '0' });
    expect(await views('home')).toBe(1);
  });
});

describe('pages publiques : pixel sans jeton', () => {
  it('l’accueil, les conditions et la page d’un concert portent leur pixel, avec la référence du concert', async () => {
    const s = await seedEvent({ slug: 'pixel-pages' });
    const pixelOf = (kind: string) => new RegExp(`<img[^>]*src="/px\\.gif\\?p=${kind}"[^>]*referrerpolicy="no-referrer"`);
    expect(await (await http('/')).text()).toMatch(pixelOf('home'));
    expect(await (await http('/cgu')).text()).toMatch(pixelOf('cgu'));
    expect(await (await http(`/e/${s.slug}`)).text()).toMatch(new RegExp(`src="/px\\.gif\\?p=event(&amp;|&)e=${s.eventId}"`));
  });
});

describe('tableau de bord', () => {
  it('affiche les pages vues de la période et les concerts les plus consultés', async () => {
    const s = await seedEvent({ slug: 'pixel-dashboard' });
    await px(`?p=event&e=${s.eventId}`);
    await px(`?p=event&e=${s.eventId}`);
    await px('?p=home');
    await http('/admin'); // première connexion : propriétaire (BOOTSTRAP_OWNERS)
    const html = await (await http('/admin')).text();
    expect(html).toContain('Audience du site');
    expect(html).toContain('Pages vues');
    expect(html).toMatch(/<td>Accueil<\/td>\s*<td class="num">1<\/td>/);
    expect(html).toMatch(/<td>Concert<\/td>\s*<td class="num">2<\/td>/);
    expect(html).toContain('Les Sales Gosses');
    expect(html).toContain(`href="/admin/events/${s.eventId}"`);
  });

  it('la période exclut les jours antérieurs ; « depuis le début » les compte tous', async () => {
    await e.DB.prepare("INSERT INTO page_views (day, kind, ref, views) VALUES ('2020-01-01', 'home', '', 7)").run();
    await px('?p=home');
    const since = dayKey(new Date(Date.now() - 29 * 86400_000).toISOString(), TZ);
    expect((await audienceStats(e.DB, since)).total).toBe(1);
    expect((await audienceStats(e.DB, null)).total).toBe(8);
  });
});
