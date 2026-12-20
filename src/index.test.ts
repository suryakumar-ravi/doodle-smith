import { describe, expect, it } from 'vitest';
import * as ds from './index.js';

describe('doodle-smith', () => {
  it('draws, fills, packs, unpacks and replays a drawing with the defaults', () => {
    const ops: ds.DoodleOp[] = [{ k: 'pen', c: ds.DEFAULT_PALETTE[0], s: 1, pts: [10, 10, 90, 10, 90, 90, 10, 90, 10, 10] }];
    const grid = new ds.FillGrid(100, 100);
    const loops = grid.fill(ops, 50, 50, '#3A7D44');
    expect(loops).not.toBeNull();
    ops.push({ k: 'fill', c: '#3A7D44', loops: loops! });

    const packed = ds.packDoodle({ w: 100, h: 100, ops });
    expect(packed.hex).toBe('1:3A7D44');
    const back = ds.unpackDoodle(JSON.parse(JSON.stringify(packed)))!;
    expect(back.ops).toHaveLength(2);
    expect(ds.unpackOps(packed.ink, packed.hex)).toEqual(back.ops);
    expect(ds.packOps(back.ops)).toEqual({ ink: packed.ink, hex: packed.hex });
    expect(ds.opChars(back.ops[0])).toBe(packed.ink.split(' ')[0].length + 1);

    expect(ds.toSvg(back)).toContain('fill="#3A7D44" fill-rule="evenodd"');
    expect(ds.replayAt(ds.replayPlan(back.ops), Infinity)).toEqual({ done: 2 });
  });

  it('makes kits from the defaults and checks them', () => {
    expect(ds.makeKit()).toEqual(ds.DEFAULT_KIT);
    expect(ds.makeKit({ paper: null })).toEqual({ ...ds.DEFAULT_KIT, paper: null });
    expect(() => ds.makeKit({ sizes: [] })).toThrow(RangeError);
    expect(() => ds.makeKit({ sizes: [0] })).toThrow(RangeError);
    expect(() => ds.makeKit({ eraser: 0 })).toThrow(RangeError);
    expect(() => ds.makeKit({ paper: 'white' })).toThrow(RangeError);
    expect(ds.strokeLook({ k: 'erase', s: 1, pts: [] })).toEqual({ colour: '#FFFFFF', width: 12 });
  });

  it('exports exactly the public API', () => {
    expect(Object.keys(ds).sort()).toEqual([
      'DEFAULT_KIT',
      'DEFAULT_MAX_CHARS',
      'DEFAULT_PALETTE',
      'FILL_TOLERANCE',
      'FORMAT_VERSION',
      'FillGrid',
      'HEX',
      'MARGIN',
      'MAX_SIDE',
      'REPLAY_DEFAULTS',
      'canRedo',
      'canUndo',
      'clampToPad',
      'createCodec',
      'fillPath',
      'freshSteps',
      'hexOf',
      'hsvOf',
      'imageSize',
      'isHex',
      'isSide',
      'makeKit',
      'nearest',
      'opChars',
      'packDoodle',
      'packOps',
      'redoStep',
      'replayAt',
      'replayPlan',
      'replayTime',
      'rgbDistance',
      'rgbOf',
      'stepTo',
      'strokeLine',
      'strokeLook',
      'strokePath',
      'toSvg',
      'undoStep',
      'unpackDoodle',
      'unpackOps',
    ]);
  });

  it('keeps the shared defaults from being changed', () => {
    expect(Object.isFrozen(ds.DEFAULT_KIT)).toBe(true);
    expect(Object.isFrozen(ds.DEFAULT_KIT.sizes)).toBe(true);
    expect(Object.isFrozen(ds.DEFAULT_PALETTE)).toBe(true);
    expect(Object.isFrozen(ds.REPLAY_DEFAULTS)).toBe(true);
    expect(Object.isFrozen(ds.createCodec().palette)).toBe(true);
  });
});
