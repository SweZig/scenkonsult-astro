// test/ortssidor-skargard.test.mjs
//
// Orter där leverans kan gå ut i skärgården eller till öar har
// "skargard": true i orter.json. Ortsmallen läser flaggan och lägger till en
// mening om tilläggsavgift i FAQ-svaret om leveranspris. Testet vaktar att
// flaggan står på rätt orter och att mallen faktiskt läser den — ett
// felstavat fältnamn ger annars bara en tom mening, inget fel.
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import test from 'node:test';
import assert from 'node:assert/strict';

const rot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const orter = JSON.parse(fs.readFileSync(path.join(rot, 'src/data/orter.json'), 'utf8'));
const mall = fs.readFileSync(path.join(rot, 'src/pages/hyra-ljud-scen-[ort].astro'), 'utf8');

test('skärgårdsorterna har flaggan', () => {
  const flaggade = orter.filter(o => o.skargard === true).map(o => o.slug).sort();
  for (const slug of ['ekero', 'haninge', 'varmdo']) {
    assert.ok(flaggade.includes(slug), `${slug} saknar "skargard": true`);
  }
  for (const o of orter) {
    if ('skargard' in o) assert.equal(typeof o.skargard, 'boolean', `${o.slug}: skargard ska vara true/false`);
  }
});

test('ortsmallen läser flaggan och nämner tilläggsavgift', () => {
  assert.match(mall, /ort\.skargard\s*\?/);
  assert.match(mall, /tilläggsavgift/);
});

test('ingen ortstext säger att frakt eller leverans ingår', () => {
  for (const o of orter) {
    const text = JSON.stringify([o.areaDesc, o.venuesIntro, o.ortFaq]);
    assert.doesNotMatch(text, /(frakt|leverans|transport|montering)[^.]{0,40}ingår/i, o.slug);
  }
});
