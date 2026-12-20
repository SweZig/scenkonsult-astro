// test/prisplatshallare.test.mjs
//
// Priser i FAQ-svar och annan löptext står som platshållare ({pris:SK-…},
// {summa:…}) och fylls i ur datan i bygget (src/lib/prisplatshallare.mjs).
// 2026-12-20 var 76 belopp i 34 texter inskrivna för hand. Testet vaktar att
// varje platshållare går att fylla i, att fel stoppar bygget, och — om
// dist/ finns — att ingen platshållare når den färdiga sajten.
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { lasData, prisRegister, skapaFyllare } from '../src/lib/prisplatshallare.mjs';

const rot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = lasData(path.join(rot, 'src/data'));
const fyll = skapaFyllare(data);
const reg = prisRegister(data);
const PLATS = /\{(pris:|summa:|teknikerpris\}|scenengineerpris\}|monteringspris\})/;

function strangar(x, ut = []) {
  if (typeof x === 'string') ut.push(x);
  else if (Array.isArray(x)) x.forEach((v) => strangar(v, ut));
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => strangar(v, ut));
  return ut;
}

test('varje platshållare i datan går att fylla i', () => {
  let antal = 0;
  for (const [fil, innehall] of Object.entries(data)) {
    for (const s of strangar(innehall)) {
      if (!PLATS.test(s)) continue;
      antal++;
      const ut = fyll(s); // kastar vid okänt eller utgånget artikelnummer
      assert.doesNotMatch(ut, PLATS, `${fil}: platshållare kvar efter ifyllning`);
    }
  }
  assert.ok(antal >= 30, `förväntade minst 30 texter med platshållare, hittade ${antal}`);
});

test('pris och summa räknas ur registret', () => {
  const [a, b] = [...reg.entries()].filter(([, r]) => r.active && r.price > 0).slice(0, 2);
  assert.equal(fyll(`{pris:${a[0]}}`), a[1].price.toLocaleString('sv-SE'));
  assert.equal(fyll(`{summa:${a[0]}*2+${b[0]}}`), (a[1].price * 2 + b[1].price).toLocaleString('sv-SE'));
});

test('okänt eller utgånget artikelnummer stoppar bygget', () => {
  assert.throws(() => fyll('{pris:SK-FINNS-INTE-0000}'), /okänt artikelnummer/);
  const utgangen = [...reg.entries()].find(([, r]) => !r.active);
  if (utgangen) assert.throws(() => fyll(`{pris:${utgangen[0]}}`), /utgången/);
  assert.throws(() => fyll('{pris:}'), /felaktig platshållare/);
});

const dist = path.join(rot, 'dist');
test('inga platshållare i den byggda sajten', { skip: !fs.existsSync(dist) && 'ingen dist/ — kör npm run build' }, () => {
  const traffar = [];
  const gå = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) gå(p);
      else if (/\.(html|js|xml|txt|json)$/.test(e.name) && PLATS.test(fs.readFileSync(p, 'utf8'))) traffar.push(path.relative(dist, p));
    }
  };
  gå(dist);
  assert.deepEqual(traffar, []);
});

test('volympris följer produkternas volumePricing', () => {
  const mh = [...reg.values()].filter((r) => r.active && r.group === 'moving-head' && r.volumePricing?.some((s) => s.minQty === 2));
  assert.ok(mh.length > 0, 'inga moving heads med volympris');
  const vid = (r, n) => [...r.volumePricing].filter((s) => s.minQty <= n).sort((a, b) => b.minQty - a.minQty)[0].unitPrice;
  assert.equal(fyll('{volym:moving-head:2}'), Math.min(...mh.map((r) => vid(r, 2))).toLocaleString('sv-SE'));
  const [artno, r] = [...reg.entries()].find(([, x]) => x.active && x.volumePricing?.length > 1);
  const steg = r.volumePricing.at(-1);
  assert.equal(fyll(`{volym:${artno}:${steg.minQty}}`), steg.unitPrice.toLocaleString('sv-SE'));
  assert.throws(() => fyll('{volym:finns-inte:2}'), /ingen produkt i gruppen/);
});
