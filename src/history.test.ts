import { describe, expect, it } from 'vitest';
import { canRedo, canUndo, freshSteps, redoStep, stepTo, undoStep } from './history.js';

describe('undo and redo', () => {
  it('steps back and forward', () => {
    let s = stepTo(stepTo(freshSteps('a'), 'b'), 'c');
    expect(s).toEqual({ now: 'c', past: ['a', 'b'], future: [] });
    s = undoStep(undoStep(s));
    expect(s).toEqual({ now: 'a', past: [], future: ['c', 'b'] });
    s = redoStep(s);
    expect(s).toEqual({ now: 'b', past: ['a'], future: ['c'] });
  });

  it('drops what could be redone on a new step', () => {
    const s = stepTo(undoStep(stepTo(freshSteps(1), 2)), 3);
    expect(s).toEqual({ now: 3, past: [1], future: [] });
    expect(canRedo(s)).toBe(false);
  });

  it('does nothing with nothing to undo or redo', () => {
    const s = freshSteps('x');
    expect(undoStep(s)).toBe(s);
    expect(redoStep(s)).toBe(s);
    expect([canUndo(s), canRedo(s)]).toEqual([false, false]);
  });
});
