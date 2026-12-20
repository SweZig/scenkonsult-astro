// test/faq-synlig.test.mjs
//
// Google kräver att innehållet i FAQPage-markup syns på sidan. 2026-12-20
// hade drygt 20 sidor FAQ i JSON-LD utan synlig lista (startsidan, ljud- och
// ljusundersidorna, flera guider). Sidorna renderar nu listan ur samma
// schema via src/utils/faqUrSchema.ts.
//
// Testet läser det byggda resultatet i dist/ — kör `npm run build` först
// (`npm run preflight` gör det). Finns ingen dist/ hoppas testet över.
//
// Kör via `npm test`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import test from 'node:test';
import assert from 'node:assert/strict';

const rot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(rot, 'dist');

// Sidor där en synlig FAQ medvetet saknas. Tom sedan startsidan fick sin lista 2026-12-20.
const UNDANTAG = new Set([]);

const avkoda = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function sidor(dir, ut = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sidor(p, ut);
    else if (e.name === 'index.html') ut.push(p);
  }
  return ut;
}

function faqFragor(html) {
  const ut = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch { continue; }
    const st = [j];
    while (st.length) {
      const x = st.pop();
      if (Array.isArray(x)) st.push(...x);
      else if (x && typeof x === 'object') {
        if (x['@type'] === 'FAQPage') ut.push(...(x.mainEntity ?? []).map((e) => e.name));
        else if (x['@graph']) st.push(x['@graph']);
      }
    }
  }
  return ut;
}

test('FAQPage-frågorna syns på sidan', { skip: !fs.existsSync(dist) && 'ingen dist/ — kör npm run build' }, () => {
  const fel = [];
  for (const fil of sidor(dist)) {
    const url = '/' + path.relative(dist, path.dirname(fil)).split(path.sep).join('/').replace(/^$/, '');
    const nyckel = url === '/' ? '/' : url + '/';
    if (UNDANTAG.has(nyckel)) continue;
    const html = fs.readFileSync(fil, 'utf8');
    const fragor = faqFragor(html);
    if (!fragor.length) continue;
    const synligt = avkoda(html.replace(/<script[\s\S]*?<\/script>/g, ''));
    const saknas = fragor.filter((q) => !synligt.includes(q));
    if (saknas.length) fel.push(`${nyckel}: ${saknas.length}/${fragor.length} frågor syns inte`);
  }
  assert.deepEqual(fel, []);
});
