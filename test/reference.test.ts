import { describe, expect, it } from 'vitest';
import codecData from './reference/codec.json' with { type: 'json' };
import colourData from './reference/colour.json' with { type: 'json' };
import fillData from './reference/fill.json' with { type: 'json' };
import pathData from './reference/paths.json' with { type: 'json' };
import replayData from './reference/replay.json' with { type: 'json' };
import {
  createCodec,
  fillPath,
  FillGrid,
  hexOf,
  hsvOf,
  imageSize,
  nearest,
  replayAt,
  replayPlan,
  strokeLine,
  strokePath,
  type DoodleOp,
  type Kit,
} from '../src/index.js';

/*
 * A reference corpus: drawings, packed text, paths, fills and replay frames
 * recorded from an earlier implementation of the same engine, with a nine-colour
 * palette, four sizes, a kit with paper and one without, and the default pacing.
 * The package must give the same output, byte for byte and number for number.
 */

const ops = (v: unknown) => v as DoodleOp[];

describe('reference corpus: text format', () => {
  const codec = createCodec({ palette: codecData.palette, sizeCount: codecData.sizeCount, maxChars: codecData.maxChars });

  it('packs every drawing to the same ink and hex, and counts the same characters', () => {
    for (const c of codecData.pack) {
      const packed = codec.packOps(ops(c.ops));
      expect(packed).toEqual(c.hex === undefined ? { ink: c.ink } : { ink: c.ink, hex: c.hex });
      expect(ops(c.ops).map(codec.opChars)).toEqual(c.chars);
    }
  });

  it('unpacks every drawing to the same steps', () => {
    for (const c of codecData.pack) expect(codec.unpackOps(c.ink, c.hex)).toEqual(c.unpacked);
  });

  it('reads valid and broken text the same way, refusing what was refused', () => {
    expect(codecData.read.filter((r) => r.ops === null).length).toBeGreaterThan(20);
    for (const r of codecData.read) expect(codec.unpackOps(r.ink, r.hex)).toEqual(r.ops);
  });
});

describe('reference corpus: paths', () => {
  it('draws the same stroke paths and polylines', () => {
    for (const s of pathData.strokes) {
      expect(strokePath(s.pts)).toBe(s.path);
      expect(strokeLine(s.pts)).toEqual(s.line);
    }
  });

  it('draws the same fill paths', () => {
    for (const f of pathData.fills) expect(fillPath(f.loops)).toBe(f.path);
  });
});

interface FillStep {
  x: number;
  y: number;
  c: string;
  keepLines?: boolean;
  fresh?: boolean;
  undo?: number;
  loops: number[][] | null;
}

describe('reference corpus: flood fill', () => {
  for (const [k, { kit, runs }] of fillData.kits.entries()) {
    it(`finds the same loops, step after step, on kit ${k + 1} (${kit.paper === null ? 'no paper' : 'paper'})`, () => {
      for (const run of runs) {
        let grid = new FillGrid(run.w, run.h, kit as Kit);
        let drawing = ops(run.base).slice();
        for (const step of run.steps as FillStep[]) {
          if (step.fresh) grid = new FillGrid(run.w, run.h, kit as Kit);
          if (step.undo) drawing = drawing.slice(0, -step.undo);
          const loops = grid.fill(drawing, step.x, step.y, step.c, { keepLines: step.keepLines ?? true });
          expect(loops).toEqual(step.loops);
          if (loops) drawing = [...drawing, { k: 'fill', c: step.c, loops }];
        }
      }
    });
  }
});

describe('reference corpus: replay', () => {
  it('plans the same times and builds the same frames', () => {
    for (const c of replayData.cases) {
      const drawing = ops(c.ops);
      const plan = replayPlan(drawing, replayData.pacing);
      expect(plan.start).toEqual(c.start);
      expect(plan.end).toEqual(c.end);
      expect(plan.total).toBe(c.total);
      for (const f of c.frames) {
        const frame = replayAt(plan, f.t);
        expect(frame.done).toBe(f.done);
        expect(frame.stroke?.d).toBe(f.stroke);
        if (frame.stroke) expect(frame.stroke.op).toBe(drawing[f.done]);
        expect(frame.fill && { f: frame.fill.f, x: frame.fill.x, y: frame.fill.y }).toEqual(f.fill);
        if (frame.fill) expect(frame.fill.op).toBe(drawing[f.done]);
      }
    }
  });
});

describe('reference corpus: colours and image sizes', () => {
  it('picks the same nearest palette colour', () => {
    for (const n of colourData.nearest) expect(nearest(n.c, colourData.palette)).toBe(n.i);
  });

  it('converts to and from hue, saturation and value the same way', () => {
    for (const h of colourData.hsv) {
      if (h.c !== undefined) expect(hsvOf(h.c)).toEqual(h.hsv);
      expect(hexOf(h.hsv)).toBe(h.back);
    }
  });

  it('sizes images the same way', () => {
    for (const i of colourData.image) expect(imageSize(i.w, i.h)).toEqual(i.size);
  });
});
