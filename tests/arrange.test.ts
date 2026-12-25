import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrange, rimAt, TIE, WORLD } from '../lib/engine/arrange';
import { assetOf } from '../lib/engine/images';
import { SHAPES } from '../lib/types';
import { mix, none } from './helpers';

for (const shape of SHAPES) for (const n of [1, 2, 5, 14, 30, 60]) {
  test(`${shape} arranges ${n} flowers inside the canvas`, () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { items } = arrange({ blooms: mix(n), decor: { ...none, gypsophila: 2, greenery: 2, pearls: 1, butterflies: 2 }, shape, seed });
      assert.equal(items.filter((i) => i.kind === 'flower').length, n);
      for (const i of items) {
        for (const v of [i.x, i.y, i.size, i.rot, i.tilt]) assert.ok(Number.isFinite(v));
        const a = assetOf(i)!; const h = (i.size * a.h) / a.w; const c = Math.abs(Math.cos(i.rot)); const s = Math.abs(Math.sin(i.rot)); const ex = (i.size * c + h * s) / 2; const ey = (i.size * s + h * c) / 2;
        assert.ok(i.x - ex >= 0 && i.x + ex <= WORLD.w && i.y - ey >= 0 && i.y + ey <= WORLD.h, `seed ${seed}: ${i.ref} is cut off at ${Math.round(i.x)},${Math.round(i.y)} (${Math.round(ex)} x ${Math.round(ey)})`);
        if (i.kind === 'flower' && shape !== 'cascading') assert.ok(i.y < TIE.y - 60, `${i.ref} too low: ${i.y}`);
      }
    }
  });
  if (n >= 5) test(`${shape} keeps ${n} flowers visible`, () => {
    const f = arrange({ blooms: mix(n), decor: none, shape, seed: 7 }).items.filter((i) => i.kind === 'flower');
    let bad = 0;
    for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) if (Math.hypot(f[a]!.x - f[b]!.x, f[a]!.y - f[b]!.y) < 0.4 * (f[a]!.size + f[b]!.size) / 2) bad++;
    assert.ok(bad <= Math.ceil(n * 0.07), `${bad} hidden pairs`);
  });
}

test('no sprig hangs in the air: every stem end is behind a bloom or in the paper', () => {
  let all = 0; let loose = 0;
  for (const shape of SHAPES) for (const n of [1, 2, 3, 5, 9, 16, 40]) for (let seed = 1; seed <= 8; seed++) {
    const { items, wrapScale } = arrange({ blooms: mix(n), decor: { ...none, gypsophila: 1, greenery: 3, leaves: 1, filler: 2 }, shape, seed });
    items.forEach((i, at) => {
      if (i.kind !== 'decor') return;
      const a = assetOf(i)!; const h = (i.size * a.h) / a.w; const x = i.x - Math.sin(i.rot) * h * 0.4; const y = i.y + Math.cos(i.rot) * h * 0.4;
      const behind = items.some((f, k) => f.kind === 'flower' && (f.over === i.over ? k > at : f.over) && Math.hypot(f.x - x, f.y - y) < f.size * 0.5);
      all++; if (!behind && (i.over || y < rimAt(x, wrapScale))) loose++;
    });
  }
  assert.ok(all > 3000 && loose <= all * 0.005, `${loose} of ${all}`);
});
