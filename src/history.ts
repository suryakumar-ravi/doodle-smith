/**
 * Undo and redo over any value: what it is now, what it was before each step,
 * and what was undone, newest last. Clearing a drawing is a step like any
 * other, so it can be undone; a new step drops what could be redone.
 */
export interface Steps<T> {
  /** What it is now. */
  readonly now: T;
  /** What it was before each step, oldest first. */
  readonly past: readonly T[];
  /** What was undone, the most recently undone last. */
  readonly future: readonly T[];
}

/** A history with nothing to undo or redo. */
export const freshSteps = <T>(now: T): Steps<T> => ({ now, past: [], future: [] });

/** A new step: what it was goes into the past, and nothing is left to redo. */
export const stepTo = <T>(s: Steps<T>, next: T): Steps<T> => ({ now: next, past: [...s.past, s.now], future: [] });

/** Back one step, or the same history when there is nothing to undo. */
export const undoStep = <T>(s: Steps<T>): Steps<T> =>
  s.past.length ? { now: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [...s.future, s.now] } : s;

/** Forward one step, or the same history when there is nothing to redo. */
export const redoStep = <T>(s: Steps<T>): Steps<T> =>
  s.future.length ? { now: s.future[s.future.length - 1], past: [...s.past, s.now], future: s.future.slice(0, -1) } : s;

/** Whether there is anything to undo. */
export const canUndo = <T>(s: Steps<T>): boolean => s.past.length > 0;

/** Whether there is anything to redo. */
export const canRedo = <T>(s: Steps<T>): boolean => s.future.length > 0;
