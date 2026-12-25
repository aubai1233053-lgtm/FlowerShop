import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrange, besidePaper, headOf, inView, TIE } from '../lib/engine/arrange';
import { assetOf } from '../lib/engine/images';
import { boundsOf, bowBox, designSources, wrapLines } from '../lib/engine/render';
import { designFrom, emptyDesign } from '../lib/store';
import { SHAPES, type ColorId, type FlowerId } from '../lib/types';
import { mix, none } from './helpers';

test('no bloom hides behind the others or behind the paper', () => {
  const shares: number[] = [];
  for (const shape of SHAPES) for (const n of [5, 14, 30, 55]) for (let seed = 1; seed <= 5; seed++) {
    const { items, wrapScale } = arrange({ blooms: mix(n), decor: none, shape, seed });
    shares.push(...inView(items.filter((i) => i.kind === 'flower').map(headOf), wrapScale));
  }
  shares.sort((a, b) => a - b); const at = (q: number) => shares[Math.floor(q * shares.length)]!;
  assert.ok(shares[0]! > 0.2 && at(0.01) > 0.4 && at(0.1) > 0.55, `least visible ${shares[0]!.toFixed(2)}, 1% ${at(0.01).toFixed(2)}, 10% ${at(0.1).toFixed(2)}`);
});
test('what stands in the paper never comes out beside it, below the rim', () => {
  for (const shape of SHAPES) for (const n of [1, 3, 9, 22, 48]) for (let seed = 1; seed <= 12; seed++) {
    const { items, wrapScale: k } = arrange({ blooms: mix(n), decor: { ...none, greenery: 3, leaves: 2, gypsophila: 2, filler: 1 }, shape, seed });
    for (const i of items) {
      if (i.over) continue;
      const a = assetOf(i)!; const h = (i.size * a.h) / a.w; const wide = i.kind === 'flower' ? 0.3 : 0.45;
      for (const [t, s] of [[0.06, 0], [0.35, -wide], [0.35, wide], [0.65, -wide], [0.65, wide]] as const) {
        const up = h * (0.5 - t); const x = i.x + Math.sin(i.rot) * up + Math.cos(i.rot) * i.size * s; const y = i.y - Math.cos(i.rot) * up + Math.sin(i.rot) * i.size * s;
        assert.ok(!besidePaper(x, y, k), `${shape}, ${n} flowers, seed ${seed}: ${i.ref} shows beside the paper at ${Math.round((x - TIE.x) / k)}, ${Math.round((TIE.y - y) / k)}`);
      }
    }
  }
});
test('every design loads its stems and the ribbon round its waist, with or without a bow', () => {
  const d = designFrom([['rose', 'red', 3]], { shape: 'round', seed: 1 });
  assert.ok(designSources(d, 'small').includes('/maps/bow-strap.webp') && designSources(d, 'small').includes('/maps/bow-classic.webp'));
  const bare = designSources({ ...d, ribbon: { ...d.ribbon, on: false } }, 'full'); assert.ok(bare.includes('/maps/bow-strap.webp') && !bare.some((s) => s.includes('bow-classic')));
  assert.ok(bare.includes('/maps/stems.webp'));
});
test('the picture leaves room for the whole ribbon', () => {
  for (const n of [1, 12, 50]) for (const style of ['classic', 'double', 'trailing', 'band'] as const) {
    const d = designFrom([['rose', 'red', n]], { shape: 'garden', seed: 1, ribbon: { ...emptyDesign().ribbon, style, size: 1.4, placement: 'low' } }); const q = bowBox(d); const tails = { classic: 520, double: 524, trailing: 594, band: 463 }[style];
    assert.ok(boundsOf(d).b >= q.y + (q.s * tails) / 600 - 1, `${style}, ${n} flowers: ${Math.round(boundsOf(d).b)} < ${Math.round(q.y + (q.s * tails) / 600)}`);
  }
});
test('same seed rebuilds the same bouquet, a new seed changes it', () => {
  const run = (seed: number) => JSON.stringify(arrange({ blooms: mix(12), decor: none, shape: 'round', seed }).items.map((i) => [i.ref, i.x, i.y]));
  assert.equal(run(3), run(3)); assert.notEqual(run(3), run(4));
});
test('shapes produce different silhouettes', () => {
  const span = (shape: (typeof SHAPES)[number]) => { const f = arrange({ blooms: mix(16), decor: none, shape, seed: 5 }).items; const xs = f.map((i) => i.x); const ys = f.map((i) => i.y); return `${Math.round(Math.max(...xs) - Math.min(...xs))}x${Math.round(Math.max(...ys) - Math.min(...ys))}`; };
  assert.equal(new Set(SHAPES.map(span)).size, SHAPES.length);
});
test('focal flowers sit closer to the centre than fillers', () => {
  const blooms = [...Array(3).fill({ flower: 'peony', color: 'pink' }), ...Array(12).fill({ flower: 'daisy', color: 'white' })] as { flower: FlowerId; color: ColorId }[];
  let f = 0; let d = 0;
  for (let s = 0; s < 12; s++) { const it = arrange({ blooms, decor: none, shape: 'round', seed: s }).items; const cx = it.reduce((a, i) => a + i.x, 0) / it.length; const cy = it.reduce((a, i) => a + i.y, 0) / it.length; for (const i of it) { const r = Math.hypot(i.x - cx, i.y - cy); if (i.ref === 'peony') f += r / 3; else d += r / 12; } }
  assert.ok(f < d, `${f} vs ${d}`);
});
test('every step of greenery and leaves adds to the bouquet, also with few flowers', () => {
  for (const id of ['greenery', 'leaves'] as const) for (const n of [1, 3, 7, 14, 30]) {
    const green = [1, 2, 3].map((level) => { let sum = 0; for (let seed = 1; seed <= 6; seed++) for (const i of arrange({ blooms: mix(n), decor: { ...none, [id]: level }, shape: 'round', seed }).items) if (i.kind === 'decor') sum += i.size * i.size * (assetOf(i)!.h / assetOf(i)!.w); return sum; });
    assert.ok(green[1]! > green[0]! * 1.1 && green[2]! > green[1]! * 1.1, `${id}, ${n} flowers: ${green.map(Math.round).join(' < ')}`);
  }
});
test('pearls find a place in every bouquet, also between sprays', () => {
  for (const flower of ['rose', 'gypsophila'] as const) for (const n of [1, 2, 9]) assert.ok(arrange({ blooms: Array.from({ length: n }, () => ({ flower, color: 'white' as const })), decor: { ...none, pearls: 2 }, shape: 'round', seed: 4 }).items.some((i) => i.ref === 'pearls'), `${n} ${flower}`);
});
test('a cascade has no gaps: every bloom outside the paper touches another one', () => {
  for (const n of [5, 7, 8, 10, 14, 24, 40]) for (let seed = 1; seed <= 6; seed++) {
    const { items } = arrange({ blooms: Array.from({ length: n }, () => ({ flower: 'rose' as const, color: 'red' as const })), decor: none, shape: 'cascading', seed }); const heads = items.map(headOf);
    heads.forEach((a, i) => { if (a.over) assert.ok(heads.some((b, k) => k !== i && Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * 1.12), `${n} roses, seed ${seed}`); });
  }
});
test('card text: emoji stay whole, and every paragraph runs in its own direction', () => {
  const pen = { measureText: (s: string) => ({ width: Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)).length * 10 }) } as unknown as CanvasRenderingContext2D;
  for (const sign of ['\u{1F339}', '\u2764\uFE0F', '\u{1F469}\u200D\u{1F469}\u200D\u{1F467}']) { const lines = wrapLines(pen, sign.repeat(11), 45); assert.deepEqual(lines.map((l) => l.text), [sign.repeat(4), sign.repeat(4), sign.repeat(3)]); }
  assert.deepEqual(wrapLines(pen, 'Happy birthday, Mum!\nكل عام وأنتِ بخير!\n!!', 900).map((l) => l.rtl), [false, true, false]); assert.deepEqual(wrapLines(pen, 'كل عام\n♥', 900).map((l) => l.rtl), [true, true]); assert.deepEqual(wrapLines(pen, '♥', 900, true).map((l) => l.rtl), [true]);
});
