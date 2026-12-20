import { describe, expect, it } from 'vitest';
import type { Doodle, Kit } from './kit.js';
import { toSvg } from './svg.js';

const doodle: Doodle = {
  w: 100,
  h: 80,
  ops: [
    { k: 'pen', c: '#E53935', s: 1, pts: [10, 10, 90, 10] },
    { k: 'fill', c: '#1E88E5', loops: [[0, 0, 10, 0, 10, 10]] },
    { k: 'erase', s: 0, pts: [50, 10] },
  ],
};

describe('toSvg', () => {
  it('draws paper, strokes, fills and the eraser in paper colour', () => {
    const svg = toSvg(doodle);
    expect(svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80" viewBox="0 0 100 80">' +
        '<rect width="100" height="80" fill="#FFFFFF"/>' +
        '<path d="M10 10L50 10L90 10" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke="#E53935"/>' +
        '<path d="M0 0L10 0L10 10Z" fill="#1E88E5" fill-rule="evenodd"/>' +
        '<path d="M50 10l.01 0" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke="#FFFFFF"/>' +
        '</svg>',
    );
  });

  it('masks out what came before an eraser on a kit with no paper', () => {
    const kit: Kit = { sizes: [2, 4], eraser: 3, paper: null };
    const svg = toSvg({ ...doodle, ops: [...doodle.ops, { k: 'pen', c: '#000000', s: 0, pts: [1, 1] }] }, { kit, idPrefix: 'x' });
    // No paper: the only rect is the mask's.
    expect(svg.replace(/<defs>.*<\/defs>/, '')).not.toContain('<rect');
    expect(svg).toContain('<mask id="x-e0" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="80">');
    expect(svg).toContain('<path d="M50 10l.01 0" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke="#000000"/></mask>');
    // The stroke and fill drawn before are masked; the stroke after is not.
    expect(svg).toMatch(/<g mask="url\(#x-e0\)"><path d="M10 10[^"]*"[^>]*\/><path d="M0 0L10 0L10 10Z"[^>]*\/><\/g><path d="M1 1l\.01 0"/);
  });

  it('sizes the output as asked', () => {
    expect(toSvg({ w: 10, h: 20, ops: [] }, { width: 100, height: 200 })).toContain('width="100" height="200" viewBox="0 0 10 20"');
  });
});
