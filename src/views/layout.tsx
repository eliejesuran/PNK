// SPDX-License-Identifier: AGPL-3.0-or-later
// Gabarits de page : public (3 langues) et back-office (français). Style « fenêtres » : bordures franches,
// ombres décalées pleines, étiquettes en capitales espacées. Pas de dégradé doux, pas de coin arrondi.

import { raw } from 'hono/html';
import type { FC, PropsWithChildren } from 'hono/jsx';
import type { Lang, Role, Staff } from '../env';
import { LANGS } from '../env';
import { LANG_NAMES, t } from '../i18n';
import { hasRole } from '../lib/auth';
import type { Pixel } from '../services/audience';

/** Hono n'ajoute pas le doctype tout seul : sans lui, le navigateur passe en mode quirks. */
export const DOCTYPE = raw('<!DOCTYPE html>');

/** Logo de la billetterie (copie web de img/logoTheSWMP.jpeg, 480 px). */
export const LOGO_SRC = '/assets/img/the-swamp-logo.jpeg';

export interface OrgInfo {
  /** Nom affiché de la billetterie. */
  name: string;
  /** Raison sociale de l’organisateur (pied de page, conditions). */
  legalName: string;
  companyNumber: string;
  /** Où se trouvent les conditions (page intégrée /cgu, ou URL choisie dans les réglages). */
  termsUrl: string;
  contactEmail: string;
}

export interface PageProps {
  lang: Lang;
  title: string;
  description?: string;
  org: OrgInfo;
  url: URL;
  noindex?: boolean;
  bodyData?: Record<string, string>;
  scripts?: string[];
  ogImage?: string;
  /** Bandeau défilant sous l’en-tête (page d’accueil). */
  ticker?: string;
  /** Pixel de suivi anonyme : type de page (et concert). Voir services/audience.ts. */
  pixel?: Pixel;
}

function langHref(url: URL, lang: Lang): string {
  const u = new URL(url.toString());
  u.searchParams.set('lang', lang);
  return `${u.pathname}${u.search}`;
}

const Head: FC<{ title: string; description?: string; noindex?: boolean; ogImage?: string }> = ({ title, description, noindex, ogImage }) => (
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    {description ? <meta name="description" content={description} /> : null}
    {noindex ? <meta name="robots" content="noindex, nofollow" /> : null}
    <meta name="theme-color" content="#050505" />
    <meta property="og:title" content={title} />
    {description ? <meta property="og:description" content={description} /> : null}
    {ogImage ? <meta property="og:image" content={ogImage} /> : null}
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    {/* Bloquant et très court : applique le mode nuit avant le premier affichage (pas de flash clair). */}
    <script src="/assets/theme.js"></script>
    <link rel="stylesheet" href="/assets/swamp.css" />
  </head>
);

/** Logo + nom de la billetterie, en lien vers l’accueil (ou vers `href`). */
export const Brand: FC<{ name: string; href?: string; light?: boolean }> = ({ name, href, light }) => (
  <a class={`brand${light ? ' brand-light' : ''}`} href={href ?? '/'}>
    <img src={LOGO_SRC} alt="" width="56" height="56" />
    <span>{name}</span>
  </a>
);

/** Interrupteur « mode nuit » (aria-pressed mis à jour par theme.js). */
export const NightToggle: FC<{ lang: Lang }> = ({ lang }) => (
  <button class="night" type="button" data-theme-toggle aria-pressed="false">
    {t(lang, 'nav.night')}
  </button>
);

/** Bandeau défilant. Le texte est aussi fourni en version lisible par les lecteurs d’écran. */
export const Ticker: FC<{ text: string }> = ({ text }) => (
  <div class="ticker">
    <p class="sr">{text}</p>
    <div class="ticker-run" aria-hidden="true">
      <span>{text}</span>
      <span>{text}</span>
      <span>{text}</span>
      <span>{text}</span>
    </div>
  </div>
);

/** Page publique : en-tête (logo, langues, mode nuit), bandeau facultatif, contenu, pied de page. */
export const Page: FC<PropsWithChildren<PageProps>> = ({ lang, title, description, org, url, noindex, bodyData, scripts, ogImage, ticker, pixel, children }) => (
  <>
  {DOCTYPE}
  <html lang={lang}>
    <Head title={title} description={description} noindex={noindex} ogImage={ogImage} />
    <body {...(bodyData ?? {})}>
      <a class="skip" href="#main">
        {t(lang, 'nav.skip')}
      </a>
      <header class="top">
        <Brand name={org.name} />
        <p class="top-meta">{t(lang, 'home.kicker')}</p>
        <div class="top-tools">
          <NightToggle lang={lang} />
          <nav class="langs" aria-label={t(lang, 'lang.label')}>
            {LANGS.map((l) => (
              <a href={langHref(url, l)} hreflang={l} lang={l} aria-current={l === lang ? 'true' : undefined}>
                {LANG_NAMES[l]}
              </a>
            ))}
          </nav>
        </div>
      </header>
      {ticker ? <Ticker text={ticker} /> : null}
      <main id="main" class="wrap">
        {children}
      </main>
      <footer class="foot">
        <p class="foot-org">
          <b>{org.legalName || org.name}</b>
          {org.companyNumber ? <span> · {t(lang, 'footer.company', { n: org.companyNumber })}</span> : null}
        </p>
        <nav class="foot-links" aria-label={t(lang, 'footer.nav')}>
          {org.termsUrl ? <a href={org.termsUrl}>{t(lang, 'footer.terms')}</a> : null}
          {org.contactEmail ? <a href={`mailto:${org.contactEmail}`}>{t(lang, 'footer.contact')}</a> : null}
          <a href="https://www.gnu.org/licenses/agpl-3.0.html">{t(lang, 'footer.open')}</a>
        </nav>
      </footer>
      <script src="/assets/app.js" defer></script>
      {(scripts ?? []).map((s) => (
        <script src={s} defer></script>
      ))}
      {pixel ? (
        <img
          src={`/px.gif?p=${pixel.kind}${pixel.ref ? `&e=${pixel.ref}` : ''}`}
          alt=""
          width="1"
          height="1"
          hidden
          referrerpolicy="no-referrer"
        />
      ) : null}
    </body>
  </html>
  </>
);

// ---------- Back-office ----------

interface AdminNavItem {
  href: string;
  label: string;
  min: Role;
  match: string;
}

const ADMIN_NAV: AdminNavItem[] = [
  { href: '/admin', label: 'Tableau de bord', min: 'manager', match: '/admin' },
  { href: '/admin/events', label: 'Concerts', min: 'manager', match: '/admin/events' },
  { href: '/admin/venues', label: 'Salles', min: 'manager', match: '/admin/venues' },
  { href: '/admin/orders', label: 'Commandes', min: 'manager', match: '/admin/orders' },
  { href: '/admin/door', label: 'Caisse / invités', min: 'manager', match: '/admin/door' },
  { href: '/admin/reports', label: 'Rapports', min: 'manager', match: '/admin/reports' },
  { href: '/scan', label: 'Scanner', min: 'scanner', match: '/scan' },
  { href: '/admin/settings', label: 'Réglages', min: 'owner', match: '/admin/settings' },
  { href: '/admin/staff', label: 'Équipe', min: 'owner', match: '/admin/staff' },
  { href: '/admin/audit', label: 'Journal', min: 'owner', match: '/admin/audit' },
];

export interface AdminPageProps {
  title: string;
  staff: Staff;
  path: string;
  orgName: string;
  flash?: { kind: 'ok' | 'err' | 'info'; text: string } | null;
  wide?: boolean;
}

function navActive(item: AdminNavItem, path: string): boolean {
  if (item.match === '/admin') return path === '/admin';
  return path === item.match || path.startsWith(`${item.match}/`);
}

export const AdminPage: FC<PropsWithChildren<AdminPageProps>> = ({ title, staff, path, orgName, flash, children }) => (
  <>
  {DOCTYPE}
  <html lang="fr">
    <Head title={`${title} · ${orgName}`} noindex />
    <body class="admin">
      <header class="admin-top no-print">
        <Brand name={orgName} href="/admin" light />
        <nav aria-label="Navigation du back-office">
          {ADMIN_NAV.filter((n) => hasRole(staff, n.min)).map((n) => (
            <a href={n.href} aria-current={navActive(n, path) ? 'page' : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        <div class="admin-tools">
          <NightToggle lang="fr" />
          <span class="who">
            {staff.email} · {staff.role}
          </span>
        </div>
      </header>
      <main id="main" class="wrap">
        {flash ? (
          <div class={`alert ${flash.kind}`} role="status">
            {flash.text}
          </div>
        ) : null}
        {children}
      </main>
      <script src="/assets/app.js" defer></script>
    </body>
  </html>
  </>
);
