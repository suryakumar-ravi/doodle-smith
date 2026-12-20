import { describe, expect, it } from 'vitest';
import { fillPath, strokeLine, strokePath, tenth } from './path.js';

describe('paths', () => {
  it('draws a single point as a dot and a stroke through its midpoints', () => {
    expect(strokePath([4, 5])).toBe('M4 5l.01 0');
    expect(strokePath([0, 0, 10, 0])).toBe('M0 0L5 0L10 0');
    expect(strokePath([0, 0, 10, 0, 10, 10])).toBe('M0 0L5 0Q10 0 10 5L10 10');
  });

  it('draws fill loops as one closed path', () => {
    expect(fillPath([[0, 0, 4, 0, 4, 4]])).toBe('M0 0L4 0L4 4Z');
    expect(fillPath([[0, 0, 9, 0, 9, 9], [1, 1, 2, 1, 2, 2]])).toBe('M0 0L9 0L9 9ZM1 1L2 1L2 2Z');
  });

  it('rounds to a tenth', () => {
    expect([tenth(1.04), tenth(1.06), tenth(-0.25)]).toEqual([1, 1.1, -0.2]);
  });

  it('follows the curves as a polyline', () => {
    const line = strokeLine([0, 0, 10, 0, 10, 10]);
    expect(line.slice(0, 4)).toEqual([0, 0, 5, 0]);
    expect(line.slice(-2)).toEqual([10, 10]);
    expect(line.length).toBeGreaterThan(8);
    expect(strokeLine([1, 2, 3, 4])).toEqual([1, 2, 3, 4]);
  });
});
