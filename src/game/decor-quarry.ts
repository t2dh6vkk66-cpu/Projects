import { Terrain } from '../sim/terrain';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';

type Ctx = CanvasRenderingContext2D;

/**
 * The country of the builders in stone: a quarry cut in steps into the far hillside, with the
 * derrick that lifts its blocks; umbrella pines on the banks; and by the road, on the bank the
 * convoy is bound for, the blocks that wait to be laid and the scaffold of the masons.
 *
 * Everything stands on the ground of the level, well away from the bridge, and is drawn in
 * world coordinates: it scrolls and zooms with the site. Nothing here moves or collides.
 */

/** How large the quarry is drawn for its size: it stands far behind the bank. */
const FAR = 0.45;
const ROCK = '#efe4c6';
const ROCK_SHADE = '#d9c9a0';
const ROCK_LINE = 'rgba(120, 96, 56, 0.45)';
const WOOD = '#9a6a3c';
const WOOD_DARK = '#6b4526';
const ROPE = '#cdb88e';
const PINE_DARK = '#2f5a3c';
const PINE = '#44794a';
const PINE_LIGHT = '#6f9c5c';
const TRUNK = '#7a5a3c';

interface Pine {
  x: number;
  y: number;
  h: number;
  lean: number;
}

interface QuarryPlan {
  /** The quarry: the abscissa of the foot of its face, the height of the ground there, and which way it climbs. */
  face: { x: number; y: number; dir: 1 | -1 } | null;
  pines: Pine[];
  /** Blocks stacked by the road, and whether the masons' scaffold stands beside them. */
  yard: { x: number; y: number; scaffold: boolean } | null;
}

const plans = new Map<string, QuarryPlan>();

/** A number between 0 and 1 that depends only on its seed: the same picture every time. */
function chance(seed: number): number {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function plan(scene: Scene): QuarryPlan {
  const { level, scenery } = scene;
  const key = level.id + (level.rev ?? '');
  const known = plans.get(key);
  if (known) return known;
  const terrain = new Terrain(level.terrain);
  const ground = (x: number) => terrain.groundY(x);
  /** Is the ground level enough around `x` to stand something `width` wide on it? */
  const level_ = (x: number, width: number) => Math.abs(ground(x - width / 2) - ground(x + width / 2)) < 0.4 && Number.isFinite(ground(x));
  const seed = level.id.length * 7 + level.anchors.length;

  // The quarry is cut into the hillside well behind the far bank: it is seen from afar, over the bank.
  let face: QuarryPlan['face'] = null;
  const start = scenery.gapMax + 11;
  if (Number.isFinite(ground(start))) face = { x: start, y: ground(start) - 0.5, dir: 1 };

  // Umbrella pines: a few on each bank, never on the bridge nor where the convoy waits.
  const pines: Pine[] = [];
  const waiting = level.vehicles.map((v) => v.x);
  const flags = level.vehicles.map((v) => v.goalX);
  const spots = [scenery.gapMin - 12, scenery.gapMin - 33, scenery.gapMin - 49, scenery.gapMax + 30, scenery.gapMax + 47];
  spots.forEach((x0, i) => {
    const x = x0 + (chance(seed + i) - 0.5) * 4;
    if (!level_(x, 2.4)) return;
    if (waiting.some((w) => Math.abs(w - x) < 7) || flags.some((f) => Math.abs(f - x) < 4)) return;
    pines.push({ x, y: ground(x), h: 5.6 + chance(seed + 10 + i) * 2.2, lean: (chance(seed + 20 + i) - 0.5) * 0.9 });
  });

  // The yard: blocks that wait by the road on the far bank, just beyond the bridge, and the masons' scaffold where there is room for it.
  let yard: QuarryPlan['yard'] = null;
  const at = scenery.gapMax + 5.2;
  if (level_(at, 5) && !flags.some((f) => Math.abs(f - at) < 3.2)) yard = { x: at, y: ground(at), scaffold: level_(at + 5, 8) && !flags.some((f) => f > at + 0.5 && f < at + 9) };
  const made: QuarryPlan = { face, pines, yard };
  plans.set(key, made);
  return made;
}

/** An umbrella pine: a bare trunk that leans a little, and a wide flat crown. */
function pine(ctx: Ctx, cam: Camera, p: Pine): void {
  const s = cam.scale;
  const x = cam.sx(p.x);
  const y = cam.sy(p.y);
  const h = p.h * s;
  const top = x + p.lean * s;
  ctx.strokeStyle = TRUNK;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, 0.3 * s);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + p.lean * 0.2 * s, y - h * 0.5, top, y - h * 0.78);
  ctx.stroke();
  // Two boughs under the crown.
  ctx.lineWidth = Math.max(1, 0.16 * s);
  ctx.beginPath();
  ctx.moveTo(top - 0.05 * s, y - h * 0.7);
  ctx.lineTo(top - 1.5 * s, y - h * 0.86);
  ctx.moveTo(top + 0.05 * s, y - h * 0.72);
  ctx.lineTo(top + 1.4 * s, y - h * 0.88);
  ctx.stroke();
  const w = p.h * 0.55 * s;
  const cy = y - h * 0.9;
  ctx.fillStyle = PINE_DARK;
  ctx.beginPath();
  ctx.ellipse(top, cy, w, h * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PINE;
  ctx.beginPath();
  ctx.ellipse(top - w * 0.18, cy - h * 0.035, w * 0.74, h * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(top + w * 0.42, cy - h * 0.02, w * 0.5, h * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PINE_LIGHT;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(top - w * 0.25, cy - h * 0.07, w * 0.42, h * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The face of the quarry: four benches cut one above the other, each set back from the one below. */
function quarry(ctx: Ctx, cam: Camera, face: NonNullable<QuarryPlan['face']>, lite: boolean): void {
  // Seen from afar: everything at less than half its size, standing on the line of the bank.
  const s = cam.scale * FAR;
  const X = (x: number) => cam.sx(face.x) + face.dir * x * s;
  const Y = (y: number) => cam.sy(face.y) - y * s;
  if (X(0) > cam.width + 40 * s || X(66) < -40 * s) return;
  const benches: [number, number][] = [
    [0, 4.5],
    [7, 9],
    [15, 13],
    [24, 16.5],
  ];
  // The hillside the benches are cut into, behind them.
  ctx.fillStyle = ROCK_SHADE;
  ctx.beginPath();
  ctx.moveTo(X(-6), Y(-3));
  ctx.lineTo(X(-2), Y(2));
  ctx.lineTo(X(8), Y(11));
  ctx.lineTo(X(22), Y(18.5));
  ctx.lineTo(X(40), Y(20));
  ctx.lineTo(X(64), Y(14));
  ctx.lineTo(X(64), Y(-3));
  ctx.closePath();
  ctx.fill();
  // The benches, from the top one down, so that each hides the foot of the one above.
  for (let i = benches.length - 1; i >= 0; i--) {
    const [x, top] = benches[i];
    const next = benches[i + 1];
    const far = next ? next[0] + 14 : x + 20;
    ctx.fillStyle = i % 2 ? ROCK : '#f4ebd2';
    ctx.beginPath();
    ctx.moveTo(X(x), Y(-3));
    ctx.lineTo(X(x + 0.5), Y(top));
    ctx.lineTo(X(far), Y(top));
    ctx.lineTo(X(far + 1.5), Y(-3));
    ctx.closePath();
    ctx.fill();
    if (lite || s < 2.4) continue;
    // Beds of stone, and the cuts of the saws.
    ctx.strokeStyle = ROCK_LINE;
    ctx.lineWidth = Math.max(0.6, 0.06 * s);
    ctx.beginPath();
    const foot = i > 0 ? benches[i - 1][1] : 0;
    for (let y = foot + 1.1; y < top - 0.3; y += 1.15) {
      ctx.moveTo(X(x + 0.4), Y(y));
      ctx.lineTo(X(far), Y(y));
    }
    for (let k = 0; k < 5; k++) {
      const cx = x + 1.6 + k * 3.1 + chance(i * 11 + k) * 1.2;
      if (cx > far - 0.5) break;
      ctx.moveTo(X(cx), Y(top));
      ctx.lineTo(X(cx), Y(top - 1.15 * (1 + Math.floor(chance(i * 5 + k) * 3))));
    }
    ctx.stroke();
  }
  // Blocks freshly cut, on the lowest bench.
  ctx.fillStyle = '#fbf4e0';
  ctx.strokeStyle = ROCK_LINE;
  ctx.lineWidth = Math.max(0.6, 0.06 * s);
  for (const [bx, by, w, h] of [
    [3.2, 4.5, 1.8, 1.1],
    [5.3, 4.5, 1.5, 1.1],
    [4.1, 5.6, 1.7, 1],
  ]) {
    ctx.beginPath();
    ctx.rect(Math.min(X(bx), X(bx + w)), Y(by + h), Math.abs(X(bx + w) - X(bx)), h * s);
    ctx.fill();
    ctx.stroke();
  }
  derrick(ctx, X(10.5), Y(9), s, face.dir);
}

/** The derrick that lifts the blocks off the bench: a mast, a jib, and a block on its rope. */
function derrick(ctx: Ctx, x: number, y: number, s: number, dir: 1 | -1): void {
  if (s < 2) return;
  const X = (dx: number) => x + dir * dx * s;
  const Y = (dy: number) => y - dy * s;
  ctx.lineCap = 'round';
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = Math.max(1.2, 0.26 * s);
  ctx.beginPath();
  // Mast and its two stays.
  ctx.moveTo(X(0), Y(0));
  ctx.lineTo(X(0), Y(6.4));
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = Math.max(1, 0.2 * s);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(1));
  ctx.lineTo(X(-5.2), Y(5.6));
  ctx.stroke();
  ctx.strokeStyle = ROPE;
  ctx.lineWidth = Math.max(0.7, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(6.4));
  ctx.lineTo(X(-5.2), Y(5.6));
  ctx.moveTo(X(0), Y(6.4));
  ctx.lineTo(X(3.4), Y(0));
  ctx.moveTo(X(-5.2), Y(5.6));
  ctx.lineTo(X(-5.2), Y(2.4));
  ctx.stroke();
  ctx.fillStyle = '#fbf4e0';
  ctx.strokeStyle = ROCK_LINE;
  ctx.beginPath();
  ctx.rect(Math.min(X(-6), X(-4.4)), Y(2.4), 1.6 * s, 1.1 * s);
  ctx.fill();
  ctx.stroke();
}

/** Blocks waiting by the road, and the scaffold of the masons: two floors of poles and planks, and a ladder. */
function yard(ctx: Ctx, cam: Camera, at: NonNullable<QuarryPlan['yard']>, lite: boolean): void {
  const s = cam.scale;
  const X = (dx: number) => cam.sx(at.x + dx);
  const Y = (dy: number) => cam.sy(at.y + dy);
  if (X(6) < -20 || X(-6) > cam.width + 20) return;
  // Three courses of blocks, each shorter than the one below.
  ctx.lineWidth = Math.max(0.7, 0.07 * s);
  ctx.strokeStyle = 'rgba(110, 90, 56, 0.8)';
  const rows: [number, number, number][] = [
    [-4.4, 0, 4],
    [-3.9, 0.8, 3],
    [-3.1, 1.6, 1],
  ];
  rows.forEach(([x0, y0, n], r) => {
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = (k + r) % 2 ? '#e2d4ae' : '#d6c69c';
      ctx.beginPath();
      ctx.rect(X(x0 + k * 1.05), Y(y0 + 0.8), 1.0 * s, 0.8 * s);
      ctx.fill();
      ctx.stroke();
    }
  });
  if (lite || s < 5 || !at.scaffold) return;
  // The scaffold.
  ctx.lineCap = 'round';
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = Math.max(1, 0.16 * s);
  ctx.beginPath();
  for (const px of [1.2, 3.1, 5]) {
    ctx.moveTo(X(px), Y(0));
    ctx.lineTo(X(px), Y(5.2));
  }
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = Math.max(1, 0.2 * s);
  ctx.beginPath();
  for (const py of [2.2, 4.3]) {
    ctx.moveTo(X(0.8), Y(py));
    ctx.lineTo(X(5.4), Y(py));
  }
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, 0.1 * s);
  ctx.beginPath();
  // Braces, and the ladder with its rungs.
  ctx.moveTo(X(1.2), Y(0));
  ctx.lineTo(X(3.1), Y(2.2));
  ctx.moveTo(X(5), Y(2.2));
  ctx.lineTo(X(3.1), Y(4.3));
  ctx.moveTo(X(5.5), Y(0));
  ctx.lineTo(X(6.4), Y(4.3));
  ctx.moveTo(X(6), Y(0));
  ctx.lineTo(X(6.9), Y(4.3));
  for (let k = 1; k <= 6; k++) {
    const t = k / 7;
    ctx.moveTo(X(5.5 + 0.9 * t), Y(4.3 * t));
    ctx.lineTo(X(6 + 0.9 * t), Y(4.3 * t));
  }
  ctx.stroke();
}

export const quarryDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    const { face } = plan(scene);
    if (face) quarry(ctx, cam, face, scene.lite);
  },
  behind(ctx, cam, scene) {
    const made = plan(scene);
    for (const p of made.pines) pine(ctx, cam, p);
    if (made.yard) yard(ctx, cam, made.yard, scene.lite);
  },
};
