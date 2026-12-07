-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Renommage : la billetterie s’appelle The Swamp. Ne remplace que les valeurs par défaut « PNK » (jamais un réglage choisi).
UPDATE settings SET value = 'The Swamp' WHERE key = 'org_name' AND value = 'PNK';
UPDATE settings SET value = 'SWAMP' WHERE key = 'invoice_prefix' AND value = 'PNK';
