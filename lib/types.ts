export type Locale = 'en' | 'ar';

export const COLOR_IDS = ['red', 'burgundy', 'pink', 'blush', 'peach', 'orange', 'yellow', 'cream', 'white', 'lavender', 'purple', 'blue', 'green'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const FLOWER_IDS = ['rose', 'peony', 'tulip', 'ranunculus', 'sunflower', 'lily', 'orchid', 'hydrangea', 'anemone', 'gerbera', 'carnation', 'chrysanthemum', 'iris', 'daisy', 'gypsophila'] as const;
export type FlowerId = (typeof FLOWER_IDS)[number];

export const DECOR_IDS = ['gypsophila', 'greenery', 'leaves', 'filler', 'pearls', 'butterflies'] as const;
export type DecorId = (typeof DECOR_IDS)[number];

export const SHAPES = ['round', 'romantic', 'wildflower', 'minimalist', 'cascading', 'garden'] as const;
export type Shape = (typeof SHAPES)[number];

export const WRAP_STYLES = ['classic', 'matte', 'clear', 'kraft', 'fabric', 'layered'] as const;
export type WrapStyle = (typeof WRAP_STYLES)[number];
export const WRAP_COLORS = ['burgundy', 'black', 'ivory', 'white', 'blush', 'champagne', 'beige'] as const;
export type WrapColor = (typeof WRAP_COLORS)[number];

export const RIBBON_STYLES = ['classic', 'double', 'trailing', 'band'] as const;
export type RibbonStyle = (typeof RIBBON_STYLES)[number];
export const RIBBON_COLORS = ['burgundy', 'crimson', 'blush', 'champagne', 'ivory', 'white', 'sage', 'black'] as const;
export type RibbonColor = (typeof RIBBON_COLORS)[number];
export const RIBBON_MATERIALS = ['satin', 'velvet', 'organza', 'grosgrain'] as const;
export type RibbonMaterial = (typeof RIBBON_MATERIALS)[number];
export const RIBBON_PLACEMENTS = ['center', 'left', 'right', 'low'] as const;
export type RibbonPlacement = (typeof RIBBON_PLACEMENTS)[number];

export const CARD_STYLES = ['plain', 'bordered', 'floral', 'deckled'] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const CARD_FONTS = ['serif', 'script', 'modern'] as const;
export type CardFont = (typeof CARD_FONTS)[number];
export const CARD_COLORS = ['ivory', 'white', 'blush', 'burgundy', 'black'] as const;
export type CardColor = (typeof CARD_COLORS)[number];

export const BACKGROUNDS = ['ivory', 'beige', 'burgundy', 'black', 'blush', 'white'] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** One placed image. Array order in the design is the layering order, back to front. */
export interface Item {
  id: string;
  kind: 'flower' | 'decor';
  /** FlowerId or DecorId */
  ref: string;
  color?: ColorId;
  variant: number;
  x: number;
  y: number;
  /** On-canvas width of the image in world units. */
  size: number;
  rot: number;
  /** 0..1 foreshortening for blooms that face away from the viewer. */
  tilt: number;
  tiltDir: number;
  flip: boolean;
  /** Drawn in front of the paper instead of tucked inside it. */
  over: boolean;
}

export interface Design {
  /** 2: today's photos. Version 1 was arranged for other photos and is arranged again when it is opened. */
  v: 2;
  items: Item[];
  shape: Shape;
  seed: number;
  /** True once the customer has moved something by hand. */
  manual: boolean;
  /** Scale of the paper cone relative to the number of flowers. */
  wrapScale: number;
  wrap: { style: WrapStyle; color: WrapColor };
  ribbon: { on: boolean; style: RibbonStyle; color: RibbonColor; material: RibbonMaterial; size: number; placement: RibbonPlacement };
  decor: Record<DecorId, number>;
  card: { on: boolean; text: string; style: CardStyle; font: CardFont; color: CardColor; x: number; y: number };
  background: Background;
}

export interface FlowerLine { flower: FlowerId; color: ColorId; count: number }
