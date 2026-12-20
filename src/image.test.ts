import { describe, expect, it } from 'vitest';
import { imageSize } from './image.js';

describe('imageSize', () => {
  it('scales a pad three times', () => {
    expect(imageSize(360, 480)).toEqual({ width: 1080, height: 1440 });
  });
  it('keeps the longest side at 2048, its shape kept', () => {
    expect(imageSize(1000, 500)).toEqual({ width: 2048, height: 1024 });
  });
  it('never makes an empty picture', () => {
    expect(imageSize(0, 0)).toEqual({ width: 1, height: 1 });
  });
  it('takes its own scale and limit', () => {
    expect(imageSize(100, 50, { scale: 2 })).toEqual({ width: 200, height: 100 });
    expect(imageSize(1000, 500, { max: 500 })).toEqual({ width: 500, height: 250 });
  });
});
