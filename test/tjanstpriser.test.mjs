// test/tjanstpriser.test.mjs
//
// Timpriser för tjänster (tekniker, scenengineer, montering) läses ur
// tjanster.json — i datafilerna med platshållare ({teknikerpris} …) som
// src/lib/tjanstpriser.mjs fyller i, i sidorna med tjanstPriser(). Testet
// vaktar att ingen fil skriver in ett av de priserna för hand igen ("600
// kr/tim" stod på ett tiotal ställen 2026-12-20) och att en okänd
// platshållare stoppar bygget i stället för att synas för kunden.
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tjanstPriser, fyllPriser, fyllFaq } from '../src/lib/tjanstpriser.mjs';

const rot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tjanster = JSON.parse(fs.readFileSync(path.join(rot, 'src/data/tjanster.json'), 'utf8'));
const priser = tjanstPriser(tjanster);

test('platshållarna fylls med priset ur tjanster.json', () => {
  assert.equal(fyllPriser('{teknikerpris} kr/tim', tjanster), `${priser.teknikerpris.toLocaleString('sv-SE')} kr/tim`);
  assert.equal(fyllPriser('{monteringspris}', tjanster), priser.monteringspris.toLocaleString('sv-SE'));
  assert.equal(fyllFaq([{ q: 'x', a: '{scenengineerpris}' }], tjanster)[0].a, priser.scenengineerpris.toLocaleString('sv-SE'));
});

test('okänd platshållare kastar fel', () => {
  assert.throws(() => fyllPriser('{teknikpris} kr/tim', tjanster), /okänd platshållare/);
});

// Filer som får nämna priset: hjälparen själv, admin (egen prislogik) och
// fakturavillkoren (avtalstext, ändras separat).
const UNDANTAG = [
  'src/lib/tjanstpriser.mjs',
  'netlify/functions/_invoice-villkor.js',
];
const ignoreras = (rel) =>
  UNDANTAG.includes(rel) || rel.startsWith('src/pages/admin/') ||
  /quote-catalog|order-catalog|montering-catalog|engangs-artiklar|_products-generated/.test(rel);

function filer(dir) {
  const ut = [];
  for (const e of fs.readdirSync(path.join(rot, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) ut.push(...filer(rel));
    else if (/\.(json|astro|ts|mjs|js|cjs)$/.test(e.name)) ut.push(rel);
  }
  return ut;
}

test('inga tjänstepriser inskrivna för hand', () => {
  const belopp = [...new Set(Object.values(priser))].map((p) => String(p));
  const monster = new RegExp(`(?<!\\d)(?<!\\d )(${belopp.join('|')}) kr/(tim|15 min)`);
  const traffar = [];
  for (const rel of [...filer('src'), ...filer('netlify')]) {
    if (ignoreras(rel)) continue;
    const text = fs.readFileSync(path.join(rot, rel), 'utf8');
    const m = text.match(monster);
    if (m) traffar.push(`${rel}: "${m[0]}"`);
  }
  assert.deepEqual(traffar, [], 'Läs priset ur tjanster.json i stället:\n' + traffar.join('\n'));
});
