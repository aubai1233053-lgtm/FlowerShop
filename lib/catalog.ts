import type { ColorId, DecorId, FlowerId } from './types';

export type FlowerFamily = 'statement' | 'garden' | 'exotic' | 'delicate';

export interface Flower {
  id: FlowerId;
  family: FlowerFamily;
  colors: ColorId[];
  /** Colours that do not occur naturally and are labelled as dyed. */
  dyed?: ColorId[];
  /** Bloom width in world units (the canvas is 1000 wide). */
  size: number;
  role: 'focal' | 'secondary' | 'filler';
  /** front: seen face on; side: grows upward from its stem. */
  facing: 'front' | 'side';
  /** Rotation freedom in radians for natural variation. */
  spin: number;
  popularity: number;
  added: string;
}

export const flowers: Flower[] = [
  { id: 'rose', family: 'garden', colors: ['red', 'blush', 'white', 'pink', 'peach', 'yellow', 'orange', 'lavender', 'cream', 'blue'], dyed: ['blue'], size: 138, role: 'focal', facing: 'front', spin: 0.9, popularity: 100, added: '2026-01-10' },
  { id: 'peony', family: 'statement', colors: ['blush', 'pink', 'white', 'burgundy', 'peach'], size: 178, role: 'focal', facing: 'front', spin: 0.8, popularity: 96, added: '2026-03-02' },
  { id: 'tulip', family: 'garden', colors: ['red', 'white', 'pink', 'yellow', 'purple', 'orange'], size: 104, role: 'secondary', facing: 'side', spin: 0.18, popularity: 90, added: '2026-01-10' },
  { id: 'ranunculus', family: 'garden', colors: ['peach', 'orange', 'yellow', 'white', 'pink', 'red'], size: 118, role: 'secondary', facing: 'front', spin: 3.1, popularity: 82, added: '2026-09-14' },
  { id: 'sunflower', family: 'statement', colors: ['yellow', 'orange'], size: 182, role: 'focal', facing: 'front', spin: 3.1, popularity: 85, added: '2026-01-10' },
  { id: 'lily', family: 'exotic', colors: ['pink', 'white', 'yellow', 'orange'], size: 190, role: 'focal', facing: 'front', spin: 3.1, popularity: 84, added: '2026-01-10' },
  { id: 'orchid', family: 'exotic', colors: ['white', 'pink', 'purple', 'yellow'], size: 138, role: 'focal', facing: 'front', spin: 0.3, popularity: 88, added: '2026-05-20' },
  { id: 'hydrangea', family: 'statement', colors: ['blue', 'white', 'pink', 'purple', 'green'], size: 196, role: 'focal', facing: 'front', spin: 0.5, popularity: 80, added: '2026-03-02' },
  { id: 'anemone', family: 'garden', colors: ['white', 'red', 'purple', 'blue', 'pink'], size: 122, role: 'secondary', facing: 'front', spin: 3.1, popularity: 74, added: '2026-09-14' },
  { id: 'gerbera', family: 'statement', colors: ['orange', 'red', 'pink', 'yellow', 'white'], size: 146, role: 'focal', facing: 'front', spin: 0.3, popularity: 76, added: '2026-01-10' },
  { id: 'carnation', family: 'garden', colors: ['burgundy', 'red', 'pink', 'white', 'peach'], size: 112, role: 'secondary', facing: 'front', spin: 0.9, popularity: 70, added: '2026-01-10' },
  { id: 'chrysanthemum', family: 'garden', colors: ['purple', 'white', 'yellow', 'burgundy', 'pink'], size: 134, role: 'secondary', facing: 'front', spin: 3.1, popularity: 62, added: '2026-05-20' },
  { id: 'iris', family: 'exotic', colors: ['purple', 'blue', 'yellow', 'white'], size: 142, role: 'secondary', facing: 'side', spin: 0.16, popularity: 60, added: '2026-11-03' },
  { id: 'daisy', family: 'delicate', colors: ['white', 'yellow', 'pink'], size: 86, role: 'filler', facing: 'front', spin: 3.1, popularity: 72, added: '2026-01-10' },
  { id: 'gypsophila', family: 'delicate', colors: ['white', 'pink'], dyed: ['pink'], size: 150, role: 'filler', facing: 'side', spin: 0.35, popularity: 78, added: '2026-01-10' },
];

export const flowerById = Object.fromEntries(flowers.map((f) => [f.id, f])) as Record<FlowerId, Flower>;

export const swatch: Record<ColorId, string> = {
  red: '#A8172B', burgundy: '#5B1224', pink: '#D9698D', blush: '#EBC1C1', peach: '#EFB08F', orange: '#DF7330', yellow: '#EBBE3B',
  cream: '#F1E2C4', white: '#FBF9F6', lavender: '#BBA2D1', purple: '#72397F', blue: '#7391C9', green: '#A9BE78',
};

export const wrapHex = {
  burgundy: '#651A2C', black: '#3A373B', ivory: '#EFE6DC', white: '#F8F7F6', blush: '#E3B9B4', champagne: '#E6CDB9', beige: '#BFA58C',
} as const;

export const ribbonHex = {
  burgundy: '#64152A', crimson: '#8E2439', blush: '#E2B1B0', champagne: '#D9BC9C', ivory: '#EFE5D9', white: '#FAF8F7', sage: '#93A088', black: '#232127',
} as const;

export const cardHex = {
  ivory: { paper: '#F8F1E8', ink: '#3A1A20' }, white: { paper: '#FFFFFF', ink: '#2A2326' }, blush: { paper: '#F1D8D4', ink: '#4A101D' },
  burgundy: { paper: '#4A101D', ink: '#F0DCCB' }, black: { paper: '#19181B', ink: '#E5CDB9' },
} as const;

export const backgroundHex = {
  ivory: ['#FBF5F0', '#EADFD7'], beige: ['#EFE2D3', '#D5BFA8'], burgundy: ['#64202F', '#2C0911'],
  black: ['#29262A', '#0D0D0F'], blush: ['#F7E3DF', '#E3BDB8'], white: ['#FFFFFF', '#F3F1F0'],
} as const;

/** length: height of a sprig in world units. Its width follows from the photo. */
export interface Decor { id: DecorId; size: number; perLevel: number; length?: number }
export const decor: Record<DecorId, Decor> = {
  gypsophila: { id: 'gypsophila', size: 150, perLevel: 5, length: 190 },
  greenery: { id: 'greenery', size: 112, perLevel: 8, length: 340 },
  leaves: { id: 'leaves', size: 112, perLevel: 8, length: 270 },
  filler: { id: 'filler', size: 120, perLevel: 5, length: 170 },
  pearls: { id: 'pearls', size: 74, perLevel: 4 },
  butterflies: { id: 'butterflies', size: 84, perLevel: 1 },
};
