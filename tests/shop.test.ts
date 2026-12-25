import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flowerById } from '../lib/catalog';
import { filterFlowers } from '../lib/filter';
import { whatsappMessage, whatsappUrl } from '../lib/export';
import { cardText, dictionaries, flowerName, lineText } from '../lib/i18n';
import { presets } from '../lib/presets';
import { designFrom, emptyDesign, linesOf, newBouquetId, sanitize } from '../lib/store';
import { SHAPES } from '../lib/types';

test('saved designs survive a round trip; damaged ones are rejected or repaired', () => {
  const plain = (x: object) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v)));
  for (const d of [...presets.map((p) => p()), ...SHAPES.flatMap((shape) => [1, 60].map((n) => designFrom([['peony', 'pink', n]], { shape, seed: 2 })))]) assert.deepEqual(plain(sanitize(JSON.parse(JSON.stringify(d)))!), plain(d));
  assert.equal(sanitize(null), undefined); assert.equal(sanitize({ v: 9, items: [] }), undefined);
  const odd = sanitize({ v: 2, items: [{ kind: 'flower', ref: 'rose', color: 'green' }, { kind: 'flower', ref: '__proto__' }, { kind: 'flower', ref: 'rose', color: 'red', x: 'a', size: 1e9 }], wrap: { style: '<x>' }, card: { text: 'a'.repeat(999) } })!;
  assert.equal(odd.items.length, 1); assert.equal(odd.wrap.style, 'classic'); assert.equal(odd.card.text.length, 180); assert.ok(odd.items[0]!.size <= 600);
});
test('a bouquet saved with the old photos keeps its flowers and is arranged again', () => {
  const d = presets[1]!(); const old = sanitize({ ...JSON.parse(JSON.stringify(d)), v: 1, manual: true, wrapScale: 0.6, items: d.items.map((i) => ({ ...i, x: 500, y: 500 })) })!;
  assert.deepEqual(linesOf(old), linesOf(d)); assert.equal(old.v, 2); assert.equal(old.manual, false); assert.deepEqual(old.decor, d.decor); assert.ok(old.wrapScale > 0.7 && new Set(old.items.map((i) => Math.round(i.x))).size > 10);
});
test('bouquet references are well formed and unique', () => {
  const ids = new Set(Array.from({ length: 4000 }, newBouquetId)); assert.ok(ids.size >= 3998); // two of 887 million can be the same
  for (const i of ids) assert.match(i, /^EFS-\d{4}-[2-9A-HJKMNP-Z]{6}$/);
});
test('WhatsApp message carries the whole order in both languages', () => {
  const d = { ...designFrom([['rose', 'red', 5], ['tulip', 'white', 3], ['peony', 'pink', 1]], { shape: 'round', seed: 1 }), card: { ...emptyDesign().card, on: true, text: 'With love & 100% joy' } };
  const m = whatsappMessage(dictionaries.en, d, 'EFS-2026-ABCDEF');
  for (const q of ['EFS-2026-ABCDEF', '5 Red Roses', '3 White Tulips', '1 Pink Peony', 'Burgundy classic paper', 'Champagne satin, classic bow', 'With love & 100% joy', 'how much']) assert.ok(m.includes(q), q);
  const a = whatsappMessage(dictionaries.ar, d, 'EFS-2026-ABCDEF'); for (const q of ['5 × جوري أحمر', 'EFS-2026-ABCDEF', 'ورق كلاسيكي']) assert.ok(a.includes(q), q);
  assert.equal(new URL(whatsappUrl('964', m)).searchParams.get('text'), m);
});
test('the Arabic message separates decorations with an Arabic comma', () => {
  const d = { ...designFrom([['rose', 'red', 3]], { shape: 'round', seed: 1 }), decor: { ...emptyDesign().decor, greenery: 1, gypsophila: 1 } };
  // The browser receives a copy of the dictionary, not the module itself.
  assert.match(whatsappMessage(structuredClone(dictionaries.ar), d, 'EFS-2026-ABCDEF'), /\)، /); assert.match(whatsappMessage(dictionaries.en, d, 'EFS-2026-ABCDEF'), /\), /);
});
test('search works in English and Arabic, with filters', () => {
  const base = { query: '', family: 'all', color: 'any', sort: 'popular' } as const; const ids = (p: object) => filterFlowers({ ...base, ...p }).map((f) => f.id);
  assert.equal(ids({}).length, 15); assert.deepEqual(ids({ query: 'PEON' }), ['peony']); assert.deepEqual(ids({ query: 'اوركيد' }), ['orchid']); assert.ok(ids({ query: 'babys breath' }).includes('gypsophila'));
  for (const [q, f] of [['وردة', 'rose'], ['ورود', 'rose'], ['وردة حمراء', 'rose'], ['الجوري', 'rose'], ['عباد الشمس', 'sunflower'], ['دوار الشمس', 'sunflower'], ['فاوانيا بيضاء', 'peony'], ['شقائق النعمان', 'anemone'], ['gypsophila', 'gypsophila'], ['هورتنسيا', 'hydrangea'], ['زنبقة', 'lily'], ['زنابق', 'lily'], ['قرنفلة', 'carnation'], ['سوسنات', 'iris'], ['زهرة التوليب', 'tulip'], ['وردة التوليب', 'tulip'], ['أوركيدة بيضاء', 'orchid'], ['نفس الطفل', 'gypsophila'], ['أنيمون بيضاء', 'anemone'], ['شقائق نعمان', 'anemone'], ['ورد', 'rose'], ['red roses', 'rose'], ['tulip flowers', 'tulip']]) assert.deepEqual(ids({ query: q }), [f], q);
  assert.equal(ids({ query: 'زهور' }).length, 15); assert.equal(ids({ query: 'flowers' }).length, 15); assert.deepEqual(ids({ query: 'زهور زرقاء' }), ids({ color: 'blue' })); assert.deepEqual(ids({ query: 'maroon' }), ids({ color: 'burgundy' }));
  for (const name of ['الجوري', 'التوليب', 'الزنبق', 'الأوركيد', 'الورد']) for (let n = 3; n <= name.length; n++) assert.ok(ids({ query: name.slice(0, n) }).length, `results at every letter: ${name.slice(0, n)}`);
  assert.ok(ids({ color: 'blue' }).every((i) => flowerById[i].colors.includes('blue'))); assert.equal(ids({ query: 'zzz' }).length, 0); assert.equal(ids({ sort: 'recent' })[0], 'iris');
});
test('dictionaries have the same keys and no empty strings', () => {
  const keys = (o: unknown, p = ''): string[] => typeof o === 'string' ? (assert.ok(o.trim(), p), [p]) : Object.entries(o as object).flatMap(([k, v]) => keys(v, `${p}.${k}`));
  const { feminine, ...arabic } = dictionaries.ar; assert.ok(feminine);
  assert.deepEqual(keys(arabic).sort(), keys(dictionaries.en).sort());
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(); const walk = (a: unknown, b: unknown, p = ''): void => { if (typeof a === 'string') assert.equal(holes(a), holes(b as string), p); else for (const k of Object.keys(a as object)) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${p}.${k}`); };
  walk(dictionaries.en, dictionaries.ar);
});
test('Arabic colours agree with feminine flower names and ribbon materials', () => {
  assert.equal(flowerName(dictionaries.ar, 'hydrangea', 'blue'), 'هيدرانجيا زرقاء'); assert.equal(flowerName(dictionaries.ar, 'rose', 'red'), 'جوري أحمر');
  assert.equal(lineText(dictionaries.ar, { flower: 'anemone', color: 'white', count: 3 }), '3 × أنيمون أبيض'); assert.equal(flowerName(dictionaries.en, 'hydrangea', 'blue'), 'Blue Hydrangea');
});
test('a blank card is not the same as no card', () => {
  const d = designFrom([['rose', 'red', 3]], { shape: 'round', seed: 1 }); const blank = { ...d, card: { ...d.card, on: true, text: '  ' } };
  for (const t of [dictionaries.en, dictionaries.ar]) { assert.equal(cardText(t, d), t.final.noMessage); assert.equal(cardText(t, blank), t.final.blankCard); assert.ok(whatsappMessage(t, blank, 'EFS-2026-ABCDEF').includes(t.final.blankCard)); assert.ok(!whatsappMessage(t, d, 'EFS-2026-ABCDEF').includes(t.final.blankCard)); }
});
