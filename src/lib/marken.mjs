// src/lib/marken.mjs
// Märkena vi hyr ut — en källa: fältet "marke" på produkterna i datafilerna
// plus src/data/marken.json (ordning, dolj, lyftFram, handelsmarke, kort).
//
// Ren logik utan filläsning, så att samma kod används av sidorna
// (src/utils/marken.ts), llms-generatorn och testerna.
//
// Regler:
//  - "marke" är ett namn eller en lista av namn som måste finnas i marken.json.
//  - Ett märke med dolj:true nämns aldrig kundvänt — varken i text eller i
//    Product-mikrodatan. Märken som inte får nämnas utåt (beslut 2026-12-06)
//    skrivs dock inte in alls: repot är publikt och varukorgens klientskript
//    paketerar datafilerna.
//  - Vilka märken som syns räknas alltid ur aktiva produkter. Skriv aldrig en
//    märkeslista för hand i en sida.

export const EGET_MARKE = 'Scenkonsult Norden';

/** Kategori per datafil — märkena grupperas efter var produkten säljs. */
export const KATEGORI_PER_FIL = {
  ljud: 'ljud',
  ljus: 'ljus',
  bild: 'bild',
  'led-paneler': 'bild',
  dj: 'dj',
  scenes: 'scen',
  el: 'el',
};

const listaAv = (m) => (Array.isArray(m) ? m : m ? [m] : []);

/** Alla produktobjekt (med artno) i en datafil, oavsett nästling. */
export function produkterI(node, ut = []) {
  if (Array.isArray(node)) {
    for (const v of node) produkterI(v, ut);
  } else if (node && typeof node === 'object') {
    if (typeof node.artno === 'string') ut.push(node);
    for (const v of Object.values(node)) produkterI(v, ut);
  }
  return ut;
}

/**
 * @param {{ marken: Array<object> }} markenFil  innehållet i marken.json
 * @param {Record<string, any>} filer  { ljud, ljus, bild, 'led-paneler', dj, scenes, el }
 */
export function byggMarken(markenFil, filer) {
  const lista = markenFil.marken;
  const perNamn = new Map(lista.map((m, i) => [m.namn, { ...m, ordning: i }]));

  /** artno → [märkesnamn]; aktiv om någon förekomst är aktiv */
  const perArtno = new Map();
  /** märkesnamn → { aktiva: Set<artno>, kategorier: Set<string> } */
  const anvandning = new Map(lista.map((m) => [m.namn, { aktiva: new Set(), kategorier: new Set() }]));
  const okanda = [];
  /** Utgångna artikelnummer i alla filer (active:false eller "(utgått)"). */
  const utgangna = new Set();

  for (const [fil, data] of Object.entries(filer)) {
    const kategori = KATEGORI_PER_FIL[fil];
    for (const p of produkterI(data)) {
      if (p.active === false || /\(utgått\)/i.test(p.name || '')) utgangna.add(p.artno);
      const namn = listaAv(p.marke);
      if (!namn.length) continue;
      for (const n of namn) if (!perNamn.has(n)) okanda.push(`${p.artno}: ${n}`);
      perArtno.set(p.artno, namn);
      const aktiv = p.active !== false && !/\(utgått\)/i.test(p.name || '');
      if (!aktiv) continue;
      for (const n of namn) {
        const a = anvandning.get(n);
        if (!a) continue;
        a.aktiva.add(p.artno);
        if (kategori) a.kategorier.add(kategori);
      }
    }
  }

  const synliga = (namn) => namn.filter((n) => perNamn.has(n) && !perNamn.get(n).dolj);

  /** Märken som får nämnas för en produkt. */
  function markenFor(artno) {
    return synliga(perArtno.get(artno) ?? []);
  }

  /** Märket i Product-mikrodatan: produktens märke om det är ett enda och får visas, annars vårt. */
  function schemaMarke(artno) {
    const m = perArtno.get(artno) ?? [];
    const s = synliga(m);
    return m.length === 1 && s.length === 1 ? s[0] : EGET_MARKE;
  }

  /** Märken som syns kundvänt, i marken.json-ordning, med antal aktiva produkter. */
  function aktivaMarken({ kategori, lyftFram, utanHandelsmarke } = {}) {
    return lista
      .filter((m) => !m.dolj)
      .filter((m) => anvandning.get(m.namn).aktiva.size > 0)
      .filter((m) => !kategori || anvandning.get(m.namn).kategorier.has(kategori))
      .filter((m) => !lyftFram || m.lyftFram)
      .filter((m) => !utanHandelsmarke || !m.handelsmarke)
      .map((m) => ({
        ...m,
        antal: anvandning.get(m.namn).aktiva.size,
        artnos: [...anvandning.get(m.namn).aktiva],
        kategorier: [...anvandning.get(m.namn).kategorier],
      }));
  }

  /**
   * Synliga märken bland några produkter (t.ex. en series produkter), i
   * marken.json-ordning. Utgångna produkter räknas inte.
   * @param {Array<{artno: string, active?: boolean, name?: string}>} produkter
   */
  function markenBland(produkter) {
    const namn = new Set();
    for (const p of produkter ?? []) {
      if (!p || p.active === false || /\(utgått\)/i.test(p.name || '')) continue;
      for (const n of markenFor(p.artno)) namn.add(n);
    }
    return lista.filter((m) => namn.has(m.namn));
  }

  /**
   * Kort sammanfattning per kategori, t.ex. "Shure, Alto … för ljud · … för ljus".
   * Ljud, bild och DJ visar framlyfta märken; ljus visar märken som inte är
   * återförsäljarens egna. Ett märke nämns bara i den första kategorin det
   * hamnar i (Sommer Cable finns i både ljud och bild).
   */
  function sammanfattning() {
    const namnda = new Set();
    const grupp = (opts, max, etikett) => {
      const l = aktivaMarken(opts).filter((x) => !namnda.has(x.namn)).slice(0, max);
      l.forEach((x) => namnda.add(x.namn));
      return l.length ? `${markeslista(l)} för ${etikett}` : '';
    };
    return [
      grupp({ kategori: 'ljud', lyftFram: true }, 6, 'ljud'),
      grupp({ kategori: 'ljus', utanHandelsmarke: true }, 4, 'ljus'),
      grupp({ kategori: 'bild', lyftFram: true }, 4, 'bild'),
      grupp({ kategori: 'dj', lyftFram: true }, 3, 'DJ'),
    ].filter(Boolean).join(' · ');
  }

  return { markenFor, schemaMarke, aktivaMarken, markenBland, sammanfattning, okanda, perNamn, antalUtgangna: utgangna.size };
}

/** "A, B och C" med märkenas korta namn i löptext. */
export function markeslista(marken) {
  const n = marken.map((m) => (typeof m === 'string' ? m : m.kort || m.namn));
  if (n.length <= 1) return n.join('');
  return `${n.slice(0, -1).join(', ')} och ${n[n.length - 1]}`;
}
