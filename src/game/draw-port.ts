import { WEIGHT_DROP, weightSide } from '../sim/fittings';
import type { Counterweight, Vec2 } from '../sim/types';
import type { World } from '../sim/world';
import type { Camera } from './camera';
import { MATERIAL_STYLE } from './themes';

type Ctx = CanvasRenderingContext2D;

/**
 * What a bridge that moves is drawn with: its pistons, and what sits on its joints.
 *
 * A piston is a barrel and a rod. The barrel is as long as the piston is at its shortest, so that
 * what shows of the rod is what the piston has lengthened by: the player reads its stroke on it.
 */

const STEEL = '#c9d2dc';
const STEEL_EDGE = '#56616f';
const INK = '#1f2733';

/** What the drawing of a piston needs to know beyond its two ends. */
export interface PistonLook {
  /** Length of its barrel on the screen, px: by default three quarters of the piston as it stands. */
  barrel?: number;
  /** Drawn in the colour of its load instead of its own. */
  stress?: string;
  alert?: number;
  alpha?: number;
  highlight?: boolean;
  /** It has stopped short of its mark: its rod flashes. */
  stalled?: boolean;
}

/** A piston between two screen points: the barrel from the first, the rod to the second. */
export function drawPiston(ctx: Ctx, scale: number, x1: number, y1: number, x2: number, y2: number, look: PistonLook = {}): void {
  const style = MATERIAL_STYLE.piston;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.5) return;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const width = Math.max(4, style.width * scale);
  const edge = Math.max(1.2, scale * 0.03);
  const eye = Math.max(2.5, width * 0.42);
  // The barrel never reaches the far joint: a rod always shows, however short.
  const barrel = Math.min(look.barrel ?? len * 0.72, len - eye * 1.6);
  const bx = x1 + ux * barrel;
  const by = y1 + uy * barrel;
  ctx.lineJoin = 'round';
  if (look.alpha !== undefined) ctx.globalAlpha = look.alpha;
  const stroke = (color: string, w: number, ax: number, ay: number, cx: number, cy: number, cap: CanvasLineCap) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = cap;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(cx, cy);
    ctx.stroke();
  };
  if (look.highlight) stroke('rgba(255, 255, 255, 0.85)', width + edge * 2 + 6, x1, y1, x2, y2, 'round');
  if (look.alert) stroke(`rgba(255, 70, 60, ${0.6 * look.alert})`, width + edge * 2 + Math.max(6, scale * 0.22), x1, y1, x2, y2, 'round');
  // The rod: bright steel, thinner than the barrel, from inside it to the far joint.
  const rod = Math.max(2, width * 0.42);
  stroke(STEEL_EDGE, rod + edge * 2, bx - ux * width * 0.3, by - uy * width * 0.3, x2, y2, 'round');
  stroke(look.stalled ? '#ff5a4f' : STEEL, rod, bx - ux * width * 0.3, by - uy * width * 0.3, x2, y2, 'round');
  // The barrel, with its cap where the rod comes out and a band of light along it.
  stroke(style.edge, width + edge * 2, x1, y1, bx, by, 'butt');
  stroke(look.stress ?? style.fill, width, x1, y1, bx, by, 'butt');
  if (!look.stress && scale > 10) {
    const nx = -uy * width * 0.2;
    const ny = ux * width * 0.2;
    const side = ny < 0 || (ny === 0 && nx < 0) ? 1 : -1;
    ctx.globalAlpha = (look.alpha ?? 1) * 0.55;
    stroke('#fff3c4', Math.max(1, width * 0.2), x1 + nx * side + ux * width * 0.3, y1 + ny * side + uy * width * 0.3, bx + nx * side - ux * width * 0.4, by + ny * side - uy * width * 0.4, 'butt');
    ctx.globalAlpha = look.alpha ?? 1;
  }
  stroke(style.edge, width + edge * 2 + Math.max(1, width * 0.18), bx - ux * width * 0.32, by - uy * width * 0.32, bx, by, 'butt');
  stroke(look.stress ? style.edge : '#8a5f10', width + Math.max(1, width * 0.18), bx - ux * (width * 0.32 - edge), by - uy * (width * 0.32 - edge), bx - ux * edge, by - uy * edge, 'butt');
  // The eye at each end, around its pin.
  for (const [ex, ey] of [
    [x1, y1],
    [x2, y2],
  ]) {
    ctx.fillStyle = style.edge;
    ctx.beginPath();
    ctx.arc(ex, ey, eye + edge, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = look.stress ?? (ex === x1 ? style.fill : STEEL);
    ctx.beginPath();
    ctx.arc(ex, ey, eye, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Radius of the drum of a winch, m: what it has reeled in turns it by that much. */
const DRUM = 0.36;

/** What the drawing of a winch adds to its cable. */
export interface WinchLook {
  /** How much of its cable is on its drum, m. */
  reeled?: number;
  /** Drawn in the colour of its load instead of its own. */
  stress?: string;
  alpha?: number;
  /** It has stopped short of its mark: its hub flashes. */
  stalled?: boolean;
}

/**
 * The gear of a winch, drawn over its cable: a drum at its higher end, where it stands on what
 * carries it, and a block at its lower end, where it takes what it lifts. The drum has three
 * spokes that turn as it reels in: a drum at rest and a drum at work are not the same picture.
 */
export function drawWinchGear(ctx: Ctx, scale: number, x1: number, y1: number, x2: number, y2: number, look: WinchLook = {}): void {
  const style = MATERIAL_STYLE.piston;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.5) return;
  // On the screen the higher end is the one with the smaller y.
  const up = y1 <= y2;
  const [dx, dy, hx, hy] = up ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
  const ux = (hx - dx) / len;
  const uy = (hy - dy) / len;
  const r = Math.max(4.5, DRUM * scale);
  const edge = Math.max(1.2, scale * 0.03);
  if (look.alpha !== undefined) ctx.globalAlpha = look.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The drum: its flange, the cable wound on it, its spokes.
  ctx.fillStyle = style.edge;
  ctx.beginPath();
  ctx.arc(dx, dy, r + edge, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.stress ?? style.fill;
  ctx.beginPath();
  ctx.arc(dx, dy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = look.stress ? style.edge : INK;
  ctx.lineWidth = Math.max(1.2, r * 0.26);
  ctx.beginPath();
  ctx.arc(dx, dy, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  const turn = (look.reeled ?? 0) / DRUM;
  ctx.strokeStyle = look.stress ? style.edge : '#fff3c4';
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = turn + (k * 2 * Math.PI) / 3;
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx + Math.cos(a) * r * 0.5, dy + Math.sin(a) * r * 0.5);
  }
  ctx.stroke();
  if (look.stalled) {
    ctx.fillStyle = '#ff5a4f';
    ctx.beginPath();
    ctx.arc(dx, dy, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  // The block: a cheek of steel on the cable, just above the joint it lifts.
  const b = Math.min(len * 0.3, Math.max(5, 0.5 * scale));
  const bw = Math.max(3, 0.3 * scale);
  const line = (color: string, w: number, from: number, to: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(hx - ux * from, hy - uy * from);
    ctx.lineTo(hx - ux * to, hy - uy * to);
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  line(STEEL_EDGE, bw + edge * 2, b + edge, b * 0.25 - edge);
  line(look.stress ?? STEEL, bw, b, b * 0.25);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 1;
}

/** A counterweight hung under the joint at screen point (x, y): a block of concrete on a short iron strap, its mass written on it. */
export function drawWeight(ctx: Ctx, scale: number, x: number, y: number, mass: number, alpha = 1, selected = false): void {
  const side = weightSide(mass) * scale;
  const top = y + WEIGHT_DROP * scale;
  const r = Math.max(1.5, side * 0.1);
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (selected) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(x - side / 2 - 3, top - 3, side + 6, side + 6, r + 2);
    ctx.stroke();
  }
  // The strap, from the pin of the joint to a ring cast in the block.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, scale * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, top);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x - side / 2, top, side, side, r);
  ctx.fill();
  const inset = Math.max(1.2, scale * 0.045);
  const fill = ctx.createLinearGradient(0, top, 0, top + side);
  fill.addColorStop(0, '#b9bcc2');
  fill.addColorStop(1, '#8b8f97');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x - side / 2 + inset, top + inset, side - 2 * inset, side - 2 * inset, Math.max(1, r - inset));
  ctx.fill();
  // The marks of the formwork, and the yellow and black band of a thing that moves.
  if (side > 14) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x - side / 2 + inset, top + inset, side - 2 * inset, side - 2 * inset, Math.max(1, r - inset));
    ctx.clip();
    const band = side * 0.2;
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(x - side / 2, top + side - band - inset, side, band);
    ctx.strokeStyle = INK;
    ctx.lineWidth = band * 0.42;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (let d = -side; d < side; d += band * 1.15) {
      ctx.moveTo(x - side / 2 + d, top + side - inset);
      ctx.lineTo(x - side / 2 + d + band, top + side - band - inset);
    }
    ctx.stroke();
    ctx.restore();
  }
  if (side > 26) {
    const tonnes = mass / 1000;
    ctx.fillStyle = INK;
    ctx.font = `800 ${Math.round(Math.min(15, side * 0.3))}px Nunito, ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((Number.isInteger(tonnes) ? String(tonnes) : tonnes.toFixed(1).replace('.', ',')) + ' t', x, top + side * 0.4);
  }
  ctx.globalAlpha = 1;
}

/**
 * A lock, drawn over its joint: two jaws, one for each side of the bridge, and the bar that
 * goes through them. `open` goes from 0, shut, to 1, drawn back; `gap` is how far apart the two
 * sides are on the screen (the second side is at (x2, y2)).
 */
export function drawLock(ctx: Ctx, scale: number, x: number, y: number, open = 0, x2 = x, y2 = y, alpha = 1, tone: 'plain' | 'ok' | 'bad' = 'plain'): void {
  const r = Math.max(5.5, scale * 0.3);
  const body = tone === 'bad' ? '#ff5a4f' : tone === 'ok' ? '#22c55e' : '#ffd166';
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // The two jaws face one another along the line from one side to the other: together they make a disc.
  const apart = Math.hypot(x2 - x, y2 - y) > 1.5;
  const facing = apart ? Math.atan2(y2 - y, x2 - x) : 0;
  const jaw = (cx: number, cy: number, towards: number) => {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, cy, r, towards + Math.PI / 2, towards - Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, towards + Math.PI / 2, towards - Math.PI / 2);
    ctx.closePath();
    ctx.fill();
  };
  jaw(x, y, facing);
  jaw(x2, y2, facing + Math.PI);
  // The bar: across both jaws when shut, drawn back into the first when open.
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const reach = r * (0.62 - 0.72 * open);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, r * 0.34);
  ctx.beginPath();
  ctx.moveTo(x - cos * r * 0.62, y - sin * r * 0.62);
  ctx.lineTo(x + cos * reach, y + sin * reach);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A hinge, drawn over its joint: a pin in a ring, with the two knuckles of the deck either side. */
export function drawHinge(ctx: Ctx, scale: number, x: number, y: number, alpha = 1): void {
  const r = Math.max(5, scale * 0.27);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fd3ff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Two ticks: the joint turns.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.2, r * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.32, -Math.PI * 0.82, -Math.PI * 0.58);
  ctx.moveTo(x + r * 1.32 * Math.cos(-Math.PI * 0.18), y + r * 1.32 * Math.sin(-Math.PI * 0.18));
  ctx.arc(x, y, r * 1.32, -Math.PI * 0.18, -Math.PI * 0.42, true);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** The counterweights of a bridge on the drawing board, under their joints: drawn before the bars. */
export function drawWeights(ctx: Ctx, cam: Camera, weights: readonly Counterweight[], selected: Vec2 | null = null): void {
  for (const w of weights) drawWeight(ctx, cam.scale, cam.sx(w.x), cam.sy(w.y), w.mass, 1, !!selected && selected.x === w.x && selected.y === w.y);
}

/** The locks and hinges of a bridge on the drawing board: over its joints. */
export function drawFittings(ctx: Ctx, cam: Camera, hinges: readonly Vec2[], locks: readonly Vec2[], alpha = 1): void {
  const s = cam.scale;
  for (const h of hinges) drawHinge(ctx, s, cam.sx(h.x), cam.sy(h.y), alpha);
  for (const l of locks) drawLock(ctx, s, cam.sx(l.x), cam.sy(l.y), 0, undefined, undefined, alpha);
}

/** The counterweights of a bridge under test, under their joints wherever those are now: drawn before the bars. */
export function drawWorldWeights(ctx: Ctx, cam: Camera, world: World): void {
  const hyd = world.hydraulics;
  if (!hyd) return;
  for (const w of hyd.weights) drawWeight(ctx, cam.scale, cam.sx(world.x[w.node]), cam.sy(world.y[w.node]), w.mass);
}

/** The locks and hinges of a bridge under test, as they are now: drawn over the joints. `time` makes a lock that has failed to catch blink. */
export function drawWorldFittings(ctx: Ctx, cam: Camera, world: World, time: number): void {
  const hyd = world.hydraulics;
  if (!hyd) return;
  const s = cam.scale;
  for (let i = 0; i < world.nNodes; i++) if (hyd.fitted[i]) drawHinge(ctx, s, cam.sx(world.x[i]), cam.sy(world.y[i]));
  for (const lock of hyd.locks) {
    const a = lock.nodes[0];
    const mover = hyd.movers[lock.mover];
    // Shut: green. Told to be shut and not holding: it has missed, and says so.
    const missed = !mover.open && !lock.held && mover.home;
    const tone = lock.shut ? 'ok' : missed ? 'bad' : 'plain';
    const open = lock.shut ? 0 : lock.held ? 0.5 : 1;
    const alpha = missed ? 0.6 + 0.4 * Math.sin(time * 9) : 1;
    for (let k = 1; k < lock.nodes.length; k++) {
      const b = lock.nodes[k];
      drawLock(ctx, s, cam.sx(world.x[a]), cam.sy(world.y[a]), open, cam.sx(world.x[b]), cam.sy(world.y[b]), alpha, tone);
    }
  }
}
