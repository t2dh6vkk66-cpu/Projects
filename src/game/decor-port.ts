import { finishBackX, finishX } from '../data/level-types';
import type { Vec2 } from '../sim/types';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import type { Light } from './lighting';
import { EYE, farScale, seaRise } from './port-view';
import { Terrain } from '../sim/terrain';
import { hashString, mixHex, seeded } from './scenery';
import { THEMES } from './themes';

type Ctx = CanvasRenderingContext2D;

/**
 * The harbour: the sea beyond the line of the bridge, up to its horizon, with a breakwater and
 * its lighthouse, the cranes of the far docks and a ship at anchor; on the quays, bollards, lamp
 * posts, crates and containers, a crane; gulls over the water. At dusk the lamps are lit, the
 * buoys flash and the lighthouse turns.
 *
 * Everything is placed from the site itself: a quay is any stretch of dressed stone wide enough
 * to stand on, and nothing is put where a vehicle waits, where a flag stands, or on the stretch
 * of the site that moves.
 */

/** A stretch of dressed stone by the water, from one edge of its top to the other. */
interface Quay {
  x1: number;
  x2: number;
  y: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** A shipping container (ribbed steel) rather than a wooden crate. */
  steel: boolean;
}

interface Crane {
  x: number;
  y: number;
  /** Which way its jib leans: +1 to the right. */
  dir: 1 | -1;
  /** A number from 0 to 1 that sets it apart from the others: its jib's rake, the time of its light. */
  seed: number;
}

interface Gull {
  /** Centre of its round: its abscissa on the site, and metres above the water. */
  x: number;
  high: number;
  wide: number;
  tall: number;
  pace: number;
  phase: number;
}

interface HarbourPlan {
  dusk: boolean;
  quays: Quay[];
  bollards: Vec2[];
  lamps: Vec2[];
  boxes: Box[];
  cranes: Crane[];
  /** A shed on the quay: its left foot, its width and its height to the eaves. */
  sheds: { x: number; y: number; w: number; h: number; doors: number }[];
  gulls: Gull[];
  /** Gulls standing on bollards: which bollard, and which way they face. */
  perched: { at: number; dir: 1 | -1 }[];
  /**
   * Where things stand on the horizon, as abscissas of the site: each straight behind a stretch
   * of open water, clear of the channels the boats come up. Null for what has found no place.
   */
  lighthouse: number | null;
  /** Which way the breakwater runs off from its lighthouse. */
  mole: 1 | -1;
  docks: number | null;
  ship: number | null;
  /** Towers standing on the piers: where an anchor hangs well above a pier, there is a tower to carry it. The road runs through its arch. */
  towers: { x: number; base: number; top: number; width: number }[];
  /** Dry pits cut into the stone, open at the top: the chamber a counterweight comes down into. */
  pits: { x1: number; x2: number; floor: number; rim: number }[];
  /** Blocks of masonry set in the paving, where an anchor stands in the middle of a quay; one that stands alone is a mooring ring. */
  pads: { x: number; y: number; ring: boolean }[];
  lampLights?: Light[];
}

const CONTAINERS = ['#b5482f', '#2f6fa8', '#d9a13a', '#4d8a5a', '#8a8f99', '#c9552e', '#3a7f8c'];
const CRATES = ['#c89a5e', '#b98a50', '#d2a870'];
const IRON = '#2b303b';
const NIGHT = '#1b1f45';
const LAMP_HEIGHT = 5.2;
/** A dockside crane is drawn three quarters the size of a real one: it is scenery, and must not stand taller than the site. */
const CRANE_SIZE = 0.75;

const plans = new Map<string, HarbourPlan>();

function plan(scene: Scene): HarbourPlan {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;
  const rnd = seeded(hashString(level.id + '/port'));
  const dusk = THEMES[level.theme].stars;

  const quays: Quay[] = [];
  level.terrain.forEach((poly, i) => {
    if (level.groundStyles?.[i] !== 'masonry') return;
    let top = -Infinity;
    for (const p of poly) top = Math.max(top, p.y);
    let x1 = Infinity;
    let x2 = -Infinity;
    for (const p of poly) {
      if (p.y < top - 0.01) continue;
      x1 = Math.min(x1, p.x);
      x2 = Math.max(x2, p.x);
    }
    if (x2 - x1 >= 1) quays.push({ x1, x2, y: top });
  });

  // Where nothing may stand: around what the player builds from, where vehicles wait and where they are bound, on the stretch that moves.
  const taken: [number, number][] = [];
  for (const a of level.anchors) taken.push([a.x - 3, a.x + 3]);
  for (const v of level.vehicles) taken.push([v.x - 4.2, v.x + 4.2]);
  taken.push([finishX(level) - 1.2, finishX(level) + 2.6]);
  const back = finishBackX(level);
  if (back !== null) taken.push([back - 2.6, back + 1.2]);
  for (const m of level.movers ?? []) taken.push([m.x1 - 0.5, m.x2 + 0.5]);
  const free = (x1: number, x2: number) => !taken.some(([a, b]) => x2 > a && x1 < b);
  const take = (x1: number, x2: number) => taken.push([x1, x2]);
  const left = level.view.minX - 6;
  const right = level.view.maxX + 6;

  const bollards: Vec2[] = [];
  const lamps: Vec2[] = [];
  const boxes: Box[] = [];
  const cranes: Crane[] = [];
  const sheds: HarbourPlan['sheds'] = [];
  for (const q of quays) {
    const a = Math.max(q.x1, left);
    const b = Math.min(q.x2, right);
    const wide = b - a;
    if (wide < 3) continue;
    const wet = (x: number) => !!level.water && scenery.groundAt(x) < level.water.level;
    // A bollard near each edge that gives on the water, then one every few metres.
    for (const [edge, way] of [
      [q.x1, 1],
      [q.x2, -1],
    ] as [number, 1 | -1][]) {
      if (edge < left || edge > right || !wet(edge - way * 0.6)) continue;
      const x = edge + way * 1.1;
      if (wide >= 5) {
        bollards.push({ x, y: q.y });
        take(x - 0.5, x + 0.5);
      }
    }
    if (wide < 8) continue;
    // A crane on a quay with room for one, away from the bridgeheads.
    if (wide >= 16) {
      for (let tries = 0; tries < 8 && !cranes.some((c) => c.x > a && c.x < b); tries++) {
        const x = a + 5 + rnd() * (wide - 10);
        if (!free(x - 3.6, x + 3.6)) continue;
        // Its jib leans towards the nearest water.
        const dir: 1 | -1 = x - q.x1 < q.x2 - x ? -1 : 1;
        cranes.push({ x, y: q.y, dir: q.x2 > right ? -1 : q.x1 < left ? 1 : dir, seed: rnd() });
        take(x - 3.6, x + 3.6);
      }
    }
    // A shed on a long quay that runs off the site.
    if (wide >= 30 && (q.x2 > right || q.x1 < left)) {
      const w = 11 + Math.floor(rnd() * 4);
      for (let tries = 0; tries < 6; tries++) {
        const x = a + 2 + rnd() * (wide - w - 4);
        if (!free(x - 0.5, x + w + 0.5)) continue;
        sheds.push({ x, y: q.y, w, h: 4.2 + rnd() * 0.8, doors: 2 + Math.floor(rnd() * 2) });
        take(x - 0.5, x + w + 0.5);
        break;
      }
    }
    // Lamp posts, evenly, wherever one finds a place.
    for (let x = a + 3.5; x < b - 2; x += 13) {
      for (const shift of [0, 2, -2, 4, -4]) {
        if (!free(x + shift - 0.6, x + shift + 0.6)) continue;
        lamps.push({ x: x + shift, y: q.y });
        take(x + shift - 0.6, x + shift + 0.6);
        break;
      }
    }
    // Crates and containers, in a few heaps.
    const heaps = Math.max(1, Math.round(wide / 16));
    for (let h = 0; h < heaps; h++) {
      for (let tries = 0; tries < 8; tries++) {
        const steel = wide >= 14 && rnd() < 0.6;
        const unit = steel ? 6 : 1.3 + rnd() * 0.5;
        const count = steel ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3);
        const span = steel ? unit : count * unit + 0.4;
        const x = a + 1.5 + rnd() * Math.max(0.1, wide - span - 3);
        if (!free(x - 0.4, x + span + 0.4)) continue;
        take(x - 0.4, x + span + 0.4);
        if (steel) {
          for (let k = 0; k < count; k++) boxes.push({ x: x + (k === 1 ? 0.5 * (rnd() - 0.3) : 0), y: q.y + k * 2.6, w: 6, h: 2.6, color: CONTAINERS[Math.floor(rnd() * CONTAINERS.length)], steel: true });
        } else {
          for (let k = 0; k < count; k++) boxes.push({ x: x + k * unit, y: q.y, w: unit - 0.12, h: unit - 0.12, color: CRATES[Math.floor(rnd() * CRATES.length)], steel: false });
          if (count >= 3) boxes.push({ x: x + unit * 0.55, y: q.y + unit - 0.12, w: unit - 0.12, h: unit - 0.12, color: CRATES[Math.floor(rnd() * CRATES.length)], steel: false });
        }
        break;
      }
    }
  }

  // Gulls wheel over the quays and the open water, not over the channels: a boat's mast is no place for a white speck.
  const gulls: Gull[] = [];
  const lanes = (level.boats ?? []).map((b) => b.x);
  for (let tries = 0; tries < 40 && gulls.length < 5; tries++) {
    const wide = 4 + rnd() * 7;
    const x = level.view.minX + rnd() * (level.view.maxX - level.view.minX);
    if (lanes.some((l) => Math.abs(l - x) < wide + 6)) continue;
    gulls.push({ x, high: 9 + rnd() * 9, wide, tall: 1.2 + rnd() * 2.4, pace: 0.16 + rnd() * 0.14, phase: rnd() * 6.3 });
  }
  const perched: HarbourPlan['perched'] = [];
  bollards.forEach((_, at) => {
    if (rnd() < 0.45) perched.push({ at, dir: rnd() < 0.5 ? 1 : -1 });
  });
  // Open water, seen from the site: where the ground lies under the surface, less the channels the boats come up.
  const open: [number, number][] = [];
  if (level.water) {
    const lanes = (level.boats ?? []).map((b) => b.x);
    let start: number | null = null;
    for (let x = left; x <= right + 0.5; x += 0.5) {
      const clear = x <= right && scenery.groundAt(x) < level.water.level - 0.3 && !lanes.some((l) => Math.abs(l - x) < 7.5);
      if (clear && start === null) start = x;
      else if (!clear && start !== null) {
        if (x - 0.5 - start >= 3) open.push([start, x - 0.5]);
        start = null;
      }
    }
  }
  open.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  const mid = (gap: [number, number] | undefined) => (gap ? 0.5 * (gap[0] + gap[1]) : null);
  const lighthouse = mid(open[0]);
  // A pit: the stone goes straight down, runs level, and comes straight up again, above the water.
  const pits: HarbourPlan['pits'] = [];
  const dry = level.water ? level.water.level + (level.water.waveAmp ?? 0) : -Infinity;
  level.terrain.forEach((poly, i) => {
    if (level.groundStyles?.[i] !== 'masonry') return;
    for (let k = 0; k < poly.length; k++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((o) => poly[(k + o) % poly.length]);
      if (a.x === b.x && c.x === d.x && b.y === c.y && b.y < a.y && c.y < d.y && c.x > b.x && b.y > dry) pits.push({ x1: b.x, x2: c.x, floor: b.y, rim: Math.min(a.y, d.y) });
    }
  });
  // A tower for the anchors that hang five metres or more above a quay, those within three metres of
  // one another on the same tower: as wide as the quay allows, six metres at most.
  const towers: HarbourPlan['towers'] = [];
  const ground = new Terrain(level.terrain);
  const sea = level.water ? level.water.level : -Infinity;
  const high = level.anchors.filter((a) => ground.groundY(a.x) > sea && a.y >= ground.groundY(a.x) + 5).sort((a, b) => a.x - b.x);
  for (let i = 0; i < high.length; ) {
    let j = i;
    while (j + 1 < high.length && high[j + 1].x - high[j].x <= 3) j++;
    const x = 0.5 * (high[i].x + high[j].x);
    const base = ground.groundY(x);
    // As far as the ground is level on either side of it.
    let room = 0;
    while (room < 3 && Math.abs(ground.groundY(x - room - 0.5) - base) < 0.05 && Math.abs(ground.groundY(x + room + 0.5) - base) < 0.05) room += 0.5;
    const top = Math.max(...high.slice(i, j + 1).map((a) => a.y));
    if (room >= 1.5) towers.push({ x, base, top, width: 2 * room });
    i = j + 1;
  }
  // An anchor that stands on level ground, with ground on either side of it: a block set in the paving for what is
  // built there to stand on. Two of them side by side are the feet of one thing; one on its own is a ring to moor to.
  const pads: HarbourPlan['pads'] = [];
  for (const a of level.anchors) {
    if ([-1.2, 0, 1.2].every((dx) => Math.abs(ground.groundY(a.x + dx) - a.y) < 0.05)) pads.push({ x: a.x, y: a.y, ring: false });
  }
  for (const p of pads) p.ring = !pads.some((o) => o !== p && o.y === p.y && Math.abs(o.x - p.x) <= 4.5);
  const made: HarbourPlan = {
    dusk,
    towers,
    pits,
    pads,
    quays,
    bollards,
    lamps,
    boxes,
    cranes,
    sheds,
    gulls,
    perched,
    lighthouse,
    mole: lighthouse !== null && lighthouse > 0.5 * (level.view.minX + level.view.maxX) ? 1 : -1,
    // The gantries of the far docks stand off the middle of their quay: it is they that are put in the gap.
    docks: open[1] ? mid(open[1])! - 9.8 : null,
    ship: mid(open[2]),
  };
  plans.set(level.id, made);
  return made;
}

const shade = (color: string, dusk: boolean, amount = 0.5): string => (dusk ? mixHex(color, NIGHT, amount) : color);

// ───────────────────────────── Beyond the bridge ─────────────────────────────

function drawSea(ctx: Ctx, cam: Camera, scene: Scene, p: HarbourPlan): void {
  const water = scene.level.water;
  if (!water) return;
  const w = cam.width;
  const horizon = cam.sy(water.level + EYE);
  const foot = cam.sy(water.level - (water.waveAmp ?? 0) - 0.6);
  if (horizon > cam.height || foot < 0) return;
  // The sea is darker than the sky it meets: the horizon is a line, not a haze.
  const near = p.dusk ? '#4d62a6' : '#46a3b9';
  const far = p.dusk ? '#6d6aa8' : '#6cb6c8';
  const sea = ctx.createLinearGradient(0, horizon, 0, foot);
  sea.addColorStop(0, far);
  sea.addColorStop(1, near);
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, foot - horizon);
  ctx.fillStyle = p.dusk ? 'rgba(255, 214, 180, 0.4)' : 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(0, horizon - Math.max(1, cam.scale * 0.04), w, Math.max(1, cam.scale * 0.04));
  if (scene.lite) return;
  // The swell, in rows that crowd together towards the horizon as the sea runs away from the viewer: each a line of
  // short strokes of light that come and go, brightest under the sun.
  const sun = scene.scenery.sunOnScreen(cam);
  const left = cam.wx(0);
  ctx.strokeStyle = p.dusk ? 'rgba(255, 206, 170, 0.9)' : 'rgba(255, 255, 255, 0.9)';
  ctx.lineCap = 'round';
  let row = 0;
  for (let d = 2.2; d < 260; d *= 1.5, row++) {
    const k = farScale(d);
    const y = cam.sy(water.level + seaRise(d));
    if (y > cam.height + 2) continue;
    const pitch = 7.5 * k + 1.1;
    const len = (0.55 + 1.5 * k) * cam.scale * 0.5;
    ctx.lineWidth = Math.max(1, cam.scale * 0.075 * k);
    const drift = scene.time * (0.25 + 0.5 * k) + row * 2.7;
    const start = Math.floor((left - drift) / pitch) - 1;
    const count = Math.ceil(w / (pitch * cam.scale)) + 3;
    for (const tone of SEA_TONES) tone.n = 0;
    for (let i = 0; i < count; i++) {
      const n = start + i;
      const seed = Math.sin(n * 12.9898 + row * 78.233) * 43758.5453;
      const r = seed - Math.floor(seed);
      const x = cam.sx(n * pitch + drift + (r - 0.5) * pitch * 0.7);
      const glow = 0.5 + 0.5 * Math.sin(scene.time * (0.8 + r) + n * 1.7 + row);
      const nearSun = Math.max(0, 1 - Math.abs(x - sun.x) / (w * 0.2)) * sun.strength;
      const alpha = (0.1 + 0.34 * glow) * (0.45 + 0.55 * k) + 0.45 * nearSun * glow;
      if (alpha < 0.06 || r < 0.22) continue;
      const tone = SEA_TONES[Math.min(SEA_TONES.length - 1, Math.floor(Math.min(1, alpha) * SEA_TONES.length))];
      if (tone.n >= tone.at.length) continue;
      tone.at[tone.n++] = x - len * (0.5 + r);
      tone.at[tone.n++] = x + len * (0.5 + r);
    }
    // Hundreds of strokes to a picture: drawn a strength at a time, each row is a dozen paths instead of one for each stroke.
    SEA_TONES.forEach((tone, i) => {
      if (tone.n === 0) return;
      ctx.globalAlpha = (i + 0.5) / SEA_TONES.length;
      ctx.beginPath();
      for (let j = 0; j < tone.n; j += 2) {
        ctx.moveTo(tone.at[j], y);
        ctx.lineTo(tone.at[j + 1], y);
      }
      ctx.stroke();
    });
  }
  ctx.globalAlpha = 1;
}

/** The strokes of a row of swell, sorted by how bright they are: the two ends of each, on the screen. */
const SEA_TONES = Array.from({ length: 12 }, () => ({ n: 0, at: new Float32Array(1024) }));

/** The back wall of a pit: stone in the shade, darker towards the bottom, with the damp of its floor. */
function drawPit(ctx: Ctx, cam: Camera, pit: HarbourPlan['pits'][number], dusk: boolean): void {
  const x1 = cam.sx(pit.x1) - 1;
  const x2 = cam.sx(pit.x2) + 1;
  if (x2 < 0 || x1 > cam.width) return;
  const top = cam.sy(pit.rim);
  const bottom = cam.sy(pit.floor) + 1;
  const s = cam.scale;
  const wall = ctx.createLinearGradient(0, top, 0, bottom);
  wall.addColorStop(0, shade('#6f6a6c', dusk, 0.6));
  wall.addColorStop(0.35, shade('#55525a', dusk, 0.6));
  wall.addColorStop(1, shade('#33323d', dusk, 0.6));
  ctx.fillStyle = wall;
  ctx.fillRect(x1, top, x2 - x1, bottom - top);
  // Courses of stone, a metre high, their joints staggered.
  ctx.strokeStyle = dusk ? 'rgba(10, 12, 30, 0.35)' : 'rgba(20, 20, 30, 0.28)';
  ctx.lineWidth = Math.max(1, 0.035 * s);
  ctx.beginPath();
  let row = 0;
  for (let y = pit.rim - 1; y > pit.floor + 0.2; y -= 1, row++) {
    ctx.moveTo(x1, cam.sy(y));
    ctx.lineTo(x2, cam.sy(y));
    for (let x = pit.x1 + (row % 2 ? 1.6 : 0.8); x < pit.x2 - 0.2; x += 1.6) {
      ctx.moveTo(cam.sx(x), cam.sy(y));
      ctx.lineTo(cam.sx(x), cam.sy(Math.max(pit.floor, y - 1)));
    }
  }
  ctx.stroke();
  // The shade of each side wall, and of the rim.
  const depth = Math.min(1.2, 0.25 * (pit.x2 - pit.x1)) * s;
  for (const [from, to] of [
    [x1, x1 + depth],
    [x2, x2 - depth],
  ]) {
    const side = ctx.createLinearGradient(from, 0, to, 0);
    side.addColorStop(0, 'rgba(12, 12, 24, 0.45)');
    side.addColorStop(1, 'rgba(12, 12, 24, 0)');
    ctx.fillStyle = side;
    ctx.fillRect(Math.min(from, to), top, depth, bottom - top);
  }
  const damp = ctx.createLinearGradient(0, bottom - 0.9 * s, 0, bottom);
  damp.addColorStop(0, 'rgba(10, 14, 24, 0)');
  damp.addColorStop(1, 'rgba(10, 14, 24, 0.5)');
  ctx.fillStyle = damp;
  ctx.fillRect(x1, bottom - 0.9 * s, x2 - x1, 0.9 * s);
}

/** What stands on the horizon: the breakwater and its lighthouse, the cranes of the far docks, a ship at anchor. */
function drawHorizon(ctx: Ctx, cam: Camera, scene: Scene, p: HarbourPlan): void {
  const water = scene.level.water;
  if (!water) return;
  const theme = THEMES[scene.level.theme];
  const s = cam.scale;
  const horizon = cam.sy(water.level + EYE);
  if (horizon > cam.height + 20) return;
  const stone = mixHex(p.dusk ? '#4a4a72' : '#8fa3ad', theme.skyBottom, 0.3);
  const dark = mixHex(p.dusk ? '#34345a' : '#6f8792', theme.skyBottom, 0.25);

  // The far docks: a low quay, sheds, and the gantries that unload the ships.
  const dx = p.docks === null ? -1e6 : cam.sx(p.docks);
  ctx.fillStyle = dark;
  ctx.fillRect(dx - 13 * s, horizon - 0.32 * s, 26 * s, 0.34 * s);
  for (let i = 0; i < 4; i++) {
    const x = dx - 9 * s + i * 4.1 * s;
    ctx.fillRect(x, horizon - 1.0 * s, 3.2 * s, 0.7 * s);
    ctx.beginPath();
    ctx.moveTo(x - 0.1 * s, horizon - 1.0 * s);
    ctx.lineTo(x + 1.6 * s, horizon - 1.35 * s);
    ctx.lineTo(x + 3.3 * s, horizon - 1.0 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const x = dx + 7.5 * s + i * 2.3 * s;
    ctx.beginPath();
    // Two legs, a beam that reaches out over the water, the stays that hold it.
    ctx.moveTo(x - 0.5 * s, horizon - 0.3 * s);
    ctx.lineTo(x - 0.35 * s, horizon - 2.5 * s);
    ctx.moveTo(x + 0.5 * s, horizon - 0.3 * s);
    ctx.lineTo(x + 0.35 * s, horizon - 2.5 * s);
    ctx.moveTo(x - 1.5 * s, horizon - 2.5 * s);
    ctx.lineTo(x + 1.0 * s, horizon - 2.5 * s);
    ctx.moveTo(x - 1.5 * s, horizon - 2.5 * s);
    ctx.lineTo(x, horizon - 3.3 * s);
    ctx.lineTo(x + 1.0 * s, horizon - 2.5 * s);
    ctx.moveTo(x, horizon - 3.3 * s);
    ctx.lineTo(x, horizon - 2.5 * s);
    ctx.stroke();
  }

  // A cargo ship at anchor off the harbour, hull down in the haze.
  const bx = p.ship === null ? -1e6 : cam.sx(p.ship);
  ctx.fillStyle = mixHex(p.dusk ? '#3d3d66' : '#7d939e', theme.skyBottom, 0.45);
  ctx.beginPath();
  ctx.moveTo(bx - 4.6 * s, horizon - 0.55 * s);
  ctx.lineTo(bx + 4.4 * s, horizon - 0.55 * s);
  ctx.lineTo(bx + 5.1 * s, horizon - 0.95 * s);
  ctx.lineTo(bx + 4.9 * s, horizon);
  ctx.lineTo(bx - 4.4 * s, horizon);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(bx - 4.1 * s, horizon - 1.55 * s, 1.5 * s, 1.0 * s);
  ctx.fillRect(bx - 3.6 * s, horizon - 2.0 * s, 0.5 * s, 0.5 * s);
  for (let i = 0; i < 4; i++) ctx.fillRect(bx - 2.1 * s + i * 1.55 * s, horizon - (i % 2 ? 1.05 : 0.9) * s, 1.4 * s, 0.4 * s);

  // The breakwater: a long mole of rock, and the lighthouse at its head.
  if (p.lighthouse === null) return;
  const lx = cam.sx(p.lighthouse);
  const out = p.mole;
  ctx.fillStyle = stone;
  ctx.beginPath();
  ctx.moveTo(lx - out * 1.4 * s, horizon);
  ctx.lineTo(lx - out * 1.1 * s, horizon - 0.55 * s);
  for (let k = 1; k <= 14; k++) ctx.lineTo(lx + out * k * 3 * s, horizon - (0.42 + 0.14 * Math.sin(k * 2.3)) * s);
  ctx.lineTo(lx + out * 42 * s, horizon);
  ctx.closePath();
  ctx.fill();
  // The tower: white with red bands, a gallery, a lantern under its cap.
  const base = horizon - 0.5 * s;
  const white = mixHex(shade('#f3efe6', p.dusk, 0.35), theme.skyBottom, 0.3);
  const red = mixHex(shade('#c8473d', p.dusk, 0.35), theme.skyBottom, 0.4);
  const tower = (y0: number, y1: number, w0: number, w1: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(lx - w0 * s, base - y0 * s);
    ctx.lineTo(lx + w0 * s, base - y0 * s);
    ctx.lineTo(lx + w1 * s, base - y1 * s);
    ctx.lineTo(lx - w1 * s, base - y1 * s);
    ctx.closePath();
    ctx.fill();
  };
  tower(0, 1.1, 0.46, 0.4, white);
  tower(1.1, 2.0, 0.4, 0.35, red);
  tower(2.0, 3.0, 0.35, 0.3, white);
  tower(3.0, 3.2, 0.44, 0.44, mixHex(shade('#39404c', p.dusk, 0.3), theme.skyBottom, 0.35));
  tower(3.2, 3.75, 0.22, 0.22, p.dusk ? '#ffe9a8' : '#dfe9ee');
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(lx - 0.32 * s, base - 3.75 * s);
  ctx.lineTo(lx + 0.32 * s, base - 3.75 * s);
  ctx.lineTo(lx, base - 4.25 * s);
  ctx.closePath();
  ctx.fill();
}

/** Gulls wheeling over the water: each on a round of its own, gliding, with a few beats of the wings now and then. */
function drawGulls(ctx: Ctx, cam: Camera, scene: Scene, p: HarbourPlan): void {
  if (scene.lite || !scene.level.water) return;
  const s = cam.scale;
  const t = scene.time;
  const level = scene.level.water.level;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const g of p.gulls) {
    const a = t * g.pace * 2 + g.phase;
    const depth = 0.5 + 0.5 * Math.sin(a);
    const x = cam.sx(g.x) + Math.cos(a) * g.wide * s;
    const y = cam.sy(level + g.high + Math.sin(a * 2 + 1) * g.tall);
    if (x < -30 || x > cam.width + 30) continue;
    const span = (0.75 + 0.5 * depth) * Math.max(4, s * 0.62);
    const beat = Math.sin(t * 9 + g.phase * 3) * Math.max(0, Math.sin(t * 0.7 + g.phase)) ** 2;
    const lift = span * (0.22 + 0.5 * beat);
    const way = -Math.sin(a) >= 0 ? 1 : -1;
    ctx.strokeStyle = p.dusk ? 'rgba(226, 214, 230, 0.8)' : 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = Math.max(1.4, span * 0.17);
    ctx.beginPath();
    ctx.moveTo(x - span, y - lift);
    ctx.quadraticCurveTo(x - span * 0.45, y - lift * 0.3 - span * 0.26, x, y);
    ctx.quadraticCurveTo(x + span * 0.45, y - lift * 0.3 - span * 0.26, x + span, y - lift);
    ctx.stroke();
    // Dark tips to the wings, and the body between them.
    ctx.strokeStyle = p.dusk ? 'rgba(40, 36, 70, 0.8)' : 'rgba(70, 78, 92, 0.85)';
    ctx.lineWidth = Math.max(1, span * 0.13);
    ctx.beginPath();
    ctx.moveTo(x - span, y - lift);
    ctx.lineTo(x - span * 0.8, y - lift * 0.86 - span * 0.05);
    ctx.moveTo(x + span, y - lift);
    ctx.lineTo(x + span * 0.8, y - lift * 0.86 - span * 0.05);
    ctx.stroke();
    ctx.fillStyle = p.dusk ? 'rgba(226, 214, 230, 0.85)' : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x + way * span * 0.06, y + span * 0.04, span * 0.24, span * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ───────────────────────────── On the quays ─────────────────────────────

function drawBollard(ctx: Ctx, s: number, x: number, y: number, dusk: boolean): void {
  ctx.fillStyle = shade('#2f343f', dusk, 0.4);
  ctx.beginPath();
  ctx.moveTo(x - 0.2 * s, y);
  ctx.lineTo(x - 0.16 * s, y - 0.42 * s);
  ctx.lineTo(x + 0.16 * s, y - 0.42 * s);
  ctx.lineTo(x + 0.2 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y - 0.46 * s, 0.3 * s, 0.13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.ellipse(x - 0.06 * s, y - 0.5 * s, 0.16 * s, 0.05 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A block of masonry set flush in the paving of a quay, for what is built there to stand on; or, smaller, the plate of a mooring ring and its ring. */
function drawPad(ctx: Ctx, s: number, x: number, y: number, ring: boolean, stone: { top: string; bottom: string; joint: string; coping: string; copingEdge: string } | undefined, dusk: boolean): void {
  const half = (ring ? 0.55 : 0.95) * s;
  const deep = (ring ? 0.3 : 0.7) * s;
  const light = shade(stone?.coping ?? '#f1d9b4', dusk, 0.45);
  const edge = shade(stone?.copingEdge ?? '#a8794f', dusk, 0.45);
  ctx.fillStyle = light;
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1, 0.05 * s);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.rect(x - half, y, 2 * half, deep);
  ctx.fill();
  ctx.stroke();
  if (ring) {
    // An iron ring lying on its plate.
    ctx.strokeStyle = shade(IRON, dusk, 0.3);
    ctx.lineWidth = Math.max(1.5, 0.09 * s);
    ctx.beginPath();
    ctx.ellipse(x, y - 0.1 * s, 0.34 * s, 0.13 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // The joints of its stones: two courses, broken.
    ctx.strokeStyle = stone?.joint ?? 'rgba(84, 42, 20, 0.3)';
    ctx.lineWidth = Math.max(1, 0.035 * s);
    ctx.beginPath();
    ctx.moveTo(x - half, y + deep * 0.5);
    ctx.lineTo(x + half, y + deep * 0.5);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + deep * 0.5);
    ctx.moveTo(x - half * 0.5, y + deep * 0.5);
    ctx.lineTo(x - half * 0.5, y + deep);
    ctx.moveTo(x + half * 0.5, y + deep * 0.5);
    ctx.lineTo(x + half * 0.5, y + deep);
    ctx.stroke();
  }
}

/** A gull standing on something, looking one way: it turns its head now and then. */
function drawPerched(ctx: Ctx, s: number, x: number, y: number, dir: 1 | -1, time: number, dusk: boolean): void {
  const look = Math.sin(time * 0.6 + x) > 0.82 ? -dir : dir;
  ctx.fillStyle = shade('#f6f4ee', dusk, 0.35);
  ctx.beginPath();
  ctx.ellipse(x, y - 0.24 * s, 0.22 * s, 0.13 * s, -dir * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + look * 0.15 * s, y - 0.4 * s, 0.085 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade('#8b939e', dusk, 0.35);
  ctx.beginPath();
  ctx.ellipse(x - dir * 0.07 * s, y - 0.25 * s, 0.17 * s, 0.07 * s, -dir * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e3a72f';
  ctx.beginPath();
  ctx.moveTo(x + look * 0.22 * s, y - 0.42 * s);
  ctx.lineTo(x + look * 0.34 * s, y - 0.38 * s);
  ctx.lineTo(x + look * 0.22 * s, y - 0.36 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e3a72f';
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath();
  ctx.moveTo(x - 0.04 * s, y - 0.12 * s);
  ctx.lineTo(x - 0.04 * s, y);
  ctx.moveTo(x + 0.05 * s, y - 0.12 * s);
  ctx.lineTo(x + 0.05 * s, y);
  ctx.stroke();
}

function drawLamp(ctx: Ctx, s: number, x: number, y: number, dusk: boolean): void {
  const h = LAMP_HEIGHT * s;
  ctx.strokeStyle = shade('#3a404c', dusk, 0.35);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, s * 0.1);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(x - 0.75 * s, y - h);
  ctx.lineTo(x + 0.75 * s, y - h);
  ctx.stroke();
  ctx.fillStyle = shade('#3a404c', dusk, 0.35);
  ctx.fillRect(x - 0.16 * s, y - 0.5 * s, 0.32 * s, 0.5 * s);
  // Two floodlights on the crossarm, each tilted out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade('#4a515e', dusk, 0.3);
    ctx.beginPath();
    ctx.moveTo(x + side * 0.45 * s, y - h - 0.02 * s);
    ctx.lineTo(x + side * 0.95 * s, y - h - 0.02 * s);
    ctx.lineTo(x + side * 0.9 * s, y - h + 0.26 * s);
    ctx.lineTo(x + side * 0.5 * s, y - h + 0.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = dusk ? '#ffe7a6' : '#e8eef2';
    ctx.fillRect(x + side * 0.7 * s - 0.17 * s, y - h + 0.2 * s, 0.34 * s, 0.07 * s);
  }
}

function drawBox(ctx: Ctx, cam: Camera, b: Box, dusk: boolean): void {
  const s = cam.scale;
  const x = cam.sx(b.x);
  const y = cam.sy(b.y + b.h);
  const w = b.w * s;
  const h = b.h * s;
  const color = shade(b.color, dusk, 0.45);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  if (b.steel) {
    // Ribs, a frame, the doors at one end with their locking bars.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.13)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    for (let k = 1; k < 20; k++) {
      ctx.moveTo(x + (k / 20) * w, y + 0.18 * s);
      ctx.lineTo(x + (k / 20) * w, y + h - 0.18 * s);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.17)';
    ctx.fillRect(x, y, w, 0.16 * s);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(x, y + h - 0.16 * s, w, 0.16 * s);
    ctx.fillRect(x, y, 0.14 * s, h);
    ctx.fillRect(x + w - 0.14 * s, y, 0.14 * s, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 0.5 * s, y + 0.55 * s, 1.5 * s, 0.34 * s);
  } else {
    // Planks, and the battens nailed across them.
    ctx.strokeStyle = 'rgba(70, 40, 10, 0.35)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x, y + h * 0.5);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, w, Math.max(1, 0.1 * s));
  }
}

/** A tower of dressed stone astride the road: two legs, the arch the road runs through, a storey above it, and a roof of slate. */
function drawTower(ctx: Ctx, cam: Camera, t: HarbourPlan['towers'][number], stone: { top: string; bottom: string; joint: string; coping: string; copingEdge: string } | undefined, dusk: boolean): void {
  const s = cam.scale;
  const half = t.width / 2;
  const x1 = cam.sx(t.x - half);
  const x2 = cam.sx(t.x + half);
  const base = cam.sy(t.base);
  const top = cam.sy(t.top + 0.9);
  const leg = Math.min(1.1, t.width * 0.2) * s;
  const arch = cam.sy(t.base + Math.min(5, 0.6 * (t.top - t.base)));
  const light = stone?.top ?? '#d8cdb8';
  const dark = stone?.bottom ?? '#8a8071';
  const wall = ctx.createLinearGradient(x1, 0, x2, 0);
  wall.addColorStop(0, mixHex(light, dark, 0.35));
  wall.addColorStop(0.45, light);
  wall.addColorStop(1, mixHex(light, dark, 0.55));
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(x1, base);
  ctx.lineTo(x1, top);
  ctx.lineTo(x2, top);
  ctx.lineTo(x2, base);
  ctx.lineTo(x2 - leg, base);
  // The arch: straight sides, then a pointed head.
  const spring = arch + 1.1 * s;
  ctx.lineTo(x2 - leg, spring);
  ctx.quadraticCurveTo(x2 - leg, arch, (x1 + x2) / 2, arch - 0.5 * s);
  ctx.quadraticCurveTo(x1 + leg, arch, x1 + leg, spring);
  ctx.lineTo(x1 + leg, base);
  ctx.closePath();
  ctx.fill();
  // Courses of stone, a string course over the arch, a window in the storey.
  ctx.strokeStyle = stone?.joint ?? 'rgba(60, 48, 34, 0.26)';
  ctx.lineWidth = Math.max(1, 0.03 * s);
  ctx.beginPath();
  for (let y = t.base + 1; y < t.top + 0.8; y += 1) {
    const sy = cam.sy(y);
    if (sy > arch - 0.5 * s) {
      ctx.moveTo(x1, sy);
      ctx.lineTo(x1 + leg, sy);
      ctx.moveTo(x2 - leg, sy);
      ctx.lineTo(x2, sy);
    } else {
      ctx.moveTo(x1, sy);
      ctx.lineTo(x2, sy);
    }
  }
  ctx.stroke();
  ctx.fillStyle = stone?.coping ?? '#f0e8d8';
  ctx.fillRect(x1 - 0.15 * s, arch - 1.15 * s, x2 - x1 + 0.3 * s, 0.3 * s);
  ctx.fillRect(x1 - 0.2 * s, top - 0.1 * s, x2 - x1 + 0.4 * s, 0.35 * s);
  const wy = cam.sy(t.top - 1.1);
  ctx.fillStyle = dusk ? 'rgba(255, 214, 140, 0.9)' : 'rgba(40, 44, 60, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cam.sx(t.x) - 0.35 * s, wy + 0.9 * s);
  ctx.lineTo(cam.sx(t.x) - 0.35 * s, wy);
  ctx.quadraticCurveTo(cam.sx(t.x), wy - 0.55 * s, cam.sx(t.x) + 0.35 * s, wy);
  ctx.lineTo(cam.sx(t.x) + 0.35 * s, wy + 0.9 * s);
  ctx.closePath();
  ctx.fill();
  // The roof: a steep pavilion of slate, and its finial.
  ctx.fillStyle = shade('#4f5b6e', dusk, 0.5);
  ctx.beginPath();
  ctx.moveTo(x1 - 0.2 * s, top - 0.1 * s);
  ctx.lineTo(cam.sx(t.x) - 0.5 * s, top - 2.4 * s);
  ctx.lineTo(cam.sx(t.x) + 0.5 * s, top - 2.4 * s);
  ctx.lineTo(x2 + 0.2 * s, top - 0.1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade('#3a4353', dusk, 0.5);
  ctx.lineWidth = Math.max(1, 0.08 * s);
  ctx.beginPath();
  ctx.moveTo(cam.sx(t.x), top - 2.4 * s);
  ctx.lineTo(cam.sx(t.x), top - 3.5 * s);
  ctx.stroke();
}

/** A pylon of riveted steel astride the road: two legs that lean together, cross-braced, and the cabin of its machinery at the top. */
function drawPylon(ctx: Ctx, cam: Camera, t: HarbourPlan['towers'][number], dusk: boolean): void {
  const s = cam.scale;
  const cx = cam.sx(t.x);
  const base = cam.sy(t.base);
  const head = t.top + 0.6;
  const wide = t.width / 2 - 0.3;
  const narrow = Math.min(wide, 1.3);
  const half = (y: number) => wide + ((narrow - wide) * (y - t.base)) / (head - t.base);
  const steel = shade('#55647a', dusk, 0.55);
  const dark = shade('#3b4658', dusk, 0.55);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The bracing first, thin; then the legs and the girts over it.
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, 0.1 * s);
  ctx.beginPath();
  const clear = t.base + 4.6;
  const bays = Math.max(2, Math.round((head - clear) / 2.4));
  for (let k = 0; k < bays; k++) {
    const y0 = clear + ((head - clear) * k) / bays;
    const y1 = clear + ((head - clear) * (k + 1)) / bays;
    ctx.moveTo(cx - half(y0) * s, cam.sy(y0));
    ctx.lineTo(cx + half(y1) * s, cam.sy(y1));
    ctx.moveTo(cx + half(y0) * s, cam.sy(y0));
    ctx.lineTo(cx - half(y1) * s, cam.sy(y1));
  }
  ctx.stroke();
  ctx.strokeStyle = steel;
  ctx.lineWidth = Math.max(1.5, 0.34 * s);
  ctx.beginPath();
  for (const dir of [-1, 1]) {
    ctx.moveTo(cx + dir * wide * s, base);
    ctx.lineTo(cx + dir * narrow * s, cam.sy(head));
  }
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, 0.2 * s);
  ctx.beginPath();
  for (let k = 0; k <= bays; k++) {
    const y = clear + ((head - clear) * k) / bays;
    ctx.moveTo(cx - half(y) * s, cam.sy(y));
    ctx.lineTo(cx + half(y) * s, cam.sy(y));
  }
  ctx.stroke();
  // The footings, the cabin, its roof and its lamp.
  ctx.fillStyle = shade('#8d8478', dusk, 0.5);
  for (const dir of [-1, 1]) ctx.fillRect(cx + dir * wide * s - 0.5 * s, base - 0.45 * s, s, 0.45 * s);
  const top = cam.sy(head);
  ctx.fillStyle = shade('#6c7a8f', dusk, 0.55);
  ctx.fillRect(cx - (narrow + 0.5) * s, top - 1.5 * s, 2 * (narrow + 0.5) * s, 1.5 * s);
  ctx.fillStyle = dusk ? 'rgba(255, 214, 140, 0.92)' : 'rgba(222, 236, 246, 0.9)';
  ctx.fillRect(cx - (narrow + 0.1) * s, top - 1.15 * s, 2 * (narrow + 0.1) * s, 0.55 * s);
  ctx.fillStyle = dark;
  ctx.fillRect(cx - (narrow + 0.8) * s, top - 1.75 * s, 2 * (narrow + 0.8) * s, 0.28 * s);
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(cx, top - 1.75 * s);
  ctx.lineTo(cx, top - 3 * s);
  ctx.stroke();
  ctx.fillStyle = dusk ? '#ff6a5a' : shade('#c9463a', dusk, 0.3);
  ctx.beginPath();
  ctx.arc(cx, top - 3 * s, Math.max(1.5, 0.16 * s), 0, Math.PI * 2);
  ctx.fill();
}

function drawShed(ctx: Ctx, cam: Camera, sh: HarbourPlan['sheds'][number], dusk: boolean): void {
  const s = cam.scale;
  const x = cam.sx(sh.x);
  const y = cam.sy(sh.y);
  const w = sh.w * s;
  const h = sh.h * s;
  const wall = shade('#d9cfbb', dusk, 0.5);
  ctx.fillStyle = wall;
  ctx.fillRect(x, y - h, w, h);
  // A roof of rusty sheet, its ridge a little back; the brick base; the big sliding doors.
  ctx.fillStyle = shade('#a6533c', dusk, 0.5);
  ctx.beginPath();
  ctx.moveTo(x - 0.4 * s, y - h);
  ctx.lineTo(x + w + 0.4 * s, y - h);
  ctx.lineTo(x + w - 0.6 * s, y - h - 1.5 * s);
  ctx.lineTo(x + 0.6 * s, y - h - 1.5 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  for (let k = 1; k < sh.w; k += 1) {
    ctx.moveTo(x + k * s, y - h);
    ctx.lineTo(x + 0.6 * s + ((k * s) / w) * (w - 1.2 * s), y - h - 1.5 * s);
  }
  ctx.stroke();
  ctx.fillStyle = shade('#9c6b55', dusk, 0.5);
  ctx.fillRect(x, y - 0.7 * s, w, 0.7 * s);
  const bay = w / sh.doors;
  for (let d = 0; d < sh.doors; d++) {
    const dx = x + d * bay + bay * 0.18;
    ctx.fillStyle = shade(d % 2 ? '#3f6e8c' : '#47799a', dusk, 0.5);
    ctx.fillRect(dx, y - h * 0.74, bay * 0.64, h * 0.74);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.moveTo(dx + bay * 0.32, y - h * 0.74);
    ctx.lineTo(dx + bay * 0.32, y);
    ctx.stroke();
    ctx.fillStyle = dusk ? 'rgba(255, 222, 150, 0.9)' : 'rgba(30, 50, 70, 0.55)';
    ctx.fillRect(dx + bay * 0.07, y - h * 0.66, bay * 0.18, h * 0.16);
    ctx.fillRect(dx + bay * 0.39, y - h * 0.66, bay * 0.18, h * 0.16);
  }
}

/** Where the tip of a crane's jib is, from the foot of the crane, and the pivot the jib turns on. */
function jibOf(c: Crane): { px: number; py: number; tx: number; ty: number } {
  const rake = 0.72 + 0.22 * c.seed;
  const long = 15;
  const px = c.dir * 0.9;
  const py = 9.4;
  return { px, py, tx: px + c.dir * Math.cos(rake) * long, ty: py + Math.sin(rake) * long };
}

/** A dockside crane: a portal that straddles the quay, a cab that turns on it, a lattice jib, and a hook that sways. */
function drawCrane(ctx: Ctx, cam: Camera, c: Crane, time: number, dusk: boolean): void {
  const s = cam.scale * CRANE_SIZE;
  const X = (x: number) => cam.sx(c.x + x * CRANE_SIZE);
  const Y = (y: number) => cam.sy(c.y + y * CRANE_SIZE);
  const paint = shade('#e0a526', dusk, 0.5);
  const paintDark = shade('#a87512', dusk, 0.5);
  const steel = shade('#4a5260', dusk, 0.4);
  const line = (w: number, color: string, pts: number[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, w * s);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      if (i === 0) ctx.moveTo(X(pts[i]), Y(pts[i + 1]));
      else ctx.lineTo(X(pts[i]), Y(pts[i + 1]));
    }
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // The portal: four legs (two seen), braced, on bogies that run on rails.
  line(0.34, steel, [-3.2, 0.35, -2.2, 6.6]);
  line(0.34, steel, [3.2, 0.35, 2.2, 6.6]);
  line(0.16, steel, [-3.0, 1.9, 3.0, 1.9]);
  line(0.12, steel, [-2.9, 1.9, 0, 6.4, 2.9, 1.9]);
  ctx.fillStyle = steel;
  ctx.fillRect(X(-2.7), Y(7.2), 5.4 * s, 0.75 * s);
  for (const bx of [-3.2, 3.2]) {
    ctx.fillStyle = shade('#2b303b', dusk, 0.3);
    ctx.fillRect(X(bx - 0.75), Y(0.55), 1.5 * s, 0.4 * s);
    for (const wx of [-0.45, 0.45]) {
      ctx.beginPath();
      ctx.arc(X(bx + wx), Y(0.2), 0.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The machinery house and the driver's cab, on their turntable.
  ctx.fillStyle = paintDark;
  ctx.fillRect(X(-1.1), Y(7.55), 2.2 * s, 0.4 * s);
  ctx.fillStyle = paint;
  ctx.fillRect(X(c.dir > 0 ? -2.6 : -1.4), Y(10.1), 4.0 * s, 2.55 * s);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(X(c.dir > 0 ? -2.6 : -1.4), Y(8.1), 4.0 * s, 0.55 * s);
  ctx.fillStyle = dusk ? '#ffe7a6' : '#2c3b4d';
  ctx.fillRect(X(c.dir > 0 ? 0.35 : -1.2), Y(9.75), 0.85 * s, 0.85 * s);
  ctx.fillStyle = shade('#f3efe6', dusk, 0.4);
  ctx.fillRect(X(c.dir > 0 ? -2.6 : -1.4), Y(10.25), 4.0 * s, 0.22 * s);
  // The jib: two chords and the lattice between them, the tie that holds it from the A-frame.
  const j = jibOf(c);
  const ux = (j.tx - j.px) / 15;
  const uy = (j.ty - j.py) / 15;
  const nx = -uy * 0.55;
  const ny = ux * 0.55;
  line(0.13, paint, [j.px + nx, j.py + ny, j.tx, j.ty, j.px - nx, j.py - ny]);
  const lattice: number[] = [];
  for (let k = 0; k <= 9; k++) {
    const u = k / 9;
    const taper = 1 - u * 0.92;
    const side = k % 2 ? 1 : -1;
    lattice.push(j.px + ux * 15 * u + nx * side * taper, j.py + uy * 15 * u + ny * side * taper);
  }
  line(0.07, paintDark, lattice);
  const ax = -c.dir * 1.2;
  const ay = 13.6;
  line(0.16, steel, [ax - c.dir * 1.0, 10.1, ax, ay, ax + c.dir * 1.5, 10.1]);
  line(0.05, IRON, [ax, ay, j.tx, j.ty]);
  line(0.05, IRON, [ax, ay, j.px + ux * 8, j.py + uy * 8]);
  // The hoist rope and the hook block, swaying a little; a crate in the air on some cranes.
  const sway = Math.sin(time * 0.9 + c.seed * 9) * 0.35;
  const drop = 6.5 + 3 * c.seed;
  const hx = j.tx + sway;
  const hy = j.ty - drop;
  line(0.04, IRON, [j.tx, j.ty, hx, hy]);
  ctx.fillStyle = shade('#d1342c', dusk, 0.4);
  ctx.fillRect(X(hx - 0.28), Y(hy + 0.05), 0.56 * s, 0.55 * s);
  ctx.strokeStyle = IRON;
  ctx.lineWidth = Math.max(1, 0.09 * s);
  ctx.beginPath();
  ctx.arc(X(hx), Y(hy - 0.72), 0.24 * s, -0.3, Math.PI * 1.1);
  ctx.stroke();
  // The counterweight at the back of the house.
  ctx.fillStyle = shade('#6b7280', dusk, 0.4);
  ctx.fillRect(X(c.dir > 0 ? -3.3 : 2.5), Y(9.6), 0.8 * s, 1.5 * s);
}

const portDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    const p = plan(scene);
    drawSea(ctx, cam, scene, p);
    drawHorizon(ctx, cam, scene, p);
    drawGulls(ctx, cam, scene, p);
    for (const pit of p.pits) drawPit(ctx, cam, pit, p.dusk);
  },

  behind(ctx, cam, scene) {
    const p = plan(scene);
    const s = cam.scale;
    const lo = cam.wx(0) - 20;
    const hi = cam.wx(cam.width) + 20;
    for (const pad of p.pads) if (pad.x > lo && pad.x < hi) drawPad(ctx, s, cam.sx(pad.x), cam.sy(pad.y), pad.ring, scene.scenery.theme.masonry, p.dusk);
    for (const t of p.towers) {
      if (t.x < lo - 6 || t.x > hi + 6) continue;
      // A tower of stone up to ten metres; taller, a pylon of riveted steel.
      if (t.top - t.base > 8.5) drawPylon(ctx, cam, t, p.dusk);
      else drawTower(ctx, cam, t, scene.scenery.theme.masonry, p.dusk);
    }
    for (const sh of p.sheds) if (sh.x + sh.w > lo && sh.x < hi) drawShed(ctx, cam, sh, p.dusk);
    for (const c of p.cranes) if (c.x > lo - 10 && c.x < hi + 10) drawCrane(ctx, cam, c, scene.time, p.dusk);
    for (const b of p.boxes) if (b.x + b.w > lo && b.x < hi) drawBox(ctx, cam, b, p.dusk);
    for (const l of p.lamps) if (l.x > lo && l.x < hi) drawLamp(ctx, s, cam.sx(l.x), cam.sy(l.y), p.dusk);
    for (const b of p.bollards) if (b.x > lo && b.x < hi) drawBollard(ctx, s, cam.sx(b.x), cam.sy(b.y), p.dusk);
    if (!scene.lite && !p.dusk) {
      for (const g of p.perched) {
        const b = p.bollards[g.at];
        if (b && b.x > lo && b.x < hi) drawPerched(ctx, s, cam.sx(b.x), cam.sy(b.y + 0.52), g.dir, scene.time, p.dusk);
      }
    }
  },

  lights(ctx, cam, scene) {
    const p = plan(scene);
    if (!p.dusk) return;
    const s = cam.scale;
    const t = scene.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // The floodlights of the quays: a pool of light under each.
    for (const l of p.lamps) {
      const x = cam.sx(l.x);
      const y = cam.sy(l.y + LAMP_HEIGHT - 0.25);
      if (x < -200 || x > cam.width + 200) continue;
      const r = 5.5 * s;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, 'rgba(255, 224, 150, 0.5)');
      glow.addColorStop(0.25, 'rgba(255, 214, 140, 0.2)');
      glow.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // A red lamp at the tip of each jib, that blinks.
    for (const c of p.cranes) {
      const j = jibOf(c);
      const on = (t * 0.8 + c.seed) % 1 < 0.55;
      if (!on) continue;
      const x = cam.sx(c.x + j.tx * CRANE_SIZE);
      const y = cam.sy(c.y + j.ty * CRANE_SIZE);
      const r = 1.1 * s;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, 'rgba(255, 90, 70, 0.95)');
      glow.addColorStop(1, 'rgba(255, 60, 40, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // The lighthouse: its lantern glows, and twice in a turn its beam sweeps across the view.
    const water = scene.level.water;
    if (water && p.lighthouse !== null) {
      const lx = cam.sx(p.lighthouse);
      const ly = cam.sy(water.level + EYE) - (0.5 + 3.45) * s;
      const turn = (t * 0.55) % (Math.PI * 2);
      const facing = Math.cos(turn);
      const r = (1.2 + 2.6 * Math.max(0, facing) ** 6) * s;
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, r);
      glow.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
      glow.addColorStop(0.3, 'rgba(255, 230, 170, 0.35)');
      glow.addColorStop(1, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx - r, ly - r, 2 * r, 2 * r);
      // The beam, seen from the side while it points across the picture.
      const across = Math.sin(turn);
      if (Math.abs(across) > 0.25) {
        const reach = 40 * s * Math.abs(across);
        const way = across > 0 ? 1 : -1;
        const beam = ctx.createLinearGradient(lx, 0, lx + way * reach, 0);
        beam.addColorStop(0, 'rgba(255, 240, 190, 0.34)');
        beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 0.1 * s);
        ctx.lineTo(lx + way * reach, ly - 1.6 * s * Math.abs(across));
        ctx.lineTo(lx + way * reach, ly + 1.6 * s * Math.abs(across));
        ctx.lineTo(lx, ly + 0.1 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  },

  lamps(scene) {
    const p = plan(scene);
    if (!p.dusk) return [];
    return (p.lampLights ??= p.lamps.map((l) => ({ x: l.x, y: l.y + LAMP_HEIGHT - 0.3, reach: 8, power: 0.85 })));
  },
};

export { portDecor };
