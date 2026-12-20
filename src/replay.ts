import type { DoodleOp, FillOp, StrokeOp } from './kit.js';
import { strokePath, tenth } from './path.js';

/*
 * A drawing played back from its steps, as it was drawn: each pen and eraser
 * stroke traced along its points and each fill growing in, at one even pace,
 * the whole of it within a set time however long the drawing is. Everything a
 * frame needs is worked out once, so a frame is a search and a slice: no fill
 * runs again, and only the stroke being drawn gets a new path.
 */

/** How a replay is paced. Every field is optional; see `REPLAY_DEFAULTS`. */
export interface ReplayOptions {
  /** How fast a stroke is traced, in px of the pad a ms. Default 0.8. */
  speed?: number;
  /** The shortest time a stroke takes, so a dot still shows being put down, in ms. Default 90. */
  strokeMinMs?: number;
  /** How long a fill takes to grow in, in ms. Default 260. */
  fillMs?: number;
  /** The pause between one step and the next, in ms. Default 50. */
  gapMs?: number;
  /** The longest a replay may take, in ms: the pace speeds up evenly to fit. Default 7000. */
  maxMs?: number;
}

/** The default pacing. */
export const REPLAY_DEFAULTS: Readonly<Required<ReplayOptions>> = Object.freeze({
  speed: 0.8,
  strokeMinMs: 90,
  fillMs: 260,
  gapMs: 50,
  maxMs: 7000,
});

/**
 * When each step of a replay plays. Make one with `replayPlan` and read frames
 * from it with `replayAt`; it keeps what frames need, worked out once.
 */
export interface ReplayPlan {
  /** The steps being played. */
  readonly ops: readonly DoodleOp[];
  /** When each step starts, in ms from the start of the replay. */
  readonly start: readonly number[];
  /** When each step ends, in ms from the start of the replay. */
  readonly end: readonly number[];
  /** How long the whole replay takes, in ms. */
  readonly total: number;
}

/** What frames of a plan need, kept beside it. */
interface Inner {
  /** For each stroke, how far along it each point is, in px; null for a fill. */
  along: (number[] | null)[];
  /** Strokes' paths, made when first cut short, with where each curve ends in them. */
  cut: ({ d: string; ends: number[] } | undefined)[];
  /** Fills' middles, for growing them in from there. */
  mid: ({ x: number; y: number } | undefined)[];
}

const inners = new WeakMap<ReplayPlan, Inner>();

const alongAll = (ops: readonly DoodleOp[]) => ops.map((op) => (op.k === 'fill' ? null : alongOf(op.pts)));

/** A plan's inner parts, made afresh for a plan put together by hand. */
function innerOf(plan: ReplayPlan): Inner {
  let inner = inners.get(plan);
  if (!inner) {
    inner = { along: alongAll(plan.ops), cut: [], mid: [] };
    inners.set(plan, inner);
  }
  return inner;
}

function alongOf(p: readonly number[]): number[] {
  const out = [0];
  for (let i = 2; i + 1 < p.length; i += 2) out.push(out[out.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  return out;
}

/** The plan for playing `ops` back. */
export function replayPlan(ops: readonly DoodleOp[], options: ReplayOptions = {}): ReplayPlan {
  const o = { ...REPLAY_DEFAULTS, ...options };
  if (!(o.speed > 0) || !(o.maxMs > 0) || o.strokeMinMs < 0 || o.fillMs < 0 || o.gapMs < 0) {
    throw new RangeError('replay speed and maxMs must be positive, and times not negative');
  }
  const along = alongAll(ops);
  const take = ops.map((op, i) => {
    const a = along[i];
    return a ? Math.max(o.strokeMinMs, a[a.length - 1] / o.speed) : o.fillMs;
  });
  const natural = take.reduce((s, ms) => s + ms, 0) + o.gapMs * Math.max(0, ops.length - 1);
  const k = natural > o.maxMs ? o.maxMs / natural : 1;
  const start: number[] = [];
  const end: number[] = [];
  let t = 0;
  for (let i = 0; i < ops.length; i++) {
    if (i) t += o.gapMs * k;
    start.push(t);
    t += take[i] * k;
    end.push(t);
  }
  const plan: ReplayPlan = { ops, start, end, total: t };
  inners.set(plan, { along, cut: [], mid: [] });
  return plan;
}

/**
 * What shows `t` ms into a replay: the first `done` steps whole and, while a
 * step is being drawn, that step so far: a stroke's path cut short, or a fill
 * with how far it has grown in (`f`, 0 to 1) and its middle (`x`, `y`), to
 * scale it up from there.
 */
export interface ReplayFrame {
  /** How many steps, from the first, show whole. */
  done: number;
  /** The stroke being drawn, if one is: the step and its path so far. */
  stroke?: { op: StrokeOp; d: string };
  /** The fill growing in, if one is: the step, how far it has grown (0 to 1) and its middle in px. */
  fill?: { op: FillOp; f: number; x: number; y: number };
}

/** The frame `t` ms into a replay. */
export function replayAt(plan: ReplayPlan, t: number): ReplayFrame {
  const n = plan.ops.length;
  if (t >= plan.total || n === 0) return { done: n };
  if (Number.isNaN(t)) return { done: 0 };
  // The first step that hasn't ended.
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (plan.end[m] > t) hi = m;
    else lo = m + 1;
  }
  const i = lo;
  if (t < plan.start[i]) return { done: i };
  const f = plan.end[i] > plan.start[i] ? (t - plan.start[i]) / (plan.end[i] - plan.start[i]) : 1;
  const op = plan.ops[i];
  if (op.k === 'fill') {
    const inner = innerOf(plan);
    const mid = (inner.mid[i] ??= middleOf(op.loops));
    return { done: i, fill: { op, f, ...mid } };
  }
  const inner = innerOf(plan);
  const along = inner.along[i]!;
  return { done: i, stroke: { op, d: strokeSoFar(plan.ops, inner, i, f * along[along.length - 1]) } };
}

function middleOf(loops: readonly (readonly number[])[]): { x: number; y: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const l of loops) {
    for (let j = 0; j + 1 < l.length; j += 2) {
      x0 = Math.min(x0, l[j]);
      x1 = Math.max(x1, l[j]);
      y0 = Math.min(y0, l[j + 1]);
      y1 = Math.max(y1, l[j + 1]);
    }
  }
  return x0 <= x1 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : { x: 0, y: 0 };
}

/**
 * Stroke `i` drawn as far as `dist` px along it: the same path `strokePath`
 * makes for its points up to there and a last point where it stops, from the
 * whole stroke's path cut at a curve's end and one curve more.
 */
function strokeSoFar(ops: readonly DoodleOp[], inner: Inner, i: number, dist: number): string {
  const op = ops[i] as StrokeOp;
  const p = op.pts;
  const along = inner.along[i]!;
  const n = along.length;
  if (n <= 1) return strokePath(p);
  // The last point reached, and how far on towards the next.
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (along[m] <= dist) lo = m;
    else hi = m - 1;
  }
  const j = lo;
  if (j >= n - 1) return strokePath(p);
  const seg = along[j + 1] - along[j];
  const f = seg > 0 ? Math.min(1, Math.max(0, (dist - along[j]) / seg)) : 0;
  const ex = p[2 * j] + (p[2 * j + 2] - p[2 * j]) * f;
  const ey = p[2 * j + 1] + (p[2 * j + 3] - p[2 * j + 1]) * f;
  const end = `L${tenth(ex)} ${tenth(ey)}`;
  if (j === 0) return `M${tenth(p[0])} ${tenth(p[1])}L${tenth((p[0] + ex) / 2)} ${tenth((p[1] + ey) / 2)}${end}`;
  const cut = (inner.cut[i] ??= cutsOf(p));
  const x = p[2 * j];
  const y = p[2 * j + 1];
  return `${cut.d.slice(0, cut.ends[j - 1])}Q${tenth(x)} ${tenth(y)} ${tenth((x + ex) / 2)} ${tenth((y + ey) / 2)}${end}`;
}

/** `strokePath`'s start and curves, with where each part ends: `ends[0]` after the start, `ends[k]` after the curve at point k. */
function cutsOf(p: readonly number[]): { d: string; ends: number[] } {
  const n = p.length / 2;
  let d = `M${tenth(p[0])} ${tenth(p[1])}L${tenth((p[0] + p[2]) / 2)} ${tenth((p[1] + p[3]) / 2)}`;
  const ends = [d.length];
  for (let i = 1; i < n - 1; i++) {
    const x = p[2 * i];
    const y = p[2 * i + 1];
    d += `Q${tenth(x)} ${tenth(y)} ${tenth((x + p[2 * i + 2]) / 2)} ${tenth((y + p[2 * i + 3]) / 2)}`;
    ends.push(d.length);
  }
  return { d, ends };
}

/** A replay running: from `from` ms into it, since `at` (a clock time in ms), at `speed` times (1 when unset). */
export interface ReplayRun {
  /** Where in the replay it started from, in ms. */
  from: number;
  /** The clock time it started at, in ms (from `Date.now()` or `performance.now()`, say). */
  at: number;
  /** How many times normal speed it plays at. Default 1. */
  speed?: number;
}

/** How far into its plan `run` is at clock time `now`, in ms. */
export function replayTime(run: ReplayRun, now: number): number {
  return run.from + (now - run.at) * (run.speed ?? 1);
}
