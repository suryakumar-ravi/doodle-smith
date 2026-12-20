# Changelog

## 0.1.0 (2026-12-20)

The first working release. (0.0.1 held the name and had no code.)

- Steps: pen, eraser and fill, in px of the pad. `Kit` with neutral defaults for sizes, eraser width and paper, `makeKit` to check one, and `DEFAULT_PALETTE`.
- Paths: `strokePath` (smooth curves through midpoints), `strokeLine`, `fillPath`, and `toSvg` for a whole drawing, with eraser masks when there is no paper.
- Fill: `FillGrid`, a flood fill on a half-px grid traced into vector loops, with a colour `tolerance`, lines kept from being eaten by repeated fills, and fills over bare surfaces when there is no paper.
- Text format version 1 (FORMAT.md): `packDoodle`, `unpackDoodle`, `packOps`, `unpackOps`, `opChars`, and `createCodec` for your own palette and sizes. Strict reading, safe on untrusted input.
- Replay: `replayPlan`, `replayAt` and `replayTime`, with configurable pacing.
- Undo history (`freshSteps`, `stepTo`, `undoStep`, `redoStep`), colour conversion for pickers (`hsvOf`, `hexOf`, `nearest`) and `imageSize` for exports.
