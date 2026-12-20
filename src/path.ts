/** A px value rounded to a tenth, as it goes in a path. */
export const tenth = (n: number) => Math.round(n * 10) / 10;

/**
 * A stroke as an SVG path: a dot for a single point; otherwise a line from the
 * first point to the midpoint of the first two, quadratic curves through each
 * later point to the next midpoint, and a line to the last point. Draw it with
 * round caps and joins.
 */
export function strokePath(p: readonly number[]): string {
  const n = p.length / 2;
  if (n <= 1) return `M${tenth(p[0])} ${tenth(p[1])}l.01 0`;
  let d = `M${tenth(p[0])} ${tenth(p[1])}L${tenth((p[0] + p[2]) / 2)} ${tenth((p[1] + p[3]) / 2)}`;
  for (let i = 1; i < n - 1; i++) {
    const x = p[2 * i];
    const y = p[2 * i + 1];
    d += `Q${tenth(x)} ${tenth(y)} ${tenth((x + p[2 * i + 2]) / 2)} ${tenth((y + p[2 * i + 3]) / 2)}`;
  }
  return `${d}L${tenth(p[2 * n - 2])} ${tenth(p[2 * n - 1])}`;
}

/** The same stroke as a polyline that follows its curves to about a px. */
export function strokeLine(p: readonly number[]): number[] {
  const n = p.length / 2;
  if (n <= 2) return [...p];
  const out = [p[0], p[1], (p[0] + p[2]) / 2, (p[1] + p[3]) / 2];
  for (let i = 1; i < n - 1; i++) {
    const ax = out[out.length - 2];
    const ay = out[out.length - 1];
    const cx = p[2 * i];
    const cy = p[2 * i + 1];
    const bx = (cx + p[2 * i + 2]) / 2;
    const by = (cy + p[2 * i + 3]) / 2;
    // A piece for every px or so of the curve, at most eight.
    const steps = Math.min(8, Math.max(1, Math.ceil((Math.hypot(cx - ax, cy - ay) + Math.hypot(bx - cx, by - cy)) / 2)));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by);
    }
  }
  out.push(p[2 * n - 2], p[2 * n - 1]);
  return out;
}

/** A fill's loops as one SVG path, to be drawn with the even-odd rule. */
export function fillPath(loops: readonly (readonly number[])[]): string {
  let d = '';
  for (const l of loops) {
    d += `M${tenth(l[0])} ${tenth(l[1])}`;
    for (let i = 2; i + 1 < l.length; i += 2) d += `L${tenth(l[i])} ${tenth(l[i + 1])}`;
    d += 'Z';
  }
  return d;
}
