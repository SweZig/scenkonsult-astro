// test/admin-forbattringar.test.cjs
// Orderadmin: radordning, flytta rader, scenkjol i scenkonfiguratorn och
// sparning av monteringstider. Funktionerna plockas ur admin/index.astro, så
// testet kör samma kod som sidan. GitHub stubbas — inga commits.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'src/pages/admin/index.astro'), 'utf8');
const las = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${f}.json`), 'utf8'));

let ok = 0, fel = 0;
function t(namn, fick, vantat) {
  const a = JSON.stringify(fick), b = JSON.stringify(vantat);
  if (a === b) { ok++; console.log(`  ✓ ${namn}`); }
  else { fel++; console.log(`  ✗ ${namn}\n      fick    ${a}\n      väntade ${b}`); }
}
function utdrag(fran, till) {
  const i = src.indexOf(fran), j = src.indexOf(till, i);
  if (i < 0 || j < 0) throw new Error(`Hittar inte "${fran}" i admin/index.astro`);
  return src.slice(i, j);
}

// ── 1. Radordning ─────────────────────────────────────────────
const ids = src.match(/const SVC_IDS_ALL = .*;/)[0];
const R = new Function(`${ids}\n${utdrag('const _SVC_CATS', '// ─────')}\nreturn { _quoteIsSvc, _sortRows, _placeRow, _moveRow };`)();
const ny = { id: 'SK-LJD-MIK-0014', name: 'Ny', category: 'Ljud', type: 'product' };
const namn = (a) => a.map(i => i.name);
for (const [vad, tj] of [
  ['frakt ur fraktrutan (Leverans)', { id: 'SK-LEV-0001', category: 'Leverans', type: 'service' }],
  ['frakt utan typ och kategori',    { id: 'SK-LEV-0001', category: '', type: 'product' }],
  ['frakt från varukorgen',          { id: 'lev-standard', category: 'Tjänster' }],
  ['tjänst från varukorgen (Tjänst)', { id: 'SK-TJN-0004', category: 'Tjänst' }],
  ['montering',                      { id: 'SK-TJN-0001', category: 'Tjänster', type: 'service' }],
]) {
  t(`produkten läggs före ${vad}`,
    namn(R._placeRow([{ id: 'SK-SCN-0001', name: 'Scen', category: 'Scen' }, { ...tj, name: 'Tj' }, { _note: true, name: 'Not' }], ny)),
    ['Scen', 'Ny', 'Tj', 'Not']);
}
const blandad = [{ name: 'A' }, { name: 'T1', type: 'service' }, { name: 'B' }, { name: 'T2', category: 'Leverans' }];
t('blandad gammal order sorteras, ordningen inom grupperna behålls', namn(R._sortRows(blandad)), ['A', 'B', 'T1', 'T2']);
t('karaokerabatten räknas inte som tjänst', R._quoteIsSvc({ id: 'karaoke-rabatt', type: 'rabatt' }), false);
t('inga egna placeringsregler kvar', /svcStart/.test(src), false);

// ── 2. Flytta rader ───────────────────────────────────────────
const s = R._sortRows(blandad);
t('flytta ned', namn(R._moveRow(s, 0, 1)), ['B', 'A', 'T1', 'T2']);
t('flytta upp', namn(R._moveRow(s, 3, -1)), ['A', 'B', 'T2', 'T1']);
t('första raden kan inte flyttas upp', R._moveRow(s, 0, -1), null);
t('produkt kan inte flyttas ned bland tjänsterna', R._moveRow(s, 1, 1), null);

// ── 3. Scenkjol ───────────────────────────────────────────────
const kjol = new Function(`${utdrag('function _scenKjolRad', '// Läser kjolvalen')}\nreturn _scenKjolRad;`)();
const kjolar = las('scenes').tillbehor.filter(x => typeof x.skirtHeight === 'number')
  .map(x => ({ artno: x.artno, height: x.skirtHeight, style: x.skirtStyle || 'rak', segmentMeters: x.segmentMeters }));
const k = (...a) => { const r = kjol(...a, kjolar); return r && [r.artno, r.qty]; };
t('6×3 m, 40 cm veckad, tre sidor → 3+2+2', k(6, 3, 40, 'veckad', ['fram', 'vanster', 'hoger']), ['SK-SCN-ACC-0009', 7]);
t('6×3 m, 40 cm rak, runt om → 2+1+1+2',   k(6, 3, 40, 'rak', ['fram', 'vanster', 'hoger', 'bak']), ['SK-SCN-ACC-0017', 6]);
t('veckad finns inte i 20 cm', k(4, 2, 20, 'veckad', ['fram']), null);
t('ingen sida vald ger ingen rad', k(4, 2, 40, 'rak', []), null);

// ── 4. Spara monteringstider ──────────────────────────────────
process.env.ADMIN_TOKEN = 'test-token';
process.env.GITHUB_TOKEN = 'gh-test';
let puts = [], svaraPut = 200;
global.fetch = async (u, o = {}) => {
  const fil = u.match(/data\/([a-z-]+)\.json/)[1];
  if ((o.method || 'GET') === 'GET') {
    return { ok: true, status: 200, json: async () => ({ sha: 'sha-' + fil, content: Buffer.from(JSON.stringify(las(fil))).toString('base64') }) };
  }
  const b = JSON.parse(o.body);
  puts.push({ fil, sha: b.sha, data: JSON.parse(Buffer.from(b.content, 'base64').toString('utf8')) });
  return { ok: svaraPut === 200, status: svaraPut, json: async () => ({}) };
};
const { handler } = require('../netlify/functions/admin-montering-tid.js');
const spara = async (changes, token = 'test-token') => {
  puts = [];
  const r = await handler({ httpMethod: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ changes }) });
  return { status: r.statusCode, ...JSON.parse(r.body) };
};

(async () => {
  t('utan rätt lösenord: 401', (await spara([{ artno: 'SK-SCN-MOD-0002', monteringMin: 7 }], 'fel')).status, 401);
  let r = await spara([{ artno: 'SK-SCN-MOD-0002', monteringMin: 7.5 }]);
  t('bara scenes.json committas, med fillåset', puts.map(p => [p.fil, p.sha]), [['scenes', 'sha-scenes']]);
  const fore = las('scenes');
  fore.modules.find(m => m.artno === 'SK-SCN-MOD-0002').monteringMin = 7.5;
  t('endast den tiden ändras', JSON.stringify(puts[0].data) === JSON.stringify(fore), true);
  t('svaret är ok', r.ok, true);

  await spara([{ artno: 'SK-LJD-MIX-0010', monteringMin: 11 }]);
  const tider = [];
  JSON.stringify(puts[0].data, (_, v) => { if (v && v.artno === 'SK-LJD-MIX-0010' && 'monteringMin' in v) tider.push(v.monteringMin); return v; });
  t('artikel som står på två ställen får samma tid på båda', tider, [11, 11]);

  r = await spara([{ artno: 'SK-FINNS-INTE', monteringMin: 5 }]);
  t('okänd artikel rapporteras, inget committas', [r.ok, r.failed.length, puts.length], [false, 1, 0]);
  t('negativ tid avvisas', (await spara([{ artno: 'SK-SCN-MOD-0002', monteringMin: -1 }])).status, 422);
  svaraPut = 409;
  r = await spara([{ artno: 'SK-SCN-MOD-0002', monteringMin: 7 }]);
  t('krock med annan sparning rapporteras', [r.ok, r.saved.length, r.failed[0].artno], [false, 0, 'SK-SCN-MOD-0002']);

  console.log(fel ? `❌ ${fel} fel, ${ok} ok` : `✅ ALLA ${ok} KONTROLLER GRÖNA`);
  process.exit(fel ? 1 : 0);
})();
