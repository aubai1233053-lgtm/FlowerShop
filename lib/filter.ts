import { flowers, type Flower, type FlowerFamily } from './catalog';
import { ar } from './i18n/ar';
import { en } from './i18n/en';
import type { ColorId, FlowerId } from './types';

/** Ignores case, accents, Arabic diacritics and common spelling variants. */
export const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064B-\u0655\u0640'’]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

/** Everyday names people type, besides the ones the shop shows. */
const also: Partial<Record<FlowerId, string>> = {
  rose: 'ورد وردة ورود روز', peony: 'بيوني بيونيا فاونيا عود الصليب', tulip: 'خزامى', ranunculus: 'رانونكيولس', sunflower: 'عباد الشمس تباع الشمس', lily: 'زنابق ليلي ليليوم', orchid: 'أوركيدا سحلبية',
  hydrangea: 'hortensia هورتنسيا هيدرنجيا هدرانجيا كوبية قرطاسيا', anemone: 'شقائق النعمان شقيقة النعمان', gerbera: 'gerber daisy جربرا جيربيرا', carnation: 'كارنيشن', chrysanthemum: 'mum mums أقحوان كريزانتيم أراولا',
  iris: 'آيرس', daisy: 'marguerite ديزي أقاحي مارغريت مارجريت', gypsophila: 'gypsophila جبسوفيلا نفس الطفل أنفاس الطفل',
};
const alsoColor: Partial<Record<ColorId, string>> = { pink: 'زهري', burgundy: 'خمري نبيتي ماروني maroon wine', purple: 'موف أرجواني violet', lavender: 'موف ليلكي lilac', cream: 'سكري ivory', peach: 'مشمشي apricot' };
/** Words for any flower: "زهرة التوليب" is a tulip. */
const anyFlower = new Set(['flower', 'flowers', ...['زهرة', 'زهر', 'زهور', 'أزهار', 'ورد', 'وردة', 'ورود'].map(fold)]);
/** The words of a text; "الجوري" is "جوري" with the article. */
const wordsOf = (s: string) => fold(s).split(/\s+/).filter(Boolean).map((w) => w.replace(/^ال/, ''));
const known = new Map(flowers.map((f) => [f.id, wordsOf([en.flowers[f.id].name, en.flowers[f.id].plural, ar.flowers[f.id].name, en.collection.families[f.family], ar.collection.families[f.family], also[f.id] ?? '', ...f.colors.flatMap((c) => [en.colors[c], ar.colors[c], ar.feminine?.colors[c] ?? '', alsoColor[c] ?? ''])].join(' '))]));
/** 2: the word itself, also as one or many of its kind ("زنبقة", "توليبات"). 1: a part of a word, as while typing. */
const fits = (list: string[], w: string) => { const kind = w.match(/^(.{3,}?)(?:ه|ات)$/)?.[1]; return list.some((q) => q === w || q === kind) ? 2 : list.some((q) => q.includes(w)) ? 1 : 0; };

export interface Filter { query: string; family: FlowerFamily | 'all'; color: ColorId | 'any'; sort: 'popular' | 'recent' }
export function filterFlowers(f: Filter): Flower[] {
  const from = flowers.filter((q) => (f.family === 'all' || q.family === f.family) && (f.color === 'any' || q.colors.includes(f.color)));
  const at = (words: string[], least: number) => from.filter((q) => words.every((w) => fits(known.get(q.id)!, w) >= least));
  const words = wordsOf(f.query); const named = words.filter((w) => !anyFlower.has(w)); // "وردة" alone is a rose, "وردة التوليب" is a tulip
  return ([at(words, 2), at(named, 2), at(named, 1)].find((q) => q.length) ?? [])
    .sort((a, b) => (f.sort === 'popular' ? b.popularity - a.popularity : b.added.localeCompare(a.added) || b.popularity - a.popularity));
}
/** "New" lasts four months from the newest arrivals. */
const newest = flowers.reduce((m, f) => (f.added > m ? f.added : m), '');
export const isNew = (f: Flower) => Date.parse(newest) - Date.parse(f.added) < 120 * 864e5;
