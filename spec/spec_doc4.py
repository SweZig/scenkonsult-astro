DOC4 = dict(
    doc_no=4,
    slug="Kommunikation",
    title="Kommunikation",
    subtitle="E-post (Resend/SES), DNS & DMARC, SMS (46elks), Sven-chatbot",
    version="v19.2",
    date="2026-12-06",
    blocks=[
        ("h1", "1. E-postsystem (Resend)"),
        ("h2", "1.1 Arkitektur"),
        ("table", [
            ["Del", "Detalj"],
            ["Tjänst", "Resend API via Amazon SES (https://api.resend.com/emails)"],
            ["API-nyckel", "RESEND_API_KEY i Netlify Environment Variables"],
            ["Avsändare", "Scenkonsult Norden <hej@scenkonsult.se>"],
            ["Intern kopia", "info@scenkonsult.se (hej@ forwardar dit; reply_to = kundens e-post)"],
            ["Trello-kopia", "sunxpertadm+kvz53qihlyplkt6r9xnb@app.trello.com"],
            ["Click-tracking", "click.scenkonsult.se → links1.resend-dns.com"],
            ["Logo-URL", "https://scenkonsult.se/logo-white.png"],
            ["Maildesign", "Ljust tema (vit #ffffff kropp, #1e1850 header/footer) — spam-säkert"],
        ]),
        ("note", "**Avsändaren är `hej@scenkonsult.se` — INTE `noreply@`.** Definierad som `FROM` i "
                 "samtliga skicka-funktioner; verifierat i koden 2026-09-21. `noreply@` stod felaktigt i "
                 "projektets instruktionsfält fram till dess och bör inte kopieras därifrån."),

        ("h2", "1.2 Funktioner & versionering"),
        ("table", [
            ["Fil", "Endpoint", "Version"],
            ["skicka-offert.js", "/.netlify/functions/skicka-offert", "v1 (exports.handler)"],
            ["skicka-kontakt.js", "/.netlify/functions/skicka-kontakt", "v1"],
            ["skicka-feedback.js", "/.netlify/functions/skicka-feedback", "v1"],
        ]),
        ("p", "**`skicka-kontakt` används även av det engelska formuläret på `/en/`** (2026-10-02): "
              "`typ: Företag`, `sendCopy: false` eftersom kundkvittot bara finns på svenska, och "
              "meddelandet börjar med **\"[ENGLISH ENQUIRY — svara på engelska]\"** så att den som "
              "svarar ser språket direkt i inkorgen och i Trello. `hittade` = \"Engelska sidan /en/\"."),
        ("p", "v1-funktioner (`exports.handler`) svarar på `/.netlify/functions/`. v2-funktioner "
              "(`export default` + `export const config={path}`) registreras ENBART på sin explicita "
              "path. Modulsystem (CJS vs .mjs): Dok 6 §3."),

        ("h2", "1.3 Rate limit-hantering"),
        ("p", "Resend free tier har rate limit. `await sleep(600)` mellan varje sendEmail: "
              "intern kopia → info@; `sleep(600)`; Trello-kopia; `sleep(600)`; kundkopia "
              "(om `sendCopy=true`)."),

        ("h2", "1.4 Kundläge: klar korg eller förslag (omskrivet 2026-10-18)"),
        ("p", "Varukorgen har **en** knapp, \"Begär offert\". Ovanför den väljer kunden hur långt den kommit; "
              "valet skickas som `kundlage` och sparas som `carts.order_intent`. Inget är bindande — kunden "
              "godkänner offerten på ordersidan som tidigare. \"Boka detta nu\" och `intent=boka` finns inte; "
              "en knapp som lät bindande bedömdes skrämma bort kunder."),
        ("table", [
            ["", "Jag är klar", "Jag vill ha förslag"],
            ["`kundlage` / `order_intent`", "`klar` / `klar_korg`", "`forslag` / `quote` (även utan värde)"],
            ["Förval", "Datum ifyllda och inget i korgen offereras separat", "Annars"],
            ["Internt ämne", "✅ Klar korg — Offertförfrågan från [namn]", "Offertförfrågan från [namn]"],
            ["Admin", "KLAR KORG överst i Inkommen, knappen \"Skicka offert som den är\"", "OFFERT, \"Skapa & skicka offert\""],
        ]),
        ("p", "Kundens eget val skrivs aldrig över av förvalet. Väljer kunden \"klar\" med något som offereras "
              "separat (t.ex. LED-trailer) visas en not; admin kompletterar offerten. **Kvittot lovar ingen "
              "svarstid** (\"återkommer så snart vi kan — är det bråttom, ring oss\") och säger att offerten är "
              "kostnadsfri och inte bindande. Avvisar databasen värdet `klar_korg` sparas förfrågan som `quote` "
              "hellre än att tappas; `admin-carts` hämtar listan utan kolumnen om den saknas. "
              "Test: `test/kundlage.test.cjs`."),

        ("h2", "1.5 Spam-skydd i funktioner"),
        ("ul", [
            "Honeypot-fält: `website`, `phone2`, `honeypot`",
            "Rate limiting: 3 req/min per IP",
            "Spamfilter: regex på `viagra|casino|crypto|bitcoin|…`",
            "`text`-version skickas alltid med HTML (Gmail penaliserar HTML-only)",
            "`height:auto` på logo-img (aldrig hårdkodat `height=\"40\"`)",
        ]),

        ("h2", "1.6 Offertpåminnelser och nej-svar (NY 2026-09-29)"),
        ("p", "Påminnelser skickas från admin (Dok 5 §3.7) som ett chattmeddelande med "
              "`event_type: 'reminder_sent'` via `cart-message.js`, som då bygger ett **eget "
              "påminnelsemail**: rubrik \"Påminnelse om din offert\", ämnesrad från mallen (fallback "
              "\"Påminnelse om din offert — Scenkonsult Norden\"), primärknapp **\"Visa och godkänn "
              "offerten\"** och, om `include_decline` är valt, en länk **Tacka nej** till "
              "`/order/?cart=…&token=…&svar=nej`."),
        ("note", "**Länken registrerar aldrig ett nej.** `?svar=nej` öppnar bara dialogen på "
                 "ordersidan; nej-svaret sparas först när kunden klickar i dialogen (POST "
                 "`customer_decline` till `cart-update`). Säkerhetsskannrar som Outlook Safe Links besöker "
                 "länkar i mail automatiskt — en GET som tackade nej hade avbokat offerter utan att "
                 "kunden gjort något."),
        ("p", "Vid nej skickar `cart-update` en notis till info@ (`RESEND_API_KEY`) och lägger svaret "
              "som chattmeddelande. Påminnelsemallarna redigeras i admin under Chatt → Hantera mallar "
              "(`chat_templates`, `kind = 'reminder'` + `subject`)."),

        ("h2", "1.7 Faktura-mail (2026-10-06)"),
        ("p", "`invoice-send.js` skickar fakturan till kunden och en internkopia till info@. "
              "**Bilagorna heter olika:** kunden får `Faktura_Kxxxx_Scenkonsult.pdf`, internkopian "
              "`Faktura_Kxxxx_<Kundnamn>.pdf` (ASCII) så att den går att hitta i inkorgen. "
              "Internkopian visar också **Offert skapad** (`carts.created_at` i Stockholmstid) och "
              "ledtiden i dagar fram till fakturan."),
        ("p", "**Utländsk företagskund utan svensk moms (2026-11-02):** fakturamailet, offertmejlet och "
              "orderbekräftelsen visar rätt belopp ur samma momsregel (`src/lib/moms.cjs`). Fakturan blir "
              "NON-VAT INVOICE med kundens VAT-nummer, moms 0 % och lagtext på svenska och engelska. "
              "Regeln och fälten: Dok 5 §3.3.1."),

        ("h1", "2. DNS-konfiguration"),
        ("h2", "2.1 SPF / DKIM"),
        ("table", [
            ["Post", "Typ", "Värde"],
            ["@", "TXT", "v=spf1 include:spf.loopia.se include:amazonses.com ~all"],
            ["send", "TXT", "v=spf1 include:amazonses.com ~all"],
            ["send", "MX", "feedback-smtp.eu-west-1.amazonses.com (prio 10)"],
            ["resend._domainkey", "TXT", "DKIM-nyckel (från Resend)"],
            ["click", "CNAME", "links1.resend-dns.com"],
        ]),
        ("note", "**Viktigt:** SPF på rotnivå måste inkludera `include:amazonses.com` — annars hamnar "
                 "Resend-mail i skräppost."),

        ("h2", "2.2 DMARC"),
        ("note", "**DMARC är enforced sedan 13 juni 2026 — INTE `p=none`.** `p=none` stod kvar i "
                 "projektets instruktionsfält fram till 2026-09-21 och beskrev läget före utrullningen."),
        ("table", [
            ["Post", "Typ", "Värde"],
            ["_dmarc", "TXT",
             "v=DMARC1; p=reject; pct=100; rua=mailto:info@scenkonsult.se; "
             "ruf=mailto:info@scenkonsult.se; adkim=r; aspf=r; sp=reject"],
        ]),
        ("p", "Alla mail som inte passerar SPF/DKIM avvisas vid SMTP-handshake. Subdomäner ärver "
              "reject. **`adkim=r` / `aspf=r` (relaxed alignment) är kritiskt för Resend-flödet** — "
              "envelope-from är `send.scenkonsult.se` medan header-from är `scenkonsult.se`; strict "
              "hade brutit detta. Rapporter (rua/ruf) → `info@scenkonsult.se` (inte `dmarc@` — "
              "existerar ej i Loopia, se lärdom A)."),

        ("h2", "2.2.1 DMARC-utrullningstrappa"),
        ("table", [
            ["Steg", "Policy", "Period"],
            ["1. Övervakning", "p=none", "≥ 30 dagar"],
            ["2. Karantän inledning", "p=quarantine; pct=25", "~2 veckor"],
            ["3. Karantän full", "p=quarantine; pct=100", "≥ 2 veckor rena rapporter"],
            ["4. Reject (slutmål)", "p=reject; sp=reject; pct=100", "Permanent — uppnådd 2026-06-13"],
        ]),
        ("p", "Varje steg ska ha rena rapporter innan nästa. Vid avvikelse — paus, fixa avsändaren, sen "
              "vidare. Aldrig hoppa över ett steg."),

        ("h2", "2.3 DMARC-rapportörer & TLS-RPT"),
        ("p", "Fem aktiva rapportörer skickar dagliga aggregat till info@: Amazon SES, Google "
              "(noreply-dmarc-support@google.com), Microsoft Enterprise + Outlook.com "
              "(dmarcreport@microsoft.com), Yahoo (dmarchelp@yahooinc.com). "
              "**Inga rapporter på flera dagar = problem** (vanligast: rua-adressen tar inte emot). "
              "TLS-RPT: `_smtp._tls` TXT `v=TLSRPTv1; rua=mailto:info@scenkonsult.se` "
              "(aktiverat 22 juni 2026)."),

        ("h2", "2.4 Lärdomar från DMARC-utrullningen"),
        ("ul", [
            "**A — Platshållarvärden i konfig:** `rua=mailto:dmarc@scenkonsult.se` skrevs som exempel och kopierades rakt av, men brevlådan existerade inte — 30 dagars rapportflöde försvann tyst. Fråga efter aktuellt värde eller markera platshållare tydligt.",
            "**B — DKIM överlever forwarding, SPF gör inte:** DMARC kräver bara ETT av DKIM/SPF. `spf:fail` + `dkim:pass` är friskt för forwarded mail.",
            "**C — Microsoft First Contact Safety Tip ≠ DMARC-problem:** \"Du får inte ofta e-post från X\"-banner är Defender by design; hantera med proaktiv kommunikation.",
            "**D — Resend suppression list ≠ DMARC:** suppression sker före DMARC — blockerade mail syns inte i rapporter. Kolla Resend Dashboard → Suppressions.",
            "**E — Stegvis utrullning är obligatorisk.** Aldrig hoppa från `p=none` direkt till reject.",
            "**F — Cache-fördröjning:** rapportör hänger kvar på gammal policy 24–72 h. Verifiera via mxtoolbox.com.",
        ]),

        ("h1", "3. SMS (46elks)"),
        ("table", [
            ["Del", "Detalj"],
            ["Tjänst", "46elks REST API (api.46elks.com/a1/)"],
            ["Avsändare", "FROM_NAME = \"Scenkonsult\" — hårdkodat i alla tre SMS-filer"],
            ["Filer", "_sms.js (delad), sms-send.js, sms-fallback.mjs, _pickup-sms.js"],
        ]),

        ("h1", "4. Sven — AI-chatbot"),
        ("table", [
            ["Del", "Detalj"],
            ["Backend", "netlify/functions/sven-chat.mjs — serverless proxy → Anthropic API (ESM/.mjs, esbuild-bundlad)"],
            ["Modell", "claude-haiku-4-5-20251001"],
            ["Widget", "src/layouts/Layout.astro"],
            ["Endpoint", "/api/sven-chat (v2, export const config)"],
            ["Env-var", "ANTHROPIC_API_KEY"],
            ["Analytics", "/admin/sven/"],
        ]),
        ("note", "**Modulsystem:** `sven-chat.mjs` är inneboende ESM och kräver "
                 "`node_bundler = \"esbuild\"` i `netlify.toml` (nft tracar inte .mjs-importen av "
                 "`_products-generated.mjs`). Se Dok 6 §3.3."),

        ("h2", "4.1 Produktregistret — en källa (förtydligat 2026-09-21)"),
        ("p", "Registret byggs vid varje build och skrivs **aldrig** för hand:"),
        ("code", "src/lib/sven-products.mjs      (SVEN_SOURCES, buildSvenProducts, cartIdFor)\n"
                 "        ↓  netlify/generate-products.mjs\n"
                 "netlify/functions/_products-generated.mjs\n"
                 "        ↓  import\n"
                 "netlify/functions/sven-chat.mjs"),
        ("p", "`sven-chat.mjs` importerar fyra symboler: `CART_ID_LISTA`, `PRODUKTER_OCH_PRISER`, "
              "`SVEN_FACTS` och sedan 2026-11-17 `SVEN_PRODUKTER` — samma register som frontend, med namn "
              "och pris per cart-ID, för ärendekorten (§4.2). Modulen exporterar även `QUOTE_CATALOG`, som "
              "ingen importerar."),
        ("p", "`buildSvenProducts` hoppar över `active: false` sedan 2026-10-17 — tretton "
              "utgångna produkter låg tidigare i registret, bl.a. PAK-0004 under sluggen `ljus-medium`. "
              "Byggkörningen 2026-12-06 gav **330 cart-ID:n** (312 den 2026-11-23), 191 produktrader, "
              "388 poster i QUOTE_CATALOG och 72 rader i SVEN_FACTS. Siffrorna ändras "
              "med sortimentet — läs dem ur bygget (`generate-products.mjs` skriver ut dem), inte härifrån."),
        ("p", "**SVEN_FACTS** byggs ur `site.json` och `tjanster.json`: kontaktuppgifter med öppettider "
              "ur `company.openingHours` (\"mån–fre 09:00–17:00, lör–sön 12:00–15:00\" sedan "
              "2026-10-02), frakt, montering och sedan 2026-09-28 regeln om plant underlag för scen."),
        ("ul", [
            "**Helger (2026-10-11):** faktarader ur `phoneHours` och `weekendNote` plus en regel i "
            "systemprompten — helgtiderna är depåtider för hämtning och återlämning; kvällar och helger är "
            "telefonen bara jour vid pågående uthyrning, nya förfrågningar går via formulär eller varukorg.",
            "**Scen (2026-10-17):** plattformsraderna har benhöjderna (`ben 40 cm` för 1×1, `ben 20/40/60 cm` för 1×2) och en regel om trappor vid 20 cm. Scentillbehören — trappor, kjolar, räcken, ramp, tälttak — saknades helt i prislistan, eftersom generatorn läste `scenes.accessories`, som inte finns. Läser nu `tillbehor`, med enhet per rad (`/dygn`, `/m²`, per segment för kjolarna); `produktregister.test` kontrollerar att varje aktivt scentillbehör finns i prislistan.",
            "**Frakt (2026-10-09):** Sven nämner bara standardfordonen — vanlig bil, stor bil, lätt "
            "lastbil. Släpvagn är ett internt undantag: SVEN_FACTS säger uttryckligen att den inte ska "
            "nämnas, och llms.txt och Excel-katalogen nämner inga fordon. Släpartiklarna SK-LEV-0002 och "
            "-0006 ligger kvar i QUOTE_CATALOG för gamla ordrar.",
            "**Ljud & ljus (2026-10-12):** registret har ett avsnitt om konfiguratorns paket. Utgångna "
            "produkter (`active: false`, t.ex. 190\"-dukarna) filtreras bort ur prislistan.",
            "**Live och bild (2026-11-26 / 2026-12-06):** Svens exempel och fraktfakta följer Live-serien med line array — bara LED-vägg och Live XXL tvingar lastbil (tidigare stod \"line array och Live XL\"). Registret pekar på de nya bildsidorna och tar med streamingartiklarna (STR-0001–0016) och Kameratekniker.",
        ]),
        ("note", "**Rättelse:** flera äldre beskrivningar talade om \"80 produkter i "
                 "`SVEN_PRODUCTS`-objektet i `Layout.astro`\". Det stämmer inte sedan `d63a3f86`. "
                 "Det finns inget `SVEN_PRODUCTS`-objekt i `Layout.astro` — bara en kommentar som pekar "
                 "på källan. En handskriven produktlista där skulle tyst gå isär med katalogen."),

        ("h2", "4.2 Funktioner"),
        ("p", "Kundtyp tidigt (företag/privatperson/förening → `customerType` styr prisvisning); "
              "klickbara markdown-länkar; varukorgsintegrering via `[CART:id]`-taggar → lavendelknapp "
              "som kör `skCart.add()`; vidarekoppling via `[FORWARD:offert|ring|fraga]`. "
              "Teatermask-ikon växlar via regex. Inaktivitets-popup 40 s → badge, +8 s → auto-öppnar. "
              "Betyg 1–5 ★ efter 2 svar. Loggning via `SVEN_LOG:{JSON}`."),
        ("note", "**Ärendekorten får med produkterna (2026-11-17).** Kortet i Inkommen skapades tidigare med "
                 "`items: []` när Sven lovade uppföljning, och FORWARD-knappen tog bara med taggarna i sitt "
                 "eget svar — men Sven taggar nästan alltid produkterna i ett tidigare svar, så de flesta "
                 "kort saknade produkter. Nu samlar `sven-chat` alla `[CART:]`-taggar i samtalet, slår upp "
                 "namn och pris i `SVEN_PRODUKTER` och lägger dem på kortet. Ett befintligt kort i Inkommen "
                 "fylls på när nya taggar kommer, **aldrig efter att admin tagit det**. Widgetens "
                 "FORWARD-knapp tar med taggar från hela samtalet. Test: `test/sven-kort-produkter.test.mjs`."),
        ("note", "**Kontaktkrav före vidarekoppling (2026-07-20):** Sven avger inte `[FORWARD]` förrän "
                 "kunden uppgett namn + minst en kontaktväg (e-post eller telefon). Obligatoriskt block "
                 "i systemprompten."),

        ("note", "**Fråga Sven-knappar (2026-10-18):** sidorna har egna knappar med `data-sven-oppna` (slutrutan, "
                 "FAQ, guidernas sidokolumn, startsidan) som klickar på `#sven-toggle`. Varje komponent "
                 "kopplar knapparna med skyddet `data-sven-kopplad` så att en knapp aldrig får två lyssnare "
                 "när flera komponenter finns på samma sida. Knapparna finns även på desktop."),
        ("note", "**Inga svarstidslöften på sajten (2026-10-18).** \"2 tim svarstid\", \"inom en arbetsdag\", "
                 "\"normalt/oftast samma dag\" och \"senast nästa vardag\" är borttagna ur alla sidor; texten "
                 "säger \"så snart vi kan\". Lagstadgade frister (GDPR-begäran inom 30 dagar) står kvar."),

        ("h2", "4.3 Svens karaktär"),
        ("p", "Ville bli artist, jobbar nu som intendent bakom scenen. Hjälpsam och kunnig med en "
              "bitter underton som slipper igenom ibland. Torr humor, aldrig på kundens bekostnad."),

        ("h1", "5. Ändringshistorik"),
        ("table", [
            ["Version", "Datum", "Ändring"],
            ["v19.2", "2026-12-06",
             "§4.1 330 cart-ID:n. Frakt- och sortimentsfakta följer Live line array (bara LED-vägg och Live XXL tvingar "
             "lastbil) och de nya bildsidorna med streaming. Feedbackmailet: formuläret landar på /feedback/mottaget/ (Dok 3 §2.5)."],
            ["v19.1", "2026-11-23",
             "§1.7 momsfri utländsk företagskund i mailen. §4.1 SVEN_PRODUKTER importeras, 312 cart-ID:n. "
             "§4.2 Svens ärendekort får med produkterna ur hela samtalet."],
            ["v19.0", "2026-10-18",
             "§4.2 Fråga Sven-knappar med data-sven-oppna och skyddet mot dubbla lyssnare. Inga svarstidslöften på sajten."],
            ["v18.5", "2026-10-18",
             "§1.4 omskriven: kundläge klar korg/förslag i stället för Boka detta nu (fanns inte i koden). Kvittot lovar ingen svarstid. "
             "Kunddata escapas i alla mail (_lib.escapeHtml); sleep(600) även i fakturautskicken; honeypot phone2 i kontakt/feedback. "
             "Sven: historiken valideras, systemprompten cachas, prislistan utan utgångna produkter."],
            ["v18.4", "2026-10-17",
             "§4.1 Svens scentillbehör med enhet per rad."],
            ["v18.3", "2026-10-17",
             "§4.1 rättelse: 1×1 har ben 40 cm."],
            ["v18.2", "2026-10-17",
             "§4.1 scentillbehören i Svens prislista (lästes från ett fält som inte fanns), benhöjder per plattform."],
            ["v18.1", "2026-10-17",
             "§4.1 utgångna produkter ur Svens register: 307 cart-ID:n. QUOTE_CATALOG-exporten importeras inte av någon."],
            ["v18.0", "2026-10-17",
             "Ny §1.7 Faktura-mail (internkopians bilaga döps efter kund, Offert skapad + ledtid). §4.1 "
             "320 cart-ID:n, 180 produktrader, 361 QUOTE_CATALOG-poster; SVEN_FACTS med helger som jour, "
             "frakt utan släp, ljud & ljus-paketen."],
            ["v17.0", "2026-10-02",
             "Ny §1.6 Offertpåminnelser och nej-svar (påminnelsemail via cart-message, nej-länken "
             "registrerar aldrig något, notis vid nej, mallar i chat_templates). §1.2 skicka-kontakt "
             "används av /en/ med språkmarkering. §4.1 317 cart-ID:n, QUOTE_CATALOG-exporten, "
             "SVEN_FACTS-källor inkl. öppettider och underlagsregeln."],
            ["v16.0", "2026-09-21",
             "Ny §4.1 Produktregistret — en källa, med kedjan sven-products.mjs → generate-products.mjs "
             "→ _products-generated.mjs, de faktiska exportnamnen (CART_ID_LISTA, PRODUKTER_OCH_PRISER, "
             "SVEN_FACTS) och 301 cart-ID verifierade mot bygget. Rättelse av påståendet om 80 produkter "
             "i Layout.astro. §1.1 not om att avsändaren är hej@, inte noreply@. §2.2 not om att p=none "
             "är föråldrat. §4 uppdelad i §4.1–4.3."],
            ["v15.0", "2026-07-25", "Reissue oförändrad (inga funktionella ändringar i e-post/DNS/SMS/Sven under v15-genomgången)."],
            ["v14.0", "2026-07-22", "§4.1 sven-chat.mjs + esbuild-not. Ny §4.2 Svens kontaktkrav. §3 sms-fallback.mjs."],
            ["v13.1", "2026-06-23", "DMARC-sektionen utökad."],
        ]),
    ],
)
