import { designFrom, emptyDesign } from './store';
import type { Design } from './types';

const base = emptyDesign();

/** Starting points shown on the empty canvas. Order matches studio.inspirations in the dictionaries. */
export const presets: (() => Design)[] = [
  () => designFrom([['peony', 'burgundy', 3], ['rose', 'red', 5], ['anemone', 'white', 4], ['ranunculus', 'peach', 4], ['carnation', 'burgundy', 4]], {
    shape: 'garden', seed: 12, wrap: { style: 'matte', color: 'black' }, ribbon: { ...base.ribbon, color: 'burgundy', material: 'velvet', style: 'trailing' },
    decor: { ...base.decor, greenery: 2, gypsophila: 1 }, background: 'beige',
  }),
  () => designFrom([['peony', 'blush', 4], ['rose', 'cream', 5], ['ranunculus', 'white', 4], ['tulip', 'pink', 4]], {
    shape: 'romantic', seed: 14, wrap: { style: 'fabric', color: 'ivory' }, ribbon: { ...base.ribbon, color: 'blush', style: 'double' },
    decor: { ...base.decor, greenery: 1, filler: 2, pearls: 1 }, background: 'blush',
  }),
  () => designFrom([['sunflower', 'yellow', 3], ['daisy', 'white', 8], ['ranunculus', 'orange', 4], ['iris', 'purple', 3]], {
    shape: 'wildflower', seed: 12, wrap: { style: 'kraft', color: 'beige' }, ribbon: { ...base.ribbon, color: 'ivory', material: 'grosgrain' },
    decor: { ...base.decor, leaves: 2, gypsophila: 2 }, background: 'ivory',
  }),
];
