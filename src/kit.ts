import { HEX } from './colour.js';

/**
 * One step of a drawing, in px of the pad it was drawn on.
 *
 * - `pen`: a stroke through `pts` (x, y, x, y, ...) in colour `c`, with size
 *   `s`, an index into the kit's `sizes`.
 * - `erase`: a stroke that rubs out, `s` as for the pen.
 * - `fill`: an area in colour `c`, given as the outline of what it coloured:
 *   one or more closed loops (x, y, ...), holes included, drawn even-odd.
 *
 * A colour is '#' and six upper-case hex digits.
 */
export type DoodleOp =
  | { k: 'pen'; c: string; s: number; pts: number[] }
  | { k: 'erase'; s: number; pts: number[] }
  | { k: 'fill'; c: string; loops: number[][] };

/** A pen or eraser stroke. */
export type StrokeOp = Extract<DoodleOp, { k: 'pen' | 'erase' }>;
/** A fill. */
export type FillOp = Extract<DoodleOp, { k: 'fill' }>;

/** A drawing: the pad's size when it was drawn, in px, and its steps in order. */
export interface Doodle {
  w: number;
  h: number;
  ops: DoodleOp[];
}

/**
 * What a surface draws with.
 *
 * - `sizes`: the pen's widths in px, smallest first. A step's `s` is an index into it.
 * - `eraser`: how many times wider than the pen the eraser rubs at the same size.
 * - `paper`: the background colour, which the eraser paints. `null` means the
 *   surface has something under the drawing (a photo, a page): the eraser
 *   clears ink away to show it, and a fill treats bare places as their own area.
 */
export interface Kit {
  sizes: readonly number[];
  eraser: number;
  paper: string | null;
}

/** Default pen widths in px. */
export const DEFAULT_SIZES: readonly number[] = [3, 6, 12, 24];
/** Default eraser width, as a multiple of the pen's. */
export const DEFAULT_ERASER = 2;
/** Default paper: white. */
export const DEFAULT_PAPER = '#FFFFFF';

/** The default kit. */
export const DEFAULT_KIT: Kit = { sizes: DEFAULT_SIZES, eraser: DEFAULT_ERASER, paper: DEFAULT_PAPER };

/**
 * The default palette: black, white, grey, red, orange, yellow, green, blue,
 * purple and brown. Any other colour can be drawn with too; the palette is what
 * the text format stores most compactly (see `createCodec`).
 */
export const DEFAULT_PALETTE: readonly string[] = [
  '#000000',
  '#FFFFFF',
  '#9E9E9E',
  '#E53935',
  '#FB8C00',
  '#FDD835',
  '#43A047',
  '#1E88E5',
  '#8E24AA',
  '#6D4C41',
];

/** Makes a kit from the defaults and the fields given, and checks it. */
export function makeKit(kit: Partial<Kit> = {}): Kit {
  const out: Kit = { ...DEFAULT_KIT, ...kit };
  if (!out.sizes.length || out.sizes.some((s) => !(s > 0))) throw new RangeError('kit sizes must be positive widths');
  if (!(out.eraser > 0)) throw new RangeError('kit eraser must be positive');
  if (out.paper !== null && !HEX.test(out.paper)) throw new RangeError('kit paper must be a colour like #FFFFFF, or null');
  return out;
}

/** What a stroke draws with: its colour (the eraser's is the paper, or null where it clears) and its width in px. */
export function strokeLook(op: StrokeOp, kit: Kit = DEFAULT_KIT): { colour: string | null; width: number } {
  return op.k === 'pen' ? { colour: op.c, width: kit.sizes[op.s] } : { colour: kit.paper, width: kit.sizes[op.s] * kit.eraser };
}
