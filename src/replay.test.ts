import { describe, expect, it } from 'vitest';
import type { DoodleOp } from './kit.js';
import { strokePath } from './path.js';
import { REPLAY_DEFAULTS, replayAt, replayPlan, replayTime } from './replay.js';

const { speed, strokeMinMs, fillMs, gapMs, maxMs } = REPLAY_DEFAULTS;
const pen = (pts: number[]): DoodleOp => ({ k: 'pen', c: '#000000', s: 1, pts });
const fill: DoodleOp = { k: 'fill', c: '#FDD835', loops: [[10, 10, 50, 10, 50, 30, 10, 30]] };

describe('replay', () => {
  it('traces strokes at one pace, fills in a set time, with gaps between steps', () => {
    const plan = replayPlan([pen([0, 0, 80, 0]), fill, pen([0, 0, 0, 160])]);
    expect(plan.end[0] - plan.start[0]).toBeCloseTo(80 / speed);
    expect(plan.end[1] - plan.start[1]).toBe(fillMs);
    expect(plan.end[2] - plan.start[2]).toBeCloseTo(160 / speed);
    expect(plan.start[1] - plan.end[0]).toBe(gapMs);
    expect(plan.total).toBeCloseTo(240 / speed + fillMs + 2 * gapMs);
  });

  it('plays nothing at any time for no steps, and starts from nothing before the start', () => {
    const empty = replayPlan([]);
    expect(empty.total).toBe(0);
    for (const t of [-5, 0, 10, Number.NaN]) expect(replayAt(empty, t)).toEqual({ done: 0 });
    const plan = replayPlan([pen([0, 0, 80, 0])]);
    expect(replayAt(plan, -5)).toEqual({ done: 0 });
    expect(replayAt(plan, Number.NaN)).toEqual({ done: 0 });
  });

  it('plays a plan copied or put together by hand the same way', () => {
    const plan = replayPlan([pen([0, 0, 40, 10, 80, 0, 120, 30]), fill]);
    const copy = { ...plan };
    for (const t of [0, 20, 60, 120, plan.start[1] + 10]) expect(replayAt(copy, t)).toEqual(replayAt(plan, t));
  });

  it('gives a dot time to show', () => {
    const plan = replayPlan([pen([5, 5])]);
    expect(plan.total).toBe(strokeMinMs);
    expect(replayAt(plan, 10).stroke?.d).toBe(strokePath([5, 5]));
  });

  it('never runs longer than the limit, keeping the pace even', () => {
    const plan = replayPlan(Array.from({ length: 200 }, (_, i) => pen([0, i, 400, i])));
    expect(plan.total).toBeCloseTo(maxMs);
    expect(plan.end[150] - plan.start[150]).toBeCloseTo(plan.end[0] - plan.start[0]);
  });

  it('takes its own pacing', () => {
    const plan = replayPlan([pen([0, 0, 100, 0]), fill], { speed: 1, fillMs: 100, gapMs: 0 });
    expect(plan.total).toBeCloseTo(200);
    expect(replayPlan([pen([0, 0, 1000, 0])], { maxMs: 500 }).total).toBeCloseTo(500);
    expect(() => replayPlan([], { speed: 0 })).toThrow(RangeError);
    expect(() => replayPlan([], { gapMs: -1 })).toThrow(RangeError);
  });

  it('shows the steps done, then the one being drawn', () => {
    const plan = replayPlan([pen([0, 0, 80, 0]), fill, pen([0, 0, 0, 160])]);
    expect(replayAt(plan, 0)).toMatchObject({ done: 0 });
    // In the gap after the first stroke.
    expect(replayAt(plan, plan.end[0] + 1)).toEqual({ done: 1 });
    const growing = replayAt(plan, plan.start[1] + fillMs / 2);
    expect(growing.done).toBe(1);
    expect(growing.fill?.f).toBeCloseTo(0.5);
    expect(growing.fill).toMatchObject({ x: 30, y: 20 });
    expect(replayAt(plan, plan.total)).toEqual({ done: 3 });
    expect(replayAt(plan, plan.total + 500)).toEqual({ done: 3 });
  });

  it('cuts a stroke short as strokePath would draw its points so far', () => {
    const pts = [0, 0, 30, 0, 30, 40, 60, 40, 60, 100, 0, 100];
    const plan = replayPlan([pen(pts)]);
    const length = 30 + 40 + 30 + 60 + 60;
    for (const dist of [0, 10, 29.5, 31, 55, 70.5, 99.5, 130, 159, 200.5, length]) {
      const t = (dist / length) * plan.total;
      // The points passed, and where along the next segment it is now.
      let j = 0;
      let at = 0;
      const seg = (k: number) => Math.hypot(pts[2 * k + 2] - pts[2 * k], pts[2 * k + 3] - pts[2 * k + 1]);
      while (j < pts.length / 2 - 1 && at + seg(j) <= dist) at += seg(j++);
      let want: string;
      if (j >= pts.length / 2 - 1) want = strokePath(pts);
      else {
        const f = (dist - at) / seg(j);
        const e = [pts[2 * j] + (pts[2 * j + 2] - pts[2 * j]) * f, pts[2 * j + 1] + (pts[2 * j + 3] - pts[2 * j + 1]) * f];
        want = strokePath([...pts.slice(0, 2 * j + 2), ...e]);
      }
      const got = replayAt(plan, t);
      expect(got.stroke ? got.stroke.d : strokePath(pts)).toBe(want);
    }
  });

  it('plays an empty drawing as nothing', () => {
    const plan = replayPlan([]);
    expect(plan.total).toBe(0);
    expect(replayAt(plan, 0)).toEqual({ done: 0 });
  });

  it('keeps a frame quick for a busy drawing', () => {
    const busy = Array.from({ length: 300 }, (_, s) => pen(Array.from({ length: 400 }, (_, i) => (i % 2 ? s : i))));
    const plan = replayPlan(busy);
    const t0 = Date.now();
    for (let t = 0; t < plan.total; t += 33) replayAt(plan, t);
    // About 212 frames: well under a ms each.
    expect(Date.now() - t0).toBeLessThan(400);
  });
});

describe('replayTime', () => {
  it('runs at 1x when no speed is set', () => {
    expect(replayTime({ from: 100, at: 1000 }, 1500)).toBe(600);
  });
  it('scales the time since it started by the speed', () => {
    expect(replayTime({ from: 0, at: 1000, speed: 2 }, 1500)).toBe(1000);
    expect(replayTime({ from: 200, at: 1000, speed: 0.25 }, 1400)).toBe(300);
  });
});
