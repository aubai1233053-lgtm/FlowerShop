import type { BACKGROUNDS, CARD_FONTS, CARD_STYLES, CardFont, ColorId, DecorId, Design, FlowerId, FlowerLine, Locale, RibbonColor, RibbonMaterial, RibbonPlacement, RibbonStyle, Shape, WrapColor, WrapStyle } from '../types';
import type { FlowerFamily } from '../catalog';
import { ar } from './ar';
import { en } from './en';

type Text = { title: string; text: string };
type Named = { name: string; text: string };
type Keys<K extends string> = Record<K, string>;

export interface Dict {
  brand: string;
  meta: Keys<'title' | 'description' | 'collection' | 'create' | 'creation' | 'story' | 'contact' | 'credits'>;
  nav: Keys<'home' | 'collection' | 'create' | 'story' | 'contact' | 'menu' | 'close' | 'language' | 'languageLabel' | 'skip' | 'main'>;
  hero: Keys<'title' | 'text' | 'primary' | 'secondary' | 'alt'>;
  featured: Keys<'title' | 'text' | 'all'>;
  art: { title: string; steps: Text[] };
  taste: Keys<'title' | 'text' | 'pick' | 'open' | 'again' | 'canvas' | 'full' | 'wrap'>;
  closing: Keys<'title' | 'cta'>;
  collection: Keys<'title' | 'text' | 'search' | 'type' | 'color' | 'sort' | 'all' | 'anyColor' | 'popular' | 'recent' | 'results' | 'oneResult' | 'none' | 'noneHint' | 'clear' | 'add' | 'more' | 'less' | 'dyed' | 'isNew' | 'tray' | 'trayOne' | 'trayOpen' | 'full'> & { families: Keys<FlowerFamily> };
  studio: Keys<
    | 'title' | 'exit' | 'flowers' | 'shape' | 'wrap' | 'ribbon' | 'extras' | 'card' | 'search' | 'stems' | 'oneStem' | 'arrange' | 'arrangeHint' | 'undo' | 'redo' | 'reset' | 'preview' | 'download' | 'share' | 'finish'
    | 'resetTitle' | 'resetText' | 'resetYes' | 'cancel' | 'empty' | 'emptyText' | 'inspire' | 'canvas' | 'canvasKeys' | 'selected' | 'inBouquet' | 'loading' | 'loadError' | 'retry' | 'hint' | 'touchHint' | 'tapAgain' | 'style' | 'color' | 'material' | 'size' | 'placement'
    | 'addRibbon' | 'addCard' | 'message' | 'messagePlaceholder' | 'left' | 'font' | 'cardHint' | 'closePanel' | 'shared' | 'saved' | 'full' | 'needFlowers' | 'replaced' | 'added' | 'removed' | 'arranged'
  > & { inspirations: string[]; amount: string[]; tools: Keys<'left' | 'right' | 'smaller' | 'bigger' | 'back' | 'front' | 'copy' | 'remove'> };
  final: Keys<
    | 'title' | 'id' | 'idNote' | 'flowers' | 'shape' | 'wrapping' | 'ribbon' | 'decorations' | 'message' | 'noRibbon' | 'noDecor' | 'noMessage' | 'blankCard' | 'download' | 'send' | 'edit' | 'background' | 'transparent'
    | 'sheet' | 'shareImage' | 'working' | 'failed' | 'saved' | 'saveHint' | 'emptyTitle' | 'emptyText' | 'emptyCta' | 'sheetTitle' | 'image' | 'close'
  >;
  whatsapp: Keys<'title' | 'text' | 'step1' | 'step2' | 'open' | 'copy' | 'copied' | 'copyFailed' | 'noNumber' | 'messageLabel'> & { msg: Keys<'hello' | 'intro' | 'id' | 'flowers' | 'shape' | 'wrapping' | 'ribbon' | 'decorations' | 'card' | 'attach' | 'ask' | 'thanks'> };
  story: Keys<'title' | 'lead' | 'valuesTitle' | 'alt1' | 'alt2' | 'cta'> & { paragraphs: string[]; values: Text[] };
  contact: Keys<'title' | 'text' | 'whatsapp' | 'phone' | 'instagram' | 'facebook' | 'address' | 'hours' | 'soon' | 'message' | 'visit' | 'greeting' | 'design' | 'designText'>;
  footer: Keys<'explore' | 'follow' | 'reach' | 'rights' | 'credits' | 'line'>;
  credits: Keys<'title' | 'text' | 'edited'>;
  broken: Keys<'title' | 'text'>;
  notFound: Keys<'title' | 'text' | 'cta'>;
  colors: Record<ColorId | WrapColor | RibbonColor, string>;
  flowers: Record<FlowerId, { name: string; plural: string; text: string }>;
  shapes: Record<Shape, Named>;
  wraps: Record<WrapStyle, string>;
  ribbonStyles: Record<RibbonStyle, string>;
  materials: Record<RibbonMaterial, string>;
  placements: Record<RibbonPlacement, string>;
  decor: Record<DecorId, string>;
  cardStyles: Record<(typeof CARD_STYLES)[number], string>;
  cardFonts: Record<(typeof CARD_FONTS)[number] & CardFont, string>;
  backgrounds: Record<(typeof BACKGROUNDS)[number], string>;
  format: Keys<'flower' | 'line' | 'wrap' | 'ribbon' | 'list' | 'quote'>;
  /** Arabic adjectives agree with the noun: colours for feminine names. */
  feminine?: { colors: Partial<Record<keyof typeof en.colors, string>>; flowers: FlowerId[]; materials: RibbonMaterial[] };
}

export const LOCALES = ['en', 'ar'] as const;
export const isLocale = (v: string): v is Locale => v === 'en' || v === 'ar';
export const dictionaries: Record<Locale, Dict> = { en, ar };
export const dirOf = (l: Locale) => (l === 'ar' ? 'rtl' : 'ltr');

export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

const agree = (t: Dict, c: keyof Dict['colors'], feminine?: boolean) => (feminine && t.feminine?.colors[c]) || t.colors[c];
const colorOf = (t: Dict, f: FlowerId, c: ColorId) => agree(t, c, t.feminine?.flowers.includes(f));

/** "Red Rose" */
export const flowerName = (t: Dict, f: FlowerId, c: ColorId) => fill(t.format.flower, { color: colorOf(t, f, c), name: t.flowers[f].name });
/** "5 Red Roses" */
export const lineText = (t: Dict, l: FlowerLine) => fill(t.format.line, { n: l.count, color: colorOf(t, l.flower, l.color), name: l.count === 1 ? t.flowers[l.flower].name : t.flowers[l.flower].plural });
/** What stands on the card, or that it is blank, or that there is none. */
export const cardText = (t: Dict, d: Design) => (d.card.on ? d.card.text.trim() || t.final.blankCard : t.final.noMessage);
export const wrapText = (t: Dict, d: Design) => fill(t.format.wrap, { color: t.colors[d.wrap.color], style: t.wraps[d.wrap.style].toLowerCase() });
export const ribbonText = (t: Dict, d: Design) => (d.ribbon.on ? fill(t.format.ribbon, { color: agree(t, d.ribbon.color, t.feminine?.materials.includes(d.ribbon.material)), material: t.materials[d.ribbon.material].toLowerCase(), style: t.ribbonStyles[d.ribbon.style].toLowerCase() }) : t.final.noRibbon);
