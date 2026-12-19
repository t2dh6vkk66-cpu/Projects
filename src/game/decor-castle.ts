import { SLING, type Catapult } from '../data/level-types';
import type { Vec2 } from '../sim/types';
import { SETTLE_TIME } from '../sim/world';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import type { Light } from './lighting';
import { releaseCanvas } from './release';
import { mixHex, seeded } from './scenery';
import { drawBoulder } from './siege';
import { MASONRY } from './themes';

type Ctx = CanvasRenderingContext2D;
type Stone = typeof MASONRY;

/** A tower of dressed stone, from the ground it stands on to its platform. */
interface Tower {
  x1: number;
  x2: number;
  /** Height of its platform: the battlements rise above it. */
  top: number;
  /** A gatehouse: an archway through its foot, this wide. */
  arch: number;
  banner: string | null;
}

/** A pier that stands in the water under a joint of the deck, and the mast that goes on up from it. */
interface Pier {
  x: number;
  deck: number;
  top: number;
}

/** A trebuchet on its mound, and the boulders it throws. */
interface Engine {
  base: Catapult;
  ground: number;
  /** When each of its boulders leaves the sling, in seconds of the test, in order. */
  releases: number[];
  radii: number[];
  shapes: number[][];
  /** It stands on a crag of the backdrop: no mound to raise under it. */
  onRock: boolean;
}

interface CastlePlan {
  dusk: boolean;
  /** The left face of the rampart the castle stands on, or null where the site has no castle. */
  edge: number | null;
  /** The castle front, from the gatehouse on: towers joined by a curtain wall. */
  front: Tower[];
  /** Towers that stand alone: on a bank, on an island. */
  towers: Tower[];
  piers: Pier[];
  engines: Engine[];
  torches: Vec2[];
  torchLights?: Light[];
}

const OURS = '#2f5fb0';
const THEIRS = '#b3372e';
const WOOD = '#9a6a3c';
const WOOD_DARK = '#6b4526';
const WOOD_LIGHT = '#c08c58';
const ROPE = '#d2bb92';
const IRON = '#3a3f4a';
const NIGHT = '#1b1a3c';

/** Where the arm of a trebuchet turns, and how long it is on each side, in metres from the foot of the engine. */
const PIVOT = { x: 0.4, y: 3.9 };
const ARM = 2.6;
const ARM_SHORT = 0.9;
/** The arm's lean from the vertical, towards the target: cocked, at the instant the sling opens, and at rest afterwards. */
const COCKED = -2.18;
const LET_GO = 0.17;
const AT_REST = 0.14;
const SWING = 0.6;
const RELOAD = 1.9;
/**
 * The sling: it hangs from the tip of the arm while the engine is cocked, and at the instant it
 * opens it points from the tip to where the level says the boulder is let go, having whipped
 * round behind the arm on the way. Its length is the distance between those two points.
 */
const HANG = -Math.PI / 2;
const TIP = { x: PIVOT.x + ARM * Math.sin(LET_GO), y: PIVOT.y + ARM * Math.cos(LET_GO) };
const SLING_LENGTH = Math.hypot(SLING.x - TIP.x, SLING.y - TIP.y);
const SLING_OPEN = Math.atan2(SLING.y - TIP.y, SLING.x - TIP.x) - 2 * Math.PI;

const plans = new Map<string, CastlePlan>();

/**
 * Stonework does not move, and a wall is many strokes, two gradients and a clip: drawn again at
 * every frame, the towers of a long site cost more than the bridge. Each piece is therefore
 * painted once into a picture of its own, at the scale of the view, and that picture is laid
 * down at each frame. While the view is zooming the pieces are painted directly, as before: a
 * picture would be out of date at once.
 */
const stills = new Map<string, { canvas: HTMLCanvasElement; w: number; h: number }>();
let stillsOf = '';
let stillScale = 0;
let steady = 0;

/** Gives the pictures back: their pixels at once, not when the collector comes round (see release.ts). */
function dropStills(): void {
  for (const kept of stills.values()) releaseCanvas(kept.canvas);
  stills.clear();
}

/** To call once a frame, before the pieces: tells whether the pictures kept so far still hold. */
function keepStills(level: string, scale: number, dpr: number): void {
  const of = `${level}@${dpr}`;
  if (of !== stillsOf || scale !== stillScale) {
    dropStills();
    stillsOf = of;
    stillScale = scale;
    steady = 0;
  } else steady++;
}

/** Lays down the picture of a piece that lies within a box of the site, painting it first if need be. */
function still(ctx: Ctx, cam: Camera, key: string, x1: number, x2: number, y1: number, y2: number, paint: (c: Ctx, view: Camera) => void): void {
  const s = cam.scale;
  const dpr = ctx.getTransform().a || 1;
  const w = Math.ceil((x2 - x1) * s * dpr);
  const h = Math.ceil((y2 - y1) * s * dpr);
  if (steady < 2 || typeof document === 'undefined' || w < 2 || h < 2 || w * h > 3e6) {
    paint(ctx, cam);
    return;
  }
  let kept = stills.get(key);
  if (!kept) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    if (!c) {
      paint(ctx, cam);
      return;
    }
    c.scale(dpr, dpr);
    // The piece sees a view of its own box, at the scale of the real one.
    const view = { scale: s, width: w / dpr, height: h / dpr, sx: (x: number) => (x - x1) * s, sy: (y: number) => (y2 - y) * s } as unknown as Camera;
    paint(c, view);
    kept = { canvas, w: w / dpr, h: h / dpr };
    stills.set(key, kept);
  }
  // On whole pixels of the screen, so that the joints stay sharp.
  ctx.drawImage(kept.canvas, Math.round(cam.sx(x1) * dpr) / dpr, Math.round(cam.sy(y2) * dpr) / dpr, kept.w, kept.h);
}

function plan(scene: Scene): CastlePlan {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;

  // The rampart: the dressed stone that runs off to the right of the site.
  let edge: number | null = null;
  level.terrain.forEach((poly, i) => {
    if (level.groundStyles?.[i] !== 'masonry') return;
    let min = Infinity;
    let max = -Infinity;
    for (const p of poly) {
      min = Math.min(min, p.x);
      max = Math.max(max, p.x);
    }
    if (max > 100) edge = min;
  });

  // Anchors that hang in the air are the top of something: of a tower, or of a pier in the water.
  const front: Tower[] = [];
  const towers: Tower[] = [];
  const piers: Pier[] = [];
  const columns = new Map<number, number[]>();
  for (const a of level.anchors) {
    const heights = columns.get(a.x) ?? [];
    heights.push(a.y);
    columns.set(a.x, heights);
  }
  let gateTop: number | null = null;
  let gateAt = 0;
  for (const [x, heights] of columns) {
    const ground = scenery.groundAt(x);
    if (!isFinite(ground)) continue;
    const top = Math.max(...heights);
    if (top - ground < 4) continue;
    // An anchor on a needle of rock needs nothing built under it.
    if ((level.backdrop ?? []).some((rock) => within(rock, x, top - 0.6))) continue;
    if (edge !== null && x > edge) {
      if (gateTop === null) {
        gateTop = top - 0.35;
        gateAt = x;
      }
    } else if (level.water && ground < level.water.level) {
      piers.push({ x, deck: Math.min(...heights.filter((y) => y - ground >= 4)), top });
    } else {
      towers.push({ x1: x - 1.6, x2: x + 1.6, top: top - 0.35, arch: 0, banner: OURS });
    }
  }
  const e = edge as number | null;
  if (e !== null) {
    const ground = scenery.groundAt(e + 3.5);
    // The gatehouse rises from the edge of the moat; the anchor of the level, if there is one, is on its battlements.
    const x1 = gateTop === null ? e + 0.6 : Math.min(e + 0.6, gateAt - 0.7);
    front.push({ x1, x2: x1 + 5.8, top: gateTop ?? ground + 8.2, arch: 3.4, banner: OURS });
    const rnd = seeded(7741);
    for (let x = x1 + 5.8 + 9; x < e + 120; x += 13 + Math.floor(rnd() * 4)) {
      front.push({ x1: x, x2: x + 4.2, top: scenery.groundAt(x + 2) + 7 + rnd() * 1.6, arch: 0, banner: rnd() < 0.6 ? OURS : null });
    }
  }

  const engines: Engine[] = (level.catapults ?? []).map((base) => {
    const rx = base.x + base.dir * SLING.x;
    const ry = base.y + SLING.y;
    const releases: number[] = [];
    const radii: number[] = [];
    const shapes: number[][] = [];
    (level.attacks ?? []).forEach((a, i) => {
      if (Math.abs(a.x - rx) > 0.02 || Math.abs(a.y - ry) > 0.02) return;
      releases.push(SETTLE_TIME + Math.max(0, a.time));
      radii.push(a.radius);
      // The outline the boulder will have in flight: the same block of stone in the sling and in the air.
      const rnd = seeded(977 + i * 131);
      shapes.push(Array.from({ length: 11 }, () => 0.82 + 0.18 * rnd()));
    });
    const onRock = (level.backdrop ?? []).some((rock) => within(rock, base.x, base.y - 0.5));
    return { base, ground: scenery.groundAt(base.x), releases, radii, shapes, onRock };
  });

  const torches: Vec2[] = [];
  for (const t of towers) torches.push({ x: t.x2 - 0.45, y: scenery.groundAt((t.x1 + t.x2) / 2) + 2.9 });
  if (front.length) {
    const g = front[0];
    const ground = scenery.groundAt((g.x1 + g.x2) / 2);
    torches.push({ x: g.x1 + 0.55, y: ground + 3.1 }, { x: g.x2 - 0.55, y: ground + 3.1 });
  }
  for (const p of piers) torches.push({ x: p.x + 0.55, y: p.deck + 2.6 });

  const made: CastlePlan = { dusk: level.theme === 'castledusk', edge: e, front, towers, piers, engines, torches };
  plans.set(level.id, made);
  return made;
}

/** Is a point inside a polygon? */
function within(poly: Vec2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  }
  return inside;
}

/** A colour of the decor as the hour has it: by day as it is, at dusk sunk into the blue of the evening. */
const tint = (color: string, dusk: boolean) => (dusk ? mixHex(color, NIGHT, 0.5) : color);

/**
 * A wall of dressed stone between two abscissas, from the ground (which may climb) up to `top`:
 * courses half a metre high, joints staggered from one course to the next.
 */
function wall(ctx: Ctx, cam: Camera, ground: (x: number) => number, x1: number, x2: number, top: number, stone: Stone, detail: boolean): void {
  const s = cam.scale;
  const lift = 0.12;
  let low = Infinity;
  ctx.beginPath();
  ctx.moveTo(cam.sx(x1), cam.sy(top));
  ctx.lineTo(cam.sx(x2), cam.sy(top));
  const steps = Math.max(1, Math.ceil(x2 - x1));
  for (let i = steps; i >= 0; i--) {
    const x = x1 + ((x2 - x1) * i) / steps;
    const y = ground(x) + lift;
    low = Math.min(low, y);
    ctx.lineTo(cam.sx(x), cam.sy(y));
  }
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, cam.sy(top), 0, cam.sy(low));
  fill.addColorStop(0, stone.top);
  fill.addColorStop(1, mixHex(stone.top, stone.bottom, 0.55));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The side away from the sun is in its own shade.
  const side = ctx.createLinearGradient(cam.sx(x1), 0, cam.sx(x2), 0);
  side.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
  side.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
  side.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
  ctx.fillStyle = side;
  ctx.fillRect(cam.sx(x1), cam.sy(top), (x2 - x1) * s, (top - low) * s);
  if (detail && s > 9) {
    ctx.strokeStyle = stone.joint;
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.beginPath();
    let course = 0;
    for (let y = top - 0.5; y > low; y -= 0.5) {
      ctx.moveTo(cam.sx(x1), cam.sy(y));
      ctx.lineTo(cam.sx(x2), cam.sy(y));
      for (let x = Math.floor(x1) + (course % 2 ? 0.5 : 0); x < x2; x += 1) {
        if (x <= x1) continue;
        ctx.moveTo(cam.sx(x), cam.sy(y));
        ctx.lineTo(cam.sx(x), cam.sy(y + 0.5));
      }
      course++;
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = stone.copingEdge;
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Battlements along the top of a wall: a merlon, a gap, a merlon. */
function battlements(ctx: Ctx, cam: Camera, x1: number, x2: number, top: number, stone: Stone): void {
  const s = cam.scale;
  const count = Math.max(2, Math.round((x2 - x1 + 0.45) / 1));
  const pitch = (x2 - x1 + 0.45) / count;
  ctx.fillStyle = stone.top;
  ctx.strokeStyle = stone.copingEdge;
  ctx.lineWidth = Math.max(1, s * 0.05);
  for (let i = 0; i < count; i++) {
    const x = cam.sx(x1 + i * pitch);
    const w = (pitch - 0.45) * s;
    ctx.fillRect(x, cam.sy(top + 0.6), w, 0.6 * s + 1);
    ctx.strokeRect(x, cam.sy(top + 0.6), w, 0.6 * s + 1);
  }
}

/** A banner on its pole: it flies the way the wind blows, and ripples from the pole outwards. */
function banner(ctx: Ctx, cam: Camera, x: number, y: number, color: string, scene: Scene, phase: number): void {
  const s = cam.scale;
  const px = cam.sx(x);
  const top = cam.sy(y + 1.9);
  ctx.strokeStyle = IRON;
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px, cam.sy(y));
  ctx.lineTo(px, top);
  ctx.stroke();
  const way = scene.wind < -0.5 ? -1 : 1;
  const blow = Math.min(1, 0.45 + Math.abs(scene.wind) / 14);
  const t = scene.lite ? 0.8 : scene.time * (3.5 + 3 * blow);
  const length = 1.5;
  const ripple = (u: number) => Math.sin(t - u * 5 + phase) * 0.13 * u * (1.2 - 0.5 * blow) - (1 - blow) * 0.55 * u * u;
  ctx.beginPath();
  ctx.moveTo(px, top);
  for (let i = 1; i <= 6; i++) {
    const u = i / 6;
    ctx.lineTo(px + way * u * length * s, top + (0.06 - ripple(u)) * s);
  }
  for (let i = 6; i >= 0; i--) {
    const u = i / 6;
    ctx.lineTo(px + way * u * length * s, top + (0.62 - 0.27 * u - ripple(u)) * s);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  // A gold band along the hoist.
  ctx.strokeStyle = '#e9c35a';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath();
  ctx.moveTo(px + way * 0.22 * s, top + (0.08 - ripple(0.15)) * s);
  ctx.lineTo(px + way * 0.22 * s, top + (0.56 - ripple(0.15)) * s);
  ctx.stroke();
}

function tower(ctx: Ctx, cam: Camera, scene: Scene, t: Tower, stone: Stone, dusk: boolean, index: number): void {
  const s = cam.scale;
  if (cam.sx(t.x2) < -4 * s || cam.sx(t.x1) > cam.width + 4 * s) return;
  if (scene.lite) towerBody(ctx, cam, scene, t, stone, dusk);
  else {
    const foot = Math.min(scene.scenery.groundAt(t.x1), scene.scenery.groundAt(t.x2), scene.scenery.groundAt((t.x1 + t.x2) / 2));
    still(ctx, cam, `tower${index}`, t.x1 - 0.5, t.x2 + 0.5, foot - 0.2, t.top + 1.5, (c, view) => towerBody(c, view, scene, t, stone, dusk));
    if (t.banner) banner(ctx, cam, (t.x1 + t.x2) / 2 + 0.9, t.top + 0.55, tint(t.banner, dusk), scene, index * 1.7);
  }
}

/** The stone of a tower: its shaft, its crown, its gate if it has one, its slits and its window. */
function towerBody(ctx: Ctx, cam: Camera, scene: Scene, t: Tower, stone: Stone, dusk: boolean): void {
  const s = cam.scale;
  const ground = (x: number) => scene.scenery.groundAt(x);
  const detail = !scene.lite;
  wall(ctx, cam, ground, t.x1, t.x2, t.top - 1.1, stone, detail);
  // The crown juts out a hand's breadth over the shaft.
  wall(ctx, cam, () => t.top - 1.1 - 0.12, t.x1 - 0.22, t.x2 + 0.22, t.top, stone, detail);
  battlements(ctx, cam, t.x1 - 0.22, t.x2 + 0.22, t.top, stone);
  const mid = (t.x1 + t.x2) / 2;
  const foot = ground(mid);
  if (t.arch > 0) {
    // The gate: a round arch, the dark of the passage, and the portcullis drawn half-way up.
    const half = t.arch / 2;
    const spring = foot + 2.7;
    const trace = (grow: number) => {
      ctx.beginPath();
      ctx.moveTo(cam.sx(mid - half - grow), cam.sy(foot + 0.12));
      ctx.lineTo(cam.sx(mid - half - grow), cam.sy(spring));
      ctx.arc(cam.sx(mid), cam.sy(spring), (half + grow) * s, Math.PI, 0);
      ctx.lineTo(cam.sx(mid + half + grow), cam.sy(foot + 0.12));
    };
    trace(0.32);
    ctx.fillStyle = stone.coping;
    ctx.fill();
    ctx.strokeStyle = stone.copingEdge;
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.stroke();
    trace(0);
    const dark = ctx.createLinearGradient(0, cam.sy(spring + half), 0, cam.sy(foot));
    dark.addColorStop(0, '#15131c');
    dark.addColorStop(1, dusk ? '#2a2334' : '#3a332e');
    ctx.fillStyle = dark;
    ctx.fill();
    if (detail) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = IRON;
      ctx.lineWidth = Math.max(1.5, s * 0.09);
      ctx.beginPath();
      const grate = foot + 3.1;
      for (let x = mid - half + 0.35; x < mid + half; x += 0.45) {
        ctx.moveTo(cam.sx(x), cam.sy(spring + half));
        ctx.lineTo(cam.sx(x), cam.sy(grate));
      }
      for (let y = grate + 0.35; y < spring + half; y += 0.5) {
        ctx.moveTo(cam.sx(mid - half), cam.sy(y));
        ctx.lineTo(cam.sx(mid + half), cam.sy(y));
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  if (detail) {
    // Arrow slits, and a window under the crown that is lit once night falls.
    ctx.fillStyle = 'rgba(24, 20, 28, 0.78)';
    const slit = (x: number, y: number) => ctx.fillRect(cam.sx(x) - 0.08 * s, cam.sy(y + 1), 0.16 * s, s);
    const high = t.top - 3.4;
    if (t.arch > 0) {
      slit(t.x1 + 0.9, high);
      slit(t.x2 - 0.9, high);
    } else if (high - foot > 3) {
      slit(mid, foot + (high - foot) * 0.45);
    }
    const wx = cam.sx(mid) - 0.3 * s;
    const wy = cam.sy(t.top - 1.9);
    ctx.fillStyle = dusk ? '#ffcf7a' : 'rgba(24, 20, 28, 0.78)';
    ctx.beginPath();
    ctx.moveTo(wx, wy + 0.9 * s);
    ctx.lineTo(wx, wy + 0.3 * s);
    ctx.arc(wx + 0.3 * s, wy + 0.3 * s, 0.3 * s, Math.PI, 0);
    ctx.lineTo(wx + 0.6 * s, wy + 0.9 * s);
    ctx.closePath();
    ctx.fill();
  }
}

/** A pier in the water up to the deck, and above it a mast of stone to hang the bridge from. */
function pier(ctx: Ctx, cam: Camera, scene: Scene, p: Pier, stone: Stone, dusk: boolean): void {
  const bed = scene.scenery.groundAt(p.x);
  if (scene.lite) pierBody(ctx, cam, scene, p, stone);
  else {
    still(ctx, cam, `pier${p.x}`, p.x - 2.1, p.x + 2.1, bed - 0.5, p.top + 0.6, (c, view) => pierBody(c, view, scene, p, stone));
    if (p.top - p.deck > 1.5) banner(ctx, cam, p.x + 0.55, p.top + 0.25, tint(OURS, dusk), scene, 2.3);
  }
}

function pierBody(ctx: Ctx, cam: Camera, scene: Scene, p: Pier, stone: Stone): void {
  const bed = scene.scenery.groundAt(p.x);
  const detail = !scene.lite;
  wall(ctx, cam, () => bed - 0.3, p.x - 1.5, p.x + 1.5, p.deck - 0.55, stone, detail);
  // A cap that sheds the water, wider than the shaft.
  wall(ctx, cam, () => p.deck - 0.67, p.x - 1.8, p.x + 1.8, p.deck - 0.22, stone, false);
  if (p.top - p.deck > 1.5) {
    wall(ctx, cam, () => p.deck - 0.34, p.x - 0.8, p.x + 0.8, p.top - 0.9, stone, detail);
    wall(ctx, cam, () => p.top - 1.02, p.x - 1.05, p.x + 1.05, p.top - 0.3, stone, false);
    battlements(ctx, cam, p.x - 1.05, p.x + 1.05, p.top - 0.3, stone);
  }
}

/** A torch in its iron bracket. Lit at dusk: the flame leans and licks by itself. By day it waits, black. */
function torch(ctx: Ctx, cam: Camera, at: Vec2, time: number, lit: boolean): void {
  const s = cam.scale;
  const x = cam.sx(at.x);
  const y = cam.sy(at.y);
  ctx.strokeStyle = IRON;
  ctx.lineWidth = Math.max(1.5, s * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 0.55 * s);
  ctx.lineTo(x, y);
  ctx.stroke();
  if (!lit) {
    ctx.fillStyle = '#2a2622';
    ctx.beginPath();
    ctx.ellipse(x, y - 0.1 * s, 0.11 * s, 0.17 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const t = time;
  const seed = at.x * 3.1 + at.y;
  const lean = Math.sin(t * 6.3 + seed) * 0.07 + Math.sin(t * 11.7 + seed * 2) * 0.04;
  const tall = 0.62 + 0.1 * Math.sin(t * 9.1 + seed * 1.3);
  const layers: [number, string][] = [
    [1, 'rgba(255, 112, 32, 0.92)'],
    [0.66, 'rgba(255, 186, 64, 0.96)'],
    [0.36, 'rgba(255, 244, 204, 0.96)'],
  ];
  for (const [k, color] of layers) {
    const w = 0.17 * k * s;
    const h = tall * k * s;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 1.1, y - h * 0.55, x + lean * s * k, y - h);
    ctx.quadraticCurveTo(x + w * 1.1, y - h * 0.55, x + w, y);
    ctx.quadraticCurveTo(x, y + w * 0.9, x - w, y);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** The lean of the arm and the way the sling points, for an engine at a given instant of a test. */
function stance(engine: Engine, time: number | null): { lean: number; sling: number; loaded: number; swing: number } {
  const hang = HANG;
  if (time === null || !engine.releases.length) return { lean: COCKED, sling: hang, loaded: engine.releases.length ? 0 : -1, swing: 0 };
  // The throw under way or the last one made, and the one to come.
  let last = -1;
  for (let i = 0; i < engine.releases.length; i++) if (time >= engine.releases[i]) last = i;
  const next = last + 1 < engine.releases.length ? last + 1 : -1;
  if (next >= 0) {
    const until = engine.releases[next] - time;
    if (until <= SWING) {
      // The counterweight falls: the arm comes over, faster and faster, and the sling whips round behind it.
      const u = 1 - until / SWING;
      return { lean: COCKED + (LET_GO - COCKED) * u * u, sling: hang + (SLING_OPEN - hang) * Math.pow(u, 2.3), loaded: next, swing: 0 };
    }
    if (last < 0) return { lean: COCKED, sling: hang, loaded: next, swing: 0 };
    // Between two throws the crew winches the arm back down, then lays the next boulder in the sling.
    const room = engine.releases[next] - engine.releases[last] - SWING;
    const haul = Math.min(RELOAD, room * 0.6);
    const start = engine.releases[next] - SWING - 0.3 - haul;
    if (time >= start) {
      const u = Math.min(1, (time - start) / haul);
      const ease = u * u * (3 - 2 * u);
      return { lean: AT_REST + (COCKED - AT_REST) * ease, sling: hang, loaded: u >= 1 ? next : -1, swing: 0 };
    }
  }
  if (last < 0) return { lean: COCKED, sling: hang, loaded: -1, swing: 0 };
  // Just after a throw: the arm runs on, comes back and settles, the empty sling flails, the counterweight swings.
  const since = time - engine.releases[last];
  const fade = Math.exp(-1.7 * since);
  return {
    lean: AT_REST + (LET_GO - AT_REST) * fade + 0.52 * fade * Math.sin(5.2 * since),
    sling: hang + 1.4 * Math.exp(-1.4 * since) * Math.cos(6 * since),
    loaded: -1,
    swing: 0.45 * Math.exp(-1.1 * since) * Math.sin(6.5 * since),
  };
}

/** The mound an engine stands on, its palisade, and the banner of those who serve it. */
function mound(ctx: Ctx, cam: Camera, scene: Scene, engine: Engine, dusk: boolean): void {
  const { theme } = scene.scenery;
  const s = cam.scale;
  const { base } = engine;
  if (engine.onRock) {
    if (!scene.lite) banner(ctx, cam, base.x - base.dir * 2.5, base.y, tint(THEIRS, dusk), scene, 4.1);
    return;
  }
  // The ground may slope under it: each foot of the mound comes down to the ground it finds.
  const left = Math.min(base.y, scene.scenery.groundAt(base.x - 4.6));
  const right = Math.min(base.y, scene.scenery.groundAt(base.x + 4.6));
  const ground = Math.min(left, right, engine.ground);
  if (base.y - ground > 0.4) {
    ctx.beginPath();
    ctx.moveTo(cam.sx(base.x - 4.6), cam.sy(left));
    ctx.quadraticCurveTo(cam.sx(base.x - 3.9), cam.sy(base.y), cam.sx(base.x - 2.9), cam.sy(base.y));
    ctx.lineTo(cam.sx(base.x + 2.9), cam.sy(base.y));
    ctx.quadraticCurveTo(cam.sx(base.x + 3.9), cam.sy(base.y), cam.sx(base.x + 4.6), cam.sy(right));
    ctx.closePath();
    const soil = ctx.createLinearGradient(0, cam.sy(base.y), 0, cam.sy(ground));
    soil.addColorStop(0, mixHex(theme.soilTop, theme.turf, 0.25));
    soil.addColorStop(1, theme.soilBottom);
    ctx.fillStyle = soil;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = theme.turfDark;
    ctx.lineWidth = s * 0.34;
    ctx.stroke();
    ctx.strokeStyle = theme.turf;
    ctx.lineWidth = s * 0.2;
    ctx.stroke();
  }
  if (scene.lite) return;
  // Sharpened stakes at the foot of the mound, pointing at the castle.
  const dir = base.dir;
  for (let i = 0; i < 4; i++) {
    const x = base.x + dir * (3.5 + i * 0.42);
    const under = (dir > 0 ? right : left);
    const foot = under + Math.max(0, (base.y - under) * (1 - (i + 0.6) / 3.2)) * 0.5;
    ctx.strokeStyle = tint(i % 2 ? WOOD : WOOD_DARK, dusk);
    ctx.lineWidth = s * 0.16;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(cam.sx(x), cam.sy(foot));
    ctx.lineTo(cam.sx(x + dir * 0.55), cam.sy(foot + 1.25));
    ctx.stroke();
  }
  banner(ctx, cam, base.x - dir * 2.5, base.y, tint(THEIRS, dusk), scene, 4.1);
}

function trebuchet(ctx: Ctx, cam: Camera, engine: Engine, time: number | null, dusk: boolean): void {
  const s = cam.scale;
  const { base } = engine;
  const dir = base.dir;
  const X = (x: number) => cam.sx(base.x + dir * x);
  const Y = (y: number) => cam.sy(base.y + y);
  const beam = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
    ctx.strokeStyle = tint(color, dusk);
    ctx.lineWidth = Math.max(1.5, width * s);
    ctx.beginPath();
    ctx.moveTo(X(x1), Y(y1));
    ctx.lineTo(X(x2), Y(y2));
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const now = stance(engine, time);
  const sin = Math.sin(now.lean);
  const cos = Math.cos(now.lean);
  const tipX = PIVOT.x + ARM * sin;
  const tipY = PIVOT.y + ARM * cos;
  const heelX = PIVOT.x - ARM_SHORT * sin;
  const heelY = PIVOT.y - ARM_SHORT * cos;

  // The far trestle, then the sled the engine stands on.
  beam(-0.7, 0.3, PIVOT.x, PIVOT.y, 0.2, WOOD_DARK);
  beam(1.5, 0.3, PIVOT.x, PIVOT.y, 0.2, WOOD_DARK);
  beam(-2.5, 0.16, 2.3, 0.16, 0.3, WOOD);
  beam(-2.5, 0.16, -2.5, 0.75, 0.2, WOOD);
  // The winch at the back, with its rope to the arm while it is held down.
  ctx.fillStyle = tint(WOOD_LIGHT, dusk);
  ctx.strokeStyle = tint(WOOD_DARK, dusk);
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath();
  ctx.arc(X(-2.05), Y(0.62), 0.3 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (now.lean < -0.9) {
    ctx.strokeStyle = tint(ROPE, dusk);
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(X(-2.05), Y(0.9));
    ctx.lineTo(X(tipX), Y(tipY));
    ctx.stroke();
  }

  // The counterweight: a box of stones hung from the short end, which swings as it likes.
  const boxX = heelX + Math.sin(now.swing) * 0.75;
  const boxY = heelY - Math.cos(now.swing) * 0.75;
  beam(heelX, heelY, boxX, boxY, 0.1, IRON);
  ctx.save();
  ctx.translate(X(boxX), Y(boxY));
  ctx.rotate(-dir * now.swing);
  ctx.fillStyle = tint(WOOD, dusk);
  ctx.strokeStyle = tint(WOOD_DARK, dusk);
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.beginPath();
  ctx.rect(-0.55 * s, -0.1 * s, 1.1 * s, 0.95 * s);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.55 * s, 0.2 * s);
  ctx.lineTo(0.55 * s, 0.2 * s);
  ctx.moveTo(-0.55 * s, 0.52 * s);
  ctx.lineTo(0.55 * s, 0.52 * s);
  ctx.stroke();
  ctx.restore();

  // The arm, thicker at the heel, and the sling at its tip.
  beam(heelX, heelY, PIVOT.x, PIVOT.y, 0.3, WOOD_LIGHT);
  beam(PIVOT.x, PIVOT.y, tipX, tipY, 0.2, WOOD_LIGHT);
  const pouchX = tipX + SLING_LENGTH * Math.cos(now.sling);
  const pouchY = tipY + SLING_LENGTH * Math.sin(now.sling);
  ctx.strokeStyle = tint(ROPE, dusk);
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(X(tipX), Y(tipY));
  ctx.lineTo(X(pouchX), Y(pouchY));
  ctx.stroke();
  if (now.loaded >= 0) {
    const r = engine.radii[now.loaded];
    drawBoulder(ctx, X(pouchX), Y(pouchY), r * s, dir * now.sling * 0.4, engine.shapes[now.loaded]);
  } else {
    ctx.fillStyle = tint(WOOD_DARK, dusk);
    ctx.beginPath();
    ctx.arc(X(pouchX), Y(pouchY), 0.13 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // The near trestle and the axle, in front of the arm.
  beam(-1.0, 0.3, PIVOT.x, PIVOT.y, 0.24, WOOD);
  beam(1.8, 0.3, PIVOT.x, PIVOT.y, 0.24, WOOD);
  beam(-0.35, 1.9, 1.15, 1.9, 0.16, WOOD);
  ctx.fillStyle = tint(IRON, dusk);
  ctx.beginPath();
  ctx.arc(X(PIVOT.x), Y(PIVOT.y), 0.17 * s, 0, Math.PI * 2);
  ctx.fill();
}

/** The keep and a round tower, seen over the curtain wall. */
function keep(ctx: Ctx, cam: Camera, scene: Scene, castle: CastlePlan, stone: Stone): void {
  if (castle.edge === null) return;
  const { scenery } = scene;
  const sky = scenery.theme.skyBottom;
  const far: Stone = { ...stone, top: mixHex(stone.top, sky, 0.3), bottom: mixHex(stone.bottom, sky, 0.3), joint: 'rgba(0, 0, 0, 0)', copingEdge: mixHex(stone.copingEdge, sky, 0.35) };
  const roof = (x1: number, x2: number, y: number, height: number) => {
    ctx.beginPath();
    ctx.moveTo(cam.sx(x1 - 0.35), cam.sy(y));
    ctx.lineTo(cam.sx((x1 + x2) / 2), cam.sy(y + height));
    ctx.lineTo(cam.sx(x2 + 0.35), cam.sy(y));
    ctx.closePath();
    ctx.fillStyle = mixHex(castle.dusk ? '#3a3553' : '#5c6478', sky, 0.25);
    ctx.fill();
  };
  const x0 = castle.edge + 15;
  const ground = scenery.groundAt(x0);
  if (cam.sx(x0 - 2) < cam.width) {
    wall(ctx, cam, () => ground, x0, x0 + 7, ground + 14, far, false);
    battlements(ctx, cam, x0, x0 + 7, ground + 14, far);
    roof(x0 + 1.2, x0 + 5.8, ground + 14.3, 3.2);
    if (!scene.lite) banner(ctx, cam, x0 + 3.5, ground + 17.4, tint(OURS, castle.dusk), scene, 0.6);
  }
  if (cam.sx(x0 + 14) < cam.width) {
    wall(ctx, cam, () => ground, x0 + 16, x0 + 20.5, ground + 11.5, far, false);
    roof(x0 + 16, x0 + 20.5, ground + 11.5, 3.6);
  }
}

let haloPicture: HTMLCanvasElement | null = null;

/** The glow of a torch, painted once: the same soft disc is laid over each of them. */
function halo(): HTMLCanvasElement | null {
  if (haloPicture || typeof document === 'undefined') return haloPicture;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const glow = c.createRadialGradient(96, 96, 0, 96, 96, 96);
  glow.addColorStop(0, 'rgba(255, 196, 110, 0.55)');
  glow.addColorStop(0.25, 'rgba(255, 170, 90, 0.18)');
  glow.addColorStop(1, 'rgba(255, 150, 70, 0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, 192, 192);
  haloPicture = canvas;
  return canvas;
}

export const castleDecor: ThemeDecor = {
  release() {
    dropStills();
    stillsOf = '';
  },

  // The torches and the archway of the gate are what one looks at on these walls: no label over them.
  keepClear(scene) {
    const castle = plan(scene);
    const boxes = castle.torches.map((t) => ({ x1: t.x - 0.45, x2: t.x + 0.45, y1: t.y - 0.35, y2: t.y + 1.1 }));
    for (const t of castle.front) {
      if (t.arch <= 0) continue;
      const mid = (t.x1 + t.x2) / 2;
      const ground = scene.scenery.groundAt(mid);
      // The arch springs 2.7 m above the ground (see the gate, below).
      boxes.push({ x1: mid - t.arch / 2, x2: mid + t.arch / 2, y1: ground, y2: ground + 2.7 + t.arch / 2 });
    }
    return boxes;
  },

  far(ctx, cam, scene) {
    const castle = plan(scene);
    keep(ctx, cam, scene, castle, scene.scenery.theme.masonry ?? MASONRY);
  },

  behind(ctx, cam, scene) {
    const castle = plan(scene);
    const stone = scene.scenery.theme.masonry ?? MASONRY;
    const { dusk } = castle;
    const ground = (x: number) => scene.scenery.groundAt(x);
    if (!scene.lite) keepStills(`${scene.level.id}/${scene.level.theme}`, cam.scale, ctx.getTransform().a || 1);
    // The curtain wall from tower to tower, then the towers in front of it.
    for (let i = 0; i + 1 < castle.front.length; i++) {
      const a = castle.front[i];
      const b = castle.front[i + 1];
      if (cam.sx(a.x2) > cam.width || cam.sx(b.x1) < 0) continue;
      const top = ground((a.x2 + b.x1) / 2) + 5.6;
      const curtain = (c: Ctx, view: Camera) => {
        wall(c, view, ground, a.x2 - 0.1, b.x1 + 0.1, top, stone, !scene.lite);
        battlements(c, view, a.x2 + 0.3, b.x1 - 0.3, top, stone);
      };
      if (scene.lite) curtain(ctx, cam);
      else still(ctx, cam, `curtain${i}`, a.x2 - 0.3, b.x1 + 0.3, Math.min(ground(a.x2), ground(b.x1)) - 0.2, top + 0.8, curtain);
    }
    castle.front.forEach((t, i) => tower(ctx, cam, scene, t, stone, dusk, i));
    castle.towers.forEach((t, i) => tower(ctx, cam, scene, t, stone, dusk, i + 5));
    for (const p of castle.piers) pier(ctx, cam, scene, p, stone, dusk);
    if (!scene.lite) for (const at of castle.torches) torch(ctx, cam, at, scene.time, dusk);
    const time = scene.world ? scene.world.time : null;
    for (const engine of castle.engines) {
      mound(ctx, cam, scene, engine, dusk);
      trebuchet(ctx, cam, engine, time, dusk);
    }
  },

  lamps(scene) {
    const castle = plan(scene);
    if (!castle.dusk) return [];
    return (castle.torchLights ??= castle.torches.map((t) => ({ x: t.x, y: t.y + 0.35, reach: 6.5, power: 0.8 })));
  },

  lights(ctx, cam, scene) {
    const castle = plan(scene);
    if (!castle.dusk || scene.lite) return;
    const s = cam.scale;
    const glow = halo();
    if (!glow) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const t of castle.torches) {
      const x = cam.sx(t.x);
      if (x < -7 * s || x > cam.width + 7 * s) continue;
      const y = cam.sy(t.y + 0.35);
      ctx.globalAlpha = 0.9 + 0.1 * Math.sin(scene.time * 8.3 + t.x * 2.1) * Math.sin(scene.time * 5.1 + t.y);
      ctx.drawImage(glow, x - 5 * s, y - 5 * s, 10 * s, 10 * s);
    }
    ctx.restore();
  },
};
