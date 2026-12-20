# doodle-smith

[![npm](https://img.shields.io/npm/v/doodle-smith.svg)](https://www.npmjs.com/package/doodle-smith) [![CI](https://github.com/suryakumar-ravi/doodle-smith/actions/workflows/ci.yml/badge.svg)](https://github.com/suryakumar-ravi/doodle-smith/actions/workflows/ci.yml)

On npm: **[doodle-smith](https://www.npmjs.com/package/doodle-smith)**

**The engine behind a drawing pad, in plain TypeScript, for React Native and the web.** Freehand pen and eraser strokes, a paint-bucket flood fill that comes out as vector outlines, undo and redo, a compact text format to save or send drawings, stroke-by-stroke replay, and SVG output. No dependencies; runs on Hermes, in browsers, Node and workers.

## What it solves

A sketch, doodle or signature pad needs more than capturing touch points. Strokes have to look smooth when the pointer only reports a few points a frame. A paint bucket needs pixels, but a vector drawing has none, and a naive fill leaves a halo of paper at anti-aliased edges or eats into lines when the same area is filled twice. Undo has to cover fills and clears. Drawings have to be stored or sent small and read back safely from other people. Replaying how something was drawn needs timing that stays fast on long drawings. doodle-smith does all of that on plain data: steps go in, SVG path strings come out, and you draw them with whatever renderer you already use (`react-native-svg`, Skia, a 2D canvas, SVG).

**Use this when you need:**

- a drawing, sketch, doodle or signature pad in React Native, Expo or a web app, and you want to keep the drawing as vector data rather than a bitmap;
- a flood fill / paint bucket on a vector drawing, without reading back canvas pixels (which React Native can't do cheaply);
- smooth curves from sparse touch or pointer points;
- undo and redo over strokes, fills and clears;
- to save a drawing in a database, send it in a message or sync it between devices as a few kB of text, and to read untrusted drawings safely;
- to replay a drawing stroke by stroke, or export it to SVG or a PNG of the right size;
- the same drawing to render identically on every device from the same data.

**When not to use it:**

- Raster painting with textured brushes, pressure, blur or blend modes: strokes here are round-capped vector lines of fixed widths.
- Editing photos: the fill works on the drawing's own steps, not on the pixels of an image under it.
- A whiteboard with shapes, text boxes, selection and live multi-user merging: this is a freehand drawing engine, not a scene graph.
- A ready-made UI component: you bring the gestures, the toolbar and the renderer; this gives you everything between them.

## Install

```sh
npm install doodle-smith
```

ES modules and CommonJS are both included, so it works with Metro (Expo, React Native), Vite, webpack, Node, Vitest and Jest without configuration.

## Quick start

```ts
import { FillGrid, packDoodle, toSvg, unpackDoodle, type DoodleOp } from 'doodle-smith';

const ops: DoodleOp[] = [{ k: 'pen', c: '#000000', s: 1, pts: [20, 20, 180, 20, 180, 140, 20, 140, 20, 20] }];
const loops = new FillGrid(200, 160).fill(ops, 100, 80, '#FDD835'); // paint bucket at (100, 80)
if (loops) ops.push({ k: 'fill', c: '#FDD835', loops });

const saved = JSON.stringify(packDoodle({ w: 200, h: 160, ops })); // small text, safe to store or send
const drawing = unpackDoodle(JSON.parse(saved)); // null if it isn't a valid drawing
console.log(toSvg(drawing!));
```

## A pad, step by step

```ts
import { FillGrid, freshSteps, stepTo, undoStep, type DoodleOp } from 'doodle-smith';

const W = 360;
const H = 480;
let history = freshSteps<DoodleOp[]>([]);
const grid = new FillGrid(W, H);

// A pen stroke: the pointer's points in px of the pad, x, y, x, y, ...
history = stepTo(history, [...history.now, { k: 'pen', c: '#000000', s: 1, pts: [40, 40, 200, 60, 320, 200, 40, 40] }]);

// A fill where the user tapped: the outline of the area it coloured.
const loops = grid.fill(history.now, 120, 80, '#FDD835');
if (loops) history = stepTo(history, [...history.now, { k: 'fill', c: '#FDD835', loops }]);

// Undo the fill.
history = undoStep(history);
```

## Steps

A drawing is `{ w, h, ops }`: the pad's size in px when it was drawn and its steps in order. Coordinates are px of that pad, so draw it scaled to show it at another size.

| Step | Fields |
|---|---|
| `{ k: 'pen', c, s, pts }` | A stroke in colour `c` through the points `pts` (`[x, y, x, y, ...]`), with size `s`, an index into the kit's `sizes`. |
| `{ k: 'erase', s, pts }` | An eraser stroke. |
| `{ k: 'fill', c, loops }` | A filled area: closed loops of points, holes included, drawn with the even-odd rule. Make one with `FillGrid.fill`. |

Colours are `#` and six upper-case hex digits. A step array is plain data: keep it in state, compare it, put it in undo history.

## Kit

What a surface draws with. Every part has a neutral default; pass your own anywhere a kit is taken.

```ts
import { makeKit } from 'doodle-smith';

const kit = makeKit({ sizes: [2, 5, 10, 20], eraser: 2, paper: '#FFF8E7' });
```

| Field | Default | |
|---|---|---|
| `sizes` | `[3, 6, 12, 24]` | Pen widths in px, smallest first. |
| `eraser` | `2` | The eraser rubs this many times wider than the pen at the same size. |
| `paper` | `#FFFFFF` | The background, which the eraser paints. `null` when there is something under the drawing (a photo, a page): the eraser clears ink to show it, and a fill treats bare places as their own area. |

`strokeLook(op, kit)` gives a stroke's colour and width. `DEFAULT_PALETTE` is ten everyday colours for a picker; any colour can be drawn with.

## Drawing it yourself

```ts
import { fillPath, strokeLook, strokePath } from 'doodle-smith';

for (const op of doodle.ops) {
  if (op.k === 'fill') {
    ctx.fillStyle = op.c;
    ctx.fill(new Path2D(fillPath(op.loops)), 'evenodd');
  } else {
    const { colour, width } = strokeLook(op, kit);
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = colour === null ? 'destination-out' : 'source-over';
    ctx.strokeStyle = colour ?? '#000000';
    ctx.stroke(new Path2D(strokePath(op.pts)));
  }
}
```

`strokePath` draws a single point as a dot and longer strokes as quadratic curves through the midpoints between points, so a few points a frame still make a smooth line. `toSvg(doodle, { kit, width, height })` does all of this as an SVG document, masking eraser strokes when the kit has no paper.

## Fill

`new FillGrid(w, h, kit?, { tolerance? })` keeps the colour of every half px of the pad, painted from the same steps you draw. `grid.fill(ops, x, y, colour)` finds the area around the point as far as lines of another colour, grows it under those lines so no paper shows at their soft edges, and returns its outline as loops (or `null` when the colour is already there). Add the fill step to the drawing to keep it.

- Colours within `tolerance` (default 96, as the sum of the RGB channels' differences) count as one area, so fills cope with slightly different shades.
- With lines kept (the default), a fill grows half a px under the lines and the grid paints each fill without what it grew, so filling the same area again and again never eats through a line. Pass `{ keepLines: false }` as the fifth argument to grow a full px.
- The grid repaints only new steps. After an undo or a clear it starts over, so keep one grid per pad and call `fill` with the current steps. Steps are compared by identity.
- `grid.at(x, y)` tells the colour at a point, for an eyedropper.

## Text format

`packDoodle` and `packOps` write steps as compact text; `unpackDoodle` and `unpackOps` read it back strictly and return `null` for anything that isn't valid, so they are safe on input from other people. Points are stored to half a px. Packing throws a `RangeError` for a step it could not write faithfully (a size out of range, a colour not like `#1A2B3C`), so bad data never reaches storage. An empty `ink` is a drawing with no steps.

`packDoodle` adds `v: 1`, the format version; `unpackDoodle` reads drawings with or without it. To store steps in a shape of your own, use `packOps` and `unpackOps` and keep `ink` (and `hex`, when present) beside your own fields.

The default functions store the ten `DEFAULT_PALETTE` colours as one digit each, and any other colour as six hex digits in a separate `hex` string. With a palette of your own, make a codec and use it on both sides:

```ts
import { createCodec } from 'doodle-smith';

const codec = createCodec({ palette: ['#1B1B1B', '#FAFAFA', '#D64545', '#3D7DD8'], sizeCount: 3 });
const packed = codec.packDoodle(doodle);
```

[FORMAT.md](FORMAT.md) describes the format exactly.

## Replay

Play a drawing back as it was drawn, at an even pace, within a set time however long it is:

```ts
import { replayAt, replayPlan } from 'doodle-smith';

const plan = replayPlan(doodle.ops, { maxMs: 5000 });
const started = performance.now();

function frame() {
  const f = replayAt(plan, performance.now() - started);
  // Draw doodle.ops.slice(0, f.done) whole, then:
  // f.stroke: the stroke being drawn, with its path so far (f.stroke.d)
  // f.fill: the fill growing in (f.fill.f from 0 to 1, from its middle f.fill.x, f.fill.y)
  if (f.done < plan.ops.length) requestAnimationFrame(frame);
}
```

Options: `speed` (px a ms, 0.8), `strokeMinMs` (90), `fillMs` (260), `gapMs` (50) and `maxMs` (7000), also in `REPLAY_DEFAULTS`. A plan has `ops`, `start` and `end` (each step's times in ms) and `total`. Each frame is a binary search and a slice of a path made once, so it stays quick on long drawings. `replayTime({ from, at, speed })` tracks a replay that can be paused or played faster.

## Also included

- `freshSteps`, `stepTo`, `undoStep`, `redoStep`, `canUndo`, `canRedo`: undo history over any value.
- `hsvOf`, `hexOf`: convert colours to and from hue, saturation and value, for a colour picker. `nearest` finds the closest colour in a list.
- `imageSize(w, h, { scale, max })`: the pixel size for exporting a drawing to a raster image.
- `clampToPad(n, side)` keeps a coordinate where the format can store it; `isSide(n)` checks a pad side.

## Limits

- A pad side is at most 1900 px (`MAX_SIDE`); points can lie up to 64 px outside it.
- Points are stored to half a px; fill outlines are within about 0.3 px of the area.
- A packed drawing is limited to 60,000 characters of steps by default (`maxChars` on `createCodec`).
- A fill grid tells apart 255 colours; past that, new colours count as the closest one it has.
- Fill work grows with the pad's area and the drawing's detail: a 360 × 480 pad is about 690,000 cells. On a desktop, a fill there takes a few milliseconds on a blank pad and a few tens on a busy one; expect slower on low-end phones.
- A palette holds up to ten colours and a kit up to ten sizes in the text format.

## React Native, Expo and Hermes

Nothing here touches the DOM or native modules, and the code avoids APIs Hermes lacks. The package has `import` and `require` builds: Metro picks the one matching how you import it, so import it the same way throughout an app (with `import`) to bundle one copy. Under Jest it loads the CommonJS build, with no `transformIgnorePatterns` changes needed.

Fills and replay frames do their work a row of cells or one path at a time, so they stay quick without a JIT.

## Stability

From 1.0 the API follows semantic versioning. The text format is versioned separately ([FORMAT.md](FORMAT.md)): drawings packed in version 1 will always read, and the same steps always pack to the same text. A reference corpus in the tests pins packed text, paths, fill outlines and replay frames number for number.

## License

MIT
