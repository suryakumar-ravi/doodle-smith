/**
 * Colours are '#' and six upper-case hex digits. A colour picker can work in
 * hue, saturation and value (a shade square and a hue bar) and convert here.
 */

/** A colour: '#' and six upper-case hex digits. */
export const HEX = /^#[0-9A-F]{6}$/;

/** Whether a value is a colour in the form this package uses. */
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/** Hue in degrees, from 0 up to 360; saturation and value from 0 to 1. */
export interface Hsv {
  /** Hue in degrees, 0 up to 360. */
  h: number;
  /** Saturation, 0 to 1. */
  s: number;
  /** Value, 0 to 1. */
  v: number;
}

/** A colour's red, green and blue, each 0 to 255. */
export const rgbOf = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A colour's hue, saturation and value. */
export function hsvOf(hex: string): Hsv {
  const [r, g, b] = rgbOf(hex).map((x) => x / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

/** The colour with a given hue, saturation and value. */
export function hexOf({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** How far apart two RGB colours are: the sum of their channels' differences, 0 to 765. */
export function rgbDistance(a: readonly number[], b: readonly number[]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

/** The index in `choices` of the colour closest to `hex` by `rgbDistance`; the first wins a tie. */
export function nearest(hex: string, choices: readonly string[]): number {
  const rgb = rgbOf(hex);
  let best = 0;
  let dist = Infinity;
  choices.forEach((c, i) => {
    const d = rgbDistance(rgb, rgbOf(c));
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** A number kept between 0 and 1. */
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
