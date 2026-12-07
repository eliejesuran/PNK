// SPDX-License-Identifier: AGPL-3.0-or-later
// Conditions générales : trois langues cohérentes, coordonnées lues dans les réglages (jamais écrites dans le code).
import { describe, expect, it } from 'vitest';
import { CGU, CGU_VARIABLES, resolveCgu } from '../src/legal';
import { CGU_EN } from '../src/legal/cgu-en';
import { CGU_FR } from '../src/legal/cgu-fr';
import { CGU_NL } from '../src/legal/cgu-nl';
import type { CguDoc } from '../src/legal/types';
import type { Settings } from '../src/services/settings';

/** Toutes les chaînes d’un texte juridique, titres compris. */
function allStrings(doc: CguDoc): string[] {
  return [
    doc.title,
    doc.summaryTitle,
    doc.identityTitle,
    doc.missing,
    ...doc.intro,
    ...doc.summary,
    ...doc.sections.flatMap((s) => [s.title, ...s.body]),
  ];
}

const FULL: Settings = {
  org_name: 'Nom affiché',
  org_legal_name: 'ORGANISATION TEST ASBL',
  org_address: 'Rue Exemple 1' + '\n' + '1000 Bruxelles',
  org_company_number: '0123.456.789',
  org_vat_number: '',
  org_email: 'contact@exemple.test',
  legal_email: 'legal@exemple.test',
  org_phone: '+32 2 000 00 00',
  org_website: 'https://exemple.test',
  timezone: 'Europe/Brussels',
  currency: 'EUR',
  default_vat_bp: 0,
  default_lang: 'fr',
  invoice_prefix: 'SWAMP',
  invoice_footer: '',
  terms_url: '',
};

const EMPTY: Settings = { ...FULL, org_name: 'The Swamp', org_legal_name: '', org_address: '', org_company_number: '', org_email: '', legal_email: '', org_phone: '', org_website: '' };

describe('conditions générales : structure', () => {
  it('les trois langues ont le même plan (mêmes articles, même nombre de paragraphes d’introduction et de résumé)', () => {
    const numbers = (d: CguDoc) => d.sections.map((s) => s.title.split('.')[0]);
    expect(numbers(CGU_EN)).toEqual(numbers(CGU_FR));
    expect(numbers(CGU_NL)).toEqual(numbers(CGU_FR));
    expect(CGU_EN.intro.length).toBe(CGU_FR.intro.length);
    expect(CGU_NL.intro.length).toBe(CGU_FR.intro.length);
    expect(CGU_EN.summary.length).toBe(CGU_FR.summary.length);
    expect(CGU_NL.summary.length).toBe(CGU_FR.summary.length);
  });

  it('aucun texte vide, et les articles font plus d’un paragraphe', () => {
    for (const lang of ['fr', 'en', 'nl'] as const) {
      for (const s of CGU[lang].sections) {
        expect(s.body.length, `${lang} ${s.title}`).toBeGreaterThan(0);
        for (const p of s.body) expect(p.trim().length, `${lang} ${s.title}`).toBeGreaterThan(10);
      }
      for (const str of allStrings(CGU[lang])) expect(str.trim().length).toBeGreaterThan(0);
    }
  });

  it('seules les variables prévues apparaissent entre accolades (pas de faute de frappe)', () => {
    const known = new Set<string>(CGU_VARIABLES);
    for (const lang of ['fr', 'en', 'nl'] as const) {
      for (const str of allStrings(CGU[lang])) {
        for (const m of str.matchAll(/\{([^}]*)\}/g)) expect(known.has(m[1]!), `${lang} : {${m[1]}} inconnue`).toBe(true);
      }
    }
  });

  it('aucune coordonnée ni nom d’organisation réel dans le code des conditions', () => {
    for (const lang of ['fr', 'en', 'nl'] as const) {
      for (const str of allStrings(CGU[lang])) {
        expect(str).not.toMatch(/@/);
        expect(str.toLowerCase()).not.toMatch(/b\.?u\.?n\.?k|brussels unlimited|brusselsunlimited|pnk/);
      }
    }
  });
});

describe('conditions générales : remplissage depuis les réglages', () => {
  it('les coordonnées saisies apparaissent dans le texte, dans la langue demandée', () => {
    const fr = resolveCgu('fr', FULL);
    const text = JSON.stringify(fr);
    expect(text).toContain('ORGANISATION TEST ASBL');
    expect(text).toContain('Rue Exemple 1, 1000 Bruxelles');
    expect(text).toContain('0123.456.789');
    expect(text).toContain('legal@exemple.test');
    expect(text).toContain('Nom affiché'); // {org_name} dans la clause de propriété intellectuelle
    expect(fr.identity.email).toBe('legal@exemple.test');
    expect(JSON.stringify(resolveCgu('en', FULL))).toContain('ORGANISATION TEST ASBL');
    expect(JSON.stringify(resolveCgu('nl', FULL))).toContain('legal@exemple.test');
  });

  it('pas d’accolade brute restante, quel que soit le réglage', () => {
    for (const s of [FULL, EMPTY]) {
      for (const lang of ['fr', 'en', 'nl'] as const) {
        expect(JSON.stringify(resolveCgu(lang, s))).not.toMatch(/\{[a-z_]+\}/);
      }
    }
  });

  it('information manquante : texte de remplacement visible, jamais un trou silencieux', () => {
    const r = resolveCgu('fr', EMPTY);
    expect(r.identity.legalName).toBe('');
    expect(r.identity.companyNumber).toBe('');
    expect(r.missing).toBe(CGU_FR.missing);
    expect(JSON.stringify(r)).toContain(CGU_FR.missing);
  });

  it('le contact juridique retombe sur l’email de contact si rien n’est prévu', () => {
    const r = resolveCgu('fr', { ...FULL, legal_email: '' });
    expect(r.identity.email).toBe('contact@exemple.test');
    expect(JSON.stringify(r)).toContain('contact@exemple.test');
  });

  it('la date de mise à jour est lisible dans la langue demandée', () => {
    expect(resolveCgu('fr', FULL).updatedLabel).toMatch(/2026/);
    expect(resolveCgu('fr', FULL).updatedLabel).toMatch(/décembre/);
    expect(resolveCgu('en', FULL).updatedLabel).toMatch(/December/);
    expect(resolveCgu('nl', FULL).updatedLabel).toMatch(/december/);
  });

  it('les paragraphes « - » deviennent des listes, les autres des paragraphes', () => {
    const sec = resolveCgu('fr', FULL).sections.find((s) => s.title.startsWith('1.'))!;
    expect(sec.blocks.some((b) => b.list)).toBe(true);
    expect(sec.blocks.every((b) => b.items.length > 0)).toBe(true);
    expect(sec.blocks.find((b) => b.list)!.items[0]!.startsWith('« Billetterie »')).toBe(true);
  });
});

describe('conditions générales : revente et factures', () => {
  const section = (doc: CguDoc, prefix: string) => doc.sections.find((s) => s.title.startsWith(prefix))!.body.join(' ');

  it('la revente ne peut pas dépasser le prix d’achat, frais de transaction compris (article 10), dans les trois langues', () => {
    expect(section(CGU_FR, '10.')).toMatch(/Revente[\s\S]*prix d’achat[\s\S]*frais de transaction/);
    expect(section(CGU_EN, '10.')).toMatch(/Resale[\s\S]*price paid[\s\S]*transaction fees/);
    expect(section(CGU_NL, '10.')).toMatch(/Doorverkoop[\s\S]*betaalde prijs[\s\S]*transactiekosten/);
  });

  it('aucune marge : la règle est écrite en toutes lettres dans les trois langues', () => {
    expect(section(CGU_FR, '10.')).toMatch(/Aucune marge n’est admise/);
    expect(section(CGU_EN, '10.')).toMatch(/No mark-up is allowed/);
    expect(section(CGU_NL, '10.')).toMatch(/geen enkele marge toegestaan/);
  });

  it('le résumé et l’article sur l’usage reprennent la même limite', () => {
    expect(CGU_FR.summary.join(' ')).toMatch(/revente[^.]*frais de transaction/);
    expect(CGU_EN.summary.join(' ')).toMatch(/Resale[^.]*transaction fees/);
    expect(CGU_NL.summary.join(' ')).toMatch(/Doorverkoop[^.]*transactiekosten/);
    expect(section(CGU_FR, '4.')).toMatch(/plafond fixé à la section 10/);
    expect(section(CGU_EN, '4.')).toMatch(/cap set in section 10/);
    expect(section(CGU_NL, '4.')).toMatch(/plafond van artikel 10/);
  });

  it('le refus de remboursement vise la revente au-delà du plafond, pas la simple cession', () => {
    expect(section(CGU_FR, '12.')).toMatch(/revendu au-delà du plafond prévu à la section 10/);
    expect(section(CGU_EN, '12.')).toMatch(/resold above the cap in section 10/);
    expect(section(CGU_NL, '12.')).toMatch(/doorverkocht boven het plafond van artikel 10/);
  });

  it('pas de note de crédit : la correction des factures reste tracée, sans document de crédit', () => {
    for (const doc of [CGU_FR, CGU_EN, CGU_NL]) {
      expect(JSON.stringify(doc)).not.toMatch(/note de crédit|credit note|creditnota|note de credit/i);
    }
    expect(section(CGU_FR, '9.')).toMatch(/traçable/);
    expect(section(CGU_EN, '9.')).toMatch(/traceable/);
    expect(section(CGU_NL, '9.')).toMatch(/traceerbare/);
  });
});
