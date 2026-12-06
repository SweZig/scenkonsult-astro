// src/data/streamingPaket.ts — paketen på /vara-tjanster/streaming-och-hybridmoten/.
//
// Raderna anger bara artikelnummer och etikett; namn och pris slås upp i
// datafilerna av utils/paket.ts. Tekniker och dator är tillval (se
// STREAMING_TILLVAL), inte en del av paketpriset.
import type { PaketDef } from '../utils/paket';

export const STREAMING_PAKET: PaketDef[] = [
  {
    namn: 'Hybridmöte',
    gaster: 'Upp till ca 12 personer i rummet',
    beskrivning: 'Styrelsemöte, utbildning eller workshop med deltagare på distans i Teams eller Zoom. Kameran och högtalaren kopplas till er egen dator med USB.',
    rader: [
      { artno: 'SK-BLD-STR-0001', label: 'PTZ-kamera 20x med USB' },
      { artno: 'SK-BLD-STR-0009', label: 'Konferenshögtalare' },
      { artno: 'SK-BLD-0004', label: 'TV-skärm 75″ för deltagarna på distans' },
      { artno: 'SK-BLD-ACC-0003', label: 'Golvstativ till skärmen' },
      { artno: 'SK-BLD-ACC-0004', label: 'HDMI-kabel 5 m' },
    ],
  },
  {
    namn: 'Streaming, 2 kameror',
    gaster: 'Seminarium och frukostmöte',
    beskrivning: 'Två kameror som följer talaren, bildmixer med kamerastyrning och ljudmixer med mix-minus. Publikmikrofon så att frågorna hörs i strömmen.',
    featured: true,
    rader: [
      { artno: 'SK-BLD-STR-0002', label: 'PTZ-kamera 20x med SDI', qty: 2 },
      { artno: 'SK-BLD-STR-0005', label: 'Bildmixer med SDI och kamerastyrning' },
      { artno: 'SK-BLD-STR-0006', label: 'Ljudmixer för hybridmöten' },
      { artno: 'SK-BLD-STR-0008', label: 'Trådlös publikmikrofon' },
      { artno: 'SK-BLD-STR-0015', label: 'PoE-switch' },
      { artno: 'SK-BLD-ACC-0023', label: 'SDI-kabel 20 m', qty: 2 },
      { artno: 'SK-BLD-STR-0012', label: 'Nätverkskabel 20 m', qty: 2 },
    ],
  },
  {
    namn: 'Streaming Pro, 3 kameror',
    gaster: 'Konferens, kongress och lansering',
    beskrivning: 'Tre kameror varav en med 30x zoom längst bak, joystick för mjuka kamerarörelser, publikmikrofon och trådlösa myggor för panel och intervju.',
    rader: [
      { artno: 'SK-BLD-STR-0003', label: 'PTZ-kamera 30x 4K60' },
      { artno: 'SK-BLD-STR-0002', label: 'PTZ-kamera 20x med SDI', qty: 2 },
      { artno: 'SK-BLD-STR-0004', label: 'PTZ-kontroller med joystick' },
      { artno: 'SK-BLD-STR-0005', label: 'Bildmixer med SDI och kamerastyrning' },
      { artno: 'SK-BLD-STR-0006', label: 'Ljudmixer för hybridmöten' },
      { artno: 'SK-BLD-STR-0008', label: 'Trådlös publikmikrofon' },
      { artno: 'SK-BLD-STR-0007', label: 'Trådlöst myggsystem, 2 sändare' },
      { artno: 'SK-BLD-STR-0015', label: 'PoE-switch' },
      { artno: 'SK-BLD-ACC-0024', label: 'SDI-kabel 30 m' },
      { artno: 'SK-BLD-ACC-0023', label: 'SDI-kabel 20 m', qty: 2 },
      { artno: 'SK-BLD-STR-0013', label: 'Nätverkskabel 30 m' },
      { artno: 'SK-BLD-STR-0012', label: 'Nätverkskabel 20 m', qty: 2 },
    ],
  },
];

/** Tillval som visas under paketen — inte en del av paketpriset. */
export const STREAMING_TILLVAL = ['SK-BLD-TJN-0005', 'SK-TJN-0002', 'SK-BLD-STR-0016', 'SK-BLD-ACC-0030'];
