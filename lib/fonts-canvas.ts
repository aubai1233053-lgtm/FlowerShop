import type { CardFonts } from './engine/render';

let cache: CardFonts | undefined;
/** Real family names behind the CSS variables, Latin first: those fonts have no Arabic letters. In handwritten Arabic lines the Arabic font also gives the punctuation, or a slanted mark would run into the last letter. */
export function cardFonts(): CardFonts {
  if (cache) return cache;
  const s = getComputedStyle(document.documentElement); const v = (n: string) => s.getPropertyValue(n).trim();
  const list = (...n: string[]) => [...n.map(v).filter(Boolean), 'serif'].join(', ');
  cache = { serif: list('--f-serif', '--f-serif-ar'), script: list('--f-script', '--f-script-ar'), scriptAr: list('--f-script-ar', '--f-script'), modern: list('--f-sans', '--f-sans-ar') };
  return cache;
}

/** Canvas text does not trigger font downloads by itself. */
export async function readyCardFonts(text: string) {
  const f = cardFonts();
  await Promise.allSettled([`500 25px ${f.serif}`, `600 25px ${f.serif}`, `500 25px ${f.script}`, `500 25px ${f.scriptAr}`, `400 18px ${f.modern}`, `600 18px ${f.modern}`].map((q) => document.fonts.load(q, text)));
}
