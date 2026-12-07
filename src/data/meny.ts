// Huvudmenyn — en källa för både datorns megameny och mobilens dragspel.
// Ändra här, aldrig i Layout.astro. Ordningen följer efterfrågan.
//
// Regel: gruppnamnet länkar till hubbsidan, men allt viktigt på en hubbsida
// ska också ha en egen rad. Ljud och Ljus täcks av sina undersidor; Scen, DJ
// och Karaoke säljer på själva hubbsidan och har därför egna rader dit.

import type { KategoriIkonNamn } from '../utils/kategoriIkon';

export interface MenyLank {
  namn: string;
  href: string;
  /** Huvudingång i gruppen — lyfts fram något */
  framhavd?: boolean;
  /** Visar en "Nytt"-etikett */
  nytt?: boolean;
}

export interface MenyGrupp {
  namn: string;
  href: string;
  /** Kategoriikon (KategoriIkon.astro) före gruppnamnet */
  ikon?: KategoriIkonNamn;
  lankar: MenyLank[];
}

export interface MenyPanelRad {
  namn: string;
  href: string;
  beskrivning?: string;
}

/** Tjänster: fem kolumner med grupper (dator), samma ordning uppifrån och ner (mobil).
 *  Antalet kolumner styr megamenyns rutnät (--tj-kol i Layout.astro). */
export const TJANSTER_KOLUMNER: MenyGrupp[][] = [
  [
    {
      namn: 'Ljud', ikon: 'ljud', href: '/vara-tjanster/hyra-ljud/', lankar: [
        { namn: 'Portabelt ljud', href: '/vara-tjanster/hyra-ljud/portable/' },
        { namn: 'Kolumn', href: '/vara-tjanster/hyra-ljud/kolumnhogtalare/' },
        { namn: 'Event & konferens', href: '/vara-tjanster/hyra-ljud/event/' },
        { namn: 'Musik & dans', href: '/vara-tjanster/hyra-ljud/music/' },
        { namn: 'Live & konsert', href: '/vara-tjanster/hyra-ljud/live/' },
        { namn: 'Ljudtekniker', href: '/vara-tjanster/hyra-ljudtekniker/' },
      ],
    },
  ],
  [
    {
      namn: 'Ljus', ikon: 'ljus', href: '/vara-tjanster/hyra-ljus/', lankar: [
        { namn: 'Ljuseffekter', href: '/vara-tjanster/hyra-ljus/ljuseffekter/' },
        { namn: 'Färdiga paket', href: '/vara-tjanster/hyra-ljus/fardiga-paket/' },
        { namn: 'Rök & pyro', href: '/vara-tjanster/hyra-ljus/rok-pyro/' },
        { namn: 'Stativ & tross', href: '/vara-tjanster/hyra-ljus/stativ-tross/' },
      ],
    },
    {
      namn: 'Ljud & ljus', ikon: 'ljudljus', href: '/vara-tjanster/hyra-ljud-och-ljus/', lankar: [
        { namn: 'Bygg ert paket', href: '/vara-tjanster/hyra-ljud-och-ljus/#bygg' },
      ],
    },
  ],
  [
    {
      namn: 'Bild', ikon: 'bild', href: '/vara-tjanster/hyra-bild/', lankar: [
        { namn: 'Projektorer & dukar', href: '/vara-tjanster/hyra-bild-projektorer-skarmar/' },
        { namn: 'TV-skärmar', href: '/vara-tjanster/hyra-bild-tv-skarmar/' },
        { namn: 'LED-väggar', href: '/vara-tjanster/hyra-bild-led-vagg/' },
        { namn: 'LED-trailers', href: '/vara-tjanster/hyra-bild-led-trailer/' },
        { namn: 'Konferensteknik', href: '/vara-tjanster/konferens-av/' },
        { namn: 'Streaming & hybridmöten', href: '/vara-tjanster/streaming-och-hybridmoten/', nytt: true },
      ],
    },
  ],
  [
    {
      namn: 'Scen', ikon: 'scen', href: '/vara-tjanster/hyra-scen/', lankar: [
        { namn: 'Scenpodier – bygg din scen', href: '/vara-tjanster/hyra-scen/#scen-konfigurator', framhavd: true },
        { namn: 'Färdiga scenpaket', href: '/vara-tjanster/hyra-scen/#scenpaket' },
        { namn: 'Scenkjol & tillbehör', href: '/vara-tjanster/hyra-scen/#scenkjol' },
        { namn: 'Pipe & Drape', href: '/vara-tjanster/hyra-scen/pipe-drape/' },
      ],
    },
  ],
  [
    {
      namn: 'Karaoke', ikon: 'karaoke', href: '/vara-tjanster/hyra-karaoke/', lankar: [
        { namn: 'Karaokepaket', href: '/vara-tjanster/hyra-karaoke/' },
        { namn: 'Bygg din karaoke', href: '/vara-tjanster/hyra-karaoke/#bygg' },
      ],
    },
    {
      namn: 'DJ', ikon: 'dj', href: '/vara-tjanster/hyra-dj/', lankar: [
        { namn: 'Boka DJ', href: '/vara-tjanster/hyra-dj/' },
        { namn: 'DJ-utrustning', href: '/vara-tjanster/hyra-dj-utrustning/' },
      ],
    },
  ],
];

/** Tonade rutan till höger i Tjänster (dator); sist i dragspelet (mobil) */
export const TJANSTER_PANEL: MenyPanelRad[] = [
  { namn: 'Komplett event', href: '/vara-tjanster/', beskrivning: 'Scen, ljud, ljus och bild i ett paket' },
  { namn: 'Fast installation', href: '/vara-tjanster/projektering-och-installation/', beskrivning: 'Projektering & installation' },
];

/** Event: tillfällen — egen meny, eftersom kunden tänker i tillfälle, inte i utrustning */
export const EVENT_LANKAR: MenyLank[] = [
  { namn: 'Bröllop', href: '/for/brollop/' },
  { namn: 'Företagsfest & kickoff', href: '/for/foretagsfest/' },
  { namn: 'Konferens & föreläsning', href: '/for/konferens/' },
  { namn: 'Festival & utomhus', href: '/for/festival/' },
  { namn: 'Studentflak', href: '/for/studentflak/' },
];

/** Event, andra kolumnen: det man behöver när tillfället är bestämt */
export const EVENT_PLANERA: MenyLank[] = [
  { namn: 'Konferensteknik', href: '/vara-tjanster/konferens-av/' },
  { namn: 'Scenkonsult Konferens', href: '/vara-tjanster/konferens-av/scenkonsult-konferens/', nytt: true },
  { namn: 'Eventlokaler i Stockholm', href: '/guide-till-eventlokaler-i-stockholm/' },
  { namn: 'Minnesvärda fester', href: '/den-ultimata-guiden-till-minnesvarda-fester/' },
  { namn: 'Referenser', href: '/referenser/' },
];
export const EVENT_ALLA = { namn: 'Alla tillfällen', href: '/for/' };

/** Kunskap — fyra grupper. Smala guider (rökvätska, DJ-märken) nås via "Alla guider". */
export const KUNSKAP_FRAMHAVD = {
  namn: 'Svens Kunskapsskola',
  href: '/svens-kunskapsskola/',
  beskrivning: 'Videoguider om AV-teknik — lär dig av Sven innan du bokar',
};
export const KUNSKAP_GRUPPER: { namn: string; lankar: MenyLank[] }[] = [
  {
    namn: 'Dimensionera rätt', lankar: [
      { namn: 'Hur stor PA?', href: '/for/guider/hur-stor-pa/' },
      { namn: 'Hur stor scen?', href: '/for/guider/hur-stor-scen/' },
      { namn: 'Hyra PA-system', href: '/for/guider/hyra-pa-system/' },
      { namn: 'Ljud utomhus', href: '/for/guider/ljud-utomhus/' },
      { namn: 'Trådlös mikrofon', href: '/for/guider/hyra-tradlos-mikrofon/' },
    ],
  },
  {
    namn: 'Ljus & bild', lankar: [
      { namn: 'Ljussättningstips', href: '/for/guider/ljussattning-tips/' },
      { namn: 'Uplights', href: '/for/guider/hyra-uplights/' },
      { namn: 'DMX-styrning', href: '/for/guider/dmx-styrning-guide/' },
      { namn: 'Rökmaskin', href: '/for/guider/hyra-rokmaskin/' },
      { namn: 'Projektor – pris', href: '/for/guider/hyra-projektor-pris/' },
      { namn: 'HDMI, SDI & fiber', href: '/for/guider/sdi-hdmi-fiber-guide/' },
    ],
  },
  {
    namn: 'Planera & budget', lankar: [
      { namn: 'Checklista för event', href: '/for/guider/checklista-event/' },
      { namn: 'Vad kostar uthyrning?', href: '/for/guider/vad-kostar-det/' },
      { namn: 'Hyra scen – pris', href: '/for/guider/hyra-scen-pris/' },
      { namn: 'Konferens AV-checklista', href: '/for/guider/konferens-av-checklista/' },
      { namn: 'Studentflak-checklista', href: '/for/guider/studentflak-checklista/' },
      { namn: 'Vanliga frågor', href: '/vara-vanligaste-fragor-faq/' },
    ],
  },
  {
    namn: 'Fest & bröllop', lankar: [
      { namn: 'DJ till bröllop – pris', href: '/for/guider/dj-brollop-pris/' },
      { namn: 'Ljud till bröllop', href: '/for/guider/ljud-brollop/' },
      { namn: 'Ljus till bröllop', href: '/for/guider/ljus-brollop/' },
      { namn: 'Ljud till företagsfest', href: '/for/guider/ljud-foretagsfest/' },
      { namn: 'DJ eller liveband?', href: '/for/guider/dj-eller-liveband/' },
    ],
  },
];
export const KUNSKAP_ALLA = { namn: 'Alla guider', href: '/for/guider/' };

export const OFFERT_HREF = '/bokningssida/';
