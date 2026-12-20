import { LOCK_DRAW, LOCK_REACH, LOCK_TIME, WEIGHT_DENSITY, WEIGHT_DROP, actuatorForce, actuatorOf, actuatorSpeed, clampWeight, pistonPace, strokeOf, weightSide, type Actuator } from './fittings';
import type { Design, DesignMember, Stage, Vec2 } from './types';
import { nodeKey } from './types';
import { RHO_WATER, SETTLE_TIME, waterSurface, type World } from './world';

/**
 * A bridge that moves.
 *
 * Nothing here turns a leaf or lifts a span by decree. The bridge is the same pin-jointed
 * structure as any other, and four things are added to it:
 *
 * - a piston is a bar whose length at rest changes, at a finite speed, when the bridge is told to
 *   open or to close. While it moves it can push or pull no harder than its pump allows: asked
 *   for more, it stops where it is. The rest of the time it is a bar like any other, and breaks
 *   like one;
 * - a winch is the same thing made of cable: it shortens when the bridge opens, faster and
 *   further than a piston, and like any cable it can only pull. What it has hauled up comes down
 *   again because it is heavy, as slowly as the winch pays its cable out;
 * - a lock is a joint cut in two. While the bridge is closed a stiff link holds the two sides
 *   together, as a pin would. When the bridge is told to open the link lets go first, easing what
 *   it carried onto the rest of the bridge; then the pistons set off, and nothing holds the two
 *   sides. It takes hold again when the bridge closes, as soon as they have come back within its
 *   reach;
 * - a hinge is a joint where the deck is not continuous: it folds there freely;
 * - a counterweight is a mass on a joint.
 *
 * A leaf turns because it is held by one joint and pushed by a piston; it swings when the piston
 * stops because it has mass; it needs less of its piston when a counterweight balances it because
 * moments add up. All of that is the engine's ordinary mechanics.
 */

/** Stiffness of the link a lock puts between its two sides, N/m: under the shear of a lorry's axle it gives two millimetres. */
const LOCK_STIFFNESS = 2e7;
const LOCK_DAMPING = 0.5;
/**
 * How fast a lock that is letting go lets its two sides part under the whole of what it carried,
 * m/s: it eases its load down, as a jack would, and brakes in proportion to that load. Let go of
 * freely, a counterweight of some tonnes drops onto its arm, and the whole bridge is swinging
 * before a piston has moved.
 */
const LOCK_LOWERING = 0.6;
/** Two sides nearer than this are together: the lock is a pin, m. */
const SHUT = 0.002;
/**
 * What a piston opposes to a change of its length other than the one it is making, N·s/m: oil
 * forced through its valves, the rub of its seals. It is what calms a leaf that swings on its
 * piston after a stop. Against a light joint it is capped, as every drag in the engine is, so
 * that it never reverses a motion within one step; the cap is that of the game's step at any
 * step, so that a finer step refines the same piston.
 */
const PISTON_DAMPING = 150e3;
const GAME_STEP = 1 / 2400;
/** A piston that has not been able to move for this long has stalled, s. */
const STALL_TIME = 0.4;
/** Above this share of what it can push with, a piston slows down; at the whole of it, it stops. */
const PUSH_KNEE = 0.9;

/** Which half of each lock every member is attached to. */
export interface LockParts {
  /** For each member, the half its first end is on and the half its second end is on: 0 where that joint is not a lock. */
  halves: Int32Array;
  /** How many halves each lock has, in the order of the design: one for a lock that parts nothing. */
  counts: number[];
}

/**
 * Cuts the bridge at its locks: says, for every member that ends on a lock, which side of it the
 * member is on.
 *
 * A lock parts what comes to it from the left from what comes to it from the right. A piece that
 * stands straight above or below it (a post, a hanger) goes with the side it belongs to: the one
 * a chain of members joins it to without passing through a lock or an anchor. If there is none,
 * it is a side of its own: a seat the others rest on, or hang from, while the bridge is closed.
 *
 * On an anchor, a lock frees what rests on it in one piece: the anchor is the seat of the bridge.
 * Where the deck leaves that anchor one way only, the bridge is what leaves it that way, what
 * stands upright there as part of it (an end post), and whatever is there to move it (a piston,
 * the cable of a winch, from wherever they come). The rest stays on the anchor: the leg of a
 * tower, a strut that goes the other way are not what the lock is there to let go of.
 */
export function lockParts(anchors: readonly Vec2[], members: readonly DesignMember[], locks: readonly Vec2[]): LockParts | null {
  if (!locks.length) return null;
  const lockAt = new Map<string, number>();
  locks.forEach((l, i) => {
    const key = nodeKey(l.x, l.y);
    if (!lockAt.has(key)) lockAt.set(key, i);
  });
  const anchored = new Set(anchors.map((a) => nodeKey(a.x, a.y)));
  const cut = (key: string): boolean => anchored.has(key) || lockAt.has(key);

  // Members joined by a joint that is neither a lock nor an anchor are of one piece. A piston or a
  // winch joins nothing: it is what moves one piece against another.
  const parent = members.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const seen = new Map<string, number>();
  const keys = members.map((m) => [nodeKey(m.x1, m.y1), nodeKey(m.x2, m.y2)] as const);
  members.forEach((m, i) => {
    if (actuatorOf(m.mat)) return;
    for (const key of keys[i]) {
      if (cut(key)) continue;
      const other = seen.get(key);
      if (other === undefined) seen.set(key, i);
      else parent[find(i)] = find(other);
    }
  });

  interface End {
    member: number;
    end: 0 | 1;
    /** Which way the member leaves the lock: -1 to the left, +1 to the right, 0 straight up or down. */
    side: number;
  }
  const ends: End[][] = locks.map(() => []);
  members.forEach((m, i) => {
    const first = lockAt.get(keys[i][0]);
    const second = lockAt.get(keys[i][1]);
    if (first !== undefined) ends[first].push({ member: i, end: 0, side: Math.sign(m.x2 - m.x1) });
    if (second !== undefined) ends[second].push({ member: i, end: 1, side: Math.sign(m.x1 - m.x2) });
  });

  const halves = new Int32Array(members.length * 2);
  const counts = locks.map(() => 1);
  locks.forEach((l, li) => {
    const key = nodeKey(l.x, l.y);
    if (lockAt.get(key) !== li) return;
    const list = ends[li];
    if (anchored.has(key)) {
      // Which way the deck leaves the anchor: one way only, and that is the bridge.
      let way = 0;
      let both = false;
      for (const e of list) {
        if (members[e.member].mat !== 'road' || e.side === 0) continue;
        if (way !== 0 && way !== e.side) both = true;
        way = e.side;
      }
      let freed = 0;
      for (const e of list) {
        const goes = way === 0 || both || e.side === way || actuatorOf(members[e.member].mat) !== null ? true : e.side === -way ? false : list.some((o) => o.side === way && find(o.member) === find(e.member));
        halves[e.member * 2 + e.end] = goes ? 1 : 0;
        if (goes) freed++;
      }
      counts[li] = freed ? 2 : 1;
      return;
    }
    let n = 0;
    // The half of each side (-1, +1), and of what stands upright with no side to go with (0).
    const ofSide = new Map<number, number>();
    const sideOf = (side: number): number => {
      let half = ofSide.get(side);
      if (half === undefined) {
        half = n++;
        ofSide.set(side, half);
      }
      return half;
    };
    for (const e of list) if (e.side !== 0) halves[e.member * 2 + e.end] = sideOf(e.side);
    for (const e of list) {
      if (e.side !== 0) continue;
      const piece = find(e.member);
      const kin = list.find((o) => o.side !== 0 && find(o.member) === piece);
      halves[e.member * 2 + e.end] = sideOf(kin ? kin.side : 0);
    }
    counts[li] = Math.max(1, n);
  });
  return { halves, counts };
}

/** A piston of the bridge under test, or a winch. */
export interface Piston {
  /** Its member in the world. */
  member: number;
  /** What it is: a winch is a piston made of cable. */
  kind: Actuator;
  /** What it can push or pull with while it moves, N. */
  push: number;
  /** Its length as drawn, with the bridge closed, m. */
  closed: number;
  /** What it adds to that length once the bridge is open, m: negative if it shortens. */
  stroke: number;
  /** Which of the site's moving bridges it belongs to. */
  mover: number;
  /** How far it has gone, from 0 (closed) to 1 (open). */
  u: number;
  /** How fast it is going, in shares of its stroke per second. */
  rate: number;
  /** How long it has been on its way since its last order, s: the time it was held back does not count. */
  clock: number;
  /** How fast its length at rest is changing at this step, m/s: positive when it lengthens. */
  speed: number;
  /** On its way to its mark. */
  moving: boolean;
  /** Asked for more than it can push or pull with: it has stopped short of its mark. */
  stalled: boolean;
  stallTime: number;
  /** When it first stalled, in seconds of the test, and how far it had got; -1 if it never has. */
  stalledAt: number;
  stalledU: number;
  /** What it is pushing or pulling against right now, as a share of what it can: 0 when it is at rest or when its load helps it along. */
  effort: number;
  /** The work it has done on the bridge since the test began, J: what it gave while lifting, less what it took back while braking. */
  work: number;
  /** The most the bridge, still whole, has pulled it along while it was opening, N: a bridge that opens by itself has more counterweight than leaf. */
  hauled: number;
}

/** A lock of the bridge under test. */
export interface Lock {
  /** Where the design puts it. */
  x: number;
  y: number;
  /** The nodes it holds together, one for each side; the first is the one the others are tied to (the anchor, for a lock on an anchor). */
  nodes: number[];
  mover: number;
  /** It has hold of its sides: they can come together, and no longer part. */
  held: boolean;
  /** It has them together: it is a pin again. */
  shut: boolean;
  /** What is left of its hold while it lets go, from 1 to 0 over `LOCK_TIME`. */
  grip: number;
  /** How far apart its sides are right now, m. */
  gap: number;
  /** The shear it carries, N (smoothed like a member's force). */
  force: number;
  /** When it last let go, and when it last took hold, in seconds of the test; -1 if never. */
  freed: number;
  caught: number;
  /**
   * How far from the first side each other side may still be, m. A lock that has just caught
   * does not pull: it stops its sides from parting any further than they are, follows them in as
   * they come together, and closes on them at `LOCK_DRAW`. At 0 it is a pin.
   */
  play: Float64Array;
  /** What it was carrying for each side when it began to let go, N: it hands that over little by little, not all at once. */
  holdX: Float64Array;
  holdY: Float64Array;
  damping: Float64Array;
  /** What it opposes to each of its sides parting from the first while it lets go, N·s/m. */
  ease: Float64Array;
  /** The most that may be: what the lightest of the two joints can take in a step. */
  most: Float64Array;
}

/** A counterweight of the bridge under test. */
export interface Hung {
  node: number;
  mass: number;
  /** Side of the block, m. */
  side: number;
}

/** One of the site's moving bridges: the pistons and locks that obey the same orders. */
export interface Mover {
  /** The last order it was given. */
  open: boolean;
  /** When that order was given, in seconds of the test; -1 before the first. */
  since: number;
  /** Full speed, in shares of a stroke per second: the pace of the slowest of its pistons and winches at their own full speed (see `fullPace`). */
  rate: number;
  /** Every piston is back on its closed mark. */
  home: boolean;
  /** Every piston has reached its open mark. */
  out: boolean;
  /** How far open it is, from 0 to 1: the least advanced of its pistons. */
  progress: number;
  /** Told to open, its locks have not let go yet: its pistons wait for them. */
  waiting: boolean;
}

/** An order as it was given to one moving bridge, and when that bridge had carried it out. */
export interface Order {
  t: number;
  open: boolean;
  mover: number;
  /** When it was open with every piston on its mark, or closed with every lock a pin again; -1 while it is not. */
  done: number;
}

/** Which of a site's moving bridges stands at an abscissa: the one whose stretch holds it, or the nearest. */
export function moverOf(zones: readonly { x1: number; x2: number }[], x: number): number {
  let best = 0;
  let gap = Infinity;
  zones.forEach((z, i) => {
    const d = x < z.x1 ? z.x1 - x : x > z.x2 ? x - z.x2 : 0;
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  return best;
}

export class Hydraulics {
  readonly pistons: Piston[] = [];
  readonly locks: Lock[] = [];
  readonly weights: Hung[] = [];
  readonly movers: Mover[];
  /** 1 for the nodes where the deck folds freely: those fitted with a hinge, and the anchors a moving stretch of deck passes over. */
  readonly hinged: Uint8Array;
  /** 1 for the nodes that are fitted with a hinge. */
  readonly fitted: Uint8Array;
  /** For each member of the world, the piston it is (its index + 1), or 0. */
  readonly pistonOf: Int32Array;
  /** For each node that is the free side of a lock on an anchor, that anchor's node + 1; 0 for the others. */
  private readonly socket: Int32Array;
  /** How many of the level's orders have been given. */
  given = 0;
  /** Every order given so far, bridge by bridge, in the order they were given. */
  readonly log: Order[] = [];
  private readonly world: World;
  private readonly stages: readonly Stage[];
  private readonly zones: readonly { x1: number; x2: number }[];
  private primed = false;

  /**
   * Fits the moving parts to a world that has just laid out its nodes and members, before it
   * settles the mass of each node: the counterweights are added to the weight of their joints,
   * and the stiffness of the locks to `sumK`, which that mass has to match. Returns null for a
   * bridge with nothing that moves.
   */
  static attach(world: World, design: Design, all: readonly DesignMember[], parts: LockParts | null, sumK: Float64Array): Hydraulics | null {
    if (!parts && !design.weights?.length && !design.hinges?.length && !all.some((m) => actuatorOf(m.mat) !== null)) return null;
    return new Hydraulics(world, design, all, parts, sumK);
  }

  private constructor(world: World, design: Design, all: readonly DesignMember[], parts: LockParts | null, sumK: Float64Array) {
    this.world = world;
    const level = world.level;
    this.stages = level.stages ?? [];
    this.zones = level.movers?.length ? level.movers : [{ x1: -Infinity, x2: Infinity }];
    this.movers = this.zones.map(() => ({ open: false, since: -1, rate: 0, home: true, out: false, progress: 0, waiting: false }));
    this.hinged = new Uint8Array(world.x.length);
    this.fitted = new Uint8Array(world.x.length);
    this.pistonOf = new Int32Array(world.ma.length);
    this.socket = new Int32Array(world.nNodes);

    for (let m = 0; m < world.nMembers; m++) {
      const source = all[world.mSource[m]];
      const kind = actuatorOf(source.mat);
      if (!kind) continue;
      const stroke = strokeOf(source);
      const mover = this.moverAt(0.5 * (source.x1 + source.x2));
      this.pistonOf[m] = this.pistons.length + 1;
      this.pistons.push({ member: m, kind, push: actuatorForce(kind), closed: world.mL0[m], stroke, mover, u: 0, rate: 0, clock: 0, speed: 0, moving: false, stalled: false, stallTime: 0, stalledAt: -1, stalledU: 0, effort: 0, work: 0, hauled: 0 });
    }
    this.movers.forEach((_, i) => this.pace(i));

    for (const w of design.weights ?? []) {
      // On a lock that sits on an anchor, the weight hangs from the side that lifts.
      let node = world.nodeAt(w.x, w.y);
      if (node >= 0 && world.fixed[node]) node = world.nodeAt(w.x, w.y, 1);
      if (node < 0 || world.fixed[node]) continue;
      const mass = clampWeight(w.mass);
      world.gmass[node] += mass;
      this.weights.push({ node, mass, side: weightSide(mass) });
    }

    for (const h of design.hinges ?? []) {
      const node = world.nodeAt(h.x, h.y);
      if (node >= 0) this.hinged[node] = this.fitted[node] = 1;
    }
    // An anchor is a pin. Where the deck of a stretch that moves passes over one, it turns about it
    // freely: that joint is the axis of a leaf, whatever the deck does on the other side of it.
    if (level.movers?.length) {
      for (let i = 0; i < world.nNodes; i++) {
        if (world.fixed[i] && level.movers.some((z) => world.x[i] > z.x1 - 1e-6 && world.x[i] < z.x2 + 1e-6)) this.hinged[i] = 1;
      }
    }

    (design.locks ?? []).forEach((l, i) => {
      const count = parts?.counts[i] ?? 1;
      const nodes: number[] = [];
      for (let half = 0; half < count; half++) {
        const node = world.nodeAt(l.x, l.y, half);
        if (node >= 0) nodes.push(node);
      }
      // A lock with a single side parts nothing: the joint is a joint.
      if (nodes.length < 2) return;
      sumK[nodes[0]] += LOCK_STIFFNESS * (nodes.length - 1);
      for (let k = 1; k < nodes.length; k++) {
        sumK[nodes[k]] += LOCK_STIFFNESS;
        if (world.fixed[nodes[0]]) this.socket[nodes[k]] = nodes[0] + 1;
      }
      const n = nodes.length;
      this.locks.push({
        x: l.x,
        y: l.y,
        nodes,
        mover: this.moverAt(l.x),
        held: true,
        shut: true,
        grip: 1,
        gap: 0,
        force: 0,
        freed: -1,
        caught: -1,
        play: new Float64Array(n),
        holdX: new Float64Array(n),
        holdY: new Float64Array(n),
        damping: new Float64Array(n),
        ease: new Float64Array(n),
        most: new Float64Array(n),
      });
    });
  }

  private moverAt(x: number): number {
    return moverOf(this.zones, x);
  }

  /** Sets the full pace of a moving bridge: everything that moves it arrives together, and none goes faster than it can. */
  private pace(mover: number): void {
    let pace = Infinity;
    for (const p of this.pistons) if (p.mover === mover && p.stroke !== 0) pace = Math.min(pace, actuatorSpeed(p.kind) / Math.abs(p.stroke));
    this.movers[mover].rate = Number.isFinite(pace) ? pace : 0;
  }

  /**
   * Is this node the free side of a lock, still in the socket the ground has for it? The edge of
   * a quay is cut away where a lock sits: within the reach of the lock, the end of the bridge
   * comes and goes without touching the stone, whichever side of the edge it was drawn a hair on.
   */
  seated(node: number): boolean {
    const anchor = this.socket[node] - 1;
    if (anchor < 0) return false;
    const { x, y } = this.world;
    return Math.hypot(x[node] - x[anchor], y[node] - y[anchor]) < LOCK_REACH;
  }

  /** The damping of each lock and of each piston, worked out once the world has settled the mass of its nodes. */
  private prime(): void {
    const { mass, fixed, ma, mb, mC } = this.world;
    for (const p of this.pistons) {
      // A winch has no oil to force through a valve: its cable is damped as any cable is.
      if (p.kind === 'winch') continue;
      const a = ma[p.member];
      const b = mb[p.member];
      const reduced = fixed[a] && fixed[b] ? 0 : fixed[a] ? mass[b] : fixed[b] ? mass[a] : (mass[a] * mass[b]) / (mass[a] + mass[b]);
      mC[p.member] = this.world.conservative ? 0 : Math.min(PISTON_DAMPING, (0.4 * reduced) / Math.max(this.world.dt, GAME_STEP));
    }
    for (const lock of this.locks) {
      const a = lock.nodes[0];
      for (let k = 1; k < lock.nodes.length; k++) {
        const b = lock.nodes[k];
        const reduced = fixed[a] ? mass[b] : (mass[a] * mass[b]) / (mass[a] + mass[b]);
        lock.damping[k] = this.world.conservative ? 0 : 2 * LOCK_DAMPING * Math.sqrt(LOCK_STIFFNESS * reduced);
        lock.most[k] = this.world.conservative ? 0 : (0.4 * reduced) / Math.max(this.world.dt, GAME_STEP);
      }
    }
    this.primed = true;
  }

  /** Gives an order to the moving bridges it is meant for. */
  private order(stage: Stage, index: number, t: number): void {
    const world = this.world;
    this.movers.forEach((mover, i) => {
      if (stage.bridge !== undefined && stage.bridge !== i) return;
      if (mover.open === stage.open) return;
      mover.open = stage.open;
      mover.since = t;
      for (const p of this.pistons) if (p.mover === i) p.clock = 0;
      this.log.push({ t, open: stage.open, mover: i, done: -1 });
    });
    world.events.push({ type: 'stage', t, stage: index, open: stage.open });
  }

  /** Opens or closes every moving bridge at once, outside the level's own orders: how the bridge is shown open on the plan. */
  command(open: boolean): void {
    this.order({ time: 0, open }, -1, this.world.time);
  }

  /**
   * Gives a piston another stroke in a bridge that is already standing: it keeps the length it
   * has, and sets off from there for its new mark. How the plan follows the player's hand on the
   * stroke without drawing the bridge afresh. Neither the old stroke nor the new may be nothing.
   */
  restroke(index: number, stroke: number): void {
    const p = this.pistons[index];
    if (!p || p.stroke === stroke || p.stroke === 0 || stroke === 0) return;
    const length = p.closed + p.stroke * p.u;
    p.stroke = stroke;
    p.u = (length - p.closed) / stroke;
    p.clock = 0;
    p.stalled = false;
    p.stallTime = 0;
    this.pace(p.mover);
  }

  /**
   * Start of a step: gives the orders whose time has come, moves the pistons, and lets the locks
   * take hold or let go. The forces of the locks are added in `forces`, with the others.
   */
  drive(): void {
    const world = this.world;
    const t = world.time;
    const dt = world.dt;
    if (!this.primed) this.prime();
    while (this.given < this.stages.length && t >= SETTLE_TIME + this.stages[this.given].time) {
      this.order(this.stages[this.given], this.given, t);
      this.given++;
    }

    const { mL0, mLen, mK, mBroken, mPeak } = world;
    for (const mover of this.movers) mover.waiting = false;
    for (const lock of this.locks) {
      const mover = this.movers[lock.mover];
      if (mover.open && (lock.held || lock.grip > 0)) mover.waiting = true;
    }
    for (const mover of this.movers) {
      mover.home = true;
      mover.out = true;
      // With no piston to wait for, a moving bridge is wherever its last order put it.
      mover.progress = mover.rate > 0 ? 1 : mover.open ? 1 : 0;
    }
    for (const p of this.pistons) {
      const mover = this.movers[p.mover];
      const m = p.member;
      p.speed = 0;
      if (mBroken[m]) {
        // A piston that has given way will never be back on its mark.
        mover.home = false;
        mover.out = false;
        mover.progress = Math.min(mover.progress, p.u);
        p.moving = false;
        p.effort = 0;
        continue;
      }
      const target = mover.open ? 1 : 0;
      const left = target - p.u;
      if (left === 0 || p.stroke === 0) {
        p.rate = 0;
        p.effort = 0;
        // On its mark it is not held back by anything: one that stalled before it had moved at all is home as soon as it is told to close.
        p.stalled = false;
        p.stallTime = 0;
        p.moving = left !== 0 && p.stroke !== 0;
        if (p.stroke !== 0) {
          if (p.u !== 0) mover.home = false;
          if (p.u !== 1) mover.out = false;
          mover.progress = Math.min(mover.progress, p.u);
        }
        continue;
      }
      const way = left > 0 ? 1 : -1;
      if (way > 0 && mover.waiting) {
        // Told to open, it waits for the locks of its bridge to have let go: it does not push against them.
        // What they let go of may already be pulling it along.
        const along = (p.stroke > 0 ? 1 : -1) * mK[m] * (mLen[m] - mL0[m]);
        if (world.breaks.length === 0 && along > p.hauled) p.hauled = along;
        p.rate = 0;
        p.effort = 0;
        p.moving = true;
        if (p.u !== 0) mover.home = false;
        mover.out = false;
        mover.progress = Math.min(mover.progress, p.u);
        continue;
      }
      // Its force as the last step left it: negative when it is squeezed. A cable that hangs slack carries none.
      const force = p.kind === 'winch' ? Math.max(0, mK[m] * (mLen[m] - mL0[m])) : mK[m] * (mLen[m] - mL0[m]);
      // What it has to overcome: the squeeze when it lengthens, the pull when it shortens. A load that goes its way is held back, not fought.
      const against = way * p.stroke > 0 ? -force : force;
      const share = against / p.push;
      const flow = share <= PUSH_KNEE ? 1 : share >= 1 ? 0 : (1 - share) / (1 - PUSH_KNEE);
      // It gets going gently, runs at full speed, and stops gently on its mark (see `pistonPace`);
      // a piston that is held back takes that much longer over all of it.
      p.rate = pistonPace(mover.rate, p.clock, Math.abs(left), way > 0) * flow;
      p.clock += flow * dt;
      const step = Math.min(Math.abs(left), p.rate * dt);
      p.u += way * step;
      if (Math.abs(target - p.u) < 1e-12) p.u = target;
      const length = p.closed + p.stroke * p.u;
      p.work -= force * (length - mL0[m]);
      p.speed = (length - mL0[m]) / dt;
      mL0[m] = length;
      p.moving = p.u !== target;
      p.effort = share > 0 ? Math.min(1, share) : 0;
      // (While the bridge is whole: what is left of a broken one pulls any way it falls.)
      if (way > 0 && world.breaks.length === 0 && -against > p.hauled) p.hauled = -against;
      // A piston that strains is near its limit, as a bar near its strength is: the gauge shows it.
      if (p.effort > mPeak[m]) mPeak[m] = p.effort;
      if (flow < 0.05) {
        p.stallTime += dt;
        if (p.stallTime > STALL_TIME && !p.stalled) {
          p.stalled = true;
          if (p.stalledAt < 0) {
            p.stalledAt = t;
            p.stalledU = p.u;
          }
          world.events.push({ type: 'stall', t, member: m, x: 0.5 * (world.x[world.ma[m]] + world.x[world.mb[m]]), y: 0.5 * (world.y[world.ma[m]] + world.y[world.mb[m]]) });
        }
      } else {
        p.stallTime = 0;
        p.stalled = false;
      }
      if (p.u !== 0) mover.home = false;
      if (p.u !== 1) mover.out = false;
      mover.progress = Math.min(mover.progress, p.u);
    }

    const { x, y } = world;
    const slip = dt / LOCK_TIME;
    const draw = LOCK_DRAW * dt;
    this.locks.forEach((lock, index) => {
      const mover = this.movers[lock.mover];
      const a = lock.nodes[0];
      let gap = 0;
      for (let k = 1; k < lock.nodes.length; k++) {
        const b = lock.nodes[k];
        gap = Math.max(gap, Math.hypot(x[b] - x[a], y[b] - y[a]));
      }
      lock.gap = gap;
      if (mover.open) {
        if (lock.held) {
          // The bar is drawn: what the lock carries passes to the rest of the bridge over the time that takes.
          lock.held = false;
          lock.shut = false;
          lock.freed = t;
          lock.grip = 1;
          for (let k = 1; k < lock.nodes.length; k++) {
            const b = lock.nodes[k];
            const far = Math.hypot(x[b] - x[a], y[b] - y[a]);
            const pull = far > lock.play[k] && far > 0 ? (LOCK_STIFFNESS * (far - lock.play[k])) / far : 0;
            lock.holdX[k] = pull * (x[b] - x[a]);
            lock.holdY[k] = pull * (y[b] - y[a]);
            lock.ease[k] = Math.min(Math.hypot(lock.holdX[k], lock.holdY[k]) / LOCK_LOWERING, lock.most[k]);
          }
          world.events.push({ type: 'lock', t, lock: index, x: x[a], y: y[a], locked: false });
        }
      } else if (!lock.held && gap <= LOCK_REACH) {
        // The bar finds its socket. The lock does so as soon as the two sides are within its reach,
        // even if the pistons have a little way to go: a leaf that holds itself up would sag past
        // its seat, and the lock is that seat.
        lock.held = true;
        for (let k = 1; k < lock.nodes.length; k++) lock.play[k] = Math.hypot(x[lock.nodes[k]] - x[a], y[lock.nodes[k]] - y[a]);
      }
      if (lock.held && !lock.shut) {
        // It follows its sides in as they come together, and never lets them part again. Once the
        // pistons are home it closes on them at its own pace; before that it would be pulling against them.
        const pace = mover.home ? draw : 0;
        let play = 0;
        for (let k = 1; k < lock.nodes.length; k++) {
          if (lock.play[k] === 0) continue;
          const b = lock.nodes[k];
          lock.play[k] = Math.max(0, Math.min(lock.play[k] - pace, Math.hypot(x[b] - x[a], y[b] - y[a])));
          if (lock.play[k] < SHUT) lock.play[k] = 0;
          play = Math.max(play, lock.play[k]);
        }
        if (play === 0) {
          lock.shut = true;
          lock.caught = t;
          world.events.push({ type: 'lock', t, lock: index, x: x[a], y: y[a], locked: true });
        }
      } else if (!lock.held) lock.grip = Math.max(0, lock.grip - slip);
    });

    // The last order given to each bridge is carried out once it is open on its marks, or closed and locked.
    for (let i = this.log.length - 1, seen = 0; i >= 0 && seen !== (1 << this.movers.length) - 1; i--) {
      const order = this.log[i];
      if (seen & (1 << order.mover)) continue;
      seen |= 1 << order.mover;
      if (order.done >= 0) continue;
      const mover = this.movers[order.mover];
      if (order.open ? mover.out : mover.home && this.locks.every((l) => l.mover !== order.mover || l.shut)) order.done = t;
    }
  }

  /** What a moving bridge was doing at an instant of the test, from the orders it had been given by then and when it carried them out. */
  stateAt(mover: number, t: number): 'closed' | 'opening' | 'open' | 'closing' {
    for (let i = this.log.length - 1; i >= 0; i--) {
      const order = this.log[i];
      if (order.mover !== mover || order.t > t) continue;
      const done = order.done >= 0 && order.done <= t;
      return order.open ? (done ? 'open' : 'opening') : done ? 'closed' : 'closing';
    }
    return 'closed';
  }

  /** The forces of the step that are neither a member's nor a vehicle's: the locks, and what the water takes off a counterweight. */
  forces(g: number): void {
    const world = this.world;
    const { x, y, vx, vy, fx, fy } = world;
    const alpha = 1 - Math.exp(-world.dt / 0.025);
    // The damping of a piston opposes what its length does beyond what the piston itself is doing:
    // the world has damped the whole of it, and the part that is the piston's own stroke is given back.
    for (const p of this.pistons) {
      if (p.speed === 0) continue;
      const m = p.member;
      const a = world.ma[m];
      const b = world.mb[m];
      if (p.kind === 'winch') {
        // A cable is damped only while it is taut, and never pushes: what the world gave it is made up to what
        // it would have given had it damped only the part of the motion that is not the drum's own.
        const ext = world.mLen[m] - world.mL0[m];
        if (ext <= 0) continue;
        const elastic = world.mK[m] * ext;
        const rate = (vx[b] - vx[a]) * world.mUx[m] + (vy[b] - vy[a]) * world.mUy[m];
        const more = Math.max(0, elastic + world.mC[m] * (rate - p.speed)) - Math.max(0, elastic + world.mC[m] * rate);
        fx[a] += more * world.mUx[m];
        fy[a] += more * world.mUy[m];
        fx[b] -= more * world.mUx[m];
        fy[b] -= more * world.mUy[m];
        continue;
      }
      const back = world.mC[m] * p.speed;
      fx[a] -= back * world.mUx[m];
      fy[a] -= back * world.mUy[m];
      fx[b] += back * world.mUx[m];
      fy[b] += back * world.mUy[m];
    }
    for (const lock of this.locks) {
      if (!lock.held && lock.grip <= 0) {
        lock.force = 0;
        continue;
      }
      const a = lock.nodes[0];
      let shear = 0;
      for (let k = 1; k < lock.nodes.length; k++) {
        const b = lock.nodes[k];
        let px: number;
        let py: number;
        if (!lock.held) {
          // Letting go: what it carried, less and less of it, with no jerk at the start nor at the end.
          const share = (1 - Math.cos(Math.PI * lock.grip)) / 2;
          // ...and while it does, it brakes whatever parts its sides (see `LOCK_LOWERING`), fully for the first half of the way.
          const ease = lock.ease[k] * Math.min(1, 2 * share);
          px = share * lock.holdX[k] + ease * (vx[b] - vx[a]);
          py = share * lock.holdY[k] + ease * (vy[b] - vy[a]);
        } else {
          // Holding: a stiff link that lets its sides come together, and never lets them part beyond the play it has left.
          const dx = x[b] - x[a];
          const dy = y[b] - y[a];
          const far = Math.hypot(dx, dy);
          const play = lock.play[k];
          if (far <= play || far === 0) continue;
          const ux = dx / far;
          const uy = dy / far;
          if (play === 0) {
            px = LOCK_STIFFNESS * dx + lock.damping[k] * (vx[b] - vx[a]);
            py = LOCK_STIFFNESS * dy + lock.damping[k] * (vy[b] - vy[a]);
          } else {
            const pull = Math.max(0, LOCK_STIFFNESS * (far - play) + lock.damping[k] * ((vx[b] - vx[a]) * ux + (vy[b] - vy[a]) * uy));
            px = pull * ux;
            py = pull * uy;
          }
        }
        fx[b] -= px;
        fy[b] -= py;
        fx[a] += px;
        fy[a] += py;
        shear = Math.max(shear, Math.hypot(px, py));
      }
      lock.force += (shear - lock.force) * alpha;
    }
    const water = world.level.water;
    if (water && this.weights.length) {
      for (const w of this.weights) {
        const top = y[w.node] - WEIGHT_DROP;
        const wet = waterSurface(water, x[w.node], world.time) - (top - w.side);
        if (wet <= 0) continue;
        // Under water a block weighs less by the water it displaces.
        fy[w.node] += RHO_WATER * g * (w.mass / WEIGHT_DENSITY) * Math.min(1, wet / w.side);
      }
    }
  }

  /**
   * Raises the load of the pistons that are moving to what they strain with: a piston that lifts
   * with nine tenths of what its pump can give is as near its limit as a bar at nine tenths of
   * its strength. Returns the highest load.
   */
  loads(out: Float64Array, most: number): number {
    for (const p of this.pistons) {
      if (p.effort > out[p.member]) out[p.member] = p.effort;
      if (p.effort > most) most = p.effort;
    }
    return most;
  }

  /** The work the pistons have done on the bridge since the test began, J. */
  get work(): number {
    let sum = 0;
    for (const p of this.pistons) sum += p.work;
    return sum;
  }

  /** Is every moving bridge closed, with its pistons home and its locks holding as pins? */
  get shut(): boolean {
    return this.movers.every((m) => !m.open && m.home) && this.locks.every((l) => l.shut);
  }
}
