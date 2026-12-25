import type { WrapStyle } from '../types';
import { ctx2d, makeCanvas, rgb } from './canvas';

/** Linear light to an sRGB byte, with a soft shoulder so bright paper never clips to plastic white. */
const TONE = 2047; const TOP = 1.8;
const tone = new Uint8Array(TONE + 1);
for (let i = 0; i <= TONE; i++) {
  const c = (i / TONE) * TOP;
  tone[i] = Math.round(255 * Math.pow(c > 0.72 ? 0.72 + 0.28 * Math.tanh((c - 0.72) / 0.28) : c, 1 / 2.2));
}
const table = (f: (v: number) => number) => Float32Array.from({ length: 256 }, (_, i) => f(i / 255) * (TONE / TOP));

/**
 * Colours a light map from tools/render_wraps.py. Square panels side by side, all with the same alpha:
 * light on the sheet, gloss and, for some styles, a third one (classic: the satin trim line, clear: how dense
 * the film is, fabric and layered: light shining through the sheet).
 * Works in linear light, so the colour behaves like pigment: shadows turn deeper and more saturated, and
 * pale paper throws warm light back into its own folds.
 */
export function paintPaper(img: HTMLImageElement, hex: string, style: WrapStyle, exposure = 1) {
  const h = img.naturalHeight; const panels = Math.round(img.naturalWidth / h); const n = h * h;
  const read = makeCanvas(h, h); const x = ctx2d(read, true);
  const panel = (i: number) => {
    x.clearRect(0, 0, h, h); x.drawImage(img, -i * h, 0);
    return x.getImageData(0, 0, h, h);
  };
  const out = panel(0); const o = out.data; const gloss = panel(1).data; const third = panels > 2 ? panel(2).data : undefined;

  const base = rgb(hex).map((v) => Math.pow(v / 255, 2.2)); const top = Math.max(...base);
  const hue = base.map((v) => v / top); const least = Math.min(...hue);
  // How strongly each colour channel fades in the shade. Pale paper also keeps a little more red than blue there.
  const deep = hue.map((c, k) => 0.14 + 2.4 * least ** 3 + ([0, 0.03, 0.085][k]! * 2.2 * top * least) / Math.max(-Math.log(c), 1e-3));
  const light = (v: number) => v * v * 1.5 * exposure;

  if (style === 'clear' && third) {
    // Tinted film shows where it is dense, turns edge-on or catches the light. Pale tints are laid on more strongly, or nobody could tell them apart.
    const rich = 0.45 + 1.4 * least * Math.min(1, top * 1.6); const dense = 1.15 + 1.1 * (1 - least);
    const film = hue.map((c) => table((v) => Math.pow(c, rich) * Math.pow(top, 0.35) * (0.35 + 0.65 * Math.min(light(v), 1.2))));
    for (let p = 0; p < n * 4; p += 4) {
      const a = o[p + 3]!; if (!a) continue;
      const t = 1 - (1 - third[p]! / 255) ** dense; const g = gloss[p]! / 255; const w = 0.42 * Math.tanh(g * g * 1.5); const al = t + w * (1 - t); const d = o[p]!;
      if (al < 0.002) { o[p + 3] = 0; continue; }
      const kb = (t * (1 - w)) / al; const kw = (w / al) * (TONE / TOP);
      o[p] = tone[Math.min(TONE, film[0]![d]! * kb + kw) | 0]!; o[p + 1] = tone[Math.min(TONE, film[1]![d]! * kb + kw) | 0]!; o[p + 2] = tone[Math.min(TONE, film[2]![d]! * kb + kw) | 0]!;
      o[p + 3] = a * al;
    }
  } else {
    const shade = (v: number) => Math.max(0, 1 - light(v));
    const lit = base.map((b, k) => table((v) => b * Math.pow(hue[k]!, deep[k]! * shade(v)) * light(v) + b * b * Math.sqrt(hue[k]!) * 0.32 * shade(v)));
    const sheen = hue.map((c) => table((v) => v * v * (style === 'classic' ? 0.07 : 0.05) * (0.35 + 0.65 * c)));
    // The trim is champagne on dark paper and a deeper tone of the paper itself on pale ones.
    const trim = style === 'classic' && third ? (top < 0.4 ? [0.62, 0.43, 0.27] : [base[0]! * 0.74, base[1]! * 0.6, base[2]! * 0.46]) : undefined;
    const satin = trim?.map((c) => table((v) => c * light(v))); const satinGloss = trim?.map((c) => table((v) => c * v * v * 0.5));
    const glow = base.map((b, k) => table((v) => b * Math.pow(hue[k]!, 0.6) * light(v)));
    for (let p = 0; p < n * 4; p += 4) {
      if (!o[p + 3]) continue;
      const d = o[p]!; const g = gloss[p]!; const t = third ? third[p]! : 0;
      let r = lit[0]![d]! + sheen[0]![g]!; let e = lit[1]![d]! + sheen[1]![g]!; let b = lit[2]![d]! + sheen[2]![g]!;
      if (t > 2) {
        if (satin && satinGloss) {
          const k = (t / 255) * 0.8; const j = 1 - k;
          r = r * j + k * (satin[0]![d]! + satinGloss[0]![g]!); e = e * j + k * (satin[1]![d]! + satinGloss[1]![g]!); b = b * j + k * (satin[2]![d]! + satinGloss[2]![g]!);
        } else { r += glow[0]![t]!; e += glow[1]![t]!; b += glow[2]![t]!; }
      }
      o[p] = tone[r < TONE ? r | 0 : TONE]!; o[p + 1] = tone[e < TONE ? e | 0 : TONE]!; o[p + 2] = tone[b < TONE ? b | 0 : TONE]!;
    }
  }
  x.putImageData(out, 0, 0);
  return read;
}
