import type { LevelDef } from '../data/level-types';
import { finishX } from '../data/level-types';
import type { Vec2 } from '../sim/types';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import { hashString, mixHex, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** A mesa or a butte on the horizon: a flat top over a talus, as a share of the height of the view. */
interface Mesa {
  /** Position along the strip, m of the strip's own ground. */
  x: number;
  /** Width of its flat top and of its foot, and its height, m. */
  top: number;
  foot: number;
  height: number;
  /** A notch in its top, as a share of its width from the left; 0 for none. */
  notch: number;
  /** How far it stands: 0 the nearest row, 1 the farthest. */
  row: number;
}

/** A crack in a cliff: a broken line going down from (x, y). */
interface Crack {
  x: number;
  y: number;
  steps: number[];
}

interface CanyonPlan {
  mesas: Mesa[];
  /** The cliff walls of the site: backdrops wide enough to be a wall rather than a rock. */
  walls: { poly: Vec2[]; top: number; bottom: number; left: number; right: number; cracks: Crack[]; niches: Vec2[] }[];
  /** Where the mine's headframe stands, on the bank beyond the finish; null where there is no mine. */
  mine: Vec2 | null;
  /** The cableway of the mine: from one pylon to the other, the height of its cable. */
  cableway: { x1: number; x2: number; y: number; ground1: number; ground2: number } | null;
}

/** Length of the strip of horizon that repeats, m. */
const STRIP = 520;
/** A backdrop at least this wide is a wall of the canyon. */
const WALL = 80;
/** The levels whose road leads to the mine. */
const MINES = new Set(['poids-lourd']);

const plans = new Map<string, CanyonPlan>();

function plan(scene: Scene): CanyonPlan {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;
  const rnd = seeded(hashString(level.id + '/canyon'));
  const mesas: Mesa[] = [];
  for (let row = 0; row < 2; row++) {
    let x = rnd() * 60;
    while (x < STRIP - 40) {
      const butte = rnd() < 0.35;
      const top = butte ? 5 + rnd() * 7 : 26 + rnd() * 44;
      const height = (butte ? 20 + rnd() * 14 : 13 + rnd() * 12) * (row === 0 ? 1 : 0.7);
      mesas.push({ x: x + top / 2, top, foot: top + height * (0.9 + rnd() * 0.7), height, notch: !butte && rnd() < 0.5 ? 0.25 + rnd() * 0.5 : 0, row });
      x += top + 50 + rnd() * 110;
    }
  }
  const walls: CanyonPlan['walls'] = [];
  for (const poly of level.backdrop ?? []) {
    let left = Infinity;
    let right = -Infinity;
    let top = -Infinity;
    let bottom = Infinity;
    for (const p of poly) {
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.max(top, p.y);
      bottom = Math.min(bottom, p.y);
    }
    if (right - left < WALL) continue;
    const cracks: Crack[] = [];
    for (let x = left + 6 + rnd() * 8; x < right - 6; x += 9 + rnd() * 16) {
      const steps: number[] = [];
      for (let k = 0; k < 4 + Math.floor(rnd() * 5); k++) steps.push((rnd() - 0.5) * 1.6, 1.2 + rnd() * 2.6);
      cracks.push({ x, y: top - 3 - rnd() * 22, steps });
    }
    const niches: Vec2[] = [];
    for (let x = left + 10 + rnd() * 12; x < right - 10; x += 22 + rnd() * 30) niches.push({ x, y: top - 6 - rnd() * 16 });
    walls.push({ poly, top, bottom, left, right, cracks, niches });
  }
  let mine: Vec2 | null = null;
  if (MINES.has(level.id)) {
    // On the plateau, just before the flag: the lorry drives past it to get there.
    const x = finishX(level) - 8;
    mine = { x, y: scenery.groundAt(x) };
  }
  let cableway: CanyonPlan['cableway'] = null;
  const zone = level.noBuild?.find((z) => /mine/i.test(z.label ?? ''));
  if (zone) {
    const x1 = scenery.gapMin - 12;
    const x2 = scenery.gapMax + 12;
    cableway = { x1, x2, y: zone.y1 + 2.4, ground1: scenery.groundAt(x1), ground2: scenery.groundAt(x2) };
  }
  const made: CanyonPlan = { mesas, walls, mine, cableway };
  plans.set(level.id, made);
  return made;
}

/** The far rows of mesas: flat silhouettes between the hills and the site, each with the bands of its strata. */
function drawMesas(ctx: Ctx, cam: Camera, scene: Scene, canyon: CanyonPlan): void {
  const theme = scene.scenery.theme;
  const h = cam.height;
  const horizon = cam.sy(-1.5);
  for (let row = 1; row >= 0; row--) {
    // Metres of the strip to pixels: the farther row is smaller and slides more slowly.
    // (On a level card, a few hundred pixels wide, they keep the size they have on the site seen whole.)
    const unit = Math.max(cam.width / 520, Math.min(7, cam.scale * (row === 0 ? 0.55 : 0.36)));
    const parallax = row === 0 ? 0.3 : 0.2;
    const base = h * 0.62 + (horizon - h * 0.55) * (row === 0 ? 0.6 : 0.5);
    const shift = cam.cx * cam.scale * parallax;
    const period = STRIP * unit;
    const fill = mixHex(theme.hills[2], theme.soilTop, row === 0 ? 0.55 : 0.25);
    const shade = mixHex(theme.hills[2], theme.soilBottom, row === 0 ? 0.6 : 0.35);
    for (const m of canyon.mesas) {
      if (m.row !== row) continue;
      let x = (((m.x * unit - shift) % period) + period) % period;
      if (x > cam.width + m.foot * unit) x -= period;
      if (x < -m.foot * unit) continue;
      const top = base - m.height * unit;
      const t = (m.top * unit) / 2;
      const f = (m.foot * unit) / 2;
      const cliff = m.height * unit * 0.45;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x - f, base);
      ctx.lineTo(x - t - (f - t) * 0.28, top + cliff);
      ctx.lineTo(x - t, top + cliff * 0.12);
      ctx.lineTo(x - t + 1.5 * unit, top);
      if (m.notch) {
        const nx = x - t + m.notch * 2 * t;
        ctx.lineTo(nx - 1.6 * unit, top);
        ctx.lineTo(nx - 1.1 * unit, top + 2.2 * unit);
        ctx.lineTo(nx + 1.3 * unit, top + 2.4 * unit);
        ctx.lineTo(nx + 1.9 * unit, top + 0.6 * unit);
      }
      ctx.lineTo(x + t - 1.2 * unit, top + 0.3 * unit);
      ctx.lineTo(x + t, top + cliff * 0.16);
      ctx.lineTo(x + t + (f - t) * 0.3, top + cliff);
      ctx.lineTo(x + f, base);
      ctx.closePath();
      ctx.fill();
      if (scene.lite) continue;
      // Its strata, and the shadow of its cliff on the side away from the sun.
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = shade;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = Math.max(1, unit * 0.5);
      ctx.beginPath();
      for (let y = top + 1.8 * unit; y < top + cliff; y += 2.6 * unit) {
        ctx.moveTo(x - f, y);
        ctx.lineTo(x + f, y + unit * 0.4);
      }
      ctx.stroke();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = shade;
      const sunny = theme.sunX * cam.width < x ? -1 : 1;
      ctx.fillRect(sunny > 0 ? x : x - f, top, f, base - top);
      ctx.restore();
    }
  }
  // The haze of the afternoon over them.
  const haze = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.75);
  haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
  haze.addColorStop(1, theme.stars ? 'rgba(40, 20, 60, 0.18)' : 'rgba(255, 240, 220, 0.2)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, h * 0.4, cam.width, h * 0.35);
}

/** What makes a cliff wall rock: beds of another shade, cracks, a few hollows where vultures nest. */
function drawWalls(ctx: Ctx, cam: Camera, scene: Scene, canyon: CanyonPlan): void {
  if (!canyon.walls.length) return;
  const theme = scene.scenery.theme;
  const s = cam.scale;
  for (const wall of canyon.walls) {
    if (cam.sx(wall.right) < 0 || cam.sx(wall.left) > cam.width) continue;
    ctx.save();
    // Behind the banks and the road: only where the wall shows.
    scene.scenery.clipToAir(ctx, cam);
    ctx.beginPath();
    wall.poly.forEach((p, i) => (i === 0 ? ctx.moveTo(cam.sx(p.x), cam.sy(p.y)) : ctx.lineTo(cam.sx(p.x), cam.sy(p.y))));
    ctx.closePath();
    ctx.clip();
    const x1 = Math.max(0, cam.sx(wall.left));
    const x2 = Math.min(cam.width, cam.sx(wall.right));
    // Beds: every few metres a band a little darker or a little lighter, gently tilted.
    const rnd = seeded(hashString(scene.level.id + '/beds'));
    for (let y = wall.top - 2; y > wall.bottom; ) {
      const thick = 1.2 + rnd() * 3.4;
      const tone = rnd();
      const sy = cam.sy(y);
      if (sy > -40 * s && sy < cam.height + 40 * s) {
        ctx.fillStyle = tone < 0.5 ? theme.backdropEdge : '#ffffff';
        ctx.globalAlpha = tone < 0.5 ? 0.08 + tone * 0.16 : 0.05 + (tone - 0.5) * 0.12;
        ctx.beginPath();
        ctx.moveTo(x1, sy + (cam.sx(wall.left) - x1) * 0.012);
        ctx.lineTo(x2, sy + (x2 - x1) * 0.012);
        ctx.lineTo(x2, sy + thick * s + (x2 - x1) * 0.012);
        ctx.lineTo(x1, sy + thick * s);
        ctx.closePath();
        ctx.fill();
      }
      y -= thick + 0.6 + rnd() * 2.4;
    }
    ctx.globalAlpha = 1;
    if (!scene.lite) {
      ctx.strokeStyle = mixHex(theme.backdropEdge, theme.soilBottom, 0.45);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const c of wall.cracks) {
        const x = cam.sx(c.x);
        if (x < -30 || x > cam.width + 30) continue;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = Math.max(1, s * 0.09);
        ctx.beginPath();
        let cx = c.x;
        let cy = c.y;
        ctx.moveTo(cam.sx(cx), cam.sy(cy));
        for (let k = 0; k < c.steps.length; k += 2) {
          cx += c.steps[k];
          cy -= c.steps[k + 1];
          ctx.lineTo(cam.sx(cx), cam.sy(cy));
        }
        ctx.stroke();
      }
      ctx.fillStyle = mixHex(theme.backdropEdge, theme.soilBottom, 0.6);
      for (const n of wall.niches) {
        const x = cam.sx(n.x);
        if (x < -30 || x > cam.width + 30) continue;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.ellipse(x, cam.sy(n.y), 1.5 * s, 0.7 * s, -0.08, 0, Math.PI * 2);
        ctx.fill();
        // The ledge under it catches the light.
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 1.7 * s, cam.sy(n.y) + 0.62 * s, 3.4 * s, Math.max(1, 0.14 * s));
        ctx.fillStyle = mixHex(theme.backdropEdge, theme.soilBottom, 0.6);
      }
    }
    ctx.restore();
  }
}

const TIMBER = '#7a5233';
const TIMBER_DARK = '#4e3421';

/** The mine at the end of the road: a timber headframe with its wheel, a hut, a heap of ore. */
function drawMine(ctx: Ctx, cam: Camera, scene: Scene, mine: Vec2): void {
  const s = cam.scale;
  const x = cam.sx(mine.x);
  if (x < -14 * s || x > cam.width + 14 * s) return;
  const y = cam.sy(mine.y);
  const night = scene.scenery.theme.stars;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The heap, behind everything.
  ctx.fillStyle = night ? '#4a3036' : '#9c6a48';
  ctx.beginPath();
  ctx.moveTo(x + 5.2 * s, y);
  ctx.lineTo(x + 7.4 * s, y - 1.9 * s);
  ctx.lineTo(x + 8.3 * s, y - 1.6 * s);
  ctx.lineTo(x + 10.6 * s, y);
  ctx.closePath();
  ctx.fill();
  // The hut.
  ctx.fillStyle = night ? '#5a3b3a' : '#b98256';
  ctx.fillRect(x - 6.4 * s, y - 2.3 * s, 3.6 * s, 2.3 * s);
  ctx.fillStyle = night ? '#3a2630' : '#7f4f33';
  ctx.beginPath();
  ctx.moveTo(x - 6.8 * s, y - 2.3 * s);
  ctx.lineTo(x - 4.6 * s, y - 3.5 * s);
  ctx.lineTo(x - 2.4 * s, y - 2.3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = night ? '#ffd58a' : '#3a2416';
  ctx.fillRect(x - 5.3 * s, y - 1.5 * s, 0.8 * s, 0.8 * s);
  // The headframe: two legs, a back stay, cross braces, and the wheel on top.
  ctx.strokeStyle = night ? '#2e1d22' : TIMBER_DARK;
  ctx.lineWidth = Math.max(1.5, 0.3 * s);
  ctx.beginPath();
  ctx.moveTo(x - 1.3 * s, y);
  ctx.lineTo(x - 0.5 * s, y - 7.2 * s);
  ctx.moveTo(x + 1.3 * s, y);
  ctx.lineTo(x + 0.5 * s, y - 7.2 * s);
  ctx.moveTo(x + 4.2 * s, y);
  ctx.lineTo(x + 0.5 * s, y - 6.8 * s);
  ctx.stroke();
  ctx.strokeStyle = night ? '#3a252a' : TIMBER;
  ctx.lineWidth = Math.max(1, 0.16 * s);
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const y1 = y - (0.9 + k * 2.1) * s;
    const y2 = y - (3 + k * 2.1) * s;
    const w1 = 1.2 - k * 0.24;
    const w2 = 0.96 - k * 0.24;
    ctx.moveTo(x - w1 * s, y1);
    ctx.lineTo(x + w2 * s, y2);
    ctx.moveTo(x + w1 * s, y1);
    ctx.lineTo(x - w2 * s, y2);
    ctx.moveTo(x - w2 * s, y2);
    ctx.lineTo(x + w2 * s, y2);
  }
  ctx.stroke();
  const turn = scene.lite ? 0 : scene.time * 0.8;
  ctx.strokeStyle = night ? '#2a2a33' : '#3b4252';
  ctx.lineWidth = Math.max(1, 0.14 * s);
  ctx.beginPath();
  ctx.arc(x, y - 7.6 * s, 0.9 * s, 0, Math.PI * 2);
  for (let k = 0; k < 4; k++) {
    const a = turn + (k * Math.PI) / 4;
    ctx.moveTo(x - Math.cos(a) * 0.9 * s, y - 7.6 * s - Math.sin(a) * 0.9 * s);
    ctx.lineTo(x + Math.cos(a) * 0.9 * s, y - 7.6 * s + Math.sin(a) * 0.9 * s);
  }
  // The rope, from the wheel down the shaft and down to the winding house.
  ctx.moveTo(x - 0.9 * s, y - 7.6 * s);
  ctx.lineTo(x - 0.9 * s, y);
  ctx.moveTo(x + 0.75 * s, y - 8.1 * s);
  ctx.lineTo(x + 4.2 * s, y - 0.3 * s);
  ctx.stroke();
  ctx.restore();
}

/** The cableway of the mine over the bridge: two pylons, a cable between them, a bucket of ore on its way. */
function drawCableway(ctx: Ctx, cam: Camera, scene: Scene, way: NonNullable<CanyonPlan['cableway']>): void {
  const s = cam.scale;
  const night = scene.scenery.theme.stars;
  const x1 = cam.sx(way.x1);
  const x2 = cam.sx(way.x2);
  if (x2 < 0 || x1 > cam.width) return;
  const y = cam.sy(way.y);
  const sag = 1.3 * s;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [x, ground] of [
    [x1, cam.sy(way.ground1)],
    [x2, cam.sy(way.ground2)],
  ]) {
    // A lattice pylon, narrower at the top.
    ctx.strokeStyle = night ? '#2c2430' : '#5b6472';
    ctx.lineWidth = Math.max(1.2, 0.2 * s);
    ctx.beginPath();
    ctx.moveTo(x - 1.1 * s, ground);
    ctx.lineTo(x - 0.3 * s, y - 0.4 * s);
    ctx.moveTo(x + 1.1 * s, ground);
    ctx.lineTo(x + 0.3 * s, y - 0.4 * s);
    ctx.moveTo(x - 1.3 * s, y - 0.4 * s);
    ctx.lineTo(x + 1.3 * s, y - 0.4 * s);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.1 * s);
    ctx.beginPath();
    const rungs = 5;
    for (let k = 0; k < rungs; k++) {
      const a = k / rungs;
      const b = (k + 1) / rungs;
      const ya = ground + (y - 0.4 * s - ground) * a;
      const yb = ground + (y - 0.4 * s - ground) * b;
      const wa = (1.1 - 0.8 * a) * s;
      const wb = (1.1 - 0.8 * b) * s;
      ctx.moveTo(x - wa, ya);
      ctx.lineTo(x + wb, yb);
      ctx.moveTo(x + wa, ya);
      ctx.lineTo(x - wb, yb);
    }
    ctx.stroke();
  }
  // The carrying cable, hanging a little between its pylons.
  ctx.strokeStyle = night ? '#1c1822' : '#2b303b';
  ctx.lineWidth = Math.max(1.2, 0.09 * s);
  ctx.beginPath();
  ctx.moveTo(x1, y - 0.4 * s);
  ctx.quadraticCurveTo((x1 + x2) / 2, y - 0.4 * s + 2 * sag, x2, y - 0.4 * s);
  ctx.stroke();
  // A bucket: across in forty seconds, and back.
  const t = scene.lite ? 0.38 : (scene.time / 40) % 2;
  const u = t < 1 ? t : 2 - t;
  const bx = x1 + (x2 - x1) * u;
  const by = y - 0.4 * s + 4 * sag * u * (1 - u) * 0.5 * 2;
  ctx.lineWidth = Math.max(1, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx, by + 0.8 * s);
  ctx.stroke();
  ctx.fillStyle = night ? '#5a3a3a' : '#a5532f';
  ctx.beginPath();
  ctx.moveTo(bx - 0.75 * s, by + 0.8 * s);
  ctx.lineTo(bx + 0.75 * s, by + 0.8 * s);
  ctx.lineTo(bx + 0.5 * s, by + 1.7 * s);
  ctx.lineTo(bx - 0.5 * s, by + 1.7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = night ? '#2a1c24' : '#5e3a26';
  ctx.beginPath();
  ctx.arc(bx, by + 0.8 * s, 0.55 * s, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

/** Whether a level of the canyon has a wall to show, for what wants to know before drawing. */
export function hasWall(level: LevelDef): boolean {
  return (level.backdrop ?? []).some((poly) => Math.max(...poly.map((p) => p.x)) - Math.min(...poly.map((p) => p.x)) >= WALL);
}

/**
 * What the canyon adds to its sites: mesas and buttes on the horizon, rock on its cliff walls, the
 * mine where the road leads to it, and its cableway where it passes over a bridge.
 */
export const canyonDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    drawMesas(ctx, cam, scene, plan(scene));
  },
  behind(ctx, cam, scene) {
    const canyon = plan(scene);
    drawWalls(ctx, cam, scene, canyon);
    if (canyon.cableway) drawCableway(ctx, cam, scene, canyon.cableway);
    if (canyon.mine) drawMine(ctx, cam, scene, canyon.mine);
  },
};
