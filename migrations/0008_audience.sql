-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Pixel de suivi anonyme (first-party) : compteurs de pages vues par jour, type de page et référence (id du concert).
-- Aucun identifiant de visiteur, aucune adresse IP, aucun témoin.
CREATE TABLE page_views (
  day   TEXT NOT NULL,
  kind  TEXT NOT NULL CHECK (kind IN ('home', 'event', 'cgu', 'order')),
  ref   TEXT NOT NULL DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  PRIMARY KEY (day, kind, ref)
);
