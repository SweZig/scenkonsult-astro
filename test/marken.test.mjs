// test/marken.test.mjs
//
// Vakter för märkena vi hyr ut (2026-12-15).
//
//  1. Varje "marke" på en produkt måste finnas i src/data/marken.json —
//     ett felstavat namn ger annars en tyst lucka på märkessidan och i
//     mikrodatan.
//  2. Dolda märken (beslut 2026-12-06) får aldrig nå mikrodata, märkeslistor
//     eller datafilerna.
//  3. Märket i Product-mikrodatan och märkeslistorna i sidorna läses ur datan.
//     Före 2026-12-15 stod "Scenkonsult Norden" som brand på varje produkt och
//     ortssidornas "Kända märken" var en handskriven rad som nämnde märken
//     som inte fanns i datan.
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { byggMarken, markeslista, EGET_MARKE } from '../src/lib/marken.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', f + '.json'), 'utf8'));
const FILER = ['ljud', 'ljus', 'bild', 'led-paneler', 'dj', 'scenes', 'el'];
const markenFil = rd('marken');
const m = byggMarken(markenFil, Object.fromEntries(FILER.map((f) => [f, rd(f)])));

let pass = 0;
const fails = [];
function check(namn, ok, detalj = '') {
  if (ok) pass++;
  else fails.push(`${namn}${detalj ? ' — ' + detalj : ''}`);
  console.log(`  ${ok ? '✓' : '✗'} ${namn}${!ok && detalj ? ' — ' + detalj : ''}`);
}

console.log('Märkesdata');
check('alla marke-värden finns i marken.json', m.okanda.length === 0, m.okanda.join(', '));
// JSON.parse tar tyst den sista av två lika nycklar — leta i råtexten
const dubbla = FILER.filter((f) => /"marke":[^\n]*\n\s*"marke":/.test(fs.readFileSync(path.join(ROOT, 'src/data', f + '.json'), 'utf8')));
check('ingen produkt har två marke-rader', dubbla.length === 0, dubbla.join(', '));
const namn = markenFil.marken.map((x) => x.namn);
check('inga dubbletter i marken.json', new Set(namn).size === namn.length);
const oanvanda = markenFil.marken.filter((x) => !x.dolj && m.aktivaMarken().every((a) => a.namn !== x.namn) && x.namn !== 'RCF');
check('varje märke i marken.json används av någon produkt', oanvanda.length === 0, oanvanda.map((x) => x.namn).join(', '));

// Kända produkter — fångar att fältet faktiskt läses (ett fältnamn som inte
// finns ger tom utdata, inte ett fel)
check('Shure SLXD har märket Shure', m.schemaMarke('SK-LJD-MIK-0021') === 'Shure', m.schemaMarke('SK-LJD-MIK-0021'));
check('Live XL har dB Technologies', m.schemaMarke('SK-LJD-LIV-0012') === 'dB Technologies');
check('Pipe & drape har Wentex', m.schemaMarke('SK-SCN-PD-0001') === 'Wentex');
check('ljuspaket (OEM) får vårt märke', m.schemaMarke('SK-LJS-PAK-0001') === EGET_MARKE);
check('produkt med flera märken får vårt märke i mikrodatan', m.schemaMarke('SK-LJD-MIK-0008') === EGET_MARKE);
check('ett femtiotal produkter har ett eget märke i mikrodatan',
  [...new Set(FILER.flatMap((f) => JSON.stringify(rd(f)).match(/"artno":"[^"]+"/g) ?? []))]
    .map((s) => s.slice(9, -1)).filter((a) => m.schemaMarke(a) !== EGET_MARKE).length >= 50);

console.log('\nDolda märken');
// Märken som inte får nämnas utåt (beslut 2026-12-06) står varken här, i
// marken.json eller i produktdatan — repot är publikt och varukorgens
// klientskript paketerar datafilerna (upptäckt 2026-12-15). Mekanismen dolj
// finns kvar och provas med en påhittad post:
const prov = byggMarken({ marken: [{ namn: 'Synligt' }, { namn: 'Dolt', dolj: true }] }, {
  bild: { products: [{ artno: 'SK-PROV-1', name: 'a', marke: 'Dolt' }, { artno: 'SK-PROV-2', name: 'b', marke: 'Synligt' }] },
});
check('dolt märke ger vårt märke i mikrodatan', prov.schemaMarke('SK-PROV-1') === EGET_MARKE);
check('dolt märke saknas i märkeslistan', prov.aktivaMarken().map((x) => x.namn).join() === 'Synligt');
check('dolt märke saknas i sammanfattningen', !prov.sammanfattning().includes('Dolt'));
const dolda = markenFil.marken.filter((x) => x.dolj).map((x) => x.namn);
const doltIData = FILER.filter((f) => dolda.some((d) => fs.readFileSync(path.join(ROOT, 'src/data', f + '.json'), 'utf8').includes(d)));
check('dolda märken står inte i produktdatan', doltIData.length === 0, doltIData.join(', '));
check('PTZ-kamerorna har vårt märke i mikrodatan', ['SK-BLD-STR-0001', 'SK-BLD-STR-0002', 'SK-BLD-STR-0003'].every((a) => m.schemaMarke(a) === EGET_MARKE));

console.log('\nUtgångna produkter');
check('RCF (bara utgångna line arrays) visas inte', m.aktivaMarken().every((x) => x.namn !== 'RCF'));
check('85″-skärmen räknas inte till Samsung', m.aktivaMarken().find((x) => x.namn === 'Samsung')?.antal === 5);

console.log('\nListor');
check('markeslista', markeslista(['A', 'B', 'C']) === 'A, B och C');
check('kort namn i löptext', markeslista(m.markenBland(rd('dj').equipment).filter((x) => x.lyftFram)) === 'Numark, Denon och Rane');
const kol = markeslista(m.markenBland(rd('ljud').kolumnNoMic));
check('kolumnhögtalarnas märken', kol === 'Alto och LD Systems', kol);
const sam = m.sammanfattning();
check('sammanfattningen har ljud, ljus, bild och DJ', ['för ljud', 'för ljus', 'för bild', 'för DJ'].every((s) => sam.includes(s)), sam);
check('sammanfattningen nämner inte återförsäljarens egna märken', !/Stairville|Stageworx|t\.bone/.test(sam), sam);

console.log('\nInget handskrivet');
const komponenter = path.join(ROOT, 'src/components');
const hardkodat = [];
for (const f of fs.readdirSync(komponenter, { recursive: true })) {
  if (!String(f).endsWith('.astro')) continue;
  const t = fs.readFileSync(path.join(komponenter, String(f)), 'utf8');
  if (/itemprop="brand"\s+content="/.test(t)) hardkodat.push(String(f));
}
check('ingen komponent skriver brand som literal', hardkodat.length === 0, hardkodat.join(', '));
// Märkessidan läser allt ur datan — inget märkesnamn får stå i mallen
const sida = fs.readFileSync(path.join(ROOT, 'src/pages/om-oss/vara-varumarken.astro'), 'utf8');
const iSidan = markenFil.marken.map((x) => x.namn).filter((n) => n.length > 2 && sida.includes(n));
check('märkessidan har inga inskrivna märkesnamn', iSidan.length === 0, iSidan.join(', '));
const utanVarfor = markenFil.marken.filter((x) => x.lyftFram && !x.varfor).map((x) => x.namn);
check('varje framlyft märke har en motivering (varfor)', utanVarfor.length === 0, utanVarfor.join(', '));
check('antalet utgångna produkter räknas', m.antalUtgangna > 0, String(m.antalUtgangna));
const ort = fs.readFileSync(path.join(ROOT, 'src/pages/hyra-ljud-scen-[ort].astro'), 'utf8');
check('ortssidornas "Kända märken" läses ur datan', /Kända märken', d: `\$\{markenSammanfattning\(\)\}/.test(ort));

console.log(`\n${pass} ok, ${fails.length} fel`);
if (fails.length) {
  console.error('\nFEL:\n  ' + fails.join('\n  '));
  process.exit(1);
}
