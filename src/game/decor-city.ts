import type { LevelDef } from '../data/level-types';
import type { Vec2 } from '../sim/types';
import type { Camera } from './camera';
import { drawMooredBoat, drawTraffic } from './city-life';
import type { Scene, ThemeDecor } from './decor';
import type { Light } from './lighting';
import { hashString, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** A building seen from the front: so many floors of windows under a zinc roof. */
interface Building {
  x: number;
  w: number;
  /** Floors above the ground floor. */
  floors: number;
  /** Shade of its stone, 0..1. */
  tone: number;
  /** Which of its windows are lit at night, floor by floor, as bits. */
  lit: number[];
  /** Colour of the awning over its shop, or null. */
  awning: string | null;
  chimneys: number[];
}

interface Lamp {
  x: number;
  y: number;
}

interface Tree {
  x: number;
  y: number;
  h: number;
  phase: number;
}

/** A platform of masonry standing above the street: a viaduct that brings a road or a track to the bridge. */
interface Slab {
  x1: number;
  x2: number;
  top: number;
  bottom: number;
}

interface CityPlan {
  night: boolean;
  /** The golden hour: the colours of the evening, and no night yet. */
  dusk: boolean;
  /** Windows are lit: at dusk and at night. */
  lit: boolean;
  /** Far to near rows of the skyline, each a strip that repeats every `period` metres of its own. */
  rows: { period: number; blocks: Building[] }[];
  /** Where the tower stands on the horizon, as a share of the width of the view; null on sites that do not see it. */
  tower: number | null;
  facades: (Building & { y: number })[];
  /** The houses of a valley that a viaduct crosses: they stand behind its plinths, under its road. */
  valley: (Building & { y: number })[];
  lamps: Lamp[];
  trees: Tree[];
  slabs: Slab[];
  /** Height of the street under the slabs, by abscissa. */
  street: (x: number) => number;
  /** Platforms sheltered by a station roof: from x1 to x2 at height y. */
  stations: { x1: number; x2: number; y: number }[];
  /** Height of the boulevard that runs along the line, behind the site; null where there is none. */
  boulevard: number | null;
  /** The water between the banks, for what floats on it: from one wall to the other, under a quay at this height. */
  basin: { x1: number; x2: number; quay: number } | null;
  /** Streets that pass under the bridge, seen in section: from kerb to kerb, at the height of their surface. */
  carriageways: { x1: number; x2: number; y: number }[];
  /**
   * Where a line comes out of the ground instead of leaving a station: the face of the mouth of its
   * tunnel, the height of the track, and the trees of the hill it comes out of.
   */
  tunnel: { x: number; y: number; trees: Tree[] } | null;
  /** The buildings that line the boulevard behind a line that follows it: seen through the haze, behind the piers. */
  along: (Building & { y: number })[];
  /** Where the boulevard crosses water on a bridge of its own, behind the line: an arch from one bank to the next, at the height of the street. */
  crossings: { x1: number; x2: number; y: number }[];
  /** A listed front that the line passes over: a pavilion of stone, from one side to the other, its foot and its top. */
  front: { x1: number; x2: number; foot: number; top: number } | null;
  /** A tramway that crosses under the bridge, seen head-on at its stop: the axis of its track, the height of its rails. */
  tram: { x: number; y: number } | null;
  /** A listed bell tower that the bridge passes over: its axis, its foot, the tip of its spire. */
  belfry: { x: number; foot: number; top: number } | null;
  /** The lanterns of the lamp posts as lights, once somebody has asked for them. */
  lampLights?: Light[];
}

const FLOOR = 3;
const GROUND_FLOOR = 3.8;
const ROOF = 2.3;
const AWNINGS = ['#b8433a', '#2f7d6b', '#2f5d9a', '#c98a2b'];

const plans = new Map<string, CityPlan>();

function building(rnd: () => number, x: number, w: number, minFloors: number, maxFloors: number): Building {
  const floors = minFloors + Math.floor(rnd() * (maxFloors - minFloors + 1));
  const lit: number[] = [];
  for (let f = 0; f <= floors + 1; f++) lit.push(Math.floor(rnd() * 65536) & Math.floor(rnd() * 65536 + 21845));
  const chimneys: number[] = [];
  for (let c = 0; c < 1 + Math.floor(rnd() * 3); c++) chimneys.push(0.12 + rnd() * 0.76);
  return { x, w, floors, tone: rnd(), lit, awning: rnd() < 0.55 ? AWNINGS[Math.floor(rnd() * AWNINGS.length)] : null, chimneys };
}

function plan(scene: Scene): CityPlan {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;
  const rnd = seeded(hashString(level.id + '/city'));
  const rows = [0, 1, 2].map((row) => {
    const blocks: Building[] = [];
    let x = 0;
    const period = 260 + row * 40;
    while (x < period - 8) {
      const w = Math.min(period - x, 9 + rnd() * (row === 0 ? 16 : 10));
      blocks.push(building(rnd, x, w, row === 0 ? 4 : row === 1 ? 3 : 2, row === 0 ? 10 : row === 1 ? 7 : 5));
      x += w + (rnd() < 0.18 ? 2 + rnd() * 5 : 0);
    }
    return { period, blocks };
  });

  // Masonry that does not reach down to the bottom of the site stands above a street: a viaduct.
  const slabs: Slab[] = [];
  level.terrain.forEach((poly, i) => {
    if (level.groundStyles?.[i] !== 'masonry') return;
    let x1 = Infinity;
    let x2 = -Infinity;
    let top = -Infinity;
    let bottom = Infinity;
    for (const p of poly) {
      x1 = Math.min(x1, p.x);
      x2 = Math.max(x2, p.x);
      top = Math.max(top, p.y);
      bottom = Math.min(bottom, p.y);
    }
    if (bottom > -40 && top - bottom < 3) slabs.push({ x1, x2, top, bottom });
  });
  const under = (x: number, below: number): number => {
    let best = -Infinity;
    for (const poly of level.terrain) {
      for (let i = 0; i < poly.length; i++) {
        const a: Vec2 = poly[i];
        const b: Vec2 = poly[(i + 1) % poly.length];
        if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
        const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
        if (y < below - 0.5 && y > best) best = y;
      }
    }
    return best;
  };
  const street = (x: number): number => {
    for (const s of slabs) if (x >= s.x1 && x <= s.x2) return under(x, s.bottom);
    return scenery.groundAt(x);
  };

  // What stands along the street on each bank, clear of the bridgeheads and of the flags.
  const facades: CityPlan['facades'] = [];
  const lamps: Lamp[] = [];
  const trees: Tree[] = [];
  const left = level.view.minX - 34;
  const right = level.view.maxX + 34;
  const row = (from: number, to: number) => {
    let x = from;
    while (x < to - 6) {
      const w = Math.min(to - x, 8 + rnd() * 6);
      const y = street(x + w / 2);
      const flat = Math.abs(street(x + 0.5) - street(x + w - 0.5)) < 0.3;
      if (isFinite(y) && flat) facades.push({ ...building(rnd, x, w, 3, 5), y });
      x += w;
    }
  };
  // No buildings on a bank that a line comes out of by a tunnel: it is a hill.
  const burrows = level.vehicles.some((v) => v.type === 'metro' && (v.dir ?? 1) > 0) && !slabs.some((sl) => scenery.gapMin - 2.5 >= sl.x1 && scenery.gapMin - 2.5 <= sl.x2);
  if (!burrows) row(left, scenery.gapMin - 5);
  row(scenery.gapMax + 5, right);
  // Under a viaduct, a valley of roofs: a row of houses on every terrace that lies deep enough, their
  // chimneys well under the road. They stand behind the plinths, and leave open the streets that
  // cross the valley and the square of a listed tower.
  const valley: CityPlan['valley'] = [];
  const road = scenery.groundAt(scenery.gapMin - 1);
  const listed = (level.noBuild ?? []).find((z) => /clocher/i.test(z.label ?? ''));
  if (!level.water && isFinite(road)) {
    // The terraces are those of the valley itself: a plinth standing on one does not interrupt it.
    const terrace = (x: number): number => {
      let y = -Infinity;
      level.terrain.forEach((poly, i) => {
        if (level.groundStyles?.[i] === 'masonry' && Math.max(...poly.map((p) => p.x)) - Math.min(...poly.map((p) => p.x)) < 12) return;
        for (let k = 0; k < poly.length; k++) {
          const a: Vec2 = poly[k];
          const b: Vec2 = poly[(k + 1) % poly.length];
          if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
          y = Math.max(y, a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
        }
      });
      return y;
    };
    const open = (x1: number, x2: number, y: number): boolean => !(level.noBuild ?? []).some((z) => z.x2 > x1 + 0.2 && z.x1 < x2 - 0.2 && z.y1 < y + 3);
    let x = scenery.gapMin + 0.2;
    while (x < scenery.gapMax - 5) {
      const y = terrace(x + 0.2);
      // How far the terrace runs from here.
      let end = x;
      while (end < scenery.gapMax - 0.2 && Math.abs(terrace(end + 0.7) - y) < 0.3) end += 0.5;
      const floors = Math.min(5, Math.floor((road - y - 10.6) / FLOOR));
      if (isFinite(y) && floors >= 1) {
        let at = x;
        while (at < end - 5) {
          const w = 6.5 + rnd() * 4.5;
          const width = end - at - w < 5 ? end - at : w;
          if (open(at, at + width, y)) valley.push({ ...building(rnd, at, width - 0.25, Math.max(1, floors - 2), floors), y });
          at += width;
        }
      }
      x = end + 0.5;
    }
  }
  const furnish = (from: number, to: number) => {
    let k = 0;
    for (let x = from + 2 + rnd() * 3; x < to; x += 5.5 + rnd() * 1.5, k++) {
      const y = scenery.groundAt(x);
      const flat = Math.abs(scenery.groundAt(x + 0.8) - scenery.groundAt(x - 0.8)) < 0.15;
      if (!isFinite(y) || !flat) continue;
      if (k % 2 === 0) lamps.push({ x, y });
      else trees.push({ x, y, h: 4.4 + rnd() * 1.6, phase: rnd() * 6.28 });
    }
  };
  furnish(left, scenery.gapMin - 2.2);
  furnish(scenery.gapMax + 2.2, right);
  // The street at the bottom of a dry gap has its lamps and its trees too, clear of the carriageway
  // that passes under the bridge and of the foundations.
  const drowned = (x: number): boolean => !!level.water && scenery.groundAt(x) < level.water.level + 0.3;
  const carriageways = (level.noBuild ?? []).filter((z) => Math.abs(z.y1 - scenery.groundAt((z.x1 + z.x2) / 2)) < 0.4 && !drowned((z.x1 + z.x2) / 2));
  {
    let k = 0;
    for (let x = scenery.gapMin + 2.5 + rnd() * 2; x < scenery.gapMax - 2; x += 6 + rnd() * 2, k++) {
      const y = scenery.groundAt(x);
      const flat = Math.abs(scenery.groundAt(x + 1) - y) < 0.1 && Math.abs(scenery.groundAt(x - 1) - y) < 0.1;
      if (!isFinite(y) || !flat || (level.water && y < level.water.level + 0.3)) continue;
      if (carriageways.some((z) => x > z.x1 - 0.8 && x < z.x2 + 0.8)) continue;
      if (level.anchors.some((a) => Math.abs(a.x - x) < 1.6 && Math.abs(a.y - y) < 1.5)) continue;
      if (k % 2 === 0) lamps.push({ x, y });
      else trees.push({ x, y, h: 3.6 + rnd() * 0.8, phase: rnd() * 6.28 });
    }
  }

  // A train waits under the roof of its station, and pulls in under another. Where the bank it waits
  // on is not a viaduct but solid ground, it has no station there: the line comes out of a tunnel.
  const stations: CityPlan['stations'] = [];
  let tunnel: CityPlan['tunnel'] = null;
  const onSlab = (x: number): boolean => slabs.some((sl) => x >= sl.x1 && x <= sl.x2);
  for (const v of level.vehicles) {
    if (v.type !== 'metro') continue;
    const dir = v.dir ?? 1;
    const ends: [number, number][] = [
      [dir > 0 ? scenery.gapMin - 1.5 : scenery.gapMax + 1.5, dir > 0 ? left : right],
      [dir > 0 ? scenery.gapMax + 1.5 : scenery.gapMin - 1.5, dir > 0 ? right : left],
    ];
    ends.forEach(([near, far], leaving) => {
      const out = Math.sign(near - far);
      const y = scenery.groundAt(near - out * 1);
      if (!isFinite(y)) return;
      if (leaving === 0 && dir > 0 && !onSlab(near - out * 1)) {
        // The mouth stands just behind the leading car, which waits in the open.
        const face = near - 11.5;
        const wood: Tree[] = [];
        for (let x = face - 3.5 - rnd() * 2; x > left - 10; x -= 4.5 + rnd() * 3.5) wood.push({ x, y: y + hillHeight(face - x), h: 3.6 + rnd() * 2.2, phase: rnd() * 6.28 });
        tunnel = { x: face, y, trees: wood };
        return;
      }
      stations.push({ x1: Math.min(near, far), x2: Math.max(near, far), y });
    });
  }
  const mouth = tunnel as CityPlan['tunnel'];

  // Where the water is: a canal may cut a boulevard, a river may have an island, and the rest of the gap is dry.
  const wets: { x1: number; x2: number }[] = [];
  if (level.water) {
    let open: { x1: number; x2: number } | null = null;
    for (let x = scenery.gapMin + 0.25; x < scenery.gapMax; x += 0.5) {
      if (scenery.groundAt(x) >= level.water.level) {
        open = null;
        continue;
      }
      if (!open) wets.push((open = { x1: x - 0.25, x2: x + 0.25 }));
      open.x2 = x + 0.25;
    }
  }
  const wet = wets.length ? wets[0] : null;
  // A line that runs on a viaduct follows a boulevard: its traffic passes behind the site, at the foot of the piers.
  let boulevard: number | null = null;
  if (stations.length || mouth) {
    boulevard = Infinity;
    for (let x = scenery.gapMin + 0.5; x < scenery.gapMax; x += 1) if (!drowned(x)) boulevard = Math.min(boulevard, scenery.groundAt(x));
    if (!isFinite(boulevard)) boulevard = null;
  }
  const basin = wet ? { x1: wet.x1, x2: wet.x2, quay: scenery.groundAt(wet.x1 - 1) } : null;
  const carriage = boulevard;
  const crossings = carriage !== null ? wets.map((w) => ({ x1: w.x1, x2: w.x2, y: carriage })) : [];
  // The boulevard is lined with buildings, behind the line: none where a street or the canal opens a view between them.
  const along: CityPlan['along'] = [];
  if (boulevard !== null && mouth) {
    const front = (level.noBuild ?? []).filter((z) => /façade/i.test(z.label ?? '')).map((z) => [z.x1 - 1, z.x2 + 1]);
    // The water, from its first bank to its last: an island is no place for a row of buildings.
    const river = wets.length ? [[wets[0].x1 - 3, wets[wets.length - 1].x2 + 3]] : [];
    const open = [...carriageways.map((z) => [z.x1 - 1, z.x2 + 1]), ...front, ...river].sort((a, b) => a[0] - b[0]);
    let x = scenery.gapMin + 1;
    for (const [from, to] of [...open, [scenery.gapMax - 1, Infinity]]) {
      while (x < from - 7) {
        const w = from - x < 20 ? (from - x < 13 ? from - x : (from - x) / 2) : 9 + rnd() * 5;
        along.push({ ...building(rnd, x, w - 0.3, 4, 6), y: boulevard });
        x += w;
      }
      x = to;
    }
  }

  const result: CityPlan = {
    night: level.theme === 'citynight',
    dusk: level.theme === 'citydusk',
    lit: level.theme !== 'city',
    rows,
    tower: hashString(level.id) % 3 === 0 ? 0.2 + rnd() * 0.6 : null,
    facades,
    valley,
    lamps: lamps.filter((l) => !stations.some((s) => l.x > s.x1 && l.x < s.x2) && !(mouth && l.x < mouth.x + 1.5)),
    trees: trees.filter((t) => !stations.some((s) => t.x > s.x1 - 2 && t.x < s.x2 + 2) && !(mouth && t.x < mouth.x + 2.5)),
    slabs,
    street,
    stations,
    tunnel: mouth,
    along,
    crossings,
    front: (() => {
      const z = (level.noBuild ?? []).find((q) => /façade/i.test(q.label ?? ''));
      return z ? { x1: z.x1 + 0.8, x2: z.x2 - 0.8, foot: scenery.groundAt((z.x1 + z.x2) / 2), top: z.y2 - 0.5 } : null;
    })(),
    boulevard,
    basin,
    carriageways: carriageways.map((z) => ({ x1: z.x1, x2: z.x2, y: scenery.groundAt((z.x1 + z.x2) / 2) })),
    tram: (() => {
      const z = carriageways.find((c) => /tram/i.test(c.label ?? ''));
      return z ? { x: (z.x1 + z.x2) / 2, y: scenery.groundAt((z.x1 + z.x2) / 2) } : null;
    })(),
    belfry: listed ? { x: (listed.x1 + listed.x2) / 2, foot: scenery.groundAt((listed.x1 + listed.x2) / 2), top: listed.y2 - 0.5 } : null,
  };
  plans.set(level.id, result);
  return result;
}

/** Colours of one row of the skyline, from the farthest to the one that lines the street. */
const DAY = {
  wall: ['#cfd8e8', '#dcd8da', '#e6ddd0'],
  roof: ['#bcc7da', '#b0b9cb', '#a3adc0'],
  glass: ['rgba(90, 104, 130, 0.14)', 'rgba(84, 96, 120, 0.18)', 'rgba(78, 90, 114, 0.24)'],
  facade: ['#ece1cb', '#e4d6bd', '#f1e8d6'],
  facadeRoof: '#7d8aa2',
  trim: 'rgba(96, 80, 58, 0.4)',
  shop: '#6a6053',
  pane: '#6f7d96',
  lit: 'rgba(255, 226, 150, 0.0)',
};
const NIGHT = {
  wall: ['#3c4777', '#333b69', '#2a3058'],
  roof: ['#2d3560', '#262c54', '#1f2447'],
  glass: ['rgba(255, 214, 140, 0.55)', 'rgba(255, 214, 140, 0.75)', 'rgba(255, 216, 146, 0.9)'],
  facade: ['#4d4a6e', '#454264', '#555277'],
  facadeRoof: '#2c2f52',
  trim: 'rgba(14, 12, 34, 0.5)',
  shop: '#2a2740',
  pane: '#262a49',
  lit: '#ffd98e',
};

const DUSK = {
  wall: ['#cbc4d8', '#d8c8cd', '#e5d1c5'],
  roof: ['#b3acc8', '#a89fba', '#9d93ac'],
  glass: ['rgba(255, 220, 150, 0.5)', 'rgba(255, 220, 150, 0.68)', 'rgba(255, 222, 156, 0.85)'],
  facade: ['#ecd6bf', '#e2c9b0', '#f2dfca'],
  facadeRoof: '#77718f',
  trim: 'rgba(96, 70, 58, 0.4)',
  shop: '#62584f',
  pane: '#6e7690',
  lit: '#ffdf9c',
};

/** The colours of the hour. */
const palette = (city: CityPlan): typeof DAY => (city.night ? NIGHT : city.dusk ? DUSK : DAY);

/**
 * Whether a window is lit at this moment of the night. Most keep the state the plan gave them;
 * one in twenty lives, slowly: somebody comes home, somebody goes to bed. Across a whole street
 * that is a window changing every second or two, not a twinkle.
 */
function isLit(b: Building, floor: number, col: number, time: number): boolean {
  const on = ((b.lit[floor] >> (col % 16)) & 1) === 1;
  const who = col * 31 + floor * 17 + Math.floor(b.x * 3);
  if (who % 19 !== 0) return on;
  const period = 34 + (who % 11) * 4.3;
  return (time / period + (who % 13) / 13) % 1 < 0.55 ? on : !on;
}

/** One row of distant buildings: walls, roofs and windows each in a single path. */
function drawRow(ctx: Ctx, cam: Camera, city: CityPlan, row: number, lite: boolean, time: number): void {
  const pal = palette(city);
  const { period, blocks } = city.rows[row];
  // The further the row, the smaller it is drawn and the less it moves when the view does.
  const z = [0.17, 0.25, 0.36][row];
  const drift = [0.04, 0.08, 0.14][row];
  const s = cam.scale * z;
  const w = cam.width;
  const h = cam.height;
  // Its foot follows the ground of the site a little, and the horizon of the screen for the rest.
  const ground = cam.sy(0);
  const base = h * (0.56 + 0.05 * row) + (ground - h * 0.5) * (0.3 + 0.2 * row);
  const shift = cam.cx * cam.scale * drift;
  const span = period * s;
  let start = (-shift - w / 2) % span;
  if (start > 0) start -= span;
  const walls = new Path2D();
  const roofs = new Path2D();
  const panes = new Path2D();
  for (let x0 = start + w / 2 - span; x0 < w; x0 += span) {
    for (const b of blocks) {
      const x = x0 + b.x * s;
      const bw = b.w * s;
      if (x + bw < 0 || x > w) continue;
      const top = base - (GROUND_FLOOR + b.floors * FLOOR) * s;
      walls.rect(x, top, bw + 0.5, h - top);
      roofs.moveTo(x, top);
      roofs.lineTo(x + ROOF * 0.35 * s, top - ROOF * s);
      roofs.lineTo(x + bw - ROOF * 0.35 * s, top - ROOF * s);
      roofs.lineTo(x + bw, top);
      roofs.closePath();
      for (const c of b.chimneys) roofs.rect(x + bw * c, top - (ROOF + 0.9) * s, 0.7 * s, 1.2 * s);
      if (lite || s < 3) continue;
      // Windows: every one by day, the lit ones only at night.
      const cols = Math.max(1, Math.floor(b.w / 2.4));
      const pitch = bw / cols;
      for (let f = 0; f < b.floors; f++) {
        const y = top + (f * FLOOR + 0.8) * s;
        for (let c = 0; c < cols; c++) {
          if (city.lit && !isLit(b, f, c, time)) continue;
          panes.rect(x + pitch * (c + 0.3), y, pitch * 0.4, 1.5 * s);
        }
      }
    }
  }
  ctx.fillStyle = pal.wall[row];
  ctx.fill(walls);
  ctx.fillStyle = pal.roof[row];
  ctx.fill(roofs);
  ctx.fillStyle = pal.glass[row];
  ctx.fill(panes);
}

/** The iron tower on the horizon: four legs that sweep up into one spire, three platforms. */
function drawTower(ctx: Ctx, cam: Camera, city: CityPlan): void {
  if (city.tower === null) return;
  const w = cam.width;
  const h = cam.height;
  const height = Math.min(h * 0.46, 120 * cam.scale * 0.16);
  const x = w * city.tower - cam.cx * cam.scale * 0.03;
  const base = h * 0.56 + (cam.sy(0) - h * 0.5) * 0.3;
  const half = height * 0.19;
  ctx.fillStyle = city.night ? '#2b3361' : city.dusk ? '#b7a8c6' : '#b4bccf';
  ctx.beginPath();
  ctx.moveTo(x - half, base);
  ctx.quadraticCurveTo(x - half * 0.3, base - height * 0.42, x - height * 0.012, base - height);
  ctx.lineTo(x + height * 0.012, base - height);
  ctx.quadraticCurveTo(x + half * 0.3, base - height * 0.42, x + half, base);
  ctx.lineTo(x + half * 0.62, base);
  // The arch between its legs.
  ctx.quadraticCurveTo(x, base - height * 0.3, x - half * 0.62, base);
  ctx.closePath();
  ctx.fill();
  for (const [level, reach] of [
    [0.18, 0.74],
    [0.36, 0.44],
    [0.78, 0.13],
  ]) ctx.fillRect(x - half * reach, base - height * level, half * reach * 2, Math.max(1.5, height * 0.014));
  if (city.night) {
    // Its beacon, and a string of lights up its spire.
    ctx.fillStyle = 'rgba(255, 220, 150, 0.9)';
    for (let i = 1; i <= 9; i++) ctx.fillRect(x - 1, base - height * (0.1 * i), 2, 2);
    ctx.beginPath();
    ctx.arc(x, base - height, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The buildings that line the street on each bank, floor by floor. */
function drawFacades(ctx: Ctx, cam: Camera, city: CityPlan, facades: CityPlan['facades'], lite: boolean, time: number): void {
  const pal = palette(city);
  const s = cam.scale;
  const walls = [new Path2D(), new Path2D(), new Path2D()];
  const roofs = new Path2D();
  const trim = new Path2D();
  const panes = new Path2D();
  const lit = new Path2D();
  const shops = new Path2D();
  const awnings: { path: Path2D; color: string }[] = [];
  for (const b of facades) {
    const x = cam.sx(b.x);
    const bw = b.w * s;
    if (x + bw < -4 || x > cam.width + 4) continue;
    const foot = cam.sy(b.y);
    const eaves = foot - (GROUND_FLOOR + b.floors * FLOOR) * s;
    walls[Math.min(2, Math.floor(b.tone * 3))].rect(x, eaves, bw + 0.5, foot - eaves);
    // The roof of zinc, with a dormer over each bay and its chimneys.
    roofs.moveTo(x, eaves);
    roofs.lineTo(x + ROOF * 0.3 * s, eaves - ROOF * s);
    roofs.lineTo(x + bw - ROOF * 0.3 * s, eaves - ROOF * s);
    roofs.lineTo(x + bw, eaves);
    roofs.closePath();
    for (const c of b.chimneys) roofs.rect(x + bw * c, eaves - (ROOF + 1) * s, 0.8 * s, 1.3 * s);
    // A line between the floors, and one down each party wall.
    trim.rect(x, eaves - 0.12 * s, bw, 0.24 * s);
    trim.rect(x, foot - GROUND_FLOOR * s - 0.1 * s, bw, 0.2 * s);
    trim.rect(x - 0.06 * s, eaves, 0.12 * s, foot - eaves);
    if (lite) continue;
    const cols = Math.max(2, Math.round(b.w / 2.3));
    const pitch = bw / cols;
    for (let f = 0; f < b.floors; f++) {
      const top = eaves + (f * FLOOR + 0.55) * s;
      for (let c = 0; c < cols; c++) {
        const wx = x + pitch * (c + 0.5) - 0.5 * s;
        (city.lit && isLit(b, f, c, time) ? lit : panes).rect(wx, top, 1.0 * s, 1.85 * s);
        // The rail of its little balcony.
        trim.rect(wx - 0.12 * s, top + 1.5 * s, 1.24 * s, 0.1 * s);
      }
    }
    for (let c = 0; c < cols; c++) {
      const wx = x + pitch * (c + 0.5) - 0.4 * s;
      (city.lit && isLit(b, b.floors, c, time) ? lit : panes).rect(wx, eaves - ROOF * 0.78 * s, 0.8 * s, 1.0 * s);
    }
    // The ground floor: a shop window under its awning, or a carriage door.
    shops.rect(x + 0.5 * s, foot - 3.1 * s, bw - 1.0 * s, 3.1 * s);
    if (b.awning) {
      const a = new Path2D();
      a.moveTo(x + 0.3 * s, foot - 3.15 * s);
      a.lineTo(x + bw - 0.3 * s, foot - 3.15 * s);
      a.lineTo(x + bw - 0.05 * s, foot - 2.45 * s);
      a.lineTo(x + 0.05 * s, foot - 2.45 * s);
      a.closePath();
      awnings.push({ path: a, color: b.awning });
    }
  }
  pal.facade.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fill(walls[i]);
  });
  ctx.fillStyle = pal.facadeRoof;
  ctx.fill(roofs);
  ctx.fillStyle = pal.shop;
  ctx.fill(shops);
  ctx.fillStyle = pal.pane;
  ctx.fill(panes);
  if (city.lit) {
    ctx.fillStyle = pal.lit;
    ctx.fill(lit);
    // The shops are open late.
    ctx.fillStyle = city.night ? 'rgba(255, 214, 140, 0.55)' : 'rgba(255, 214, 140, 0.38)';
    ctx.fill(shops);
  }
  ctx.fillStyle = pal.trim;
  ctx.fill(trim);
  ctx.globalAlpha = city.night ? 0.55 : city.dusk ? 0.9 : 1;
  for (const a of awnings) {
    ctx.fillStyle = a.color;
    ctx.fill(a.path);
  }
  ctx.globalAlpha = 1;
}

/** The arcade that carries a viaduct above the street: a pier every few metres, a round arch between two. */
function drawArcades(ctx: Ctx, cam: Camera, city: CityPlan, level: LevelDef): void {
  const stone = city.night ? ['#6f6985', '#4b4762', '#37344b'] : ['#d2c7b2', '#b3a791', '#8f8573'];
  const s = cam.scale;
  for (const slab of city.slabs) {
    const bay = 6;
    const first = Math.ceil((Math.max(slab.x1, level.view.minX - 40) - 0.01) / bay) * bay;
    const last = Math.min(slab.x2, level.view.maxX + 40);
    const top = cam.sy(slab.bottom);
    for (let x = first; x + bay <= last + 0.01; x += bay) {
      const x1 = cam.sx(x);
      const x2 = cam.sx(x + bay);
      if (x2 < -4 || x1 > cam.width + 4) continue;
      const foot = cam.sy(city.street(x + bay / 2));
      const pier = 0.7 * s;
      const rise = Math.min((foot - top) * 0.7, (x2 - x1) / 2 - pier);
      // The wall above the arch, then the opening cut out of it: what is behind shows through.
      ctx.fillStyle = stone[1];
      ctx.beginPath();
      ctx.rect(x1, top - 1, x2 - x1 + 0.5, foot - top + 1);
      ctx.moveTo(x1 + pier, foot);
      ctx.lineTo(x1 + pier, top + rise + 0.6 * s);
      ctx.quadraticCurveTo(x1 + pier, top + 0.6 * s, (x1 + x2) / 2, top + 0.6 * s);
      ctx.quadraticCurveTo(x2 - pier, top + 0.6 * s, x2 - pier, top + rise + 0.6 * s);
      ctx.lineTo(x2 - pier, foot);
      ctx.closePath();
      ctx.fill('evenodd');
      // The shadow under the arch, and the ring of its stones.
      ctx.fillStyle = city.night ? 'rgba(10, 10, 30, 0.45)' : 'rgba(40, 34, 28, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x1 + pier, foot);
      ctx.lineTo(x1 + pier, top + rise + 0.6 * s);
      ctx.quadraticCurveTo(x1 + pier, top + 0.6 * s, (x1 + x2) / 2, top + 0.6 * s);
      ctx.quadraticCurveTo(x2 - pier, top + 0.6 * s, x2 - pier, top + rise + 0.6 * s);
      ctx.lineTo(x2 - pier, foot);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = stone[0];
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(x1 + pier, top + rise + 0.6 * s);
      ctx.quadraticCurveTo(x1 + pier, top + 0.6 * s, (x1 + x2) / 2, top + 0.6 * s);
      ctx.quadraticCurveTo(x2 - pier, top + 0.6 * s, x2 - pier, top + rise + 0.6 * s);
      ctx.stroke();
      ctx.fillStyle = stone[2];
      ctx.fillRect(x1 - 0.1 * s, foot - 0.5 * s, 2 * pier + 0.2 * s - pier + 0.0, 0.5 * s);
    }
  }
}

/**
 * The listed bell tower in the valley: a square tower of stone with its clock and its louvres, and a
 * slate spire that stops just under the bridge.
 */
function drawBelfry(ctx: Ctx, cam: Camera, city: CityPlan, time: number): void {
  const b = city.belfry;
  if (!b) return;
  const s = cam.scale;
  const x = cam.sx(b.x);
  if (x < -6 * s || x > cam.width + 6 * s) return;
  const foot = cam.sy(b.foot);
  const tip = cam.sy(b.top);
  const height = foot - tip;
  // Two thirds of stone, one third of slate.
  const eaves = foot - height * 0.66;
  const half = 2.3 * s;
  const stone = city.night ? ['#55526f', '#45425f', '#2d2b45'] : ['#e2d8c3', '#cfc4ad', '#9c927e'];
  const slate = city.night ? '#262a4b' : '#6f7c95';
  ctx.fillStyle = stone[0];
  ctx.fillRect(x - half, eaves, half * 2, foot - eaves);
  // The shaded side, the base, the string courses.
  ctx.fillStyle = stone[1];
  ctx.fillRect(x + half * 0.45, eaves, half * 0.55, foot - eaves);
  ctx.fillStyle = stone[2];
  ctx.fillRect(x - half - 0.25 * s, foot - 1.1 * s, half * 2 + 0.5 * s, 1.1 * s);
  for (const share of [0.3, 0.62, 0.98]) ctx.fillRect(x - half - 0.18 * s, foot - (foot - eaves) * share, half * 2 + 0.36 * s, 0.22 * s);
  // The door, the louvres of the bell chamber.
  ctx.fillStyle = city.night ? '#17172c' : '#5b5348';
  ctx.beginPath();
  ctx.roundRect(x - 0.8 * s, foot - 2.9 * s, 1.6 * s, 2.9 * s, [0.8 * s, 0.8 * s, 0, 0]);
  ctx.fill();
  const bells = foot - (foot - eaves) * 0.8;
  for (const dx of [-0.95, 0.95]) {
    ctx.beginPath();
    ctx.roundRect(x + dx * s - 0.55 * s, bells - 1.2 * s, 1.1 * s, 2.6 * s, [0.55 * s, 0.55 * s, 0, 0]);
    ctx.fill();
  }
  // The clock: it keeps the time of the game, one turn of the long hand a minute.
  const cy = foot - (foot - eaves) * 0.47;
  const r = 1.25 * s;
  ctx.fillStyle = city.lit ? '#ffe7ad' : '#f7f1df';
  ctx.beginPath();
  ctx.arc(x, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = city.night ? '#17172c' : '#4a4337';
  ctx.lineWidth = Math.max(1, 0.14 * s);
  ctx.stroke();
  ctx.lineCap = 'round';
  const minute = (time / 60) * Math.PI * 2;
  const hour = 1.9 + minute / 12;
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(x + Math.sin(minute) * r * 0.78, cy - Math.cos(minute) * r * 0.78);
  ctx.moveTo(x, cy);
  ctx.lineTo(x + Math.sin(hour) * r * 0.5, cy - Math.cos(hour) * r * 0.5);
  ctx.stroke();
  // The spire, its light side and its dark side, and the cock on its tip.
  ctx.fillStyle = slate;
  ctx.beginPath();
  ctx.moveTo(x - half - 0.3 * s, eaves);
  ctx.lineTo(x - 0.1 * s, tip + 0.9 * s);
  ctx.lineTo(x + 0.1 * s, tip + 0.9 * s);
  ctx.lineTo(x + half + 0.3 * s, eaves);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = city.night ? 'rgba(10, 10, 30, 0.3)' : 'rgba(30, 36, 60, 0.22)';
  ctx.beginPath();
  ctx.moveTo(x + 0.3 * s, eaves);
  ctx.lineTo(x + 0.1 * s, tip + 0.9 * s);
  ctx.lineTo(x + half + 0.3 * s, eaves);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = city.night ? '#15162b' : '#3a3f4f';
  ctx.lineWidth = Math.max(1, 0.1 * s);
  ctx.beginPath();
  ctx.moveTo(x, tip + 0.9 * s);
  ctx.lineTo(x, tip);
  ctx.moveTo(x - 0.35 * s, tip + 0.3 * s);
  ctx.lineTo(x + 0.35 * s, tip + 0.3 * s);
  ctx.stroke();
}

/**
 * The tramway that crosses the valley, seen head-on at its stop: two rails, the wire overhead
 * between two posts, and the car itself, cream over green, its lamp lit at night.
 */
function drawTram(ctx: Ctx, cam: Camera, city: CityPlan, time: number): void {
  const t = city.tram;
  if (!t) return;
  const s = cam.scale;
  const x = cam.sx(t.x);
  if (x < -8 * s || x > cam.width + 8 * s) return;
  const y = cam.sy(t.y);
  const iron = city.night ? '#15162b' : '#2f3a36';
  // The posts and the wire.
  ctx.strokeStyle = iron;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, 0.14 * s);
  ctx.beginPath();
  for (const dx of [-3.6, 3.6]) {
    ctx.moveTo(x + dx * s, y);
    ctx.lineTo(x + dx * s, y - 5.2 * s);
  }
  ctx.stroke();
  ctx.lineWidth = Math.max(1, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(x - 3.6 * s, y - 5.1 * s);
  ctx.quadraticCurveTo(x, y - 4.75 * s, x + 3.6 * s, y - 5.1 * s);
  ctx.stroke();
  // The rails, in section.
  ctx.fillStyle = city.night ? '#8a86a3' : '#8f949c';
  for (const dx of [-0.72, 0.72]) ctx.fillRect(x + dx * s - 0.07 * s, y - 0.16 * s, 0.14 * s, 0.16 * s);
  // The car: it idles at its stop, and sways a little on its springs.
  const sway = Math.sin(time * 1.3) * 0.012 * s;
  const w = 1.2 * s;
  const floor = y - 0.42 * s;
  const roof = y - 3.25 * s;
  ctx.fillStyle = city.night ? '#23233c' : '#3b4048';
  ctx.fillRect(x - w * 0.8, y - 0.5 * s, w * 1.6, 0.34 * s);
  ctx.fillStyle = city.night ? '#2c5a4c' : '#2f7d6b';
  ctx.beginPath();
  ctx.roundRect(x - w + sway, floor - 1.25 * s, w * 2, 1.25 * s, [0, 0, 0.18 * s, 0.18 * s]);
  ctx.fill();
  ctx.fillStyle = city.night ? '#8d8aa0' : '#f1e8d2';
  ctx.beginPath();
  ctx.roundRect(x - w + sway, roof, w * 2, floor - 1.25 * s - roof, [0.3 * s, 0.3 * s, 0, 0]);
  ctx.fill();
  // The windscreen, the number of its line, its lamp.
  ctx.fillStyle = city.night ? 'rgba(255, 222, 160, 0.7)' : '#5f7590';
  ctx.beginPath();
  ctx.roundRect(x - w * 0.78 + sway, roof + 0.62 * s, w * 1.56, 1.0 * s, 0.1 * s);
  ctx.fill();
  ctx.fillStyle = city.night ? '#ffe7ad' : '#2a3a5c';
  ctx.fillRect(x - 0.42 * s + sway, roof + 0.16 * s, 0.84 * s, 0.32 * s);
  ctx.fillStyle = city.night ? '#fff3c4' : '#f7f1df';
  ctx.beginPath();
  ctx.arc(x + sway, floor - 0.62 * s, 0.17 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = iron;
  ctx.fillRect(x - w * 1.02 + sway, floor - 1.3 * s, w * 2.04, 0.1 * s);
  // The pantograph, up to the wire.
  ctx.strokeStyle = iron;
  ctx.lineWidth = Math.max(1, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(x - 0.45 * s + sway, roof);
  ctx.lineTo(x + sway * 0.5, y - 4.84 * s);
  ctx.lineTo(x + 0.45 * s + sway, roof);
  ctx.moveTo(x - 0.5 * s, y - 4.84 * s);
  ctx.lineTo(x + 0.5 * s, y - 4.84 * s);
  ctx.stroke();
}

/** A street seen in section where it passes under the bridge: its asphalt between two kerbs of stone. */
function drawCarriageways(ctx: Ctx, cam: Camera, city: CityPlan): void {
  const s = cam.scale;
  for (const c of city.carriageways) {
    const x1 = cam.sx(c.x1);
    const x2 = cam.sx(c.x2);
    if (x2 < 0 || x1 > cam.width) continue;
    const y = cam.sy(c.y);
    ctx.fillStyle = city.night ? '#23233c' : '#4d5057';
    ctx.fillRect(x1, y - 0.02 * s, x2 - x1, Math.max(2, 0.2 * s));
    ctx.fillStyle = city.night ? '#8a86a3' : '#d9d2c2';
    for (const x of [x1, x2]) {
      ctx.beginPath();
      ctx.roundRect(x - 0.22 * s, y - 0.2 * s, 0.44 * s, 0.4 * s, 0.06 * s);
      ctx.fill();
    }
  }
}

/** A lamp post of the boulevards: a fluted post, a lantern. */
function drawLamps(ctx: Ctx, cam: Camera, city: CityPlan): void {
  const s = cam.scale;
  ctx.lineCap = 'round';
  for (const l of city.lamps) {
    const x = cam.sx(l.x);
    if (x < -2 * s || x > cam.width + 2 * s) continue;
    const y = cam.sy(l.y);
    ctx.strokeStyle = city.night ? '#15162b' : '#2f3a36';
    ctx.lineWidth = Math.max(1.5, 0.16 * s);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 4.3 * s);
    ctx.stroke();
    ctx.lineWidth = Math.max(2, 0.34 * s);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 0.8 * s);
    ctx.stroke();
    // The lantern: a glass between a cap and a collar.
    ctx.fillStyle = city.lit ? '#ffe7ad' : '#f4ecd2';
    ctx.beginPath();
    ctx.moveTo(x - 0.2 * s, y - 4.3 * s);
    ctx.lineTo(x - 0.32 * s, y - 5.0 * s);
    ctx.lineTo(x + 0.32 * s, y - 5.0 * s);
    ctx.lineTo(x + 0.2 * s, y - 4.3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = city.night ? '#15162b' : '#2f3a36';
    ctx.fillRect(x - 0.4 * s, y - 5.12 * s, 0.8 * s, 0.14 * s);
    ctx.fillRect(x - 0.08 * s, y - 5.34 * s, 0.16 * s, 0.24 * s);
  }
}

/** The trees of the quays: a trunk in its grating, three rounds of leaves that the wind moves. */
function drawTrees(ctx: Ctx, cam: Camera, city: CityPlan, scene: Scene): void {
  const s = cam.scale;
  const [dark, mid, light] = scene.scenery.theme.canopy;
  const gust = Math.abs(scene.wind);
  const lean = Math.max(-0.4, Math.min(0.4, scene.wind * 0.013));
  for (const t of city.trees) {
    const x = cam.sx(t.x);
    if (x < -4 * s || x > cam.width + 4 * s) continue;
    const y = cam.sy(t.y);
    const h = t.h * s;
    const sway = scene.lite ? 0 : lean + Math.sin(scene.time * (1.1 + gust * 0.11) + t.phase) * (0.012 + gust * 0.0035);
    const tip = Math.tan(sway) * h;
    ctx.strokeStyle = scene.scenery.theme.trunk;
    ctx.lineWidth = Math.max(2, 0.24 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y - h * 0.4, x + tip * 0.5, y - h * 0.62);
    ctx.stroke();
    for (const [dx, dy, r, color] of [
      [-0.2, 0.66, 0.25, dark],
      [0.2, 0.7, 0.24, dark],
      [0, 0.8, 0.29, mid],
      [-0.06, 0.9, 0.17, light],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + dx * h + tip * dy, y - h * dy, r * h, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The roof of a metro station over its platform: iron posts, a glass canopy, the sign. */
function drawStations(ctx: Ctx, cam: Camera, city: CityPlan, level: LevelDef): void {
  const s = cam.scale;
  const iron = city.night ? '#1a1c34' : '#34504a';
  for (const st of city.stations) {
    const x1 = cam.sx(Math.max(st.x1, level.view.minX - 40));
    const x2 = cam.sx(Math.min(st.x2, level.view.maxX + 40));
    if (x2 < 0 || x1 > cam.width) continue;
    const y = cam.sy(st.y);
    const roof = y - 4.9 * s;
    // The glass wall behind the platform.
    ctx.fillStyle = city.lit ? 'rgba(255, 214, 140, 0.22)' : 'rgba(214, 236, 240, 0.4)';
    ctx.fillRect(x1, roof, x2 - x1, y - roof);
    ctx.strokeStyle = iron;
    ctx.lineWidth = Math.max(1, 0.1 * s);
    ctx.beginPath();
    const first = Math.ceil(cam.wx(Math.max(x1, -20)) / 3) * 3;
    for (let x = first; cam.sx(x) < Math.min(x2, cam.width + 20); x += 3) {
      ctx.moveTo(cam.sx(x), y);
      ctx.lineTo(cam.sx(x), roof);
    }
    ctx.moveTo(x1, roof + 1.6 * s);
    ctx.lineTo(x2, roof + 1.6 * s);
    ctx.stroke();
    // The canopy, a little wider than the platform is long.
    ctx.fillStyle = iron;
    ctx.fillRect(x1 - 0.6 * s, roof - 0.34 * s, x2 - x1 + 1.2 * s, 0.34 * s);
    ctx.fillStyle = city.night ? '#3b3f66' : '#8fb3a8';
    ctx.fillRect(x1 - 0.6 * s, roof - 0.62 * s, x2 - x1 + 1.2 * s, 0.28 * s);
  }
}

/** Where each station shows its sign: at the end of its roof nearest the bridge. */
function drawSigns(ctx: Ctx, cam: Camera, city: CityPlan, level: LevelDef): void {
  const s = cam.scale;
  for (const st of city.stations) {
    const mid = (level.view.minX + level.view.maxX) / 2;
    const x = cam.sx(st.x2 < mid ? st.x2 - 1.4 : st.x1 + 1.4);
    const y = cam.sy(st.y) - 6.2 * s;
    const r = 0.62 * s;
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = city.night ? '#15162b' : '#2a3a5c';
    ctx.lineWidth = Math.max(1, 0.1 * s);
    ctx.stroke();
    // The letter, drawn rather than written: it must look the same on every device.
    ctx.lineWidth = Math.max(1.2, 0.16 * s);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x - 0.3 * s, y + 0.3 * s);
    ctx.lineTo(x - 0.3 * s, y - 0.3 * s);
    ctx.lineTo(x, y + 0.1 * s);
    ctx.lineTo(x + 0.3 * s, y - 0.3 * s);
    ctx.lineTo(x + 0.3 * s, y + 0.3 * s);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, 0.1 * s);
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.lineTo(x, cam.sy(st.y) - 4.9 * s);
    ctx.stroke();
  }
}

/** Height of the hill above the track, this far behind the mouth of the tunnel, m. */
function hillHeight(behind: number): number {
  return 5.6 + 3.8 * (1 - Math.exp(-Math.max(0, behind) / 10)) + 0.35 * Math.sin(behind * 0.31);
}

/**
 * The hill a line comes out of, drawn in front of the train: the cars still in the tunnel are behind
 * it. Its face is a wall of stone with a signal on it: red while the bridge is being built, green
 * once the train may go.
 */
function drawTunnel(ctx: Ctx, cam: Camera, city: CityPlan, scene: Scene): void {
  const t = city.tunnel;
  if (!t) return;
  const s = cam.scale;
  const x0 = cam.sx(t.x);
  if (x0 < -2 * s) return;
  const y0 = cam.sy(t.y);
  const far = Math.min(-4, cam.sx(scene.level.view.minX - 70));
  const [dark, mid, light] = scene.scenery.theme.canopy;
  // The slope: grass over earth, from the top of the wall up and away.
  const crest = new Path2D();
  crest.moveTo(x0, y0 - hillHeight(0) * s);
  for (let d = 1; cam.sx(t.x - d) > far - s; d += 1) crest.lineTo(cam.sx(t.x - d), y0 - hillHeight(d) * s);
  const hill = new Path2D(crest);
  hill.lineTo(far - s, y0 + 0.3 * s);
  hill.lineTo(x0, y0 + 0.3 * s);
  hill.closePath();
  const fill = ctx.createLinearGradient(0, y0 - 9.5 * s, 0, y0);
  fill.addColorStop(0, mid);
  fill.addColorStop(1, dark);
  ctx.fillStyle = fill;
  ctx.fill(hill);
  ctx.strokeStyle = light;
  ctx.lineWidth = Math.max(1.5, 0.3 * s);
  ctx.lineJoin = 'round';
  ctx.stroke(crest);
  // The face of the mouth: a pilaster of dressed stone under its coping.
  const stone = city.night ? ['#6f6985', '#4b4762', '#37344b'] : ['#d9cfba', '#b3a791', '#8f8573'];
  const top = y0 - (hillHeight(0) + 0.5) * s;
  ctx.fillStyle = stone[0];
  ctx.fillRect(x0 - 1.5 * s, top, 1.65 * s, y0 + 0.3 * s - top);
  ctx.fillStyle = stone[1];
  for (let y = y0 - 0.9 * s; y > top + 0.4 * s; y -= 0.9 * s) ctx.fillRect(x0 - 1.5 * s, y, 1.65 * s, Math.max(1, 0.07 * s));
  ctx.fillStyle = stone[2];
  ctx.fillRect(x0 - 1.8 * s, top - 0.45 * s, 2.25 * s, 0.5 * s);
  // The shade of the tunnel on the first metre of track.
  ctx.fillStyle = city.night ? 'rgba(8, 8, 24, 0.5)' : 'rgba(30, 26, 22, 0.32)';
  ctx.fillRect(x0 + 0.15 * s, y0 - 4.6 * s, 0.5 * s, 4.6 * s);
  // The signal.
  const go = scene.world !== null;
  ctx.fillStyle = city.night ? '#15162b' : '#2f3a36';
  ctx.beginPath();
  ctx.roundRect(x0 - 0.95 * s, y0 - 4.3 * s, 0.6 * s, 1.3 * s, 0.15 * s);
  ctx.fill();
  ctx.fillStyle = go ? '#3a2a2a' : '#ff5a4d';
  ctx.beginPath();
  ctx.arc(x0 - 0.65 * s, y0 - 3.95 * s, 0.19 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = go ? '#5ee07a' : '#24402c';
  ctx.beginPath();
  ctx.arc(x0 - 0.65 * s, y0 - 3.4 * s, 0.19 * s, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The bridge by which the boulevard itself crosses the canal, behind the line: one low arch of
 * stone from quay to quay, under a parapet. Its traffic passes over it.
 */
function drawCrossing(ctx: Ctx, cam: Camera, city: CityPlan, c: { x1: number; x2: number; y: number }): void {
  const s = cam.scale;
  const x1 = cam.sx(c.x1);
  const x2 = cam.sx(c.x2);
  if (x2 < 0 || x1 > cam.width) return;
  const y = cam.sy(c.y);
  const stone = city.night ? ['#4a4a72', '#3a3a60', '#2c2c4e'] : ['#d8d2c6', '#c4bdb0', '#aaa396'];
  const rise = Math.min(2.6 * s, (x2 - x1) * 0.16);
  ctx.fillStyle = stone[0];
  ctx.beginPath();
  ctx.moveTo(x1 - 0.5 * s, y - 1.0 * s);
  ctx.lineTo(x2 + 0.5 * s, y - 1.0 * s);
  ctx.lineTo(x2 + 0.5 * s, y + 3.4 * s);
  ctx.lineTo(x2, y + 3.4 * s);
  // The arch, springing a little above the water.
  ctx.lineTo(x2, y + 0.9 * s + rise);
  ctx.quadraticCurveTo((x1 + x2) / 2, y + 0.9 * s - rise, x1, y + 0.9 * s + rise);
  ctx.lineTo(x1, y + 3.4 * s);
  ctx.lineTo(x1 - 0.5 * s, y + 3.4 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stone[2];
  ctx.lineWidth = Math.max(1, 0.22 * s);
  ctx.beginPath();
  ctx.moveTo(x2, y + 0.9 * s + rise);
  ctx.quadraticCurveTo((x1 + x2) / 2, y + 0.9 * s - rise, x1, y + 0.9 * s + rise);
  ctx.stroke();
  // The string course under the parapet.
  ctx.fillStyle = stone[1];
  ctx.fillRect(x1 - 0.5 * s, y - 0.12 * s, x2 - x1 + s, 0.2 * s);
  ctx.fillStyle = stone[2];
  ctx.fillRect(x1 - 0.7 * s, y - 1.12 * s, x2 - x1 + 1.4 * s, 0.16 * s);
}

/**
 * A listed front under the line: a pavilion of stone, four columns under a pediment, a round window
 * in it, a door behind the columns. Nothing of the bridge may touch it.
 */
function drawFront(ctx: Ctx, cam: Camera, city: CityPlan): void {
  const f = city.front;
  if (!f) return;
  const s = cam.scale;
  const x1 = cam.sx(f.x1);
  const x2 = cam.sx(f.x2);
  if (x2 < 0 || x1 > cam.width) return;
  const foot = cam.sy(f.foot);
  const top = cam.sy(f.top);
  const w = x2 - x1;
  const h = foot - top;
  const stone = city.night ? ['#6b6788', '#55516f', '#39364f'] : ['#efe6d2', '#d9cdb4', '#a99d86'];
  // The steps, the wall behind the columns, the entablature and the pediment.
  const eaves = top + h * 0.3;
  ctx.fillStyle = stone[2];
  ctx.fillRect(x1 - 0.4 * s, foot - 0.5 * s, w + 0.8 * s, 0.5 * s);
  ctx.fillStyle = stone[1];
  ctx.fillRect(x1 + 0.3 * s, eaves, w - 0.6 * s, foot - 0.5 * s - eaves);
  ctx.fillStyle = city.lit ? 'rgba(255, 214, 140, 0.75)' : '#5b5348';
  ctx.beginPath();
  ctx.roundRect((x1 + x2) / 2 - 0.9 * s, foot - 3.6 * s, 1.8 * s, 3.1 * s, [0.9 * s, 0.9 * s, 0, 0]);
  ctx.fill();
  ctx.fillStyle = stone[0];
  for (let k = 0; k < 4; k++) {
    const cx = x1 + w * (0.1 + 0.8 * (k / 3));
    ctx.fillRect(cx - 0.32 * s, eaves, 0.64 * s, foot - 0.5 * s - eaves);
    ctx.fillRect(cx - 0.45 * s, eaves, 0.9 * s, 0.3 * s);
    ctx.fillRect(cx - 0.45 * s, foot - 0.8 * s, 0.9 * s, 0.3 * s);
  }
  ctx.fillRect(x1 - 0.2 * s, eaves - 0.7 * s, w + 0.4 * s, 0.7 * s);
  ctx.beginPath();
  ctx.moveTo(x1 - 0.4 * s, eaves - 0.7 * s);
  ctx.lineTo((x1 + x2) / 2, top);
  ctx.lineTo(x2 + 0.4 * s, eaves - 0.7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = stone[2];
  ctx.lineWidth = Math.max(1, 0.12 * s);
  ctx.stroke();
  ctx.fillStyle = city.lit ? 'rgba(255, 214, 140, 0.8)' : stone[2];
  ctx.beginPath();
  ctx.arc((x1 + x2) / 2, top + (eaves - 0.7 * s - top) * 0.62, Math.min(0.55 * s, (eaves - top) * 0.22), 0, Math.PI * 2);
  ctx.fill();
}

/** The buildings that line the boulevard behind the line: walls, roofs and windows only, in the pale colours of what is behind. */
function drawAlong(ctx: Ctx, cam: Camera, city: CityPlan, lite: boolean, time: number): void {
  if (!city.along.length) return;
  const pal = palette(city);
  const s = cam.scale;
  const walls = new Path2D();
  const roofs = new Path2D();
  const panes = new Path2D();
  const doors = new Path2D();
  for (const b of city.along) {
    const x = cam.sx(b.x);
    const bw = b.w * s;
    if (x + bw < -4 || x > cam.width + 4) continue;
    const foot = cam.sy(b.y);
    const eaves = foot - (GROUND_FLOOR + b.floors * FLOOR) * s;
    walls.rect(x, eaves, bw, foot - eaves);
    roofs.moveTo(x, eaves);
    roofs.lineTo(x + ROOF * 0.3 * s, eaves - ROOF * s);
    roofs.lineTo(x + bw - ROOF * 0.3 * s, eaves - ROOF * s);
    roofs.lineTo(x + bw, eaves);
    roofs.closePath();
    for (const c of b.chimneys) roofs.rect(x + bw * c, eaves - (ROOF + 1) * s, 0.8 * s, 1.3 * s);
    doors.rect(x + 0.6 * s, foot - 3.0 * s, bw - 1.2 * s, 3.0 * s);
    if (lite) continue;
    const cols = Math.max(2, Math.round(b.w / 2.3));
    const pitch = bw / cols;
    for (let f = 0; f < b.floors; f++) {
      const top = eaves + (f * FLOOR + 0.55) * s;
      for (let c = 0; c < cols; c++) {
        if (city.lit && !isLit(b, f, c, time)) continue;
        panes.rect(x + pitch * (c + 0.5) - 0.5 * s, top, 1.0 * s, 1.85 * s);
      }
    }
  }
  ctx.fillStyle = pal.wall[2];
  ctx.fill(walls);
  ctx.fillStyle = pal.roof[2];
  ctx.fill(roofs);
  ctx.fillStyle = city.lit ? 'rgba(255, 214, 140, 0.3)' : 'rgba(78, 90, 114, 0.16)';
  ctx.fill(doors);
  ctx.fillStyle = pal.glass[2];
  ctx.fill(panes);
}

export const cityDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    const city = plan(scene);
    drawTower(ctx, cam, city);
    for (let row = 0; row < 3; row++) drawRow(ctx, cam, city, row, scene.lite, scene.time);
    // The haze of the city over its skyline: one veil for the three rows (the far ones are paler by
    // their own colours). Three veils, one after each row, cost three fills of the whole picture.
    const haze = ctx.createLinearGradient(0, cam.height * 0.3, 0, cam.height * 0.8);
    haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
    haze.addColorStop(1, city.night ? 'rgba(40, 34, 90, 0.34)' : city.dusk ? 'rgba(255, 208, 180, 0.4)' : 'rgba(255, 244, 226, 0.38)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, cam.height * 0.3, cam.width, cam.height * 0.7);
    // What lives behind the site: the banks and the piers, drawn next, pass in front of it.
    drawAlong(ctx, cam, city, scene.lite, scene.time);
    for (const c of city.crossings) drawCrossing(ctx, cam, city, c);
    if (city.boulevard !== null) drawTraffic(ctx, cam, scene, city.boulevard, city.night);
    if (city.basin) drawMooredBoat(ctx, cam, scene, city.basin.x1, 1, city.basin.quay, city.night);
    if (city.valley.length) drawFacades(ctx, cam, city, city.valley, scene.lite, scene.time);
    drawBelfry(ctx, cam, city, scene.lite ? 0 : scene.time);
  },

  behind(ctx, cam, scene) {
    const city = plan(scene);
    drawFacades(ctx, cam, city, city.facades, scene.lite, scene.time);
    drawFront(ctx, cam, city);
    drawArcades(ctx, cam, city, scene.level);
    drawStations(ctx, cam, city, scene.level);
    drawCarriageways(ctx, cam, city);
    drawTram(ctx, cam, city, scene.lite ? 0 : scene.time);
    if (!scene.lite) {
      drawTrees(ctx, cam, city, scene);
      drawLamps(ctx, cam, city);
      drawSigns(ctx, cam, city, scene.level);
    }
  },

  front(ctx, cam, scene) {
    const city = plan(scene);
    if (!city.tunnel) return;
    drawTunnel(ctx, cam, city, scene);
    if (!scene.lite) drawTrees(ctx, cam, { ...city, trees: city.tunnel.trees }, scene);
  },

  lamps(scene) {
    const city = plan(scene);
    if (!city.night) return [];
    return (city.lampLights ??= city.lamps.map((l) => ({ x: l.x, y: l.y + 4.65, reach: 7, power: 0.8 })));
  },

  lights(ctx, cam, scene) {
    const city = plan(scene);
    if (!city.night || scene.lite) return;
    const s = cam.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of city.lamps) {
      const x = cam.sx(l.x);
      if (x < -8 * s || x > cam.width + 8 * s) continue;
      const y = cam.sy(l.y) - 4.65 * s;
      const flicker = 0.94 + 0.06 * Math.sin(scene.time * 7 + l.x);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 5.5 * s);
      glow.addColorStop(0, `rgba(255, 214, 140, ${0.5 * flicker})`);
      glow.addColorStop(0.25, `rgba(255, 196, 120, ${0.16 * flicker})`);
      glow.addColorStop(1, 'rgba(255, 190, 110, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 5.5 * s, y - 5.5 * s, 11 * s, 11 * s);
    }
    ctx.restore();
  },
};
