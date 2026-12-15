-- 2026-12-15 — Ny referenskund: Stenmagasinet (Täby)
--
-- Visas i referenslistan (/referenser/) och som lokal kund på
-- /hyra-ljud-scen-taby/ (clients.ort = 'Täby', namnet som i orter.json).
-- Kräver kolumnen ort — se 2026-12-15_kunder_per_ort.sql.
-- Körs i Supabase SQL editor. Kan köras flera gånger.

BEGIN;

INSERT INTO clients (id, name, category, ort, sort_order, active)
SELECT 'cli-stenmagasinet', 'Stenmagasinet', 'naringsliv', 'Täby',
       COALESCE(MAX(sort_order), 0) + 1, TRUE
FROM clients
ON CONFLICT (id) DO UPDATE SET ort = EXCLUDED.ort, active = TRUE, updated_at = NOW();

-- Kontroll: ska ge en rad
SELECT id, name, category, ort, active FROM clients WHERE id = 'cli-stenmagasinet';

COMMIT;
