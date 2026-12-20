/** Options for `imageSize`. */
export interface ImageSizeOptions {
  /** Pixels per px of the pad. Default 3. */
  scale?: number;
  /** The longest side, in pixels. Default 2048. */
  max?: number;
}

/**
 * The pixel size of a raster image of a `w` × `h` drawing: its own shape,
 * scaled up for a sharp picture but never past `max` on its longest side, and
 * never empty.
 */
export function imageSize(w: number, h: number, options: ImageSizeOptions = {}): { width: number; height: number } {
  const scale = options.scale ?? 3;
  const max = options.max ?? 2048;
  const k = Math.min(scale, max / Math.max(w, h, 1));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
