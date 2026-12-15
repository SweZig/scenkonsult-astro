// Märkena vi hyr ut, lästa ur datafilerna. Logiken står i src/lib/marken.mjs.
import markenFil from '../data/marken.json';
import ljud from '../data/ljud.json';
import ljus from '../data/ljus.json';
import bild from '../data/bild.json';
import ledPaneler from '../data/led-paneler.json';
import dj from '../data/dj.json';
import scenes from '../data/scenes.json';
import el from '../data/el.json';
import { byggMarken, markeslista, EGET_MARKE } from '../lib/marken.mjs';

const m = byggMarken(markenFil as any, {
  ljud, ljus, bild, 'led-paneler': ledPaneler, dj, scenes, el,
} as any);

export const { markenFor, schemaMarke, aktivaMarken, markenBland, antalUtgangna } = m;
export { markeslista, EGET_MARKE };

/** Märkena i en kategori som löptext, t.ex. "Numark, Denon och Rane". */
export const markenText = (opts: Parameters<typeof aktivaMarken>[0]) =>
  markeslista(aktivaMarken(opts));

/** Märkenas namn som de skrivs i löptext (kort namn där det finns). */
export const korta = (marken: Array<{ namn: string; kort?: string }>) =>
  marken.map((x) => x.kort || x.namn);

/** DJ-utrustningens framlyfta märken (controllers) — hörlurar och bord räknas inte. */
export const DJ_MARKEN = markenBland((dj as any).equipment).filter((x: any) => x.lyftFram);

/** Kolumnhögtalarnas märken. */
export const KOLUMN_MARKEN = markenBland((ljud as any).kolumnNoMic ?? []);

/** En rad per kategori för ortssidorna m.fl. — se sammanfattning() i src/lib/marken.mjs. */
export const markenSammanfattning = () => m.sammanfattning();
