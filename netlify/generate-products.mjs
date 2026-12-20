// netlify/generate-products.mjs
// Körs vid byggtid: läser src/data/*.json → genererar netlify/functions/_products-generated.mjs
// Lägg till i netlify.toml build-kommando FÖRE npm run build

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildSvenProducts } from '../src/lib/sven-products.mjs';
import { lasData, skapaFyllare } from '../src/lib/prisplatshallare.mjs';
import { resolveBuilder, itemsFor, totalFor, minTotal } from '../src/lib/karaoke-builder.mjs';
import * as LL from '../src/lib/ljud-ljus-builder.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.join(__dirname, '..');
const DATA      = path.join(ROOT, 'src/data');
const OUT       = path.join(__dirname, 'functions/_products-generated.mjs');
const OUT_JSON  = path.join(ROOT, 'src/data/quote-catalog.json');

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
}

const scenes = readJson('scenes.json');
const ljud   = readJson('ljud.json');
const ljus   = readJson('ljus.json');
const dj     = readJson('dj.json');
const bild   = readJson('bild.json');
const karaoke = readJson('karaoke.json');
const ljudLjus = readJson('ljud-ljus.json');
const tjanster = readJson('tjanster.json');
const el     = readJson('el.json');
const site   = readJson('site.json');
// Platshållare i texterna ({pris:SK-…}, {teknikerpris} …) — samma ifyllning som bygget.
const fyllPris = skapaFyllare(lasData(path.join(ROOT, 'src/data')));

// El-tillbehör (konsoliderat i el.json 2026):
//   ingen 'categories'-flagga = visas på BÅDA (ljud + ljus)
//   categories=['ljud']       = endast Ljudtillbehör
//   categories=['ljus']       = endast Ljustillbehör
function _elFor(category) {
  return (el.products || []).filter(p => {
    const cats = p.categories;
    return !cats || cats.includes(category);
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmtPrice(p) {
  return p.toLocaleString('sv-SE') + ' kr';
}

function cartLine(name, cartId, price) {
  return `${name} → ${cartId} → ${fmtPrice(price)}`;
}

function prodLine(name, price, priceNote, extra) {
  const unit = priceNote || '/dygn';
  const tail = extra ? ` — ${extra}` : '';
  return `- ${name}: ${fmtPrice(price)}${unit}${tail}`;
}

// ── CART-ID-LISTA ─────────────────────────────────────────────────────────────

// Byggs från src/lib/sven-products.mjs — samma register som Layout.astro
// matar in i window.__SK_PRODUCTS__. Håll dem aldrig åtskilda igen:
// en cart-ID som Sven taggar men frontend saknar filtreras bort tyst.
const SVEN_PRODUKTER = buildSvenProducts({
  scenes, ljud, ljus, dj, bild, tjanster, karaoke, el,
});
const cartLines = Object.entries(SVEN_PRODUKTER).map(([cartId, p]) => cartLine(p.name, cartId, p.price));

const CART_ID_LISTA = cartLines.join('\n');

// ── PRODUKTER & PRISER ────────────────────────────────────────────────────────

const sects = [];
// Utgångna produkter (active:false) får aldrig nå Svens prislista — varje loop
// nedan filtrerar på aktiv(). (2026-10-17 filtrerades bara cart-ID-listan.)
const aktiv = (p) => p && p.active !== false;

// SCEN
sects.push('SCEN → /vara-tjanster/hyra-scen/');
scenes.products.filter(aktiv).forEach(p => {
  const dim  = p.dimensions ? ` (${p.dimensions}${p.size ? ', ' + p.size : ''})` : '';
  const pers = p.persons ? ` — ${p.persons}` : '';
  sects.push(prodLine(`${p.name}${dim}`, p.price, '/dygn', pers.trim() || undefined));
});
if (scenes.modules?.length) {
  sects.push('Plattformsmoduler för egen scen-konfiguration:');
  scenes.modules.filter(aktiv).forEach(m => {
    const ben = Array.isArray(m.heights) && m.heights.length ? `ben ${m.heights.join('/')} cm` : undefined;
    sects.push(prodLine(m.name, m.price, '/dygn', ben));
  });
  sects.push('Scenhöjd = benens höjd. Vid 20 cm behövs ingen trappa; trappor finns för 40 och 60 cm.');
}
// Fältet heter `tillbehor` — fram till 2026-10-17 lästes `scenes.accessories`,
// som inte finns, så trappor, kjolar och räcken saknades i Svens prislista.
const _scenAcc = (scenes.tillbehor || []).filter(a => a && a.active !== false && a.price && a.name);
if (_scenAcc.length) {
  // Enheten följer med: /dygn, /m² (filtmatta) och per segment för kjolarna,
  // som räknas i hela segment per sida.
  const accStr = _scenAcc.map(a => `${a.name} ${fmtPrice(a.price)}${a.priceNote || '/dygn'}${a.segmentMeters ? ' per segment' : ''}`).join(', ');
  sects.push(`Tillbehör: ${accStr}`);
}
sects.push('Tumregel: 2–3 m² per person på scen.\n');

// LJUD EVENT
sects.push('LJUD EVENT → /vara-tjanster/hyra-ljud/event/');
(ljud.event?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
sects.push('');

// LJUD LIVE
sects.push('LJUD LIVE → /vara-tjanster/hyra-ljud/live/');
(ljud.live?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
(ljud.live?.lineArray || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, p.priceNote || '/enl. offert', p.persons));
});
sects.push('');

// LJUD PORTABELT
sects.push('LJUD PORTABELT → /vara-tjanster/hyra-ljud/portable/');
(ljud.portable?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
(ljud.kolumnNoMic || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
sects.push('');

// LJUD MUSIK/DANS
sects.push('LJUD MUSIK/DANS → /vara-tjanster/hyra-ljud/music/');
(ljud.music?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
sects.push('');

// MIXERBORD
if (ljud.mixers?.length) {
  sects.push('MIXERBORD (tillbehör till ovan)');
  ljud.mixers.forEach(p => {
    if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn'));
  });
  sects.push('');
}

// LJUS PAKET
sects.push('LJUS PAKET → /vara-tjanster/hyra-ljus/fardiga-paket/');
(ljus.paket?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn', p.persons));
});
sects.push('');

// LJUS EFFEKTER
sects.push('LJUS EFFEKTER → /vara-tjanster/hyra-ljus/ljuseffekter/');
(ljus.effekter?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, p.priceNote || '/dygn'));
});
sects.push('');

// LJUS RÖK & PYRO
sects.push('LJUS RÖK & PYRO → /vara-tjanster/hyra-ljus/rok-pyro/');
(ljus.rok?.products || []).forEach(p => {
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, p.priceNote || '/dygn'));
});
if (ljus.rok?.tillbehor?.length) {
  sects.push('Förbrukningsvaror:');
  ljus.rok.tillbehor.forEach(p => {
    if (p.price && aktiv(p)) sects.push(`  - ${p.name}: ${fmtPrice(p.price)}`);
  });
}
sects.push('');

// DJ
sects.push('DJ-UTRUSTNING → /vara-tjanster/hyra-dj/');
Object.values(dj.equipment || {}).forEach(p => {
  // DJ-tjänsterna (type 'service', t.ex. "Junior DJ — 2 tim") är fast pris per
  // bokning — inte per dygn. dj.json anger ingen egen enhet för dem.
  if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, p.priceNote || (p.type === 'service' ? ' per bokning' : '/dygn')));
});
sects.push('DJ-PAKET (inkl. ljud & ljus) → /vara-tjanster/hyra-dj/');
(dj.packages || []).filter(aktiv).forEach(p => {
  sects.push(prodLine(p.name + ' (' + p.tagline + ')', p.price, ' exkl. moms'));
});
sects.push('');

// Karaoke
// Karaoke byggs av vanliga artiklar på /vara-tjanster/hyra-karaoke/ — de färdiga
// karaokepaketen är utgångna (active:false) och ska inte rekommenderas.
{
  const kb = resolveBuilder(karaoke, { scenes, ljud, ljus, dj, bild, tjanster, karaoke, el });
  sects.push('KARAOKE — kunden bygger själv på /vara-tjanster/hyra-karaoke/ (från ' + minTotal(kb) + ' kr/dygn exkl. moms)');
  sects.push('Välj högtalare, mikrofoner, mixer, bild (egen skärm/projektor/skärm), dator, ljus och rök. Varje del är en vanlig artikel och kan [CART:]-taggas med sitt ID.');
  for (const p of kb.presets) {
    const ids = itemsFor(kb, p.sel).map(i => i.qty > 1 ? i.cartId + ' (' + i.qty + ' st)' : i.cartId).join(', ');
    sects.push('- Snabbval ' + p.label + ' (' + p.sub + '): ' + totalFor(kb, p.sel) + ' kr/dygn exkl. moms — ' + ids);
  }
  for (const p of (karaoke.packages || []).filter(p => p.active !== false)) {
    sects.push(prodLine(p.name + ' (' + p.tagline + ')', p.price, ' exkl. moms'));
  }
  sects.push('');
}

// LJUD + LJUS I ETT PAKET — konfiguratorn på /vara-tjanster/hyra-ljud-och-ljus/
{
  const R = LL.resolveLjudLjus(ljudLjus, { scenes, ljud, ljus, dj, bild, tjanster, karaoke, el });
  sects.push('LJUD + LJUS I ETT PAKET — kunden svarar privat/företag, gästantal och fokus (tal/musik/båda) på /vara-tjanster/hyra-ljud-och-ljus/ (från ' + LL.minRecommended(R) + ' kr/dygn exkl. moms). Hänvisa dit när kunden vill ha både ljud och ljus. Förslag:');
  for (const seg of ['privat', 'foretag']) for (const focus of ['tal', 'musik', 'bada']) for (const g of R.guests) {
    const sel = LL.recommend(R, seg, g.id, focus);
    const ids = LL.itemsFor(R, sel, seg).map(i => i.qty > 1 ? i.cartId + ' (' + i.qty + ' st)' : i.cartId).join(', ');
    sects.push('- ' + seg + ', ' + g.label + ', ' + focus + ': ' + LL.totalFor(R, sel, seg) + ' kr/dygn — ' + ids);
  }
  sects.push('');
}

// TEKNIKER & TJÄNSTER (centraliserade i tjanster.json.services efter konsolidering)
const _svcLjud = (tjanster.services || []).filter(s => s.categories?.includes('ljud'));
const _svcBild = (tjanster.services || []).filter(s => s.categories?.includes('bild'));
if (_svcLjud.length) {
  sects.push('TEKNIKER/TJÄNSTER LJUD → /vara-tjanster/hyra-ljud/live/');
  _svcLjud.filter(aktiv).forEach(p => { sects.push(prodLine(p.name, p.price, p.priceNote || '/tim')); });
  sects.push('');
}
if (_svcBild.length) {
  sects.push('TEKNIKER/TJÄNSTER BILD → /vara-tjanster/hyra-bild-projektorer-skarmar/');
  _svcBild.filter(aktiv).forEach(p => { sects.push(prodLine(p.name, p.price, p.priceNote || '/tim')); });
  sects.push('');
}

// BILD — en sida per underkategori (2026-12-06)
const _bildSekt = [
  ['PROJEKTORER → /vara-tjanster/hyra-bild-projektorer-skarmar/', (p) => p.section === 'projektor'],
  ['TV-SKÄRMAR 65–75″ → /vara-tjanster/hyra-bild-tv-skarmar/', (p) => p.section === 'skarm'],
  ['LED-TRAILERS → /vara-tjanster/hyra-bild-led-trailer/', (p) => p.section === 'trailer'],
  ['LED-VÄGG → /vara-tjanster/hyra-bild-led-vagg/', (p) => p.section === 'led-tross'],
];
for (const [rubrik, f] of _bildSekt) {
  const rader = (bild.products || []).filter((p) => p.price && aktiv(p) && f(p));
  if (!rader.length) continue;
  sects.push(rubrik);
  rader.forEach((p) => sects.push(prodLine(p.name, p.price, '/dygn')));
  sects.push('');
}

// STREAMING & HYBRIDMÖTEN
const _stream = (bild.tillbehor || []).filter((p) => p.price && aktiv(p) && String(p.group || '').startsWith('streaming-'));
if (_stream.length) {
  sects.push('STREAMING & HYBRIDMÖTEN → /vara-tjanster/streaming-och-hybridmoten/');
  _stream.forEach((p) => sects.push(prodLine(p.name, p.price, '/dygn')));
  sects.push('');
}

// PROJEKTORDUKAR
if (bild.dukar?.length) {
  sects.push('PROJEKTORDUKAR → /vara-tjanster/hyra-bild-projektorer-skarmar/');
  bild.dukar.filter(aktiv).forEach(p => {
    if (p.price && aktiv(p)) sects.push(prodLine(p.name, p.price, '/dygn'));
  });
  sects.push('');
}

const PRODUKTER_OCH_PRISER = sects.join('\n');

// ── QUOTE_CATALOG ─────────────────────────────────────────────────────────────
// OBS (2026-10-17): exporten importeras inte av någon fil. Admins produktväljare
// läser src/data/quote-catalog.json från generate-quote-catalog.py — ändra där.
// Behålls tills vidare för räkneraden i byggloggen.
// Struktur: Scen | Scentillbehör | Ljud | Ljudtillbehör | Ljus | Ljustillbehör | DJ | Bild | Tjänster
function qp(p) {
  return { id: p.artno || p.slug || p.id || '', artno: p.artno||'', name: p.name, price: p.price || 0 };
}
const QUOTE_CAT = {};
const frakt = readJson('tjanster.json');

// Scen
QUOTE_CAT['Scen'] = { sub: {
  'Färdiga paket':     scenes.products.filter(p=>p.price).map(p=>({id:p.artno||('scen-'+p.id),artno:p.artno||'',name:p.name,price:p.price})),
  'Plattformsmoduler': (scenes.modules||[]).filter(p=>p.price).map(p=>({id:p.artno||p.slug,artno:p.artno||'',name:p.name,price:p.price})),
}};
QUOTE_CAT['Scentillbehör'] = { products: (scenes.tillbehor||scenes.accessories||[]).filter(p=>p.price).map(p=>({id:p.artno||p.slug||'scen-acc',artno:p.artno||'',name:p.name,price:p.price})) };
QUOTE_CAT['Pipe & Drape'] = { products: (scenes.pipeDrape||[]).filter(p=>aktiv(p)&&p.price).map(p=>({id:p.artno||p.slug,artno:p.artno||'',name:p.name,price:p.price})) };

// Ljud (paket + mixers)
QUOTE_CAT['Ljud'] = { sub: {
  'Portable': (ljud.portable?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Kolumnhögtalare (utan mik)': (ljud.kolumnNoMic||[]).filter(p=>p.slug&&p.price).map(qp),
  'Event':    (ljud.event?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Music':    (ljud.music?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Live':     (ljud.live?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Mixers':   (ljud.mixers||[]).filter(p=>p.slug&&p.price).map(qp),
}};

// Ljudtillbehör (mikrofoner + kabel/tillbehör + el)
QUOTE_CAT['Ljudtillbehör'] = { sub: {
  'Mikrofoner':        (ljud.mikrofoner||[]).filter(p=>p.artno||p.slug).map(qp),
  'Kabel & tillbehör': (ljud.tillbehor_mikrofon||[]).filter(p=>p.artno||p.slug).map(qp),
  'Övriga tillbehör':  (ljud.tillbehor_ljud||[]).filter(p=>p.artno||p.slug).map(qp),
  'El-tillbehör':      _elFor('ljud').filter(p=>p.artno||p.slug).map(qp),
}};

// Ljus (paket + effekter)
QUOTE_CAT['Ljus'] = { sub: {
  'Färdiga paket':  (ljus.paket?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Lösa effekter':  (ljus.effekter?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Rök & pyro':     (ljus.rok?.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Stativ & tross': (ljus.stativ?.products||[]).filter(p=>p.slug&&p.price).map(qp),
}};

// Ljustillbehör (dmx + stativ-tillbehör + rök-förbrukning + el)
QUOTE_CAT['Ljustillbehör'] = { sub: {
  'DMX-styrning':    (ljus.dmx?.tillbehor||[]).filter(p=>p.artno||p.slug).map(qp),
  'Stativ & fästen': (ljus.stativ?.tillbehor||[]).filter(p=>p.artno||p.slug).map(qp),
  'Rök förbrukning': (ljus.rok?.tillbehor||[]).filter(p=>p.artno||p.slug).map(qp),
  'El-tillbehör':    _elFor('ljus').filter(p=>p.artno||p.slug).map(qp),
}};

// DJ
QUOTE_CAT['DJ'] = { products: [
  ...Object.values(dj.equipment||{}).filter(p=>p.slug&&p.price).map(qp),
  ...(dj.packages||[]).filter(p=>p.artno&&p.price).map(p=>({artno:p.artno,name:p.name,price:p.price}))
]};

// Karaoke
QUOTE_CAT['Karaoke'] = { products:
  (karaoke.packages||[]).filter(p=>p.artno&&p.price).map(p=>({artno:p.artno,name:p.name,price:p.price}))
};

// Bild
QUOTE_CAT['Bild'] = { sub: {
  'Projektorer & skärmar': (bild.products||[]).filter(p=>p.slug&&p.price).map(qp),
  'Projektordukar':        (bild.dukar||[]).filter(p=>p.slug&&p.price&&p.active!==false).map(qp),
  'Tillbehör':             (bild.tillbehor||[]).filter(p=>p.slug&&p.price).map(qp),
}};

// Tjänster
// Leverans-poster genereras dynamiskt från frakt.leverans — plockar alla leverans-keys
// utom meta-nycklar (label/description/zon/selection_rules). Garanterar att nya transporttyper
// (storbil, storbil_slap, extern_lev …) automatiskt syns i quote-catalog utan att denna fil ändras.
const _LEV_META = new Set(['label', 'description', 'zon', 'selection_rules']);
const _levProducts = Object.entries(frakt.leverans||{})
  .filter(([k,v]) => !_LEV_META.has(k) && v && typeof v === 'object' && v.pris)
  .flatMap(([k,v]) => {
    const rows = [{ id: v.artno || v.id, name: 'Leverans — ' + v.label, price: v.pris }];
    if (v.enkel && v.enkel.pris) {
      rows.push({ id: v.enkel.artno || v.enkel.id, name: 'Leverans — ' + v.enkel.label, price: v.enkel.pris });
    }
    return rows;
  });

QUOTE_CAT['Tjänster'] = { products: [
  ..._levProducts,
  {id:frakt.montering.artno||'SK-TJN-0001', name:`Montering & demontering (${frakt.montering.prisPerTimme} kr/tim)`, price:frakt.montering.prisPerTimme},
  ...(frakt.fakturaavgift?.options||[]).map(f=>({id:f.artno||f.id,name:f.label,price:f.pris})),
]};
// Alias för bakåtkompatibilitet med äldre ordrar
QUOTE_CAT['Tillägg'] = QUOTE_CAT['Tjänster'];
QUOTE_CAT['Eigen rad'] = { products: [{id:'custom',artno:'',name:'Ange benämning och pris →',price:0,type:'product',custom:true}] };

const QUOTE_CATALOG_JS = JSON.stringify(QUOTE_CAT);
const qcCount = Object.values(QUOTE_CAT).reduce((n,v)=>n+(v.products?.length||0)+Object.values(v.sub||{}).reduce((m,a)=>m+a.length,0),0);

// ── SVEN_FACTS ────────────────────────────────────────────────────────────────
// Auto-genererat faktablock för Sven-chatboten (sven-chat.js).
// Källor: site.json (kontakt + FAQ) och tjanster.json (frakt + montering).
// Syfte: hålla Svens fakta/FAQ i synk med sajten på samma sätt som produkterna,
// så att ändringar i site.json/tjanster.json automatiskt når Sven utan handredigering.
const svenFacts = [];

// Kontaktuppgifter — från site.json.company (källa: sajtens strukturerade data)
const _co = site.company || {};
const _addr = _co.address || {};
const _hours = (_co.openingHours || '').replace('Mo-Fr', 'mån–fre').replace('Sa-Su', 'lör–sön').replace(/-/g, '–');
svenFacts.push('═══ KONTAKTINFO ═══');
const _phoneHours = (_co.phoneHours || '').replace('Mo-Fr', 'mån–fre').replace('Sa-Su', 'lör–sön').replace(/-/g, '–');
if (_hours) svenFacts.push(`Depåns öppettider (hämtning och återlämning): ${_hours}`);
if (_co.phone) svenFacts.push(`Tel: ${_co.phone}${_phoneHours ? ` (bemannad ${_phoneHours}; kvällar och helger ENDAST jour för kunder med pågående uthyrning)` : ''}`);
if (_co.weekendNote) svenFacts.push(`Helger: ${_co.weekendNote}`);
if (_co.email) svenFacts.push(`E-post: ${_co.email}`);
if (_addr.street) svenFacts.push(`Adress: ${_addr.street}, ${_addr.postalCode || ''} ${_addr.city || ''}`.replace(/\s+/g, ' ').trim());
svenFacts.push('Serviceområde: Hela Storstockholm.');
svenFacts.push('');

// FRAKT & LEVERANS — alla fordon dynamiskt från tjanster.json.leverans (samma mönster som quote-catalog)
svenFacts.push('═══ FRAKT & LEVERANS ═══');
svenFacts.push('Vi kör ut och hämtar upp utrustningen. Pris avser tur & retur (enkelresa = halva, kund hämtar/lämnar själv). Transport ingår ALDRIG i hyrespriset — det tillkommer alltid. Priser gäller inom Storstockholm; längre transporter offereras separat.');
svenFacts.push('Rätt fordon väljs automatiskt utifrån hur mycket och hur skrymmande varukorgen är: vanlig bil, stor bil eller lätt lastbil. Scen: plattformar 1×1 m 1–4 st vanlig bil, 5+ stor bil; plattformar 1×2 m 1–8 st stor bil, 9+ lätt lastbil. LED-vägg och Live XXL går alltid med lätt lastbil; Live Large, Large+ och XL räknas som skrymmande (stor bil). Släpvagn är ingen standard — nämn den inte. Fordonsalternativ (pris tur & retur / enkelresa, exkl. moms):');
Object.entries(tjanster.leverans || {})
  .filter(([k,v]) => !_LEV_META.has(k) && v && typeof v === 'object' && v.pris && !v.undantag && !v.ersattAv)
  .forEach(([k,v]) => {
    const enkel = v.enkelresa ? ` / ${fmtPrice(v.enkelresa)} enkel` : '';
    svenFacts.push(`- ${v.label.replace(/\s*\(tur & retur\)/i,'')}: ${fmtPrice(v.pris)} t&r${enkel}`);
  });
svenFacts.push('Säg priserna ungefärligt och hänvisa till att exakt frakt bekräftas i offerten utifrån adress och produktval.');
svenFacts.push('');

// MONTERING — från tjanster.json.montering
const _mont = tjanster.montering || {};
svenFacts.push('═══ MONTERING & TEKNIK ═══');
svenFacts.push('Enklare utrustning levereras för självmontering — det går alltid bra att montera själv.');
if (_mont.prisPerTimme) svenFacts.push(`Montering & demontering som tillval: ${fmtPrice(_mont.prisPerTimme)}/tim (debiteras per påbörjad 15-minutersperiod à ${fmtPrice(Math.round(_mont.prisPerTimme/4))}).`);
svenFacts.push('Större scenpaket (Large och uppåt), LED-skärmar och komplex ljusutrustning kräver montering/tekniker — prissätts separat.');
svenFacts.push('Scen: monteringstiden förutsätter plant, fast underlag (asfalt, betong, trägolv, jämn kortklippt gräsmatta). Höjdskillnad över ca 5 cm över scenytan = ojämnt — då behövs justerbara ben. Be kunden berätta om underlaget vid bokning (gärna med en bild), annars kan det bli extra leverans och längre montering.');
svenFacts.push('');

// LJUD-TIPS — kompletterande subbasar för event
svenFacts.push('═══ LJUD: KOMPLETTERANDE SUBBAS ═══');
svenFacts.push('Event-paketen (Small/Medium/Large) räcker bra för tal och bakgrundsmusik. Ska kunden spela MUSIK eller ha dans på eventet — tipsa om att komplettera med en subbas för mer kraft och djup i basen. Subbas 12″ (449 kr/dygn) för mindre event, Subbas 15″ (599 kr/dygn) för större event eller där basen verkligen ska kännas. Subbasen ansluts enkelt mellan ljudkälla och högtalare (plug & play).');
svenFacts.push('');

// HYRESPERIOD & HELG
svenFacts.push('═══ HYRESPERIOD ═══');
svenFacts.push('Normal hyresperiod är 22 timmar — hämtning kl 13:00, återlämning kl 11:00 dagen efter. Flexibelt vid behov, längre perioder mot tillägg.');
svenFacts.push('Helg: hyr du på fredagen kan du ofta behålla utrustningen till måndag och betala bara ETT dygn — men det förutsätter att produkten inte är bokad av någon annan under helgen. Vi är flexibla när det går, men lova inget; hänvisa till tillgänglighet.');
svenFacts.push('');

// BETALSÄTT — speglar site.json FAQ "Vilka betalsätt accepterar ni?"
svenFacts.push('═══ BETALSÄTT ═══');
const _payFaq = (site.faq || []).find(f => /betalsätt|betalning|betala/i.test(f.q || ''));
if (_payFaq) {
  svenFacts.push(fyllPris(_payFaq.a).replace(/<[^>]+>/g, ''));
} else {
  svenFacts.push('Privatpersoner betalar via Swish, förskottsfaktura eller med kort vid hämtning. Företag faktureras normalt (5–30 dagars kredit) men kan kort-betala vid hämtning om kredit saknas. Vi tar de flesta betalkort: Visa, Mastercard, Maestro, Amex, samt Apple Pay och Google Pay.');
}
svenFacts.push('Bokningsavgift 49 kr (exkl. moms) tillkommer per order.');
svenFacts.push('');

// AVBOKNING & ÄNDRING — MÅSTE spegla hyresvillkoren §3 (privatperson) / §4 (företag)
// och den kondenserade versionen i netlify/functions/_invoice-villkor.js.
// Ändras villkoren: uppdatera BÅDA hyresvillkorssidorna, _invoice-villkor.js OCH detta block.
svenFacts.push('═══ AVBOKNING & ÄNDRING ═══');
svenFacts.push('Detta är de enda giltiga avbokningsreglerna. Hitta ALDRIG på egna tidsgränser (t.ex. "48 timmar") eller avbokningsavgifter — de finns inte.');
svenFacts.push('Utrustningshyra (allt utom bokad DJ), räknat från hyresperiodens start:');
svenFacts.push('- Mer än 7 dagar före: kostnadsfri avbokning, full återbetalning, inga avgifter.');
svenFacts.push('- 3–7 dagar före: 50 % av hyresbeloppet återbetalas.');
svenFacts.push('- Färre än 3 dagar före: ingen återbetalning.');
svenFacts.push('Bokad DJ (artisten reserverar sitt datum — separata regler):');
svenFacts.push('- Mer än 60 dagar före: full återbetalning, inga avgifter.');
svenFacts.push('- 30–60 dagar före: 50 % av bokningsbeloppet återbetalas.');
svenFacts.push('- Färre än 30 dagar före: ingen återbetalning.');
svenFacts.push('ÄNDRING är inte samma sak som avbokning: byte av datum eller utrustning är kostnadsfritt oavsett hur nära eventet det sker, förutsatt att önskad utrustning finns tillgänglig. Tipsa gärna om ombokning som alternativ till avbokning.');
svenFacts.push('Avbokning och ändring ska alltid göras skriftligen (mail till info@scenkonsult.se).');
svenFacts.push('Samma regler gäller privatpersoner och företag. Konsumenter har normalt 14 dagars ångerrätt vid distansavtal, men genom att slutföra bokningen godkänner kunden att tjänsten påbörjas omedelbart — infaller hyresperioden inom ångerfristen upphör ångerrätten och återbetalning sker enligt reglerna ovan.');
svenFacts.push('Hänvisa vid detaljfrågor till hyresvillkoren: [privatperson](/hyresvillkor/privatperson/) · [företag](/hyresvillkor/foretag/).');
svenFacts.push('');

// ÖVRIGA VANLIGA FRÅGOR — resterande FAQ från site.json (utom betalning som täcks ovan)
svenFacts.push('═══ ÖVRIGA VANLIGA FRÅGOR (från sajtens FAQ) ═══');
(site.faq || [])
  .filter(f => f.q && f.a && !/betalsätt|betalning/i.test(f.q))
  .forEach(f => {
    const a = fyllPris(f.a).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    svenFacts.push(`F: ${f.q}`);
    svenFacts.push(`S: ${a}`);
  });

const SVEN_FACTS = svenFacts.join('\n');


// ── Skriv ut-fil ──────────────────────────────────────────────────────────────

const output = `// AUTOGENERERAD — redigera inte manuellt
// Källa: src/data/*.json | Generator: netlify/generate-products.mjs
// ${new Date().toISOString()}

export const CART_ID_LISTA = ${JSON.stringify(CART_ID_LISTA)};
export const PRODUKTER_OCH_PRISER = ${JSON.stringify(PRODUKTER_OCH_PRISER)};
export const QUOTE_CATALOG = ${QUOTE_CATALOG_JS};
export const SVEN_FACTS = ${JSON.stringify(SVEN_FACTS)};
export const SVEN_PRODUKTER = ${JSON.stringify(SVEN_PRODUKTER)};
`;

fs.writeFileSync(OUT, output, 'utf8');
// OBS: quote-catalog.json skrivs av generate-quote-catalog.py — inte här

const cartCount = cartLines.length;
const prodCount = sects.filter(l => l.startsWith('-')).length;
console.log(`✅ _products-generated.js: ${cartCount} cart-IDs, ${prodCount} produktrader, ${qcCount} poster i QUOTE_CATALOG, ${svenFacts.length} rader i SVEN_FACTS`);
