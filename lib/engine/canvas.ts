export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
/** Gives the memory of canvases back at once. Phones allow all canvases of a page only a limited amount, and tidy up late. */
export const free = (...list: (HTMLCanvasElement | undefined)[]) => { for (const c of list) if (c) c.width = c.height = 0; };

/** Keeps the most recently used things, up to a limit, and lets go of the others. */
export function shelf<T>(limit: number, drop: (v: T) => void) {
  const all = new Map<string, T>();
  return {
    get(key: string) { const v = all.get(key); if (v !== undefined) { all.delete(key); all.set(key, v); } return v; },
    put(key: string, v: T) { all.set(key, v); for (const [k, old] of all) { if (all.size <= limit) break; all.delete(k); drop(old); } return v; },
    clear() { all.forEach(drop); all.clear(); },
  };
}
export function ctx2d(c: HTMLCanvasElement, read = false) {
  const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
  if (!x) throw new Error('Canvas is not available');
  return x;
}

/** '#rrggbb' as three numbers from 0 to 255. */
export const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
