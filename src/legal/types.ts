// SPDX-License-Identifier: AGPL-3.0-or-later
// Structure des conditions générales. Un texte par langue : cgu-fr.ts (référence), cgu-en.ts, cgu-nl.ts.

export interface CguSection {
  title: string;
  /** Paragraphes. Une ligne qui commence par « - » devient un élément de liste. Variables : {legal_name}, {address}… */
  body: string[];
}

export interface CguDoc {
  title: string;
  /** Date de la version, AAAA-MM-JJ. À changer à chaque modification du texte. */
  updated: string;
  intro: string[];
  summaryTitle: string;
  /** Résumé en langage courant. Il n’a pas de valeur juridique : le texte intégral prévaut. */
  summary: string[];
  identityTitle: string;
  /** Affiché à la place d’une information d’identité qui n’a pas encore été renseignée dans les réglages. */
  missing: string;
  sections: CguSection[];
}
