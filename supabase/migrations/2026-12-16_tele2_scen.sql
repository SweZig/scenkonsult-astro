-- Tele2: nya scenbilder och rättad text (2026-12-16)
--
-- Scenkonsult levererade enbart scenen (scen, scenkjol, trappsteg). Skärmen och
-- ridån är Tele2:s egna, så caset lämnar bildhubben och texten nämner dem inte.
-- Bildhubben får Solna Näringsliv i stället. På scenhubben ersätter Foodora
-- Storytel, vars bild visar en LED-vägg och inte scenen.
--
-- Kör i Supabase SQL editor INNAN merge till main:
-- https://supabase.com/dashboard/project/ejhhgqvtvsmiwxygfqbu/editor

BEGIN;

UPDATE event_cases SET label = 'Tele2 – Scen', descr = 'Scen med veckad scenkjol och trappsteg',
  categories = ARRAY['scen'], updated_at = NOW()
WHERE id = 'case-tele2-scenpodie';

DELETE FROM event_case_hub WHERE case_id = 'case-tele2-scenpodie';
DELETE FROM event_case_images WHERE case_id = 'case-tele2-scenpodie';
INSERT INTO event_case_images (case_id, src, alt, in_gallery, sort_order) VALUES
  ('case-tele2-scenpodie', '/images/event/kundevent_tele2_scen_1.webp',
   'Svart scen med scenkjol rakt framifrån i entréhallen hos Tele2', TRUE, 0),
  ('case-tele2-scenpodie', '/images/event/kundevent_tele2_scen_2.webp',
   'Scenens hörn med veckad svart scenkjol och trappsteg hos Tele2', TRUE, 1);

DELETE FROM event_case_hub WHERE case_id = 'case-storytel-event' AND category = 'scen';

INSERT INTO event_case_hub (case_id, category, image_src, label, descr, alt, pos, sort_order) VALUES
  ('case-solna-naringsliv-konferens', 'bild', '/images/event/kundevent_solna_naringsliv.webp',
   'Solna Näringsliv', 'Tre skärmar på konferensen',
   'Konferens för Solna Näringsliv med tre skärmar framför publiken', NULL, 1),
  ('case-foodora', 'scen', '/images/event/kundevent_foodora_scen_1.webp',
   'Foodora', 'Scen med scenkjol och rosa matta',
   'Scen med svart scenkjol och rosa matta framför Foodora-skylten', '50% 62%', 2)
ON CONFLICT (case_id, category) DO UPDATE SET image_src = EXCLUDED.image_src, label = EXCLUDED.label,
  descr = EXCLUDED.descr, alt = EXCLUDED.alt, pos = EXCLUDED.pos, sort_order = EXCLUDED.sort_order;

COMMIT;

-- Kontroll: tre rader var. bild: EA Sports, Solna, 100 Knivar. scen: Strawberry, Jazz & Blues, Foodora.
-- SELECT category, sort_order, case_id FROM event_case_hub WHERE category IN ('bild','scen') ORDER BY 1, 2;
