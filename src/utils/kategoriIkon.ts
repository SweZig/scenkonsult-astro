// Vilken kategoriikon (KategoriIkon.astro) en länk hör till — läses ur sökvägen,
// så att listor med länkar får rätt ikon utan att någon skriver in den för hand.
// Ordningen spelar roll: längre prefix före kortare (ljud-och-ljus före ljud).
export type KategoriIkonNamn = 'ljud' | 'ljus' | 'ljudljus' | 'bild' | 'scen' | 'konferens' | 'karaoke' | 'dj';

const REGLER: [RegExp, KategoriIkonNamn][] = [
  [/^\/vara-tjanster\/hyra-ljud-och-ljus\//, 'ljudljus'],
  [/^\/vara-tjanster\/hyra-ljud(tekniker)?\//, 'ljud'],
  [/^\/vara-tjanster\/hyra-ljus\//, 'ljus'],
  [/^\/vara-tjanster\/(hyra-bild|streaming-och-hybridmoten)/, 'bild'],
  [/^\/vara-tjanster\/hyra-scen\//, 'scen'],
  [/^\/vara-tjanster\/konferens-av\//, 'konferens'],
  [/^\/vara-tjanster\/hyra-karaoke\//, 'karaoke'],
  [/^\/vara-tjanster\/hyra-dj(-utrustning)?\//, 'dj'],
];

export function ikonForHref(href?: string): KategoriIkonNamn | undefined {
  if (!href) return undefined;
  return REGLER.find(([re]) => re.test(href))?.[1];
}
