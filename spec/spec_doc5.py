DOC5 = dict(
    doc_no=5,
    slug="Order_Admin_Infra",
    title="Order, Admin & Infra",
    subtitle="Varukorg, admin-panel, fakturering, innehålls-admin, Supabase, GitHub API, git & deploy",
    version="v19.2",
    date="2026-12-06",
    blocks=[
        ("h1", "1. Infrastruktur — snabbreferens"),
        ("table", [
            ["Del", "Detalj"],
            ["Databas", "Supabase ejhhgqvtvsmiwxygfqbu, eu-west-1"],
            ["Storage", "…/storage/v1/object/public/manualer/[ARTNO].pdf"],
            ["Admin-panel", "/admin/ (kanban + faktura + stats), /admin/sven/, /admin/produkter/, /admin/referenser/, /admin/recensioner/, /admin/bulletin/, /admin/topplistor/, /admin/referenscase/"],
            ["Kundordersida", "/order/?cart=SK-XXXXXX&token="],
            ["Env-variabler", "SUPABASE_URL, SUPABASE_SERVICE_KEY, ADMIN_TOKEN, RESEND_API_KEY, ANTHROPIC_API_KEY, GITHUB_TOKEN, GA4_OAUTH_*, NETLIFY_BUILD_HOOK (valfri, §3.5)"],
            ["Node", "24 (`netlify.toml → NODE_VERSION`, sedan 2026-11-17) — byggmiljön och funktionerna (§6.5)"],
        ]),
        ("note", "**`GOOGLE_PLACES_API_KEY` används inte längre** (2026-10-02) — `google-reviews.mjs` är "
                 "borttagen. Variabeln kan tas bort ur Netlify."),

        ("h1", "2. Varukorgssystem"),
        ("p", "**Lagring (`localStorage sk-cart`):** `id \"SK-[8HEX]-[4HEX]\"`, `expires` "
              "(Date.now()+21 dagar, förnyas vid ändring), `items[{id,name,price,category,qty}]`. "
              "TTL 21 dagar. Gammal ren-array migreras automatiskt. Globalt API: "
              "`window.skCart.{get,save,add,remove,updateQty,badge}`."),
        ("p", "**Bokningsflöde (2026-10-18):** en knapp, \"Begär offert\", och ett val ovanför: \"Jag är klar\" "
              "(`order_intent = klar_korg`) eller \"Jag vill ha förslag\" (`quote`). Klara korgar ligger överst i "
              "Inkommen med etiketten KLAR KORG och knappen \"Skicka offert som den är\" (samma offertmodal, förifylld). "
              "Inget är bindande förrän kunden godkänt offerten. Knappen låses under utskick, reset vid fel. "
              "Cart-ID skickas med i offert-POST; ett befintligt id återanvänds bara vid status `new` och samma "
              "avsändare (cart_token eller e-post). Dok 4 §1.4."),
        ("p", "**Montering i varukorgen (2026-09-28):** raden heter \"Montering & demontering "
              "(beräknad)\" och räknas av `window.skMontering` ur produkternas tider (Dok 2 §5.1). "
              "`skicka-offert` räknar om på servern så att kunden inte kan skicka in en egen siffra. "
              "Med scen i korgen ber varukorgen kunden beskriva underlaget under Övrig information."),
        ("p", "**Flerdygnsrabatt:** raderna bär `unit_price`, `days`, `day_factor` och `price` "
              "(Dok 2 §5.2). Formeln `price × qty = radsumma` gäller överallt — fakturor, statistik och "
              "varukorg behöver inte känna till rabatten."),
        ("p", "**Frakt i varukorgen (2026-10-09):** fordonet väljs av `window.skFrakt` (Dok 2 §5). "
              "Leveransraden heter \"Leverans & upphämtning — <fordon>\" så att ordern sparar vilket "
              "fordon som räknats. Varukorgen lägger inte längre \"— bil med släp\" på skrymmande korgar."),
        ("p", "**Karaokerabatten** är en egen rad (`karaoke-rabatt`, `type: rabatt`, negativt pris) som "
              "räknas om vid varje ändring och följer med offerten; ingen antalsväljare, och badgen "
              "räknar den inte. Montering hoppar över rabattrader (Dok 2 §10)."),
        ("note", "**Ordern lagrar egen kopia av namn och pris.** `carts.items` är JSONB — en order från "
                 "2025 visar det namn och pris som gällde då, även om produkten sedan bytt namn. "
                 "Det är den mekanism som gör namnbyten i sortimentet ofarliga. Se Dok 2 §7."),

        ("h1", "3. Admin-panel"),
        ("h2", "3.1 Detaljpanel — flikar"),
        ("table", [
            ["Flik", "Funktion"],
            ["Info", "Status (dropdown), kundinformation, intern anteckning. Kryssrutan \"Utländsk företagskund — ej momspliktig i Sverige\" med Inom/Utanför EU, land och VAT-nummer (§3.3.1)"],
            ["Produkter", "Redigerbar produkttabell — lägg till/ta bort rader, ändra antal/à-pris, spara till DB"],
            ["Chatt", "Meddelandehistorik + skicka meddelanden till kund. Hantera mallar: snabbmallar och offertpåminnelser (§3.7)"],
            ["Logg", "Audit-trail (läs-only)"],
        ]),

        ("h2", "3.2 Paneler, dirty-state & UI"),
        ("ul", [
            "Konfigurator-paneler (scen/led/frakt/montering) lyfts till `document.body` vid showApp (`_liftConfigPanelsToBody`) — fixed-modal med backdrop (z 8800/8900). Target-context `_configTarget=quote|productsTab`.",
            "`askDirtyChoice` 3-vals-dialog ersätter tysta förkasta-promptar — kritiskt innan utgående mail.",
            "Oläst-räknare sammanslagen (📬 Oläst (N)). 🕒 Aktivitet-drawer joinar messages + audit_log + carts. ✓ Markera som läst i panel-header.",
            "Topbar (ordning sedan 2026-12-06, samma i mobilmenyn): ↻ Uppdatera (shift = hård reload) · 🕒 Aktivitet · Ny offert · Sajten · Sven · Katalog · Produkter · Innehåll ▾ · Logga ut.",
        ]),

        ("p", "**Montering i offerten:** monteringsrutan har knappen \"Beräkna från offertens "
              "produkter\" (samma motor som varukorgen). `admin-send-quote` loggar om offertens "
              "monteringsbelopp avviker från beräkningen. **Sedan 2026-10-09** följer radens "
              "monteringsfält med (`SkMonteringLib.radFalt`) — innan dess skickades bara id/artno/qty, "
              "och LED-väggen blev 0 kr i admin. Admins LED-konfigurator sätter väggens tid med samma "
              "`ledMinuter()` som LED-sidan. Ordersidan visar beräknad teknikertid (montering + "
              "demontering) i stället för produktens grundtid."),
        ("p", "**Fraktförslaget** i admin kommer ur samma `window.skFrakt` som varukorgen. Släpfordonen "
              "kan väljas manuellt och är märkta \"undantag\"."),

        ("h2", "3.2.1 Kunden ser alltid den sparade versionen (2026-10-09)"),
        ("p", "Produkter-fliken skriver redigeringar direkt i `currentCart.items` innan något sparats. "
              "\"Lämna utan att spara\" och \"OK = stäng utan att spara\" lämnade tidigare ändringarna kvar "
              "i minnet — admin såg en uppdaterad offert medan databasen, och kundens länk, hade den gamla."),
        ("ul", [
            "**Admin:** \"Lämna utan att spara\" hämtar ordern från servern (`discardPanelChanges`). Stäng panel, byt order, skriv offert och klona använder samma tre val med *Spara först* överst i stället för `confirm()`. Chatt och påminnelse frågar \"Spara ändringarna först\" vid osparat. Offertfönstret behåller hela raden (hyresdygn, artno, låst pris, monteringsfält) — en omskickad flerdygnsoffert tappade tidigare dygnen.",
            "**Kundsidan och servern:** API-svaren har `Cache-Control: no-store`; ordersidan hämtar med `cache: 'no-store'`. `cart-get` returnerar `items_rev`, och `?rev=1` är en tyst koll utan läslogg. Ordersidan kollar vid återbesök i fliken, bfcache-återställning och varje minut; ändrad offert laddas om med notisen \"Offerten har uppdaterats\".",
            "**Godkännande av en inaktuell version avvisas** (409 stale) och sidan laddas om. Avtalstexten (`confirmation_text`) räknas av servern ur den sparade offerten.",
            "Test: `test/offert-aktuell.test.cjs`.",
        ]),
        ("p", "**Kanbanlistan (2026-10-06):** `admin-carts` hämtar `quote_reminder_log`, `quote_sent_at` "
              "och `declined_*`. Utan dem föll korten tillbaka på `admin_reminder_sent_at` som en enda "
              "legacy-påminnelse — märket stod kvar på \"Påmind 1/2\" efter sista påminnelsen och "
              "nej-märket saknades."),

        ("h2", "3.3 Fakturering"),
        ("p", "B2B-fakturadetaljblock på `/order/` (org.nr, referens, fakturaadress, Peppol), "
              "kreditfakturor, `skip_pickup_flow`-toggle."),
        ("p", "**Swish-QR i Faktura-fliken (2026-10-06):** samma QR-sträng som i PDF:en (belopp "
              "`ceil(exkl × 1,25)`, meddelande = fakturanummer) visas längst ned i fliken, med knapp för "
              "helskärm vid betalning på plats. Internkopians bilaga döps efter kunden (Dok 4 §1.7)."),
        ("note", "**Sidbrytning (2026-09-30):** `_pdf-paging.js` (`ensureSpace()` + fortsättningsetikett) "
                 "används av `invoice-send`, `invoice-pdf-download` (faktura + order) och `invoice-credit`. "
                 "Produkttabellen bryts rad för rad och tabellhuvudet ritas om överst på nästa sida "
                 "(\"Faktura K… (forts.)\"); summa- och betalningsblocket (inkl. Swish-QR) hålls ihop. "
                 "Före rättningen gav 25 rader 14 sidor — PDFKit lade en ny sida för varje `text()` under "
                 "bottenmarginalen. Verifierat med 25 och 60 rader."),
        ("note", "**Juridisk avsändare (rättad 2026-10-02):** fakturornas sidfot och villkor anger "
                 "**Scenkonsult Norden (Sigvardsson Consulting AB) · Org.nr 559068-4931**. Två ställen "
                 "sa tidigare \"Consulting Group AB\"."),
        ("note", "**PDF-generering:** PDFKit i Netlify-funktioner (`invoice-pdf-download.js`). Använd "
                 "`.replace(/ /g, \" \")` i `fmtKr` för att undvika non-breaking-space-artefakter från "
                 "`toLocaleString(\"sv-SE\")`."),
        ("p", "**Faktura- & orderdokument:** `mode=order` → ORDER (ingen K-nr, ingen Swish-QR, ingen "
              "sida 2); `mode=faktura` → fullständig faktura med villkor på sida 2 "
              "(`_invoice-villkor.js`): B2C (12 §, inkl. Ångerrätt + ARN), B2B (11 §, inkl. "
              "Beställarens behörighet + Utlämning/fullmakt). `getVillkor(cart)` väljer version "
              "(B2C default — säkrast pga konsumenträtt). Kompakt tvåkolumn (font 7); förmät + sidbryt "
              "(aldrig hård cutoff — tappar sista paragrafen tyst). `VILLKOR_DATE = 2026-06-01`."),
        ("p", "**Betalningspåminnelser — 4 nivåer (`invoice-reminder-send.js`):** Påminnelse → Krav → "
              "Inkassokrav; momsfria lagstadgade avgifter (60 kr påminnelse / 180 kr inkasso, "
              "lag 1981:739) ackumuleras ovanpå fakturan. +8 dagars betalfrist på nivå 3–4. Avgifterna "
              "inskrivna i villkoren. Migration: `2026-07-17_reminder_levels.sql`."),

        ("h2", "3.3.1 Utländsk företagskund utan svensk moms (NY 2026-11-02)"),
        ("p", "En utländsk **företagskund** kan faktureras utan svensk moms. En utländsk privatperson "
              "betalar alltid svensk moms."),
        ("ul", [
            "**Fälten** på `carts`: `vat_exempt`, `vat_region` (`eu` | `non_eu`), `customer_vat_id` (krävs inom EU), `customer_country`. Migration `2026-11-02_momsfri_utlandsk_kund.sql` — måste vara körd.",
            "**En momsregel: `src/lib/moms.cjs`** (UMD: `require` i funktionerna, `?raw` + inline i webbläsaren som `window.SkMoms`). Fakturan, kreditfakturan, påminnelserna, offertmejlet, orderbekräftelsen, kundens ordersida, admin och försäljningsstatistiken räknar med den. **Skriv aldrig `* 1.25` eller `* 0.25` direkt i en sida eller funktion.**",
            "**Fakturan** blir NON-VAT INVOICE med kundens VAT-nummer, moms 0 % och lagtext på svenska och engelska (omvänd skattskyldighet inom EU, export utanför EU). **Vårt momsreg.nr SE559068493101 står på alla fakturor.**",
            "**Låsning:** momsfälten låses när fakturan är skickad (409), och en faktura stoppas om momsuppgifterna är ofullständiga.",
            "Test: `test/momsfri-kund.test.cjs`.",
        ]),

        ("h2", "3.4 Statistik (/admin/stats/)"),
        ("p", "GA4 Data API + Search Console API via OAuth refresh_token-flöde. Env: "
              "`GA4_OAUTH_CLIENT_ID/CLIENT_SECRET/REFRESH_TOKEN`. GA4 property 417375423, "
              "GSC `sc-domain:scenkonsult.se`."),

        ("h2", "3.5 Innehålls-admin (Referenser, Recensioner, Bulletin, Topplistor, Referenscase)"),
        ("p", "En \"Innehåll\"-dropdown i admin-topbaren samlar Referenskunder, Referenscase, "
              "Recensioner, Bulletin och Topplistor (ordningen sedan 2026-10-17). Innehållet underhålls i **Supabase** och synkas till "
              "committade JSON-filer vid build (med säker fallback); sidorna läser JSON server-side. "
              "**Produktadmin skriver till repot (§4) — innehållsadmin skriver till databasen.** "
              "Sidorna byggs statiskt, så en ändring i innehållsadmin syns först efter nästa bygge."),
        ("ul", [
            "**Nytt bygge automatiskt (2026-10-23):** en lyckad POST i innehållsadmin (recensioner, referenskunder, topplistor, referenscase) startar ett Netlify-bygge via build hooken i `NETLIFY_BUILD_HOOK` (`_lib.startaBygge` / `medOmbygge`, med `trigger_title` \"Admin: …\"). Utan variabeln händer ingenting, och ett fel i hooken fäller aldrig sparningen. **Kontrollera att variabeln är satt i Netlify** — annars väntar ändringen på nästa push.",
            "**Recensioner live:** startsidan, /en/, /referenser/ och /kontakt/ hämtar `reviews-list` i webbläsaren (`src/scripts/recensioner-live.ts`), så en ny recension syns direkt även innan bygget gått. Test: `test/recensioner-live.test.cjs`.",
        ]),
        ("p", "**Topplistor och referenscase (NY 2026-10-17).** Datamodellen står i Dok 2 §12."),
        ("table", [
            ["Del", "Topplistor", "Referenscase"],
            ["Admin-sida", "/admin/topplistor/", "/admin/referenscase/"],
            ["Endpoint", "`admin-popular.js` (CommonJS)", "`admin-event-cases.js` (CommonJS)"],
            ["Actions", "upsert-category · upsert-group · delete-group (mjuk) · reorder-groups · set-items", "upsert-case · delete-case (mjuk) · reorder-cases · set-images · set-hub · remove-hub"],
            ["Generator", "`netlify/generate-popular.mjs` → `popular.json`", "`netlify/generate-event-cases.mjs` → `event-cases.json`"],
        ]),
        ("ul", [
            "**`set-items`** ersätter gruppens hela lista, max 24 artiklar, dubbletter tas bort. Varje post är ett artno eller `{ artno, source }` — så att \"från data\"-märkningen följer raden och inte smittar av sig när listan skrivs om.",
            "**\"Fyll från bokningsdata\"** hämtar `admin-stats-sales` för de senaste tolv månaderna, summerar `antal` per artno, filtrerar på kategorins `stats_categories` och visar topp 25 med kryssrutor. Ingen statistik räknas om på servern.",
            "**`set-images`** ersätter casets bildlista och svarar **409** om en borttagen bild används av en hubbrad — hellre ett fel än en föräldralös rad. Sökvägar valideras mot `/images/…\\.(webp|png|jpg|jpeg|avif)`; alt-text krävs.",
            "**`set-hub`** kräver att bilden hör till caset. Bildväljaren i admin listar filerna i `public/images/event/` vid bygget, så ingen skriver sökvägar för hand.",
            "Båda endpoints bakom `ADMIN_TOKEN`; service-nyckeln skriver förbi RLS.",
            "**Ordning i admin (2026-10-17):** artiklarna i en topplistegrupp flyttas med pilar eller dra-och-släpp; varje rad behåller sitt ursprung. /admin/referenser/ listar kunderna i bokstavsordning (svensk sortering, Å/Ä/Ö sist) — ordningen på referenssidan styrs inte därifrån.",
            "**Ljud & ljus (2026-10-17):** kategorin har egna grupper; `/admin/topplistor/` visar därför \"Lägg till grupp\" i stället för arvsnotisen. Admins scenkonfigurator (offertens \"Lägg till rader\") har 20 cm och inaktiverar höjder som vald yta saknar.",
            "**Tester (2026-10-17):** `test/admin-innehall.test.cjs` kör varje action i båda endpoints mot en mockad PostgREST — 29 kontroller, bl.a. 401, ursprung per rad i `set-items`, taket 24 och att 409 i `set-images` inte raderar något. Ingår i `npm test`; testet fångar 500-felet som `set-items` hade.",
        ]),
        ("note", "**En sparad ändring som inte syns är oftast ett uppslag, inte admin** (2026-10-18). En grupp "
                 "med Line Array (`ljud.live.lineArray`) sparades korrekt men raden föll bort på sajten, "
                 "eftersom topplistan bara läste seriens `products`. Kontrollera `popular.json` efter "
                 "bygget innan admin felsöks (Dok 2 §12.4)."),
        ("note", "**Databasen först, push sedan** — gäller allt innehåll som har en committad fallback. "
                 "Se Dok 2 §12.3. Rader som Claude författar levereras som SQL som körs i Supabase SQL "
                 "editor, eftersom molnsessionen varken har service-nyckeln eller `ADMIN_TOKEN`."),
        ("p", "**Kundlista / referenser** — i Supabase-tabellen `clients`. `admin-clients.js` (CRUD), "
              "`clients-list.js` (publik läs), `/admin/referenser/`. `netlify/generate-clients.mjs` "
              "synkar `src/data/clients.json` (prebuild). **Recensioner** — självförsörjande via "
              "Supabase-tabellen `reviews`: `admin-reviews.js`, `reviews-list.js`, "
              "`/admin/recensioner/`. `netlify/generate-reviews.mjs` synkar `src/data/reviews.json`. "
              "Migration: `2026-07-18_reviews.sql`. **Sedan 2026-10-02 läggs nya recensioner in "
              "manuellt** — \"Importera från Google\" och live-antalet från Places API är borttagna "
              "(Dok 3 §4.3). Admin-sidan länkar till Google-profilen."),
        ("note", "**Kolumnerna `ort` och `featured`** på clients-tabellen kopplar kund → ortssida "
                 "respektive driver utvalda-bannern via `getFeaturedClients()` (fallback = kurerad "
                 "kodlista). `featuredClients` är borttaget ur `site.json`. Defensivt mönster: valfria "
                 "kolumner inkluderas i skrivning endast när satta + retry-fallback som strippar dem om "
                 "kolumnen saknas → deploy-ordningen ofarlig."),

        ("h2", "3.6 Prebuild-kedjan"),
        ("code", "prebuild: generate-catalogs → generate-llms → minify-sven → sync-reviews → sync-clients\n"
                 "          → sync-popular → sync-event-cases → generate-excel\n"
                 "predev:   generate-catalogs → generate-llms\n"
                 "pretest:  generate-catalogs\n"
                 "prepare:  git config core.hooksPath .githooks || true   (körs av npm ci/install)"),
        ("p", "`generate-catalogs` = `generate-quote-catalog.py` (quote-, order- och "
              "montering-katalogen) + `generate-products.mjs` (Svens register). `generate-llms` = "
              "`scripts/generate-llms.mjs` → `public/llms.txt`. `sync-popular` och `sync-event-cases` "
              "(2026-10-17) skriver topplistor och referenscase ur Supabase; de faller aldrig bygget."),
        ("note", "**`predev` och `pretest` tillagda 2026-09-20.** `astro dev` och `npm test` kör inte "
                 "`prebuild`, så utvecklingsservern och testerna gick tidigare mot inaktuella kataloger "
                 "utan att något sa ifrån. `generate-catalogs` anropar Python via "
                 "`node scripts/run-python.mjs` — se Dok 1 §1.1."),

        ("h2", "3.7 Offertpåminnelser v2 (NY 2026-09-29)"),
        ("ul", [
            "**Samlingsruta** vid start när offerter väntar på svar: \"Gå igenom nu\", \"Snooza 30 min\" eller \"Resten av dagen\". Snoozen ligger i `localStorage` (`sk_reminder_snooze_until`) och gäller per enhet. ⏰-märke med antal i kolumnen Offert skickad.",
            "**Två steg** räknat från `quote_sent_at` (sätts av `admin-send-quote`, nollställs inte av adminändringar): påminnelse 1 tidigast 48 h efter offerten, sista påminnelsen när eventet är ≤ 5 dagar bort och minst 48 h efter steg 1. Konstanter `REMINDER_HOURS`, `REMINDER_FINAL_DAYS`, `REMINDER_GAP_HOURS` i `admin/index.astro`.",
            "**Fyra mallar** — Formell, Neutral, Personlig, Sista påminnelse — med redigerbar ämnesrad och text och valbar nej-länk (förvald för sista). Förval efter kundtyp och steg. Mallarna lagras i `chat_templates` (`kind = 'reminder'`, `subject`) med inbyggda fallback-mallar.",
            "**📩 Påminn kund** i detaljpanelen öppnar samma mallväljare för en enskild offert, även om den inte står på tur. Ersätter den tidigare `prompt()`-fritexten.",
            "**Kunden kan tacka nej** — på ordersidan i chattsektionen eller via mailets länk (`?svar=nej`). Två orsaker (`need_changed`, `found_alternative`) + valfri kommentar. `cart-update` `customer_decline` sätter `status = cancelled`, `declined_at`, `decline_reason`, `decline_comment`, loggar `customer_declined` och mailar info@. Admin visar 🙅-badge, banner i Info och påminnelsehistorik.",
            "**Ordersidan för status `new`** (2026-09-29): `cart-get` gav tidigare 403, så kunden kunde varken läsa admins chattmeddelanden eller svara — även \"Se din förfrågan\"-länken från kontaktformuläret föll. Nu visas förfrågan + chatten. Läsmarkering av offerten loggas först när en offert skickats.",
        ]),
        ("note", "**Migrationen `2026-09-29_quote_reminder_v2.sql` måste vara körd i Supabase** "
                 "(`quote_sent_at`, `quote_reminder_log`, `declined_at`, `decline_reason`, "
                 "`decline_comment` på `carts`; `kind` + `subject` på `chat_templates`). Utan den "
                 "misslyckas nej-svar och påminnelsemallar kan inte sparas. Idempotent."),

        ("h1", "4. GitHub Contents API (produktredigeraren)"),
        ("p", "`/admin/produkter/` läser och skriver JSON-filer via GitHub Contents API "
              "(`admin-products-list.js` + `admin-products-update.js`), autentiserat med Netlify "
              "env-var `GITHUB_TOKEN`."),
        ("p", "**Kolumnen Montering (2026-09-28):** `monteringMin` underhålls per produkt i alla "
              "datafiler. Tomt fält = fältet tas bort (saknas), 0 = monteras inte, hela eller halva "
              "minuter, max 1440. `admin-products-update` validerar."),
        ("note", "**Admin-panelen rör aldrig den lokala klonen.** Den läser filen via API:t, ändrar "
                 "JSON i minnet och committar direkt till `main`. Netlify bygger om och regenererar "
                 "katalogerna. **Konsekvensen är att `origin` regelbundet går före den lokala klonen "
                 "utan att något varnar** — varje gång någon ändrar ett pris i admin. Därav kravet på "
                 "`npm run sync` innan arbete påbörjas (§6)."),
        ("note", "**Token-rotation:** när `GITHUB_TOKEN` går ut visar `/admin/produkter/` login-skärm "
                 "efter ~1 s (401). Fix: nytt PAT, uppdatera BÅDE GitHub och Netlify, trigga om-deploy."),
        ("note", "**Tokentyp:** fine-grained PAT (`github_pat_…`) begränsat till enbart "
                 "`scenkonsult-astro`, med **Contents: Read and write** (+ Workflows om "
                 "`.github/workflows/` ska kunna ändras — repot har `supabase-migrate.yml`). Ett "
                 "klassiskt `ghp_`-PAT med repo-scope ger full skrivåtkomst till samtliga repon — "
                 "onödig sprängradie. Samma fine-grained token duger både som Netlify `GITHUB_TOKEN` "
                 "och för push."),
        ("note", "**Contents: Read-only räcker inte och felet säger inte varför.** En token med bara "
                 "läsrättighet svarar 200 på `GET /repos/…` och `GET /contents/…`, men push avvisas med "
                 "`remote: Permission to … denied` / 403. Verifieringskedjan: API-läsning först, sedan "
                 "`git push --dry-run` — det är det anropet som testar skrivvägen "
                 "(`git-receive-pack`). Observerat 2026-09-21."),

        ("h1", "5. Supabase-mönster"),
        ("ul", [
            "`CREATE POLICY` utan `IF NOT EXISTS` (stöds inte i denna version).",
            "Alla nya kolumner måste läggas till i explicita `select()`-listor i relevanta funktioner (admin-clients, clients-list, generate-clients).",
            "`Prefer: return=representation` på PATCH returnerar uppdaterad rad som JSON.",
        ]),
        ("ul", [
            "**RLS i en loop** (2026-10-17): `DO $$ … FOREACH t IN ARRAY[…] LOOP EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t); DROP POLICY IF EXISTS …; CREATE POLICY … END LOOP $$` — idempotent och kort när flera tabeller får samma deny-all.",
            "**Seed med `ON CONFLICT DO NOTHING`**, rättelser med `ON CONFLICT DO UPDATE` — samma fil kan köras om.",
            "**SQL editor varnar falskt** för båda mönstren: `DROP POLICY IF EXISTS` flaggas som destruktivt, och RLS i en `DO`-loop syns inte för granskaren (\"creates tables without enabling RLS\"). Välj *Run and enable RLS* — det blir en no-op när loopen sedan kör.",
            "**Validera SQL före leverans** med `pglast` (libpg_query) — det fångar syntaxfel utan databas.",
        ]),
        ("note", "**Migrationer körs MANUELLT mot Supabase — ingen auto-apply.** Migrationsfilerna i "
                 "repot är inte en tillförlitlig bild av live-schemat. Kod som refererar en icke-skapad "
                 "kolumn → PostgREST 400. Idempotent `ALTER TABLE`, kör i samband med deploy. "
                 "Se Dok 6 §4.1."),

        ("h1", "6. Git & deploy (omskrivet 2026-09-21)"),
        ("h2", "6.1 Arbetsgången"),
        ("code", "npm run sync        # git pull --rebase --autostash && npm ci\n"
                 "# ... arbeta ...\n"
                 "npm run preflight   # git fetch && git status --short && npm run build\n"
                 "git add <sökvägar>  # aldrig -A\n"
                 "git commit -m \"beskrivning\"\n"
                 "git push"),
        ("note", "**`npm run sync` först, alltid.** Admin-panelen committar direkt till `main` (§4), "
                 "så `origin` går före den lokala klonen varje gång någon ändrar ett pris. Ingenting "
                 "varnar förrän en push avvisas som non-fast-forward. `--autostash` gör att kommandot "
                 "går igenom även med osparade ändringar i arbetsträdet."),
        ("note", "**`git add -A` ska inte användas.** Ange sökvägar. `-A` har vid flera tillfällen svept "
                 "med genererade filer, verktygscacher och raderingar som inte hörde till batchen. "
                 "Den gamla receptraden i denna paragraf löd `git add -A` — den är ersatt."),
        ("p", "**Sparläge / batch-push:** inga pushes förrän en hel batch är klar — varje push till "
              "`main` triggar en Netlify-deploy. Git-identitet: `user.email=\"swezig@gmail.com\"`, "
              "`user.name=\"SweZig\"` (rättat 2026-10-02 — specen angav swezig@scenkonsult.se; "
              "nästan all historik sedan september har gmail-adressen)."),
        ("note", "**Pre-commit-kontroll mot hemligheter (2026-10-02).** `.githooks/pre-commit` kör "
                 "`scripts/check-secrets.mjs` på de stagade, **tillagda** raderna: Google-, Anthropic-, "
                 "OpenAI-, Resend-, GitHub- och Netlify-nycklar, privata nycklar, lösenord i URL:er och "
                 "JWT:er med annan roll än `anon` (Supabase `service_role` stoppas). Filer som `.env*`, "
                 "`.secrets/` och `*.pem` stoppas oavsett innehåll. `prepare` i `package.json` sätter "
                 "`core.hooksPath`, så `npm run sync` aktiverar den i varje klon. Vid falsklarm: "
                 "`git commit --no-verify`. Admin-panelens commits via API passerar inte hooken."),

        ("h2", "6.2 Push"),
        ("p", "**Från en molnsession (Claude), sedan 2026-11-23:** via GitHub-kopplingen. Repot läggs till "
              "i sessionen med skrivrättighet och klonas i molnet. Commits görs där (eller hämtas in ur en "
              "bundle), `git fetch` visar att `origin/main` inte flyttat sig, och sedan "
              "`git -c push.negotiate=true push origin HEAD:main`. Ingen PAT och ingen fil på datorn "
              "behövs. Kopplingen ger ett eget svar om repot inte är åtkomligt — pröva den innan någon "
              "annan väg."),
        ("p", "**Förhandsvisning före main (2026-11-22):** pusha till en gren `preview/…` och öppna en PR — "
              "Netlify bygger en deploy preview, och `main` rörs inte förrän användaren godkänt. "
              "**Push till `main` kräver ett uttryckligt ja från användaren** i samtalet; en molnsession "
              "som pushar utan det stoppas. Bild-strukturen (PR #11) och streamingtopplistan (PR #12) gick "
              "den vägen 2026-12-06."),
        ("note", "**Bundle-vägen via datorns VM är stängd (2026-11-23).** VM:en svarar \"Cowork blocked this "
                 "request: only git clone, git fetch and plain downloads from GitHub work here, not git "
                 "push\" (403). Receptet nedan gäller bara push från **datorns egen terminal**."),
        ("p", "**Från datorns PowerShell/terminal med token:**"),
        ("code", 'TOK=$(tr -d " \\r\\n" < .secrets/gh-pat.txt)\n'
                 'git push "https://SweZig:${TOK}@github.com/SweZig/scenkonsult-astro.git" HEAD:main'),
        ("ul", [
            "PAT ligger i `.secrets/gh-pat.txt`, som är gitignorerad. Filen innehåller enbart token — ingen etikett, ingen extra rad.",
            "**Formen `https://TOKEN@github.com/…` fungerar inte.** Git tolkar då token som användarnamn och frågar efter lösenord. Användarnamnet måste stå ut: `https://SweZig:${TOK}@…`",
            "**TLS-verifiering stängs aldrig av.** `http.sslVerify=false` förekommer i anteckningar från 2026-08; det behövs inte och exponerar token vid push.",
            "Skriv aldrig ut tokenvärdet — läs in det i en variabel och filtrera bort det ur utskrifter.",
        ]),
        ("note", "**Historik:** 2026-10-02 – 2026-11-22 pushade molnsessioner genom att lägga en `git bundle` "
                 "i `Claude outputs/` och pusha den från en färsk klon i datorns VM med PAT:en ur "
                 "`.secrets/gh-pat.txt`. Vägen stängdes 2026-11-23. Gamla bundlar ligger kvar i "
                 "`Claude outputs/` och rensas för hand."),
        ("note", "**Rättat 2026-09-21 — den gamla miljötabellen gäller inte längre.** v15.1 slog fast "
                 "att molncontainern inte kan pusha (git-proxyn nekade på repo-nivå innan credentials "
                 "kom till tals) och att det inte gick att åtgärda i efterhand. Med ett fine-grained PAT "
                 "med Contents: Read and write går push igenom från den monterade repo-mappen. "
                 "Verifierat 2026-09-21: `git push --dry-run` svarar \"Everything up-to-date\" i stället "
                 "för 403."),

        ("h2", "6.3 Radslut och .gitattributes"),
        ("note", "**`.gitattributes` med `* text=auto eol=lf` infördes 2026-09-20** tillsammans med "
                 "`git add --renormalize`. Innan dess jämförde Linux-VM:ens git mot CRLF i arbetskopian "
                 "och listade tusentals filer som modifierade. Radslutsproblemet är därmed löst — men "
                 "**git i den monterade arbetskopian kräver fortfarande att raderingsrättighet beviljats "
                 "i sessionen**, annars lämnar till och med `git status` ett `index.lock` kvar som "
                 "blockerar git i PowerShell. Se Dok 6 §7.1."),
        ("p", "**Redigera filer på bytenivå** när radslut kan vara blandade (`open(f,'rb')` + "
              "`bytes.replace`). Läs-som-text-och-skriv-tillbaka normaliserar radsluten tyst: en "
              "enradsändring i `netlify.toml` blev en 306-raders diff."),

        ("h2", "6.4 Spårade filer och .gitignore"),
        ("note", "**`.gitignore` gäller aldrig retroaktivt.** Läggs en ignore-rad till måste "
                 "`git rm --cached` köras i **samma commit**. Annars är raden verkningslös och ingen "
                 "upptäcker det förrän filerna dyker upp i en diff långt senare. Har hänt tre gånger i "
                 "det här repot: genererade kataloger (juni → åtgärdat september), `node_modules` "
                 "(åtgärdat september), verktygscacher (åtgärdat september)."),
        ("p", "`node_modules` var spårat med 12 706 filer. Efter avspårning gick `git status` från "
              "120 s till 4,7 s och `git commit` från 170 s till 1,7 s. **Efter `git pull` krävs "
              "`npm ci`** — det ingår i `npm run sync`."),
        ("ul", [
            "**Pre-commit safety check (måste vara tom):** `git diff --cached --name-only | grep -E \"dist/|netlify.toml|package-lock.json|node_modules|\\.cjs$\"`",
            "Ändra ALDRIG `netlify.toml` utan uttryckligt beslut (beslutade ändringar: node_bundler-blocken, Node 24 2026-11-17). Committa ALDRIG `dist/`. Byt ALDRIG CJS-funktioner till `.cjs`.",
            "Desktop-appen lägger förhandsvisningar i `Claude outputs/` i projektmappen — gitignorerad sedan 2026-09-18.",
            "Lägg aldrig en tokenfil någon annanstans än i `.secrets/`, och kontrollera att mappen står i `.gitignore` innan filen skapas.",
            "`public/llms.txt` och `src/data/montering-catalog.json` är genererade och gitignorerade (Dok 2 §2.1). llms.txt avspårades med `git rm --cached` i samma commit som ignore-raden.",
            "**`__pycache__/` (2026-10-17):** sju `.pyc`-filer under `spec/__pycache__/` committades med spec v17.0 — fjärde gången regeln i noten ovan bröts. Ignore-raden och `git rm --cached` gjordes i samma commit som spec v18.0.",
        ]),

        ("h2", "6.5 Node och beroenden (NY 2026-11-17)"),
        ("ul", [
            "**Node 24 på Netlify** (`NODE_VERSION = \"24\"`, var 20). Node 20 fick inga säkerhetsuppdateringar efter 2026-04-30; Node 24 är LTS till april 2028. Datorn bör köra samma major. Efter en Node-ändring: prova offertflödet, Sven, admin-inloggning och en PDF-faktura.",
            "**Astro 5.18** (steg 1, `4b34655`): astro ^5.18.2, @astrojs/tailwind ^6.0.2, @astrojs/sitemap ^3.7.5. Ingen kodändring; bygget jämfört sida för sida före/efter. Skillnader: små skript ligger inline i stället för i /_astro/-filer, tomma attribut skrivs `data-x`.",
            "**Steg 2 (Astro 6–7) avvaktar beslut:** kräver ny Tailwind-koppling (`@astrojs/tailwind` stöder bara Astro ≤ 5; sajten har inga egna `@tailwind`-direktiv). Underlag: `claude/Astro_Uppgradering_Steg2_2026-11-17.md`, backlog post 13.",
            "**`npm audit fix` utan `--force`, aldrig med** — `--force` byter Astro-major i förbifarten. `sharp` och `convert_to_webp.mjs` är borttagna. Kvar i audit: Astro-kedjan (fix i Astro 7), picomatch, uuid via google-auth-library 9, `xlsx` (ingen fix).",
        ]),

        ("h1", "7. Manualer & dokumentation"),
        ("ul", [
            "**Manual-generator:** `manual_generator.py` i **repot** är originalet. Kopian som ligger som projektdokument är en äldre gren med platshållarnummer — använd den inte. Arbeta i en färsk klon och kontrollera lediga artikelnummer i `src/data/ljus.json`, inte i anteckningar. Manualer i Supabase Storage: `manualer/[ARTNO].pdf`.",
            "**Manualer sedan v19.1:** SK-LJD-LIV-0010 (Live Large, Large+ och XL) och SK-LJD-LIV-0013 (XXL, med lyfttornet). Hjälprutans telefontid läses ur `site.json` i stället för inskrivna klockslag.",
            "**Manualer sedan v19.0:** SK-LJS-EFF-0025 (översatt från tillverkarens engelska), SK-LJS-DMX-0019 (svensk snabbguide, 6 sidor) och de reserverade EFF-0023 (6-i-1 Moving Head, med lasersäkerhet) och EFF-0024 (LED Bar 9×RGBW).",
            "Manualer namnges efter **paketets** artikelnummer, inte armaturens — se Dok 2 §7.",
            "**Spec-docx genereras av `spec_builder.py` + `spec_doc1–6.py`** (python-docx). Ramverk och innehåll ligger i samma uppsättning filer så att en enskild paragraf kan ändras och alla sex dokument byggas om med ett kommando.",
            "**Markdown-versionerna i projektet byggs av samma generator** sedan 2026-10-17: `python3 spec_builder.py <utkatalog> --md` skriver `.md` bredvid `.docx`. Tidigare konverterades de för hand, och projektets textversioner kunde glida från docx-filerna.",
        ]),
        ("note", "**Leveransfiler ska aldrig dela filnamn med indata.** Regenererade manualer lades i "
                 "`_bilder-inbox/manualer/` bredvid originalen med identiska namn — originalen laddades "
                 "upp till Supabase i stället, och felet upptäcktes först när PDF:ernas sidhuvud lästes. "
                 "Lägg färdiga filer i en mapp vars namn säger vad som ska göras med dem "
                 "(`_till-supabase/`)."),

        ("h1", "8. Ändringshistorik"),
        ("table", [
            ["Version", "Datum", "Ändring"],
            ["v19.2", "2026-12-06",
             "§3.2 topbaren: Uppdatera före Aktivitet. §6.2 förhandsvisning via preview-gren och PR; push till main "
             "kräver uttryckligt ja. §7 manualer för Live line array, telefontid ur site.json."],
            ["v19.1", "2026-11-23",
             "§1 NETLIFY_BUILD_HOOK och Node 24. §3.1 kryssrutan utländsk företagskund. Ny §3.3.1 momsfri utländsk "
             "företagskund (moms.cjs, NON-VAT INVOICE, momsreg.nr, låsning). §3.5 nytt bygge efter innehållsändring, "
             "recensioner live. §6.2 push via GitHub-kopplingen; bundle-vägen via VM:en stängd. Ny §6.5 Node 24, "
             "Astro 5.18, audit-regler. §7 manual_generator i repot är originalet, nya manualer."],
            ["v19.0", "2026-10-18",
             "§3.5 not om sparad topplistrad som inte syns (uppslaget, inte admin). §6.2 pushreceptet från molnet steg för steg."],
            ["v18.4", "2026-10-18",
             "§2 bokningsflödet: kundläge klar korg/förslag, KLAR KORG i kanban. Säkerhet: kunden kan inte skicka egna rader "
             "(cart-update 403), customer_confirm kräver items_rev, tokenjämförelse i konstant tid, admin escapar kunddata, "
             "cart-get skickar inte signatur/leg-foto till kundlänken, en gemensam betalvillkor(). npm test = node --test "
             "test/*.test.*; Netlify bygger med npm run build."],
            ["v18.3", "2026-10-17",
             "Inga ändringar — versionen följer Dok 2, 4 och 6 (rättelse: 1×1-plattformen bara 40 cm)."],
            ["v18.2", "2026-10-17",
             "§3.5 ljud & ljus med egna grupper, admins scenkonfigurator med benhöjder per yta."],
            ["v18.1", "2026-10-17",
             "§3.5 menyordningen, flytta artiklar i topplistor, referenskunder i bokstavsordning, test/admin-innehall.test.cjs i npm test."],
            ["v18.0", "2026-10-17",
             "§1 /admin/topplistor/ och /admin/referenscase/. §2 frakt via skFrakt med fordonet i "
             "leveransraden, karaokerabattens rad. §3.2 monteringsfälten följer med i admin, "
             "fraktförslaget ur samma motor. Ny §3.2.1 Kunden ser alltid den sparade versionen "
             "(discardPanelChanges, items_rev, 409 stale). Kanbanlistans påminnelsefält. §3.3 Swish-QR i "
             "Faktura-fliken. §3.5 Topplistor och Referenscase (endpoints, actions, Fyll från "
             "bokningsdata, databasen först); produktadmin → repo, innehållsadmin → databas. §3.6 "
             "sync-popular och sync-event-cases. §5 RLS i loop, SQL editor-falsklarm, pglast. §6.2 "
             "bundlarna blir kvar. §6.3 git i monterad mapp kräver raderingsrättighet. §6.4 __pycache__. "
             "§7 spec_builder --md."],
            ["v17.0", "2026-10-02",
             "Ny §3.7 Offertpåminnelser v2 (samlingsruta/snooze, två steg från quote_sent_at, fyra "
             "mallar i chat_templates, Påminn kund, kunden tackar nej, ordersidan för status new) + "
             "migrationsnot. §2 beräknad montering och flerdygnsrabatt i varukorgen. §3.1 monteringsknapp "
             "i offerten. §3.3 PDF-sidbrytning (_pdf-paging.js) och juridisk avsändare. §3.5 recensioner "
             "manuellt. §3.6 prebuild med generate-llms och prepare. §4 kolumnen Montering. §6.1 git-"
             "e-post rättad + pre-commit-kontroll. §6.2 molnsessionernas push via bundle. §1 "
             "GOOGLE_PLACES_API_KEY kan tas bort."],
            ["v16.0", "2026-09-21",
             "§6 helt omskriven: npm run sync / preflight, git add -A förbjudet, push-syntax med "
             "användarnamn, .gitattributes, node_modules avspårat, .gitignore-regeln. Den gamla "
             "miljötabellen och påståendet att push från molnet är omöjligt är rättade. §4 "
             "admin-skrivvägen och dess konsekvens för origin förtydligad + not om att Contents: "
             "Read-only ger ett 403 som inte förklarar sig. Ny §3.6 Prebuild-kedjan med predev/pretest "
             "och run-python-wrappern. §2 not om att ordern lagrar egen kopia av namn och pris. §7 "
             "manual_generator.py flyttad till repot, spec-generatorn dokumenterad."],
            ["v15.1", "2026-08-31",
             "§6 omskriven: det gamla pushkommandot med token i URL fungerar inte längre. Miljötabell, "
             "add_repo-fyndet och tokenfil-varning tillagda. §4 kompletterad med fine-grained PAT."],
            ["v15.0", "2026-07-25", "§3.5 featuredClients → featured-flagga; nya clients-kolumner ort + featured. §5 select-lista-noter."],
            ["v14.1", "2026-07-22", "§3.3.1 villkorsklausul tredje persons legitimation vid fullmakt."],
            ["v14.0", "2026-07-22", "Ny §3.5 Innehålls-admin. §3.3 faktura-villkor + betalningspåminnelser. §5 manuella migrationer."],
        ]),
    ],
)
