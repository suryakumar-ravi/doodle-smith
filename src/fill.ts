import { nearest, rgbDistance, rgbOf } from './colour.js';
import { DEFAULT_KIT, strokeLook, type DoodleOp, type Kit } from './kit.js';
import { strokeLine } from './path.js';

/*
 * Flood fill on a vector drawing. The grid keeps the colour of every half px,
 * painted from the same steps the drawing shows. A fill finds the area around
 * a point as far as lines of another colour, grows it a little under those
 * lines so no paper shows at their soft edges, and traces it into loops that
 * are drawn like any other step.
 *
 * On a kit with no paper (ink over a photo or a page), a point on the bare
 * surface fills as far as any ink, and a point on ink fills ink of colours
 * close to it.
 *
 * Growing under the lines eats into them, so with lines kept (the default) the
 * area grows half as far, and the grid paints each fill without what it grew:
 * a later fill then grows from where the area was, not further into the line
 * each time.
 *
 * The work goes a row at a time where it can: an area is kept as runs of cells
 * along each row, which grow and get traced in a step or two per row, and
 * painting fills whole runs at once. That keeps it quick on engines without a
 * JIT.
 */

/** Grid cells per px of the pad. */
export const GRID = 2;
/** The default tolerance: colours this close by `rgbDistance` count as one area. */
export const FILL_TOLERANCE = 96;
/** A fill this close to the colour already there changes nothing. */
const NO_CHANGE = 8;
/** Cells the area grows under the lines around it. */
const BLEED = 2;
/** How far a traced outline may stray to save points, in px. Still under the lines the area grew into. */
const SIMPLIFY = 0.3;
/** Sides of a traced outline this long, in cells, are straight edges whose ends are real corners. */
const LONG_SIDE = 3;
/** Colours a grid tells apart. Past that, a new one counts as the closest it has. */
const MAX_COLOURS = 255;
/** With lines kept, the area grows one cell, under the lines' soft edges, and its outline strays less. */
const KEEP_BLEED = 1;
const KEEP_SIMPLIFY = 0.15;

/** Each fill's area before it grew, by its loops, for grids that paint it with lines kept. */
const cores = new WeakMap<readonly (readonly number[])[], Runs>();

/** An area, row by row: each row's runs of cells as start, end (past the last), start, end, ..., in order. */
export type Runs = number[][];

/** Options for one fill. */
export interface FillOptions {
  /**
   * Keep lines from being eaten by fills (default `true`): the area grows only
   * one cell under the lines around it, and the grid paints each fill without
   * what it grew, so repeated fills never creep further into a line. `false`
   * grows two cells for full cover under soft edges.
   */
  keepLines?: boolean;
}

/** Options for a fill grid. */
export interface FillGridOptions {
  /** Colours this close by `rgbDistance` (0 to 765) count as one area. Default: `FILL_TOLERANCE`. */
  tolerance?: number;
}

/** The colours of a drawing on a grid of half px, for flood fill. */
export class FillGrid {
  private readonly cols: number;
  private readonly rows: number;
  /** Each cell's colour: 0 for the paper (or bare surface), else its index in `colours` plus one. */
  private readonly cells: Uint8Array;
  private readonly colours: string[] = [];
  private readonly rgbs: number[][] = [];
  /** The steps painted on it so far. */
  private painted: readonly DoodleOp[] = [];
  /** The last fill found, so painting it can use its runs rather than trace them back from its loops. */
  private found: { loops: number[][]; runs: Runs } | null = null;
  /** Whether lines are kept: the grid paints fills without what they grew under the lines. */
  private keep = true;
  private readonly tolerance: number;

  /**
   * A grid for a pad `w` × `h` px (`w` and `h` are kept on it), drawn on with
   * `kit`. Throws a `RangeError` for a negative tolerance.
   */
  constructor(readonly w: number, readonly h: number, private readonly kit: Kit = DEFAULT_KIT, options: FillGridOptions = {}) {
    this.tolerance = options.tolerance ?? FILL_TOLERANCE;
    if (!(this.tolerance >= 0)) throw new RangeError('tolerance must be 0 or more');
    this.cols = Math.max(1, Math.round(w * GRID));
    this.rows = Math.max(1, Math.round(h * GRID));
    this.cells = new Uint8Array(this.cols * this.rows);
  }

  /** Paints the steps it hasn't yet, or starts over when the earlier ones changed (after an undo or a clear). Steps are compared by identity. */
  sync(ops: readonly DoodleOp[]): void {
    const was = this.painted;
    let from = 0;
    if (was.length <= ops.length && was.every((op, i) => ops[i] === op)) from = was.length;
    else this.cells.fill(0);
    for (let i = from; i < ops.length; i++) this.paint(ops[i]);
    this.painted = ops.slice();
  }

  /** The colour at a point of the pad: the paper where nothing is drawn, or null on a kit with no paper. */
  at(x: number, y: number): string | null {
    const label = this.cells[this.cell(y, this.rows) * this.cols + this.cell(x, this.cols)];
    return label ? this.colours[label - 1] : this.kit.paper;
  }

  /**
   * Fills from a point of the pad with colour `c`, over `ops`: the loops that
   * outline what it coloured, in px, or null when nothing would change. Add
   * `{ k: 'fill', c, loops }` to the drawing to keep it. With `keepLines` (the
   * default) it grows less under the lines, and never further into them than
   * one fill does. Switching `keepLines` between calls repaints the grid.
   */
  fill(ops: readonly DoodleOp[], x: number, y: number, c: string, options: FillOptions = {}): number[][] | null {
    const keepLines = options.keepLines ?? true;
    if (keepLines !== this.keep) {
      this.keep = keepLines;
      this.cells.fill(0);
      this.painted = [];
    }
    this.sync(ops);
    const { cols: W, rows: H, cells } = this;
    const start = this.cell(y, H) * W + this.cell(x, W);
    // Which colours on the grid are the area's.
    const same = new Uint8Array(MAX_COLOURS + 1);
    const target = this.rgbAt(cells[start]);
    if (!target) same[0] = 1;
    else {
      if (rgbDistance(target, rgbOf(c)) < NO_CHANGE) return null;
      for (let label = 0; label <= this.rgbs.length; label++) {
        const rgb = this.rgbAt(label);
        if (rgb && rgbDistance(rgb, target) <= this.tolerance) same[label] = 1;
      }
    }

    // A scanline flood fill, keeping each run it colours.
    const mask = new Uint8Array(W * H);
    const found: Runs = Array.from({ length: H }, () => []);
    const stack = [start];
    while (stack.length) {
      let q = stack.pop()!;
      const row = (q / W) | 0;
      let col = q - row * W;
      while (col > 0 && !mask[q - 1] && same[cells[q - 1]]) {
        col--;
        q--;
      }
      const from = col;
      let up = false;
      let down = false;
      while (col < W && !mask[q] && same[cells[q]]) {
        mask[q] = 1;
        if (row > 0) {
          const u = q - W;
          if (!mask[u] && same[cells[u]]) {
            if (!up) {
              stack.push(u);
              up = true;
            }
          } else up = false;
        }
        if (row < H - 1) {
          const v = q + W;
          if (!mask[v] && same[cells[v]]) {
            if (!down) {
              stack.push(v);
              down = true;
            }
          } else down = false;
        }
        col++;
        q++;
      }
      if (col > from) found[row].push(from, col);
    }
    const core = found.map(mergeRuns);
    const runs = growRuns(core, W, this.keep ? KEEP_BLEED : BLEED);
    const stray = this.keep ? KEEP_SIMPLIFY : SIMPLIFY;
    const loops = outline(runs, W).map((l) => simplifyLoop(smoothLoop(l).map((n) => n / GRID), stray)).filter((l) => l.length >= 6);
    if (!loops.length) return null;
    this.found = { loops, runs };
    cores.set(loops, core);
    return loops;
  }

  /** A coordinate of the pad as a cell on the grid, on it. */
  private cell(n: number, cells: number): number {
    return Math.min(cells - 1, Math.max(0, Math.floor(n * GRID)));
  }

  /** A colour's label on the grid. */
  private label(c: string): number {
    let i = this.colours.indexOf(c);
    if (i < 0 && this.colours.length < MAX_COLOURS) {
      this.colours.push(c);
      this.rgbs.push(rgbOf(c));
      i = this.colours.length - 1;
    } else if (i < 0) i = nearest(c, this.colours);
    return i + 1;
  }

  /** A label's colour, as RGB: the paper's for 0, or none on a kit with no paper. */
  private rgbAt(label: number): number[] | null {
    if (label) return this.rgbs[label - 1];
    return this.kit.paper ? rgbOf(this.kit.paper) : null;
  }

  private paint(op: DoodleOp): void {
    if (op.k === 'fill') {
      const label = this.label(op.c);
      if (this.keep) {
        // Without what it grew. A fill this grid didn't find (one loaded from storage) loses as much from its outline.
        const core = cores.get(op.loops);
        this.runs(core?.length === this.rows ? core : shrinkRuns(this.polygon(op.loops), this.cols, KEEP_BLEED), label);
      } else this.runs(this.found?.loops === op.loops ? this.found.runs : this.polygon(op.loops), label);
      return;
    }
    const { width } = strokeLook(op, this.kit);
    const label = op.k === 'pen' ? this.label(op.c) : 0;
    const r = (width / 2) * GRID;
    const p = strokeLine(op.pts).map((n) => n * GRID);
    if (p.length <= 2) this.segment(p[0], p[1], p[0], p[1], r, label);
    for (let i = 2; i + 1 < p.length; i += 2) this.segment(p[i - 2], p[i - 1], p[i], p[i + 1], r, label);
  }

  private runs(runs: Runs, label: number): void {
    const W = this.cols;
    runs.forEach((r, y) => {
      if (y >= this.rows) return;
      for (let i = 0; i < r.length; i += 2) this.cells.fill(label, y * W + r[i], y * W + Math.min(W, r[i + 1]));
    });
  }

  /**
   * Every cell whose middle is within r of the line from a to b, as the pen
   * draws it with round ends: on each row, the run where the row crosses the
   * two ends' discs and the band between them.
   */
  private segment(ax: number, ay: number, bx: number, by: number, r: number, label: number): void {
    const { cols: W, rows: H, cells } = this;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const rl = r * Math.sqrt(len2);
    const r2 = r * r;
    const top = Math.max(0, Math.floor(Math.min(ay, by) - r));
    const bottom = Math.min(H - 1, Math.ceil(Math.max(ay, by) + r));
    for (let y = top; y <= bottom; y++) {
      const cy = y + 0.5;
      let lo = Infinity;
      let hi = -Infinity;
      const ha = (cy - ay) * (cy - ay);
      if (ha <= r2) {
        const s = Math.sqrt(r2 - ha);
        lo = ax - s;
        hi = ax + s;
      }
      const hb = (cy - by) * (cy - by);
      if (hb <= r2) {
        const s = Math.sqrt(r2 - hb);
        lo = Math.min(lo, bx - s);
        hi = Math.max(hi, bx + s);
      }
      if (len2 > 0) {
        // Along the line, between its ends: (x - ax)·dx + (cy - ay)·dy in [0, len²].
        let bl = -Infinity;
        let bh = Infinity;
        const k = (cy - ay) * dy;
        if (dx !== 0) {
          const p = ax - k / dx;
          const q = ax + (len2 - k) / dx;
          bl = Math.min(p, q);
          bh = Math.max(p, q);
        } else if (k < 0 || k > len2) bh = -Infinity;
        // And within r of it: |dx·(cy - ay) - dy·(x - ax)| ≤ r·len.
        const m = dx * (cy - ay);
        if (dy !== 0) {
          const p = ax + (m - rl) / dy;
          const q = ax + (m + rl) / dy;
          bl = Math.max(bl, Math.min(p, q));
          bh = Math.min(bh, Math.max(p, q));
        } else if (Math.abs(m) > rl) bh = -Infinity;
        if (bl <= bh) {
          lo = Math.min(lo, bl);
          hi = Math.max(hi, bh);
        }
      }
      const from = Math.max(0, Math.ceil(lo - 0.5));
      const to = Math.min(W - 1, Math.floor(hi - 0.5));
      if (from <= to) cells.fill(label, y * W + from, y * W + to + 1);
    }
  }

  /** Every cell whose middle is inside the loops, even-odd. */
  private polygon(loops: readonly (readonly number[])[]): Runs {
    const { cols: W, rows: H } = this;
    const out: Runs = Array.from({ length: H }, () => []);
    const edges: number[] = [];
    let minY = H;
    let maxY = 0;
    for (const l of loops) {
      for (let i = 0; i + 1 < l.length; i += 2) {
        const j = (i + 2) % l.length;
        const ay = l[i + 1] * GRID;
        const by = l[j + 1] * GRID;
        if (ay === by) continue;
        edges.push(l[i] * GRID, ay, l[j] * GRID, by);
        minY = Math.min(minY, ay, by);
        maxY = Math.max(maxY, ay, by);
      }
    }
    const xs: number[] = [];
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
      const cy = y + 0.5;
      xs.length = 0;
      for (let e = 0; e < edges.length; e += 4) {
        const ay = edges[e + 1];
        const by = edges[e + 3];
        if ((ay <= cy) !== (by <= cy)) xs.push(edges[e] + ((cy - ay) * (edges[e + 2] - edges[e])) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil(xs[i] - 0.5));
        const to = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
        if (from <= to) out[y].push(from, to + 1);
      }
      out[y] = mergeRuns(out[y]);
    }
    return out;
  }
}

/** A row's runs in order, with any that overlap or touch made one. */
export function mergeRuns(row: readonly number[]): number[] {
  if (row.length <= 2) return [...row];
  const order = Array.from({ length: row.length / 2 }, (_, i) => i).sort((a, b) => row[2 * a] - row[2 * b]);
  const out: number[] = [];
  for (const i of order) {
    const a = row[2 * i];
    const b = row[2 * i + 1];
    if (out.length && a <= out[out.length - 1]) out[out.length - 1] = Math.max(out[out.length - 1], b);
    else out.push(a, b);
  }
  return out;
}

/** Two rows' runs together, in order, with any that overlap or touch made one. */
function unite(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const fromA = j >= b.length || (i < a.length && a[i] <= b[j]);
    const s = fromA ? a[i] : b[j];
    const e = fromA ? a[i + 1] : b[j + 1];
    if (fromA) i += 2;
    else j += 2;
    if (out.length && s <= out[out.length - 1]) out[out.length - 1] = Math.max(out[out.length - 1], e);
    else out.push(s, e);
  }
  return out;
}

/** A row's runs, each widened by n cells each way, within the row. */
function widen(row: readonly number[], n: number, W: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < row.length; i += 2) {
    const s = Math.max(0, row[i] - n);
    const e = Math.min(W, row[i + 1] + n);
    if (out.length && s <= out[out.length - 1]) out[out.length - 1] = e;
    else out.push(s, e);
  }
  return out;
}

/**
 * The area and every cell within n steps of it, across and up and down: the
 * same as growing it by one cell that way n times.
 */
export function growRuns(runs: Runs, W: number, n = 1): Runs {
  const none: number[] = [];
  return runs.map((row, y) => {
    let out = widen(row, n, W);
    for (let d = 1; d <= n; d++) {
      out = unite(out, widen(runs[y - d] ?? none, n - d, W));
      out = unite(out, widen(runs[y + d] ?? none, n - d, W));
    }
    return out;
  });
}

/**
 * The area less every cell within n steps of what's outside it, which
 * undoes growRuns but for gaps it closed that were narrower than it grew.
 * Past the grid's edges counts as in the area.
 */
export function shrinkRuns(runs: Runs, W: number, n = 1): Runs {
  const outside = growRuns(
    runs.map((row) => without([0, W], row)),
    W,
    n,
  );
  return runs.map((row, y) => without(row, outside[y]));
}

/** What of one row's runs isn't in another's. */
function without(row: readonly number[], other: readonly number[]): number[] {
  const out: number[] = [];
  let j = 0;
  for (let i = 0; i < row.length; i += 2) {
    let a = row[i];
    const b = row[i + 1];
    while (j < other.length && other[j + 1] <= a) j += 2;
    let k = j;
    while (a < b && k < other.length && other[k] < b) {
      if (other[k] > a) out.push(a, other[k]);
      a = Math.max(a, other[k + 1]);
      k += 2;
    }
    if (a < b) out.push(a, b);
  }
  return out;
}

/**
 * The outlines of an area, on the grid's corners: closed loops with the area
 * on their left, its holes included. Cells that only touch at a corner may
 * share one; drawn even-odd, the area comes out the same either way.
 */
export function outline(runs: Runs, W: number): number[][] {
  const stride = W + 1;
  const from: number[] = [];
  const to: number[] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    from.push(y0 * stride + x0);
    to.push(y1 * stride + x1);
  };
  runs.forEach((row, y) => {
    for (let i = 0; i < row.length; i += 2) {
      edge(row[i], y, row[i], y + 1);
      edge(row[i + 1], y + 1, row[i + 1], y);
    }
    const tops = without(row, runs[y - 1] ?? []);
    for (let i = 0; i < tops.length; i += 2) edge(tops[i + 1], y, tops[i], y);
    const bottoms = without(row, runs[y + 1] ?? []);
    for (let i = 0; i < bottoms.length; i += 2) edge(bottoms[i], y + 1, bottoms[i + 1], y + 1);
  });
  const leaving = new Map<number, number[]>();
  from.forEach((v, e) => {
    const list = leaving.get(v);
    if (list) list.push(e);
    else leaving.set(v, [e]);
  });
  const used = new Uint8Array(from.length);
  const loops: number[][] = [];
  const heading = (e: number) => {
    const d = to[e] - from[e];
    return d > 0 ? (d < stride ? 0 : 1) : d > -stride ? 2 : 3;
  };
  for (let first = 0; first < from.length; first++) {
    if (used[first]) continue;
    const loop: number[] = [];
    let e = first;
    let was = -1;
    for (;;) {
      used[e] = 1;
      const h = heading(e);
      // Only the corners: a run of edges one way is one side.
      if (h !== was) loop.push(from[e] % stride, Math.floor(from[e] / stride));
      was = h;
      if (to[e] === from[first]) break;
      const next = leaving.get(to[e])?.find((n) => !used[n]);
      if (next === undefined) break;
      e = next;
    }
    loops.push(loop);
  }
  return loops;
}

/**
 * A traced outline with its stairs taken out: the middle of each side, which
 * for a run of steps lies on the slope they make, and both ends of a long
 * side, where a straight edge has real corners.
 */
export function smoothLoop(p: readonly number[]): number[] {
  const n = p.length / 2;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const ax = p[2 * i];
    const ay = p[2 * i + 1];
    const bx = p[(2 * i + 2) % p.length];
    const by = p[(2 * i + 3) % p.length];
    if (Math.abs(bx - ax) + Math.abs(by - ay) >= LONG_SIDE) out.push(ax, ay, bx, by);
    else out.push((ax + bx) / 2, (ay + by) / 2);
  }
  return out;
}

/** A closed loop with fewer points, none of the dropped ones further than `tolerance` from what's left (Douglas–Peucker). */
export function simplifyLoop(p: readonly number[], tolerance: number): number[] {
  const n = p.length / 2;
  if (n <= 4) return [...p];
  // Split at the point furthest from the first, then simplify each half as a line.
  let far = 0;
  let best = -1;
  for (let i = 1; i < n; i++) {
    const d = (p[2 * i] - p[0]) ** 2 + (p[2 * i + 1] - p[1]) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const keep = new Uint8Array(n + 1);
  keep[0] = keep[far] = keep[n] = 1;
  const at = (i: number) => (i % n) * 2;
  const t2 = tolerance * tolerance;
  const stack = [0, far, far, n];
  while (stack.length) {
    const b = stack.pop()!;
    const a = stack.pop()!;
    if (b - a < 2) continue;
    const ax = p[at(a)];
    const ay = p[at(a) + 1];
    const dx = p[at(b)] - ax;
    const dy = p[at(b) + 1] - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let most = t2;
    for (let i = a + 1; i < b; i++) {
      const px = p[at(i)] - ax;
      const py = p[at(i) + 1] - ay;
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > most) {
        most = d;
        worst = i;
      }
    }
    if (worst < 0) continue;
    keep[worst] = 1;
    stack.push(a, worst, worst, b);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[2 * i], p[2 * i + 1]);
  return out;
}
