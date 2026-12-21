-- 2026-12-21_delbetalningar.sql
-- Delbetalningar på en faktura. Admin registrerar inbetalningar i Faktura-fliken;
-- betalningspåminnelsen (invoice-reminder-send.js) gäller sedan bara restbeloppet.
-- Regeln står i src/lib/delbetalning.cjs.
-- Idempotent — säker att köra flera gånger. Kör FÖRE push av koden.

-- [{ belopp_ore, datum (YYYY-MM-DD), notering, registrerad (ISO) }]
ALTER TABLE carts ADD COLUMN IF NOT EXISTS invoice_payments jsonb NOT NULL DEFAULT '[]'::jsonb;
