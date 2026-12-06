// src/data/bildTillbehor.ts — tillbehörsgrupperna på bildsidorna.
//
// En standardstruktur för alla bildsidor (BildTillbehor.astro): kablar,
// signal, stativ och el, plus specialgrupper där de passar (3-fas för LED,
// nätverk för streaming). Grupperna anger bara artikelnummer — namn, pris och
// bild slås upp i datafilerna, och utgångna artiklar hoppas över.
// Lägg en ny artikel i rätt grupp här så syns den på alla sidor som använder
// gruppen.

export interface TillbehorsGrupp { rubrik: string; artnos: string[] }

// ── Kablar ─────────────────────────────────────────────────────────────────
export const HDMI_KORT = ['SK-BLD-ACC-0028', 'SK-BLD-ACC-0004', 'SK-BLD-ACC-0005', 'SK-BLD-ACC-0027'];
export const HDMI_FIBER = ['SK-BLD-ACC-0016', 'SK-BLD-ACC-0017', 'SK-BLD-ACC-0018'];
export const ADAPTRAR = ['SK-BLD-ACC-0014', 'SK-BLD-ACC-0015'];
export const SDI_KABLAR = ['SK-BLD-ACC-0022', 'SK-BLD-ACC-0023', 'SK-BLD-ACC-0024', 'SK-BLD-ACC-0025'];
export const SDI_KONVERTER = ['SK-BLD-ACC-0020', 'SK-BLD-ACC-0021'];
export const NATVERK = ['SK-BLD-STR-0016', 'SK-BLD-STR-0015', 'SK-BLD-STR-0011', 'SK-BLD-STR-0012', 'SK-BLD-STR-0013', 'SK-BLD-STR-0014'];

// ── Signal och uppspelning ────────────────────────────────────────────────
export const SPLITTRAR = ['SK-BLD-ACC-0006', 'SK-BLD-ACC-0019', 'SK-BLD-ACC-0032'];
export const UPPSPELNING = ['SK-BLD-ACC-0007', 'SK-BLD-ACC-0030', 'SK-BLD-ACC-0033'];

// ── Stativ och på scenen ──────────────────────────────────────────────────
export const SKARMSTATIV = ['SK-BLD-ACC-0003', 'SK-BLD-ACC-0013', 'SK-LJS-STV-ACC-0006'];
export const PROJEKTORSTATIV = ['SK-BLD-ACC-0001', 'SK-BLD-ACC-0026'];
export const PA_SCENEN = ['SK-BLD-ACC-0008', 'SK-BLD-ACC-0031', 'SK-BLD-ACC-0009', 'SK-BLD-ACC-0011', 'SK-BLD-ACC-0012'];

// ── El ────────────────────────────────────────────────────────────────────
export const EL_230V = ['SK-EL-0003', 'SK-EL-0004', 'SK-EL-0018', 'SK-EL-0007', 'SK-EL-0008', 'SK-EL-0006'];
export const EL_3FAS = ['SK-EL-0009', 'SK-EL-0011', 'SK-EL-0010', 'SK-EL-0015', 'SK-EL-0006'];

// ── Per sida ──────────────────────────────────────────────────────────────
export const TILLBEHOR_PROJEKTOR: TillbehorsGrupp[] = [
  { rubrik: 'Kablar & adaptrar', artnos: [...HDMI_KORT, ...HDMI_FIBER, ...ADAPTRAR, ...SDI_KABLAR] },
  { rubrik: 'Signal & distribution', artnos: [...SPLITTRAR, ...UPPSPELNING, ...SDI_KONVERTER] },
  { rubrik: 'Stativ, scenmonitor & clickers', artnos: [...PROJEKTORSTATIV, ...SKARMSTATIV, ...PA_SCENEN] },
  { rubrik: 'El', artnos: EL_230V },
];

export const TILLBEHOR_TV: TillbehorsGrupp[] = [
  { rubrik: 'Stativ', artnos: SKARMSTATIV },
  { rubrik: 'Kablar & adaptrar', artnos: [...HDMI_KORT, ...HDMI_FIBER, ...ADAPTRAR] },
  { rubrik: 'Signal & uppspelning', artnos: [...SPLITTRAR, ...UPPSPELNING] },
  { rubrik: 'På scenen', artnos: PA_SCENEN },
  { rubrik: 'El', artnos: EL_230V },
];

export const TILLBEHOR_LED_VAGG: TillbehorsGrupp[] = [
  { rubrik: 'Signal & uppspelning', artnos: [...UPPSPELNING, ...SPLITTRAR] },
  { rubrik: 'Långa kablar & konverterare', artnos: [...HDMI_FIBER, ...SDI_KABLAR, ...SDI_KONVERTER] },
  { rubrik: 'El — 230 V', artnos: EL_230V },
  { rubrik: 'El — 3-fas', artnos: EL_3FAS },
];

export const TILLBEHOR_LED_TRAILER: TillbehorsGrupp[] = [
  { rubrik: 'El — 3-fas', artnos: EL_3FAS },
  { rubrik: 'Långa kablar & konverterare', artnos: [...HDMI_FIBER, ...SDI_KABLAR, ...SDI_KONVERTER] },
  { rubrik: 'Signal & uppspelning', artnos: UPPSPELNING },
];

export const TILLBEHOR_STREAMING: TillbehorsGrupp[] = [
  { rubrik: 'Nätverk', artnos: NATVERK },
  { rubrik: 'SDI & konverterare', artnos: [...SDI_KABLAR, ...SDI_KONVERTER] },
  { rubrik: 'HDMI & adaptrar', artnos: [...HDMI_KORT, ...HDMI_FIBER, ...ADAPTRAR, ...SPLITTRAR] },
  { rubrik: 'El', artnos: EL_230V },
];
