import { waterSurface } from '../sim/world';
import type { Camera } from './camera';
import type { Scene } from './decor';
import { hashString, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** Someone on the boulevard behind the site: what they drive, which way, and where in the queue. */
interface Mover {
  kind: 'car' | 'van' | 'bike';
  dir: 1 | -1;
  /** Metres from the head of its lane's queue. */
  offset: number;
  color: string;
}

interface Traffic {
  movers: Mover[];
  /** Length of the loop each lane runs around, m. */
  loop: number;
}

const DAY_PAINT = ['#b9c4d4', '#c9b7a6', '#a9b9a8', '#d2c9b8', '#b3a7bd', '#c4a3a0'];
const NIGHT_PAINT = ['#2c3157', '#37305a', '#2a3a5c', '#3b3552', '#2f2c4e'];
/** Speed of each kind of lane, m/s: everyone in a lane keeps the same, and nobody catches anybody up. */
const LANE_SPEED = { far: 7.5, near: 6.5, bike: 3.6 };
/** How small the boulevard's traffic is drawn, next to what crosses the bridge. */
const FAR_SCALE = 0.7;
const NEAR_SCALE = 0.78;

const traffics = new Map<string, Traffic>();

function traffic(scene: Scene, night: boolean): Traffic {
  const { level } = scene;
  const known = traffics.get(level.id);
  if (known) return known;
  const rnd = seeded(hashString(level.id + '/traffic'));
  const loop = level.view.maxX - level.view.minX + 90;
  const paint = night ? NIGHT_PAINT : DAY_PAINT;
  const movers: Mover[] = [];
  for (const dir of [1, -1] as const) {
    let at = rnd() * 20;
    while (at < loop - 12) {
      movers.push({ kind: rnd() < 0.22 ? 'van' : 'car', dir, offset: at, color: paint[Math.floor(rnd() * paint.length)] });
      at += 11 + rnd() * 34;
    }
  }
  for (let at = rnd() * 40; at < loop - 10; at += 30 + rnd() * 50) movers.push({ kind: 'bike', dir: rnd() < 0.5 ? 1 : -1, offset: at, color: paint[0] });
  const result = { movers, loop };
  traffics.set(level.id, result);
  return result;
}

function wheel(ctx: Ctx, x: number, r: number, night: boolean): void {
  ctx.fillStyle = night ? '#121325' : '#4b5161';
  ctx.beginPath();
  ctx.arc(x, -r, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = night ? '#3a3d5c' : '#aab2c2';
  ctx.beginPath();
  ctx.arc(x, -r, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

/** A beam on the road ahead, and the lamp it comes from. Drawn in the frame of the vehicle, facing +x. */
function beam(ctx: Ctx, x: number, y: number, reach: number): void {
  const glow = ctx.createLinearGradient(x, 0, x + reach, 0);
  glow.addColorStop(0, 'rgba(255, 236, 178, 0.34)');
  glow.addColorStop(1, 'rgba(255, 236, 178, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.08);
  ctx.lineTo(x + reach, y - 0.55);
  ctx.lineTo(x + reach, 0);
  ctx.lineTo(x + reach * 0.35, 0);
  ctx.lineTo(x, y + 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(x - 0.04, y, 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function drawCar(ctx: Ctx, color: string, night: boolean): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-2.05, -1, 4.1, 0.68, 0.24);
  ctx.moveTo(-1.35, -0.96);
  ctx.lineTo(-0.9, -1.48);
  ctx.lineTo(0.55, -1.48);
  ctx.lineTo(1.2, -0.96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = night ? 'rgba(255, 222, 160, 0.3)' : 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(-1.08, -1);
  ctx.lineTo(-0.78, -1.38);
  ctx.lineTo(-0.12, -1.38);
  ctx.lineTo(-0.12, -1);
  ctx.closePath();
  ctx.moveTo(0.04, -1);
  ctx.lineTo(0.04, -1.38);
  ctx.lineTo(0.5, -1.38);
  ctx.lineTo(0.96, -1);
  ctx.closePath();
  ctx.fill();
  wheel(ctx, -1.28, 0.33, night);
  wheel(ctx, 1.3, 0.33, night);
  if (night) {
    ctx.fillStyle = '#ff5a4d';
    ctx.fillRect(-2.07, -0.86, 0.1, 0.2);
    beam(ctx, 2.03, -0.7, 6.5);
  }
}

function drawVan(ctx: Ctx, color: string, night: boolean): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-2.5, -2.1, 3.7, 1.75, 0.16);
  ctx.moveTo(1.1, -2.0);
  ctx.lineTo(1.95, -2.0);
  ctx.lineTo(2.5, -1.15);
  ctx.lineTo(2.5, -0.35);
  ctx.lineTo(1.1, -0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = night ? 'rgba(255, 222, 160, 0.3)' : 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(1.3, -1.85);
  ctx.lineTo(1.88, -1.85);
  ctx.lineTo(2.3, -1.2);
  ctx.lineTo(1.3, -1.2);
  ctx.closePath();
  ctx.fill();
  wheel(ctx, -1.6, 0.37, night);
  wheel(ctx, 1.65, 0.37, night);
  if (night) {
    ctx.fillStyle = '#ff5a4d';
    ctx.fillRect(-2.52, -0.95, 0.1, 0.24);
    beam(ctx, 2.48, -0.78, 6.5);
  }
}

/** A cyclist, legs turning with the wheels. */
function drawBike(ctx: Ctx, turn: number, night: boolean): void {
  const ink = night ? '#14152a' : '#4a5064';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.07;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(-0.52, -0.34, 0.33, 0, Math.PI * 2);
  ctx.moveTo(0.85, -0.34);
  ctx.arc(0.52, -0.34, 0.33, 0, Math.PI * 2);
  // Frame: rear hub, saddle, crank, head tube, front hub.
  ctx.moveTo(-0.52, -0.34);
  ctx.lineTo(-0.2, -0.86);
  ctx.lineTo(0.02, -0.36);
  ctx.lineTo(-0.52, -0.34);
  ctx.moveTo(-0.2, -0.86);
  ctx.lineTo(0.34, -0.88);
  ctx.lineTo(0.02, -0.36);
  ctx.moveTo(0.52, -0.34);
  ctx.lineTo(0.3, -1.0);
  ctx.lineTo(0.42, -1.04);
  ctx.stroke();
  // The rider: legs to the pedals, a back leaning on the bars, a head.
  ctx.lineWidth = 0.11;
  ctx.strokeStyle = night ? '#23254a' : '#5d6a86';
  ctx.beginPath();
  for (const phase of [0, Math.PI]) {
    const px = 0.02 + 0.15 * Math.cos(turn + phase);
    const py = -0.36 + 0.15 * Math.sin(turn + phase);
    const kx = (px - 0.22) / 2 + 0.17;
    const ky = (py - 0.95) / 2 - 0.1;
    ctx.moveTo(-0.22, -0.95);
    ctx.lineTo(kx, ky);
    ctx.lineTo(px, py);
  }
  ctx.moveTo(-0.22, -0.95);
  ctx.lineTo(0.12, -1.42);
  ctx.lineTo(0.4, -1.06);
  ctx.stroke();
  ctx.fillStyle = night ? '#23254a' : '#5d6a86';
  ctx.beginPath();
  ctx.arc(0.19, -1.6, 0.13, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(0.46, -1.0, 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a4d';
    ctx.beginPath();
    ctx.arc(-0.3, -0.82, 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * The boulevard's traffic, behind the site: two lanes of cars and vans, a cyclist now and then.
 * It runs along the street at height `y`; the banks and the piers, drawn afterwards, hide what
 * passes behind them.
 */
export function drawTraffic(ctx: Ctx, cam: Camera, scene: Scene, y: number, night: boolean): void {
  if (scene.lite) return;
  const { level, time } = scene;
  const { movers, loop } = traffic(scene, night);
  const from = level.view.minX - 45;
  const sy = cam.sy(y);
  // Far lane first: what drives one way passes behind what drives the other.
  for (const pass of ['far', 'near', 'bike'] as const) {
    for (const m of movers) {
      const lane = m.kind === 'bike' ? 'bike' : m.dir > 0 ? 'far' : 'near';
      if (lane !== pass) continue;
      const run = (((m.offset + LANE_SPEED[lane] * time) % loop) + loop) % loop;
      const x = m.dir > 0 ? from + run : from + loop - run;
      const sx = cam.sx(x);
      const k = cam.scale * (lane === 'far' ? FAR_SCALE : NEAR_SCALE);
      if (sx < -8 * k || sx > cam.width + 8 * k) continue;
      ctx.save();
      // The far lane sits a little higher on the picture: it is further up the street.
      ctx.translate(sx, sy - (lane === 'far' ? 0.16 : 0) * cam.scale);
      ctx.scale(m.dir * k, k);
      if (m.kind === 'car') drawCar(ctx, m.color, night);
      else if (m.kind === 'van') drawVan(ctx, m.color, night);
      else drawBike(ctx, (-(LANE_SPEED.bike * time) / 0.33) * 0.55, night);
      ctx.restore();
    }
  }
}

/** A mallard and her brood, seen from the side, swimming towards +x. Drawn in metres, afloat at y = 0. */
function drawDuck(ctx: Ctx, size: number, young: boolean, paddle: number): void {
  ctx.save();
  ctx.scale(size, size);
  ctx.rotate(paddle * 0.06);
  ctx.fillStyle = young ? '#e9cf6b' : '#8a6a4d';
  ctx.beginPath();
  ctx.ellipse(0, -0.1, 0.3, 0.16, 0, 0, Math.PI * 2);
  // Tail, cocked up.
  ctx.moveTo(-0.24, -0.16);
  ctx.lineTo(-0.42, -0.3);
  ctx.lineTo(-0.22, -0.04);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = young ? '#d9b84f' : '#2f6b4f';
  ctx.beginPath();
  ctx.arc(0.26, -0.32, 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(0.2, -0.3, 0.1, 0.16);
  ctx.fillStyle = '#e8963a';
  ctx.beginPath();
  ctx.moveTo(0.35, -0.34);
  ctx.lineTo(0.5, -0.3);
  ctx.lineTo(0.35, -0.27);
  ctx.closePath();
  ctx.fill();
  if (!young) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(0.19, -0.21, 0.12, 0.03);
  }
  ctx.restore();
}

/**
 * Ducks on the canal: a mother and her brood in single file, from one bank to the other and back.
 * They ride the waves the water draws, and leave a wake.
 */
const ponds = new Map<string, [number, number] | null>();

/**
 * The first stretch of open water between two abscissas: a canal that cuts a boulevard, a river
 * between its quays. A pier or an island that stands in it does not end it: what swims passes
 * behind. Null where the ground is nowhere under the water.
 */
function pond(scene: Scene, from: number, to: number): [number, number] | null {
  const { level, scenery } = scene;
  const known = ponds.get(level.id);
  if (known !== undefined) return known;
  let found: [number, number] | null = null;
  for (let x = from; x <= to; x += 0.5) {
    const wet = scenery.groundAt(x) < level.water!.level - 0.3;
    if (wet && !found) found = [x, x];
    else if (wet && found) found[1] = x;
    // Ten metres of dry ground and more: a bank, not a pier.
    else if (found && x - found[1] > 10) break;
  }
  ponds.set(level.id, found);
  return found;
}

export function drawDucks(ctx: Ctx, cam: Camera, scene: Scene, from: number, to: number): void {
  const { level, time, simTime } = scene;
  const water = level.water;
  if (scene.lite || !water) return;
  // They keep to the water: where it does not reach from bank to bank, to the first of it, clear of its walls.
  const open = pond(scene, from, to);
  if (!open) return;
  if (open[0] > from) from = open[0] + 1.4;
  if (open[1] < to) to = open[1] - 1.4;
  if (to - from < 8) return;
  const speed = 0.42;
  const reach = to - from;
  // There and back: a saw-tooth folded in two, eased at the turns.
  const phase = ((time * speed) / reach + (hashString(level.id) % 100) / 100) % 2;
  const s = cam.scale;
  for (let i = 3; i >= 0; i--) {
    // Each duckling follows where its mother was a moment ago, turns included.
    const lag = (i * 0.8) / reach;
    let p = (((phase - lag) % 2) + 2) % 2;
    const facing = p < 1 ? 1 : -1;
    if (p > 1) p = 2 - p;
    const x = from + p * reach;
    const y = waterSurface(water, x, simTime) + 0.035 * Math.sin(x * 1.9 + time * 1.7) + 0.02 * Math.sin(x * 4.3 - time * 2.6);
    const sx = cam.sx(x);
    const sy = cam.sy(y);
    if (sx < -s || sx > cam.width + s) continue;
    // The wake: two ripples that widen behind.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (let r = 1; r <= 2; r++) {
      ctx.moveTo(sx - facing * s * 0.25 * r, sy + 1);
      ctx.lineTo(sx - facing * s * (0.25 * r + 0.3 + 0.1 * r), sy + 1 + Math.sin(time * 3 + r + i) * 0.6);
    }
    ctx.stroke();
    ctx.save();
    ctx.translate(sx, sy + s * 0.03);
    ctx.scale(facing * s, s);
    drawDuck(ctx, i === 0 ? 1.35 : 0.8, i > 0, Math.sin(time * 5 + i * 1.9));
    ctx.restore();
  }
}

/** A rowing boat moored to the quay wall: it rises and falls with the water, and pulls on its rope. */
export function drawMooredBoat(ctx: Ctx, cam: Camera, scene: Scene, wallX: number, side: 1 | -1, quayTop: number, night: boolean): void {
  const { level, time, simTime } = scene;
  const water = level.water;
  if (scene.lite || !water) return;
  const s = cam.scale;
  const x = wallX + side * 2.1;
  const ripple = (at: number) => waterSurface(water, at, simTime) + 0.035 * Math.sin(at * 1.9 + time * 1.7);
  const bow = ripple(x + 1.2);
  const stern = ripple(x - 1.2);
  const y = (bow + stern) / 2;
  const tilt = Math.atan2(bow - stern, 2.4) * 0.6;
  const sx = cam.sx(x + Math.sin(time * 0.5) * 0.08);
  const sy = cam.sy(y + 0.13);
  // The rope, from the ring in the wall to the bow.
  const ringX = cam.sx(wallX);
  const ringY = cam.sy(Math.min(quayTop - 0.6, water.level + 1.1));
  const endX = sx - side * 1.25 * s;
  const endY = sy - 0.38 * s;
  ctx.strokeStyle = night ? 'rgba(20, 18, 40, 0.9)' : 'rgba(70, 58, 44, 0.9)';
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.beginPath();
  ctx.moveTo(ringX, ringY);
  ctx.quadraticCurveTo((ringX + endX) / 2, Math.max(ringY, endY) + s * 0.25, endX, endY);
  ctx.stroke();
  ctx.fillStyle = '#2f3a36';
  ctx.beginPath();
  ctx.arc(ringX, ringY, Math.max(1.5, s * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(s, s);
  ctx.rotate(-tilt);
  ctx.fillStyle = night ? '#3b3454' : '#7a5537';
  ctx.beginPath();
  ctx.moveTo(-1.35, -0.42);
  ctx.lineTo(1.35, -0.42);
  ctx.quadraticCurveTo(1.15, 0.2, 0.7, 0.22);
  ctx.lineTo(-0.7, 0.22);
  ctx.quadraticCurveTo(-1.15, 0.2, -1.35, -0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = night ? '#8f8aa8' : '#e8e2d2';
  ctx.fillRect(-1.33, -0.46, 2.66, 0.1);
  ctx.fillStyle = night ? '#2a2540' : '#5c3f28';
  ctx.fillRect(-0.45, -0.4, 0.12, 0.22);
  ctx.fillRect(0.35, -0.4, 0.12, 0.22);
  ctx.restore();
}
