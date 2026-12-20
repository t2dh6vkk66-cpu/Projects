import { WEIGHT_DROP } from './fittings';
import { FLOAT_DROP, FLOAT_RADIUS, MATERIAL_LIST, type MaterialId } from './materials';
import type { BoatId, BoatPass, WaterDef } from './types';
import { F_DECK, SETTLE_TIME, waterSurface, type World } from './world';

/**
 * The boats of a level.
 *
 * The site is seen in section: the road runs from left to right, and the water it crosses runs
 * towards the viewer. A boat therefore sails through the picture, not along it: it comes up the
 * channel from the far side, crosses the line of the bridge, and goes on past the viewer (or the
 * other way round). What the bridge has to let through is the boat's outline seen from the bow,
 * standing in its lane, from the instant its bow reaches the bridge to the instant its stern has
 * left it.
 *
 * A boat is not pushed about by anything: it keeps its lane and its speed, rides the waves of
 * the level's water, rolls with their slope, and, if any piece of the bridge is in its outline
 * while it goes through, runs into it: the test is lost.
 */

export interface BoatSpec {
  id: BoatId;
  /** From bow to stern, m: with its speed, how long it takes to go through. */
  length: number;
  /** m/s. */
  speed: number;
  /** Its greatest width, m. */
  beam: number;
  /** Its highest point above the water, m: what sailors call its air draught. */
  height: number;
  /** How deep its keel goes, m. */
  draught: number;
  /**
   * Its outline seen from the bow, in convex pieces: x from its centreline, y from its waterline
   * (x, y pairs, counter-clockwise). The first piece is the hull.
   */
  shape: number[][];
}

/** A box from (x1, y1) to (x2, y2), narrower at the top by `taper` on each side. */
const box = (x1: number, y1: number, x2: number, y2: number, taper = 0): number[] => [x1, y1, x2, y1, x2 - taper, y2, x1 + taper, y2];

export const BOAT_SPECS: Record<BoatId, BoatSpec> = {
  // A canal barge of the Freycinet gauge: long, low, its wheelhouse folded down to pass under bridges.
  barge: {
    id: 'barge',
    length: 38.5,
    speed: 5,
    beam: 5,
    height: 3.4,
    draught: 1.4,
    shape: [
      [-2.2, -1.4, 2.2, -1.4, 2.5, 1, -2.5, 1],
      box(-1.6, 1, 1.6, 3.1, 0.15),
      box(-0.9, 3.1, 0.9, 3.4),
    ],
  },
  // A sailing yacht: a narrow hull, a fin keel, and a mast a little taller than the boat is long.
  yacht: {
    id: 'yacht',
    length: 11,
    speed: 3.5,
    beam: 3.6,
    height: 13,
    draught: 1.9,
    shape: [
      [-0.9, -0.55, 0.9, -0.55, 1.8, 0.95, -1.8, 0.95],
      box(-0.14, -1.9, 0.14, -0.55),
      box(-1, 0.95, 1, 1.55, 0.2),
      box(-0.12, 1.55, 0.12, 13),
      box(-1.15, 6.9, 1.15, 7.1),
    ],
  },
  // A trawler: a high bow, a wheelhouse, a mast and the crosstree that carries its lights and aerials.
  trawler: {
    id: 'trawler',
    length: 22,
    speed: 4.5,
    beam: 6.4,
    height: 9,
    draught: 2.2,
    shape: [
      [-2.6, -2.2, 2.6, -2.2, 3.2, 1.8, -3.2, 1.8],
      box(-1.9, 1.8, 1.9, 4.4, 0.15),
      box(-0.15, 4.4, 0.15, 9),
      box(-2.1, 6.3, 2.1, 6.5),
    ],
  },
  // A three-master under sail, seen from the bow: the sails of its foremast hide the others. Widest well above the deck.
  tallship: {
    id: 'tallship',
    length: 42,
    speed: 4.5,
    beam: 8.6,
    height: 19,
    draught: 3,
    shape: [
      [-3.5, -3, 3.5, -3, 4.3, 2.4, -4.3, 2.4],
      box(-0.22, 2.4, 0.22, 19),
      [-5.4, 5.6, 5.4, 5.6, 3.2, 16.4, -3.2, 16.4],
    ],
  },
  // A coaster with two tiers of containers on deck, the bridge and the funnel behind them.
  coaster: {
    id: 'coaster',
    length: 60,
    speed: 6,
    beam: 11.2,
    height: 13.5,
    draught: 3.6,
    shape: [
      [-5, -3.6, 5, -3.6, 5.6, 3.2, -5.6, 3.2],
      box(-4.95, 3.2, 4.95, 8.4),
      box(-3.1, 8.4, 3.1, 11.4, 0.2),
      box(-0.35, 11.4, 0.35, 13.5),
    ],
  },
};

/** How thick a piece of the bridge is to a boat, by material: half its width as drawn, m. A piece of deck hangs under the line of its joints. */
const THICKNESS: Record<MaterialId, number> = { road: 0.15, wood: 0.1, steel: 0.085, cable: 0.035, maincable: 0.07, girder: 0.17, piston: 0.12, damper: 0.05, stone: 0.4, ashlar: 0.8 };
/** The same by the number a material has in the engine, whatever that number is. */
const HALF_WIDTH = MATERIAL_LIST.map((m) => THICKNESS[m.id]);
/** How much of the slope of the waves a boat takes as roll: it is ballasted, and does not lie on the water like a plank. */
const ROLL_SHARE = 0.6;

export type BoatState = 'coming' | 'crossing' | 'through' | 'wrecked';

export class Boat {
  readonly index: number;
  readonly pass: BoatPass;
  readonly spec: BoatSpec;
  readonly dir: 1 | -1;
  readonly speed: number;
  /** Seconds of the test at which its bow reaches the line of the bridge, and at which its stern has left it. */
  readonly enter: number;
  readonly leave: number;

  /** Where its waterline crosses its centreline, and how far it leans (radians, counter-clockwise). */
  x: number;
  y = 0;
  roll = 0;
  state: BoatState = 'coming';
  /** How far its bow is past the line of the bridge, m: negative while it is on its way. It stops counting when the boat is wrecked. */
  run = 0;
  /** Its outline where it stands, piece by piece (x, y pairs in metres), and the box that holds it. */
  readonly outline: Float64Array[];
  minX = 0;
  maxX = 0;
  minY = 0;
  maxY = 0;
  /** Where it met the bridge, if it did, and what it met: a member of the world, or -1 for a float or a counterweight. */
  hitX = 0;
  hitY = 0;
  hit = -1;

  constructor(index: number, pass: BoatPass) {
    this.index = index;
    this.pass = pass;
    this.spec = BOAT_SPECS[pass.type];
    this.dir = pass.dir ?? 1;
    this.speed = pass.speed ?? this.spec.speed;
    this.enter = SETTLE_TIME + Math.max(0, pass.time);
    this.leave = this.enter + this.spec.length / this.speed;
    this.x = pass.x;
    this.outline = this.spec.shape.map((piece) => new Float64Array(piece.length));
  }

  /** Stands the boat on the water as it is at an instant, and works out its outline there. */
  place(world: World, t: number): void {
    const water = world.level.water;
    if (water) ride(water, this.x, this.spec.beam, t, this);
    standOutline(this.spec, this.x, this.y, this.roll, this.outline, this);
  }
}

/** How a hull rides the water in its lane at an instant: the height of its waterline, the mean of the water across its beam, and its roll. */
export function ride(water: WaterDef, x: number, beam: number, t: number, out: { y: number; roll: number }): void {
  const half = beam / 2;
  const left = waterSurface(water, x - half, t);
  const right = waterSurface(water, x + half, t);
  out.y = (left + 2 * waterSurface(water, x, t) + right) / 4;
  out.roll = ROLL_SHARE * Math.atan2(right - left, beam);
}

/** Writes the outline of a boat standing at (x, y) and leaning by `roll` into `out`, and the box that holds it into `box`. */
export function standOutline(spec: BoatSpec, x: number, y: number, roll: number, out: Float64Array[], bounds: { minX: number; maxX: number; minY: number; maxY: number }): void {
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  bounds.minX = Infinity;
  bounds.maxX = -Infinity;
  bounds.minY = Infinity;
  bounds.maxY = -Infinity;
  spec.shape.forEach((piece, k) => {
    const to = out[k];
    for (let i = 0; i < piece.length; i += 2) {
      const px = x + cos * piece[i] - sin * piece[i + 1];
      const py = y + sin * piece[i] + cos * piece[i + 1];
      to[i] = px;
      to[i + 1] = py;
      if (px < bounds.minX) bounds.minX = px;
      if (px > bounds.maxX) bounds.maxX = px;
      if (py < bounds.minY) bounds.minY = py;
      if (py > bounds.maxY) bounds.maxY = py;
    }
  });
}

function pointSegment2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let u = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  const qx = px - ax - u * dx;
  const qy = py - ay - u * dy;
  return qx * qx + qy * qy;
}

/** Square of the distance between two segments: 0 when they cross. */
export function segmentGap2(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(pointSegment2(ax, ay, cx, cy, dx, dy), pointSegment2(bx, by, cx, cy, dx, dy), pointSegment2(cx, cy, ax, ay, bx, by), pointSegment2(dx, dy, ax, ay, bx, by));
}

/** Is a point inside a convex piece given counter-clockwise? */
function inside(px: number, py: number, piece: ArrayLike<number>): boolean {
  const n = piece.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    if ((piece[j] - piece[i]) * (py - piece[i + 1]) - (piece[j + 1] - piece[i + 1]) * (px - piece[i]) < 0) return false;
  }
  return true;
}

/** Square of the distance from a segment to a convex piece: 0 when it touches it or lies in it. */
function pieceGap2(ax: number, ay: number, bx: number, by: number, piece: ArrayLike<number>): number {
  if (inside(ax, ay, piece) || inside(bx, by, piece)) return 0;
  let best = Infinity;
  const n = piece.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const gap = segmentGap2(ax, ay, bx, by, piece[i], piece[i + 1], piece[j], piece[j + 1]);
    if (gap < best) best = gap;
  }
  return best;
}

/** What a boat's outline is nearest to: how far (negative once they overlap), where, and which member (-1 for a float or a counterweight). */
export interface Clearance {
  gap: number;
  x: number;
  y: number;
  member: number;
}

/**
 * How near the bridge, as it stands in a world, comes to an outline: the narrowest gap between
 * any piece of it and any piece of the bridge, floats and counterweights included. Pieces further
 * than `reach` are not looked at, and the gap is then reported as `reach`.
 */
export function clearance(world: World, outline: readonly ArrayLike<number>[], bounds: { minX: number; maxX: number; minY: number; maxY: number }, reach = 0): Clearance {
  const { x, y, ma, mb, mMat, mFlags, mBroken, floatR } = world;
  const found: Clearance = { gap: reach, x: 0, y: 0, member: -1 };
  const look = (ax: number, ay: number, bx: number, by: number, half: number, member: number): void => {
    const room = half + Math.max(0, found.gap);
    if ((ax < bounds.minX - room && bx < bounds.minX - room) || (ax > bounds.maxX + room && bx > bounds.maxX + room)) return;
    if ((ay < bounds.minY - room && by < bounds.minY - room) || (ay > bounds.maxY + room && by > bounds.maxY + room)) return;
    for (const piece of outline) {
      const gap = Math.sqrt(pieceGap2(ax, ay, bx, by, piece)) - half;
      if (gap < found.gap) {
        found.gap = gap;
        found.member = member;
        // Where along the piece of bridge: its end that is in the outline, or its middle.
        const first = inside(ax, ay, piece);
        const second = inside(bx, by, piece);
        found.x = first === second ? 0.5 * (ax + bx) : first ? ax : bx;
        found.y = first === second ? 0.5 * (ay + by) : first ? ay : by;
      }
    }
  };
  for (let m = 0; m < world.nMembers; m++) {
    if (mBroken[m]) continue;
    const a = ma[m];
    const b = mb[m];
    const half = HALF_WIDTH[mMat[m]] ?? 0.08;
    let ax = x[a];
    let ay = y[a];
    let bx = x[b];
    let by = y[b];
    if (mFlags[m] & F_DECK) {
      // The deck is drawn under the line of its joints: so is what a mast would meet.
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const s = dx >= 0 ? half / len : -half / len;
      ax += dy * s;
      ay -= dx * s;
      bx += dy * s;
      by -= dx * s;
    }
    look(ax, ay, bx, by, half, m);
  }
  for (let i = 0; i < world.nNodes; i++) {
    if (floatR[i] > 0) look(x[i], y[i] - FLOAT_DROP, x[i], y[i] - FLOAT_DROP, FLOAT_RADIUS, -1);
  }
  for (const w of world.hydraulics?.weights ?? []) {
    const mid = y[w.node] - WEIGHT_DROP - w.side / 2;
    look(x[w.node] - w.side / 2, mid, x[w.node] + w.side / 2, mid, w.side / 2, -1);
  }
  return found;
}

export class Boats {
  readonly list: Boat[];
  private readonly world: World;

  constructor(world: World, passes: readonly BoatPass[]) {
    this.world = world;
    this.list = passes.map((pass, i) => new Boat(i, pass));
    for (const boat of this.list) {
      boat.run = -boat.speed * boat.enter;
      boat.place(world, 0);
    }
  }

  /** Has every boat gone through (or come to grief)? */
  get through(): boolean {
    for (const boat of this.list) if (boat.state === 'coming' || boat.state === 'crossing') return false;
    return true;
  }

  /**
   * End of a step: every boat is put where it is now, and one that is going through is checked
   * against the bridge every eighth step (a bar moves a millimetre or two in that time). The
   * first to touch anything ends the test.
   */
  sail(): void {
    const world = this.world;
    const t = world.time;
    const check = (world.steps & 7) === 0;
    for (const boat of this.list) {
      if (boat.state === 'wrecked') {
        // It stays where it struck, and goes on riding the water there.
        if (check) boat.place(world, t);
        continue;
      }
      boat.run = boat.speed * (t - boat.enter);
      if (boat.state === 'through') continue;
      if (t < boat.enter) {
        if (check) boat.place(world, t);
        continue;
      }
      if (t > boat.leave) {
        boat.state = 'through';
        continue;
      }
      boat.state = 'crossing';
      if (!check) continue;
      boat.place(world, t);
      const met = clearance(world, boat.outline, boat);
      if (met.gap >= 0) continue;
      boat.state = 'wrecked';
      boat.hitX = met.x;
      boat.hitY = met.y;
      boat.hit = met.member;
      world.events.push({ type: 'crash', t, boat: boat.index, x: met.x, y: met.y, member: met.member });
      if (world.status === 'running') {
        world.status = 'failed';
        world.failReason = 'boat';
        world.endTime = t;
      }
    }
  }
}
