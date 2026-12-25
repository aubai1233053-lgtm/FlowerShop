import { decor as decorInfo, flowerById, type Flower } from '../catalog';
import { DECOR_IDS, type ColorId, type DecorId, type Design, type FlowerId, type Item, type Shape } from '../types';
import { assetsFor, keyOf, type AssetInfo, type View } from './images';
import { mulberry32, uid } from './random';

/** World space: 1000 x 1250 units. The stems are tied at TIE. */
export const WORLD = { w: 1000, h: 1250 } as const;
export const TIE = { x: 500, y: 930 } as const;

interface ShapeSpec {
  /** Centre height above the tie, and half extents, at wrapScale 1. */
  cy: number; rx: number; ry: number;
  /** Minimum centre distance as a share of the two radii. Lower packs tighter. */
  gap: number;
  /** Random size variation. */
  vary: number;
  jitter: number;
  /** How far focal flowers may sit from the centre (0..1). */
  focal: number;
  /** Fullness: total bloom area to dome area. */
  fill: number;
  bloom: number;
  minScale: number; maxScale: number;
  /** How many of the lowest blooms spill over the paper's edge. */
  spill: number;
  /** Boundary multiplier for direction a (0 = right, PI/2 = down). */
  edge?: (a: number) => number;
  /** Where long sprigs gather: [direction, reach beyond the blooms, weight]. */
  reach: [number, number, number][];
}

const bump = (a: number, at: number, width: number) => {
  let d = Math.abs(a - at) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return Math.exp(-((d / width) ** 2));
};

const SPECS: Record<Shape, ShapeSpec> = {
  // A tight, even dome with a clean edge.
  round:      { cy: 452, rx: 282, ry: 250, gap: 0.74, vary: 0.05, jitter: 0.1, focal: 0.7, fill: 1.3, bloom: 1.04, minScale: 0.7, maxScale: 1.1, spill: 2, reach: [[-2.5, 0.07, 1], [-1.9, 0.09, 1], [-1.2, 0.08, 1], [-0.6, 0.07, 1], [-3.05, 0.08, 0.7], [-0.05, 0.08, 0.7]] },
  // Loose and leaning: a high left shoulder, airy sprays on both sides.
  romantic:   { cy: 460, rx: 322, ry: 250, gap: 0.72, vary: 0.18, jitter: 0.4, focal: 0.7, fill: 1.24, bloom: 1.1, minScale: 0.72, maxScale: 1.1, spill: 3, edge: (a) => 1 + 0.26 * bump(a, -2.2, 0.5) - 0.17 * bump(a, -1.15, 0.45) + 0.13 * bump(a, -0.3, 0.45), reach: [[-2.45, 0.5, 1.6], [-2.0, 0.42, 1.2], [-0.45, 0.46, 1.4], [-0.1, 0.3, 0.8], [2.9, 0.32, 0.9]] },
  // Picked in a meadow: tall, uneven, small flowers on top.
  wildflower: { cy: 492, rx: 282, ry: 300, gap: 0.82, vary: 0.2, jitter: 0.8, focal: 0.95, fill: 1.0, bloom: 0.98, minScale: 0.7, maxScale: 1.04, spill: 2, edge: (a) => 1 + 0.17 * Math.sin(a * 5 + 1) + 0.16 * bump(a, -1.9, 0.4), reach: [[-1.95, 0.5, 1.2], [-1.35, 0.4, 1], [-2.6, 0.42, 1], [-0.7, 0.46, 1], [-0.1, 0.28, 0.7], [3.0, 0.3, 0.7]] },
  // A few stems with room to breathe.
  minimalist: { cy: 470, rx: 205, ry: 240, gap: 0.86, vary: 0.05, jitter: 0.4, focal: 0.85, fill: 0.95, bloom: 1.1, minScale: 0.64, maxScale: 1.0, spill: 1, edge: (a) => 1 + 0.25 * bump(a, -1.1, 0.6), reach: [[-1.05, 0.5, 1.4], [-2.2, 0.34, 1], [-2.7, 0.2, 0.5]] },
  cascading:  { cy: 456, rx: 280, ry: 228, gap: 0.73, vary: 0.14, jitter: 0.3, focal: 0.6, fill: 1.2, bloom: 1.04, minScale: 0.74, maxScale: 1.05, spill: 2, edge: (a) => 1 + 0.1 * bump(a, -2.4, 0.6) + 0.12 * bump(a, 0.7, 0.6), reach: [[-2.4, 0.4, 1.3], [-1.7, 0.26, 1], [-0.8, 0.22, 0.8], [-0.1, 0.24, 0.8]] },
  // Low, broad and lush.
  garden:     { cy: 424, rx: 352, ry: 226, gap: 0.68, vary: 0.24, jitter: 0.35, focal: 0.85, fill: 1.36, bloom: 1.16, minScale: 0.78, maxScale: 1.12, spill: 4, edge: (a) => 1 + 0.07 * Math.sin(a * 3 + 0.6), reach: [[-2.85, 0.36, 1.2], [-2.3, 0.26, 1], [-1.1, 0.16, 0.7], [-0.35, 0.38, 1.2], [2.95, 0.3, 0.9], [0.2, 0.28, 0.8]] },
};

interface Bloom { flower: FlowerId; color: ColorId; id?: string }
interface Node { b: Bloom; x: number; y: number; r: number; focal: number }

/** Height of the paper's front edge above the tie, at a distance u from the middle, at wrapScale 1: an average of all wrapping styles. */
const edgeAbove = (u: number) => 259 + 0.4 * Math.abs(u) - 0.0003 * u * u + 24 * Math.exp(-(((u - 165) / 90) ** 2));
/** Where the paper's front edge runs at x, in world units. */
export const rimAt = (x: number, wrapScale: number) => TIE.y - edgeAbove((x - TIE.x) / wrapScale) * wrapScale;
/** Half the width of the wrapped paper at a height v above the tie, at wrapScale 1: the narrowest of all wrapping styles. */
const halfWidth = (v: number) => (v < 60 ? 48 + 0.6 * Math.max(0, v) : v < 100 ? 84 + 1.07 * (v - 60) : 127 + 0.9 * (v - 100));
/** Is this point beside the paper, below the outer tips of its rim? Whatever stands inside the paper cannot be seen there. */
export function besidePaper(x: number, y: number, wrapScale: number) {
  const v = (TIE.y - y) / wrapScale;
  return v < 365 && Math.abs(x - TIE.x) / wrapScale > halfWidth(v) - 5;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;
/** Where the scene's light comes from. Photos are turned so that their own light agrees with it. */
const LIGHT = Math.atan2(-0.72, -0.55);

/** Sprays of tiny blooms can be seen through, so they stand closer together than their pictures are wide. Their flowers sit in the upper part of the picture. */
const SPRAY = { gypsophila: { share: 0.66, head: 0.2 } } as Partial<Record<FlowerId, { share: number; head: number }>>;
const shareOf = (f: FlowerId) => SPRAY[f]?.share ?? 1;
const radiusOf = (f: FlowerId) => (flowerById[f].size / 2) * shareOf(f);
/** Width of each kind of view next to a fully open bloom seen from the front. */
const VIEW_SIZE: Record<View, number> = { front: 1, quarter: 0.98, side: 0.9, bud: 0.62, sprig: 1 };

/** Size of one photo next to a front view of the same bloom. Slender pictures get narrower, so a bud never towers over open flowers. */
export const viewScale = (a?: AssetInfo) => (a ? VIEW_SIZE[a.view ?? 'front'] * Math.min(1, (a.view === 'bud' ? 1.75 : 1.42) / Math.max(0.1, a.h / a.w)) : 1);

export function bloomsOf(items: Item[]): Bloom[] {
  return items.filter((i) => i.kind === 'flower').map((i) => ({ flower: i.ref as FlowerId, color: i.color as ColorId, id: i.id }));
}

/** A place in the bouquet that needs a photo. turn: 0 faces the viewer, 1 is seen from the side. up: 1 above the centre, -1 below it. */
interface Spot { key: string; turn: number; up: number; x: number; y: number; r: number }
/** Picks photos so that blooms turn with the dome, and so that the same picture never lies beside itself while another one is free. */
function casting(rnd: () => number) {
  const done: { spot: Spot; n: number }[] = [];
  const best = (spot: Spot, self?: object) => {
    let pick = 0; let score = 1e9;
    assetsFor(spot.key).forEach((a, n) => {
      const v = a.view ?? 'front'; const ideal = { front: 0.18, quarter: 0.62, side: 0.95, bud: 0.98, sprig: 1 }[v];
      let s = Math.abs(spot.turn - ideal) * 1.5 + rnd() * 0.3;
      if (v === 'side' || v === 'bud') s += Math.max(0, 0.15 - spot.up) * 1.4 + (v === 'bud' ? 0.42 : 0);
      for (const d of done) if (d !== self && d.n === n && d.spot.key === spot.key) s += 0.62 + 1.6 * clamp(1.6 - Math.hypot(d.spot.x - spot.x, d.spot.y - spot.y) / (d.spot.r + spot.r), 0, 1);
      if (s < score) { score = s; pick = n; }
    });
    return pick;
  };
  return (spots: Spot[]): number[] => {
    const mine = spots.map((spot) => { const d = { spot, n: best(spot) }; done.push(d); return d; });
    // Each bloom looks at its neighbours again once all of them have a photo.
    if (spots.length > 1) for (let round = 0; round < 3; round++) for (const d of mine) d.n = best(d.spot, d);
    return mine.map((d) => d.n);
  };
}

/** Rotation and mirroring for one bloom. dir is the outward direction, 0 = up, clockwise. */
function pose(a: AssetInfo | undefined, f: Flower, dir: number, rnd: () => number, loose: number) {
  const view = a?.view ?? 'front';
  const lx = a?.light ? Math.cos(a.light[0]) * a.light[1] : 0;
  if (view === 'front' && f.facing === 'front' && f.spin >= 0.8) {
    // Round blooms can turn freely, so their own light is turned to the upper left.
    const flip = rnd() > 0.5;
    if (a?.light && a.light[1] > 0.15) {
      const own = flip ? Math.PI - a.light[0] : a.light[0];
      return { rot: LIGHT - own + (rnd() - 0.5) * 1.1, flip };
    }
    return { rot: (rnd() - 0.5) * TAU, flip };
  }
  const lean = Math.atan2(Math.sin(dir), Math.cos(dir));
  const flip = Math.abs(lx) > 0.3 ? lx > 0 : f.spin > 0.1 && rnd() > 0.5;
  if (view === 'front') return { rot: lean * 0.32 + (rnd() - 0.5) * f.spin * loose, flip };
  return { rot: lean + (rnd() - 0.5) * 0.36 * loose, flip };
}

/** Every bloom should show at least this share of itself, and how eagerly the others make room for it. */
const IN_VIEW = 0.5; const AIR_GAIN = 0.7; const AIR_STEPS = 120; const SMALL_FIRST = 0.7;
/** The share of each bloom that can be seen, estimated on a coarse grid. The list runs from back to front; the paper covers whatever stands in it. */
export function inView(list: { x: number; y: number; r: number; over: boolean }[], wrapScale: number): number[] {
  const cell = 9; const w = 112; const h = 140; const owner = new Int16Array(w * h).fill(-1); const all = list.map(() => 0); const seen = list.map(() => 0);
  const lay = (over: boolean) => list.forEach((n, i) => {
    if (n.over !== over) return;
    const r = n.r * 0.92; const y1 = Math.min(h - 1, Math.floor((n.y + r) / cell));
    for (let y = Math.max(0, Math.ceil((n.y - r) / cell)); y <= y1; y++) {
      const half = Math.sqrt(Math.max(0, r * r - (y * cell - n.y) ** 2)); const x1 = Math.min(w - 1, Math.floor((n.x + half) / cell));
      for (let x = Math.max(0, Math.ceil((n.x - half) / cell)); x <= x1; x++) { owner[y * w + x] = i; all[i]!++; }
    }
  });
  lay(false);
  for (let x = 0; x < w; x++) for (let y = Math.max(0, Math.ceil(rimAt(x * cell, wrapScale) / cell)); y < h; y++) owner[y * w + x] = -1;
  lay(true);
  for (const i of owner) if (i >= 0) seen[i]!++;
  return seen.map((v, i) => v / Math.max(1, all[i]!));
}

/** Points spread over the pearls of a spray, in widths of its picture. */
const PEARL_HEAD = [[0, 0], [0.3, 0], [-0.3, 0], [0.18, -0.26], [-0.18, -0.26], [0.2, 0.22], [-0.2, 0.22], [0, -0.32], [0.42, -0.12], [-0.42, -0.12]] as const;

/** Sizes the paper for the amount of flowers, then the blooms for the paper. */
function scaleFor(blooms: Bloom[], spec: ShapeSpec) {
  const area = blooms.reduce((s, b) => s + Math.PI * radiusOf(b.flower) ** 2, 0) * spec.bloom ** 2;
  const want = Math.sqrt(area / (Math.PI * spec.rx * spec.ry * spec.fill));
  const wrapScale = blooms.length ? clamp(want, spec.minScale, spec.maxScale) : 0.8;
  return { want, wrapScale, bloomScale: spec.bloom * clamp(wrapScale / Math.max(want, 0.01), 0.5, 1.36) };
}

/**
 * Composes a bouquet: a dome of blooms is packed with relaxation, focal flowers are
 * kept near the centre, colours are swapped around until neighbours differ, blooms
 * turn away from the viewer towards the rim, and everything is ordered back to front.
 */
export function arrange(input: { blooms: Bloom[]; decor: Record<DecorId, number>; shape: Shape; seed: number }): { items: Item[]; wrapScale: number } {
  const { blooms, decor, shape, seed } = input;
  const spec = SPECS[shape]; if (!blooms.length) return { items: [], wrapScale: scaleFor(blooms, spec).wrapScale }; // decorations wait for the first flower
  const rnd = mulberry32(seed);
  const cast = casting(rnd);

  // 1. Size the dome for the amount of flowers, then size the blooms for the dome.
  const { want, wrapScale, bloomScale } = scaleFor(blooms, spec);
  const cx = TIE.x;
  // Small bouquets sit lower in the paper, so their blooms still rest on its edge.
  const sparse = clamp(1 - want / spec.minScale, 0, 0.6);
  const cy = TIE.y - (spec.cy - 66 * sparse) * wrapScale;
  const rx = spec.rx * wrapScale * (1 - sparse * 0.45);
  const ry = spec.ry * wrapScale * (1 - sparse * 0.4);
  const limit = (a: number) => (spec.edge ? spec.edge(a) : 1);
  const lip = (x: number) => rimAt(x, wrapScale);

  // 2. Seed positions on a sunflower spiral, largest and focal blooms first. The more flowers, the more small ones stand between the large ones.
  const mixed = 1.1 + 2.6 * clamp((blooms.length - 14) / 16, 0, 1);
  const order = blooms
    .map((b) => ({ b, w: (flowerById[b.flower].role === 'focal' ? 2 : flowerById[b.flower].role === 'secondary' ? 1 : 0) + rnd() * mixed + flowerById[b.flower].size / 400 }))
    .sort((p, q) => q.w - p.w)
    .map((p) => p.b);
  const lightness = (b: Bloom) => radiusOf(b.flower) + (flowerById[b.flower].facing === 'side' ? 45 : 0);
  // A cascade sets some of its lighter blooms aside for the trail that spills over the paper: a mix of all kinds, not one after the other.
  const trail: Bloom[] = [];
  if (shape === 'cascading' && order.length > 4) {
    const kinds = new Map<string, Bloom[]>(); for (const b of [...order].sort((p, q) => lightness(p) - lightness(q))) { const k = `${b.flower}-${b.color}`; kinds.set(k, [...(kinds.get(k) ?? []), b]); }
    const want = Math.min(13, Math.max(1, Math.round(order.length * 0.38 - Math.max(0, 10 - order.length) * 0.25))); const usual = order.map((b) => radiusOf(b.flower)).sort((p, q) => p - q)[order.length >> 1]!;
    const light = [...kinds.values()].filter((l, i) => !i || radiusOf(l[0]!.flower) < usual * 1.3).slice(0, Math.max(2, Math.ceil(kinds.size * 0.7))); // no heavy heads
    for (let n = 0; trail.length < want && light.some((l) => l.length > n); n++) for (const l of light) if (l[n] && trail.length < want) trail.push(l[n]!);
  }
  for (const b of trail) order.splice(order.indexOf(b), 1);
  const N = order.length; const few = N === 4 || N === 5;
  if (few) { const top = order.reduce((p, q) => (radiusOf(q.flower) > radiusOf(p.flower) * 1.1 ? q : p)); order.splice(order.indexOf(top), 1); order.unshift(top); }
  const turn = rnd() * TAU;
  const nodes: Node[] = order.map((b, i) => {
    // Four or five blooms would settle in a ring round an empty middle: one takes the centre, the others stand evenly round it.
    const t = few ? (i ? 0.7 : 0.05) : Math.sqrt((i + 0.5) / N) * 0.86;
    const a = (few ? (N === 5 ? 0.785 : 1.571) + Math.cos(turn) * 0.22 + (i * TAU) / (N - 1) : turn + i * 2.39996) + (rnd() - 0.5) * spec.jitter;
    const l = limit(a);
    // Blooms towards the rim are a little smaller: they are further away.
    const v = (1 + (rnd() - 0.5) * 2 * spec.vary) * (1.05 - 0.12 * t);
    return { b, x: Math.cos(a) * t * rx * l, y: Math.sin(a) * t * ry * l, r: radiusOf(b.flower) * bloomScale * v, focal: flowerById[b.flower].role === 'focal' ? 1 : 0 };
  });

  // 3. Relax: push overlapping blooms apart, pull everything back inside the outline.
  // When most blooms are focal ones they need the whole dome, and a full dome needs no extra pull.
  const share = nodes.reduce((s, n) => s + n.focal * n.r * n.r, 0) / Math.max(1, nodes.reduce((s, n) => s + n.r * n.r, 0));
  const room = clamp((share - 0.3) / 0.35, 0, 1); const pull = 1 - 0.008 * clamp((34 - N) / 16, 0, 1);
  let resting = new Set<Node>(); let heavy = new Set<Node>();
  const beside = (n: Node) => besidePaper(cx + n.x * (1 + (n.r * 0.7) / Math.max(1, Math.abs(n.x))), cy + n.y + n.r * 0.66, wrapScale);
  const relax = (steps: number, hold: number, strength: number, short?: () => number[]) => {
    let want: number[] | undefined;
    for (let step = 0; step < steps; step++) {
      const k = strength * (1 - step / (steps * 1.2)); if (short && step % 8 === 0) want = short();
      for (let i = 0; i < N; i++) {
        const a = nodes[i]!;
        for (let j = i + 1; j < N; j++) {
          const b = nodes[j]!;
          const dx = b.x - a.x; const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const min = (a.r + b.r) * (want ? spec.gap + Math.max(want[i]!, want[j]!) : spec.gap);
          if (d < min) {
            const f = ((min - d) / d) * k;
            const wa = b.r / (a.r + b.r); const wb = 1 - wa;
            a.x -= dx * f * wa; a.y -= dy * f * wa; b.x += dx * f * wb; b.y += dy * f * wb;
          }
        }
      }
      if (few) { const m = nodes[0]!; m.x += (Math.cos(turn) * rx * 0.1 - m.x) * 0.5; m.y += (-ry * 0.06 - m.y) * 0.5; }
      for (const n of nodes) {
        const ang = Math.atan2(n.y / ry, n.x / rx);
        const e = limit(ang) * (n.focal ? 1 - 0.45 * (1 - spec.focal) * (1 - room) : 1);
        const inX = Math.max(rx * e - n.r * 0.5, 20); const inY = Math.max(ry * e - n.r * 0.5, 20);
        const q = Math.hypot(n.x / inX, n.y / inY);
        if (q > 1) { n.x += (n.x / q - n.x) * 0.5; n.y += (n.y / q - n.y) * 0.5; }
        // The lowest blooms nestle into the paper's edge: at least half of each one stands above it, more of those that stay inside.
        const low = lip(cx + n.x) - cy + n.r * (!short || resting.has(n) ? 0.12 : heavy.has(n) ? -0.62 : flowerById[n.b.flower].facing === 'side' ? -0.42 : -0.3);
        if (n.y > low) n.y += (low - n.y) * 0.5;
        // Beside the paper there is nothing to stand in: whatever does not lean over the rim moves up and inwards.
        if (short && !resting.has(n) && beside(n)) { n.y -= n.r * 0.05; n.x *= 0.985; }
        // A gentle pull keeps the dome closed instead of leaving holes.
        n.x *= hold; n.y *= hold;
      }
    }
  };
  relax(200, pull, 0.5);
  // Open the dome until it fills its outline: blooms spread and grow together, so the paper is never half empty.
  if (N > 3) {
    const edgeOf = (pick: (n: Node) => number, half: number) => { const v = nodes.map((n) => (Math.abs(pick(n)) + n.r * 0.6) / half).sort((p, q) => q - p); return (v[0]! + v[1]! + v[Math.min(2, N - 1)]!) / 3; };
    const sx = clamp(0.97 / edgeOf((n) => n.x, rx), 1, 1.42); const sy = clamp(0.97 / edgeOf((n) => n.y, ry), 1, 1.3);
    const grow = clamp(Math.sqrt(sx * sy) ** 0.62, 1, 1.17);
    for (const n of nodes) { n.x *= sx; n.y *= sy; n.r *= grow; }
    relax(60, 1, 0.42);
  }

  // 4. Balance colours: swap similar sized blooms while it separates matching neighbours.
  const cost = (i: number) => {
    let c = 0; const a = nodes[i]!;
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const b = nodes[j]!;
      const same = (a.b.color === b.b.color ? 1 : 0) + (a.b.flower === b.b.flower ? 0.7 : 0);
      if (same) c += same / (1 + ((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / 9000);
    }
    // Flowers that grow upright look wrong low in the front.
    if (flowerById[a.b.flower].facing === 'side') c += Math.max(0, a.y / ry + 0.05) * 5;
    return c;
  };
  if (N > 3) {
    for (let t = 0; t < 520; t++) {
      const i = (rnd() * N) | 0; const j = (rnd() * N) | 0;
      const a = nodes[i]!; const b = nodes[j]!;
      if (i === j || (few && (!i || !j)) || a.focal !== b.focal || Math.abs(a.r - b.r) > 0.34 * Math.max(a.r, b.r)) continue;
      const before = cost(i) + cost(j);
      const swap = () => { const s = a.b; a.b = b.b; b.b = s; const r = a.r; a.r = b.r; b.r = r; };
      swap();
      if (cost(i) + cost(j) > before) swap();
    }
  }

  // 5. Give every bloom its place in view.
  // Most of the lowest blooms stand behind the paper's edge. A few of the larger ones spill over it, spread along the rim. Heads much larger than the rest stay above it: down there they would tip the bouquet forward.
  const able = nodes.filter((n) => flowerById[n.b.flower].facing === 'front' && flowerById[n.b.flower].role !== 'filler'); const usual = able.map((n) => radiusOf(n.b.flower)).sort((p, q) => p - q)[(able.length - 1) >> 1] ?? 0;
  heavy = new Set(able.filter((n) => radiusOf(n.b.flower) > usual * 1.3)); const fits = (n: Node) => n.r * (1 - (0.3 * Math.abs(n.x)) / rx);
  const low = able.filter((n) => !heavy.has(n) && cy + n.y + n.r * 0.5 > lip(cx + n.x)).sort((p, q) => fits(q) - fits(p));
  resting = new Set<Node>();
  for (const n of low) if (resting.size < Math.min(spec.spill, Math.ceil(N / 4)) && n.r > 40 * wrapScale && [...resting].every((o) => Math.abs(o.x - n.x) > (o.r + n.r) * 0.95)) resting.add(n);
  // Back to front: from the rim to the middle, and small blooms in front of large ones, which could hide them.
  const big = Math.max(1, ...nodes.map((n) => n.r));
  const depthOf = (n: Node) => (resting.has(n) ? -1.5 : Math.min(1.4, Math.hypot(n.x / rx, n.y / ry))) - (n.y / ry) * 0.22 - SMALL_FIRST * (1 - n.r / big) + (n.b.flower === 'gypsophila' ? 0.3 : 0);
  const shares = () => {
    const order = nodes.map((n, i) => ({ i, d: depthOf(n) })).sort((p, q) => q.d - p.d); const out = nodes.map(() => 0);
    inView(order.map(({ i }) => { const n = nodes[i]!; return { x: cx + n.x, y: cy + n.y, r: n.r, over: resting.has(n) }; }), wrapScale).forEach((v, k) => { out[order[k]!.i] = v; }); return out;
  };
  if (N > 1) relax(AIR_STEPS, 1, 0.4, () => {
    return shares().map((v) => AIR_GAIN * Math.max(0, IN_VIEW - v));
  });
  // Few blooms have room to spare: whoever still hides steps out from behind the one in front, never down behind the paper.
  if (N > 1 && N < 9) for (let round = 0; round < 16; round++) {
    const hidden = shares().flatMap((v, i) => (v < IN_VIEW && !resting.has(nodes[i]!) && !(few && !i) ? [nodes[i]!] : [])); if (!hidden.length) break;
    for (const n of hidden) {
      const by = nodes.reduce((p, q) => (q !== n && (p === n || Math.hypot(q.x - n.x, q.y - n.y) - q.r < Math.hypot(p.x - n.x, p.y - n.y) - p.r) ? q : p), n);
      const d = Math.hypot(n.x - by.x, n.y - by.y) || 1; const deep = cy + n.y + n.r * 0.5 > lip(cx + n.x); n.x += ((n.x - by.x) / d) * n.r * 0.07; n.y += deep ? -n.r * 0.07 : ((n.y - by.y) / d) * n.r * 0.07;
    }
  }
  // What would still disappear behind the paper comes to lie on its edge.
  shares().forEach((v, i) => { const n = nodes[i]!; if ((v < 0.3 && cy + n.y + n.r > lip(cx + n.x) - 30 * wrapScale && flowerById[n.b.flower].facing === 'front' && flowerById[n.b.flower].role !== 'filler') || beside(n)) resting.add(n); });

  // 6. Turn nodes into items with a fitting view, orientation, foreshortening and layering.
  type Ranked = { item: Item; depth: number };
  const out: Ranked[] = [];
  const outward = (x: number, y: number) => Math.atan2(x - TIE.x, TIE.y - y);
  const front = [...nodes].sort((p, q) => Math.hypot(p.x / rx, p.y / ry) - Math.hypot(q.x / rx, q.y / ry)).map((n) => {
    // The dome is seen from slightly above: what faces the viewer sits just below its centre.
    const fx = n.x / rx; const fy = n.y / ry - 0.1; const away = clamp(Math.hypot(fx, fy) * (flowerById[n.b.flower].facing === 'side' ? 1.15 : 0.95) + (rnd() - 0.5) * 0.22, 0, 1);
    return { n, fx, fy, away, spot: { key: `${n.b.flower}-${n.b.color}`, turn: away, up: -fy, x: cx + n.x, y: cy + n.y, r: n.r } };
  });
  const photos = cast(front.map((q) => q.spot));
  for (const [at, { n, fx, fy, away, spot }] of front.entries()) {
    const f = flowerById[n.b.flower]; const { x, y } = spot;
    const variant = photos[at]!; const a = assetsFor(spot.key)[variant];
    const view = a?.view ?? 'front';
    const radial = Math.atan2(fx, -fy); const stem = outward(x, y);
    const dir = f.facing === 'side' ? stem * 0.95 : view === 'front' ? stem : Math.atan2(Math.sin(radial) * 0.6 + Math.sin(stem) * 0.4, Math.cos(radial) * 0.6 + Math.cos(stem) * 0.4);
    const p = pose(a, f, dir, rnd, 1 + spec.jitter);
    const size = ((n.r * 2) / shareOf(n.b.flower)) * viewScale(a); const over = resting.has(n);
    // Buds stand on longer stems, a little above their neighbours. A spray is placed by its flowers.
    const lift = view === 'bud' ? n.r * 0.5 : a ? -((size * a.h) / a.w) * (SPRAY[n.b.flower]?.head ?? 0) : 0;
    out.push({
      depth: depthOf(n),
      item: {
        id: n.b.id ?? uid(), kind: 'flower', ref: n.b.flower, color: n.b.color, variant,
        x: x + Math.sin(dir) * lift, y: y - Math.cos(dir) * lift, size, rot: p.rot,
        tilt: view === 'front' && f.facing === 'front' ? clamp((away - 0.3) * 0.4, 0, 0.27) : 0, tiltDir: Math.atan2(fy, fx),
        flip: p.flip, over,
      },
    });
  }

  // The trail flows from the right shoulder over the paper's edge and down along it, broad at first and ending in a point.
  const curve = (t: number) => {
    const [ax, ay, bx, by, ex, ey] = [cx + rx * 0.56, cy + ry * 0.7, cx + rx * 1.0, cy + ry * 1.12, cx + Math.max(rx * 0.66, 92 + 74 * wrapScale), cy + ry * 2.02]; // it ends beside the bow, never underneath it
    const u = 1 - t;
    return { x: u * u * ax + 2 * u * t * bx + t * t * ex, y: u * u * ay + 2 * u * t * by + t * t * ey };
  };
  let trailEnd = 0;
  if (trail.length) {
    const T = trail.length; const path = Array.from({ length: 41 }, (_, i) => curve(i / 40)); const long = path.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) : 0), 0);
    const sizes = trail.map((b) => ({ b, r: radiusOf(b.flower) * bloomScale })).sort((p, q) => q.r - p.r);
    // It is only as long as its blooms can fill. The largest ones lead, the smallest end it; in between the kinds take turns.
    const reach = Math.min(1, sizes.reduce((sum, n) => sum + n.r * 1.5, 0) / long);
    const falling = sizes.map((n, i) => ({ ...n, at: i + (rnd() - 0.5) * 3.2 })).sort((p, q) => p.at - q.at);
    const band = falling.map(({ b, r }, i) => { const t = reach * (T === 1 ? 0.5 : Math.pow(i / (T - 1), 0.86)); const p = curve(t); return { b, r: r * (1.04 - 0.26 * t), t, x: p.x + (i % 2 ? 1 : -1) * r * 0.8 * (1 - t), y: p.y }; });
    const fixed = nodes.filter((n) => resting.has(n) || n.x > 0);
    for (let step = 0; step < 90; step++) {
      for (let i = 0; i < T; i++) {
        const a = band[i]!;
        for (let j = i + 1; j < T; j++) {
          const b = band[j]!; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 0.01; const min = (a.r + b.r) * 0.84;
          if (d < min) { const f = ((min - d) / d) * 0.25; a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f; }
        }
        for (const n of fixed) { const dx = a.x - cx - n.x; const dy = a.y - cy - n.y; const d = Math.hypot(dx, dy) || 0.01; const min = (a.r + n.r) * 0.72; if (d < min) { const f = ((min - d) / d) * 0.3; a.x += dx * f; a.y += Math.abs(dy * f); } }
        // Back to the flow: it narrows towards its end.
        let near = path[0]!; let best = 1e9; let at = 0; path.forEach((q, k) => { const d = Math.hypot(q.x - a.x, q.y - a.y); if (d < best) { best = d; near = q; at = k / 40; } });
        const wide = 62 * wrapScale * (1 - at) + 6; if (best > wide) { a.x += (near.x - a.x) * (1 - wide / best) * 0.4; a.y += (near.y - a.y) * (1 - wide / best) * 0.4; } a.t = at;
      }
    }
    // From the rim downwards every bloom touches one above it: a trail has no gaps.
    const above = fixed.map((n) => ({ x: cx + n.x, y: cy + n.y, r: n.r }));
    for (const n of [...band].sort((p, q) => p.t - q.t)) {
      const gap = (o: { x: number; y: number; r: number }) => Math.hypot(o.x - n.x, o.y - n.y) - (o.r + n.r) * 0.8; const to = above.reduce((p, q) => (gap(q) < gap(p) ? q : p)); const far = gap(to);
      if (far > 0) { const d = Math.hypot(to.x - n.x, to.y - n.y); n.x += ((to.x - n.x) / d) * far; n.y += ((to.y - n.y) / d) * far; }
      above.push(n); let best = 1e9; path.forEach((q, i) => { const d = Math.hypot(q.x - n.x, q.y - n.y); if (d < best) { best = d; n.t = i / 40; } });
    }
    trailEnd = Math.max(...band.map((n) => n.t));
    band.sort((p, q) => p.r - q.r); const seen = cast(band.map((n) => ({ key: `${n.b.flower}-${n.b.color}`, turn: 0.35 + 0.5 * n.t, up: 0.3, x: n.x, y: n.y, r: n.r })));
    band.forEach(({ b, r, t, x, y }, i) => {
      const f = flowerById[b.flower]; const variant = seen[i]!; const a = assetsFor(`${b.flower}-${b.color}`)[variant]; const view = a?.view ?? 'front';
      const q = pose(a, f, 1.75 + t * 0.9, rnd, 1);
      out.push({
        depth: -3 - (i / T) * 0.3,
        item: {
          id: b.id ?? uid(), kind: 'flower', ref: b.flower, color: b.color, variant, x, y, size: ((r * 2) / shareOf(b.flower)) * viewScale(a),
          rot: q.rot, tilt: view === 'front' && f.facing === 'front' ? 0.06 + 0.1 * t : 0, tiltDir: 0.6, flip: q.flip, over: true,
        },
      });
    });
    // Small ones come last: they lie in front of the large ones.
    out.forEach((o) => { if (o.depth <= -3) o.depth = -3.3 + (o.depth + 3) * -1; });
  }

  // 7. Decorations fill the rim and the gaps.
  const put = (ref: DecorId, x: number, y: number, size: number, rot: number, depth: number, over = false, variant = (rnd() * 97) | 0, flip = rnd() > 0.5) =>
    out.push({ depth, item: { id: `d-${ref}-${out.length}`, kind: 'decor', ref, variant, x, y, size, rot, tilt: 0, tiltDir: 0, flip, over } });
  const ringPoint = (a: number, t: number) => ({ x: cx + Math.cos(a) * rx * limit(a) * t, y: cy + Math.sin(a) * ry * limit(a) * t });
  const openSpot = (tries: number, t0: number, t1: number, fits: (a: number) => boolean = () => true) => {
    let best = ringPoint(rnd() * TAU, t1); let score = -1e9;
    for (let i = 0; i < tries; i++) {
      const a = rnd() * TAU; if (!fits(a)) continue;
      const p = ringPoint(a, t0 + (t1 - t0) * Math.sqrt(rnd()));
      let near = 1e9;
      for (const n of nodes) near = Math.min(near, Math.hypot(cx + n.x - p.x, cy + n.y - p.y) - n.r);
      for (const o of out) if (o.item.kind === 'decor') near = Math.min(near, Math.hypot(o.item.x - p.x, o.item.y - p.y) - o.item.size * 0.42);
      if (near > score) { score = near; best = p; }
    }
    return best;
  };
  /** How far the blooms reach from the middle of the dome in one direction. */
  const outline = (a: number) => Math.max(0, ...nodes.map((n) => { const v = n.y * Math.cos(a) - n.x * Math.sin(a); return Math.abs(v) < n.r ? n.x * Math.cos(a) + n.y * Math.sin(a) + Math.sqrt(n.r * n.r - v * v) * 0.95 : 0; }));
  /** Blooms a stem end can hide behind. */
  const covers = out.filter((o) => o.item.kind === 'flower' && !SPRAY[o.item.ref as FlowerId]).map(({ item: i, depth }) => ({ x: i.x, y: i.y, r: i.size * 0.36, depth, over: i.over }));
  /** Places a sprig by its tip. Its stem end always disappears, behind a bloom or down in the paper: nothing may hang in the air. */
  const sprig = (id: DecorId, tip: { x: number; y: number }, dir: number, length: number, depth: number, over = false) => {
    const list = assetsFor(`decor-${id}`); const variant = cast([{ key: `decor-${id}`, turn: 1, up: 1, ...tip, r: length * 0.3 }])[0]!; const a = list[variant];
    const ratio = a ? a.h / a.w : 2.4; const size = Math.min(length / ratio, length * 0.72); const h = size * ratio; const flip = rnd() > 0.5;
    const along = [[0, 0], [0.1, -0.3], [0.1, 0.3], [0.22, -0.44], [0.22, 0.44], [0.38, -0.5], [0.38, 0.5], [0.54, -0.5], [0.54, 0.5], [0.7, -0.48], [0.7, 0.48], [0.84, -0.34], [0.84, 0.34]] as const;
    /** No part of a sprig that stands in the paper may come out underneath the rim. */
    const shows = (x: number, y: number, dir: number) => !over && along.some(([t, s]) => besidePaper(TIE.x + (x - Math.sin(dir) * h * t + Math.cos(dir) * size * s - TIE.x) * 1.07, y + Math.cos(dir) * h * t + Math.sin(dir) * size * s, wrapScale));
    const near = covers.filter((c) => (c.over === over ? c.depth < depth : c.over));
    const ends = (x: number, y: number, dir: number) => [0.84, 0.97].every((t) => { const u = x - Math.sin(dir) * h * t; const v = y + Math.cos(dir) * h * t; return (!over && v > lip(u) + 8 * wrapScale) || near.some((c) => Math.hypot(c.x - u, c.y - v) < c.r); });
    const lay = (x: number, y: number, dir: number) => put(id, x - (Math.sin(dir) * h) / 2, y + (Math.cos(dir) * h) / 2, size, dir, depth, over, variant, flip);
    let y = tip.y;
    if (!over) { y = Math.min(y, lip(tip.x) - 12 * wrapScale); for (let n = 0; n < 24 && shows(tip.x, y, dir); n++) y -= 10 * wrapScale; }
    // It slides along its own line until the end is out of sight.
    for (const m of [0, 0.06, -0.06, 0.12, -0.12, 0.18, 0.24, 0.3, 0.36, 0.42, 0.48, 0.54, 0.6]) {
      const u = tip.x - Math.sin(dir) * h * m; const v = y + Math.cos(dir) * h * m;
      if (ends(u, v, dir) && (!m || !shows(u, v, dir))) return lay(u, v, dir);
    }
    // Nothing to slide behind: it grows out of the nearest bloom instead, or stays away.
    for (const c of near.map((q) => ({ ...q, d: Math.hypot(q.x - tip.x, q.y - y) - q.r })).sort((p, q) => p.d - q.d).slice(0, 4)) {
      const to = Math.atan2(tip.x - c.x, c.y - y); const u = c.x + Math.sin(to) * h * 0.9; const v = c.y - Math.cos(to) * h * 0.9;
      if (ends(u, v, to) && !shows(u, v, to)) return lay(u, v, to);
    }
  };
  /** How much of the flowering part of a spray can be seen, from 0 to 1. */
  const headShows = ({ item: i, depth }: (typeof out)[number]) => {
    const a = photoOf(i); const h = i.size * (a ? a.h / a.w : 2.4); let n = 0; const spots = [[-0.4, 0], [-0.27, -0.28], [-0.27, 0], [-0.27, 0.28], [-0.12, -0.32], [-0.12, 0], [-0.12, 0.32]] as const;
    for (const [v, u] of spots) {
      const x = i.x + Math.cos(i.rot) * i.size * u - Math.sin(i.rot) * h * v; const y = i.y + Math.sin(i.rot) * i.size * u + Math.cos(i.rot) * h * v;
      if (y < lip(x) && !covers.some((c) => (c.over || c.depth < depth) && Math.hypot(c.x - x, c.y - y) < c.r * 1.2) && !out.some((o) => o.item.ref === i.ref && Math.hypot(o.item.x - x, o.item.y - y) < o.item.size * 0.3)) n++;
    }
    return n / spots.length;
  };
  const pearls: { x: number; y: number }[] = [];
  for (const id of DECOR_IDS) {
    const level = decor[id];
    if (!level) continue;
    const info = decorInfo[id];
    const full = Math.max(1, Math.round(info.perLevel * level * (id === 'butterflies' ? 1 : 0.55 + 0.45 * wrapScale)));
    const leafy = id === 'greenery' || id === 'leaves';
    const count = leafy ? Math.min(full, Math.round((4 + blooms.length) * [0, 0.8, 1, 1.4][level]!)) : full; // few flowers carry fewer leaves
    const size = info.size * (leafy ? wrapScale : 0.45 + 0.55 * wrapScale);
    if (trail.length && leafy) {
      // Sprigs hang along the trail, behind its blooms.
      for (let i = 0; i < 1 + level; i++) {
        const t = Math.min(1, trailEnd * (0.5 + (0.6 * i) / level)); const p = curve(t);
        const d = 2.85 + (i % 2 ? -0.42 : 0.3) + (rnd() - 0.5) * 0.3;
        sprig(id, { x: p.x + Math.sin(d) * 120 * wrapScale, y: p.y - Math.cos(d) * 120 * wrapScale }, d, (info.length ?? 200) * wrapScale * 0.58, -2.4, true);
      }
    }
    for (let i = 0; i < count; i++) {
      const s = size * (0.86 + rnd() * 0.3);
      if (leafy && (id === 'greenery' ? i % 4 !== 3 : i % 3 === 0)) {
        // Long sprigs gather in a few directions and reach out unevenly, as if picked by hand; the more of them, the further.
        const total = spec.reach.reduce((n, q) => n + q[2], 0); let at = (((i * 0.618 + (id === 'leaves' ? 0.37 : 0.11) + seed * 0.13) % 1) * total);
        let g = spec.reach[0]!; for (const q of spec.reach) { g = q; at -= q[2]; if (at <= 0) break; }
        const a = g[0] + (rnd() - 0.5) * 0.62; const q = ringPoint(a, 1 + g[1] * (0.35 + rnd() * 0.85) * (id === 'leaves' ? 0.8 : 1));
        const far = Math.max(Math.hypot(q.x - cx, q.y - cy), outline(a) + rx * [0, 0.05, 0.2, 0.34][level]! * (0.7 + rnd() * 0.6)); const p = { x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far };
        const dir = outward(p.x, p.y) * 0.72 + Math.atan2(p.x - cx, cy - p.y) * 0.28 + (rnd() - 0.5) * 0.36;
        sprig(id, p, dir, (info.length ?? 300) * wrapScale * (0.8 + rnd() * 0.42), 3 + rnd());
      } else if (leafy) {
        // Shorter pieces fill the spaces between blooms.
        const p = openSpot(22, 0.55, 1.06); const rim = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
        const dir = Math.atan2(p.x - cx, cy + 40 - p.y) * 0.75 + outward(p.x, p.y) * 0.25 + (rnd() - 0.5) * 0.7; const long = (info.length ?? 200) * wrapScale * (0.46 + rnd() * 0.2);
        sprig(id, { x: p.x + Math.sin(dir) * long * 0.45, y: p.y - Math.cos(dir) * long * 0.45 }, dir, long, rim + 0.3 + rnd() * 0.3);
      } else if (id === 'gypsophila' || id === 'filler') {
        // Airy sprays fill the gaps near the rim; some stand above it, one or two lie in front.
        // A spray that would vanish behind the blooms, or behind another spray, looks for a better place.
        const front = i % 4 === 2; let best: (typeof out)[number] | undefined; let most = -1;
        for (let n = 0; n < 7 && most < 0.45; n++) {
          const p = openSpot(28, front ? 0.45 : 0.7, front ? 0.85 : 1.08, (a) => front || Math.sin(a) < 0.55);
          const rim = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry); const dir = outward(p.x, p.y) * 0.8 + Math.atan2(p.x - cx, cy + 60 - p.y) * 0.2 + (rnd() - 0.5) * 0.4; const before = out.length;
          sprig(id, { x: p.x + Math.sin(dir) * s * 0.4, y: p.y - Math.cos(dir) * s * 0.4 }, dir, s * (info.length ?? 160) / info.size, front ? rim - 0.1 : rim + 0.2);
          if (out.length === before) continue;
          const now = out.pop()!; const v = headShows(now); if (v > most) { most = v; best = now; }
        }
        if (best) out.push(best);
      } else if (id === 'pearls') {
        // A spray looks out from behind a bloom, where most of its pearls can be seen.
        let best: { x: number; y: number; dir: number; depth: number } | undefined; let score = -1e9; const h = s * 1.5;
        for (const c of covers) for (let n = -3; n <= 3; n++) {
          const dir = n * 0.42 + (rnd() - 0.5) * 0.3; const at = (t: number) => ({ x: c.x + Math.sin(dir) * t, y: c.y - Math.cos(dir) * t }); const head = at(c.r * 1.28 + h * 0.24); const depth = c.depth + 0.004; if (c.over) continue;
          const open = PEARL_HEAD.filter(([u, v]) => { const x = head.x + u * s; const y = head.y + v * s; return y < lip(x) && !covers.some((o) => (o.depth < depth || o.over) && Math.hypot(o.x - x, o.y - y) < o.r * 1.25); }).length / PEARL_HEAD.length;
          const near = Math.min(3, ...pearls.map((q) => Math.hypot(q.x - head.x, q.y - head.y) / s)); const fit = open + near * 0.22 - Math.abs(dir) * 0.08 + rnd() * 0.12;
          if (fit > score) { score = fit; best = { ...at(c.r * 1.28 + h * 0.02), dir, depth }; }
        }
        if (!best) { const p = openSpot(30, 0.1, 0.92); best = { ...p, dir: (rnd() - 0.5) * 0.9, depth: Math.hypot((p.x - cx) / rx, (p.y - cy) / ry) + 0.1 }; } // only sprays: nothing to stand behind
        pearls.push(best); put(id, best.x, best.y, s, best.dir, best.depth);
      } else {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 2.7;
        const p = ringPoint(a, i % 2 ? 0.62 : 0.98);
        put(id, p.x, p.y, s, (rnd() - 0.5) * 1.1, -2, true);
      }
    }
  }

  out.sort((p, q) => q.depth - p.depth);
  // Safety margin: nothing may leave the canvas, whatever the outline does.
  return { items: out.map(({ item: i }) => { const e = reachOf(i); return { ...i, x: clamp(i.x, Math.max(55, e.x + 8), WORLD.w - Math.max(55, e.x + 8)), y: clamp(i.y, Math.max(60, e.y + 14), WORLD.h - 80) }; }), wrapScale };
}

/** Half extents of a turned picture. */
function reachOf(i: Item) {
  const a = photoOf(i); const h = a ? (i.size * a.h) / a.w : i.size;
  const c = Math.abs(Math.cos(i.rot)); const s = Math.abs(Math.sin(i.rot)); const f = i.kind === 'decor' ? 0.5 : 0.42;
  return { x: Math.min(300, (i.size * c + h * s) * f), y: Math.min(300, (h * c + i.size * s) * f) };
}

/** Rebuilds the whole composition from the flowers already in the design. */
export function rearranged(d: Design, seed = d.seed): Design {
  const r = arrange({ blooms: bloomsOf(d.items), decor: d.decor, shape: d.shape, seed });
  return { ...d, seed, manual: false, items: r.items, wrapScale: r.wrapScale };
}

const photoOf = (i: Item) => { const list = assetsFor(keyOf(i)); return list[i.variant % Math.max(1, list.length)]; };
/** Where the flowers of a bloom are and how large they are, without the empty part of a spray's picture. */
export function headOf(i: Item) {
  const f = i.ref as FlowerId; const a = photoOf(i); const up = a ? ((i.size * a.h) / a.w) * (SPRAY[f]?.head ?? 0) : 0;
  return { x: i.x + Math.sin(i.rot) * up, y: i.y - Math.cos(i.rot) * up, r: (i.size / 2) * shareOf(f), over: i.over };
}
/** Moves an item along when the paper changes its size, so that it keeps its place in it. */
const inPaper = (i: Item, k: number, size = k): Item => ({ ...i, x: clamp(TIE.x + (i.x - TIE.x) * k, 0, WORLD.w), y: clamp(TIE.y + (i.y - TIE.y) * k, 0, WORLD.h), size: i.size * size });

/** How large the blooms of a bouquet are, next to their usual size. */
function scaleOf(items: Item[]) {
  const s = items.filter((i) => i.kind === 'flower').map((i) => i.size / viewScale(photoOf(i)) / flowerById[i.ref as FlowerId].size).sort((p, q) => p - q);
  return s[s.length >> 1];
}

/** Adds one bloom to a hand-edited bouquet without disturbing it: it goes to the emptiest spot, and the paper grows when it has to. */
export function insertBloom(old: Design, flower: FlowerId, color: ColorId): Design {
  const spec = SPECS[old.shape]; const f = flowerById[flower]; const have = bloomsOf(old.items);
  const next = scaleFor([...have, { flower, color }], spec); const grow = have.length ? Math.max(1, next.wrapScale / old.wrapScale) : next.wrapScale / old.wrapScale;
  // The blooms shrink only when they are too large for so many.
  const now = scaleOf(old.items) ?? next.bloomScale; const thin = Math.min(1, (next.bloomScale * 1.1) / now);
  const d: Design = { ...old, wrapScale: old.wrapScale * grow, items: old.items.map((i) => inPaper(i, grow, i.kind === 'flower' ? thin : grow)) };
  const peers = d.items.filter((i) => i.kind === 'flower');
  const peer = peers.find((i) => i.ref === flower);
  const size = peer ? peer.size / viewScale(photoOf(peer)) : f.size * now * thin;
  // Try the widest gaps, in front of the others and behind them, and take the place where most can be seen of every bloom.
  const heads = peers.map(headOf); const r = (size / 2) * shareOf(flower); const k = d.wrapScale; let best: { x: number; y: number } = { x: TIE.x, y: TIE.y - spec.cy * k }; let behind = false; let score = 1e9;
  const gaps = Array.from({ length: 130 }, (_, i) => {
    const a = i * 2.39996; const t = Math.sqrt(i / 130) * 0.95; const e = spec.edge ? spec.edge(a) : 1; const p = { x: TIE.x + Math.cos(a) * t * e * spec.rx * k, y: TIE.y - spec.cy * k + Math.sin(a) * t * e * spec.ry * k };
    return { ...p, t, low: Math.max(0, p.y + r * 0.6 - rimAt(p.x, k)), room: Math.min(400, ...heads.map((o) => Math.hypot(o.x - p.x, o.y - p.y) - o.r)) };
  }).sort((p, q) => q.room - q.low - q.t * 30 - (p.room - p.low - p.t * 30)).slice(0, 30);
  for (const p of gaps) for (const back of [false, true]) {
    const bloom = { x: p.x, y: p.y, r, over: false }; const seen = inView(back ? [bloom, ...heads] : [...heads, bloom], k);
    const s = seen.reduce((sum, v) => sum + Math.max(0, 0.55 - v) ** 2, 0) + p.t * 0.02 + (p.low / r) * 0.1; if (s < score) { score = s; best = { x: p.x, y: p.y }; behind = back; }
  }
  const key = `${flower}-${color}`; const list = assetsFor(key); const cxy = { x: TIE.x, y: TIE.y - spec.cy * d.wrapScale };
  const taken = new Map<number, number>(); for (const i of peers) if (i.ref === flower && i.color === color) taken.set(i.variant % Math.max(1, list.length), (taken.get(i.variant % Math.max(1, list.length)) ?? 0) + 1);
  // Prefer a photo that is not in the bouquet yet and that fits the spot: turned views only near the rim.
  const away = Math.hypot((best.x - cxy.x) / (spec.rx * d.wrapScale), (best.y - cxy.y) / (spec.ry * d.wrapScale));
  let variant = 0; let low = 1e9;
  list.forEach((a, n) => { const v = a.view ?? 'front'; const s = Math.abs(away - { front: 0.2, quarter: 0.6, side: 1, bud: 1.2, sprig: 1 }[v]) + (taken.get(n) ?? 0) * 0.6 + Math.random() * 0.2; if (s < low) { low = s; variant = n; } });
  const p = pose(list[variant], f, Math.atan2(best.x - TIE.x, TIE.y - best.y), Math.random, 1);
  const item: Item = { id: uid(), kind: 'flower', ref: flower, color, variant, ...best, size: size * viewScale(list[variant]), rot: p.rot, tilt: 0, tiltDir: 0, flip: p.flip, over: false };
  const head = headOf(item); item.x += best.x - head.x; item.y += best.y - head.y; // a spray is placed by its flowers
  const at = d.items.findIndex((i) => (behind ? i.kind === 'flower' : i.over)); const items = [...d.items];
  items.splice(at === -1 ? items.length : at, 0, item);
  return { ...d, items };
}

/** The stem end of a sprig or pearl pick must stay out of sight. Where the bloom in front of it was taken away, it moves behind the nearest one. */
function tuck(items: Item[], old: Item[], k: number, was: number): Item[] {
  const endOf = (i: Item) => { const a = photoOf(i); const h = a ? (i.size * a.h) / a.w : i.size * 2.4; return { h, x: i.x - Math.sin(i.rot) * h * 0.42, y: i.y + Math.cos(i.rot) * h * 0.42 }; };
  const hidden = (i: Item, all: Item[], scale: number) => { const e = endOf(i); const at = all.indexOf(i); return (!i.over && e.y > rimAt(e.x, scale)) || all.some((q, n) => n > at && q.kind === 'flower' && ((c) => Math.hypot(c.x - e.x, c.y - e.y) < c.r * 1.05)(headOf(q))); };
  const before = new Map(old.map((i) => [i.id, i])); let out = items;
  for (const i of items) {
    const o = before.get(i.id); if (i.kind !== 'decor' || i.ref === 'butterflies' || !o || hidden(i, out, k) || !hidden(o, old, was)) continue; // also when it was placed like this by hand
    const { h } = endOf(i); const tip = { x: i.x + Math.sin(i.rot) * h * 0.5, y: i.y - Math.cos(i.rot) * h * 0.5 };
    const near = out.filter((q) => q.kind === 'flower' && q.over === i.over && !SPRAY[q.ref as FlowerId]).map((q) => ({ q, c: headOf(q) })).sort((p, q) => Math.hypot(p.c.x - tip.x, p.c.y - tip.y) - p.c.r - (Math.hypot(q.c.x - tip.x, q.c.y - tip.y) - q.c.r))[0]; if (!near) continue;
    // It grows out from the middle of the bouquet, so that it never points across the blooms.
    const away = Math.atan2(near.c.x - TIE.x, TIE.y - near.c.y); const rot = clamp(Math.atan2(tip.x - near.c.x, near.c.y - tip.y), away - 0.7, away + 0.7);
    const moved = { ...i, rot, x: near.c.x + Math.sin(rot) * h * 0.4, y: near.c.y - Math.cos(rot) * h * 0.4 }; const rest = out.filter((q) => q !== i); const at = Math.min(out.indexOf(i), rest.indexOf(near.q)); out = [...rest.slice(0, at), moved, ...rest.slice(at)];
  }
  return out;
}

/** After flowers were taken out of a hand-edited bouquet: draws the paper closer when it is much too large for the rest, and lets blooms that had shrunk to make room grow again. old: the bouquet before that. */
export function refit(d: Design, old: Design): Design {
  const have = bloomsOf(d.items); const now = scaleOf(d.items); if (!now) return d;
  const spec = SPECS[d.shape]; const next = scaleFor(have, spec); const k = Math.min(1, (next.wrapScale * 1.1) / d.wrapScale);
  // Never faster than the usual size grows, so that blooms someone made small stay small.
  const grow = Math.max(1, Math.min((next.bloomScale * 0.98) / now, next.bloomScale / scaleFor(bloomsOf(old.items), spec).bloomScale));
  const items = k === 1 && grow === 1 ? d.items : d.items.map((i) => inPaper(i, k, i.kind === 'flower' ? grow : k)); const wrapScale = d.wrapScale * k;
  return { ...d, wrapScale, items: tuck(items, old.items, wrapScale, old.wrapScale) };
}

/** Changes the amount of one decoration. Hand placed work is kept; only that decoration moves. */
export function withDecor(d: Design, id: DecorId, level: number): Design {
  const decor = { ...d.decor, [id]: level };
  const next = { ...d, decor };
  if (!d.manual) return rearranged(next);
  const only = { ...Object.fromEntries(DECOR_IDS.map((k) => [k, 0])), [id]: level } as Record<DecorId, number>;
  // It was arranged for a paper of its own size; the one in the design may be another one by now.
  const r = arrange({ blooms: bloomsOf(d.items), decor: only, shape: d.shape, seed: d.seed }); const fresh = r.items.filter((i) => i.kind === 'decor').map((i) => inPaper(i, d.wrapScale / r.wrapScale));
  const kept = d.items.filter((i) => !(i.kind === 'decor' && i.ref === id));
  const behind = id === 'greenery' || id === 'leaves' || id === 'gypsophila' || id === 'filler';
  const at = behind ? 0 : kept.findIndex((i) => i.over);
  const items = [...kept];
  items.splice(at === -1 ? items.length : at, 0, ...fresh);
  return { ...next, items };
}
