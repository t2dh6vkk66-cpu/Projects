import type { Vec2 } from '../sim/types';
import type { Camera } from './camera';
import type { Scene } from './decor';
import { releaseCanvas } from './release';
import { hashString, mixHex, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/**
 * The inside of the mountain, seen in section under the track: beds of rock that dip, an ore seam
 * among them, the drifts the miners drove to reach it and along it, timbered and lit, a shaft
 * and its ladder, a vein of quartz, a tub left where the work stopped.
 *
 * It is scenery: it stays behind the game, in quiet colours, clear of the surface, of the gaps
 * and of everything the player builds from. And it is laid out once per level, from the relief
 * of the site and nothing else, so that a level always shows the same mine.
 */

/** A drift: its floor from (x1, y1), level or along the seam, `HEADROOM` high. */
interface Drift {
  x1: number;
  x2: number;
  y1: number;
  slope: number;
  /** Along the seam: what is mined, not a way through. */
  seam: boolean;
}

interface Shaft {
  x: number;
  /** Floor of the drift it comes up from, floor of the drift it reaches. */
  y1: number;
  y2: number;
}

export interface Inside {
  dusk: boolean;
  x1: number;
  x2: number;
  bottom: number;
  top: number;
  /** The surface, and the height under which the rock is thick enough to drive a drift in: sampled every half metre from `x1`. */
  surface: Float32Array;
  cover: Float32Array;
  /** The beds: their slope, the abscissa their heights are given at, those heights from top to bottom. */
  dip: number;
  mid: number;
  beds: number[];
  /** Which bed is the roof of the seam; the bed under it is its floor. */
  seam: number;
  /** Tone of the rock between a bed and the next: -1 darker, 1 lighter, 0 as the mountain is. */
  tones: number[];
  vein: Vec2[];
  glints: Vec2[];
  drifts: Drift[];
  shafts: Shaft[];
  lamps: Vec2[];
  /** An abandoned tub and a stack of timber, each on the floor of a drift. */
  tub: Vec2 | null;
  timber: Vec2 | null;
  heaps: Vec2[];
}

const HEADROOM = 2.3;
const SHAFT = 1.7;
/** Distance kept between a drift and the surface, the walls of a gap, a needle. */
const ROCK = 2.6;

const plans = new Map<string, Inside>();

const floorAt = (d: Drift, x: number) => d.y1 + d.slope * (x - d.x1);

/** Height of a bed at an abscissa: a plane that dips, and undulates a little. */
function bedAt(inside: Inside, k: number, x: number): number {
  return inside.beds[k] + inside.dip * (x - inside.mid) + 0.22 * Math.sin(x * 0.083 + k * 1.7);
}

export function insideOf(scene: Scene): Inside {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;
  const rnd = seeded(hashString(level.id + '/inside'));
  const x1 = level.view.minX - 26;
  const x2 = level.view.maxX + 26;
  const bottom = level.view.minY - 18;
  const n = Math.ceil((x2 - x1) * 2) + 1;
  const ground = new Float32Array(n);
  let top = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = scenery.groundAt(x1 + i / 2);
    ground[i] = isFinite(y) ? y : bottom;
    top = Math.max(top, ground[i]);
  }
  // Four metres on either side: a drift keeps clear of the walls of a gap and of the needles in it.
  const cover = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let low = Infinity;
    for (let k = Math.max(0, i - 8); k <= Math.min(n - 1, i + 8); k++) low = Math.min(low, ground[k]);
    cover[i] = low - ROCK;
  }
  const coverAt = (x: number) => cover[Math.max(0, Math.min(n - 1, Math.round((x - x1) * 2)))];
  const mid = (x1 + x2) / 2;
  const dip = (rnd() < 0.5 ? -1 : 1) * (0.085 + 0.06 * rnd());

  // The beds, from above the summit to under the picture, far enough for their slope.
  const reach = Math.abs(dip) * (x2 - x1) * 0.5 + 2;
  const beds: number[] = [];
  const tones: number[] = [];
  for (let y = top + reach; y > bottom - reach; y -= 1.5 + 1.3 * rnd()) {
    beds.push(y);
    const r = rnd();
    tones.push(r < 0.18 ? -1 : r < 0.36 ? 1 : 0);
  }
  // The seam: the bed that runs deepest inside the mountain without leaving the picture. Among the beds
  // that stay under cover over the longest stretch, one at a fair depth.
  const covered = (k: number) => {
    let run = 0;
    for (let x = level.view.minX; x <= level.view.maxX; x += 2) {
      const y = beds[k] + dip * (x - mid);
      if (y < coverAt(x) - 1 && y > level.view.minY - 4) run += 2;
    }
    return run;
  };
  let seam = 1;
  let best = -1;
  for (let k = 1; k + 1 < beds.length; k++) {
    const run = covered(k) * (0.75 + 0.5 * rnd());
    if (run > best) {
      best = run;
      seam = k;
    }
  }
  tones[seam] = 0;
  const inside: Inside = { dusk: level.theme === 'minedusk', x1, x2, bottom, top, surface: ground, cover, dip, mid, beds, seam, tones, vein: [], glints: [], drifts: [], shafts: [], lamps: [], tub: null, timber: null, heaps: [] };
  const seamFloor = (x: number) => bedAt(inside, seam + 1, x) + 0.1;

  // Drifts. Stretches where a floor is far enough under the rock, between the edges of the view.
  const from = level.view.minX - 6;
  const to = level.view.maxX + 6;
  const stretches = (floor: (x: number) => number): [number, number][] => {
    const found: [number, number][] = [];
    let start = NaN;
    for (let x = from; x <= to + 0.5; x += 0.5) {
      const y = floor(x);
      const ok = x <= to && y + HEADROOM <= coverAt(x) && y > bottom + 3;
      if (ok && Number.isNaN(start)) start = x;
      if (!ok && !Number.isNaN(start)) {
        if (x - 0.5 - start >= 12) found.push([start + 1.5, x - 2]);
        start = NaN;
      }
    }
    return found;
  };
  // Along the seam: the longest stretches, each cut short at random (the work stopped somewhere).
  for (const [a, b] of stretches(seamFloor)
    .sort((p, q) => q[1] - q[0] - (p[1] - p[0]))
    .slice(0, 2)) {
    const length = Math.min(b - a, 22 + 26 * rnd());
    const start = a + (b - a - length) * rnd();
    // Straight between its ends: a drift does not undulate with the bed.
    const y1 = seamFloor(start);
    inside.drifts.push({ x1: start, x2: start + length, y1, slope: (seamFloor(start + length) - y1) / length, seam: true });
  }
  // Level drifts: one through each end of a seam drift where the rock allows, so that the workings hold together.
  const levels: number[] = [];
  for (const d of [...inside.drifts]) {
    for (const end of [d.x1, d.x2]) {
      const y = floorAt(d, end);
      if (levels.some((l) => Math.abs(l - y) < HEADROOM + 2.2)) continue;
      const around = stretches(() => y).find(([a, b]) => end > a - 3 && end < b + 3);
      if (!around) continue;
      // Away from the seam drift, over 14 to 40 m.
      const away = end === d.x1 ? -1 : 1;
      const length = Math.min(14 + 26 * rnd(), away < 0 ? end - around[0] : around[1] - end);
      if (length < 9) continue;
      levels.push(y);
      inside.drifts.push({ x1: away < 0 ? end - length : end - 0.4, x2: away < 0 ? end + 0.4 : end + length, y1: y, slope: 0, seam: false });
    }
  }
  // Two more levels where there is room, the second one deep: the mine had other workings.
  for (const deep of [false, true]) {
    let pick: Drift | null = null;
    let most = 0;
    const high = deep ? Math.min(top - 6, level.view.minY + 0.45 * (top - level.view.minY)) : top - 6;
    for (let y = Math.ceil(Math.max(bottom + 4, level.view.minY - 3)); y < high; y += 1.5) {
      if (levels.some((l) => Math.abs(l - y) < HEADROOM + 3.4)) continue;
      for (const [a, b] of stretches(() => y)) {
        const length = Math.min(b - a, 18 + 22 * rnd());
        const start = a + (b - a - length) * rnd();
        // Clear of the drifts that follow the seam, which cross the levels.
        const clash = inside.drifts.some((d) => d.seam && start < d.x2 + 3 && start + length > d.x1 - 3 && [start, start + length].some((x) => Math.abs(floorAt(d, Math.max(d.x1, Math.min(d.x2, x))) - y) < HEADROOM + 2.5));
        const score = length * (0.6 + 0.8 * rnd());
        if (!clash && length >= 14 && score > most) {
          most = score;
          pick = { x1: start, x2: start + length, y1: y, slope: 0, seam: false };
        }
      }
    }
    if (pick) {
      inside.drifts.push(pick);
      levels.push(pick.y1);
    }
  }

  // A shaft between two level drifts that pass one over the other, or down from one to nowhere: a winze.
  const flats = inside.drifts.filter((d) => !d.seam).sort((a, b) => b.y1 - a.y1);
  const clearOfSeam = (x: number, y1: number, y2: number) =>
    inside.drifts.every((d) => !d.seam || x < d.x1 - 2.5 || x > d.x2 + 2.5 || floorAt(d, x) > y2 + 1 || floorAt(d, x) + HEADROOM < y1 - 1);
  for (let i = 0; i < flats.length && inside.shafts.length < 2; i++) {
    for (let j = i + 1; j < flats.length; j++) {
      const up = flats[i];
      const down = flats[j];
      const a = Math.max(up.x1, down.x1) + 2.5;
      const b = Math.min(up.x2, down.x2) - 2.5;
      if (b < a || up.y1 - down.y1 < HEADROOM + 1.5) continue;
      const x = Math.round(a + (b - a) * rnd());
      if (!clearOfSeam(x, down.y1, up.y1) || inside.shafts.some((s) => Math.abs(s.x - x) < 8)) continue;
      inside.shafts.push({ x, y1: down.y1, y2: up.y1 });
      break;
    }
  }

  // No two drifts one over the other: a raise from the longest one, towards the surface, as far as the rock allows.
  if (!inside.shafts.length) {
    search: for (const d of [...flats].sort((a, b) => b.x2 - b.x1 - (a.x2 - a.x1))) {
      for (const u of [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85]) {
        const x = Math.round(d.x1 + u * (d.x2 - d.x1));
        // Under the lowest the surface comes within reach, with the rock a shaft needs over it.
        let low = Infinity;
        for (let dx = -4; dx <= 4; dx += 0.5) low = Math.min(low, coverAt(x + dx));
        const up = Math.min(low - 0.4, d.y1 + HEADROOM + 9);
        if (up - (d.y1 + HEADROOM) < 2.5 || !clearOfSeam(x, d.y1 + HEADROOM, up)) continue;
        inside.shafts.push({ x, y1: d.y1, y2: up });
        break search;
      }
    }
  }
  // Nor room for a raise: a winze, sunk from the floor of the longest drift towards what lies deeper.
  if (!inside.shafts.length && flats.length) {
    const d = [...flats].sort((a, b) => b.x2 - b.x1 - (a.x2 - a.x1))[0];
    const x = Math.round(d.x1 + 0.4 * (d.x2 - d.x1));
    if (d.y1 - 5 > bottom && clearOfSeam(x, d.y1 - 5, d.y1)) inside.shafts.push({ x, y1: d.y1 - 5 - HEADROOM, y2: d.y1 });
  }

  // Lamps under the roof, every seven metres or so; none where a shaft comes through.
  for (const d of inside.drifts) {
    const count = Math.max(1, Math.round((d.x2 - d.x1) / 7.5));
    for (let i = 0; i < count; i++) {
      const x = d.x1 + ((i + 0.5) * (d.x2 - d.x1)) / count;
      if (inside.shafts.some((s) => Math.abs(s.x - x) < 1.6)) continue;
      inside.lamps.push({ x, y: floorAt(d, x) + HEADROOM - 0.42 });
    }
  }

  // What was left behind: a tub on the longest level drift, timber at the end of another, ore under the seam.
  const clear = (x: number, y: number) => inside.shafts.every((s) => Math.abs(s.x - x) > 3 || Math.abs(s.y1 - y) > 1) && inside.shafts.every((s) => Math.abs(s.x - x) > 3 || Math.abs(s.y2 - y) > 1);
  const byLength = [...flats].sort((a, b) => b.x2 - b.x1 - (a.x2 - a.x1));
  if (byLength[0]) {
    const d = byLength[0];
    for (const u of [0.3, 0.62, 0.45, 0.78]) {
      const x = d.x1 + u * (d.x2 - d.x1);
      if (clear(x, d.y1)) {
        inside.tub = { x, y: d.y1 };
        break;
      }
    }
  }
  const other = byLength[1] ?? byLength[0];
  if (other) {
    const x = rnd() < 0.5 ? other.x1 + 1.4 : other.x2 - 1.4;
    if (clear(x, other.y1) && (!inside.tub || Math.abs(inside.tub.x - x) > 4 || inside.tub.y !== other.y1)) inside.timber = { x, y: other.y1 };
  }
  for (const d of inside.drifts) if (d.seam) inside.heaps.push({ x: d.slope < 0 ? d.x2 - 1.6 : d.x1 + 1.6, y: floorAt(d, d.slope < 0 ? d.x2 - 1.6 : d.x1 + 1.6) });

  // A vein of quartz: it cuts across the beds, steeply, somewhere no drift is.
  for (let tries = 0; tries < 30 && !inside.vein.length; tries++) {
    const x0 = level.view.minX + 8 + rnd() * (level.view.maxX - level.view.minX - 16);
    const lean = (rnd() < 0.5 ? -1 : 1) * (0.35 + 0.3 * rnd());
    const high = coverAt(x0) + ROCK - 0.9;
    const low = Math.max(bottom, high - 11 - 10 * rnd());
    if (high - low < 8 || inside.drifts.some((d) => x0 + lean * 8 > d.x1 - 4 && x0 - Math.abs(lean) * 12 < d.x2 + 4 && floorAt(d, x0) < high && floorAt(d, x0) + HEADROOM > low)) continue;
    let x = x0;
    for (let y = high; y > low; y -= 1.1 + rnd() * 1.4) {
      inside.vein.push({ x: x + (rnd() - 0.5) * 0.5, y });
      if (rnd() < 0.45) inside.glints.push({ x: x + (rnd() - 0.5) * 0.3, y: y - rnd() * 0.8 });
      x += lean * (1.1 + rnd() * 1.4);
    }
  }
  plans.set(level.id, inside);
  return inside;
}

// ───────────────────────────── Painting ─────────────────────────────

const NIGHT = '#15152e';

interface Box {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

function tracePolys(c: Ctx, v: Camera, polys: Vec2[][], lower: number): void {
  c.beginPath();
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const x = v.sx(poly[i].x);
      const y = v.sy(poly[i].y - lower);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  }
}

/** The outline of a drift: its floor and its roof, with the corners of the roof cut off as a miner leaves them. */
function traceDrift(c: Ctx, v: Camera, d: Drift): void {
  const a = floorAt(d, d.x1);
  const b = floorAt(d, d.x2);
  c.moveTo(v.sx(d.x1), v.sy(a));
  c.lineTo(v.sx(d.x2), v.sy(b));
  c.lineTo(v.sx(d.x2), v.sy(b + HEADROOM - 0.5));
  c.lineTo(v.sx(d.x2 - 0.5), v.sy(floorAt(d, d.x2 - 0.5) + HEADROOM));
  c.lineTo(v.sx(d.x1 + 0.5), v.sy(floorAt(d, d.x1 + 0.5) + HEADROOM));
  c.lineTo(v.sx(d.x1), v.sy(a + HEADROOM - 0.5));
  c.closePath();
}

/**
 * Paints what of the inside lies within a box of the site. `detail` is for the game; a level card
 * shows the beds, the seam and the drifts, and nothing smaller.
 */
export function paintInside(c: Ctx, v: Camera, scene: Scene, inside: Inside, box: Box, detail: boolean): void {
  const s = v.scale;
  const { dusk } = inside;
  const x1 = Math.max(inside.x1, box.x1 - 1);
  const x2 = Math.min(inside.x2, box.x2 + 1);
  if (x2 <= x1) return;
  const shade = (color: string, alpha: number) => {
    const hex = dusk ? mixHex(color, NIGHT, 0.45) : color;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  c.save();
  // Inside the ground, and under its turf: the ground itself, and the ground lowered by the thickness of the turf.
  tracePolys(c, v, scene.level.terrain, 0);
  c.clip();
  tracePolys(c, v, scene.level.terrain, 0.62);
  c.clip();

  const step = Math.max(1.5, 6 / s);
  const traceBed = (k: number, back: boolean) => {
    if (back) for (let x = x2; x >= x1 - step; x -= step) c.lineTo(v.sx(x), v.sy(bedAt(inside, k, x)));
    else for (let x = x1; x <= x2 + step; x += step) c.lineTo(v.sx(x), v.sy(bedAt(inside, k, x)));
  };
  const visible = (k: number) => {
    const a = bedAt(inside, k, x1);
    const b = bedAt(inside, k, x2);
    return Math.max(a, b) > box.y1 - 3 && Math.min(a, b) < box.y2 + 3;
  };

  // Beds of another tone, and the seam.
  for (let k = 0; k + 1 < inside.beds.length; k++) {
    const tone = k === inside.seam ? 2 : inside.tones[k];
    if (!tone || (!visible(k) && !visible(k + 1))) continue;
    c.beginPath();
    c.moveTo(v.sx(x1), v.sy(bedAt(inside, k, x1)));
    traceBed(k, false);
    traceBed(k + 1, true);
    c.closePath();
    c.fillStyle = tone === 2 ? shade('#b98a58', dusk ? 0.34 : 0.4) : tone > 0 ? 'rgba(255, 255, 255, 0.045)' : dusk ? 'rgba(0, 0, 12, 0.16)' : 'rgba(10, 16, 36, 0.09)';
    c.fill();
  }
  // The bedding planes.
  c.strokeStyle = dusk ? 'rgba(6, 6, 20, 0.24)' : 'rgba(8, 12, 24, 0.17)';
  c.lineWidth = Math.max(1, s * 0.07);
  c.lineJoin = 'round';
  c.beginPath();
  for (let k = 0; k < inside.beds.length; k++) {
    if (!visible(k)) continue;
    c.moveTo(v.sx(x1), v.sy(bedAt(inside, k, x1)));
    traceBed(k, false);
  }
  c.stroke();
  // The seam: its roof and floor a little stronger, and ore that shows in it.
  if (visible(inside.seam) || visible(inside.seam + 1)) {
    c.strokeStyle = shade('#6b4a2c', 0.4);
    c.lineWidth = Math.max(1, s * 0.09);
    c.beginPath();
    for (const k of [inside.seam, inside.seam + 1]) {
      c.moveTo(v.sx(x1), v.sy(bedAt(inside, k, x1)));
      traceBed(k, false);
    }
    c.stroke();
    if (detail && s > 5) {
      c.fillStyle = shade('#f1cf84', dusk ? 0.5 : 0.62);
      const size = Math.max(1.2, s * 0.09);
      for (let x = Math.ceil(x1 / 0.9) * 0.9; x < x2; x += 0.9) {
        // Scattered by the abscissa alone, so that two neighbouring pictures agree.
        const r = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
        if (r > 0.55) continue;
        const roof = bedAt(inside, inside.seam, x);
        const floor = bedAt(inside, inside.seam + 1, x);
        const y = floor + (0.15 + 0.7 * ((r * 7.3) % 1)) * (roof - floor);
        c.fillRect(v.sx(x) - size / 2, v.sy(y) - size / 2, size, size * 0.7);
      }
    }
  }
  // The vein of quartz.
  if (inside.vein.length > 1 && detail) {
    c.strokeStyle = dusk ? 'rgba(214, 220, 255, 0.2)' : 'rgba(240, 246, 255, 0.3)';
    c.lineWidth = Math.max(1, s * 0.12);
    c.lineJoin = 'miter';
    c.beginPath();
    inside.vein.forEach((p, i) => (i ? c.lineTo(v.sx(p.x), v.sy(p.y)) : c.moveTo(v.sx(p.x), v.sy(p.y))));
    c.stroke();
    c.lineWidth = Math.max(0.6, s * 0.04);
    c.beginPath();
    inside.vein.forEach((p, i) => {
      if (i % 2 === 0 || i + 1 >= inside.vein.length) return;
      c.moveTo(v.sx(p.x), v.sy(p.y));
      c.lineTo(v.sx(p.x + (i % 4 === 1 ? 0.9 : -0.8)), v.sy(p.y - 0.7));
    });
    c.stroke();
    c.fillStyle = dusk ? 'rgba(236, 240, 255, 0.55)' : 'rgba(255, 255, 255, 0.75)';
    for (const g of inside.glints) {
      const r = Math.max(1, s * 0.11);
      const x = v.sx(g.x);
      const y = v.sy(g.y);
      c.beginPath();
      c.moveTo(x, y - r * 1.5);
      c.lineTo(x + r * 0.4, y - r * 0.4);
      c.lineTo(x + r * 1.5, y);
      c.lineTo(x + r * 0.4, y + r * 0.4);
      c.lineTo(x, y + r * 1.5);
      c.lineTo(x - r * 0.4, y + r * 0.4);
      c.lineTo(x - r * 1.5, y);
      c.lineTo(x - r * 0.4, y - r * 0.4);
      c.closePath();
      c.fill();
    }
  }

  // The workings: what is hollow is darker than the rock, never black.
  const hollow = dusk ? 'rgba(4, 4, 16, 0.5)' : 'rgba(16, 22, 40, 0.46)';
  const near = (a: number, b: number) => a < box.x2 + 3 && b > box.x1 - 3;
  c.beginPath();
  for (const d of inside.drifts) if (near(d.x1, d.x2)) traceDrift(c, v, d);
  for (const sh of inside.shafts) {
    if (!near(sh.x - 1, sh.x + 1)) continue;
    c.rect(v.sx(sh.x - SHAFT / 2), v.sy(sh.y2 + 0.05), SHAFT * s, (sh.y2 + 0.05 - (sh.y1 + HEADROOM - 0.05)) * s);
  }
  c.fillStyle = hollow;
  c.fill();
  if (!detail) {
    c.restore();
    return;
  }
  // From here on, inside the workings only.
  c.clip();
  const wood = shade('#b08a62', dusk ? 0.5 : 0.6);
  const woodDark = shade('#6f5238', dusk ? 0.55 : 0.6);
  for (const d of inside.drifts) {
    if (!near(d.x1, d.x2)) continue;
    // The floor: trodden, paler; rails on a level drift.
    c.strokeStyle = dusk ? 'rgba(150, 150, 190, 0.2)' : 'rgba(214, 222, 236, 0.3)';
    c.lineWidth = Math.max(1, s * 0.14);
    c.beginPath();
    c.moveTo(v.sx(d.x1), v.sy(floorAt(d, d.x1) + 0.05));
    c.lineTo(v.sx(d.x2), v.sy(floorAt(d, d.x2) + 0.05));
    c.stroke();
    if (!d.seam && s > 6) {
      c.strokeStyle = shade('#3a3f4a', 0.55);
      c.lineWidth = Math.max(1, s * 0.05);
      c.beginPath();
      c.moveTo(v.sx(d.x1 + 0.3), v.sy(d.y1 + 0.17));
      c.lineTo(v.sx(d.x2 - 0.3), v.sy(d.y1 + 0.17));
      c.stroke();
    }
    // Timber sets: a post and the end of its cap, and the lagging they carry along the roof.
    c.strokeStyle = woodDark;
    c.lineWidth = Math.max(1, s * 0.1);
    c.beginPath();
    c.moveTo(v.sx(d.x1 + 0.5), v.sy(floorAt(d, d.x1 + 0.5) + HEADROOM - 0.12));
    c.lineTo(v.sx(d.x2 - 0.5), v.sy(floorAt(d, d.x2 - 0.5) + HEADROOM - 0.12));
    c.stroke();
    const sets = Math.max(2, Math.round((d.x2 - d.x1 - 1.6) / 2.5));
    c.strokeStyle = wood;
    c.lineWidth = Math.max(1, s * 0.15);
    c.beginPath();
    for (let i = 0; i <= sets; i++) {
      const x = d.x1 + 0.8 + (i * (d.x2 - d.x1 - 1.6)) / sets;
      if (inside.shafts.some((sh) => Math.abs(sh.x - x) < SHAFT / 2 + 0.3)) continue;
      const y = floorAt(d, x);
      c.moveTo(v.sx(x), v.sy(y + 0.1));
      c.lineTo(v.sx(x), v.sy(y + HEADROOM - 0.2));
    }
    c.stroke();
    if (s > 7) {
      c.fillStyle = wood;
      for (let i = 0; i <= sets; i++) {
        const x = d.x1 + 0.8 + (i * (d.x2 - d.x1 - 1.6)) / sets;
        if (inside.shafts.some((sh) => Math.abs(sh.x - x) < SHAFT / 2 + 0.3)) continue;
        c.fillRect(v.sx(x - 0.14), v.sy(floorAt(d, x) + HEADROOM - 0.05), 0.28 * s, 0.24 * s);
      }
    }
  }
  // Shafts: a ladder against one wall, from the floor below to a rung above the floor it reaches.
  for (const sh of inside.shafts) {
    if (!near(sh.x - 1, sh.x + 1)) continue;
    const lx = sh.x - SHAFT / 2 + 0.3;
    c.strokeStyle = wood;
    c.lineWidth = Math.max(1, s * 0.07);
    c.beginPath();
    for (const dx of [0, 0.45]) {
      c.moveTo(v.sx(lx + dx), v.sy(sh.y1 + 0.1));
      c.lineTo(v.sx(lx + dx), v.sy(sh.y2 + 1.1));
    }
    if (s > 6) {
      for (let y = sh.y1 + 0.45; y < sh.y2 + 1; y += 0.42) {
        c.moveTo(v.sx(lx), v.sy(y));
        c.lineTo(v.sx(lx + 0.45), v.sy(y));
      }
    }
    c.stroke();
  }
  // Ore fallen from the seam, at the low end of the drifts that follow it.
  for (const h of inside.heaps) {
    if (!near(h.x - 2, h.x + 2)) continue;
    c.fillStyle = shade('#8d6a45', 0.7);
    c.beginPath();
    c.moveTo(v.sx(h.x - 1.3), v.sy(h.y));
    c.quadraticCurveTo(v.sx(h.x - 0.3), v.sy(h.y + 1.0), v.sx(h.x + 0.2), v.sy(h.y + 0.55));
    c.quadraticCurveTo(v.sx(h.x + 0.8), v.sy(h.y + 0.6), v.sx(h.x + 1.4), v.sy(h.y));
    c.closePath();
    c.fill();
  }
  // Timber stacked for the next sets: logs seen end on.
  if (inside.timber && near(inside.timber.x - 1, inside.timber.x + 1)) {
    const { x, y } = inside.timber;
    const r = 0.17;
    c.fillStyle = wood;
    c.strokeStyle = woodDark;
    c.lineWidth = Math.max(0.8, s * 0.035);
    for (const [dx, dy] of [
      [-0.36, 0],
      [0, 0],
      [0.36, 0],
      [-0.18, 0.31],
      [0.18, 0.31],
      [0, 0.62],
    ]) {
      c.beginPath();
      c.arc(v.sx(x + dx), v.sy(y + r + 0.05 + dy), r * s, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }
  // The tub that was left there: rusty, empty, smaller than it seemed.
  if (inside.tub && near(inside.tub.x - 1.5, inside.tub.x + 1.5)) {
    const { x, y } = inside.tub;
    c.fillStyle = shade('#7b5a4a', 0.8);
    c.strokeStyle = shade('#3b2c28', 0.8);
    c.lineWidth = Math.max(0.8, s * 0.045);
    c.beginPath();
    c.moveTo(v.sx(x - 0.85), v.sy(y + 1.22));
    c.lineTo(v.sx(x + 0.85), v.sy(y + 1.22));
    c.lineTo(v.sx(x + 0.62), v.sy(y + 0.5));
    c.lineTo(v.sx(x - 0.62), v.sy(y + 0.5));
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = shade('#2f3138', 0.85);
    for (const dx of [-0.42, 0.42]) {
      c.beginPath();
      c.arc(v.sx(x + dx), v.sy(y + 0.38), 0.2 * s, 0, Math.PI * 2);
      c.fill();
    }
  }
  // Lamps: a small flame under the roof and what it lights of the drift. Nothing like an anchor: no ring, no red.
  for (const l of inside.lamps) {
    if (!near(l.x - 4, l.x + 4)) continue;
    const x = v.sx(l.x);
    const y = v.sy(l.y);
    const reach = 3.4 * s;
    const glow = c.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, dusk ? 'rgba(255, 196, 120, 0.3)' : 'rgba(255, 214, 150, 0.3)');
    glow.addColorStop(0.45, dusk ? 'rgba(255, 170, 96, 0.1)' : 'rgba(255, 200, 130, 0.1)');
    glow.addColorStop(1, 'rgba(255, 170, 96, 0)');
    c.fillStyle = glow;
    c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    c.strokeStyle = woodDark;
    c.lineWidth = Math.max(0.8, s * 0.03);
    c.beginPath();
    c.moveTo(x, v.sy(l.y + 0.3));
    c.lineTo(x, y);
    c.stroke();
    c.fillStyle = dusk ? '#ffdf9c' : '#fff0c4';
    c.beginPath();
    c.arc(x, y, Math.max(1.2, 0.085 * s), 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

// ───────────────────────────── Pictures ─────────────────────────────

/**
 * All of this does not move, and it is a clip, a dozen fills and hundreds of strokes: it is painted
 * once, in square pictures laid side by side, and those are what a frame draws. The pictures are
 * made at the scale the view has when it is still; while the view zooms they are stretched, and
 * made again once it has settled. At most so many are kept: a long course is never all on the
 * screen at the scale of a test.
 */
const TILE = 256;
/** Memory the pictures may take, in bytes: the oldest make room. */
const BUDGET = 44e6;

interface Pictures {
  of: string;
  scale: number;
  /** Device pixels per point of a picture: those of the screen (laid down as they are, they cost least), two at most. */
  density: number;
  /** How many pictures are kept. */
  room: number;
  tiles: Map<string, { canvas: HTMLCanvasElement | null; used: number }>;
}

let pictures: Pictures | null = null;
let lastScale = 0;

/** A new set of pictures; those of the set before are handed back at once (see release.ts). */
function fresh(of: string, scale: number, density: number, room: number): Pictures {
  releaseInside();
  return { of, scale, density, room, tiles: new Map() };
}

/** Gives the pictures back: the mine is being left, or they no longer hold. */
export function releaseInside(): void {
  if (pictures) for (const tile of pictures.tiles.values()) releaseCanvas(tile.canvas);
  pictures = null;
}
let steady = 0;
let frame = 0;

export function drawInside(ctx: Ctx, cam: Camera, scene: Scene): void {
  const inside = insideOf(scene);
  const whole: Box = { x1: cam.wx(0), x2: cam.wx(cam.width), y1: cam.wy(cam.height), y2: cam.wy(0) };
  if (whole.y1 > inside.top) return;
  if (scene.lite || typeof document === 'undefined') {
    paintInside(ctx, cam, scene, inside, whole, !scene.lite);
    return;
  }
  frame++;
  steady = cam.scale === lastScale ? steady + 1 : 0;
  lastScale = cam.scale;
  const dpr = ctx.getTransform().a || 1;
  const density = Math.min(dpr, 2);
  const room = Math.max(24, Math.min(120, Math.floor(BUDGET / (4 * (TILE * density) ** 2))));
  const of = `${scene.level.id}/${scene.level.theme}@${density}`;
  const size = () => TILE / pictures!.scale;
  const count = () => Math.ceil((whole.x2 - whole.x1) / size() + 1) * Math.ceil((Math.min(whole.y2, inside.top) - whole.y1) / size() + 1);
  if (!pictures || pictures.of !== of) pictures = fresh(of, cam.scale, density, room);
  else if (pictures.scale !== cam.scale) {
    const ratio = cam.scale / pictures.scale;
    // Made again once the view is still; at once if stretching them further would blur them or take too many.
    if (steady >= 3 || ratio > 1.9 || count() > room - 4) pictures = fresh(of, cam.scale, density, room);
  }
  const set = pictures;
  const w = size();
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  for (let ix = Math.floor(whole.x1 / w); ix * w < whole.x2; ix++) {
    for (let iy = Math.floor(whole.y1 / w); iy * w < Math.min(whole.y2, inside.top); iy++) {
      const key = `${ix}/${iy}`;
      let tile = set.tiles.get(key);
      if (!tile) {
        tile = { canvas: null, used: frame };
        const box: Box = { x1: ix * w, x2: (ix + 1) * w, y1: iy * w, y2: (iy + 1) * w };
        // Nothing of the mountain in this square: remembered as empty.
        let ground = false;
        for (let x = box.x1; x <= box.x2 + 0.5 && !ground; x += 0.5) {
          const i = Math.round((x - inside.x1) * 2);
          if (i >= 0 && i < inside.surface.length && inside.surface[i] > box.y1) ground = true;
        }
        if (ground) {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = Math.round(TILE * density);
          const c = canvas.getContext('2d');
          if (c) {
            c.scale(density, density);
            const s = set.scale;
            const view = { scale: s, width: TILE, height: TILE, sx: (x: number) => (x - box.x1) * s, sy: (y: number) => (box.y2 - y) * s } as unknown as Camera;
            paintInside(c, view, scene, inside, box, true);
            tile.canvas = canvas;
          }
        }
        set.tiles.set(key, tile);
      }
      tile.used = frame;
      if (!tile.canvas) continue;
      // From one whole pixel of the screen to another, its neighbours likewise: two pictures meet on
      // a line of pixels, with neither a gap nor an overlap between them, stretched or not.
      const x = snap(cam.sx(ix * w));
      const y = snap(cam.sy((iy + 1) * w));
      ctx.drawImage(tile.canvas, x, y, snap(cam.sx((ix + 1) * w)) - x, snap(cam.sy(iy * w)) - y);
    }
  }
  if (set.tiles.size > set.room) {
    // The pictures the view left longest ago make room.
    const old = [...set.tiles.entries()].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < old.length - set.room; i++) {
      releaseCanvas(old[i][1].canvas);
      set.tiles.delete(old[i][0]);
    }
  }
}

/** The lamps of the drifts, for the glow they are given once the picture has been dimmed. */
export function insideLamps(scene: Scene): readonly Vec2[] {
  return insideOf(scene).lamps;
}
