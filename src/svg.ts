import { DEFAULT_KIT, strokeLook, type Doodle, type Kit } from './kit.js';
import { fillPath, strokePath } from './path.js';

/** Options for `toSvg`. */
export interface SvgOptions {
  /** The kit the drawing was made with. Default: `DEFAULT_KIT`. */
  kit?: Kit;
  /** Output width in CSS px. Default: the pad's width. */
  width?: number;
  /** Output height in CSS px. Default: the pad's height. */
  height?: number;
  /** Prefix for mask ids, so several drawings can share one page. Default `ds`. */
  idPrefix?: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);

/**
 * A drawing as an SVG document. Strokes are round-capped paths, fills are
 * even-odd paths, and the paper (if any) is the background. On a kit with no
 * paper, each eraser stroke masks out what was drawn before it, so whatever
 * is under the SVG shows through.
 */
export function toSvg(doodle: Doodle, options: SvgOptions = {}): string {
  const kit = options.kit ?? DEFAULT_KIT;
  const prefix = esc(options.idPrefix ?? 'ds');
  const { w, h } = doodle;
  const width = options.width ?? w;
  const height = options.height ?? h;
  let defs = '';
  let body = '';
  let masks = 0;
  for (const op of doodle.ops) {
    if (op.k === 'fill') {
      body += `<path d="${fillPath(op.loops)}" fill="${esc(op.c)}" fill-rule="evenodd"/>`;
      continue;
    }
    const { colour, width: sw } = strokeLook(op, kit);
    const line = `d="${strokePath(op.pts)}" fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
    if (colour !== null) {
      body += `<path ${line} stroke="${esc(colour)}"/>`;
      continue;
    }
    // Clear what was drawn so far along the eraser's path.
    const id = `${prefix}-e${masks++}`;
    defs +=
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">` +
      `<rect width="${w}" height="${h}" fill="#FFFFFF"/><path ${line} stroke="#000000"/></mask>`;
    body = `<g mask="url(#${id})">${body}</g>`;
  }
  const paper = kit.paper !== null ? `<rect width="${w}" height="${h}" fill="${esc(kit.paper)}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${h}">` +
    (defs ? `<defs>${defs}</defs>` : '') +
    paper +
    body +
    '</svg>'
  );
}
