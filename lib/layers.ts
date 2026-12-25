import { rearranged, refit, viewScale } from './engine/arrange';
import { assetsFor, keyOf } from './engine/images';
import { uid } from './engine/random';
import type { Design, Item } from './types';

const touching = (a: Item, b: Item) => Math.hypot(a.x - b.x, a.y - b.y) < (a.size + b.size) * 0.42;

/** Moves an item past the next one it overlaps, so every press has a visible effect. */
export function layer(d: Design, id: string, dir: 1 | -1): Design {
  const at = d.items.findIndex((i) => i.id === id); const it = d.items[at];
  if (!it) return d;
  const items = d.items.filter((i) => i.id !== id);
  let to = -1;
  if (dir === 1) { for (let n = at; n < items.length; n++) if (items[n]!.over === it.over && touching(items[n]!, it)) { to = n + 1; break; } }
  else { for (let n = at - 1; n >= 0; n--) if (items[n]!.over === it.over && touching(items[n]!, it)) { to = n; break; } }
  let moved = it;
  if (to === -1) {
    // Nothing left to pass inside the paper: step out in front of it, or back inside.
    if (dir === 1 && !it.over) { moved = { ...it, over: true }; to = items.length; }
    else if (dir === -1 && it.over) { moved = { ...it, over: false }; to = items.length; }
    else return d;
  }
  items.splice(to, 0, moved);
  return { ...d, manual: true, items };
}

export function duplicate(d: Design, id: string): { design: Design; id: string } | undefined {
  const at = d.items.findIndex((i) => i.id === id); const it = d.items[at];
  if (!it) return undefined;
  // Another photo of the same flower, seen from the same side, so that the two are not twins.
  const list = assetsFor(keyOf(it)); const n = Math.max(1, list.length); const now = list[it.variant % n];
  const step = list.findIndex((_, k) => k > 0 && list[(it.variant + k) % n]!.view === now?.view); const variant = (it.variant + Math.max(0, step)) % n;
  const copy: Item = { ...it, id: uid(), variant, size: (it.size * viewScale(list[variant])) / viewScale(now), flip: step > 0 ? it.flip : !it.flip, x: Math.min(it.x + it.size * 0.45, 985), y: Math.max(it.y - it.size * 0.12, 15), rot: it.rot + 0.25 };
  const items = [...d.items]; items.splice(at + 1, 0, copy);
  return { design: { ...d, manual: true, items }, id: copy.id };
}
/** Takes an item away, and the paper with it when it becomes much too large. With the last one of its kind, a decoration also leaves the order. */
export function without(d: Design, id: string): Design {
  const it = d.items.find((i) => i.id === id); if (!it) return d;
  const items = d.items.filter((i) => i.id !== id); const last = it.kind === 'decor' && !items.some((i) => i.kind === 'decor' && i.ref === it.ref);
  const rest: Design = { ...d, manual: true, items, ...(last ? { decor: { ...d.decor, [it.ref]: 0 } } : {}) };
  return it.kind === 'flower' ? refitted(rest, d) : rest;
}
/** Without its last flower a bouquet starts afresh: the next flowers are arranged again. */
export const refitted = (d: Design, old: Design): Design => (d.items.some((i) => i.kind === 'flower') ? refit(d, old) : rearranged(d));
export const patchItem = (d: Design, id: string, fn: (i: Item) => Partial<Item>): Design => {
  const it = d.items.find((i) => i.id === id); if (!it) return d;
  const to = { ...it, ...fn(it) }; if (Object.keys(to).every((k) => to[k as keyof Item] === it[k as keyof Item])) return d; // nothing changed, nothing to undo
  return { ...d, manual: true, items: d.items.map((i) => (i === it ? to : i)) };
};
