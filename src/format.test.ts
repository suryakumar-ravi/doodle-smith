import { describe, expect, it } from 'vitest';
import { clampToPad, createCodec, DEFAULT_MAX_CHARS, FORMAT_VERSION, isSide, MARGIN, MAX_SIDE } from './format.js';
import { DEFAULT_PALETTE, type DoodleOp } from './kit.js';

const P = DEFAULT_PALETTE;
const codec = createCodec();
const { opChars, packDoodle, packOps, unpackDoodle, unpackOps } = codec;
const square = (a: number, b: number, c = P[0], s = 1): DoodleOp => ({ k: 'pen', c, s, pts: [a, a, b, a, b, b, a, b, a, a] });

describe('packing steps', () => {
  it('round-trips each kind of step, to half a px', () => {
    const ops: DoodleOp[] = [
      { k: 'pen', c: P[3], s: 2, pts: [10, 20.5, 30.5, 40] },
      { k: 'erase', s: 3, pts: [5, 5] },
      { k: 'fill', c: P[9], loops: [[0, 0, 100, 0, 100, 50], [10, 10, 20, 10, 20, 20, 10, 20]] },
    ];
    const packed = packOps(ops);
    expect(packed.hex).toBeUndefined();
    expect(unpackOps(packed.ink)).toEqual(ops);
    expect(packed.ink.length + 1).toBe(ops.reduce((n, op) => n + opChars(op), 0));
  });

  it('writes the documented text', () => {
    // (0, 0) is 128 half px from the start: digits 2 and 0, so '20' for each coordinate.
    expect(packOps([{ k: 'pen', c: P[0], s: 1, pts: [0, 0] }]).ink).toBe('p012020');
    expect(packOps([{ k: 'erase', s: 2, pts: [-MARGIN, 0.5] }]).ink).toBe('e20021');
    expect(packOps([{ k: 'fill', c: P[3], loops: [[0, 0, 1, 0, 1, 1]] }]).ink).toBe('f3202022202222');
    expect(packOps([square(0, 0), { k: 'erase', s: 0, pts: [0, 0] }]).ink.split(' ')).toHaveLength(2);
  });

  it('rounds points to half a px and keeps them within the margin', () => {
    const [op] = unpackOps(packOps([{ k: 'pen', c: P[0], s: 0, pts: [-20, 3, 400.25, -64] }]).ink)!;
    expect(op).toEqual({ k: 'pen', c: P[0], s: 0, pts: [-20, 3, 400.5, -64] });
    const [far] = unpackOps(packOps([{ k: 'pen', c: P[0], s: 0, pts: [-500, 5000] }]).ink)!;
    expect((far as { pts: number[] }).pts).toEqual([-MARGIN, 4095 / 2 - MARGIN]);
    expect([clampToPad(-100, 50), clampToPad(500, 50), clampToPad(20, 50)]).toEqual([-MARGIN, 50 + MARGIN, 20]);
  });

  it('carries colours outside the palette in hex, with the nearest palette colour in ink', () => {
    const ops: DoodleOp[] = [
      { k: 'pen', c: '#2050D0', s: 1, pts: [1, 2] },
      { k: 'erase', s: 0, pts: [3, 4] },
      { k: 'pen', c: P[4], s: 1, pts: [5, 6] },
      { k: 'fill', c: '#FF9EC0', loops: [[0, 0, 10, 0, 10, 10]] },
    ];
    const packed = packOps(ops);
    expect(packed.hex).toBe('0:2050D0 3:FF9EC0');
    // Read without hex, the blue is the palette's blue and the pink its nearest, grey.
    expect(unpackOps(packed.ink)!.map((op) => (op.k === 'erase' ? null : op.c))).toEqual([P[7], null, P[4], P[2]]);
    expect(unpackOps(packed.ink, packed.hex)).toEqual(ops);
    expect(packed.ink.length + packed.hex!.length + 2).toBeLessThanOrEqual(ops.reduce((n, op) => n + opChars(op), 0));
  });

  it('turns down hex that does not fit the steps', () => {
    const { ink } = packOps([{ k: 'erase', s: 0, pts: [3, 4] }, square(1, 9)]);
    for (const bad of ['', '1:12345', '1:12345G', '1:abcdef', '0:123456', '2:123456', '1:123456 1:123456', '01:123456', '1:123456 ', ' 1:123456']) {
      expect(unpackOps(ink, bad)).toBeNull();
    }
    expect(unpackOps(ink, '1:12AB56')).not.toBeNull();
  });

  it('turns down anything that is not steps', () => {
    for (const bad of ['x0000', 'p9', 'p00', 'p000', 'pA1' + '0000', 'p04' + '0000', 'e4' + '0000', 'f0' + '00000000', 'fA' + '000000000000', 'p00 ', 'p00!!!!', ' ']) {
      expect(unpackOps(bad)).toBeNull();
    }
    expect(unpackOps('e0' + '0'.repeat(DEFAULT_MAX_CHARS))).toBeNull();
    expect(unpackOps(3 as never)).toBeNull();
  });

  it('packs no steps as empty ink, and reads it back', () => {
    expect(packOps([])).toEqual({ ink: '' });
    expect(unpackOps('')).toEqual([]);
    expect(unpackOps('', '0:123456')).toBeNull();
  });

  it('refuses steps it cannot store', () => {
    expect(() => packOps([{ k: 'pen', c: P[0], s: 4, pts: [0, 0] }])).toThrow(RangeError);
    expect(() => packOps([{ k: 'pen', c: 'red', s: 0, pts: [0, 0] }])).toThrow(RangeError);
  });
});

describe('packing a drawing', () => {
  it('round-trips a drawing through JSON', () => {
    const doodle = { w: 120, h: 160, ops: [square(10, 50), { k: 'fill', c: '#ABCDEF', loops: [[11, 11, 49, 11, 49, 49]] } as DoodleOp] };
    const packed = packDoodle(doodle);
    expect(packed.v).toBe(FORMAT_VERSION);
    expect(unpackDoodle(JSON.parse(JSON.stringify(packed)))).toEqual(doodle);
    expect(unpackDoodle(packDoodle({ w: 10, h: 10, ops: [] }))).toEqual({ w: 10, h: 10, ops: [] });
  });

  it('reads a drawing with no version as version 1', () => {
    const { ink } = packOps([square(10, 50)]);
    expect(unpackDoodle({ w: 120, h: 160, ink })).toEqual({ w: 120, h: 160, ops: [square(10, 50)] });
  });

  it('turns down what is not a drawing', () => {
    const { ink } = packOps([square(10, 50)]);
    for (const bad of [null, '', 3, { w: 0, h: 160, ink }, { w: 120, h: 160.5, ink }, { w: 120, h: MAX_SIDE + 1, ink }, { w: 120, h: 160, ink, hex: 3 }, { w: 120, h: 160 }, { v: 2, w: 120, h: 160, ink }]) {
      expect(unpackDoodle(bad)).toBeNull();
    }
    expect(() => packDoodle({ w: 0, h: 10, ops: [] })).toThrow(RangeError);
  });

  it('checks pad sides', () => {
    expect([isSide(1), isSide(MAX_SIDE), isSide(0), isSide(MAX_SIDE + 1), isSide(1.5), isSide('5')]).toEqual([true, true, false, false, false, false]);
  });
});

describe('createCodec', () => {
  it('uses its own palette and sizes', () => {
    const own = createCodec({ palette: ['#112233', '#445566'], sizeCount: 2 });
    const ops: DoodleOp[] = [{ k: 'pen', c: '#445566', s: 1, pts: [0, 0] }];
    const packed = own.packOps(ops);
    expect(packed).toEqual({ ink: 'p112020' });
    expect(own.unpackOps(packed.ink)).toEqual(ops);
    expect(own.unpackOps('p212020')).toBeNull();
    expect(own.unpackOps('p022020')).toBeNull();
  });

  it('takes its own size limit', () => {
    const small = createCodec({ maxChars: 10 });
    expect(small.unpackOps('p012020 p012020')).toBeNull();
    expect(small.unpackOps('p012020')).not.toBeNull();
  });

  it('refuses palettes and sizes the format cannot hold', () => {
    expect(() => createCodec({ palette: [] })).toThrow(RangeError);
    expect(() => createCodec({ palette: Array.from({ length: 11 }, (_, i) => `#${String(i).padStart(6, '0')}`) })).toThrow(RangeError);
    expect(() => createCodec({ palette: ['#ffffff'] })).toThrow(RangeError);
    expect(() => createCodec({ palette: ['#FFFFFF', '#FFFFFF'] })).toThrow(RangeError);
    expect(() => createCodec({ sizeCount: 0 })).toThrow(RangeError);
    expect(() => createCodec({ sizeCount: 11 })).toThrow(RangeError);
  });
});
