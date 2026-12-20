import { HEX, nearest } from './colour.js';
import { DEFAULT_KIT, DEFAULT_PALETTE, type Doodle, type DoodleOp } from './kit.js';

/*
 * The compact text format, version 1. FORMAT.md describes it in full.
 *
 * Steps are separated by spaces. A point is four characters, x then y, two
 * apiece: base-64 digits from '0' (code 48) to 'o' (code 111), high digit
 * first, giving half px counted from MARGIN px before the pad's edge.
 *
 *   pen:    'p' <colour digit> <size digit> <points>
 *   eraser: 'e' <size digit> <points>
 *   fill:   'f' <colour digit> <loop> ',' <loop> ...
 *
 * A colour digit is the colour's index in the palette. A step in a colour
 * outside the palette gets the digit of the nearest palette colour, and its
 * exact colour goes in a second string, `hex`: '<step index>:<six hex
 * digits>' for each such step, in order, separated by spaces.
 *
 * An empty `ink` is a drawing with no steps.
 */

/** The format version this package reads and writes. */
export const FORMAT_VERSION = 1;

/** Points may lie this many px outside the pad, so a stroke run off its edge keeps going out of sight. */
export const MARGIN = 64;

/** The largest pad side the format holds, in px. */
export const MAX_SIDE = 1900;

/** The default limit on a packed drawing's `ink` (and on its `hex`), in characters. */
export const DEFAULT_MAX_CHARS = 60_000;

const ZERO = 48;
const BASE = 64;
const MAX = BASE * BASE - 1;
/** What a step in a colour outside the palette adds to `hex`, at most: index, ':', six digits and a space. */
const HEX_CHARS = 12;
const HEX_STEP = /^(0|[1-9]\d{0,4}):([0-9A-F]{6})$/;

/** Steps, packed: `ink`, and `hex` when any step is in a colour outside the palette. */
export interface PackedSteps {
  /** The steps, separated by spaces. Empty for no steps. */
  ink: string;
  /** The exact colours of steps outside the palette, as '<step index>:<six hex digits>', separated by spaces. */
  hex?: string;
}

/** A whole drawing, packed: the format version, the pad's size and its steps. */
export interface PackedDoodle extends PackedSteps {
  /** The format version, `FORMAT_VERSION`. Readers treat a missing `v` as 1. */
  v: 1;
  /** The pad's width in px. */
  w: number;
  /** The pad's height in px. */
  h: number;
}

/** Options for `createCodec`. Both sides of a stored or sent drawing must use the same ones. */
export interface CodecOptions {
  /** Up to ten colours stored as one digit each. Both sides must use the same palette. Default: `DEFAULT_PALETTE`. */
  palette?: readonly string[];
  /** How many pen sizes there are, up to ten. Default: the default kit's, 4. */
  sizeCount?: number;
  /** The longest `ink` or `hex` that unpacking accepts. Default: `DEFAULT_MAX_CHARS`. */
  maxChars?: number;
}

/** Packs and unpacks drawings for one palette and number of sizes. Made by `createCodec`. */
export interface Codec {
  /** The palette, in digit order. */
  readonly palette: readonly string[];
  /** How many pen sizes a step's `s` may index. */
  readonly sizeCount: number;
  /** One step as text. */
  packOp(op: DoodleOp): string;
  /** How many characters a step adds to `ink` and `hex` together, at most, separators included. */
  opChars(op: DoodleOp): number;
  /** Steps as text. Throws a `RangeError` for a step with a size out of range or a colour not like #1A2B3C. */
  packOps(ops: readonly DoodleOp[]): PackedSteps;
  /** Steps from text, or null when the text isn't valid steps. An empty `ink` is no steps. Strict: safe on untrusted input. */
  unpackOps(ink: string, hex?: string): DoodleOp[] | null;
  /** A drawing as a plain object, ready for JSON. Throws a `RangeError` as `packOps` does, or for sides that aren't whole px from 1 to `MAX_SIDE`. */
  packDoodle(doodle: Doodle): PackedDoodle;
  /** A drawing from a packed object (from JSON, say), or null when it isn't a valid one. */
  unpackDoodle(value: unknown): Doodle | null;
}

/** Whether a number is a whole px side the format holds. */
export const isSide = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MAX_SIDE;

/** Keeps a coordinate where the format can store it: from MARGIN px before the pad to MARGIN px past a side of `side` px. */
export const clampToPad = (n: number, side: number): number => Math.min(side + MARGIN, Math.max(-MARGIN, n));

const two = (n: number) => {
  const v = Math.max(0, Math.min(MAX, Math.round((n + MARGIN) * 2)));
  return String.fromCharCode(ZERO + Math.floor(v / BASE), ZERO + (v % BASE));
};

const digit = (code: number) => {
  const d = code - ZERO;
  return d >= 0 && d < BASE ? d : -1;
};

const packPoints = (p: readonly number[]) => {
  let out = '';
  for (let i = 0; i + 1 < p.length; i += 2) out += two(p[i]) + two(p[i + 1]);
  return out;
};

/** Null unless the text is one or more whole points. */
function unpackPoints(s: string): number[] | null {
  if (s.length === 0 || s.length % 4 !== 0) return null;
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 2) {
    const hi = digit(s.charCodeAt(i));
    const lo = digit(s.charCodeAt(i + 1));
    if (hi < 0 || lo < 0) return null;
    out.push((hi * BASE + lo) / 2 - MARGIN);
  }
  return out;
}

/** Makes a codec for a palette and number of sizes. Throws a `RangeError` for bad options. */
export function createCodec(options: CodecOptions = {}): Codec {
  const palette: readonly string[] = Object.freeze([...(options.palette ?? DEFAULT_PALETTE)]);
  const sizeCount = options.sizeCount ?? DEFAULT_KIT.sizes.length;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  if (palette.length < 1 || palette.length > 10) throw new RangeError('a palette holds 1 to 10 colours');
  if (palette.some((c) => !HEX.test(c))) throw new RangeError('palette colours must look like #1A2B3C');
  if (new Set(palette).size !== palette.length) throw new RangeError('palette colours must be different');
  if (!Number.isInteger(sizeCount) || sizeCount < 1 || sizeCount > 10) throw new RangeError('sizeCount must be 1 to 10');
  if (!(maxChars > 0)) throw new RangeError('maxChars must be positive');

  const inPalette = (c: string) => palette.includes(c);
  const digitOf = (c: string) => {
    const i = palette.indexOf(c);
    return i >= 0 ? i : nearest(c, palette);
  };
  const isColour = (d: number) => Number.isInteger(d) && d >= 0 && d < palette.length;
  const isSize = (d: number) => Number.isInteger(d) && d >= 0 && d < sizeCount;

  function packOp(op: DoodleOp): string {
    if (op.k === 'pen') return `p${digitOf(op.c)}${op.s}${packPoints(op.pts)}`;
    if (op.k === 'erase') return `e${op.s}${packPoints(op.pts)}`;
    return `f${digitOf(op.c)}${op.loops.map(packPoints).join(',')}`;
  }

  const opChars = (op: DoodleOp) => packOp(op).length + 1 + (op.k !== 'erase' && !inPalette(op.c) ? HEX_CHARS : 0);

  function packOps(ops: readonly DoodleOp[]): PackedSteps {
    for (const op of ops) {
      if (op.k !== 'fill' && !isSize(op.s)) throw new RangeError(`size ${op.s} is not one of the ${sizeCount} sizes`);
      if (op.k !== 'erase' && !HEX.test(op.c)) throw new RangeError(`${op.c} is not a colour like #1A2B3C`);
    }
    const ink = ops.map(packOp).join(' ');
    const hex = ops.flatMap((op, i) => (op.k !== 'erase' && !inPalette(op.c) ? [`${i}:${op.c.slice(1)}`] : [])).join(' ');
    return hex ? { ink, hex } : { ink };
  }

  /** The steps in `ink`, each in a palette colour. */
  function unpackInk(ink: string): DoodleOp[] | null {
    if (ink.length === 0) return [];
    if (ink.length > maxChars) return null;
    const ops: DoodleOp[] = [];
    for (const part of ink.split(' ')) {
      const kind = part[0];
      if (kind === 'p') {
        const c = Number(part[1]);
        const s = Number(part[2]);
        const pts = unpackPoints(part.slice(3));
        if (!/^\d\d$/.test(part.slice(1, 3)) || !isColour(c) || !isSize(s) || !pts) return null;
        ops.push({ k: 'pen', c: palette[c], s, pts });
      } else if (kind === 'e') {
        const s = Number(part[1]);
        const pts = unpackPoints(part.slice(2));
        if (!/^\d$/.test(part[1] ?? '') || !isSize(s) || !pts) return null;
        ops.push({ k: 'erase', s, pts });
      } else if (kind === 'f') {
        const c = Number(part[1]);
        if (!/^\d$/.test(part[1] ?? '') || !isColour(c)) return null;
        const loops: number[][] = [];
        for (const l of part.slice(2).split(',')) {
          const pts = unpackPoints(l);
          if (!pts || pts.length < 6) return null;
          loops.push(pts);
        }
        ops.push({ k: 'fill', c: palette[c], loops });
      } else return null;
    }
    return ops;
  }

  function unpackOps(ink: string, hex?: string): DoodleOp[] | null {
    if (typeof ink !== 'string') return null;
    const ops = unpackInk(ink);
    if (!ops || hex === undefined) return ops;
    if (typeof hex !== 'string' || hex.length === 0 || hex.length > maxChars) return null;
    let last = -1;
    for (const part of hex.split(' ')) {
      const m = HEX_STEP.exec(part);
      const i = m ? Number(m[1]) : -1;
      const op = ops[i];
      if (!m || i <= last || !op || op.k === 'erase') return null;
      op.c = `#${m[2]}`;
      last = i;
    }
    return ops;
  }

  function packDoodle(doodle: Doodle): PackedDoodle {
    if (!isSide(doodle.w) || !isSide(doodle.h)) throw new RangeError(`a pad's sides must be whole px from 1 to ${MAX_SIDE}`);
    return { v: FORMAT_VERSION, w: doodle.w, h: doodle.h, ...packOps(doodle.ops) };
  }

  function unpackDoodle(value: unknown): Doodle | null {
    if (typeof value !== 'object' || value === null) return null;
    const { v, w, h, ink, hex } = value as Record<string, unknown>;
    if (v !== undefined && v !== FORMAT_VERSION) return null;
    if (!isSide(w) || !isSide(h) || typeof ink !== 'string') return null;
    if (hex !== undefined && typeof hex !== 'string') return null;
    const ops = unpackOps(ink, hex);
    return ops ? { w, h, ops } : null;
  }

  return { palette, sizeCount, packOp, opChars, packOps, unpackOps, packDoodle, unpackDoodle };
}
