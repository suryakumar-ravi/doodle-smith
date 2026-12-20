# doodle-smith

**A drawing engine in plain TypeScript.** It keeps a drawing as the steps that made it (pen strokes, eraser strokes and fills) and gives you what you need around them: smooth stroke paths, a flood fill traced into vector outlines, undo and redo, a compact text format for storing and sending drawings, timed replay, and SVG output.

- No dependencies, no DOM. Runs in browsers, Node, React Native and workers.
- Renderer-agnostic: steps go in, SVG path strings come out. Draw them with SVG, a 2D canvas (`new Path2D(d)`), `react-native-svg`, Skia or anything else that takes paths.
- Drawings stay sharp at any size and are small: a busy drawing packs to 10 to 20 kB of text.

> **Status: 0.1.** The API may change before 1.0. The text format is versioned ([FORMAT.md](FORMAT.md)); drawings packed in version 1 will always read.

## Install

```sh
npm install doodle-smith
```

## Quick start

```ts
import { FillGrid, freshSteps, packDoodle, stepTo, toSvg, undoStep, unpackDoodle, type DoodleOp } from 'doodle-smith';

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

// Store or send it as JSON, and read it back (null if it isn't a valid drawing).
const json = JSON.stringify(packDoodle({ w: W, h: H, ops: history.now }));
const doodle = unpackDoodle(JSON.parse(json));

// Draw it.
const svg = toSvg(doodle!);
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
- With lines kept (the default), a fill grows half a px under the lines and the grid paints each fill without what it grew, so filling the same area again and again never eats through a line. Pass `keepLines = false` as the fifth argument to grow a full px.
- The grid repaints only new steps. After an undo or a clear it starts over, so keep one grid per pad and call `fill` with the current steps. Steps are compared by identity.
- `grid.at(x, y)` tells the colour at a point, for an eyedropper.

## Text format

`packDoodle` and `packOps` write steps as compact text; `unpackDoodle` and `unpackOps` read it back strictly and return `null` for anything that isn't valid, so they are safe on input from other people. Points are stored to half a px.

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

Options: `speed` (px a ms, 0.8), `strokeMinMs` (90), `fillMs` (260), `gapMs` (50) and `maxMs` (7000). Each frame is a binary search and a slice of a path made once, so it stays quick on long drawings. `replayTime({ from, at, speed })` tracks a replay that can be paused or played faster.

## Also included

- `freshSteps`, `stepTo`, `undoStep`, `redoStep`, `canUndo`, `canRedo`: undo history over any value.
- `hsvOf`, `hexOf`: convert colours to and from hue, saturation and value, for a colour picker. `nearest` finds the closest colour in a list.
- `imageSize(w, h, { scale, max })`: the pixel size for exporting a drawing to a raster image.
- `growRuns`, `shrinkRuns`, `outline`, `smoothLoop`, `simplifyLoop`: the run-length area tools the fill uses.

## Limits

- A pad side is at most 1900 px (`MAX_SIDE`); points can lie up to 64 px outside it.
- Points are stored to half a px; fill outlines are within about 0.3 px of the area.
- A packed drawing is limited to 60,000 characters of steps by default (`maxChars` on `createCodec`).
- A fill grid tells apart 255 colours; past that, new colours count as the closest one it has.
- Fill work grows with the pad's area and the drawing's detail: a 360 × 480 pad is about 690,000 cells. On a desktop, a fill there takes a few milliseconds on a blank pad and a few tens on a busy one; expect slower on low-end phones.
- A palette holds up to ten colours and a kit up to ten sizes in the text format.

## License

MIT
