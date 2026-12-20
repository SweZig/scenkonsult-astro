// src/utils/faqUrSchema.ts
//
// Plockar ut frågorna ur en sidas FAQPage-markup (JSON-LD), som { q, a }.
// Den synliga FAQ-listan renderas ur samma objekt som schemat, så att det
// Google läser och det besökaren ser aldrig kan glida isär. Google kräver att
// FAQPage-innehållet syns på sidan; drygt 20 sidor saknade det 2026-12-20.
//
// Klarar ett enskilt FAQPage-objekt, en @graph och listor.

export type FaqRad = { q: string; a: string };

export function faqUrSchema(schema: unknown): FaqRad[] {
  const ut: FaqRad[] = [];
  const besok = (x: any) => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) { x.forEach(besok); return; }
    if (x['@type'] === 'FAQPage' && Array.isArray(x.mainEntity)) {
      for (const e of x.mainEntity) {
        const q = e?.name;
        const a = e?.acceptedAnswer?.text;
        if (typeof q === 'string' && typeof a === 'string') ut.push({ q, a });
      }
      return;
    }
    if (Array.isArray(x['@graph'])) besok(x['@graph']);
  };
  besok(schema);
  return ut;
}
