// SPDX-License-Identifier: AGPL-3.0-or-later
// Conditions générales : un texte par langue, rempli avec les coordonnées saisies dans les réglages (jamais dans le code).

import type { Lang } from '../env';
import type { Settings } from '../services/settings';
import { CGU_EN } from './cgu-en';
import { CGU_FR } from './cgu-fr';
import { CGU_NL } from './cgu-nl';
import type { CguDoc } from './types';

export const CGU: Record<Lang, CguDoc> = { fr: CGU_FR, en: CGU_EN, nl: CGU_NL };

/** Variables reconnues dans les textes : {legal_name}, {address}… Toute autre accolade reste telle quelle. */
export const CGU_VARIABLES = ['org_name', 'legal_name', 'address', 'company_number', 'legal_email', 'phone', 'website'] as const;

const LOCALE: Record<Lang, string> = { fr: 'fr-BE', en: 'en-GB', nl: 'nl-BE' };

export interface ResolvedBlock {
  list: boolean;
  items: string[];
}

export interface ResolvedSection {
  title: string;
  blocks: ResolvedBlock[];
}

export interface ResolvedCgu {
  title: string;
  /** Texte affiché si une information n’est pas encore renseignée. */
  missing: string;
  updatedLabel: string;
  intro: string[];
  summaryTitle: string;
  summary: string[];
  identityTitle: string;
  identity: { legalName: string; address: string; companyNumber: string; vatNumber: string; email: string; phone: string; website: string };
  sections: ResolvedSection[];
}

/** Valeurs des variables, déduites des réglages. Vide = non renseigné. */
export function cguValues(s: Settings): Record<(typeof CGU_VARIABLES)[number], string> {
  return {
    org_name: s.org_name,
    legal_name: s.org_legal_name || s.org_name,
    address: s.org_address.replace(/\s*\n\s*/g, ', ').trim(),
    company_number: s.org_company_number,
    legal_email: s.legal_email || s.org_email,
    phone: s.org_phone,
    website: s.org_website,
  };
}

function fill(text: string, values: Record<string, string>, missing: string): string {
  return text.replace(/\{([a-z_]+)\}/g, (whole, key: string) => (key in values ? values[key] || missing : whole));
}

/** Texte complet prêt à afficher, dans la langue demandée, avec les coordonnées de l'organisation. */
export function resolveCgu(lang: Lang, s: Settings): ResolvedCgu {
  const doc = CGU[lang];
  const v = cguValues(s);
  const f = (text: string) => fill(text, v, doc.missing);
  const updatedLabel = new Intl.DateTimeFormat(LOCALE[lang], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Brussels',
  }).format(new Date(`${doc.updated}T12:00:00Z`));
  return {
    title: doc.title,
    missing: doc.missing,
    updatedLabel,
    intro: doc.intro.map(f),
    summaryTitle: doc.summaryTitle,
    summary: doc.summary.map(f),
    identityTitle: doc.identityTitle,
    identity: {
      legalName: s.org_legal_name,
      address: v.address,
      companyNumber: v.company_number,
      vatNumber: s.org_vat_number,
      email: v.legal_email,
      phone: v.phone,
      website: v.website,
    },
    sections: doc.sections.map((sec) => {
      const blocks: ResolvedBlock[] = [];
      for (const raw of sec.body) {
        const text = f(raw);
        const isItem = raw.startsWith('- ');
        const item = isItem ? text.slice(2) : text;
        const last = blocks[blocks.length - 1];
        if (isItem && last?.list) last.items.push(item);
        else blocks.push({ list: isItem, items: [item] });
      }
      return { title: sec.title, blocks };
    }),
  };
}
