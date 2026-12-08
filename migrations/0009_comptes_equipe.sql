-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Comptes du back-office : nom et note affichés dans Équipe ; suspension (sans effacer l'historique du journal) ;
-- fin d'accès (AAAA-MM-JJ, jour inclus, fuseau du site ; NULL = sans limite).
ALTER TABLE staff ADD COLUMN name TEXT NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN disabled_at TEXT;
ALTER TABLE staff ADD COLUMN access_until TEXT;
