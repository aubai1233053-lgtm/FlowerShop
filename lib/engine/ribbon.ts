import type { RibbonMaterial } from '../types';
import { ctx2d, free, makeCanvas, rgb } from './canvas';

/**
 * Light maps of the bows, made by tools/render_bows.py. Each atlas has 3 x 2 panels with one shared alpha:
 *   light | gloss | pile      all materials: soft light; satin: sheen of the long floats; velvet: light caught by the pile
 *   ribs  | veil  | glow      grosgrain: light on the ribbed weave; organza: how dense the stacked layers are, and their light
 * A grey value g stands for top * (g / 255)^2 in linear light.
 * A panel shows the part BOX of the map (units of map space: 600 x 600, knot at 300, 250). Below them sits a small opaque
 * panel of the whole map: how much light the bow keeps from the paper it lies on.
 */
const MAP = 600; const BOX = { x: 104, y: 96, w: 416, h: 504 } as const;
const PANELS = { light: [0, 0, 1], gloss: [1, 0, 0.9], pile: [2, 0, 0.32], ribs: [0, 1, 1.1], veil: [1, 1, 1], glow: [2, 1, 1.2] } as const;
type Panel = keyof typeof PANELS;
const USES: Record<RibbonMaterial, readonly [Panel, Panel?]> = { satin: ['light', 'gloss'], velvet: ['light', 'pile'], grosgrain: ['ribs'], organza: ['glow', 'veil'] };

const SHADE: Record<RibbonMaterial, number> = { satin: 0.8, velvet: 0.85, grosgrain: 0.8, organza: 0.4 };

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
/** Linear light (0 to 2) to a screen value, with a soft shoulder so that highlights never clip. */
const STEPS = 2048;
let screen: Uint8ClampedArray | undefined;
function screenTable() {
  if (screen) return screen;
  screen = new Uint8ClampedArray(STEPS * 2 + 1);
  for (let i = 0; i <= STEPS * 2; i++) {
    const x = i / STEPS; const v = x < 0.68 ? x : 0.68 + 0.32 * (1 - Math.exp(-(x - 0.68) / 0.32));
    screen[i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  }
  return screen;
}

/** Colours the light maps of a bow for one material. Returns the whole map space as a canvas, knot at (300, 250) of 600. */
export function paintRibbon(img: HTMLImageElement, hex: string, material: RibbonMaterial) {
  const w = Math.round(img.naturalWidth / 3);
  return assemble(paint(img, w, Math.round((w * BOX.h) / BOX.w), hex, material));
}

/** The ribbon round the waist of the bouquet: a picture of its own, stretched to the width of the paper. It covers STRAP in map space. */
export const STRAP = { x: 246, y: 222, w: 108, h: 60, /** Where the ribbon lies in the picture. */ left: 246, right: 353 } as const;
export const paintStrap = (img: HTMLImageElement, hex: string, material: RibbonMaterial) => paint(img, Math.round(img.naturalWidth / 3), Math.round(img.naturalHeight / 2), hex, material);

function paint(img: HTMLImageElement, w: number, h: number, hex: string, material: RibbonMaterial) {
  const c = makeCanvas(w, h); const x = ctx2d(c, true);
  const read = (p: Panel) => {
    x.clearRect(0, 0, w, h); x.drawImage(img, PANELS[p][0] * w, PANELS[p][1] * h, w, h, 0, 0, w, h);
    return x.getImageData(0, 0, w, h);
  };
  const [first, second] = USES[material];
  const one = read(first); const a = one.data; const b = second ? read(second).data : a;

  // White satin needs room above it for its shine.
  const white = material === 'satin' && Math.min(...rgb(hex)) > 235 ? 0.84 : 1; const base = rgb(hex).map((v) => linear(v / 255) * white); const top = Math.max(...base, 1e-4); const low = Math.min(...base);
  const out = screenTable();
  // One table per colour channel and panel turns the sums below into look-ups. Light that bounces inside the folds
  // takes on the colour of the cloth: shadows of a pale ribbon stay warm and light, those of a dark one stay deep.
  const lit = base.map((k) => new Float32Array(256).map((_, g) => {
    const v = PANELS[first][2] * (g / 255) ** 2;
    if (material === 'organza') return ((Math.pow(k, 0.92) * 0.93 + 0.045 * top) * v * STEPS) / 0.68;
    const d = v / (material === 'grosgrain' ? 0.7 : 0.74); const e = d / (1 - k * (material === 'satin' ? 0.74 : 0.62) * Math.min(1, Math.max(0, 1 - d)));
    return k * STEPS * (material === 'satin' ? (0.6 + 0.22 * low) * e : material === 'velvet' ? (0.26 + 0.5 * top) * Math.pow(e, 1.6 - 0.45 * top) : 0.93 * e);
  }));
  const sheen = base.map((k) => new Float32Array(256).map((_, g) => {
    const v = second ? PANELS[second][2] * (g / 255) ** 2 : 0;
    if (material === 'satin') return v * STEPS * ((0.5 + 0.12 * top) * (k / Math.pow(top, 0.62) + Math.pow(k, 0.62)) + 0.055 * Math.pow(top, 0.3));
    return material === 'velvet' ? v * STEPS * (((5.2 * k) / Math.pow(top + 0.02, 0.4)) * (1 - 0.45 * top) + 0.08 * Math.sqrt(top)) : 0;
  }));
  const [r0, g0, b0] = lit as [Float32Array, Float32Array, Float32Array]; const [r1, g1, b1] = sheen as [Float32Array, Float32Array, Float32Array];
  const sheer = material === 'organza'; const max = STEPS * 2;
  for (let i = 0; i < a.length; i += 4) {
    const alpha = a[i + 3]!;
    if (!alpha) continue;
    const p = a[i]!; const q = b[i]!;
    a[i] = out[Math.min(max, (r0[p]! + r1[q]!) | 0)]!;
    a[i + 1] = out[Math.min(max, (g0[p]! + g1[q]!) | 0)]!;
    a[i + 2] = out[Math.min(max, (b0[p]! + b1[q]!) | 0)]!;
    if (sheer) a[i + 3] = alpha * (q / 255) * (q / 255);
  }
  x.putImageData(one, 0, 0);
  return c;
}

/** Puts the finished bow at its place in map space. */
function assemble(bow: HTMLCanvasElement) {
  const k = bow.width / BOX.w; const c = makeCanvas(MAP * k, MAP * k);
  ctx2d(c).drawImage(bow, BOX.x * k, BOX.y * k); free(bow);
  return c;
}

/** The soft shade a bow throws on the paper it lies on, in map space. Drawn apart from the bow, so that it only falls on the bouquet. */
export function paintRibbonShade(img: HTMLImageElement, material: RibbonMaterial, [r, g, b]: readonly [number, number, number]) {
  const w = Math.round(img.naturalWidth / 3); const top = 2 * Math.round((w * BOX.h) / BOX.w); const n = img.naturalHeight - top;
  if (n <= 8) return undefined;
  const c = makeCanvas(n, n); const x = ctx2d(c, true); x.drawImage(img, 0, top, n, n, 0, 0, n, n);
  const px = x.getImageData(0, 0, n, n); const d = px.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]! * SHADE[material]; d[i] = r; d[i + 1] = g; d[i + 2] = b; }
  x.putImageData(px, 0, 0);
  return c;
}
