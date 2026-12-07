-- SPDX-License-Identifier: AGPL-3.0-or-later
-- B-05 : nombre d'essais de fermeture chez le prestataire (file équitable, abandon après N essais).
-- B-06 : début du remboursement en cours (verrou). Sans fin, la tâche planifiée reprend le remboursement.
ALTER TABLE orders ADD COLUMN provider_close_attempts INTEGER NOT NULL DEFAULT 0 CHECK (provider_close_attempts >= 0);
ALTER TABLE orders ADD COLUMN refund_started_at TEXT;
