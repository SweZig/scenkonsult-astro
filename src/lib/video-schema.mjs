// VideoObject för YouTube-filmer (schema.org, Googles videoresultat).
// Google kräver name, thumbnailUrl och uploadDate. Saknas ett fält kastar
// funktionen — då stoppas bygget i stället för att Search Console larmar.
// publicerad = YouTubes eget publiceringsdatum med tidszon, aldrig dagens datum.
const DATUM = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;

/** @param {{id: string, titel: string, beskrivning: string, publicerad: string, sekunder: number}} film */
export function videoObject({ id, titel, beskrivning, publicerad, sekunder }) {
  if (!id || !titel || !beskrivning) throw new Error(`Film ${id || '?'}: id, titel och beskrivning krävs`);
  if (!DATUM.test(publicerad || '')) throw new Error(`Film ${id}: publicerad saknas eller har fel format (${publicerad})`);
  if (!Number.isInteger(sekunder) || sekunder <= 0) throw new Error(`Film ${id}: sekunder saknas`);
  return {
    "@type": "VideoObject",
    "name": titel,
    "description": beskrivning,
    "thumbnailUrl": [
      `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
      `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    ],
    "uploadDate": publicerad,
    "duration": `PT${Math.floor(sekunder / 60)}M${sekunder % 60}S`,
    "embedUrl": `https://www.youtube.com/embed/${id}`
  };
}
