// SPDX-License-Identifier: AGPL-3.0-or-later
// Nom, logo, mise en page (fenêtres, bandeau, mode nuit), conditions intégrées et contact juridique.
import { exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { newTicketCode, normalizeTicketCode, qrPayload } from '../src/lib/ids';
import { e, http, resetData, seedEvent } from './helpers';

const env = e as unknown as Record<string, string | undefined>;

async function setSetting(key: string, value: string) {
  await e.DB.prepare('INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
}

beforeEach(async () => {
  await resetData();
  env.DEV_USER_EMAIL = 'owner@swamp.test';
});

describe('nom et identité', () => {
  it('le nom par défaut est The Swamp : titre, en-tête, sans trace de l’ancien nom', async () => {
    const html = await (await http('/')).text();
    expect(html).toContain('<title>The Swamp — Prochains concerts</title>');
    expect(html).toContain('<span>The Swamp</span>');
    expect(html).not.toMatch(/PNK/);
  });

  it('un réglage vide retombe sur The Swamp', async () => {
    await e.DB.prepare("DELETE FROM settings WHERE key = 'org_name'").run();
    expect(await (await http('/')).text()).toContain('<title>The Swamp — Prochains concerts</title>');
  });

  it('le back-office porte le même nom et le même logo', async () => {
    const html = await (await http('/admin')).text();
    expect(html).toContain('src="/assets/img/the-swamp-logo.jpeg"');
    expect(html).toContain('<span>The Swamp</span>');
    expect(html).toContain('data-theme-toggle');
  });
});

describe('mise en page', () => {
  it('accueil : logo, bandeau défilant, mode nuit, feuille et script de thème', async () => {
    await seedEvent({ slug: 'bandeau' });
    const html = await (await http('/')).text();
    expect(html).toContain('src="/assets/img/the-swamp-logo.jpeg"');
    expect(html).toContain('class="ticker"');
    expect(html).toContain('Prochain concert');
    expect(html).toContain('data-theme-toggle');
    expect(html).toContain('<script src="/assets/theme.js"></script>');
    expect(html).toContain('href="/assets/swamp.css"');
  });

  it('bandeau sans concert : message de repli au nom de la billetterie', async () => {
    expect(await (await http('/')).text()).toContain('!! The Swamp //');
  });

  it('aucun style ni script en ligne sur les pages publiques (CSP stricte)', async () => {
    await seedEvent({ slug: 'csp-test' });
    for (const path of ['/', '/?lang=en', '/cgu', '/cgu?lang=en', '/cgu?lang=nl', '/e/csp-test', '/e/csp-test?lang=nl']) {
      const res = await http(path);
      expect(res.status, path).toBe(200);
      const html = await res.text();
      expect(html, `${path} : style en ligne`).not.toMatch(/<[a-zA-Z][^>]*\sstyle=/);
      expect(html, `${path} : script en ligne`).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
      expect(res.headers.get('content-security-policy') ?? '', path).toContain("style-src 'self'");
    }
  });

  it('le scanner et le back-office gardent les en-têtes de sécurité', async () => {
    const res = await http('/admin');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('content-security-policy') ?? '').toContain("frame-ancestors 'none'");
  });
});

describe('conditions intégrées et contact juridique', () => {
  it('/cgu répond dans les trois langues et annonce la bonne langue', async () => {
    const fr = await (await http('/cgu')).text();
    expect(fr).toContain('<html lang="fr">');
    expect(fr).toContain('Conditions générales d’utilisation et de vente');
    const en = await (await http('/cgu?lang=en')).text();
    expect(en).toContain('<html lang="en">');
    expect(en).toContain('Terms of use and sale');
    const nl = await (await http('/cgu?lang=nl')).text();
    expect(nl).toContain('<html lang="nl">');
    expect(nl).toContain('Algemene voorwaarden voor gebruik en verkoop');
  });

  it('sans réglage, le lien des conditions pointe vers la page intégrée', async () => {
    const html = await (await http('/')).text();
    expect(html).toContain('href="/cgu"');
    expect((await http('/e/absent')).status).toBe(404);
  });

  it('une URL de conditions externes remplace le lien intégré', async () => {
    await setSetting('terms_url', 'https://exemple.test/cgv');
    const html = await (await http('/')).text();
    expect(html).toContain('href="https://exemple.test/cgv"');
    expect(html).not.toContain('href="/cgu"');
  });

  it('pied de page et contact : le contact juridique est affiché, sinon l’email de contact', async () => {
    await setSetting('org_email', 'contact@exemple.test');
    await setSetting('legal_email', 'legal@exemple.test');
    expect(await (await http('/cgu')).text()).toContain('href="mailto:legal@exemple.test"');
    await setSetting('legal_email', '');
    expect(await (await http('/cgu')).text()).toContain('href="mailto:contact@exemple.test"');
  });

  it('la page des conditions affiche la date de mise à jour, le sommaire et l’identité', async () => {
    await setSetting('org_legal_name', 'ORGANISATION TEST ASBL');
    await setSetting('org_company_number', '0123.456.789');
    const html = await (await http('/cgu')).text();
    expect(html).toContain('Mise à jour le 7 décembre 2026');
    expect(html).toContain('href="#art-24"');
    expect(html).toContain('ORGANISATION TEST ASBL');
    expect(html).toContain('0123.456.789');
  });

  it('le réglage du contact juridique est validé à l’enregistrement', async () => {
    await http('/admin'); // première connexion : propriétaire (BOOTSTRAP_OWNERS)
    const base = {
      org_name: 'The Swamp',
      org_legal_name: '',
      org_address: '',
      org_company_number: '',
      org_email: '',
      org_phone: '',
      org_website: '',
      default_vat: '0',
      timezone: 'Europe/Brussels',
      default_lang: 'fr',
      invoice_prefix: 'SWAMP',
      invoice_footer: '',
      terms_url: '',
    };
    expect((await http('/admin/settings', { form: { ...base, legal_email: 'pas-une-adresse' } })).status).toBe(400);
    expect((await http('/admin/settings', { form: { ...base, legal_email: 'Legal@Exemple.test' } })).status).toBe(303);
    expect(await e.DB.prepare("SELECT value FROM settings WHERE key = 'legal_email'").first()).toEqual({ value: 'legal@exemple.test' });
  });
});

describe('billets : préfixe du QR code', () => {
  it('le QR commence par SWAMP:, et les billets de test PNK: restent acceptés au scanner', () => {
    const c = newTicketCode();
    expect(qrPayload(c)).toBe(`SWAMP:${c}`);
    expect(normalizeTicketCode(qrPayload(c))).toBe(c);
    expect(normalizeTicketCode(`PNK:${c}`)).toBe(c);
    expect(normalizeTicketCode(`pnk: ${c}`)).toBe(c);
  });

  it('une route inconnue ne renvoie jamais le moteur d’erreur', async () => {
    const worker = (exports as unknown as { default: { fetch(r: Request): Promise<Response> } }).default;
    const res = await worker.fetch(new Request('http://localhost/cette-page-nexiste-pas'));
    expect(res.status).toBe(404);
  });
});
