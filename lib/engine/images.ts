import assets from '../assets.json';
import { ribbonHex, wrapHex } from '../catalog';
import type { Item, RibbonColor, RibbonMaterial, RibbonStyle, WrapColor, WrapStyle } from '../types';
import { ctx2d, free, makeCanvas, shelf } from './canvas';
import { paintPaper } from './paper';
import { paintRibbon, paintRibbonShade, paintStrap } from './ribbon';

export { ctx2d, free, makeCanvas };

/** How the bloom was photographed. Turned views are used towards the rim of the bouquet. */
export type View = 'front' | 'quarter' | 'side' | 'bud' | 'sprig';
/** light: direction the photo's own light comes from (radians, 0 = right, PI/2 = down) and how strong it is (0..1). */
export interface AssetInfo { src: string; w: number; h: number; view?: View; light?: [number, number]; key?: string }
const table = assets as unknown as Record<string, AssetInfo[]>;

/** Photo variants for one flower colour or decoration. */
export const assetsFor = (key: string): AssetInfo[] => table[key] ?? [];
export const keyOf = (i: Pick<Item, 'kind' | 'ref' | 'color'>) => (i.kind === 'flower' ? `${i.ref}-${i.color}` : `decor-${i.ref}`);
export function assetOf(i: Pick<Item, 'kind' | 'ref' | 'color' | 'variant'>): AssetInfo | undefined {
  const list = assetsFor(keyOf(i));
  return list[i.variant % Math.max(1, list.length)];
}
export const smallSrc = (src: string) => src.replace('.webp', '-s.webp');

// ------------------------------------------------------------------ loading
const pending = new Map<string, Promise<HTMLImageElement>>();
const ready = new Map<string, HTMLImageElement>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = pending.get(src);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    // Decoding ahead keeps the first frame that uses a picture smooth.
    img.onload = () => { const done = () => { ready.set(src, img); resolve(img); }; img.decode().then(done, done); };
    img.onerror = () => { pending.delete(src); reject(new Error(`Could not load ${src}`)); };
    img.src = src;
  });
  pending.set(src, p);
  return p;
}
export const readyImage = (src: string) => ready.get(src);

// ------------------------------------------------------------- derived sprites
export interface Sprite { img: HTMLImageElement; info: AssetInfo; shade: HTMLCanvasElement; shadow: HTMLCanvasElement; pad: number; alpha: Uint8ClampedArray; aw: number; ah: number; /** Average brightness, 0..1. */ bright: number; foot: Foot }
/** Where the stem leaves the picture of a sprig: its place from the middle and its width, as shares of the picture's width and height, and its colour. */
interface Foot { x: number; y: number; wide: number; tone: string }
const FOOT = 0.87;
const sprites = shelf<Sprite>(180, (s) => free(s.shade, s.shadow));

/** Precomputes a dark silhouette (depth shading), a blurred shadow and an alpha map (hit testing). */
export function spriteFor(src: string, info: AssetInfo): Sprite | undefined {
  const hit = sprites.get(src);
  if (hit) return hit;
  const img = ready.get(src);
  if (!img) return undefined;
  const k = 176 / Math.max(info.w, info.h);
  const aw = Math.max(1, Math.round(info.w * k)); const ah = Math.max(1, Math.round(info.h * k));
  const shade = makeCanvas(aw, ah); const s = ctx2d(shade, true);
  s.drawImage(img, 0, 0, aw, ah);
  const data = s.getImageData(0, 0, aw, ah).data;
  const alpha = new Uint8ClampedArray(aw * ah);
  let sum = 0; let seen = 1;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3]!;
    if (alpha[i]! > 200) { sum += data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.59 + data[i * 4 + 2]! * 0.11; seen++; }
  }
  const row = Math.round(ah * FOOT) * aw; let most = 0; for (let x = 1; x < aw; x++) if (alpha[row + x]! > alpha[row + most]!) most = x;
  let ink = 0; let at = 0; for (let x = Math.max(0, most - 6); x <= Math.min(aw - 1, most + 6); x++) { ink += alpha[row + x]!; at += alpha[row + x]! * (x + 0.5); }
  const foot = { x: ink ? at / ink / aw - 0.5 : 0, y: FOOT - 0.5, wide: ink / 255 / aw, tone: `rgb(${data.slice((row + most) * 4, (row + most) * 4 + 3).join()})` };
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#14060a';
  s.fillRect(0, 0, aw, ah);
  // shadowBlur works in every browser, ctx.filter does not.
  const pad = 26;
  const shadow = makeCanvas(aw + pad * 2, ah + pad * 2); const c = ctx2d(shadow);
  c.shadowColor = 'rgba(16,3,7,1)'; c.shadowBlur = 20; c.shadowOffsetX = 4000;
  c.drawImage(shade, pad - 4000, pad);
  return sprites.put(src, { img, info, shade, shadow, pad, alpha, aw, ah, bright: sum / seen / 255, foot });
}

const SECTORS = 24;
/** Every photo has up to 24 of these. A bouquet needs one for each flower; gliding flowers pass through several. */
const lights = shelf<HTMLCanvasElement>(240, free);
/** Light and shade across one picture for light arriving from the given angle (in the picture's own space). */
export function shadeFor(s: Sprite, angle: number): HTMLCanvasElement {
  const n = ((Math.round((angle / (Math.PI * 2)) * SECTORS) % SECTORS) + SECTORS) % SECTORS;
  const key = `${n}|${s.img.src}`; const hit = lights.get(key);
  if (hit) return hit;
  const a = (n / SECTORS) * Math.PI * 2; const c = makeCanvas(s.aw, s.ah); const x = ctx2d(c);
  const cx = s.aw / 2; const cy = s.ah / 2; const r = (Math.abs(Math.cos(a)) * s.aw + Math.abs(Math.sin(a)) * s.ah) / 2;
  const g = x.createLinearGradient(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx - Math.cos(a) * r, cy - Math.sin(a) * r);
  g.addColorStop(0, 'rgba(255,244,228,.2)'); g.addColorStop(0.34, 'rgba(255,244,228,0)'); g.addColorStop(0.46, 'rgba(34,8,17,0)'); g.addColorStop(0.78, 'rgba(34,8,17,.2)'); g.addColorStop(1, 'rgba(34,8,17,.5)');
  x.fillStyle = g; x.fillRect(0, 0, s.aw, s.ah);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(s.shade, 0, 0);
  return lights.put(key, c);
}

/** Small blurred silhouette of a light map, 250 px wide plus a margin. Its square panels lie side by side. */
function softOf(img: HTMLImageElement, blur: number, tint: string) {
  const pad = 40; const panels = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight)); const flat = makeCanvas(250, 250); const f = ctx2d(flat);
  f.imageSmoothingQuality = 'high'; f.drawImage(img, 0, 0, img.naturalWidth / panels, img.naturalHeight, 0, 0, 250, 250);
  const c = makeCanvas(250 + pad * 2, 250 + pad * 2); const x = ctx2d(c);
  x.shadowColor = tint; x.shadowBlur = blur; x.shadowOffsetX = 4000; x.drawImage(flat, pad - 4000, pad); free(flat);
  return c;
}

// -------------------------------------------------------------------- tinting
/** Finished sheets of paper and ribbon. A bouquet needs seven of them. */
const tinted = shelf<HTMLCanvasElement>(14, free); const thumbs = shelf<HTMLCanvasElement>(60, free);

export type WrapPart = 'back' | 'front' | 'skirt';
export const wrapSrc = (s: WrapStyle, p: WrapPart) => `/maps/${s}-${p}.webp`;
export const bowSrc = (s: RibbonStyle) => `/maps/bow-${s}.webp`;
export const STRAP_SRC = '/maps/bow-strap.webp';
export const STEMS_SRC = '/maps/stems.webp';
/** Eight stems side by side, then their soft shadows. */
export const stemSheet = () => ready.get(STEMS_SRC);

/** One sheet of paper in its colour. The small ones are for the buttons of the wrapping panel. */
export function wrapSprite(style: WrapStyle, part: WrapPart, color: WrapColor, small = false) {
  const key = `${style}|${part}|${color}`; const store = small ? thumbs : tinted; const src = (p: WrapPart) => (small ? smallSrc(wrapSrc(style, p)) : wrapSrc(style, p));
  const hit = store.get(key);
  if (hit) return hit;
  const img = ready.get(src(part));
  if (!img) return undefined;
  const skirt = part === 'front' ? ready.get(src('skirt')) : undefined;
  if (part === 'front' && !skirt) return undefined;
  const c = paintPaper(img, wrapHex[color], style, part === 'skirt' ? 0.82 : 1.05); // the flared paper turns towards the light, but it is the same sheet
  if (skirt) meltInto(c, skirt);
  return store.put(key, c);
}
/** The front sheet ends at the tie. It melts into the flared paper below, column by column, from where that paper starts. */
function meltInto(c: HTMLCanvasElement, skirt: HTMLImageElement) {
  const n = c.width; const u = n / 1000; const top = Math.round(660 * u); const rows = Math.round(44 * u); const k = skirt.naturalHeight / n;
  const low = makeCanvas(n, rows); const l = ctx2d(low, true); l.drawImage(skirt, 0, top * k, n * k, rows * k, 0, 0, n, rows);
  const under = l.getImageData(0, 0, n, rows).data; const x = ctx2d(c); const im = x.getImageData(0, top, n, rows); const p = im.data;
  for (let i = 0; i < n; i++) {
    let from = 0; while (from < rows && under[(from * n + i) * 4 + 3]! < 200) from++;
    let to = rows - 1; while (to > from && p[(to * n + i) * 4 + 3]! < 40) to--;
    const span = to - from; if (span < 2) continue;
    for (let y = from; y < rows; y++) { const t = Math.min(1, (y - from) / span); const a = (y * n + i) * 4 + 3; p[a] = p[a]! * (1 - t * t * (3 - 2 * t)); }
  }
  x.putImageData(im, 0, top); free(low);
}
export function bowSprite(style: RibbonStyle, color: RibbonColor, material: RibbonMaterial) {
  const key = `${style}|${color}|${material}`;
  const hit = tinted.get(key);
  if (hit) return hit;
  const img = ready.get(bowSrc(style));
  return img && tinted.put(key, paintRibbon(img, ribbonHex[color], material));
}
export function strapSprite(hex: string, material: RibbonMaterial) {
  const key = `strap|${hex}|${material}`;
  const hit = tinted.get(key);
  if (hit) return hit;
  const img = ready.get(STRAP_SRC);
  return img && tinted.put(key, paintStrap(img, hex, material));
}

const waists = new Map<string, [number, number]>();
/** Left and right edge of the wrapped paper at one height, in map units (1000 x 1000, tie at 500, 700). */
export function waistOf(style: WrapStyle, y: number): [number, number] {
  const key = `${style}|${y}`; const hit = waists.get(key);
  if (hit) return hit;
  const c = makeCanvas(1000, 1); const x = ctx2d(c, true); let seen = 0;
  for (const p of ['back', 'front', 'skirt'] as const) {
    const img = ready.get(wrapSrc(style, p)); if (!img) continue;
    const k = img.naturalHeight / 1000; x.drawImage(img, 0, Math.min(999, y) * k, img.naturalHeight, 1, 0, 0, 1000, 1); seen++;
  }
  const a = x.getImageData(0, 0, 1000, 1).data; free(c); let l = 1000; let r = 0;
  for (let i = 0; i < 1000; i++) if (a[i * 4 + 3]! > 110) { l = Math.min(l, i); r = Math.max(r, i + 1); }
  if (seen < 3 || r <= l) return [436, 564]; // while sheets are still loading: each of them can be the widest
  const w: [number, number] = [l, r]; waists.set(key, w);
  return w;
}

const insides = new Map<WrapStyle, Path2D>();
/** Everything the front sheet encloses, and the open space above its rim, in map units. The back sheet is wider: below the rim its overhang shows the outside of the paper, which lies in the light. */
export function insideOf(style: WrapStyle): Path2D | undefined {
  const hit = insides.get(style); if (hit) return hit;
  const img = ready.get(wrapSrc(style, 'front')); if (!img) return undefined;
  const n = 200; const c = makeCanvas(n, n); const x = ctx2d(c, true); x.drawImage(img, 0, 0, img.naturalHeight, img.naturalHeight, 0, 0, n, n);
  const a = x.getImageData(0, 0, n, n).data; free(c); const rows: { y: number; l: number; r: number }[] = [];
  for (let y = 0; y <= 140; y += 2) { let l = n; let r = 0; for (let i = 0; i < n; i++) if (a[(y * n + i) * 4 + 3]! > 200) { l = Math.min(l, i); r = Math.max(r, i + 1); } if (r > l) rows.push({ y: y * 5, l: l * 5 + 4, r: r * 5 - 4 }); }
  // From the row where the sheet is widest down to the tie.
  const p = new Path2D(); const from = rows.reduce((b, q, k) => (q.r - q.l > rows[b]!.r - rows[b]!.l ? k : b), 0); const edge = rows.slice(from); const top = edge[0]?.y ?? 1060;
  p.moveTo(-60, -60); p.lineTo(1060, -60); p.lineTo(1060, top); for (const q of edge) p.lineTo(q.r, q.y); for (const q of [...edge].reverse()) p.lineTo(q.l, q.y); p.lineTo(-60, top); p.closePath();
  insides.set(style, p); return p;
}

const softs = shelf<HTMLCanvasElement>(12, free);
/** Soft shadow thrown by the paper, in the colour of the shade it makes. */
export function wrapShadow(style: WrapStyle, part: WrapPart, tint: readonly [number, number, number]) {
  const src = wrapSrc(style, part); const key = `${src}|${tint}`; const hit = softs.get(key); if (hit) return hit;
  const img = ready.get(src); if (!img) return undefined;
  return softs.put(key, softOf(img, 16, `rgb(${tint})`));
}
export function bowShadow(style: RibbonStyle, material: RibbonMaterial, tint: readonly [number, number, number]) {
  const key = `shade|${style}|${material}|${tint}`;
  const hit = tinted.get(key);
  if (hit) return hit;
  const img = ready.get(bowSrc(style)); const c = img && paintRibbonShade(img, material, tint);
  return c && tinted.put(key, c);
}

/** Lets go of everything that was painted ahead. It is painted again when it is needed. */
export function forget() { for (const s of [tinted, thumbs, lights, softs]) s.clear(); sprites.clear(); }
