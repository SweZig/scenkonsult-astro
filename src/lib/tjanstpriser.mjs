// src/lib/tjanstpriser.mjs
//
// Timpriser för tjänster i löptext. Texter i datafilerna (FAQ, metaTitle …)
// skriver platshållare i stället för belopp — {teknikerpris},
// {scenengineerpris}, {monteringspris} — och sidan eller generatorn som
// visar texten kör fyllPriser(). Priset läses alltid ur tjanster.json, så en
// prisändring slår igenom överallt. Tidigare stod "600 kr/tim" inskrivet på
// ett tiotal ställen.
//
// En okänd platshållare kastar fel, så att ett felstavat namn stoppar bygget
// i stället för att synas för kunden.

const ARTIKLAR = {
  teknikerpris: 'SK-TJN-0002',       // Tekniker på plats
  scenengineerpris: 'SK-LJD-TJN-0001', // Hyr Scenengineer
};

export function tjanstPriser(tjanster) {
  const tjanst = (artno) => (tjanster.services ?? []).find((s) => s.artno === artno);
  const priser = {};
  for (const [namn, artno] of Object.entries(ARTIKLAR)) {
    const t = tjanst(artno);
    if (!t || typeof t.price !== 'number') throw new Error(`tjanstpriser: ${artno} saknar pris i tjanster.json`);
    priser[namn] = t.price;
  }
  const mont = tjanster.montering?.prisPerTimme;
  if (typeof mont !== 'number') throw new Error('tjanstpriser: montering.prisPerTimme saknas i tjanster.json');
  priser.monteringspris = mont;
  return priser;
}

export function fyllPriser(text, tjanster) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  const priser = tjanstPriser(tjanster);
  return text.replace(/\{(teknikerpris|scenengineerpris|monteringspris|[a-zåäö]+pris)\}/gi, (hel, namn) => {
    if (!(namn in priser)) throw new Error(`tjanstpriser: okänd platshållare ${hel}`);
    return priser[namn].toLocaleString('sv-SE');
  });
}

// Fyller platshållarna i en FAQ-lista ({ q, a }).
export const fyllFaq = (faq, tjanster) =>
  (faq ?? []).map((f) => ({ ...f, q: fyllPriser(f.q, tjanster), a: fyllPriser(f.a, tjanster) }));
