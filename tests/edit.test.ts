import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headOf, insertBloom, inView, rimAt, TIE, WORLD, withDecor } from '../lib/engine/arrange';
import { assetOf } from '../lib/engine/images';
import { duplicate, layer, patchItem, without } from '../lib/layers';
import { presets } from '../lib/presets';
import { countFlowers, countOf, designFrom, useStudio } from '../lib/store';
import { SHAPES, type Design } from '../lib/types';
import { none } from './helpers';

test('store: add, remove, undo, redo, limit', () => {
  const s = useStudio.getState; s().reset();
  assert.ok(s().addFlower('rose', 'red')); s().addFlower('rose', 'red'); s().addFlower('tulip', 'white');
  assert.equal(countOf(s().design, 'rose', 'red'), 2); s().removeFlower('rose', 'red'); assert.equal(countFlowers(s().design), 2);
  s().undo(); assert.equal(countFlowers(s().design), 3); s().undo(); assert.equal(countFlowers(s().design), 2); s().redo(); assert.equal(countFlowers(s().design), 3);
  for (let i = 0; i < 70; i++) s().addFlower('daisy', 'white');
  assert.equal(countFlowers(s().design), 60); assert.equal(s().addFlower('rose', 'red'), false);
});
test('hand-placed flowers stay put when adding flowers and decorations', () => {
  let d: Design = { ...designFrom([['rose', 'red', 5]], { shape: 'round', seed: 1 }), manual: true };
  const places = (q: Design) => new Map(q.items.filter((i) => i.kind === 'flower').map((i) => [i.id, [Math.round(((i.x - TIE.x) / q.wrapScale) * 1e3), Math.round(((i.y - TIE.y) / q.wrapScale) * 1e3)]])); const pos = places(d);
  d = insertBloom(d, 'peony', 'blush'); d = withDecor(d, 'pearls', 2); d = withDecor(d, 'greenery', 0);
  const now = places(d); for (const [id, p] of pos) assert.deepEqual(now.get(id), p); // in the paper, which grows with the bouquet
  assert.equal(d.items.filter((i) => i.ref === 'greenery').length, 0); assert.ok(d.items.some((i) => i.ref === 'pearls')); assert.equal(countFlowers(d), 6);
});
test('the paper grows with a hand-edited bouquet, and new blooms stay in view', () => {
  for (const shape of SHAPES) {
    let d: Design = { ...designFrom([['rose', 'red', 3]], { shape, seed: 4 }), manual: true }; const before = d.wrapScale;
    for (let i = 0; i < 20; i++) d = insertBloom(d, i % 2 ? 'peony' : 'tulip', 'pink');
    const usual = designFrom([['rose', 'red', 3], ['peony', 'pink', 10], ['tulip', 'pink', 10]], { shape, seed: 4 }).wrapScale;
    assert.ok(d.wrapScale >= before && Math.abs(d.wrapScale - usual) < 0.02, `${shape}: paper ${d.wrapScale.toFixed(2)}, usually ${usual.toFixed(2)}`);
    const f = d.items.filter((i) => i.kind === 'flower'); const seen = inView(f.map(headOf), d.wrapScale).sort((p, q) => p - q);
    assert.ok(seen[Math.floor(seen.length / 4)]! > 0.3 && f.every((i) => i.x > 0 && i.x < WORLD.w && i.y > 0), `${shape}: ${seen.slice(0, 6).map((v) => v.toFixed(2))}`);
  }
});
test('a decoration added by hand fits the paper of the bouquet, whatever its size', () => {
  const d: Design = { ...designFrom([['rose', 'red', 24]], { shape: 'round', seed: 1 }), manual: true }; const few: Design = { ...d, items: d.items.filter((i) => i.kind === 'flower').slice(0, 4) };
  for (const i of withDecor(few, 'greenery', 3).items) if (i.kind === 'decor') assert.ok(TIE.y - i.y > 250 * d.wrapScale, `${i.ref} at ${Math.round(i.y)}`);
});
test('the last removed decoration also leaves the order', () => {
  let d = designFrom([['rose', 'red', 5]], { shape: 'round', seed: 1, decor: { ...none, pearls: 1, greenery: 1 } });
  for (const i of d.items.filter((q) => q.ref === 'pearls')) d = without(d, i.id);
  assert.equal(d.decor.pearls, 0); assert.equal(d.decor.greenery, 1); assert.ok(d.manual); assert.equal(countFlowers(d), 5);
});
test('a copy shows another photo from the same side, in the same size', () => {
  const d = designFrom([['rose', 'red', 6]], { shape: 'round', seed: 3, decor: none }); let other = 0;
  for (const i of d.items) { const c = duplicate(d, i.id)!; const q = c.design.items.find((k) => k.id === c.id)!; assert.equal(assetOf(q)!.view, assetOf(i)!.view); assert.ok(Math.abs(q.size / i.size - 1) < 0.35); if (assetOf(q)!.src !== assetOf(i)!.src) other++; }
  assert.ok(other >= 2, `${other} of 6 copies differ`);
});
test('layering passes neighbours and can leave the paper', () => {
  let d = designFrom([['rose', 'red', 8]], { shape: 'round', seed: 2, decor: { ...none, greenery: 0 } }); const id = d.items[0]!.id;
  for (let i = 0; i < 20; i++) d = layer(d, id, 1);
  assert.equal(d.items.at(-1)!.id, id); assert.ok(d.items.at(-1)!.over);
  for (let i = 0; i < 20; i++) d = layer(d, id, -1);
  assert.equal(d.items.find((i) => i.id === id)!.over, false);
});
test('the minus button keeps the flowers in front of a hand-made bouquet', () => {
  const s = () => useStudio.getState(); s().load(designFrom([['rose', 'red', 25]], { shape: 'round', seed: 3 })); s().commit((d) => ({ ...d, manual: true }));
  const order = () => s().design.items.filter((i) => i.kind === 'flower').map((i) => i.id); const all = order();
  for (let n = 0; n < 13; n++) s().removeFlower('rose', 'red'); assert.deepEqual(order(), all.slice(13));
});

test('the paper of a hand-made bouquet follows when many flowers leave it, and one flower fewer moves nothing', () => {
  const s = () => useStudio.getState(); s().load(designFrom([['rose', 'red', 25]], { shape: 'round', seed: 3 })); s().commit((d) => ({ ...d, manual: true })); const start = s().design; const first = start.items.find((i) => i.kind === 'flower')!;
  const one = without(start, first.id); assert.equal(one.wrapScale, start.wrapScale); assert.deepEqual(one.items, start.items.filter((i) => i.id !== first.id));
  for (let n = 0; n < 15; n++) s().removeFlower('rose', 'red'); const few = s().design; const fresh = designFrom([['rose', 'red', 10]], { shape: 'round', seed: 3 });
  assert.ok(few.wrapScale < start.wrapScale * 0.9 && few.wrapScale >= fresh.wrapScale, `${few.wrapScale}`); for (const i of few.items) assert.ok(i.kind === 'decor' || i.size === start.items.find((q) => q.id === i.id)!.size);
  for (let n = 0; n < 40; n++) { s().addFlower('rose', 'red'); s().removeFlower('rose', 'red'); } assert.ok(s().design.wrapScale <= few.wrapScale * 1.001, 'adding and removing does not let it run away');
});

test('undo and redo keep a flower selected as long as it is there', () => {
  const s = () => useStudio.getState(); const roses = () => s().design.items.filter((i) => i.kind === 'flower').map((i) => i.id);
  s().reset(); s().addFlower('rose', 'red'); const [first] = roses(); s().addFlower('rose', 'red'); const second = roses().find((id) => id !== first)!;
  s().select(second); s().commit((d) => ({ ...d, items: d.items.map((i) => (i.id === second ? { ...i, x: i.x + 9 } : i)) }));
  s().undo(); assert.equal(s().selected, second); s().redo(); assert.equal(s().selected, second);
  s().undo(); s().undo(); assert.deepEqual(roses(), [first]); assert.equal(s().selected, null);
});

test('loading a bouquet over another one is announced and can be undone', () => {
  const s = useStudio.getState(); s.reset(); s.addFlower('iris', 'blue'); const before = useStudio.getState().design;
  s.load(designFrom([['rose', 'red', 3]], { shape: 'round', seed: 1 })); assert.equal(useStudio.getState().replaced, true); s.undo(); assert.deepEqual(useStudio.getState().design, before);
  s.reset(); s.load(designFrom([['rose', 'red', 3]], { shape: 'round', seed: 1 })); assert.equal(useStudio.getState().replaced, false);
});

test('flowers that shrank to make room grow again when the others leave; those made small by hand stay small', () => {
  const s = () => useStudio.getState(); const middle = (d: Design) => { const v = d.items.filter((i) => i.kind === 'flower').map((i) => i.size).sort((a, b) => a - b); return v[v.length >> 1]!; };
  s().load(designFrom([['rose', 'red', 12]], { shape: 'round', seed: 5 })); s().commit((d) => ({ ...d, manual: true })); const before = middle(s().design);
  for (let n = 0; n < 30; n++) s().addFlower('rose', 'white'); const full = middle(s().design); for (let n = 0; n < 30; n++) s().removeFlower('rose', 'white');
  assert.ok(full < before * 0.75, `${full} of ${before}`); assert.ok(middle(s().design) > before * 0.82, `${middle(s().design)} of ${before}`);
  s().commit((d) => ({ ...d, items: d.items.map((i) => ({ ...i, size: i.size * 0.5 })) })); const small = middle(s().design); s().removeFlower('rose', 'red'); assert.ok(middle(s().design) < small * 1.12);
});
test('after the only flower of a hand-made bouquet is gone, new flowers are arranged again', () => {
  const s = () => useStudio.getState();
  for (const away of [() => s().removeFlower('rose', 'red'), () => s().commit((d) => without(d, d.items.find((i) => i.kind === 'flower')!.id))]) {
    s().reset(); s().addFlower('rose', 'red'); s().commit((d) => ({ ...d, manual: true })); away(); assert.equal(countFlowers(s().design), 0); assert.equal(s().design.items.length, 0, 'no greenery stays behind');
    for (let n = 0; n < 5; n++) s().addFlower('rose', 'pink'); assert.equal(s().design.manual, false); assert.equal(countFlowers(s().design), 5);
  }
});
test('a change that changes nothing leaves no step to undo', () => {
  const s = () => useStudio.getState(); s().load(designFrom([['rose', 'red', 3]], { shape: 'round', seed: 5 })); const start = s().design; const { id } = start.items[0]!;
  s().commit((d) => patchItem(d, id, (i) => ({ size: i.size }))); assert.equal(s().design, start); assert.notEqual(s().past.at(-1), start); s().commit((d) => patchItem(d, id, (i) => ({ size: i.size + 1 }))); assert.equal(s().past.at(-1), start);
});
test('no sprig or pearl hangs in the air when the flowers in front of it are taken out by hand', () => {
  for (const [n, make] of presets.entries()) {
    let d: Design = { ...make(), manual: true }; const kinds = [...new Set(d.items.filter((i) => i.kind === 'flower').map((i) => `${i.ref}-${i.color}`))].slice(0, 2);
    for (const i of d.items) if (kinds.includes(`${i.ref}-${i.color}`)) d = without(d, i.id);
    const blooms = d.items.map((i, at) => ({ i, at })).filter(({ i }) => i.kind === 'flower').map(({ i, at }) => ({ at, ...headOf(i) }));
    d.items.forEach((i, at) => {
      if (i.kind !== 'decor' || i.ref === 'butterflies') return; const a = assetOf(i)!; const h = (i.size * a.h) / a.w; const x = i.x - Math.sin(i.rot) * h * 0.4; const y = i.y + Math.cos(i.rot) * h * 0.4;
      assert.ok(y > rimAt(x, d.wrapScale) - 12 || blooms.some((b) => b.at > at && Math.hypot(b.x - x, b.y - y) < b.r * 1.12), `bouquet ${n + 1}: ${i.ref} at ${Math.round(i.x)}, ${Math.round(i.y)}`);
    });
  }
});
