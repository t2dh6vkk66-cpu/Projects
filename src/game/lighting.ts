import { MATERIALS, MATERIAL_LIST } from '../sim/materials';
import type { DesignMember, Vec2 } from '../sim/types';
import type { Vehicle } from '../sim/vehicles';
import { F_DECK, type World } from '../sim/world';
import type { Camera } from './camera';
import { lanternLight } from './draw-medieval';

type Ctx = CanvasRenderingContext2D;

/**
 * Light computed from the scene rather than painted on it, in the plane of the picture:
 *
 * - by day, the shadow the bridge and the vehicles throw on the wall of rock behind them;
 * - on water, their reflection, the glitter of the sun and the streaks of the lamps;
 * - by night, rays cast from each headlight until they meet the road, the ground or the vehicle
 *   ahead, and the glow that lamps, headlights and lit carriages lay on the bars near them.
 *
 * The geometry (rays against segments, the share of a bar inside a cone of light) is kept apart
 * from the drawing, and tested on its own.
 */

/** The bars of the bridge as the light sees them: segments in metres, and which of them are road. */
export class Outline {
  n = 0;
  /** x1, y1, x2, y2 of each segment. */
  xy = new Float64Array(4 * 256);
  deck = new Uint8Array(256);
  /** Half the depth of a piece that has one, m: a block of stone throws the shadow of a block. 0 for a bar. */
  half = new Float32Array(256);

  clear(): this {
    this.n = 0;
    return this;
  }

  add(x1: number, y1: number, x2: number, y2: number, deck: boolean, depth = 0): void {
    if (this.n === this.deck.length) {
      const xy = new Float64Array(this.xy.length * 2);
      xy.set(this.xy);
      this.xy = xy;
      const deckFlags = new Uint8Array(this.deck.length * 2);
      deckFlags.set(this.deck);
      this.deck = deckFlags;
      const half = new Float32Array(this.half.length * 2);
      half.set(this.half);
      this.half = half;
    }
    this.half[this.n] = depth / 2;
    const i = this.n * 4;
    this.xy[i] = x1;
    this.xy[i + 1] = y1;
    this.xy[i + 2] = x2;
    this.xy[i + 3] = y2;
    this.deck[this.n++] = deck ? 1 : 0;
  }

  /** Every piece of the bridge under test that still holds together, where it is at this instant. */
  addWorld(world: World): this {
    const { x, y, ma, mb, mFlags, mBroken } = world;
    for (let m = 0; m < world.nMembers; m++) {
      if (mBroken[m]) continue;
      this.add(x[ma[m]], y[ma[m]], x[mb[m]], y[mb[m]], (mFlags[m] & F_DECK) !== 0, MATERIAL_LIST[world.mMat[m]].depth);
    }
    return this;
  }

  /** The pieces of a bridge on the drawing board. */
  addDesign(members: readonly DesignMember[]): this {
    for (const m of members) this.add(m.x1, m.y1, m.x2, m.y2, m.mat === 'road', MATERIALS[m.mat].depth);
    return this;
  }
}

/**
 * Distance along a ray, from its origin, to the segment it meets first; Infinity if it misses.
 * The direction need not be a unit vector: the result is in units of its length.
 */
export function raySegment(ox: number, oy: number, dx: number, dy: number, x1: number, y1: number, x2: number, y2: number): number {
  const ex = x2 - x1;
  const ey = y2 - y1;
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-12) return Infinity;
  const qx = x1 - ox;
  const qy = y1 - oy;
  const t = (qx * ey - qy * ex) / det;
  const u = (qx * dy - qy * dx) / det;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}

/**
 * Casts `count` rays in a fan from `angle0` to `angle1` (radians, counter-clockwise from +x) and
 * writes how far each one travels: to the first of the `n` segments it meets, or `reach`.
 */
export function castFan(ox: number, oy: number, angle0: number, angle1: number, count: number, reach: number, segments: ArrayLike<number>, n: number, out: Float64Array): Float64Array {
  for (let r = 0; r < count; r++) {
    const a = count === 1 ? angle0 : angle0 + ((angle1 - angle0) * r) / (count - 1);
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let best = reach;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      const t = raySegment(ox, oy, dx, dy, segments[k], segments[k + 1], segments[k + 2], segments[k + 3]);
      if (t < best) best = t;
    }
    out[r] = best;
  }
  return out;
}

/**
 * Which way sunlight travels across the picture, from where a theme puts its sun: `sunX` and
 * `sunY` are fractions of the screen, from its left and from its top. A unit vector, y up.
 * A sun low on the screen is low in the sky and throws long shadows; one near the middle of the
 * sky shines almost straight down.
 */
export function sunDirection(sunX: number, sunY: number): Vec2 {
  const side = Math.max(-1, Math.min(1, (sunX - 0.5) * 2.4));
  const elevation = ((70 - 45 * Math.max(0, Math.min(1, (sunY - 0.12) / 0.45))) * Math.PI) / 180;
  const lean = Math.cos(elevation) * side;
  return { x: -lean, y: -Math.sqrt(1 - lean * lean) };
}

/** Something that shines: a lamp, a headlight, the windows of a carriage. Metres, y up. */
export interface Light {
  x: number;
  y: number;
  /** How far it lights, m. */
  reach: number;
  /** 0 to 1. */
  power: number;
  /** A beam rather than a glow: its axis (a unit vector) and the cosine of its half-angle. */
  ax?: number;
  ay?: number;
  cos?: number;
}

/**
 * How brightly a light falls on a point, 0 to 1: full at the lamp, nothing at its reach, and
 * nothing outside its cone if it has one.
 */
export function lightAt(light: Light, x: number, y: number): number {
  const dx = x - light.x;
  const dy = y - light.y;
  const d = Math.hypot(dx, dy);
  if (d >= light.reach) return 0;
  if (light.cos !== undefined && d > 1e-6) {
    const along = (dx * light.ax! + dy * light.ay!) / d;
    if (along < light.cos) return 0;
  }
  const f = 1 - d / light.reach;
  return light.power * f * f;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** Adds a polygon to the current path, always wound the same way, so that overlaps never cancel. */
function addPolygon(ctx: Ctx, pts: number[]): void {
  let area = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
  }
  if (area < 0) {
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
  } else {
    ctx.moveTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
    for (let i = n - 2; i >= 0; i--) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
  }
  ctx.closePath();
}

const quad = [0, 0, 0, 0, 0, 0, 0, 0];

/** A bar as a thin rectangle, between two points of the screen. */
function addBar(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, half: number): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.01) return;
  const nx = (-(y2 - y1) / len) * half;
  const ny = ((x2 - x1) / len) * half;
  quad[0] = x1 + nx;
  quad[1] = y1 + ny;
  quad[2] = x2 + nx;
  quad[3] = y2 + ny;
  quad[4] = x2 - nx;
  quad[5] = y2 - ny;
  quad[6] = x1 - nx;
  quad[7] = y1 - ny;
  addPolygon(ctx, quad);
}

/** The body of a vehicle, and its wheels, as seen by the light: added to the current path. */
function addVehicle(ctx: Ctx, cam: Camera, v: Vehicle, ox: number, oy: number, mirror: number | null, wobble: ((x: number, depth: number) => number) | null): void {
  const { spec } = v;
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const half = spec.length / 2;
  const corners = [-half, spec.bodyBottom, half, spec.bodyBottom, half, spec.bodyTop, -half, spec.bodyTop];
  for (let i = 0; i < 4; i++) {
    const lx = corners[i * 2];
    const ly = corners[i * 2 + 1];
    let wx = v.x + cos * lx - sin * ly + ox;
    let wy = v.y + sin * lx + cos * ly + oy;
    if (mirror !== null) {
      const depth = wy - mirror;
      wy = mirror - depth;
      if (wobble) wx += wobble(wx, depth);
    }
    quad[i * 2] = cam.sx(wx);
    quad[i * 2 + 1] = cam.sy(wy);
  }
  addPolygon(ctx, quad);
  const r = spec.wheelRadius * cam.scale;
  for (let i = 0; i < v.n; i++) {
    let wx = v.wx[i] + ox;
    let wy = v.wy[i] + oy;
    if (mirror !== null) {
      const depth = wy - mirror;
      wy = mirror - depth;
      if (wobble) wx += wobble(wx, depth);
    }
    const sx = cam.sx(wx);
    const sy = cam.sy(wy);
    ctx.moveTo(sx + r, sy);
    // Wound like the polygons.
    ctx.arc(sx, sy, r, 0, Math.PI * 2, true);
    ctx.closePath();
  }
}

/**
 * The shadow of the bridge and of the vehicles on what stands just behind them: the far wall of
 * a ravine, a cliff. The caller clips the drawing to those surfaces. `dir` is the way the light
 * travels; the wall stands `depth` metres behind the bridge.
 */
export function drawDropShadow(ctx: Ctx, cam: Camera, outline: Outline, vehicles: readonly Vehicle[], dir: Vec2, strength: number, depth = 1.9): void {
  if (strength < 0.03) return;
  const s = cam.scale;
  const ox = dir.x * depth;
  const oy = dir.y * depth;
  const sox = ox * s;
  const soy = -oy * s;
  const { xy, deck, n } = outline;
  const w = cam.width;
  const h = cam.height;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const x1 = cam.sx(xy[k]) + sox;
    const y1 = cam.sy(xy[k + 1]) + soy;
    const x2 = cam.sx(xy[k + 2]) + sox;
    const y2 = cam.sy(xy[k + 3]) + soy;
    if ((x1 < -20 && x2 < -20) || (x1 > w + 20 && x2 > w + 20) || (y1 < -20 && y2 < -20) || (y1 > h + 20 && y2 > h + 20)) continue;
    addBar(ctx, x1, y1, x2, y2, (outline.half[i] || (deck[i] ? 0.17 : 0.1)) * s);
  }
  for (const v of vehicles) {
    const sx = cam.sx(v.x);
    if (sx < -12 * s || sx > w + 12 * s) continue;
    addVehicle(ctx, cam, v, ox, oy, null, null);
  }
  ctx.fillStyle = `rgba(16, 22, 40, ${(0.26 * strength).toFixed(3)})`;
  ctx.fill('nonzero');
}

/** What the caller knows about the water the reflections are drawn on. */
export interface Mirror {
  /** Height of the still surface, m. */
  level: number;
  /** Seconds, for the ripples. */
  time: number;
  /** Where the sun or the moon stands on the screen, its colour, and how much of it shows; null under cloud. */
  sun: { x: number; color: string; strength: number } | null;
  /** Colour of the reflections of the bridge: dark by day, darker at night. */
  ink: [number, number, number];
}

/** How deep under the surface a reflection is still seen, m: it fades out from the surface down to there. */
const REFLECTION_DEPTH = 7;

/**
 * The reflection of the bridge, of the vehicles and of the lights in the water. The caller clips
 * the drawing to the water. The image is upside down under the surface, fades with depth, and
 * sways with the ripples: the further down, the wider.
 */
export function drawReflections(ctx: Ctx, cam: Camera, outline: Outline, vehicles: readonly Vehicle[], lights: readonly Light[], mirror: Mirror): void {
  const s = cam.scale;
  const w = cam.width;
  const h = cam.height;
  const surface = cam.sy(mirror.level);
  if (surface > h) return;
  const t = mirror.time;
  const wobble = (x: number, depth: number): number => (0.03 + 0.05 * Math.min(depth, 5)) * Math.sin(depth * 2.9 + t * 2.1 + x * 0.6);

  // One gradient does the fading for everything that reflects.
  const [r, g, b] = mirror.ink;
  const fade = ctx.createLinearGradient(0, surface, 0, surface + REFLECTION_DEPTH * s);
  fade.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
  fade.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.14)`);
  fade.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

  const { xy, deck, n } = outline;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const y1 = xy[k + 1];
    const y2 = xy[k + 3];
    // Only what stands above the water reflects, and only as deep as it stands high.
    if (y1 <= mirror.level && y2 <= mirror.level) continue;
    const x1 = xy[k];
    const x2 = xy[k + 2];
    const sx1 = cam.sx(x1);
    const sx2 = cam.sx(x2);
    if ((sx1 < -30 && sx2 < -30) || (sx1 > w + 30 && sx2 > w + 30)) continue;
    const depth1 = Math.max(0, y1 - mirror.level);
    const depth2 = Math.max(0, y2 - mirror.level);
    // What stands higher above the water than the reflection fades out would be drawn at no opacity at all.
    if (Math.min(depth1, depth2) >= REFLECTION_DEPTH) continue;
    if (cam.sy(mirror.level - Math.min(depth1, depth2)) > h + 20) continue;
    // In pieces short enough to sway.
    const pieces = Math.max(1, Math.min(6, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.9)));
    const half = (outline.half[i] || (deck[i] ? 0.15 : 0.09)) * s;
    let px = cam.sx(x1 + wobble(x1, depth1));
    let py = cam.sy(mirror.level - depth1);
    for (let p = 1; p <= pieces; p++) {
      const f = p / pieces;
      const x = x1 + (x2 - x1) * f;
      const depth = depth1 + (depth2 - depth1) * f;
      const qx = cam.sx(x + wobble(x, depth));
      const qy = cam.sy(mirror.level - depth);
      addBar(ctx, px, py, qx, qy, half);
      px = qx;
      py = qy;
    }
  }
  for (const v of vehicles) {
    if (v.y < mirror.level) continue;
    const sx = cam.sx(v.x);
    if (sx < -12 * s || sx > w + 12 * s) continue;
    addVehicle(ctx, cam, v, 0, 0, mirror.level, wobble);
  }
  ctx.fillStyle = fade;
  ctx.fill('nonzero');

  // The sun on the water: a column of glints under it, each as wide as the ripples let it be.
  if (mirror.sun && mirror.sun.strength > 0.05 && mirror.sun.x > -40 && mirror.sun.x < w + 40) {
    ctx.fillStyle = mirror.sun.color;
    for (let i = 0; i < 9; i++) {
      const depth = 0.12 + i * 0.34;
      const wide = (1.15 - i * 0.1) * (0.55 + 0.45 * Math.sin(t * 2.3 + i * 1.9)) * s;
      if (wide < 1) continue;
      const x = mirror.sun.x + Math.sin(t * 1.4 + i * 2.4) * 0.3 * s;
      ctx.globalAlpha = Math.max(0, mirror.sun.strength * (0.42 - i * 0.04));
      ctx.beginPath();
      ctx.ellipse(x, surface + depth * s, wide, Math.max(1, 0.05 * s), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Lamps and headlights: a streak of light under each, broken by the ripples.
  if (lights.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgb(255, 226, 160)';
    for (const l of lights) {
      const above = l.y - mirror.level;
      if (above < 0 || above > 14) continue;
      const lx = cam.sx(l.x);
      if (lx < -40 || lx > w + 40) continue;
      const long = Math.min(5, 1.4 + above * 0.45);
      for (let i = 0; i < 8; i++) {
        const depth = 0.1 + (i / 8) * long;
        const wide = (0.42 - i * 0.03) * (0.6 + 0.4 * Math.sin(t * 2.6 + i * 1.7 + l.x)) * s;
        if (wide < 0.8) continue;
        ctx.globalAlpha = Math.max(0, l.power * (0.3 - i * 0.03));
        ctx.beginPath();
        ctx.ellipse(lx + Math.sin(t * 1.7 + i * 2.1 + l.x * 0.7) * 0.12 * s, surface + depth * s, wide, Math.max(1, 0.045 * s), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

const LIT_LEVELS = 4;

/**
 * The glow the lights lay on the bars near them: each bar, piece by piece, as bright as the
 * lights that reach it. Drawn over the picture, adding light.
 */
export function drawLitBars(ctx: Ctx, cam: Camera, outline: Outline, lights: readonly Light[]): void {
  if (!lights.length || !outline.n) return;
  const s = cam.scale;
  const { xy, deck, n } = outline;
  const paths: (Path2D | null)[] = new Array(LIT_LEVELS * 2).fill(null);
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const x1 = xy[k];
    const y1 = xy[k + 1];
    const x2 = xy[k + 2];
    const y2 = xy[k + 3];
    // Lights that can reach this bar at all.
    let near = false;
    for (const l of lights) {
      if (Math.min(x1, x2) - l.reach < l.x && Math.max(x1, x2) + l.reach > l.x && Math.min(y1, y2) - l.reach < l.y && Math.max(y1, y2) + l.reach > l.y) {
        near = true;
        break;
      }
    }
    if (!near) continue;
    const pieces = Math.max(1, Math.min(8, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.6)));
    for (let p = 0; p < pieces; p++) {
      const f0 = p / pieces;
      const f1 = (p + 1) / pieces;
      const mx = x1 + (x2 - x1) * (f0 + f1) * 0.5;
      const my = y1 + (y2 - y1) * (f0 + f1) * 0.5;
      let bright = 0;
      for (const l of lights) bright += lightAt(l, mx, my);
      if (bright < 0.06) continue;
      const level = Math.min(LIT_LEVELS - 1, Math.floor(bright * LIT_LEVELS));
      const slot = level * 2 + deck[i];
      const path = (paths[slot] ??= new Path2D());
      path.moveTo(cam.sx(x1 + (x2 - x1) * f0), cam.sy(y1 + (y2 - y1) * f0));
      path.lineTo(cam.sx(x1 + (x2 - x1) * f1), cam.sy(y1 + (y2 - y1) * f1));
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'butt';
  for (let slot = 0; slot < paths.length; slot++) {
    const path = paths[slot];
    if (!path) continue;
    const level = slot >> 1;
    ctx.strokeStyle = `rgba(255, 224, 160, ${(0.1 + 0.11 * level).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, (slot & 1 ? 0.3 : 0.2) * s);
    ctx.stroke(path);
  }
  ctx.restore();
}

/** What stops a beam: the road, the ground, the vehicles. x1, y1, x2, y2 per segment. */
export class Blockers {
  n = 0;
  xy = new Float64Array(4 * 128);

  clear(): this {
    this.n = 0;
    return this;
  }

  add(x1: number, y1: number, x2: number, y2: number): void {
    if (this.n * 4 === this.xy.length) {
      const xy = new Float64Array(this.xy.length * 2);
      xy.set(this.xy);
      this.xy = xy;
    }
    const i = this.n * 4;
    this.xy[i] = x1;
    this.xy[i + 1] = y1;
    this.xy[i + 2] = x2;
    this.xy[i + 3] = y2;
    this.n++;
  }

  /** The road pieces of the bridge, the edges of the ground and the bodies of the other vehicles within `reach` of a point. */
  gather(x: number, y: number, reach: number, outline: Outline, terrain: readonly Vec2[][], vehicles: readonly Vehicle[], self: Vehicle | null): this {
    this.clear();
    const { xy, deck, n } = outline;
    for (let i = 0; i < n; i++) {
      if (!deck[i]) continue;
      const k = i * 4;
      if (Math.max(xy[k], xy[k + 2]) < x - reach || Math.min(xy[k], xy[k + 2]) > x + reach) continue;
      if (Math.max(xy[k + 1], xy[k + 3]) < y - reach || Math.min(xy[k + 1], xy[k + 3]) > y + reach) continue;
      this.add(xy[k], xy[k + 1], xy[k + 2], xy[k + 3]);
    }
    for (const poly of terrain) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (Math.max(a.x, b.x) < x - reach || Math.min(a.x, b.x) > x + reach || Math.max(a.y, b.y) < y - reach || Math.min(a.y, b.y) > y + reach) continue;
        this.add(a.x, a.y, b.x, b.y);
      }
    }
    for (const v of vehicles) {
      if (v === self || (self && v.train >= 0 && v.train === self.train)) continue;
      if (Math.abs(v.x - x) > reach + v.spec.length || Math.abs(v.y - y) > reach + 3) continue;
      const cos = Math.cos(v.angle);
      const sin = Math.sin(v.angle);
      const half = v.spec.length / 2;
      const { bodyBottom, bodyTop } = v.spec;
      const cx = [-half, half, half, -half];
      const cy = [bodyBottom, bodyBottom, bodyTop, bodyTop];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.add(v.x + cos * cx[i] - sin * cy[i], v.y + sin * cx[i] + cos * cy[i], v.x + cos * cx[j] - sin * cy[j], v.y + sin * cx[j] + cos * cy[j]);
      }
    }
    return this;
  }
}

const RAYS = 15;
const lengths = new Float64Array(RAYS);

/** Where the headlight of a vehicle is, in metres, and which way it points (radians, counter-clockwise from +x). */
export function headlight(v: Vehicle): { x: number; y: number; angle: number; reach: number } {
  const { spec } = v;
  const lx = (spec.length / 2 - 0.05) * v.dir;
  const ly = spec.bodyBottom + (spec.bodyTop - spec.bodyBottom) * (spec.id === 'scooter' ? 0.62 : 0.3);
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  return {
    x: v.x + cos * lx - sin * ly,
    y: v.y + sin * lx + cos * ly,
    angle: v.dir > 0 ? v.angle : v.angle + Math.PI,
    reach: 6.5 + spec.length * 0.25,
  };
}

/** How far the beam opens above and below its axis, radians. It dips towards the road. */
const BEAM_UP = 0.07;
const BEAM_DOWN = 0.2;

/**
 * The beam of a headlight, ray by ray: each goes as far as the first thing it meets. Where the
 * rays land, the road or the ground is lit. Drawn over the picture, adding light.
 */
export function drawBeam(ctx: Ctx, cam: Camera, v: Vehicle, blockers: Blockers, air: boolean): void {
  if (lanternLight(v) !== undefined) return;
  const lamp = headlight(v);
  const s = cam.scale;
  const lx = cam.sx(lamp.x);
  const ly = cam.sy(lamp.y);
  if (lx < -12 * s || lx > cam.width + 12 * s) return;
  // Above the axis and below it, as the vehicle sees them: a vehicle facing -x has its beam mirrored.
  const up = v.dir > 0 ? lamp.angle + BEAM_UP : lamp.angle - BEAM_UP;
  const down = v.dir > 0 ? lamp.angle - BEAM_DOWN : lamp.angle + BEAM_DOWN;
  castFan(lamp.x, lamp.y, up, down, RAYS, lamp.reach, blockers.xy, blockers.n, lengths);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (air) {
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, lamp.reach * s);
    glow.addColorStop(0, 'rgba(255, 238, 180, 0.34)');
    glow.addColorStop(0.55, 'rgba(255, 238, 180, 0.13)');
    glow.addColorStop(1, 'rgba(255, 238, 180, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    for (let r = 0; r < RAYS; r++) {
      const a = up + ((down - up) * r) / (RAYS - 1);
      ctx.lineTo(cam.sx(lamp.x + Math.cos(a) * lengths[r]), cam.sy(lamp.y + Math.sin(a) * lengths[r]));
    }
    ctx.closePath();
    ctx.fill();
  }
  // The pool of light where the rays land.
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, 0.14 * s);
  for (let r = 0; r + 1 < RAYS; r++) {
    if (lengths[r] >= lamp.reach || lengths[r + 1] >= lamp.reach) continue;
    const a0 = up + ((down - up) * r) / (RAYS - 1);
    const a1 = up + ((down - up) * (r + 1)) / (RAYS - 1);
    const x0 = lamp.x + Math.cos(a0) * lengths[r];
    const y0 = lamp.y + Math.sin(a0) * lengths[r];
    const x1 = lamp.x + Math.cos(a1) * lengths[r + 1];
    const y1 = lamp.y + Math.sin(a1) * lengths[r + 1];
    // Two neighbouring rays that land far apart have landed on two different things.
    if (Math.hypot(x1 - x0, y1 - y0) > 2.2) continue;
    const f = 1 - (lengths[r] + lengths[r + 1]) / (2 * lamp.reach);
    ctx.strokeStyle = `rgba(255, 236, 178, ${(0.5 * f).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(cam.sx(x0), cam.sy(y0));
    ctx.lineTo(cam.sx(x1), cam.sy(y1));
    ctx.stroke();
  }
  ctx.restore();
}

/** The lights a vehicle carries, for the bars they fall on and for the water under them. */
export function vehicleLights(v: Vehicle, out: Light[]): void {
  // A cart has no headlights: a lantern at most, which glows all round.
  const lantern = lanternLight(v);
  if (lantern !== undefined) {
    if (lantern) out.push(lantern);
    return;
  }
  // In a train, the leading car alone has its headlights on.
  if (!v.ahead) {
    const lamp = headlight(v);
    out.push({ x: lamp.x, y: lamp.y, reach: lamp.reach + 1.5, power: 0.9, ax: Math.cos(lamp.angle), ay: Math.sin(lamp.angle), cos: Math.cos(0.42) });
  }
  // A carriage is lit from inside: its windows light what it passes.
  if (v.spec.id === 'metro') {
    const mid = (v.spec.bodyBottom + v.spec.bodyTop) / 2;
    for (const along of [-0.3, 0.3]) {
      out.push({ x: v.x + Math.cos(v.angle) * along * v.spec.length - Math.sin(v.angle) * mid, y: v.y + Math.sin(v.angle) * along * v.spec.length + Math.cos(v.angle) * mid, reach: 4.6, power: 0.55 });
    }
  }
}
