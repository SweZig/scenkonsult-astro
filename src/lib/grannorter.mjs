// src/lib/grannorter.mjs
// Grannorterna som varje ortssida länkar till ("Hyra … även i närområdet").
//
// Före 2026-12-15 sorterades grannarna på avstånd från lagret i Vällingby
// (distansMin), inte från orten själv. Alla 26 sidor länkade därför till samma
// sex orter, och 19 ortssidor länkades bara från /kontakt/ — Google lät dem
// ligga som "Upptäckt – inte indexerad".
//
// Nu räknas avståndet mellan orternas koordinater (lat/lng i orter.json). Varje
// ort får sina ANTAL närmaste grannar, och en ort som ändå länkas från färre än
// MIN_INKOMMANDE sidor läggs till hos sina närmaste grannar (högst MAX per sida).

export const ANTAL = 6;
export const MIN_INKOMMANDE = 3;
export const MAX = 8;

const rad = (g) => (g * Math.PI) / 180;
/** Avstånd i km (haversine). */
export function avstand(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * @param {Array<{slug: string, lat: number, lng: number}>} orter
 * @returns {Record<string, string[]>} slug → grannarnas slugs, närmast först
 */
export function byggGrannorter(orter) {
  const narmast = (o) =>
    orter.filter((x) => x.slug !== o.slug).sort((a, b) => avstand(o, a) - avstand(o, b));

  const lista = Object.fromEntries(orter.map((o) => [o.slug, narmast(o).slice(0, ANTAL).map((x) => x.slug)]));

  const inkommande = (slug) => Object.values(lista).filter((l) => l.includes(slug)).length;
  for (const o of orter) {
    for (const g of narmast(o)) {
      if (inkommande(o.slug) >= MIN_INKOMMANDE) break;
      const l = lista[g.slug];
      if (l.length < MAX && !l.includes(o.slug)) l.push(o.slug);
    }
  }

  // Närmast först även för de tillagda
  const perSlug = Object.fromEntries(orter.map((o) => [o.slug, o]));
  for (const [slug, l] of Object.entries(lista)) {
    l.sort((a, b) => avstand(perSlug[slug], perSlug[a]) - avstand(perSlug[slug], perSlug[b]));
  }
  return lista;
}
