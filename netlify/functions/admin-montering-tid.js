// netlify/functions/admin-montering-tid.js
// Sparar monteringstider (monteringMin) från monteringsrutan i orderadmin.
// Rutan känner bara till artikelnumret — den här funktionen hittar rätt
// datafil, ändrar tiden och committar till GitHub. Netlify bygger om sajten,
// och då räknar varukorgen och serverfunktionerna med de nya tiderna.
//
// POST /.netlify/functions/admin-montering-tid
// Headers: Authorization: Bearer <ADMIN_TOKEN>
// Body: { changes: [{ artno: 'SK-SCN-MOD-0002', monteringMin: 6 }] }
// Returnerar { ok, saved: [{ artno, fil, before, after }], failed: [{ artno, error }] }
//
// Samma regler för värdet som i /admin/produkter/ (admin-products-update.js).

'use strict';
const { isAdmin, ok, err, preflight } = require('./_lib');

const REPO   = 'SweZig/scenkonsult-astro';
const BRANCH = 'main';
// Samma filer som generate-quote-catalog.py bygger monteringskatalogen ur,
// utom tjanster.json (tjänster har ingen monteringstid).
const FILER = ['scenes', 'ljud', 'ljus', 'bild', 'dj', 'karaoke', 'el'];

const url = (fil) => `https://api.github.com/repos/${REPO}/contents/src/data/${fil}.json`;
const headers = () => ({
  Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'scenkonsult-admin',
  'Content-Type': 'application/json',
});

function valideraTid(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'tiden måste vara ett tal';
  if (v < 0) return 'tiden får inte vara negativ';
  if (v > 1440) return 'tiden är ologiskt lång (över 1440 min)';
  if (Math.round(v * 2) !== v * 2) return 'ange hela eller halva minuter';
  return null;
}

/**
 * Objekten som bär artikelns monteringstid. Samma nummer kan stå på flera
 * ställen (t.ex. en mixer och dess variant) — då ska alla få tiden. Saknar
 * artikeln tid helt: första objektet med pris, alltså produkten själv.
 */
function hittaNoder(data, artno) {
  const alla = [];
  (function walk(o) {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.artno === 'string' && o.artno.trim() === artno) alla.push(o);
    Object.values(o).forEach(walk);
  })(data);
  const medTid = alla.filter(o => typeof o.monteringMin === 'number');
  if (medTid.length) return medTid;
  const produkt = alla.find(o => typeof o.price === 'number' && o.type !== 'service');
  return produkt ? [produkt] : [];
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();
  if (event.httpMethod !== 'POST') return err('Metod ej tillåten', 405);
  if (!isAdmin(event)) return err('Ej behörig', 401);

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return err('Ogiltig JSON i body', 400); }
  const changes = Array.isArray(body.changes) ? body.changes : [];
  if (!changes.length) return err('Inga tider att spara', 400);
  if (changes.length > 50) return err('För många tider i ett anrop (max 50)', 400);
  for (const c of changes) {
    if (!c || typeof c.artno !== 'string' || !/^[A-Z0-9-]{4,50}$/.test(c.artno)) return err('Ogiltigt artikelnummer', 400);
    const e = valideraTid(c.monteringMin);
    if (e) return err(`${c.artno}: ${e}`, 422);
  }
  if (!process.env.GITHUB_TOKEN) return err('GITHUB_TOKEN saknas i Netlify env', 500);

  // ── 1. Läs datafilerna ────────────────────────────────────
  let filer;
  try {
    filer = await Promise.all(FILER.map(async (fil) => {
      const res = await fetch(`${url(fil)}?ref=${BRANCH}`, { headers: headers() });
      if (!res.ok) throw new Error(`${fil}.json svarade ${res.status}`);
      const j = await res.json();
      return { fil, sha: j.sha, data: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), saved: [] };
    }));
  } catch (e) { return err(`Kunde inte läsa produktdatan: ${e.message}`, 502); }

  // ── 2. Ändra ──────────────────────────────────────────────
  const failed = [];
  const oforandrade = [];
  for (const { artno, monteringMin } of changes) {
    const traff = filer.map(f => ({ f, noder: hittaNoder(f.data, artno) })).filter(x => x.noder.length);
    if (!traff.length) { failed.push({ artno, error: 'artikeln finns inte i produktdatan' }); continue; }
    for (const { f, noder } of traff) {
      const before = noder[0].monteringMin ?? null;
      const rad = { artno, fil: f.fil, before, after: monteringMin };
      if (noder.every(n => n.monteringMin === monteringMin)) { oforandrade.push(rad); continue; }
      noder.forEach(n => { n.monteringMin = monteringMin; });
      f.saved.push(rad);
    }
  }

  // ── 3. Committa, en fil i taget ───────────────────────────
  // Filens sha är låset: har någon annan sparat under tiden svarar GitHub 409
  // och den filens ändringar rapporteras som misslyckade, aldrig överskrivna.
  const saved = [...oforandrade];
  for (const f of filer.filter(x => x.saved.length)) {
    const rader = f.saved.map(s => `~ ${s.artno}: monteringMin ${s.before ?? 'saknas'} → ${s.after}`);
    let fel = null;
    try {
      const res = await fetch(url(f.fil), {
        method: 'PUT', headers: headers(),
        body: JSON.stringify({
          message: `admin: monteringstid i ${f.fil}.json (${f.saved.length})\n\n${rader.join('\n')}`,
          content: Buffer.from(JSON.stringify(f.data, null, 2) + '\n', 'utf8').toString('base64'),
          sha: f.sha, branch: BRANCH,
        }),
      });
      if (!res.ok) fel = res.status === 409 ? 'filen ändrades av någon annan — försök igen' : `GitHub svarade ${res.status}`;
    } catch (e) { fel = e.message; }
    if (fel) f.saved.forEach(s => failed.push({ artno: s.artno, error: fel }));
    else saved.push(...f.saved);
  }

  return ok({ ok: failed.length === 0, saved, failed });
};
exports.hittaNoder = hittaNoder;
