-- PNK — raison d'un échec de paiement, affichée dans le back-office (message du prestataire, sans secret).
-- SPDX-License-Identifier: AGPL-3.0-or-later

ALTER TABLE orders ADD COLUMN provider_error TEXT NOT NULL DEFAULT '';
