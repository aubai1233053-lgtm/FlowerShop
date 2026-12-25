import { flowers } from '../lib/catalog';
import type { DecorId } from '../lib/types';

/** n flowers of all kinds and colours. */
export const mix = (n: number) => Array.from({ length: n }, (_, i) => { const f = flowers[i % flowers.length]!; return { flower: f.id, color: f.colors[i % f.colors.length]! }; });
/** No decorations. */
export const none: Record<DecorId, number> = { gypsophila: 0, greenery: 0, leaves: 0, filler: 0, pearls: 0, butterflies: 0 };
