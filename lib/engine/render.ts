import { backgroundHex, cardHex, ribbonHex, wrapHex } from '../catalog';
import type { Background, Design, Item } from '../types';
import { besidePaper, TIE, WORLD } from './arrange';
import { assetOf, assetsFor, bowShadow, bowSprite, bowSrc, ctx2d, free, insideOf, loadImage, makeCanvas, shadeFor, smallSrc, spriteFor, STEMS_SRC, stemSheet, STRAP_SRC, strapSprite, waistOf, wrapShadow, wrapSprite, wrapSrc, type AssetInfo, type Sprite, type WrapPart } from './images';
import { rgb } from './canvas';
import { STRAP } from './ribbon';

type Ctx = CanvasRenderingContext2D;

/** 'small' uses light 440px photos for the studio, 'full' uses the originals for export. */
export type Quality = 'small' | 'full';
export interface CardFonts { serif: string; script: string; scriptAr: string; modern: string }

/** Broad leaves that every bloom brings along, so no bare stems show between flowers. */
const bedLeaves = () => { const all = assetsFor('decor-leaves'); const broad = all.filter((a) => /leaves-[bce]$/.test(a.key ?? '')); // these letters are broad leaves; add a new photo's letter only when it is one, too
  return broad.length ? broad : all; };
/** A number for every item that stays the same when others come and go: its leaves and its stem depend on it. */
function numbersOf(items: Item[]) {
  const twins = new Map<string, number>();
  return new Map(items.map((i) => {
    const key = `${i.ref}${i.color}${i.variant}`; const n = twins.get(key) ?? 0; twins.set(key, n + 1);
    let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 997; return [i, h + n * 5] as const;
  }));
}
function bedOf(i: Item, n: number, side: number) {
  const list = bedLeaves();
  if (!list.length || i.kind !== 'flower' || i.ref === 'gypsophila') return undefined; // sprays have their own green
  const h = Math.abs(Math.sin((n + 1) * 12.9898 + side * 78.233 + i.variant * 3.7) * 43758.5453) % 1;
  return { a: list[Math.floor(h * 97) % list.length]!, h };
}

export function designSources(d: Design, q: Quality): string[] {
  const s = new Set<string>();
  const add = (a?: { src: string }) => { if (a) s.add(q === 'full' ? a.src : smallSrc(a.src)); };
  for (const i of d.items) add(assetOf(i));
  if (d.items.length) for (const a of bedLeaves()) add(a);
  for (const p of ['back', 'front', 'skirt'] as const) s.add(wrapSrc(d.wrap.style, p));
  s.add(STRAP_SRC); if (d.items.length) s.add(STEMS_SRC); if (d.ribbon.on) s.add(bowSrc(d.ribbon.style));
  return [...s];
}

/** Resolves when everything the design needs is decoded. Missing images are reported, not fatal. */
export async function loadDesign(d: Design, q: Quality): Promise<string[]> {
  const r = await Promise.allSettled(designSources(d, q).map(loadImage));
  return r.flatMap((x) => (x.status === 'rejected' ? [String(x.reason)] : []));
}

function spriteOfAsset(a: AssetInfo, q: Quality): Sprite | undefined {
  // Fall back to the other size when only that one is loaded.
  const [first, second] = q === 'full' ? [a.src, smallSrc(a.src)] : [smallSrc(a.src), a.src];
  return spriteFor(first, a) ?? spriteFor(second, a);
}
export function spriteOf(i: Item, q: Quality): Sprite | undefined { const a = assetOf(i); return a && spriteOfAsset(a, q); }

export const heightOf = (i: Item) => { const a = assetOf(i); return a ? (i.size * a.h) / a.w : i.size; };

function applyItem(ctx: Ctx, i: Item) {
  ctx.translate(i.x, i.y);
  if (i.tilt) { ctx.rotate(i.tiltDir); ctx.scale(1 - i.tilt, 1); ctx.rotate(-i.tiltDir); }
  ctx.rotate(i.rot);
  if (i.flip) ctx.scale(-1, 1);
}

/** Direction towards the light, in world space: one large window up and to the left. */
const LIGHT = { x: -0.6, y: -0.8 } as const;

/** Paints one picture with its contact shadow and the scene's light. The layer holds only the bouquet, so shadows never reach the background. */
function drawItem(ctx: Ctx, i: Item, q: Quality, dim: number, lift = 1) {
  const s = spriteOf(i, q);
  if (!s) return;
  const w = i.size; const h = (w * s.info.h) / s.info.w; const k = w / s.aw;
  const airy = i.kind === 'decor' && (i.ref === 'gypsophila' || i.ref === 'pearls' || i.ref === 'filler');
  const leafy = i.kind === 'decor' && (i.ref === 'greenery' || i.ref === 'leaves');
  const body = Math.min(w, h);
  // Dark petals are already deep in tone, so they take less shade and keep their detail. White ones pass light on and stay luminous.
  const deep = Math.min(1, 0.42 + s.bright * 1.25) * (1 - Math.min(0.58, Math.max(0, s.bright - 0.6) * 2.3));
  ctx.save();
  // What lies below receives a soft shadow, down and to the right in world space whatever the rotation.
  ctx.globalCompositeOperation = 'source-atop';
  const cast = (dx: number, dy: number, grow: number, alpha: number) => {
    ctx.save(); ctx.translate(body * dx, body * dy); applyItem(ctx, i); ctx.globalAlpha = alpha;
    ctx.drawImage(s.shadow, (-w / 2 - s.pad * k) * grow, (-h / 2 - s.pad * k) * grow, s.shadow.width * k * grow, s.shadow.height * k * grow);
    ctx.restore();
  };
  const strength = (airy ? 0.3 : leafy ? 0.55 : 1) * lift;
  cast(0.05, 0.085, 1.02, 0.62 * strength);
  if (!airy) cast(0.012, 0.02, 1.0, 0.34 * strength);
  ctx.globalCompositeOperation = 'source-over';
  applyItem(ctx, i);
  ctx.drawImage(s.img, -w / 2, -h / 2, w, h);
  ctx.globalCompositeOperation = 'source-atop';
  // Light and shade in the picture's own turned space.
  const c = Math.cos(i.rot); const sn = Math.sin(i.rot); let lx = LIGHT.x * c + LIGHT.y * sn; const ly = -LIGHT.x * sn + LIGHT.y * c; if (i.flip) lx = -lx;
  ctx.globalAlpha = (airy ? 0.45 : leafy ? 0.7 : 0.82) * deep;
  ctx.drawImage(shadeFor(s, Math.atan2(ly, lx)), -w / 2, -h / 2, w, h);
  if (dim > 0.01) { ctx.globalAlpha = Math.min(0.85, dim * deep); ctx.drawImage(s.shade, -w / 2, -h / 2, w, h); }
  ctx.restore();
}

/** The sheet of stems: how many, the size of one field, how thick the stem in it is, and where its cut end lies. */
const STEM = { n: 8, w: 72, h: 1080, body: 35, end: 0.93, soft: [[2, 0.08], [1.6, 0.14], [1.3, 0.2], [1, 0.26], [0.7, 0.3]] } as const;
/** One stem of the sheet, w units thick, hanging from its upper to its lower end. A bent one is laid down in short pieces. */
function stem(ctx: Ctx, which: number, x0: number, y0: number, x1: number, y1: number, w: number, bend = 0, pieces = 1) {
  const img = stemSheet(); if (!img) return;
  const at = ((which % STEM.n) + STEM.n) % STEM.n; const wide = (w * STEM.w) / STEM.body; const cut = pieces === 1;
  const mx = (x0 + x1) / 2 + bend; const my = (y0 + y1) / 2 + Math.abs(bend) * 0.4;
  const on = (t: number) => [(1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * my + t * t * y1] as const;
  const lay = (field: number, dx: number, dy: number) => {
    for (let n = 0; n < pieces; n++) {
      const [ax, ay] = on(n / pieces); const [bx, by] = on((n + 1) / pieces); const long = Math.hypot(bx - ax, by - ay);
      const top = cut ? 0 : 20 + (n / pieces) * 940; const rows = cut ? STEM.h : 940 / pieces; const tall = cut ? long / STEM.end : long;
      ctx.save(); ctx.translate(ax + dx, ay + dy); ctx.rotate(Math.atan2(ax - bx, by - ay));
      ctx.drawImage(img, field * STEM.w, top, STEM.w, Math.min(rows + (cut ? 0 : 12), STEM.h - top), -wide / 2, 0, wide, cut ? tall : (tall * Math.min(rows + 12, STEM.h - top)) / rows); ctx.restore();
    }
  };
  // Its shadow falls on what lies behind it. That of a bent stem is drawn in long strokes, which have no seams.
  ctx.globalCompositeOperation = 'source-atop';
  if (cut) { ctx.globalAlpha = 0.7; lay(at + STEM.n, w * 0.3, w * 0.2); }
  else { ctx.save(); ctx.translate(w * 0.3, w * 0.2); ctx.strokeStyle = '#0d0d0d'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); for (const [wide, dark] of STEM.soft) { ctx.lineWidth = w * wide; ctx.globalAlpha = dark; ctx.stroke(); } ctx.restore(); }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; lay(at, 0, 0);
}
/** The stem of a sprig goes on where its picture ends, down to the tie: hair-thin ones as a line in their own colour that leaves in the same direction, others as a photographed stem. */
function runner(ctx: Ctx, i: Item, which: number, q: Quality, x1: number, y1: number) {
  const s = spriteOf(i, q); if (!s) return; const { foot } = s; const h = (i.size * s.info.h) / s.info.w; const c = Math.cos(i.rot); const n = Math.sin(i.rot); const u = (i.flip ? -1 : 1) * foot.x * i.size;
  const x0 = i.x + u * c - foot.y * h * n; const y0 = i.y + u * n + foot.y * h * c; if (y0 > y1 - 20) return;
  const wide = foot.wide * i.size; if (wide > 1.8) { stem(ctx, which, x0, y0, x1, y1, Math.min(3.6, wide), (x0 - x1) * -0.13, q === 'full' ? 22 : 10); return; }
  const down = 0.42 * Math.max(0, (x0 - x1) * n + (y1 - y0) * c);
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = foot.tone; ctx.lineWidth = Math.max(1, wide);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 - n * down, y0 + c * down, x1, y1); ctx.stroke(); ctx.restore();
}

/** Sprigs whose picture ends in a thin stem of its own. */
const SPRIGS = new Set(['gypsophila', 'greenery', 'leaves', 'filler']);
/** Points round the edge of a leaf: along it from its middle, and across it, as shares of its length and width. */
const LEAF_EDGE = [[0.5, 0], [0.4, 0.2], [0.4, -0.2], [0.28, 0.48], [0.28, -0.48], [0.04, 0.48], [0.04, -0.48], [-0.2, 0.44], [-0.2, -0.44], [-0.42, 0.2], [-0.42, -0.2]] as const;

/** Colour of the shade on paper or ribbon. Pale material throws warm light back into its own shadows, white the least of it; dark material swallows it. */
function shadeOn(hex: string): readonly [number, number, number] {
  const [r, g, b] = rgb(hex); if (r * 0.3 + g * 0.59 + b * 0.11 <= 128) return [18, 5, 9];
  return b / r > 0.96 ? [80, 70, 63] : b / r > 0.88 ? [80, 54, 34] : [62, 27, 11];
}
/** Shade on a ribbon: its own colour, deeper and richer. */
function shadeIn(hex: string): readonly [number, number, number] {
  const c = rgb(hex).map((v) => (v / 255) ** 3); if (c[0]! * 0.3 + c[1]! * 0.59 + c[2]! * 0.11 < 0.12) return [18, 5, 9];
  const top = Math.max(...c) / 86; return [c[0]! / top, c[1]! / top, c[2]! / top].map(Math.round) as [number, number, number];
}
const paperOf = (d: Design) => (d.wrap.style === 'clear' ? '#000000' : wrapHex[d.wrap.color]);

/** The broad leaves one bloom brings along, with their size, place and turn. n: the number of the bloom. */
function leavesOf(d: Design, i: Item, n: number) {
  const k = d.wrapScale; const out: { a: AssetInfo; h0: number; w: number; h: number; x: number; y: number; rot: number }[] = [];
  for (let side = 0; side < (d.shape === 'minimalist' ? 1 : 2); side++) {
    const b = bedOf(i, n, side); if (!b) continue;
    const away = Math.atan2(i.x - TIE.x, TIE.y - 380 * k - i.y); const turned = away + (side ? 1 : -1) * (0.55 + b.h * 0.9); const long = i.over ? i.size * 0.95 : Math.max(i.size * 1.02, 96 * k);
    const w = Math.min((long * b.a.w) / b.a.h, long * 0.8); const h = (w * b.a.h) / b.a.w; const at = i.size * 0.32;
    // A leaf inside the paper turns upwards when its tip would come out underneath the rim.
    const shows = (r: number) => LEAF_EDGE.some(([t, u]) => { const q = at + h * t; const x = i.x + Math.sin(r) * q + Math.cos(r) * w * u; return besidePaper(TIE.x + (x - TIE.x) * 1.07, i.y - Math.cos(r) * q + Math.sin(r) * w * u, k); });
    const rot = i.over ? turned : [turned, turned * 0.6, turned * 0.25, -turned * 0.3].find((r) => !shows(r)); if (rot === undefined) continue;
    out.push({ a: b.a, h0: b.h, w, h, rot, x: i.x + Math.sin(rot) * at, y: i.y - Math.cos(rot) * at });
  }
  return out;
}

/** Draws everything that belongs to the bouquet onto an empty layer, in world units. */
function paintBouquet(ctx: Ctx, d: Design, q: Quality) {
  const k = d.wrapScale; const box = [TIE.x - 500 * k, TIE.y - 700 * k, 1000 * k, 1000 * k] as const;
  const part = (p: WrapPart) => { const s = wrapSprite(d.wrap.style, p, d.wrap.color); if (s) ctx.drawImage(s, ...box); };
  const atop = (paint: () => void) => { ctx.save(); ctx.globalCompositeOperation = 'source-atop'; paint(); ctx.restore(); };
  const soft = (p: WrapPart, dx: number, dy: number, alpha: number) => {
    const s = wrapShadow(d.wrap.style, p, shadeOn(paperOf(d)));
    if (s) atop(() => { ctx.globalAlpha = alpha; const pad = (s.width - 250) / 2 / 250; ctx.drawImage(s, box[0] + (dx - 1000 * pad) * k, box[1] + (dy - 1000 * pad) * k, 1000 * k * (1 + 2 * pad), 1000 * k * (1 + 2 * pad)); });
  };
  const sheer = d.wrap.style === 'clear'; const numbers = numbersOf(d.items);
  const inside = d.items.filter((i) => !i.over); const above = d.items.filter((i) => i.over);
  const stems = d.items.filter((i) => i.kind === 'flower' || i.ref === 'gypsophila').length;

  // Cut stems below the tie, seen under the flared paper. Longer ones lie further back.
  const cut = d.items.length ? Math.min(21, stems <= 6 ? Math.max(1, stems) : Math.round(stems * 1.15)) : 0; const fan = Math.min(158, 30 * cut); const neck = Math.min(40, 10 * cut);
  const rows = Array.from({ length: cut }, (_, i) => { const t = cut === 1 ? 0 : i / (cut - 1) - 0.5; const j = Math.sin(i * 12.99); return { t, j, y: 206 + Math.sin(i * 7.7) * 17 + (0.25 - t * t) * 20 }; }).sort((p, r) => Math.sin(p.j * 91) - Math.sin(r.j * 91));
  rows.forEach(({ t, j, y }, n) => stem(ctx, n * 3 + 1, TIE.x + t * neck * k, TIE.y, TIE.x + (t * fan + j * 9) * k, TIE.y + y * k, (8.4 + j * 1.6) * k));
  if (!sheer) { soft('skirt', 2, 5, 0.62); soft('skirt', 4, 14, 0.24); }

  part('back');
  // Inside the paper it gets darker towards the stems; an empty paper is open to the light.
  const deepen = (share: number) => { const room = insideOf(d.wrap.style); if (!sheer && room) atop(() => {
    ctx.translate(box[0], box[1]); ctx.scale(k, k);
    const g = ctx.createRadialGradient(500, 500, 20, 500, 370, 380); const deep = share * Math.min(1, 0.42 + d.items.length * 0.07); const c = shadeOn(paperOf(d));
    g.addColorStop(0, `rgba(${c},${0.82 * deep})`); g.addColorStop(0.5, `rgba(${c},${0.5 * deep})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fill(room);
  }); };
  deepen(0.62);
  d.items.forEach((i) => {
    if (i.over && i.y > TIE.y - 220 * k) return;
    const n = numbers.get(i)!; const at = TIE.x + (i.x - TIE.x) * 0.075;
    if (SPRIGS.has(i.ref)) runner(ctx, i, n * 5 + 2, q, at, TIE.y - 2);
    else if (i.kind === 'flower') stem(ctx, n * 5 + 2, i.x, i.y, at, TIE.y - 2, (i.ref === 'daisy' ? 3.2 : 7) * (0.6 + 0.4 * k), (i.x - TIE.x) * -0.13, q === 'full' ? 22 : 10);
  });
  deepen(0.62);

  const leaves = (list: Item[], dim: number) => list.forEach((i) => {
    for (const b of leavesOf(d, i, numbers.get(i)!)) {
      const s = spriteOfAsset(b.a, q); if (!s) continue; const { w, h } = b;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); if (b.h0 > 0.5) ctx.scale(-1, 1);
      ctx.drawImage(s.img, -w / 2, -h / 2, w, h); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = dim + b.h0 * 0.12; ctx.drawImage(s.shade, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  });
  leaves(inside, 0.4);

  // Blooms near the rim lie deeper, so they receive less light than the crown.
  const total = Math.max(1, inside.length);
  inside.forEach((i, n) => drawItem(ctx, i, q, 0.26 * Math.pow(1 - (n + 1) / total, 1.3)));
  // One light over the whole dome, then the shade that gathers where flowers meet the paper.
  atop(() => {
    const g = ctx.createLinearGradient(TIE.x - 250 * k, TIE.y - 690 * k, TIE.x + 260 * k, TIE.y - 200 * k);
    g.addColorStop(0, 'rgba(255,240,222,.13)'); g.addColorStop(0.42, 'rgba(255,240,222,0)'); g.addColorStop(0.55, 'rgba(44,16,14,0)'); g.addColorStop(1, 'rgba(44,16,14,.14)');
    ctx.fillStyle = g; ctx.fillRect(-60, -60, WORLD.w + 120, TIE.y + 60);
  });
  // Pale paper throws light back between the flowers.
  const veil = shadeOn(paperOf(d))[0] > 40 ? 0.5 : 0.86;
  soft('front', 0, 0, sheer ? 0.12 : 0.56 * veil); soft('front', 4, -14, sheer ? 0 : 0.22 * veil);

  part('skirt'); part('front');
  leaves(above, 0.2);
  for (const i of above) drawItem(ctx, i, q, 0, 1.15);
  drawBow(ctx, d);
}

let layer: HTMLCanvasElement | undefined; let mask: HTMLCanvasElement | undefined; let haze: HTMLCanvasElement | undefined; let band: HTMLCanvasElement | undefined;
/** Gives the memory of the drawing layers back, for example after a large picture was made. */
export const freeLayers = () => free(layer, mask, haze, band);
/** Reuses one canvas between frames. */
function sized(c: HTMLCanvasElement | undefined, w: number, h: number) { const r = c ?? makeCanvas(w, h); if (r.width !== w || r.height !== h) { r.width = w; r.height = h; } return r; }

/** Draws the bouquet in world units, without background or card. It lies on its background, so it throws one soft shadow. detail: below 1 the picture is coarser and quicker to draw, for bouquets in motion. */
export function drawBouquet(out: Ctx, d: Design, q: Quality, shadow = true, detail = 1) {
  const { width: w, height: h } = out.canvas; const m = out.getTransform(); const lw = Math.max(1, Math.round(w * detail)); const lh = Math.max(1, Math.round(h * detail));
  layer = sized(layer, lw, lh); const c = ctx2d(layer);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, lw, lh);
  c.setTransform(m.a * detail, m.b * detail, m.c * detail, m.d * detail, m.e * detail, m.f * detail); c.imageSmoothingQuality = detail < 1 ? 'low' : 'high';
  paintBouquet(c, d, q);
  out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
  if (shadow) {
    const px = Math.hypot(m.a, m.b); const f = 260 / Math.max(w, h); const sw = Math.max(1, Math.round(w * f)); const sh = Math.max(1, Math.round(h * f));
    // The shadow falls to the lower right. Some room around it keeps its own edge out of the picture.
    const room = Math.ceil(44 * px * f) + 2; const mw = sw + room * 2; const mh = sh + room * 2; const ux = w / sw; const uy = h / sh;
    mask = sized(mask, mw, mh); const a = ctx2d(mask); a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, mw, mh);
    a.drawImage(layer, room, room, sw, sh); a.globalCompositeOperation = 'source-in'; a.fillStyle = '#1c070d'; a.fillRect(0, 0, mw, mh);
    haze = sized(haze, mw, mh); const b = ctx2d(haze);
    for (const [blur, dx, dy, alpha] of [[46, 26, 40, 0.34], [11, 6, 10, 0.34]] as const) {
      b.setTransform(1, 0, 0, 1, 0, 0); b.shadowColor = 'transparent'; b.clearRect(0, 0, mw, mh);
      b.shadowColor = '#1c070d'; b.shadowBlur = blur * px * f * 1.6; b.shadowOffsetX = mw * 2; b.drawImage(mask, -mw * 2, 0);
      out.globalAlpha = alpha; out.drawImage(haze, dx * px - room * ux, dy * px - room * uy, mw * ux, mh * uy);
    }
  }
  out.globalAlpha = 1; out.drawImage(layer, 0, 0, w, h); out.restore();
}

export function bowBox(d: Design) {
  const k = d.wrapScale; const s = 520 * d.ribbon.size * (0.55 + 0.45 * k);
  const at = { center: [0, 0], left: [-34, -2], right: [34, -2], low: [0, 30] }[d.ribbon.placement] as [number, number];
  return { x: TIE.x + at[0] * k - s / 2, y: TIE.y + at[1] * k - s * (250 / 600), s, rot: d.ribbon.placement === 'left' ? -0.2 : d.ribbon.placement === 'right' ? 0.2 : 0 };
}

/** How wide the ribbon round the waist is, next to the ribbon of the bow. */
const STRAP_WIDTH = { classic: 0.88, double: 1, trailing: 0.8, band: 1.12 } as const;
/** One ribbon round the waist of the paper, h units wide and always as long as the waist needs, whatever the size of the bow. shade: paints on the ribbon alone, never on the paper beside it or behind it. */
function strap(ctx: Ctx, d: Design, hex: string, material: Design['ribbon']['material'], h: number, down: number, shade: (on: Ctx) => void) {
  const s = strapSprite(hex, material); if (!s) return;
  const k = d.wrapScale; const [l, r] = waistOf(d.wrap.style, 700 + Math.round(down)); const u = ((r - l + 3) * k) / (STRAP.right - STRAP.left);
  const x = TIE.x + (l - 501.5) * k - (STRAP.left - STRAP.x) * u; const y = TIE.y + down * k - h * 0.5; const w = STRAP.w * u;
  const m = ctx.getTransform(); const px = Math.hypot(m.a, m.b); const away = 6000;
  ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.shadowColor = `rgba(${shadeOn(paperOf(d))},.62)`; ctx.shadowBlur = Math.min(11 * k, h * 0.4) * px; ctx.shadowOffsetX = away; ctx.shadowOffsetY = Math.min(4 * k, h * 0.15) * px;
  ctx.drawImage(s, x - away / px, y, w, h); ctx.restore();
  band = sized(band, Math.ceil(w * px), Math.ceil(h * px)); const b = ctx2d(band); const [u1, v1] = [band.width / w, band.height / h];
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, band.width, band.height); b.setTransform(u1, 0, 0, v1, -x * u1, -y * v1); b.drawImage(s, x, y, w, h);
  shade(b); ctx.drawImage(band, x, y, w, h);
}

type Point = [number, number];
/** One piece of twisted cotton cord along a path: strands of short slanted strokes, light above and dark below. */
function rope(ctx: Ctx, at: (t: number) => Point, steps: number, wide: number, shade: string, down: number) {
  const tone = (f: number, a = 1) => `rgba(${Math.min(255, 205 * f)},${Math.min(255, 184 * f)},${Math.min(255, 153 * f)},${a})`;
  const pts = Array.from({ length: steps + 1 }, (_, i) => at(i / steps)); const path = new Path2D(); pts.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p)));
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.translate(down * 0.35, down); ctx.lineWidth = wide * 1.35; ctx.strokeStyle = shade; ctx.stroke(path); ctx.restore();
  ctx.lineWidth = wide; ctx.strokeStyle = tone(0.62); ctx.stroke(path);
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!; const [bx, by] = pts[i]!; run += Math.hypot(bx - ax, by - ay); if (run < wide * 0.62) continue; run = 0;
    const a = Math.atan2(by - ay, bx - ax); const c = Math.cos(a); const s = Math.sin(a); const on = (u: number, v: number): Point => [bx + (c * u - s * v) * wide, by + (s * u + c * v) * wide]; const j = Math.sin(i * 12.99) * 0.05;
    ctx.lineWidth = wide * 0.44; ctx.strokeStyle = tone(0.92 + j); ctx.beginPath(); ctx.moveTo(...on(-0.3, 0.27)); ctx.quadraticCurveTo(...on(0, 0), ...on(0.34, -0.27)); ctx.stroke();
    ctx.lineWidth = wide * 0.16; ctx.strokeStyle = tone(1.2 + j, 0.8); ctx.beginPath(); ctx.moveTo(...on(-0.02, -0.02)); ctx.lineTo(...on(0.26, -0.25)); ctx.stroke();
  }
  ctx.restore();
}
/** A cotton cord wound round the waist three times and knotted. */
function cord(ctx: Ctx, d: Design) {
  const k = d.wrapScale; const [l, r] = waistOf(d.wrap.style, 700); const x0 = TIE.x + (l - 502) * k; const x1 = TIE.x + (r - 498) * k; const w = 5.6 * k; const shade = `rgba(${shadeOn(paperOf(d))},.34)`; const kx = TIE.x + 13 * k; const ky = TIE.y + 3 * k;
  const turn = (y0: number, y1: number, sag: number) => (t: number): Point => [x0 + (x1 - x0) * t, TIE.y + (y0 + (y1 - y0) * t + sag * (1 - (2 * t - 1) ** 2)) * k];
  const end = (ex: number, ey: number, bow: number) => (t: number): Point => { const u = 1 - t; return [kx + (2 * u * t * bow + t * t * ex) * k, ky + (2 * u * t * ey * 0.4 + t * t * ey) * k]; };
  const lay = (at: (t: number) => Point, steps: number, wide: number) => rope(ctx, at, steps, w * wide, shade, 2.4 * k);
  lay(turn(-7.2, -4.6, 2.2), 150, 1); lay(turn(3.4, 6.2, 2.4), 150, 1); lay(turn(-1.4, 0.2, 2.4), 150, 1);
  lay(end(-15, 52, 6), 60, 0.94); lay(end(17, 44, 13), 60, 0.94);
  lay((t) => [kx + (10 * t - 5) * k, ky + (4.5 - 9 * t) * k], 14, 1.5); lay((t) => [kx + (11 * t - 5.5) * k, ky + (7.5 * t - 3) * k], 14, 1.25);
}

function drawBow(ctx: Ctx, d: Design) {
  const k = d.wrapScale;
  if (!d.ribbon.on) {
    cord(ctx, d); // the paper still needs something to hold it
    return;
  }
  const { style, material, placement } = d.ribbon; const hex = ribbonHex[d.ribbon.color];
  const b = bowBox(d); const cx = b.x + b.s / 2; const cy = b.y + b.s * (250 / 600);
  const place = (c: HTMLCanvasElement | undefined, mode: GlobalCompositeOperation, on = ctx) => {
    if (!c) return;
    on.save(); on.translate(cx, cy); on.rotate(b.rot); on.translate(-cx, -cy); on.globalCompositeOperation = mode; on.imageSmoothingQuality = 'high';
    on.drawImage(c, b.x, b.y, b.s, b.s); on.restore();
  };
  // The bow shades the paper first, then the ribbon round it.
  const wide = STRAP.h * STRAP_WIDTH[style] * (b.s / 600);
  place(bowShadow(style, material, shadeOn(paperOf(d))), 'source-atop');
  strap(ctx, d, hex, material, wide, placement === 'low' ? Math.min(14, (wide * 0.4) / k) : 0, (on) => place(bowShadow(style, material, shadeIn(hex)), 'source-atop', on));
  place(bowSprite(style, d.ribbon.color, material), 'source-over');
}

// ---------------------------------------------------------------------- card
export const CARD = { w: 250, h: 168 } as const;
const ARABIC = /[\u0600-\u06FF]/;

/** Visible characters: an emoji or a letter with its marks stays in one piece. */
const signs = (s: string) => ('Segmenter' in Intl ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (q) => q.segment) : Array.from(s));
/** The first letter decides which way a text runs, as with dir="auto". */
const runsLeft = (s: string) => { const c = s.match(/\p{L}/u)?.[0]; return c === undefined ? undefined : ARABIC.test(c); };
export interface Line { text: string; rtl: boolean }
/** Breaks a text into lines. Every paragraph runs in its own direction; one without letters follows the rest of the text (all). */
export function wrapLines(ctx: Ctx, text: string, max: number, all = runsLeft(text) ?? false): Line[] {
  const out: Line[] = [];
  for (const para of text.split('\n')) {
    const rtl = runsLeft(para) ?? all; const push = (s: string) => out.push({ text: s, rtl }); let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (ctx.measureText(t).width <= max || !line) line = t;
      else { push(line); line = word; }
      if (ctx.measureText(line).width <= max) continue;
      let rest = signs(line);
      while (rest.length > 1 && ctx.measureText(rest.join('')).width > max) {
        let n = rest.length - 1; while (n > 1 && ctx.measureText(rest.slice(0, n).join('')).width > max) n--;
        push(rest.slice(0, n).join('')); rest = rest.slice(n);
      }
      line = rest.join('');
    }
    push(line);
  }
  return out;
}

const fontOf = (card: Design['card'], size: number, fonts: CardFonts, rtl: boolean) => `${card.font === 'modern' ? 400 : 500} ${size}px ${rtl && card.font === 'script' ? fonts.scriptAr : fonts[card.font]}`;
interface Block { size: number; lines: Line[]; high: number; uneven: number }
const laid = new Map<string, Block>();
/** Sets the message as large as the card allows, in lines of about the same length, so that no word stands alone at the end. */
function layText(ctx: Ctx, text: string, card: Design['card'], fonts: CardFonts): Block {
  const { w, h } = CARD; const base = { serif: 25, script: 31, modern: 18 }[card.font]; const floral = card.style === 'floral'; const wide = w - 48;
  const key = [text, card.font, floral, fonts[card.font], ...[true, false].map((rtl) => document.fonts.check(fontOf(card, base, fonts, rtl), text))].join('|'); const hit = laid.get(key); if (hit) return hit;
  const arabic = ARABIC.test(text); const all = runsLeft(text) ?? false; const paras = text.split('\n').map((p) => ({ p, rtl: runsLeft(p) ?? all }));
  const at = (size: number): Block | undefined => {
    const high = size * (arabic ? 1.45 : card.font === 'script' ? 1.15 : 1.25); const width = (t: string, rtl: boolean) => { ctx.font = fontOf(card, size, fonts, rtl); return ctx.measureText(t).width; };
    const word = Math.max(...paras.flatMap(({ p, rtl }) => p.split(/\s+/).map((t) => width(t, rtl)))); let best: Block | undefined;
    for (let to = wide; to >= Math.min(word, wide); to -= 4) {
      const parts = paras.map(({ p, rtl }) => { ctx.font = fontOf(card, size, fonts, rtl); return wrapLines(ctx, p, to, all); }); const lines = parts.flat(); const long = parts.map((p) => p.map((l) => width(l.text, l.rtl)));
      if ((best && lines.length > best.lines.length) || lines.length * high > h - 40) break;
      // The sprigs in two corners of the card stay clear of the text.
      if (floral && !long.flat().every((q, i) => { const top = h / 2 + (i - lines.length / 2) * high + high * 0.14; return (w - q) / 2 / 76 + Math.min(top, h - top - high * 0.72) / 64 >= 1; })) continue;
      const uneven = Math.max(0, ...long.filter((p) => p.length > 1).map((p) => 1 - Math.min(...p) / Math.max(...p)));
      if (!best || uneven < best.uneven - 0.01) best = { size, lines, high, uneven };
    }
    return best;
  };
  let size = base; let best = at(size); while (!best && size > 7) best = at((size -= 0.5));
  best ??= { size, lines: wrapLines(ctx, text, wide), high: size * 1.25, uneven: 0 };
  // A short text looks better a little smaller than with a very uneven line.
  if (best.uneven > 0.5 && best.lines.length < 4) for (let s = best.size - 0.5; s > best.size * 0.8; s -= 0.5) { const next = at(s); if (next && next.lines.length < best.lines.length && next.uneven < best.uneven) { best = next; break; } }
  if (laid.size > 40) laid.clear(); laid.set(key, best); return best;
}

/** Smooth random values between -1 and 1 along a line, always the same ones. */
const wave = (at: number, seed: number) => { const v = (n: number) => { const q = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; }; const n = Math.floor(at); const f = at - n; return v(n) + (v(n + 1) - v(n)) * f * f * (3 - 2 * f); };
/** The feathery edge of handmade paper: long bends, small dents and fine fibres. */
const deckle = (at: number, side: number) => wave(at / 34, side) * 1.7 + wave(at / 9, side + 10) * 0.9 + wave(at / 2.6, side + 20) * 0.45;

/** The card in its own space, origin at the centre. Also used for the large preview. */
export function drawCard(ctx: Ctx, d: Pick<Design, 'card'>, fonts: CardFonts, placeholder = '') {
  const { card } = d; const c = cardHex[card.color]; const { w, h } = CARD;
  const path = new Path2D();
  if (card.style === 'deckled') {
    // Once around, corners a little rounded; every side bends in its own way.
    const edge = 2.6; const sides = [[w, 0, -1, 1], [h, 1, 1, 1], [w, 0, 1, -1], [h, 1, -1, -1]] as const;
    sides.forEach(([long, upright, out, way], side) => {
      for (let q = 6; q <= long - 6; q += 1.3) {
        const corner = Math.max(0, 1 - (Math.min(q, long - q) - 6) / 5) ** 2 * 1.4; const off = (upright ? w : h) / 2 - edge + deckle(q, side + 1) - corner; const along = (q - long / 2) * way;
        const x = upright ? out * off : along; const y = upright ? along : out * off; path.lineTo(x, y);
      }
    });
    path.closePath();
  } else path.rect(-w / 2, -h / 2, w, h);

  const m = ctx.getTransform(); const px = Math.hypot(m.a, m.b);
  ctx.save();
  ctx.shadowColor = 'rgba(16,3,7,.38)'; ctx.shadowBlur = 16 * px; ctx.shadowOffsetX = 3 * px; ctx.shadowOffsetY = 7 * px;
  ctx.fillStyle = c.paper; ctx.fill(path);
  ctx.restore();
  ctx.save();
  ctx.clip(path);
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(40,10,18,.08)');
  ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = c.ink; ctx.fillStyle = c.ink;
  if (card.style === 'bordered') {
    ctx.globalAlpha = 0.55; ctx.lineWidth = 0.9; ctx.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18);
    ctx.globalAlpha = 0.28; ctx.lineWidth = 0.6; ctx.strokeRect(-w / 2 + 12.5, -h / 2 + 12.5, w - 25, h - 25);
  }
  if (card.style === 'floral') {
    ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    for (const s of [1, -1]) {
      ctx.save(); ctx.scale(s, s); ctx.translate(-w / 2 + 8, -h / 2 + 8); ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(0, 46); ctx.quadraticCurveTo(4, 8, 58, 2); ctx.stroke();
      for (const [x, y, r] of [[4, 32, -1.9], [9, 20, -1.2], [18, 11.5, -0.9], [30, 6.5, -0.5], [44, 3.6, -0.2], [7, 26, 0.9], [15, 14, 0.9], [27, 7.5, 1.1], [40, 4.4, 1.2]] as const) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(5, -4.6, 11, 0); ctx.quadraticCurveTo(5, 3.4, 0, 0); ctx.globalAlpha = 0.5; ctx.fill(); ctx.restore();
      }
      ctx.restore();
    }
  }
  const text = card.text.trim() || placeholder;
  if (text) {
    ctx.globalAlpha = card.text.trim() ? 1 : 0.42; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const { size, lines, high } = layText(ctx, text, card, fonts);
    lines.forEach((l, i) => { ctx.font = fontOf(card, size, fonts, l.rtl); ctx.direction = l.rtl ? 'rtl' : 'ltr'; ctx.fillText(l.text, 0, (i - (lines.length - 1) / 2) * high + (l.rtl ? 1 : 0)); });
  }
  ctx.restore();
}

export const CARD_ROT = -0.075;
export function placeCard(ctx: Ctx, d: Design, fonts: CardFonts, placeholder?: string) {
  if (!d.card.on) return;
  ctx.save(); ctx.translate(d.card.x, d.card.y); ctx.rotate(CARD_ROT); drawCard(ctx, d, fonts, placeholder); ctx.restore();
}

/** How far down the bow's picture its tails reach. */
const BOW_END = { classic: 0.87, double: 0.88, trailing: 0.99, band: 0.78 } as const;
/** World rectangle that should be visible for this design. */
export function boundsOf(d: Design) {
  const k = d.wrapScale; const numbers = numbersOf(d.items);
  let l = TIE.x - 420 * k; let r = TIE.x + 420 * k; let t = TIE.y - 650 * k; let b = TIE.y + 236 * k;
  for (const i of d.items) { const q = Math.max(i.size, heightOf(i)) * 0.46; l = Math.min(l, i.x - q); r = Math.max(r, i.x + q); t = Math.min(t, i.y - q); b = Math.max(b, i.y + q);
    for (const f of leavesOf(d, i, numbers.get(i)!)) { const c = Math.abs(Math.cos(f.rot)); const n = Math.abs(Math.sin(f.rot)); const ex = (f.w * c + f.h * n) * 0.47; const ey = (f.h * c + f.w * n) * 0.47; l = Math.min(l, f.x - ex); r = Math.max(r, f.x + ex); t = Math.min(t, f.y - ey); b = Math.max(b, f.y + ey); } }
  if (d.ribbon.on) { const q = bowBox(d); b = Math.max(b, q.y + q.s * BOW_END[d.ribbon.style]); }
  if (d.card.on) { r = Math.max(r, d.card.x + CARD.w * 0.55); l = Math.min(l, d.card.x - CARD.w * 0.55); b = Math.max(b, d.card.y + CARD.h * 0.6); }
  return { l: Math.max(l, -40), r: Math.min(r, WORLD.w + 40), t: Math.max(t, -40), b: Math.min(b, WORLD.h + 160) };
}

// ---------------------------------------------------------------- background
let grain: HTMLCanvasElement | undefined;
function grainTile() {
  if (grain) return grain;
  grain = makeCanvas(160, 160); const x = ctx2d(grain); const im = x.createImageData(160, 160);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 7; }
  x.putImageData(im, 0, 0);
  return grain;
}

export function drawBackground(ctx: Ctx, bg: Background, w: number, h: number) {
  const [a, b] = backgroundHex[bg];
  const g = ctx.createRadialGradient(w * 0.42, h * 0.34, w * 0.05, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
  g.addColorStop(0, a); g.addColorStop(1, b);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const p = ctx.createPattern(grainTile(), 'repeat');
  if (p) { ctx.fillStyle = p; ctx.fillRect(0, 0, w, h); }
}

export const isDark = (b: Background) => b === 'burgundy' || b === 'black';

/** Topmost item under a world point, using the photo's own transparency. */
export function hitTest(d: Design, x: number, y: number, slop = 0): Item | undefined {
  const all = [...d.items.filter((i) => !i.over), ...d.items.filter((i) => i.over)];
  for (let n = all.length - 1; n >= 0; n--) {
    const i = all[n]!; const s = spriteOf(i, 'small');
    if (!s) continue;
    let dx = x - i.x; let dy = y - i.y;
    if (i.tilt) {
      const c = Math.cos(-i.tiltDir); const sn = Math.sin(-i.tiltDir);
      const u = (dx * c - dy * sn) / (1 - i.tilt); const v = dx * sn + dy * c;
      dx = u * c + v * sn; dy = -u * sn + v * c;
    }
    const c = Math.cos(-i.rot); const sn = Math.sin(-i.rot);
    let u = dx * c - dy * sn; const v = dx * sn + dy * c;
    if (i.flip) u = -u;
    const w = i.size; const h = (w * s.info.h) / s.info.w;
    if (Math.abs(u) > w / 2 + slop || Math.abs(v) > h / 2 + slop) continue;
    const ax = Math.min(s.aw - 1, Math.max(0, Math.round((u / w + 0.5) * s.aw)));
    const ay = Math.min(s.ah - 1, Math.max(0, Math.round((v / h + 0.5) * s.ah)));
    if (s.alpha[ay * s.aw + ax]! > 40) return i;
  }
  return undefined;
}
