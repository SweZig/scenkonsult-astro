// test/grannorter.test.mjs
//
// Vakt mot felet som hittades 2026-12-15: ortssidornas grannorter sorterades
// på avstånd från lagret i Vällingby i stället för från orten själv. Alla 26
// sidor länkade till samma sex orter och 19 ortssidor länkades bara från
// /kontakt/ — Google lät dem ligga som "Upptäckt – inte indexerad".
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { byggGrannorter, avstand, MIN_INKOMMANDE, MAX } from '../src/lib/grannorter.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const orter = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/orter.json'), 'utf8'));
const g = byggGrannorter(orter);
const per = Object.fromEntries(orter.map((o) => [o.slug, o]));

let pass = 0;
const fails = [];
function check(namn, ok, detalj = '') {
  if (ok) pass++;
  else fails.push(`${namn}${detalj ? ' — ' + detalj : ''}`);
  console.log(`  ${ok ? '✓' : '✗'} ${namn}${!ok && detalj ? ' — ' + detalj : ''}`);
}

console.log('Koordinater');
const utan = orter.filter((o) => typeof o.lat !== 'number' || typeof o.lng !== 'number');
check('alla orter har lat/lng', utan.length === 0, utan.map((o) => o.namn).join(', '));
const utanfor = orter.filter((o) => o.lat < 58.9 || o.lat > 59.8 || o.lng < 17.4 || o.lng > 18.8);
check('koordinaterna ligger i Storstockholm', utanfor.length === 0, utanfor.map((o) => o.namn).join(', '));
check('Vällingby–Hässelby är under 5 km', avstand(per.vallingby, per.hasselby) < 5);

console.log('\nGrannar');
check('varje ort har 6–8 grannar', Object.values(g).every((l) => l.length >= 6 && l.length <= MAX));
check('ingen ort är sin egen granne', Object.entries(g).every(([s, l]) => !l.includes(s)));
check('Värmdös närmaste granne är inte Vällingby', g.varmdo[0] !== 'vallingby', g.varmdo[0]);
check('Värmdö har Tyresö eller Nacka bland grannarna', g.varmdo.includes('tyreso') || g.varmdo.includes('nacka'));
check('Sigtuna har Järfälla eller Sollentuna bland grannarna', g.sigtuna.includes('jarfalla') || g.sigtuna.includes('sollentuna'));
const listor = new Set(Object.values(g).map((l) => l.slice(0, 6).join()));
check('grannlistorna skiljer sig mellan orterna', listor.size > orter.length / 2, `${listor.size} olika`);

console.log('\nInkommande länkar');
const ink = Object.fromEntries(orter.map((o) => [o.slug, 0]));
for (const l of Object.values(g)) for (const s of l) ink[s]++;
const fa = orter.filter((o) => ink[o.slug] < MIN_INKOMMANDE);
check(`varje ort länkas från minst ${MIN_INKOMMANDE} grannar`, fa.length === 0, fa.map((o) => `${o.namn}: ${ink[o.slug]}`).join(', '));

console.log('\nMallen');
const mall = fs.readFileSync(path.join(ROOT, 'src/pages/hyra-ljud-scen-[ort].astro'), 'utf8');
check('mallen använder byggGrannorter', /byggGrannorter\(orter\)\[ort\.slug\]/.test(mall));
check('mallen sorterar inte grannar på distansMin', !/sort\(.{0,40}distansMin/.test(mall));
check('mallen länkar till alla orter', /allaOrter\.map/.test(mall));

console.log(`\n${pass} ok, ${fails.length} fel`);
if (fails.length) {
  console.error('\nFEL:\n  ' + fails.join('\n  '));
  process.exit(1);
}
