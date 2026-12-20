export { clamp01, HEX, hexOf, hsvOf, isHex, nearest, rgbDistance, rgbOf, type Hsv } from './colour.js';
export {
  DEFAULT_ERASER,
  DEFAULT_KIT,
  DEFAULT_PALETTE,
  DEFAULT_PAPER,
  DEFAULT_SIZES,
  makeKit,
  strokeLook,
  type Doodle,
  type DoodleOp,
  type FillOp,
  type Kit,
  type StrokeOp,
} from './kit.js';
export { fillPath, strokeLine, strokePath, tenth } from './path.js';
export {
  clampToPad,
  createCodec,
  DEFAULT_MAX_CHARS,
  FORMAT_VERSION,
  isSide,
  MARGIN,
  MAX_SIDE,
  type Codec,
  type CodecOptions,
  type PackedDoodle,
  type PackedSteps,
} from './format.js';
export {
  FILL_TOLERANCE,
  FillGrid,
  GRID,
  growRuns,
  mergeRuns,
  outline,
  shrinkRuns,
  simplifyLoop,
  smoothLoop,
  type FillGridOptions,
  type Runs,
} from './fill.js';
export { canRedo, canUndo, freshSteps, redoStep, stepTo, undoStep, type Steps } from './history.js';
export { imageSize, type ImageSizeOptions } from './image.js';
export {
  REPLAY_DEFAULTS,
  replayAt,
  replayPlan,
  replayTime,
  type ReplayFrame,
  type ReplayOptions,
  type ReplayPlan,
  type ReplayRun,
} from './replay.js';
export { toSvg, type SvgOptions } from './svg.js';

import { createCodec } from './format.js';

const codec = createCodec();

/** Packs steps with the default palette and sizes. See `createCodec` for your own. */
export const packOps = codec.packOps;
/** Unpacks steps packed with the default palette and sizes. */
export const unpackOps = codec.unpackOps;
/** Packs a whole drawing with the default palette and sizes. */
export const packDoodle = codec.packDoodle;
/** Unpacks a whole drawing packed with the default palette and sizes. */
export const unpackDoodle = codec.unpackDoodle;
/** How many characters a step adds when packed with the default palette. */
export const opChars = codec.opChars;
