import { describe, expect, it } from 'vitest';
import { FillGrid, growRuns, mergeRuns, outline, shrinkRuns, simplifyLoop, smoothLoop, type Runs } from './fill.js';
import type { DoodleOp, Kit } from './kit.js';

const INK = '#000000';
const PAPER = '#FFFFFF';
/** Pen widths 4, 8, 16 and 24 px: a size-1 line at x = 20 covers 16 to 24. */
const KIT: Kit = { sizes: [4, 8, 16, 24], eraser: 2, paper: PAPER };
/** Fill colours far from the ink and from each other. */
const FILLS = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#6D4C41', '#9E9E9E'];
const BLUE = '#1E88E5';

/** A square outline drawn with the pen from (a, a) to (b, b). */
const square = (a: number, b: number, c = INK, s = 1): DoodleOp => ({ k: 'pen', c, s, pts: [a, a, b, a, b, b, a, b, a, a] });
const grid = (w = 100, h = 100, kit: Kit = KIT) => new FillGrid(w, h, kit);

describe('filling', () => {
  /** A grid showing every fill whole, as it is drawn: one that doesn't keep lines. */
  const drawn = (ops: readonly DoodleOp[]) => {
    const g = grid();
    g.fill([], 0, 0, PAPER, { keepLines: false });
    g.sync(ops);
    return g;
  };

  it('colours inside a shape as far as its lines, and a little under them', () => {
    const g = grid();
    const ops = [square(20, 80)];
    const loops = g.fill(ops, 50, 50, BLUE, { keepLines: false })!;
    expect(loops).toHaveLength(1);
    g.sync([...ops, { k: 'fill', c: BLUE, loops }]);
    expect(g.at(50, 50)).toBe(BLUE);
    expect(g.at(25, 50)).toBe(BLUE);
    expect(g.at(10, 10)).toBe(PAPER);
    // The line covers 16 to 24: the fill reaches 1 px under its inner edge, no further.
    expect(g.at(20, 50)).toBe(INK);
    expect(g.at(23.2, 50)).toBe(BLUE);
  });

  it('with lines kept, reaches half a px under a line, and filling again reaches no further', () => {
    const g = grid();
    const ops: DoodleOp[] = [square(20, 80)];
    for (const [x, i] of [[50, 0], [5, 1], [50, 2], [5, 3], [50, 4], [5, 5]]) ops.push({ k: 'fill', c: FILLS[i], loops: g.fill(ops, x, 50, FILLS[i])! });
    const shown = drawn(ops);
    expect(shown.at(23.7, 50)).toBe(FILLS[4]);
    expect(shown.at(23.2, 50)).toBe(INK);
    expect(shown.at(16.8, 50)).toBe(INK);
    expect(shown.at(16.3, 50)).toBe(FILLS[5]);
    // The grid keeps the line whole.
    g.sync(ops);
    expect(g.at(23.7, 50)).toBe(INK);
  });

  it('with lines kept, never fills through a thin line, however often it is filled', () => {
    const g = grid();
    const ops: DoodleOp[] = [square(20, 80, INK, 0)];
    for (let i = 0; i < 8; i++) ops.push({ k: 'fill', c: FILLS[i], loops: g.fill(ops, i % 2 ? 5 : 50, 50, FILLS[i])! });
    const shown = drawn(ops);
    expect(shown.at(50, 50)).toBe(FILLS[6]);
    expect(shown.at(5, 5)).toBe(FILLS[7]);
    expect(shown.at(20, 50)).toBe(INK);
  });

  it('with lines kept, paints a fill it did not find (one loaded from storage) without what it grew', () => {
    const ops: DoodleOp[] = [square(20, 80)];
    const loops = grid().fill(ops, 50, 50, BLUE)!;
    const g = grid();
    g.sync([...ops, { k: 'fill', c: BLUE, loops: loops.map((l) => [...l]) }]);
    expect(g.at(23.7, 50)).toBe(INK);
    expect(g.at(24.3, 50)).toBe(BLUE);
  });

  it('colours around a shape, leaving it a hole', () => {
    const g = grid();
    const ops = [square(20, 80)];
    const loops = g.fill(ops, 5, 5, FILLS[0])!;
    expect(loops).toHaveLength(2);
    g.sync([...ops, { k: 'fill', c: FILLS[0], loops }]);
    expect(g.at(5, 5)).toBe(FILLS[0]);
    expect(g.at(95, 95)).toBe(FILLS[0]);
    expect(g.at(50, 50)).toBe(PAPER);
  });

  it('changes nothing with the colour that is already there', () => {
    const g = grid(60, 60);
    expect(g.fill([square(10, 50)], 30, 30, FILLS[2])).not.toBeNull();
    expect(g.fill([square(10, 50)], 30, 30, PAPER)).toBeNull();
    expect(g.fill([square(10, 50, FILLS[2])], 10, 10, FILLS[2])).toBeNull();
  });

  it('treats close colours as one area', () => {
    // A blue box filled yellow, an orange line across it: red poured on the yellow runs over the orange too.
    const g = grid();
    const ops: DoodleOp[] = [square(20, 80, BLUE)];
    ops.push({ k: 'fill', c: '#FFC800', loops: g.fill(ops, 50, 50, '#FFC800')! });
    ops.push({ k: 'pen', c: '#FF9900', s: 1, pts: [20, 50, 80, 50] });
    ops.push({ k: 'fill', c: FILLS[0], loops: g.fill(ops, 50, 30, FILLS[0])! });
    g.sync(ops);
    expect(g.at(50, 50)).toBe(FILLS[0]);
    expect(g.at(50, 70)).toBe(FILLS[0]);
    expect(g.at(5, 5)).toBe(PAPER);
  });

  it('keeps those colours apart with a lower tolerance', () => {
    const g = new FillGrid(100, 100, KIT, { tolerance: 20 });
    const ops: DoodleOp[] = [square(20, 80, BLUE)];
    ops.push({ k: 'fill', c: '#FFC800', loops: g.fill(ops, 50, 50, '#FFC800')! });
    ops.push({ k: 'pen', c: '#FF9900', s: 1, pts: [20, 50, 80, 50] });
    ops.push({ k: 'fill', c: FILLS[0], loops: g.fill(ops, 50, 30, FILLS[0])! });
    g.sync(ops);
    expect(g.at(50, 30)).toBe(FILLS[0]);
    expect(g.at(50, 70)).toBe('#FFC800');
    expect(() => new FillGrid(10, 10, KIT, { tolerance: -1 })).toThrow(RangeError);
  });

  it('rubs out with paper, which a fill then flows through', () => {
    const g = grid();
    const ops: DoodleOp[] = [square(20, 80), { k: 'erase', s: 3, pts: [80, 50] }];
    const loops = g.fill(ops, 50, 50, FILLS[0])!;
    g.sync([...ops, { k: 'fill', c: FILLS[0], loops }]);
    expect(g.at(5, 5)).toBe(FILLS[0]);
  });

  it('fills with any colour, and tells apart colours outside any palette', () => {
    const g = grid();
    const ops: DoodleOp[] = [square(20, 80)];
    ops.push({ k: 'fill', c: '#3A7D44', loops: g.fill(ops, 50, 50, '#3A7D44')! });
    expect(g.fill(ops, 50, 50, '#3A7D45')).toBeNull();
    ops.push({ k: 'pen', c: '#E11D74', s: 1, pts: [20, 50, 80, 50] });
    g.sync(ops);
    expect(g.at(50, 40)).toBe('#3A7D44');
    expect(g.at(50, 50)).toBe('#E11D74');
    // Far enough from the green to stop a fill poured on it.
    ops.push({ k: 'fill', c: FILLS[2], loops: g.fill(ops, 50, 30, FILLS[2])! });
    g.sync(ops);
    expect(g.at(50, 70)).toBe('#3A7D44');
  });

  it('with no paper, fills bare surface as far as any ink, and the eraser clears back to it', () => {
    const bare: Kit = { sizes: [1.5, 2.5, 5, 9], eraser: 2.2, paper: null };
    const g = grid(100, 100, bare);
    // A white line is still ink.
    const ops: DoodleOp[] = [square(20, 80, '#FFFFFF')];
    const loops = g.fill(ops, 50, 50, FILLS[0])!;
    g.sync([...ops, { k: 'fill', c: FILLS[0], loops }]);
    expect(g.at(50, 50)).toBe(FILLS[0]);
    expect(g.at(5, 5)).toBeNull();
    // Rubbed through, the square lets a fill out onto the surface.
    const rubbed: DoodleOp[] = [...ops, { k: 'erase', s: 3, pts: [80, 50] }];
    expect(g.at(80, 50)).toBe('#FFFFFF');
    g.sync(rubbed);
    expect(g.at(80, 50)).toBeNull();
    g.sync([...rubbed, { k: 'fill', c: FILLS[0], loops: g.fill(rubbed, 50, 50, FILLS[0])! }]);
    expect(g.at(5, 5)).toBe(FILLS[0]);
    // An empty surface fills whole.
    expect(grid(40, 40, bare).fill([], 10, 10, FILLS[3])).toEqual([[0, 0, 0, 40, 40, 40, 40, 0]]);
  });

  it('starts over after an undo', () => {
    const g = grid();
    const a = square(20, 80);
    g.sync([a, square(40, 60, FILLS[3])]);
    expect(g.at(40, 50)).toBe(FILLS[3]);
    g.sync([a]);
    expect(g.at(40, 50)).toBe(PAPER);
    expect(g.at(20, 50)).toBe(INK);
  });

  it('works with the default kit', () => {
    const g = new FillGrid(50, 50);
    expect(g.at(10, 10)).toBe('#FFFFFF');
    expect(g.fill([square(10, 40)], 25, 25, BLUE)).toHaveLength(1);
  });
});

describe('tracing an area', () => {
  /** Rows of '#' and '.', as runs. */
  const runsOf = (rows: string[]): Runs => rows.map((row) => mergeRuns([...row].flatMap((ch, x) => (ch === '#' ? [x, x + 1] : []))));

  it('merges runs that overlap or touch', () => {
    expect(mergeRuns([5, 7, 0, 2, 2, 3, 6, 9])).toEqual([0, 3, 5, 9]);
  });

  it('outlines a cell by its corners', () => {
    expect(outline(runsOf(['...', '.#.', '...']), 3)).toEqual([[1, 1, 1, 2, 2, 2, 2, 1]]);
  });

  it('outlines a run as one side, however long', () => {
    expect(outline(runsOf(['####', '####']), 4)).toEqual([[0, 0, 0, 2, 4, 2, 4, 0]]);
  });

  it('keeps cells that only touch at a corner apart', () => {
    expect(outline(runsOf(['#.', '.#']), 2)).toHaveLength(2);
  });

  it('outlines a hole as a loop of its own', () => {
    expect(outline(runsOf(['###', '#.#', '###']), 3)).toHaveLength(2);
  });

  it('grows an area by a cell across and up and down', () => {
    expect(growRuns(runsOf(['....', '.#..', '....']), 4)).toEqual(runsOf(['.#..', '###.', '.#..']));
  });

  it('grows it by two cells in one go as by one cell twice', () => {
    const area = runsOf(['......', '......', '..#...', '......', '#.....']);
    expect(growRuns(area, 6, 2)).toEqual(growRuns(growRuns(area, 6), 6));
    expect(growRuns(area, 6, 2)).toEqual(runsOf(['..#...', '.###..', '#####.', '####..', '###...']));
  });

  it('shrinks an area back from what it grew, counting past the edges as inside', () => {
    const area = runsOf(['#...........', '#...........', '#...........', '#......##...', '#......##...', '#...........', '#...........']);
    expect(shrinkRuns(growRuns(area, 12, 2), 12, 2)).toEqual(area);
    expect(shrinkRuns(runsOf(['####', '####', '##..']), 4)).toEqual(runsOf(['####', '##..', '#...']));
  });

  it('takes the stairs out of a slope, and keeps a box\'s corners', () => {
    // Steps of 2 across and 1 down: their sides' middles lie on one line.
    const smooth = smoothLoop([0, 0, 2, 0, 2, 1, 4, 1, 4, 2, 6, 2, 6, 5, 0, 5]);
    expect(smooth.slice(0, 8)).toEqual([1, 0, 2, 0.5, 3, 1, 4, 1.5]);
    for (let i = 0; i < 8; i += 2) expect(smooth[i + 1]).toBe((smooth[i] - 1) / 2);
    expect(smoothLoop([0, 0, 10, 0, 10, 8, 0, 8])).toEqual([0, 0, 10, 0, 10, 0, 10, 8, 10, 8, 0, 8, 0, 8, 0, 0]);
  });

  it('straightens a staircase', () => {
    const stairs = [0, 0, 1, 0, 1, 1, 2, 1, 2, 2, 3, 2, 3, 3, 0, 3];
    expect(simplifyLoop(stairs, 0.75).length).toBeLessThan(stairs.length);
    expect(simplifyLoop([0, 0, 1, 0, 1, 1], 5)).toEqual([0, 0, 1, 0, 1, 1]);
  });
});
