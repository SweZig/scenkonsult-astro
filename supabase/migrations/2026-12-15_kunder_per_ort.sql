-- 2026-12-15 — Kunder per ort (ortssidornas "Kunder vi levererat till i …")
--
-- Ortssidorna (src/pages/hyra-ljud-scen-[ort].astro) visar kunder som har
-- clients.ort = ortens namn (getClientsByOrt i src/utils/clients.ts). Kolumnen
-- har lästs av generate-clients.mjs och admin sedan tidigare, men ingen
-- migration lade till den — admin och generatorn faller tillbaka utan den.
--
-- Körs i Supabase SQL editor. Kan köras flera gånger.
-- Därefter: spara något i /admin/referenser/ (eller pusha) så byggs sajten om.

BEGIN;

ALTER TABLE clients ADD COLUMN IF NOT EXISTS ort TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;

-- Ortens namn exakt som i src/data/orter.json → "namn"
UPDATE clients SET ort = 'Tyresö'  WHERE name = 'Tyresö Kommun';
UPDATE clients SET ort = 'Haninge' WHERE name = 'Haninge Kommun';
UPDATE clients SET ort = 'Solna'   WHERE name IN ('Solna Stad', 'Solna Tingsrätt');
UPDATE clients SET ort = 'Värmdö'  WHERE name = 'Bullandö Krog';

-- Kontroll: ska ge fem rader
SELECT name, ort FROM clients WHERE ort IS NOT NULL ORDER BY ort, name;

COMMIT;
