// src/lib/prisplatshallare.mjs
//
// Priser i löptext ur datan. Texter i src/data/*.json (FAQ-svar m.m.) skriver
// platshållare i stället för belopp:
//
//   {pris:SK-LJD-MUS-0001}               → produktens pris, t.ex. "999"
//   {summa:SK-LJS-PAR-0001*8+SK-…*2+SK-…} → summan av raderna
//   {volym:moving-head:2}               → lägsta styckpris vid 2 st bland
//                                         gruppens produkter med volumePricing
//   {volym:SK-LJS-EFF-0014:4}           → en produkts styckpris vid 4 st
//   {teknikerpris} {scenengineerpris} {monteringspris} → src/lib/tjanstpriser.mjs
//
// Platshållarna fylls i när datafilen läses in i bygget (Vite-pluginen i
// astro.config.mjs), så varje sida, komponent och klientskript får färdig
// text. Generatorer som läser filerna direkt från disk kör fyllPlatshallare()
// själva. En prisändring i datan — även via /admin/produkter/ — slår alltså
// igenom i alla texter vid nästa bygge.
//
// Okänt eller utgånget artikelnummer kastar fel: bygget stoppar hellre än att
// kunden ser "{pris:…}" eller ett pris på en produkt vi inte hyr ut.

import fs from 'fs';
import path from 'path';
import { tjanstPriser } from './tjanstpriser.mjs';

// Filer som inte är källdata (genererade eller synkade ur Supabase).
const INTE_KALLA = /^(quote-catalog|order-catalog-flat|montering-catalog|engangs-artiklar|clients|reviews|popular|event-cases)\.json$/;

export function lasData(dataDir) {
  const ut = {};
  for (const f of fs.readdirSync(dataDir)) {
    if (!f.endsWith('.json') || INTE_KALLA.test(f)) continue;
    ut[f] = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
  }
  return ut;
}

// artno → { price, active, fil }. Samma artno på flera ställen måste ha samma pris.
export function prisRegister(data) {
  const reg = new Map();
  for (const [fil, innehall] of Object.entries(data)) {
    const st = [innehall];
    while (st.length) {
      const x = st.pop();
      if (Array.isArray(x)) { st.push(...x); continue; }
      if (!x || typeof x !== 'object') continue;
      if (typeof x.artno === 'string' && typeof x.price === 'number') {
        const rad = { price: x.price, active: x.active !== false, fil, group: x.group, volumePricing: x.volumePricing };
        const fore = reg.get(x.artno);
        if (fore && fore.active && rad.active && fore.price !== rad.price) {
          throw new Error(`prisplatshallare: ${x.artno} har olika pris i ${fore.fil} (${fore.price}) och ${fil} (${rad.price})`);
        }
        if (!fore || (!fore.active && rad.active)) reg.set(x.artno, rad);
      }
      st.push(...Object.values(x));
    }
  }
  return reg;
}

const kr = (n) => Number(n).toLocaleString('sv-SE');

export function skapaFyllare(data) {
  const reg = prisRegister(data);
  const tjanst = tjanstPriser(data['tjanster.json']);
  const pris = (artno, hel) => {
    const r = reg.get(artno);
    if (!r) throw new Error(`prisplatshallare: okänt artikelnummer i ${hel}`);
    if (!r.active) throw new Error(`prisplatshallare: ${artno} är utgången (${hel})`);
    return r.price;
  };
  // Styckpris vid ett antal: den högsta trappsteg-gränsen som antalet når.
  const styckVid = (r, antal) => {
    const steg = (r.volumePricing ?? []).filter((s) => s.minQty <= antal).sort((a, b) => b.minQty - a.minQty)[0];
    return steg ? steg.unitPrice : r.price;
  };
  const volym = (nyckel, antal, hel) => {
    if (/^SK-/.test(nyckel)) { pris(nyckel, hel); return styckVid(reg.get(nyckel), antal); }
    const rader = [...reg.values()].filter((r) => r.active && r.group === nyckel && Array.isArray(r.volumePricing) && r.volumePricing.some((s) => s.minQty <= antal && s.minQty > 1));
    if (!rader.length) throw new Error(`prisplatshallare: ingen produkt i gruppen med volympris vid ${antal} st (${hel})`);
    return Math.min(...rader.map((r) => styckVid(r, antal)));
  };
  return function fyll(text) {
    if (typeof text !== 'string' || !text.includes('{')) return text;
    return text
      .replace(/\{pris:([A-Z0-9-]+)\}/g, (hel, artno) => kr(pris(artno, hel)))
      .replace(/\{summa:([A-Z0-9*+\- ]+)\}/g, (hel, uttryck) => kr(
        uttryck.split('+').reduce((s, del) => {
          const [artno, antal = '1'] = del.trim().split('*');
          return s + pris(artno.trim(), hel) * Number(antal);
        }, 0)))
      .replace(/\{volym:([A-Za-z0-9-]+):(\d+)\}/g, (hel, nyckel, antal) => kr(volym(nyckel, Number(antal), hel)))
      .replace(/\{(teknikerpris|scenengineerpris|monteringspris)\}/g, (_, namn) => kr(tjanst[namn]))
      .replace(/\{(pris|summa|volym):[^}]*\}/g, (hel) => { throw new Error(`prisplatshallare: felaktig platshållare ${hel}`); });
  };
}

// Fyller alla strängar i ett JSON-värde (objekt, listor) rekursivt.
export function fyllPlatshallare(varde, fyll) {
  if (typeof varde === 'string') return fyll(varde);
  if (Array.isArray(varde)) return varde.map((v) => fyllPlatshallare(v, fyll));
  if (varde && typeof varde === 'object') {
    const ut = {};
    for (const [k, v] of Object.entries(varde)) ut[k] = fyllPlatshallare(v, fyll);
    return ut;
  }
  return varde;
}

// Vite-plugin: fyller platshållarna i src/data/*.json när filen importeras.
export function prisPlatshallarePlugin(dataDir) {
  return {
    name: 'scenkonsult-prisplatshallare',
    enforce: 'pre',
    transform(code, id) {
      const fil = id.split('?')[0];
      if (!fil.endsWith('.json') || path.dirname(fil) !== dataDir) return null;
      if (!/\{(pris:|summa:|volym:|teknikerpris|scenengineerpris|monteringspris)/.test(code)) return null;
      const fyll = skapaFyllare(lasData(dataDir));
      return { code: JSON.stringify(fyllPlatshallare(JSON.parse(code), fyll)), map: null };
    },
  };
}
