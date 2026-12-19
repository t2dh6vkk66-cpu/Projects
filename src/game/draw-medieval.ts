import type { VehicleId } from '../sim/types';
import type { Vehicle, VehicleSpec } from '../sim/vehicles';
import { VEHICLE_SPECS } from '../sim/vehicles';
import type { Camera } from './camera';
import { COASTING_LANTERNS } from './draw-coasting';
import type { Light } from './lighting';

type Ctx = CanvasRenderingContext2D;

/**
 * How an animal moves its legs: how far it goes in one cycle, the share of the cycle each foot
 * spends on the ground, when each foot comes down (near hind, near fore, far hind, far fore, as
 * shares of the cycle), and how much its body rises and falls.
 */
interface Gait {
  stride: number;
  duty: number;
  beats: [number, number, number, number];
  bob: number;
  /** How many times the body bobs in one cycle. */
  bobs: number;
}

// A walk has four beats; at a trot the diagonals move together; a canter has three beats and a leap.
const WALK: Gait = { stride: 1.7, duty: 0.62, beats: [0, 0.25, 0.5, 0.75], bob: 0.015, bobs: 2 };
const TROT: Gait = { stride: 2.3, duty: 0.42, beats: [0, 0.5, 0.5, 0], bob: 0.035, bobs: 2 };
const CANTER: Gait = { stride: 2.9, duty: 0.34, beats: [0.08, 0.42, 0, 0.3], bob: 0.06, bobs: 1 };

interface Coat {
  body: string;
  shade: string;
  points: string;
}

const BAY: Coat = { body: '#9a6a43', shade: '#7a5234', points: '#33241b' };
const CHESTNUT: Coat = { body: '#b07845', shade: '#8d5c33', points: '#6b4224' };
const GREY: Coat = { body: '#b3aea6', shade: '#8f8a83', points: '#4d4944' };
const BLACK: Coat = { body: '#4a403a', shade: '#362e2a', points: '#1f1a17' };
const CREAM: Coat = { body: '#dccba8', shade: '#bca882', points: '#6a5a44' };
const DUN: Coat = { body: '#c4a578', shade: '#a3865c', points: '#5a4730' };

const WOOD = '#b07a45';
const WOOD_DARK = '#7d5128';
const WOOD_LIGHT = '#cf9c63';
const IRON = '#3b3631';
const OUTLINE = 'rgba(40, 26, 14, 0.55)';

/** What a body needs to know about the moment to be drawn alive. */
interface Moment {
  /** Metres travelled: it moves the legs. */
  travelled: number;
  /** How fully the animals are in their stride: 0 at a stand, 1 under way. */
  go: number;
  /** Height of the ground under abscissa x, in the frame of the body. */
  ground: (x: number) => number;
}

function standing(spec: VehicleSpec): Moment {
  const y = spec.axleY - spec.wheelRadius;
  return { travelled: 0.35, go: 0, ground: () => y };
}

/** Where a vehicle is in its stride, and where the ground lies under it, from its wheels as the engine has them. */
function momentOf(v: Vehicle): Moment {
  const spec = v.spec;
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  // The contact point of each axle, in the frame of the body (which faces +x there).
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < v.n; i++) {
    const rx = v.wx[i] - v.x;
    const ry = v.wy[i] - v.y;
    xs.push((cos * rx + sin * ry) * v.dir);
    ys.push(cos * ry - sin * rx - spec.wheelRadius);
  }
  const last = v.n - 1;
  const slope = v.n > 1 && Math.abs(xs[last] - xs[0]) > 0.1 ? (ys[last] - ys[0]) / (xs[last] - xs[0]) : 0;
  // The feet are the last axle: its turning tells how far they have gone.
  const travelled = -v.wSpin[last] * spec.wheelRadius * v.dir;
  const speed = Math.abs(v.vx * cos + v.vy * sin);
  return { travelled, go: Math.max(0, Math.min(1, speed / 0.8)), ground: (x) => ys[last] + (x - xs[last]) * slope };
}

function blob(ctx: Ctx, pts: number[], fill: string, edge: string | null = OUTLINE, width = 0.035): void {
  // A closed shape through the midpoints of its corners: everything that lives is round.
  const n = pts.length / 2;
  ctx.beginPath();
  ctx.moveTo((pts[0] + pts[2 * n - 2]) / 2, (pts[1] + pts[2 * n - 1]) / 2);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ctx.quadraticCurveTo(pts[2 * i], pts[2 * i + 1], (pts[2 * i] + pts[2 * j]) / 2, (pts[2 * i + 1] + pts[2 * j + 1]) / 2);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function poly(ctx: Ctx, pts: number[], fill: string, edge: string | null = OUTLINE, width = 0.035): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function stroke(ctx: Ctx, pts: number[], color: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Where a foot is in its cycle, relative to where it stands at rest: (forward, up). */
function footAt(gait: Gait, phase: number, go: number): [number, number] {
  const reach = gait.stride * gait.duty;
  const p = phase - Math.floor(phase);
  if (p < gait.duty) return [go * reach * (0.5 - p / gait.duty), 0];
  const u = (p - gait.duty) / (1 - gait.duty);
  // It leaves the ground behind, is carried forward, and is set down ahead.
  return [go * reach * (-0.5 + u * u * (3 - 2 * u)), go * 0.3 * reach * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(Math.PI * u))];
}

/**
 * A leg of two bones from a joint of the body to a foot: the knee goes forward (`bend` = 1) or
 * the hock back (`bend` = -1). The thigh is thick, the cannon slender, and the hoof dark.
 */
function leg(ctx: Ctx, hx: number, hy: number, fx: number, fy: number, upper: number, lower: number, bend: number, thick: number, color: string, hoof: string): void {
  let dx = fx - hx;
  let dy = fy - hy;
  let d = Math.hypot(dx, dy);
  const most = upper + lower - 0.005;
  if (d > most) {
    // The foot is out of reach: the leg stretches towards it as far as it goes.
    dx *= most / d;
    dy *= most / d;
    d = most;
  }
  const a = Math.atan2(dy, dx);
  const t = Math.acos(Math.max(-1, Math.min(1, (upper * upper + d * d - lower * lower) / (2 * upper * d))));
  const kx = hx + upper * Math.cos(a + bend * t);
  const ky = hy + upper * Math.sin(a + bend * t);
  const ex = hx + dx;
  const ey = hy + dy;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(kx, ky);
  ctx.stroke();
  ctx.lineWidth = thick * 0.62;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(ex, ey + thick * 0.3);
  ctx.stroke();
  ctx.strokeStyle = hoof;
  ctx.lineWidth = thick * 0.8;
  ctx.beginPath();
  ctx.moveTo(ex, ey + thick * 0.42);
  ctx.lineTo(ex + thick * 0.35, ey + thick * 0.42);
  ctx.stroke();
}

interface Animal {
  /** Abscissa of the middle of its body in the frame of the vehicle. */
  x: number;
  scale: number;
  coat: Coat;
  gait: Gait;
  /** A horse, or an ox. */
  ox?: boolean;
  /** Offset in the cycle, so that two animals side by side are not in step. */
  lag?: number;
}

/** The two legs of one side of an animal: `far` for those seen behind its body. */
function legs(ctx: Ctx, a: Animal, m: Moment, far: boolean, lift: number): void {
  const k = a.scale;
  const phase = m.travelled / a.gait.stride + (a.lag ?? 0);
  const color = far ? a.coat.points : a.coat.shade;
  const hind = footAt(a.gait, phase + a.gait.beats[far ? 2 : 0], m.go);
  const fore = footAt(a.gait, phase + a.gait.beats[far ? 3 : 1], m.go);
  const side = far ? 0.07 * k : 0;
  const hipX = a.x + (a.ox ? -0.62 : -0.5) * k + side;
  const shoulderX = a.x + (a.ox ? 0.5 : 0.42) * k + side;
  const hipY = (a.ox ? 0.92 : 1.02) * k;
  const top = (x: number) => m.ground(x) + hipY + lift;
  const upper = (a.ox ? 0.46 : 0.52) * k;
  const lower = (a.ox ? 0.5 : 0.56) * k;
  const thick = (a.ox ? 0.17 : 0.14) * k;
  const hx = hipX - 0.06 * k + hind[0];
  const fx = shoulderX + 0.04 * k + fore[0];
  leg(ctx, hipX, top(hipX), hx, m.ground(hx) + hind[1], upper, lower, -1, thick * 1.15, color, a.coat.points);
  leg(ctx, shoulderX, top(shoulderX) - 0.04 * k, fx, m.ground(fx) + fore[1], upper, lower, 1, thick, color, a.coat.points);
}

/** A horse seen from the side, nose towards +x: far legs, body, near legs, neck and head, mane and tail. */
function horse(ctx: Ctx, a: Animal, m: Moment, harness: boolean): void {
  const k = a.scale;
  const phase = m.travelled / a.gait.stride + (a.lag ?? 0);
  const lift = m.go * a.gait.bob * Math.sin(2 * Math.PI * a.gait.bobs * phase);
  const nod = m.go * 0.05 * Math.sin(2 * Math.PI * a.gait.bobs * phase + 0.8);
  const g = m.ground(a.x) + lift;
  const X = (x: number) => a.x + x * k;
  const Y = (y: number) => g + y * k;
  const { body, shade, points } = a.coat;

  legs(ctx, a, m, true, lift);
  // Tail: it streams behind at speed, and sways with the stride.
  const sway = 0.06 * Math.sin(2 * Math.PI * phase) * m.go;
  ctx.beginPath();
  ctx.moveTo(X(-0.78), Y(1.46));
  ctx.quadraticCurveTo(X(-1.12 - 0.25 * m.go), Y(1.3 + sway), X(-1.0 - 0.4 * m.go + sway), Y(0.62 + 0.25 * m.go));
  ctx.quadraticCurveTo(X(-0.92 - 0.2 * m.go), Y(1.0), X(-0.72), Y(1.32));
  ctx.closePath();
  ctx.fillStyle = points;
  ctx.fill();
  // Barrel, croup and chest.
  blob(ctx, [X(-0.84), Y(1.3), X(-0.7), Y(1.62), X(-0.2), Y(1.6), X(0.36), Y(1.66), X(0.7), Y(1.42), X(0.66), Y(1.0), X(0.3), Y(0.78), X(-0.35), Y(0.8), X(-0.78), Y(0.92)], body);
  // A darker belly: the light comes from above.
  blob(ctx, [X(-0.7), Y(1.0), X(-0.3), Y(0.98), X(0.3), Y(0.98), X(0.6), Y(1.06), X(0.3), Y(0.8), X(-0.35), Y(0.82)], shade, null);
  legs(ctx, a, m, false, lift);
  // Neck and head, which nod with the stride.
  const nx = (x: number, y: number) => X(x + nod * (y - 1.5));
  const ny = (x: number, y: number) => Y(y - nod * (x - 0.5) * 0.6);
  const P = (x: number, y: number): [number, number] => [nx(x, y), ny(x, y)];
  poly(ctx, [...P(0.28, 1.62), ...P(0.84, 2.06), ...P(1.0, 2.0), ...P(0.98, 1.68), ...P(0.7, 1.22), ...P(0.4, 1.3)], body);
  blob(ctx, [...P(0.84, 2.1), ...P(1.06, 2.1), ...P(1.3, 1.82), ...P(1.45, 1.62), ...P(1.36, 1.5), ...P(1.12, 1.6), ...P(0.94, 1.78)], body);
  // Muzzle, eye, ear.
  blob(ctx, [...P(1.3, 1.72), ...P(1.45, 1.62), ...P(1.37, 1.5), ...P(1.24, 1.56)], shade, null);
  ctx.fillStyle = points;
  ctx.beginPath();
  ctx.arc(nx(1.1, 1.92), ny(1.1, 1.92), 0.035 * k, 0, Math.PI * 2);
  ctx.fill();
  poly(ctx, [...P(0.9, 2.08), ...P(0.93, 2.27), ...P(1.02, 2.1)], body);
  // Mane.
  stroke(ctx, [...P(0.3, 1.66), ...P(0.52, 1.84), ...P(0.72, 2.02), ...P(0.88, 2.12)], points, 0.1 * k);
  if (harness) {
    // Collar and breast strap.
    stroke(ctx, [...P(0.5, 1.68), ...P(0.68, 1.22)], '#5a3a22', 0.1 * k);
    stroke(ctx, [X(0.6), Y(1.3), X(-0.6), Y(1.22)], '#5a3a22', 0.045 * k);
    stroke(ctx, [X(-0.1), Y(1.62), X(-0.12), Y(0.84)], '#5a3a22', 0.045 * k);
  }
}

/** An ox under the yoke: a long low body, a hump at the withers, the head carried low, horns. */
function ox(ctx: Ctx, a: Animal, m: Moment): void {
  const k = a.scale;
  const phase = m.travelled / a.gait.stride + (a.lag ?? 0);
  const lift = m.go * a.gait.bob * Math.sin(2 * Math.PI * a.gait.bobs * phase);
  const nod = m.go * 0.03 * Math.sin(2 * Math.PI * a.gait.bobs * phase);
  const g = m.ground(a.x) + lift;
  const X = (x: number) => a.x + x * k;
  const Y = (y: number) => g + y * k;
  const { body, shade, points } = a.coat;
  legs(ctx, a, m, true, lift);
  // Tail with its tuft.
  const sway = 0.07 * Math.sin(2 * Math.PI * phase + 1) * m.go;
  stroke(ctx, [X(-1.02), Y(1.42), X(-1.12), Y(1.0), X(-1.08 + sway), Y(0.62)], body, 0.05 * k);
  stroke(ctx, [X(-1.08 + sway), Y(0.66), X(-1.07 + sway), Y(0.5)], points, 0.1 * k);
  blob(ctx, [X(-1.06), Y(1.2), X(-0.98), Y(1.52), X(-0.3), Y(1.48), X(0.3), Y(1.5), X(0.52), Y(1.64), X(0.84), Y(1.44), X(0.9), Y(1.0), X(0.6), Y(0.72), X(-0.5), Y(0.72), X(-0.98), Y(0.86)], body);
  blob(ctx, [X(-0.9), Y(0.96), X(-0.4), Y(0.92), X(0.4), Y(0.92), X(0.8), Y(1.0), X(0.55), Y(0.74), X(-0.5), Y(0.74)], shade, null);
  legs(ctx, a, m, false, lift);
  // Head, low and broad, with a dark muzzle and a pale horn.
  const H = (x: number, y: number): [number, number] => [X(x), Y(y - nod)];
  blob(ctx, [...H(0.78, 1.5), ...H(1.1, 1.52), ...H(1.4, 1.3), ...H(1.46, 1.08), ...H(1.3, 0.98), ...H(1.0, 1.02), ...H(0.82, 1.16)], body);
  blob(ctx, [...H(1.34, 1.22), ...H(1.47, 1.1), ...H(1.34, 0.98), ...H(1.22, 1.06)], points, null);
  ctx.fillStyle = points;
  ctx.beginPath();
  ctx.arc(...H(1.16, 1.34), 0.035 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(...H(1.0, 1.5));
  ctx.quadraticCurveTo(...H(1.08, 1.78), ...H(1.3, 1.74));
  ctx.strokeStyle = '#f1e8d4';
  ctx.lineWidth = 0.07 * k;
  ctx.lineCap = 'round';
  ctx.stroke();
  poly(ctx, [...H(0.86, 1.46), ...H(0.78, 1.6), ...H(0.96, 1.52)], shade);
}

/** Planks side by side between two heights, with the gaps between them. */
function planks(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, fill: string, every: number): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
  ctx.strokeStyle = 'rgba(70, 42, 18, 0.35)';
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  for (let x = x1 + every; x < x2 - 0.05; x += every) {
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
  }
  ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.04;
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
}

/** A seated figure: legs, body, arms held out towards the reins, head under a hood or a hat. */
function driver(ctx: Ctx, x: number, seat: number, tunic: string, hood: string, reinsX: number, reinsY: number): void {
  stroke(ctx, [x - 0.02, seat + 0.05, x + 0.28, seat + 0.02, x + 0.34, seat - 0.34], '#4a3a30', 0.13);
  blob(ctx, [x - 0.16, seat, x - 0.14, seat + 0.5, x + 0.0, seat + 0.62, x + 0.16, seat + 0.5, x + 0.14, seat], tunic);
  stroke(ctx, [x + 0.04, seat + 0.46, x + 0.3, seat + 0.3, x + 0.46, seat + 0.32], tunic, 0.09);
  stroke(ctx, [x + 0.46, seat + 0.32, reinsX, reinsY], 'rgba(50, 32, 20, 0.8)', 0.022);
  ctx.fillStyle = '#e8c39e';
  ctx.beginPath();
  ctx.arc(x + 0.03, seat + 0.76, 0.13, 0, Math.PI * 2);
  ctx.fill();
  blob(ctx, [x - 0.13, seat + 0.74, x - 0.12, seat + 0.93, x + 0.05, seat + 0.96, x + 0.17, seat + 0.86, x + 0.05, seat + 0.8], hood, null);
}

const bodyGround = (spec: VehicleSpec) => spec.axleY - spec.wheelRadius;

/** Bodies of the vehicles of the fortress, in the frame of the vehicle. */
export const MEDIEVAL_BODIES = {
  rider(ctx: Ctx, _oncoming: boolean, v?: Vehicle): void {
    const spec = VEHICLE_SPECS.rider;
    const m = v ? momentOf(v) : standing(spec);
    const a: Animal = { x: -0.12, scale: 0.92, coat: BAY, gait: CANTER };
    const phase = m.travelled / a.gait.stride;
    const lift = m.go * a.gait.bob * Math.sin(2 * Math.PI * phase);
    const g = m.ground(a.x) + lift;
    const X = (x: number) => a.x + x * a.scale;
    const Y = (y: number) => g + y * a.scale;
    // The cloak streams behind him, all the more as he rides faster.
    const flap = 0.08 * Math.sin(2 * Math.PI * phase * 2);
    blob(ctx, [X(0.08), Y(2.22), X(-0.5 - 0.5 * m.go), Y(2.1 + flap), X(-0.78 - 0.6 * m.go), Y(1.72 - flap), X(-0.4 - 0.2 * m.go), Y(1.62), X(-0.02), Y(1.7)], '#2f4a7a');
    horse(ctx, a, m, false);
    // Saddle cloth and saddle.
    blob(ctx, [X(-0.3), Y(1.62), X(0.3), Y(1.68), X(0.34), Y(1.32), X(-0.28), Y(1.3)], '#b23a48');
    // The rider: leg along the flank, body leaning into the ride, arm to the reins.
    stroke(ctx, [X(0.06), Y(1.66), X(0.2), Y(1.26), X(0.12), Y(0.98)], '#4a3a30', 0.15 * a.scale);
    stroke(ctx, [X(0.1), Y(0.98), X(0.26), Y(0.96)], '#2a201a', 0.1 * a.scale);
    blob(ctx, [X(-0.12), Y(1.64), X(-0.06), Y(2.12), X(0.12), Y(2.26), X(0.34), Y(2.1), X(0.26), Y(1.66)], '#b23a48');
    stroke(ctx, [X(0.16), Y(2.1), X(0.42), Y(1.88), X(0.62), Y(1.86)], '#b23a48', 0.1 * a.scale);
    stroke(ctx, [X(0.62), Y(1.86), X(1.0), Y(1.78)], 'rgba(50, 32, 20, 0.8)', 0.022);
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath();
    ctx.arc(X(0.2), Y(2.38), 0.13 * a.scale, 0, Math.PI * 2);
    ctx.fill();
    // An iron cap.
    blob(ctx, [X(0.05), Y(2.4), X(0.08), Y(2.56), X(0.24), Y(2.6), X(0.36), Y(2.48), X(0.34), Y(2.4)], '#8a93a0');
  },

  cart(ctx: Ctx, _oncoming: boolean, v?: Vehicle): void {
    const spec = VEHICLE_SPECS.cart;
    const m = v ? momentOf(v) : standing(spec);
    const base = bodyGround(spec);
    const cx = -1.15;
    const Y = (y: number) => base + y;
    // Shafts from the bed to the collar of the horse.
    stroke(ctx, [cx + 0.9, Y(0.98), 1.45, m.ground(1.5) + 1.2, 2.1, m.ground(2.1) + 1.28], WOOD_DARK, 0.08);
    horse(ctx, { x: 1.55, scale: 0.96, coat: CHESTNUT, gait: TROT }, m, true);
    stroke(ctx, [cx + 0.9, Y(1.02), 1.5, m.ground(1.5) + 1.24, 2.12, m.ground(2.1) + 1.32], WOOD, 0.07);
    // The load: sacks of grain, heaped.
    for (const [x, y, r] of [
      [-0.85, 1.52, 0.3],
      [-0.3, 1.56, 0.32],
      [0.22, 1.5, 0.28],
      [-0.58, 1.8, 0.27],
      [-0.04, 1.82, 0.26],
    ]) {
      blob(ctx, [cx + x - r, Y(y - r * 0.6), cx + x - r * 0.9, Y(y + r * 0.7), cx + x, Y(y + r * 0.85), cx + x + r * 0.9, Y(y + r * 0.7), cx + x + r, Y(y - r * 0.6), cx + x, Y(y - r * 0.8)], '#d9c59a');
    }
    driver(ctx, cx + 0.78, Y(1.36), '#4f7a4a', '#7a5a3a', 2.35, m.ground(2.3) + 1.62);
    // The bed: a floor, and slatted sides.
    planks(ctx, cx - 1.3, Y(0.82), cx + 1.05, Y(1.0), WOOD_DARK, 10);
    ctx.strokeStyle = WOOD;
    ctx.lineWidth = 0.07;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (let x = -1.24; x <= 1.0; x += 0.37) {
      ctx.moveTo(cx + x, Y(1.0));
      ctx.lineTo(cx + x, Y(1.42));
    }
    ctx.stroke();
    stroke(ctx, [cx - 1.3, Y(1.42), cx + 1.05, Y(1.42)], WOOD_LIGHT, 0.08);
    stroke(ctx, [cx - 1.3, Y(1.2), cx + 1.05, Y(1.2)], WOOD, 0.05);
  },

  wagon(ctx: Ctx, _oncoming: boolean, v?: Vehicle): void {
    const spec = VEHICLE_SPECS.wagon;
    const m = v ? momentOf(v) : standing(spec);
    const base = bodyGround(spec);
    const cx = -1.31;
    const Y = (y: number) => base + y;
    // The far horse of the pair, a little ahead and darker: the team is two abreast.
    horse(ctx, { x: 3.02, scale: 1, coat: BLACK, gait: TROT, lag: 0.13 }, m, true);
    // The pole between them.
    stroke(ctx, [cx + 2.1, Y(0.96), 3.3, m.ground(3.3) + 1.1], WOOD_DARK, 0.09);
    horse(ctx, { x: 2.72, scale: 1, coat: GREY, gait: TROT }, m, true);
    // The driver on his bench, in the shade of the cover's mouth.
    poly(ctx, [cx + 0.9, Y(1.5), cx + 0.9, Y(2.7), cx + 1.22, Y(2.62), cx + 1.3, Y(2.2), cx + 1.3, Y(1.5)], '#3a2c22', null);
    driver(ctx, cx + 1.55, Y(1.42), '#6a4a8a', '#3f5a3a', 3.55, m.ground(3.5) + 1.7);
    // The cover: canvas stretched over hoops, open at the front.
    ctx.beginPath();
    ctx.moveTo(cx - 2.1, Y(1.55));
    ctx.bezierCurveTo(cx - 2.12, Y(2.5), cx - 1.6, Y(2.8), cx - 0.4, Y(2.8));
    ctx.lineTo(cx + 0.9, Y(2.78));
    ctx.bezierCurveTo(cx + 1.25, Y(2.76), cx + 1.3, Y(2.2), cx + 1.3, Y(1.55));
    ctx.closePath();
    const cloth = ctx.createLinearGradient(0, Y(2.8), 0, Y(1.5));
    cloth.addColorStop(0, '#f4ecdc');
    cloth.addColorStop(1, '#d8cbb0');
    ctx.fillStyle = cloth;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 70, 40, 0.6)';
    ctx.lineWidth = 0.04;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 96, 60, 0.45)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (const x of [-1.5, -0.8, -0.1, 0.6]) {
      ctx.moveTo(cx + x, Y(1.56));
      ctx.quadraticCurveTo(cx + x - 0.05, Y(2.3), cx + x + 0.02, Y(2.79));
    }
    ctx.stroke();
    // The bed and its plank sides.
    planks(ctx, cx - 2.1, Y(1.05), cx + 2.1, Y(1.58), WOOD, 0.42);
    planks(ctx, cx - 2.1, Y(0.88), cx + 2.1, Y(1.06), WOOD_DARK, 10);
    stroke(ctx, [cx - 2.1, Y(1.58), cx + 2.1, Y(1.58)], WOOD_LIGHT, 0.07);
    // A lantern at the front corner.
    stroke(ctx, [cx + 2.05, Y(1.58), cx + 2.05, Y(2.05), cx + 2.28, Y(2.05)], IRON, 0.04);
    poly(ctx, [cx + 2.2, Y(1.98), cx + 2.36, Y(1.98), cx + 2.36, Y(1.76), cx + 2.2, Y(1.76)], '#ffd98a', IRON, 0.03);
  },

  oxcart(ctx: Ctx, _oncoming: boolean, v?: Vehicle): void {
    const spec = VEHICLE_SPECS.oxcart;
    const m = v ? momentOf(v) : standing(spec);
    const base = bodyGround(spec);
    const cx = -0.82;
    const Y = (y: number) => base + y;
    ox(ctx, { x: 3.16, scale: 1, coat: DUN, gait: WALK, ox: true, lag: 0.3 }, m);
    stroke(ctx, [cx + 2.3, Y(0.94), 3.7, m.ground(3.7) + 1.34], WOOD_DARK, 0.1);
    ox(ctx, { x: 3.0, scale: 1, coat: CREAM, gait: WALK, ox: true }, m);
    // The yoke across their necks.
    stroke(ctx, [3.52, m.ground(3.5) + 1.66, 3.9, m.ground(3.9) + 1.62], WOOD_LIGHT, 0.14);
    // A lantern on a crook at the front of the bed, for the road after dark.
    stroke(ctx, [cx + 2.22, Y(1.0), cx + 2.22, Y(2.08), cx + 2.46, Y(2.08)], IRON, 0.04);
    poly(ctx, [cx + 2.38, Y(2.01), cx + 2.54, Y(2.01), cx + 2.54, Y(1.79), cx + 2.38, Y(1.79)], '#ffd98a', IRON, 0.03);
    // The drover on the front of the bed, his goad over the team.
    driver(ctx, cx + 1.78, Y(1.08), '#8a5a3a', '#c9b48a', cx + 2.5, Y(1.45));
    stroke(ctx, [cx + 2.2, Y(1.42), 3.1, m.ground(3.1) + 2.0], '#6a4a2a', 0.035);
    // The block of dressed stone, roped down.
    const stone = ctx.createLinearGradient(0, Y(2.05), 0, Y(1.05));
    stone.addColorStop(0, '#e2dccf');
    stone.addColorStop(1, '#b9b2a4');
    ctx.fillStyle = stone;
    ctx.fillRect(cx - 0.95, Y(1.05), 1.9, 1.0);
    ctx.strokeStyle = 'rgba(70, 64, 54, 0.7)';
    ctx.lineWidth = 0.045;
    ctx.strokeRect(cx - 0.95, Y(1.05), 1.9, 1.0);
    ctx.strokeStyle = 'rgba(70, 64, 54, 0.22)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (let x = -0.8; x < 0.9; x += 0.17) {
      ctx.moveTo(cx + x, Y(1.12));
      ctx.lineTo(cx + x + 0.12, Y(1.98));
    }
    ctx.stroke();
    for (const x of [-0.5, 0.5]) stroke(ctx, [cx + x, Y(2.07), cx + x, Y(1.0)], '#7a6038', 0.05);
    // A low, heavy bed.
    planks(ctx, cx - 2.3, Y(0.8), cx + 2.3, Y(1.06), WOOD_DARK, 0.46);
    stroke(ctx, [cx - 2.3, Y(1.06), cx + 2.3, Y(1.06)], WOOD, 0.06);
  },
};

/** A cart wheel: an iron tyre around wooden felloes, spokes, a hub. */
function spoked(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ctx.strokeStyle = IRON;
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.93, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = Math.max(1, r * 0.075);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -spin + (k * Math.PI * 2) / 10;
    ctx.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16);
    ctx.lineTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76);
  }
  ctx.stroke();
  ctx.fillStyle = WOOD_DARK;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = IRON;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

/** The wheel of an ox-cart: thick boards pegged together, with no spokes. */
function solid(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ctx.fillStyle = '#a06e3c';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-spin);
  ctx.strokeStyle = 'rgba(70, 42, 18, 0.45)';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  for (const d of [-0.45, 0, 0.45]) {
    ctx.moveTo(-r, d * r);
    ctx.lineTo(r, d * r);
  }
  ctx.stroke();
  // The two battens that hold the boards together.
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r);
  ctx.lineTo(-r * 0.4, r);
  ctx.moveTo(r * 0.4, -r);
  ctx.lineTo(r * 0.4, r);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = IRON;
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.94, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = IRON;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

/** How the wheels of these vehicles are drawn, in place of a tyre on a rim. */
export const MEDIEVAL_WHEELS: Partial<Record<VehicleId, (ctx: Ctx, x: number, y: number, r: number, spin: number) => void>> = {
  cart: spoked,
  wagon: spoked,
  oxcart: solid,
};

/** Where each of them carries a lantern, in the frame of its body; those that have none carry no light at all. */
const LANTERNS: Partial<Record<VehicleId, [number, number] | null>> = {
  rider: null,
  cart: null,
  wagon: [0.97, bodyGround(VEHICLE_SPECS.wagon) + 1.87],
  oxcart: [1.64, bodyGround(VEHICLE_SPECS.oxcart) + 1.9],
  ...COASTING_LANTERNS,
};

/**
 * The lantern of a vehicle of the fortress as a light of the scene, for the bars it passes and
 * the water under it: null if it carries none, undefined for a vehicle that has headlights instead.
 */
export function lanternLight(v: Vehicle): Light | null | undefined {
  const lamp = LANTERNS[v.spec.id];
  if (!lamp) return lamp;
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  return { x: v.x + cos * lamp[0] * v.dir - sin * lamp[1], y: v.y + sin * lamp[0] * v.dir + cos * lamp[1], reach: 4.2, power: 0.6 };
}

/**
 * The light of a vehicle of the fortress, in place of headlights: the glow of its lantern.
 * Returns false for a vehicle that is not one of them.
 */
export function drawLantern(ctx: Ctx, cam: Camera, v: Vehicle): boolean {
  const lamp = LANTERNS[v.spec.id];
  if (lamp === undefined) return false;
  if (lamp === null) return true;
  ctx.save();
  ctx.translate(cam.sx(v.x), cam.sy(v.y));
  ctx.rotate(-v.angle);
  ctx.scale(cam.scale * v.dir, -cam.scale);
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], 1.6);
  glow.addColorStop(0, 'rgba(255, 214, 140, 0.85)');
  glow.addColorStop(0.25, 'rgba(255, 190, 110, 0.35)');
  glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lamp[0], lamp[1], 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return true;
}
