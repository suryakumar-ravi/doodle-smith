import { describe, expect, it } from 'vitest';
import { clamp01, hexOf, hsvOf, isHex, nearest, rgbDistance, rgbOf } from './colour.js';

describe('colour', () => {
  it('turns a colour into hue, saturation and value and back', () => {
    for (const hex of ['#000000', '#FFFFFF', '#7F7F7F', '#E53935', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#123456', '#FEDCBA']) {
      expect(hexOf(hsvOf(hex))).toBe(hex);
    }
    expect(hsvOf('#FF0000')).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvOf('#0000FF')).toEqual({ h: 240, s: 1, v: 1 });
    expect(hsvOf('#808080')).toMatchObject({ h: 0, s: 0 });
  });

  it('makes colours from hue, saturation and value', () => {
    expect(hexOf({ h: 0, s: 1, v: 1 })).toBe('#FF0000');
    expect(hexOf({ h: 359.9, s: 1, v: 1 })).toBe('#FF0000');
    expect(hexOf({ h: 120, s: 0.5, v: 0.5 })).toBe('#408040');
    expect(hexOf({ h: 200, s: 0, v: 1 })).toBe('#FFFFFF');
    expect(hexOf({ h: 200, s: 1, v: 0 })).toBe('#000000');
  });

  it('reads channels and measures distance', () => {
    expect(rgbOf('#10FF80')).toEqual([16, 255, 128]);
    expect(rgbDistance([0, 0, 0], [255, 255, 255])).toBe(765);
    expect(rgbDistance([10, 20, 30], [20, 10, 30])).toBe(20);
  });

  it('finds the nearest of a few colours, the first on a tie', () => {
    expect(nearest('#2050D0', ['#000000', '#1E88E5', '#FFFFFF'])).toBe(1);
    expect(nearest('#F0F0F0', ['#000000', '#1E88E5', '#FFFFFF'])).toBe(2);
    expect(nearest('#808080', ['#7F7F7F', '#818181'])).toBe(0);
  });

  it('checks the colour form and clamps', () => {
    expect(isHex('#A1B2C3')).toBe(true);
    for (const bad of ['#a1b2c3', 'A1B2C3', '#A1B2C', '#A1B2C3D', 3, null]) expect(isHex(bad)).toBe(false);
    expect([clamp01(-1), clamp01(0.5), clamp01(2)]).toEqual([0, 0.5, 1]);
  });
});
