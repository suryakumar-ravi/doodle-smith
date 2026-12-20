# Changelog

## 1.0.0 (unreleased)

The API is frozen: every export is final, documented and typed without `any`. Packed text, stroke and fill paths, fill outlines and replay frames are unchanged from 0.1 and pinned by a reference corpus in the tests.

### Breaking changes from 0.1

- Needs Node 20 or later (Node 18 is past its end of life). Tested on Node 20, 22 and 24.
- `FillGrid.fill` takes options instead of a boolean: `grid.fill(ops, x, y, c, { keepLines: false })`. The grid's `cols` and `rows` are private.
- `ReplayPlan` has only `ops`, `start`, `end` and `total`, all read-only. Its working parts (`along`, `cut`, `mid`) are private.
- No longer exported: `clamp01`, `tenth`, `GRID`, `growRuns`, `mergeRuns`, `outline`, `shrinkRuns`, `simplifyLoop`, `smoothLoop`, the `Runs` type, `DEFAULT_SIZES`, `DEFAULT_ERASER` and `DEFAULT_PAPER`.
- `Kit` and `Steps` fields are read-only. `DEFAULT_KIT`, `DEFAULT_PALETTE`, `REPLAY_DEFAULTS` and a codec's `palette` are frozen.

### Migration from 0.1

- `grid.fill(ops, x, y, c, false)` becomes `grid.fill(ops, x, y, c, { keepLines: false })`; `grid.fill(ops, x, y, c, true)` becomes `grid.fill(ops, x, y, c)`.
- `DEFAULT_SIZES`, `DEFAULT_ERASER` and `DEFAULT_PAPER` become `DEFAULT_KIT.sizes`, `DEFAULT_KIT.eraser` and `DEFAULT_KIT.paper`.
- `clamp01(x)` becomes `Math.min(1, Math.max(0, x))`; `tenth(n)` becomes `Math.round(n * 10) / 10`.
- The fill's run tools (`growRuns` and the rest) were internal; nothing replaces them.
- Code that read `plan.along`, `plan.cut` or `plan.mid` should use `replayAt` frames instead.
- To change a default kit or palette, copy it: `makeKit({ ...DEFAULT_KIT, paper: null })`, `[...DEFAULT_PALETTE, '#00BCD4']`.

### Added

- A CommonJS build beside the ES modules, with `require` and `default` export conditions, so Jest and other `require()` users load it without configuration. Checked through Metro 0.84 with package exports on, and compiled for Hermes.
- Repository, homepage and issue links.

### Fixed

- `replayAt` on a plan with no steps, or at a time that isn't a number, returns `{ done: 0 }` instead of throwing.

### Kept as in 0.1, on purpose

- `unpackOps('')` is `[]`: an empty `ink` is a drawing with no steps, as `packOps([])` writes it. Wrap it if empty text should be refused.
- `packOps` and `packDoodle` throw a `RangeError` for a size out of range or a colour not like `#1A2B3C`, rather than writing text no reader accepts.
- `packDoodle` writes `v: 1`; `unpackDoodle` reads drawings with or without `v`. For a stored shape without `v`, use `packOps` beside your own fields.

## 0.1.0 (2026-12-20)

The first working release. (0.0.1 held the name and had no code.)

- Steps: pen, eraser and fill, in px of the pad. `Kit` with neutral defaults for sizes, eraser width and paper, `makeKit` to check one, and `DEFAULT_PALETTE`.
- Paths: `strokePath` (smooth curves through midpoints), `strokeLine`, `fillPath`, and `toSvg` for a whole drawing, with eraser masks when there is no paper.
- Fill: `FillGrid`, a flood fill on a half-px grid traced into vector loops, with a colour `tolerance`, lines kept from being eaten by repeated fills, and fills over bare surfaces when there is no paper.
- Text format version 1 (FORMAT.md): `packDoodle`, `unpackDoodle`, `packOps`, `unpackOps`, `opChars`, and `createCodec` for your own palette and sizes. Strict reading, safe on untrusted input.
- Replay: `replayPlan`, `replayAt` and `replayTime`, with configurable pacing.
- Undo history (`freshSteps`, `stepTo`, `undoStep`, `redoStep`), colour conversion for pickers (`hsvOf`, `hexOf`, `nearest`) and `imageSize` for exports.
