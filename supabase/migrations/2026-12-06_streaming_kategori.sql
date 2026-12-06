-- 2026-12-06 — Kategorin "streaming" för topplista och referensrad på
-- /vara-tjanster/streaming-och-hybridmoten/.
--
-- Kategorin skapas TOM: rubriken är "Våra mest bokade paket" och ska bara
-- visa det vi faktiskt hyrt ut. Grupper och produkter läggs till i
-- /admin/topplistor/ och uppdrag i /admin/referenscase/ när de första
-- streamingjobben är levererade. Utan rader renderar sidan ingenting.
--
-- Kör i Supabase SQL editor:
-- https://supabase.com/dashboard/project/ejhhgqvtvsmiwxygfqbu/editor

BEGIN;

INSERT INTO content_categories (slug, label, hub_path, popular_heading, cases_lead, sort_order, active)
VALUES ('streaming', 'Streaming & hybridmöten', '/vara-tjanster/streaming-och-hybridmoten/',
        'Våra mest bokade paket', 'Hybridmöten och sändningar vi kört i Stockholm.', 95, TRUE)
ON CONFLICT (slug) DO UPDATE SET
  label = EXCLUDED.label, hub_path = EXCLUDED.hub_path,
  popular_heading = EXCLUDED.popular_heading, cases_lead = EXCLUDED.cases_lead,
  active = TRUE, updated_at = NOW();

COMMIT;
