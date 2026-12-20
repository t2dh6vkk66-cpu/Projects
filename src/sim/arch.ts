import type { MaterialId } from './materials';
import type { DesignMember } from './types';

const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** No stone of an arch is longer than this, m: short enough for the ring to follow its curve. */
const VOUSSOIR = 1.5;

/**
 * Half an arch, from its springing to its crown, in one stroke.
 *
 * "As hangs the flexible line, so but inverted will stand the rigid arch." A cable that carries a
 * load spread evenly along the span hangs as a parabola; turned over, that parabola is the line
 * along which the same load is carried in pure compression. A stroke of stone from a lower point
 * to a higher one therefore takes that shape: steepest at the springing, level at the crown, so
 * that a second stroke from the crown down to the other springing completes the arch without a
 * break of slope.
 *
 * The ring is cut above every whole abscissa, where the posts that carry the road will stand,
 * and again in between wherever a stone would otherwise be longer than an arch stone may be.
 * Its joints lie on the curve to the millimetre, off the grid.
 */
export function archLine(mat: MaterialId, x1: number, y1: number, x2: number, y2: number): DesignMember[] {
  const up = y2 > y1;
  const sx = up ? x1 : x2;
  const cx = up ? x2 : x1;
  const cy = up ? y2 : y1;
  const rise = Math.abs(y2 - y1);
  const run = Math.abs(cx - sx);
  const dir = cx > sx ? 1 : -1;
  const at = (x: number) => cy - rise * ((x - cx) / run) ** 2;
  // From the springing towards the crown.
  const xs = [sx];
  let x = sx;
  while ((cx - x) * dir > 1e-6) {
    const whole = dir > 0 ? Math.floor(x + 1e-6) + 1 : Math.ceil(x - 1e-6) - 1;
    let next = (cx - whole) * dir < 0.25 ? cx : whole;
    // Where the curve is steep a metre of span is more than a stone: halve the step until it is not.
    while (Math.hypot(next - x, at(next) - at(x)) > VOUSSOIR) next = x + (next - x) / 2;
    x = Math.abs(next - cx) < 1e-6 ? cx : mm(next);
    xs.push(x);
  }
  const ys = xs.map((px, i) => (i === 0 ? (up ? y1 : y2) : i === xs.length - 1 ? cy : mm(at(px))));
  const out: DesignMember[] = [];
  for (let i = 0; i + 1 < xs.length; i++) out.push({ x1: xs[i], y1: ys[i], x2: xs[i + 1], y2: ys[i + 1], mat });
  // In the order the stroke was drawn.
  return up ? out : out.reverse().map((m) => ({ x1: m.x2, y1: m.y2, x2: m.x1, y2: m.y1, mat }));
}
