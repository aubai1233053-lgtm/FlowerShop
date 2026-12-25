'use client';
import { create } from 'zustand';
import { BOUQUET_ID_PREFIX, LIMITS } from './config';
import { flowerById } from './catalog';
import { arrange, insertBloom, rearranged, withDecor } from './engine/arrange';
import { newSeed, uid } from './engine/random';
import { refitted } from './layers';
import {
  BACKGROUNDS, CARD_COLORS, CARD_FONTS, CARD_STYLES, COLOR_IDS, DECOR_IDS, FLOWER_IDS, RIBBON_COLORS, RIBBON_MATERIALS, RIBBON_PLACEMENTS, RIBBON_STYLES, SHAPES, WRAP_COLORS, WRAP_STYLES,
  type ColorId, type DecorId, type Design, type FlowerId, type FlowerLine, type Item, type Shape,
} from './types';

const KEY = 'elegant-flower-shop:design:v1';
const HISTORY = 60;

export const emptyDesign = (): Design => ({
  v: 2, items: [], shape: 'round', seed: 7, manual: false, wrapScale: 0.8,
  wrap: { style: 'classic', color: 'burgundy' },
  ribbon: { on: true, style: 'classic', color: 'champagne', material: 'satin', size: 0.9, placement: 'center' },
  decor: { gypsophila: 0, greenery: 1, leaves: 0, filler: 0, pearls: 0, butterflies: 0 },
  card: { on: false, text: '', style: 'bordered', font: 'serif', color: 'ivory', x: 765, y: 1010 },
  background: 'ivory',
});

export function linesOf(d: Design): FlowerLine[] {
  const m = new Map<string, FlowerLine>();
  for (const i of d.items) {
    if (i.kind !== 'flower' || !i.color) continue;
    const k = `${i.ref}-${i.color}`; const l = m.get(k);
    if (l) l.count++; else m.set(k, { flower: i.ref as FlowerId, color: i.color, count: 1 });
  }
  const rank = (l: FlowerLine) => FLOWER_IDS.indexOf(l.flower) * 100 + COLOR_IDS.indexOf(l.color);
  return [...m.values()].sort((a, b) => rank(a) - rank(b));
}
export const countFlowers = (d: Design) => d.items.reduce((n, i) => n + (i.kind === 'flower' ? 1 : 0), 0);
export const countOf = (d: Design, f: FlowerId, c: ColorId) => d.items.reduce((n, i) => n + (i.kind === 'flower' && i.ref === f && i.color === c ? 1 : 0), 0);

export function designFrom(lines: [FlowerId, ColorId, number][], patch: Partial<Design> & { shape: Shape; seed: number }): Design {
  const d = { ...emptyDesign(), ...patch };
  const blooms = lines.flatMap(([flower, color, n]) => Array.from({ length: n }, () => ({ flower, color })));
  const r = arrange({ blooms, decor: d.decor, shape: d.shape, seed: d.seed });
  return { ...d, items: r.items, wrapScale: r.wrapScale };
}

// ---------------------------------------------------------------- persistence
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
const num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Browser storage can be edited or outdated, so every field is checked before use. */
export function sanitize(raw: unknown): Design | undefined {
  const r = obj(raw);
  if ((r.v !== 1 && r.v !== 2) || !Array.isArray(r.items)) return undefined;
  const e = emptyDesign();
  const w = obj(r.wrap); const b = obj(r.ribbon); const dc = obj(r.decor); const c = obj(r.card);
  const items: Item[] = [];
  for (const q of r.items.slice(0, 200)) {
    const i = obj(q); const flower = i.kind === 'flower';
    if (flower ? !FLOWER_IDS.includes(i.ref as FlowerId) || !flowerById[i.ref as FlowerId].colors.includes(i.color as ColorId) : !DECOR_IDS.includes(i.ref as DecorId)) continue;
    items.push({
      id: uid(), kind: flower ? 'flower' : 'decor', ref: String(i.ref), ...(flower ? { color: i.color as ColorId } : {}), variant: Math.round(num(i.variant, 0, 1000, 0)),
      x: num(i.x, 0, 1000, 500), y: num(i.y, 0, 1250, 500), size: num(i.size, 20, 600, 120), rot: num(i.rot, -50, 50, 0),
      tilt: num(i.tilt, 0, 0.5, 0), tiltDir: num(i.tiltDir, -10, 10, 0), flip: i.flip === true, over: i.over === true,
    });
  }
  const d: Design = {
    v: 2, items, shape: oneOf(SHAPES, r.shape, e.shape), seed: num(r.seed, 0, 0xffffffff, 7), manual: r.manual === true, wrapScale: num(r.wrapScale, 0.5, 1.3, 0.8),
    wrap: { style: oneOf(WRAP_STYLES, w.style, e.wrap.style), color: oneOf(WRAP_COLORS, w.color, e.wrap.color) },
    ribbon: { on: b.on !== false, style: oneOf(RIBBON_STYLES, b.style, e.ribbon.style), color: oneOf(RIBBON_COLORS, b.color, e.ribbon.color), material: oneOf(RIBBON_MATERIALS, b.material, e.ribbon.material), size: num(b.size, 0.5, 1.4, 0.9), placement: oneOf(RIBBON_PLACEMENTS, b.placement, 'center') },
    decor: Object.fromEntries(DECOR_IDS.map((k) => [k, Math.round(num(dc[k], 0, 3, 0))])) as Design['decor'],
    card: { on: c.on === true, text: typeof c.text === 'string' ? c.text.slice(0, LIMITS.message) : '', style: oneOf(CARD_STYLES, c.style, 'bordered'), font: oneOf(CARD_FONTS, c.font, 'serif'), color: oneOf(CARD_COLORS, c.color, 'ivory'), x: num(c.x, 0, 1000, 765), y: num(c.y, 0, 1250, 1010) },
    background: oneOf(BACKGROUNDS, r.background, 'ivory'),
  };
  return r.v === 1 && countFlowers(d) ? rearranged(d) : d; // version 1 was arranged for other photos
}

// ------------------------------------------------------------------ reference
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L: easy to read out on the phone
/** Random reference from ~887 million values per year. It names a design; it is not stored on a server. */
export function newBouquetId() {
  const out: string[] = [];
  while (out.length < 6) for (const n of crypto.getRandomValues(new Uint8Array(12))) if (n < 248 && out.length < 6) out.push(ALPHABET[n % 31]!);
  return `${BOUQUET_ID_PREFIX}-${new Date().getFullYear()}-${out.join('')}`;
}
const print = (d: Design) => JSON.stringify([d.items.map((i) => [i.ref, i.color, i.variant, Math.round(i.x), Math.round(i.y), Math.round(i.size), i.rot.toFixed(2), i.over, i.flip]), d.wrap, d.ribbon, d.card, d.decor]);

// ---------------------------------------------------------------------- store
interface Finished { id: string; print: string }
interface State {
  design: Design;
  past: Design[];
  future: Design[];
  selected: string | null;
  hydrated: boolean;
  finished: Finished | null;
  /** A loaded bouquet took the place of another one, which undo brings back. */
  replaced: boolean;
  hydrate: () => void;
  /** Records one undoable step. */
  commit: (fn: (d: Design) => Design) => void;
  /** Changes the design without a history step, for live dragging and typing. */
  live: (fn: (d: Design) => Design) => void;
  /** Stores the state from before a drag as one undoable step. */
  checkpoint: (before: Design) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  select: (id: string | null) => void;
  addFlower: (f: FlowerId, c: ColorId) => boolean;
  removeFlower: (f: FlowerId, c: ColorId) => void;
  setDecor: (id: DecorId, level: number) => void;
  setShape: (s: Shape) => void;
  shuffle: () => void;
  load: (d: Design) => void;
  finish: () => string;
}

/** What is in the browser's storage, checked. */
function read(raw: string | null): { design?: Design; text?: string; finished: Finished | null } {
  const q = JSON.parse(raw ?? 'null'); const id = q?.finished?.id;
  return { design: sanitize(q?.design), text: JSON.stringify(q?.design), finished: typeof id === 'string' && /^[A-Z]+-\d{4}-[A-Z0-9]{6}$/.test(id) ? { id, print: String(q.finished.print) } : null };
}
/** The text this tab wrote or read last. While it is taken over, there is nothing to save. */
let stored: string | null = null; let taking = false;

/** A flower stays selected for as long as it is part of the bouquet. */
const still = (d: Design, id: string | null) => (d.items.some((i) => i.id === id) ? id : null);

export const useStudio = create<State>((set, get) => ({
  design: emptyDesign(), past: [], future: [], selected: null, hydrated: false, finished: null, replaced: false,

  hydrate: () => {
    if (get().hydrated) return;
    let got: ReturnType<typeof read> = { finished: null };
    try { stored = localStorage.getItem(KEY); got = read(stored); } catch { /* unreadable storage: start fresh */ }
    taking = true; set({ hydrated: true, ...(got.design ? { design: got.design, finished: got.finished } : {}) }); taking = false;
  },

  commit: (fn) => {
    const { design, past } = get(); const next = fn(design);
    if (next === design) return;
    set({ design: next, past: [...past.slice(-HISTORY + 1), design], future: [], selected: still(next, get().selected) });
  },
  live: (fn) => set({ design: fn(get().design) }),
  checkpoint: (before) => { if (before !== get().design) set({ past: [...get().past.slice(-HISTORY + 1), before], future: [] }); },
  undo: () => { const { past, design, future, selected } = get(); const p = past.at(-1); if (p) set({ design: p, past: past.slice(0, -1), future: [design, ...future], selected: still(p, selected) }); },
  redo: () => { const { past, design, future, selected } = get(); const f = future[0]; if (f) set({ design: f, past: [...past, design], future: future.slice(1), selected: still(f, selected) }); },
  reset: () => { get().commit(() => ({ ...emptyDesign(), seed: newSeed() })); set({ selected: null }); },
  select: (selected) => set({ selected }),

  addFlower: (f, c) => {
    if (countFlowers(get().design) >= LIMITS.flowers) return false;
    get().commit((d) => {
      if (d.manual) return insertBloom(d, f, c);
      const added: Item = { id: uid(), kind: 'flower', ref: f, color: c, variant: 0, x: 0, y: 0, size: 0, rot: 0, tilt: 0, tiltDir: 0, flip: false, over: false };
      return rearranged({ ...d, items: [...d.items, added] });
    });
    return true;
  },
  removeFlower: (f, c) => get().commit((d) => {
    // Arranged by hand, the one furthest back goes: the flowers in front hold the middle together.
    const same = (i: Item) => i.kind === 'flower' && i.ref === f && i.color === c; const at = d.manual ? d.items.findIndex(same) : d.items.findLastIndex(same);
    if (at === -1) return d;
    const next = { ...d, items: d.items.filter((_, n) => n !== at) };
    return d.manual ? refitted(next, d) : rearranged(next);
  }),
  setDecor: (id, level) => get().commit((d) => (d.decor[id] === level ? d : withDecor(d, id, level))),
  setShape: (shape) => get().commit((d) => (d.shape === shape ? d : rearranged({ ...d, shape }))),
  shuffle: () => get().commit((d) => rearranged(d, newSeed())),
  load: (design) => { const replaced = countFlowers(get().design) > 0; get().commit(() => ({ ...design, items: design.items.map((i) => ({ ...i, id: uid() })) })); set({ selected: null, replaced }); },

  finish: () => {
    const { design, finished } = get(); const p = print(design);
    if (finished?.print === p) return finished.id;
    const id = newBouquetId();
    set({ finished: { id, print: p } });
    return id;
  },
}));

if (typeof window !== 'undefined') {
  let timer: ReturnType<typeof setTimeout> | undefined; let taken: Design | undefined;
  const save = () => {
    clearTimeout(timer); timer = undefined; const { design, finished, hydrated } = useStudio.getState();
    if (!hydrated) return;
    try { const s = JSON.stringify({ design, finished }); localStorage.setItem(KEY, s); stored = s; } catch { /* private mode or full storage: the design still works in memory */ }
  };
  /** Another tab, or a later page of this one, saved a newer bouquet: show that one. Undo brings the earlier one back. */
  const follow = () => {
    const s = useStudio.getState(); if (timer || !s.hydrated) return;
    try {
      const raw = localStorage.getItem(KEY); if (!raw || raw === stored) return;
      stored = raw; const { design, text, finished } = read(raw); if (!design) return;
      taking = true; if (text === JSON.stringify(s.design)) return useStudio.setState({ finished }); // the same bouquet: nothing to undo
      useStudio.setState({ design, finished, selected: null, future: [], past: s.design === taken ? s.past : [...s.past.slice(-HISTORY + 1), s.design] }); taken = design;
    } catch { /* unreadable: keep what is here */ } finally { taking = false; }
  };
  useStudio.subscribe((s, p) => {
    if (taking || (s.design === p.design && s.finished === p.finished)) return;
    clearTimeout(timer); timer = setTimeout(save, 250);
  });
  // Only when this tab has a change of its own to save: another one may hold a newer bouquet.
  window.addEventListener('pagehide', () => { if (timer) save(); });
  window.addEventListener('storage', (e) => { if (e.key === KEY) follow(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) follow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') follow(); });
}
