import { signal } from '@preact/signals';
import type { LevelDef } from '../data/level-types';
import { BOAT_SPECS, clearance, standOutline, type BoatSpec, type BoatState } from '../sim/boats';
import { LOCK_TIME, actuatorOf, fullPace, strokeOf, travelTimeAt, type Actuator } from '../sim/fittings';
import { moverOf } from '../sim/hydraulics';
import { MATERIAL_LIST, type MaterialId } from '../sim/materials';
import { Terrain } from '../sim/terrain';
import type { BoatId, BoatPass, BreakMode, Design, DesignMember, LevelSim, Vec2, VehicleId, WaterDef } from '../sim/types';
import { VEHICLE_SPECS } from '../sim/vehicles';
import { F_TENSION_ONLY, GRAVITY, PHYSICS_HZ, SETTLE_TIME, World } from '../sim/world';

/**
 * A harbour site as the player is shown it: the plan of the manoeuvre (what opens when, which
 * boat comes when, when each vehicle is on the moving bridge), the bridge as it will stand once
 * open, and, after a test, what went wrong with the manoeuvre. No drawing here: `port-view.ts`
 * draws what this works out.
 *
 * Two things are worked out behind the plan, a few milliseconds at a time:
 *
 * - The bridge opened with nobody on it, in a tenth of the site's gravity. That
 *   is a drawing of the mechanism, not a test of it: it shows where each piece goes if every
 *   piston makes its stroke, and whether the pieces can go there at all. Whether the pistons have
 *   the strength to take them there is what the test is for.
 * - The vehicles driven along the line of the road as if the bridge were the ground: when each
 *   of them is on the stretch that moves.
 */

/** The bridge as the plan shows it. */
export type Look = 'closed' | 'open';

/** What stops a bridge from making its stroke, with nothing on it and almost no weight: its own shape. */
export interface Jam {
  /**
   * - `held`: it cannot even start, held as it is at both ends;
   * - `dead`: a piston has come to where it no longer turns what it pushes, its line through the
   *   axis or nearly so (its dead point);
   * - `block`: it has been pushed against something that does not give: the bank, the bed,
   *   another part of itself;
   * - `fold`: a deck has been bent at the joint it should turn about, for want of a hinge;
   * - `limp`: lifted by one joint, it has bent instead of turning in one piece.
   */
  kind: Exclude<Cause, 'stall'>;
  x: number;
  y: number;
  mover: number;
  /** How far the pistons had got, from 0 to 1. */
  u: number;
}

/** What one of the site's moving bridges does over the test, as the plan has it. */
export interface MoverPlan {
  orders: { t: number; open: boolean }[];
  /** How far open it is, from 0 to 1, as straight stretches from one instant to the next. */
  spans: { t0: number; t1: number; from: number; to: number }[];
  /** It has pistons, or winches, to carry its orders out. */
  driven: boolean;
  /** What drives it; for one that nothing drives yet, what the site has to drive it with. */
  motor: Actuator;
  /** The longest stroke of its pistons, m. */
  stroke: number;
  /** Seconds its pistons take to make their stroke, and to come home: what the bridge takes to open, and to close, if nothing holds them back. */
  opens: number;
  closes: number;
  jam: Jam | null;
}

export interface BoatPlan {
  type: BoatId;
  dir: 1 | -1;
  /** Seconds of the test at which its bow reaches the bridge, and at which its stern has left it. */
  enter: number;
  leave: number;
  /** The moving bridge it goes through, or -1 if it goes under a stretch that does not move. */
  mover: number;
  /** The bridge is neither open nor closed for the whole of its passage. */
  clash: boolean;
  /** It goes through while its bridge is shut, and meant to be: nobody opens for it, it passes underneath. */
  under: boolean;
}

export interface VehiclePlan {
  type: VehicleId;
  dir: 1 | -1;
  depart: number;
  /** When it reaches its goal on a road without a gap. */
  arrive: number;
  /** When it is on each moving bridge; `clash`: that bridge is not closed for the whole of that time. */
  on: { mover: number; t0: number; t1: number; clash: boolean }[];
}

export interface PortPlan {
  /** Seconds the plan covers. */
  end: number;
  movers: MoverPlan[];
  boats: BoatPlan[];
  vehicles: VehiclePlan[];
}

/** How near the bridge comes to a boat's outline: how far (negative once they overlap), and where. */
export interface Gap {
  gap: number;
  x: number;
  y: number;
}

/** A boat's passage, as the level gives it. */
export interface Passage {
  index: number;
  pass: BoatPass;
  spec: BoatSpec;
  dir: 1 | -1;
  speed: number;
  enter: number;
  leave: number;
  /** The moving bridge its lane goes through, or -1. */
  mover: number;
  lane: number;
  /** Its outline standing in its lane on still water, and the box that holds it. */
  outline: Float64Array[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

/** A lane: where boats cross the line of the bridge, and how wide the widest of them is. */
export interface Lane {
  x: number;
  half: number;
  passages: Passage[];
}

/** Why a test of a bridge that moves was lost, in terms the result sheet can put into words. */
export type PortVerdict = (
  | {
      kind: 'crash';
      boat: BoatId;
      /** What the boat ran into: a piece of the bridge, a float, a counterweight. */
      into: MaterialId | 'float' | 'weight';
      /** What the bridge in its lane was doing: `fixed` where it does not move, `under` where it was shut as the plan has it, for a boat that goes underneath. */
      bridge: 'fixed' | 'under' | 'closed' | 'opening' | 'open' | 'closing';
      /**
       * Why it was not out of the way: a piston that stalled, a shape that jams, a deck with no
       * hinge, a bridge held at both ends, one with nothing to move it, one that fell when its
       * lock let go of it, one whose winches came down with what carries them (`sag`), one that
       * had already given way and lay in the water (`wreckage`), or nothing in particular.
       */
      cause: Cause | 'idle' | 'dropped' | 'down' | 'sag' | 'wreckage' | null;
      /** How far open it was, from 0 to 1. */
      progress: number;
    }
  | {
      kind: 'gap';
      vehicle: VehicleId;
      /** `unlocked`: back down, its pistons home, and its lock not holding. */
      bridge: 'opening' | 'open' | 'closing' | 'unlocked';
      /** `dropped`: nothing drives it, and it fell when its lock let go. */
      cause: Cause | 'dropped' | null;
    }
  | {
      kind: 'manoeuvre';
      /**
       * What the shape of the bridge has to do with it, if anything; `lift`: a piece gave way under the weight of the
       * bridge itself; `overweight`: under a counterweight that outweighs the leaf, and ran away with it.
       */
      cause: Exclude<Cause, 'stall'> | 'lift' | 'overweight';
      /** What the bridge was doing when the piece gave way. */
      during: 'opening' | 'open' | 'closing';
      mat: MaterialId;
      mode: BreakMode;
    }
) & {
  /** What drives the bridge concerned: the words are not the same for a piston and for a winch. Unset where nothing of the kind is concerned. */
  motor?: Actuator;
};

/** What stops a moving bridge short of its mark: `stall`, a piston without the strength; the others, its own shape (see `Jam`). */
export type Cause = 'stall' | 'held' | 'dead' | 'block' | 'fold' | 'limp';

/** How far beyond the stretch that moves its machinery may stand, m: the back arm of a balance beam, the tail of a bascule. */
const REACH = 12;
/** A piece that gives way this much of the stroke before the place where the mechanism stops on the plan gave way for another reason. */
const EARLY = 0.25;
/** Pulled along by the bridge with more than this share of what its pump can give, a piston that opens is holding back a counterweight that is too heavy. */
const OVERWEIGHT = 0.5;
/** How far a mechanism has to have got for what stops it to be something other than being held fast, from 0 to 1. */
const STARTED = 0.12;
/** A piston is at its dead point, or near enough, when it has less than this much of a lever left (see `lever`). */
const DEAD = 0.35;
/** Open with so little lever left to its pistons, a bridge strains everything at the least push. */
const STRAINED = 0.2;
/** The drum of a winch that has come down by more than this, m, has not been held up: what carries it has given way. */
const SAG = 0.6;
/** Steps of the mechanism between two looks at where its pistons' ends are: a twentieth of a second. */
const WATCH = 120;

/** When a vehicle sets off, when it gets there, and when it is on each moving bridge. */
interface Drive {
  depart: number;
  arrive: number;
  on: { mover: number; t0: number; t1: number }[];
}

/** Share of the site's gravity in which the mechanism is drawn open. */
const LIGHT = 0.1;
/** How many times faster than a test the mechanism is shown opening on the plan. */
const LOOK_RATE = 5;

const decimal = (n: number) => n.toFixed(1).replace('.', ',');
export { decimal };

/** How far open the plan shows a bridge whose locks are letting go: not at all to the eye, and enough for it to count as no longer shut. */
const UNLOCKED = 0.002;

/** How far open a bridge is at an instant, from the stretches of its plan. */
export function opennessAt(spans: MoverPlan['spans'], t: number): number {
  let value = 0;
  for (const s of spans) {
    if (t < s.t0) break;
    value = t >= s.t1 ? s.to : s.from + ((s.to - s.from) * (t - s.t0)) / (s.t1 - s.t0 || 1);
  }
  return value;
}

/** The least and the most a bridge is open between two instants. */
function opennessBetween(spans: MoverPlan['spans'], t0: number, t1: number): { least: number; most: number } {
  let least = Infinity;
  let most = -Infinity;
  const look = (t: number) => {
    const v = opennessAt(spans, t);
    if (v < least) least = v;
    if (v > most) most = v;
  };
  look(t0);
  look(t1);
  for (const s of spans) {
    if (s.t0 > t0 && s.t0 < t1) look(s.t0);
    if (s.t1 > t0 && s.t1 < t1) look(s.t1);
  }
  return { least, most };
}

export class Port {
  readonly level: LevelDef;
  readonly water: WaterDef | null;
  readonly passages: Passage[];
  readonly lanes: Lane[];
  /** The stretches of the site that move. */
  readonly zones: readonly { x1: number; x2: number }[];

  /** The plan of the manoeuvre, for the timeline. */
  readonly plan = signal<PortPlan>({ end: 10, movers: [], boats: [], vehicles: [] });
  /** Which way the plan shows the bridge. */
  readonly look = signal<Look>('closed');
  /** The joint the player has touched, to fit it with something. */
  readonly joint = signal<Vec2 | null>(null);

  /** How near the bridge comes to each boat's outline: as drawn, and once open (null until that has been worked out). */
  closedGaps: Gap[] = [];
  openGaps: Gap[] | null = null;
  jam: Jam | null = null;

  private design: Design = { members: [], floats: [] };
  private shape = '';
  private readonly dryLevel: LevelSim;
  private dry: World | null = null;
  /** What the mechanism drawn behind the plan is doing: `rest` once there is nothing left to work out. */
  private phase: 'opening' | 'open' | 'closing' | 'rest' = 'rest';
  /** It was the player who asked for the bridge to be closed again: the closing is shown. */
  private closing = false;
  private deadline = 0;
  /** For each piston of the mechanism, where its far end has been from its near end, a few times over the last quarter of a second (x, y pairs, oldest first). */
  private trail: number[][] = [];
  /** For each piston of the mechanism, the fixed joint that what it pushes turns about, where there is just one: -1 otherwise. */
  private pivots: number[] = [];
  /** The moving bridges that end their stroke at the dead point of their pistons, or nearly: open, the least push on them strains everything. */
  private strained: boolean[] = [];
  /** For each moving bridge: what one of its pistons pushes is attached to the ground in several places. */
  private tied: boolean[] = [];
  /** The joints of the bridge that lie against the ground as it is drawn. */
  private resting = new Set<number>();
  /** For each moving bridge: its counterweights outweigh what they are there to balance. */
  private outweighed: boolean[] = [];

  /** The vehicles driven along the road as if the bridge were the ground: the drive under way, what it has found, and until then a guess. */
  private road: World | null = null;
  private found: Drive[] | null = null;
  private drives: Drive[] = [];

  constructor(level: LevelDef) {
    this.level = level;
    this.water = level.water ?? null;
    const xs = level.anchors.map((a) => a.x);
    this.zones = level.movers?.length ? level.movers : [{ x1: Math.min(...xs), x2: Math.max(...xs) }];
    const still = this.water?.level ?? 0;
    this.lanes = [];
    this.passages = (level.boats ?? []).map((pass, index) => {
      const spec = BOAT_SPECS[pass.type];
      const speed = pass.speed ?? spec.speed;
      const enter = SETTLE_TIME + Math.max(0, pass.time);
      let lane = this.lanes.findIndex((l) => l.x === pass.x);
      if (lane < 0) lane = this.lanes.push({ x: pass.x, half: 0, passages: [] }) - 1;
      const outline = spec.shape.map((piece) => new Float64Array(piece.length));
      const bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
      standOutline(spec, pass.x, still, 0, outline, bounds);
      const zone = level.movers?.length ? moverOf(this.zones, pass.x) : 0;
      const inside = pass.x >= this.zones[zone].x1 && pass.x <= this.zones[zone].x2;
      const passage: Passage = { index, pass, spec, dir: pass.dir ?? 1, speed, enter, leave: enter + spec.length / speed, mover: inside ? zone : -1, lane, outline, bounds };
      this.lanes[lane].passages.push(passage);
      this.lanes[lane].half = Math.max(this.lanes[lane].half, Math.max(bounds.maxX - pass.x, pass.x - bounds.minX));
      return passage;
    });
    this.dryLevel = { ...level, vehicles: [], boats: undefined, stages: undefined, attacks: undefined, quake: undefined, wind: undefined, deckLoad: undefined, gravity: (level.gravity ?? GRAVITY) * LIGHT };
    this.startRoad();
    this.replan();
  }

  // ───────────────────────────── The bridge on the plan ─────────────────────────────

  /** The bridge has changed: what was worked out for the old one no longer holds. */
  setDesign(design: Design): void {
    const shape = JSON.stringify([design.members.map((m) => [m.mat, m.x1, m.y1, m.x2, m.y2]), design.floats, design.weights ?? [], design.hinges ?? [], design.locks ?? []]);
    const same = shape === this.shape;
    const before = this.design;
    this.design = { ...design, members: design.members.map((m) => ({ ...m })) };
    this.shape = shape;
    const pistons = this.dry?.hydraulics;
    if (same && this.dry && pistons && !this.jam && this.phase !== 'closing') {
      // Only strokes have changed: the mechanism keeps the place it has, and goes on from there.
      const own = this.level.preset?.length ?? 0;
      let sound = true;
      pistons.pistons.forEach((p) => {
        const source = this.dry!.mSource[p.member] - own;
        const was = before.members[source];
        const now = this.design.members[source];
        if (!was || !now || strokeOf(was) === 0 || strokeOf(now) === 0) sound = false;
      });
      if (sound) {
        pistons.pistons.forEach((p, i) => pistons.restroke(i, strokeOf(this.design.members[this.dry!.mSource[p.member] - own])));
        if (!pistons.movers.some((m) => m.open)) pistons.command(true);
        this.openGaps = null;
        this.phase = 'opening';
        this.deadline = this.dry.time + this.patience();
        this.replan();
        return;
      }
    }
    this.rebuild();
    this.replan();
  }

  /** Draws the mechanism afresh, closed, and sets it to open. */
  private rebuild(): void {
    this.jam = null;
    this.openGaps = null;
    this.closing = false;
    this.dry = new World(this.dryLevel, this.design);
    this.trail = (this.dry.hydraulics?.pistons ?? []).map(() => []);
    this.tied = this.zones.map(() => false);
    this.resting = new Set<number>();
    for (let i = 0; i < this.dry.nNodes; i++) if (!this.dry.fixed[i] && this.dry.terrain.nearest(this.dry.x[i], this.dry.y[i], 0.05)) this.resting.add(i);
    this.pivots = (this.dry.hydraulics?.pistons ?? []).map((_, i) => this.pivotOf(this.dry!, i));
    this.strained = this.zones.map(() => false);
    this.outweighed = this.zones.map((_, k) => this.tips(this.dry!, k));
    this.closedGaps = this.gaps(this.dry);
    if (!this.dry.hydraulics?.pistons.length) {
      // Nothing moves: open or closed, the bridge is as it is drawn.
      this.openGaps = this.closedGaps;
      this.phase = 'rest';
      return;
    }
    this.dry.hydraulics.command(true);
    this.phase = 'opening';
    this.deadline = this.patience();
  }

  /** How long the mechanism is given to make its stroke before it is held to be stuck, s. */
  private patience(): number {
    return 1.6 * travelTimeAt(fullPace(this.design.members), false) + 4;
  }

  private gaps(world: World): Gap[] {
    return this.passages.map((p) => {
      const found = clearance(world, p.outline, p.bounds, 1);
      return { gap: found.gap, x: found.x, y: found.y };
    });
  }

  setLook(look: Look, shown = true): void {
    if (this.look.value === look) return;
    this.look.value = look;
    const pistons = this.dry?.hydraulics;
    if (!this.dry || !pistons?.pistons.length || this.jam) return;
    if (look === 'open') {
      this.closing = false;
      if (!pistons.movers.every((m) => m.open)) {
        pistons.command(true);
        this.phase = 'opening';
        this.deadline = this.dry.time + this.patience();
      }
    } else if (pistons.movers.some((m) => m.open)) {
      if (this.phase === 'opening') {
        // It had not finished opening: what it would have shown once open is still to be worked out.
        this.rebuild();
        return;
      }
      this.closing = shown;
      pistons.command(false);
      this.phase = 'closing';
      this.deadline = this.dry.time + this.patience();
    }
  }

  /** The bridge to draw in place of the plan, when the plan shows it open (or closing again). */
  get showing(): World | null {
    if (!this.dry) return null;
    if (this.look.value === 'open') return this.dry;
    return this.closing && this.phase === 'closing' ? this.dry : null;
  }

  /** Is the plan still working something out that the player is waiting to see? */
  get busy(): boolean {
    return this.phase === 'opening' || this.phase === 'closing';
  }

  /**
   * Carries on with what is being worked out behind the plan, for `budget` milliseconds at most.
   * What the player is watching (the bridge opening on the plan) goes at a pace the eye can
   * follow; the rest goes as fast as the budget allows.
   */
  think(budget: number, dt: number): void {
    const start = performance.now();
    this.thinkRoad(start, budget);
    const dry = this.dry;
    const pistons = dry?.hydraulics;
    if (!dry || !pistons || this.phase === 'rest' || this.phase === 'open') return;
    let steps = this.showing ? Math.ceil(dt * PHYSICS_HZ * LOOK_RATE) : 1e9;
    while (steps-- > 0) {
      dry.step();
      if (this.phase === 'opening' && dry.steps % WATCH === 0) this.watch(dry);
      if (dry.events.length) {
        for (const e of dry.events) {
          if (this.jam || this.phase !== 'opening') break;
          if (e.type === 'stall') {
            const piston = pistons.pistons[pistons.pistonOf[e.member] - 1];
            this.jam = { kind: this.stopped(dry, piston?.mover ?? 0), x: e.x, y: e.y, mover: piston?.mover ?? 0, u: piston?.u ?? 0 };
          } else if (e.type === 'break') {
            const mover = moverOf(this.zones, e.x);
            const bent = e.mode === 'bending';
            // Held in several places, a bridge that is pushed bends wherever it is weakest: that is not what is wrong with it.
            this.jam = { kind: bent && !this.tied[mover] ? (this.hinges(dry, e.x, e.y) ? 'fold' : 'limp') : this.stopped(dry, mover, true), x: e.x, y: e.y, mover, u: pistons.movers[mover].progress };
          }
        }
        dry.events.length = 0;
        if (this.jam) {
          this.settle('open');
          return;
        }
      }
      if (this.phase === 'opening') {
        if (pistons.movers.every((m) => m.out || m.rate === 0)) {
          this.settle('open');
          return;
        }
      } else if (pistons.shut) {
        this.settle('closed');
        return;
      }
      if (dry.time > this.deadline) {
        // Out of patience: something holds it that neither stalls a piston nor breaks.
        if (this.phase === 'opening') {
          const mover = Math.max(0, pistons.movers.findIndex((m) => !m.out && m.rate > 0));
          this.jam = { kind: this.stopped(dry, mover), x: 0.5 * (this.zones[mover].x1 + this.zones[mover].x2), y: 0, mover, u: pistons.movers[mover].progress };
        }
        this.settle(this.phase === 'opening' ? 'open' : 'closed');
        return;
      }
      if ((dry.steps & 31) === 0 && performance.now() - start > budget) break;
    }
  }

  /** Notes where the far end of each piston is from its near end. */
  private watch(dry: World): void {
    const { x, y, ma, mb } = dry;
    dry.hydraulics!.pistons.forEach((p, i) => {
      const trail = this.trail[i];
      trail.push(x[mb[p.member]] - x[ma[p.member]], y[mb[p.member]] - y[ma[p.member]]);
      if (trail.length > 12) trail.splice(0, 2);
    });
  }

  /**
   * The fixed joint that the part a piston pushes turns about: the only anchor that part is
   * attached to, other than through the piston itself. -1 when there is none, or several: the
   * part then does not simply turn.
   */
  private pivotOf(dry: World, index: number): number {
    const pistons = dry.hydraulics!;
    const p = pistons.pistons[index];
    const ends = [dry.ma[p.member], dry.mb[p.member]];
    const free = ends.filter((n) => !dry.fixed[n]);
    // Standing on one anchor and pushing on the bridge: anything else is not a lever about a fixed axis.
    if (free.length !== 1) return -1;
    const seen = new Set<number>([free[0]]);
    const queue = [free[0]];
    const anchors = new Set<number>();
    while (queue.length) {
      const n = queue.pop()!;
      for (let m = 0; m < dry.nMembers; m++) {
        // A cable holds nothing it can go slack on: a stay does not make an axis, nor keep a leaf from lifting.
        if (dry.mBroken[m] || pistons.pistonOf[m] || dry.mFlags[m] & F_TENSION_ONLY) continue;
        const other = dry.ma[m] === n ? dry.mb[m] : dry.mb[m] === n ? dry.ma[m] : -1;
        if (other < 0 || seen.has(other)) continue;
        seen.add(other);
        if (dry.fixed[other]) anchors.add(other);
        else queue.push(other);
      }
    }
    // Attached to the ground in several places, the part cannot turn about any of them.
    if (anchors.size > 1) this.tied[p.mover] = true;
    return anchors.size === 1 ? [...anchors][0] : -1;
  }

  /**
   * Does a bridge have more counterweight than leaf? About the axis its pistons turn it on, the
   * moment of its counterweights is then the greater, and the other way from that of the rest.
   */
  private tips(dry: World, mover: number): boolean {
    const pistons = dry.hydraulics;
    if (!pistons || !pistons.weights.length) return false;
    const index = pistons.pistons.findIndex((p, i) => p.mover === mover && this.pivots[i] >= 0);
    if (index < 0) return false;
    const pivot = this.pivots[index];
    const hung = new Map<number, number>();
    for (const w of pistons.weights) hung.set(w.node, (hung.get(w.node) ?? 0) + w.mass);
    // Everything that turns with the joint the piston pushes.
    const p = pistons.pistons[index];
    const start = dry.fixed[dry.ma[p.member]] ? dry.mb[p.member] : dry.ma[p.member];
    const seen = new Set<number>([start]);
    const queue = [start];
    let weights = 0;
    let rest = 0;
    while (queue.length) {
      const n = queue.pop()!;
      const arm = dry.x[n] - dry.x[pivot];
      const w = hung.get(n) ?? 0;
      weights += w * arm;
      rest += (dry.gmass[n] - w) * arm;
      for (let m = 0; m < dry.nMembers; m++) {
        if (pistons.pistonOf[m]) continue;
        const other = dry.ma[m] === n ? dry.mb[m] : dry.mb[m] === n ? dry.ma[m] : -1;
        if (other < 0 || seen.has(other) || dry.fixed[other]) continue;
        seen.add(other);
        queue.push(other);
      }
    }
    return weights * rest < 0 && Math.abs(weights) > Math.abs(rest);
  }

  /**
   * How much of a lever a piston has right now, from 0 to 1: the share of what it does that
   * turns the part it pushes. Where that part turns about one fixed joint, it is the distance
   * from that joint to the line of the piston, over its distance to the piston's end: 1 when
   * the piston pushes square to the arm, 0 when it points at the axis, its dead point. Elsewhere
   * it is read off the piston's latest movement: along its own line, or across it.
   */
  private lever(dry: World, index: number): number {
    const p = dry.hydraulics!.pistons[index];
    const m = p.member;
    const pivot = this.pivots[index];
    if (pivot >= 0) {
      const end = dry.fixed[dry.ma[m]] ? dry.mb[m] : dry.ma[m];
      const ax = dry.x[end] - dry.x[pivot];
      const ay = dry.y[end] - dry.y[pivot];
      const arm = Math.hypot(ax, ay);
      return arm > 1e-6 ? Math.abs(ax * dry.mUy[m] - ay * dry.mUx[m]) / arm : 1;
    }
    const trail = this.trail[index];
    if (trail.length < 4) return 1;
    const dx = dry.x[dry.mb[m]] - dry.x[dry.ma[m]] - trail[0];
    const dy = dry.y[dry.mb[m]] - dry.y[dry.ma[m]] - trail[1];
    const moved = Math.hypot(dx, dy);
    if (moved < 0.012) return 1;
    return Math.abs(dx * dry.mUx[m] + dy * dry.mUy[m]) / moved;
  }

  /** What has stopped a moving bridge that neither folds nor bends: its pistons at their dead point, its own ends, or something in its way. */
  private stopped(dry: World, mover: number, broke = false): Jam['kind'] {
    const pistons = dry.hydraulics!;
    if (this.tied[mover]) return 'held';
    let least = 1;
    pistons.pistons.forEach((p, i) => {
      if (p.mover === mover) least = Math.min(least, this.lever(dry, i));
    });
    if (least < DEAD) return 'dead';
    // Something of it has come up against the ground since it was drawn: it is pushed against what does not give.
    const zone = this.zones[mover];
    for (let i = 0; i < dry.nNodes; i++) {
      if (dry.fixed[i] || this.resting.has(i) || dry.x[i] < zone.x1 - 1 || dry.x[i] > zone.x2 + 1) continue;
      if (dry.terrain.nearest(dry.x[i], dry.y[i], 0.05) && !pistons.seated(i)) return 'block';
    }
    // A piece that gives way with nothing in its way, at the mere effort of being moved: the bridge is too limp for its own weight.
    if (broke) return 'limp';
    // Never got going, with nothing to show why: as good as held.
    return pistons.movers[mover].progress < STARTED ? 'held' : 'block';
  }

  /**
   * Is the joint of the deck at (x, y) one that a moving part turns about: a joint between a
   * piece of deck that has moved and one that has stayed where it was drawn?
   */
  private hinges(dry: World, x: number, y: number): boolean {
    const all: readonly DesignMember[] = [...(this.level.preset ?? []), ...this.design.members];
    let moved = 0;
    let still = 0;
    for (let m = 0; m < dry.nMembers; m++) {
      const source = all[dry.mSource[m]];
      if (!source || source.mat !== 'road') continue;
      const a = dry.ma[m];
      const b = dry.mb[m];
      const atA = Math.hypot(dry.x[a] - x, dry.y[a] - y) < 0.35;
      const atB = Math.hypot(dry.x[b] - x, dry.y[b] - y) < 0.35;
      if (atA === atB) continue;
      // Its other end, against where the design puts it.
      const far = atA ? b : a;
      const drawn = Math.min(Math.hypot(dry.x[far] - source.x1, dry.y[far] - source.y1), Math.hypot(dry.x[far] - source.x2, dry.y[far] - source.y2));
      if (drawn > 0.06) moved++;
      else still++;
    }
    return moved > 0 && still > 0;
  }

  /** The mechanism has got where it was going. */
  private settle(at: 'open' | 'closed'): void {
    const dry = this.dry!;
    if (at === 'open') {
      this.openGaps = this.gaps(dry);
      dry.hydraulics!.pistons.forEach((p, i) => {
        if (this.lever(dry, i) < STRAINED) this.strained[p.mover] = true;
      });
      // Unless the player is looking at it, it goes straight on to close again: how long that takes is part of the plan.
      if (this.look.value === 'open' || this.jam) this.phase = 'open';
      else {
        dry.hydraulics!.command(false);
        this.phase = 'closing';
        this.deadline = dry.time + this.patience();
      }
    } else {
      this.phase = 'rest';
      this.closing = false;
    }
    this.replan();
  }

  // ───────────────────────────── The vehicles on the plan ─────────────────────────────

  private startRoad(): void {
    const { level } = this;
    // A first guess, from distances and cruising speeds: the plan has its whole length from the start, and is set right within a second or two.
    this.drives = level.vehicles.map((v) => {
      const spec = VEHICLE_SPECS[v.type];
      const speed = 0.88 * (v.speed ?? spec.speed);
      const dir = v.dir ?? 1;
      const depart = SETTLE_TIME + (v.delay ?? 0);
      const at = (x: number) => depart + Math.max(0, (x - v.x) * dir) / speed + 0.6;
      const on: Drive['on'] = [];
      this.zones.forEach((z, mover) => {
        const [near, far] = dir === 1 ? [z.x1, z.x2] : [z.x2, z.x1];
        if ((near - v.x) * dir < 0 || (v.goalX - far) * dir < 0) return;
        on.push({ mover, t0: at(near - (dir * spec.length) / 2), t1: at(far + (dir * spec.length) / 2) });
      });
      return { depart, arrive: at(v.goalX), on: on.sort((a, b) => a.t0 - b.t0) };
    });
    if (!level.vehicles.length) return;
    // A site that declares no course is one whose road is level from end to end: the line of the ground its first vehicle stands on.
    const level0 = level.course ? 0 : new Terrain(level.terrain).groundY(level.vehicles[0].x);
    const course: [number, number][] = level.course ?? [
      [level.view.minX, level0],
      [level.view.maxX, level0],
    ];
    if (!Number.isFinite(level0)) return;
    const first = course[0];
    const last = course[course.length - 1];
    const ground: Vec2[] = [{ x: first[0] - 400, y: first[1] }, ...course.map(([x, y]) => ({ x, y })), { x: last[0] + 400, y: last[1] }, { x: last[0] + 400, y: -500 }, { x: first[0] - 400, y: -500 }];
    const site: LevelSim = {
      terrain: [ground],
      anchors: [],
      vehicles: level.vehicles,
      bounds: { minX: first[0] - 400, maxX: last[0] + 400, minY: -500, maxY: 500 },
      gravity: level.gravity,
      grip: level.grip,
      course,
    };
    this.road = new World(site, { members: [], floats: [] });
    this.found = this.road.vehicles.map((v) => ({ depart: v.startTime, arrive: -1, on: [] }));
  }

  private thinkRoad(start: number, budget: number): void {
    const road = this.road;
    const drives = this.found;
    if (!road || !drives) return;
    // Which moving bridge each vehicle is on right now, or -1.
    const onNow: number[] = ((road as unknown as { onNow?: number[] }).onNow ??= road.vehicles.map(() => -1));
    while (road.status === 'running' && road.time < 240) {
      road.step();
      if ((road.steps & 15) === 0) {
        road.vehicles.forEach((v, i) => {
          const half = v.spec.length / 2;
          let on = -1;
          this.zones.forEach((z, k) => {
            if (v.x + half > z.x1 && v.x - half < z.x2) on = k;
          });
          if (on === onNow[i]) return;
          const list = drives[i].on;
          if (onNow[i] >= 0) list[list.length - 1].t1 = road.time;
          if (on >= 0) list.push({ mover: on, t0: road.time, t1: road.time });
          onNow[i] = on;
        });
        for (const e of road.events) if (e.type === 'arrive') drives[e.vehicle].arrive = e.t;
        road.events.length = 0;
        if ((road.steps & 255) === 0 && performance.now() - start > budget) return;
      }
    }
    for (const e of road.events) if (e.type === 'arrive') drives[e.vehicle].arrive = e.t;
    this.road = null;
    this.found = null;
    this.drives = drives;
    this.replan();
  }

  /** Is everything behind the plan worked out: the drive along the road, and the bridge opened with nobody on it? */
  get settled(): boolean {
    return !this.road && !this.busy;
  }

  // ───────────────────────────── The plan ─────────────────────────────

  /** Puts together what the timeline shows, from the level, the bridge as drawn and what has been worked out so far. */
  private replan(): void {
    const { level } = this;
    const stages = level.stages ?? [];
    const movers: MoverPlan[] = this.zones.map((_, k) => {
      // What moves this bridge: its pistons and its winches, each with a stroke to make.
      const movers = this.design.members.filter((m) => strokeOf(m) !== 0 && moverOf(this.zones, 0.5 * (m.x1 + m.x2)) === k);
      let stroke = 0;
      for (const m of movers) stroke = Math.max(stroke, Math.abs(strokeOf(m)));
      const full = fullPace(movers);
      const driven = full > 0;
      const motor: Actuator = movers.length ? (movers.some((m) => m.mat === 'piston') ? 'piston' : 'winch') : level.materials.includes('piston') || !level.materials.includes('winch') ? 'piston' : 'winch';
      const jam = this.jam && this.jam.mover === k ? this.jam : null;
      // A bridge that has locks draws them before its pistons push.
      const wait = driven && (this.design.locks ?? []).some((l) => moverOf(this.zones, l.x) === k) ? LOCK_TIME : 0;
      const run = driven ? travelTimeAt(full, true) : 0;
      const opens = wait + run;
      const closes = driven ? travelTimeAt(full, false) : 0;
      const orders = stages.filter((s) => s.bridge === undefined || s.bridge === k).map((s) => ({ t: SETTLE_TIME + s.time, open: s.open }));
      const spans: MoverPlan['spans'] = [];
      let value = 0;
      orders.forEach((order, i) => {
        if (!driven) return;
        const target = order.open ? (jam ? jam.u : 1) : 0;
        const next = orders[i + 1]?.t ?? Infinity;
        let t0 = order.t;
        if (order.open && value === 0 && wait > 0 && target > UNLOCKED) {
          // While its locks let go the bridge does not move, and is no longer a road: the plan shows it a hair open.
          const freed = Math.min(t0 + wait, next);
          spans.push({ t0, t1: freed, from: 0, to: UNLOCKED });
          value = UNLOCKED;
          t0 = freed;
          if (t0 >= next) return;
        }
        const whole = (order.open ? run : closes) * Math.abs(target - value);
        const t1 = Math.min(t0 + whole, next);
        const reached = whole > 0 ? value + ((target - value) * (t1 - t0)) / whole : target;
        spans.push({ t0, t1, from: value, to: reached });
        value = reached;
      });
      return { orders, spans, driven, motor, stroke, opens, closes, jam };
    });
    const boats: BoatPlan[] = this.passages.map((p) => {
      let clash = false;
      let under = false;
      if (p.mover >= 0 && movers[p.mover].orders.length) {
        const { least, most } = opennessBetween(movers[p.mover].spans, p.enter, p.leave);
        // Neither wide open nor shut for the whole of the passage. A bridge with orders and nothing to carry them out stays shut.
        clash = !(least >= 0.999 || most <= 0.001);
        // Shut all the while, and not for want of anything to move it: the boat is one that goes underneath.
        under = most <= 0.001 && movers[p.mover].driven;
      }
      return { type: p.pass.type, dir: p.dir, enter: p.enter, leave: p.leave, mover: p.mover, clash, under };
    });
    const vehicles: VehiclePlan[] = level.vehicles.map((v, i) => {
      const drive = this.drives[i];
      return {
        type: v.type,
        dir: v.dir ?? 1,
        depart: drive.depart,
        arrive: drive.arrive,
        // While its times are still a guess from its speed and the distance, it is not yet told it will find the bridge open.
        on: drive.on.map((w) => ({ ...w, clash: !this.road && opennessBetween(movers[w.mover].spans, w.t0, w.t1).most > 0.001 })),
      };
    });
    let end = 6;
    for (const m of movers) for (const s of m.spans) end = Math.max(end, s.t1);
    for (const b of boats) end = Math.max(end, b.leave);
    for (const v of vehicles) end = Math.max(end, v.arrive, ...v.on.map((w) => w.t1), v.depart);
    this.plan.value = { end: Math.ceil(end + 1.5), movers, boats, vehicles };
  }

  /** What the bridge in a boat's lane is doing for the whole of its passage, as the plan has it: open, closed, or on its way. */
  stateFor(p: Passage): 'open' | 'closed' | 'moving' {
    if (p.mover < 0) return 'closed';
    const mover = this.plan.value.movers[p.mover];
    if (!mover || !mover.spans.length) return 'closed';
    const { least, most } = opennessBetween(mover.spans, p.enter, p.leave);
    return least >= 0.999 ? 'open' : most <= 0.001 ? 'closed' : 'moving';
  }

  /**
   * How near the bridge comes to a boat's outline, in the position the plan is showing, if that
   * is the position it will be in when the boat comes; null otherwise, or if it is not known yet.
   */
  gapFor(p: Passage): Gap | null {
    const state = this.stateFor(p);
    const shown = this.look.value;
    if (state === 'moving' || state !== shown) return null;
    if (shown === 'closed') return this.closedGaps[p.index] ?? null;
    return this.phase === 'open' || this.phase === 'rest' || this.phase === 'closing' ? (this.openGaps?.[p.index] ?? null) : null;
  }

  // ───────────────────────────── After a test ─────────────────────────────

  /** Works out on the spot what is still being worked out behind the plan: a test has just ended, and its result depends on it. */
  private finish(): void {
    const dry = this.dry;
    const pistons = dry?.hydraulics;
    if (!dry || !pistons || this.openGaps || this.jam) return;
    for (let i = 0; i < 400000 && this.phase === 'opening'; i++) this.think(1e9, 0);
  }

  /** Was a vehicle on a moving bridge at an instant of the test, had the road been whole? */
  private loadedAt(mover: number, t: number): boolean {
    while (this.road) this.thinkRoad(performance.now(), 1e9);
    return this.drives.some((d) => d.on.some((w) => w.mover === mover && t > w.t0 - 0.4 && t < w.t1 + 0.4));
  }

  /** Why the manoeuvre lost the test, if it did; null when the bridge failed the way any bridge does. */
  verdict(world: World, members: readonly DesignMember[]): PortVerdict | null {
    const found = this.judge(world, members);
    if (!found || found.mover < 0) return found?.verdict ?? null;
    // What drives that bridge in the test: the plan may be that of a bridge drawn since.
    const kinds = world.hydraulics?.pistons.filter((p) => p.mover === found.mover).map((p) => p.kind) ?? [];
    const motor: Actuator = kinds.length ? (kinds.includes('piston') ? 'piston' : 'winch') : (this.plan.value.movers[found.mover]?.motor ?? 'piston');
    return { ...found.verdict, motor };
  }

  /** Has the drum of a winch of this bridge come down from where it was drawn, by more than a step of a ladder? */
  private sagged(world: World, members: readonly DesignMember[], mover: number): boolean {
    const pistons = world.hydraulics;
    if (!pistons) return false;
    const all = [...(this.level.preset ?? []), ...members];
    return pistons.pistons.some((p) => {
      const source = all[world.mSource[p.member]];
      if (p.mover !== mover || p.kind !== 'winch' || !source) return false;
      // Its drum is its higher end, as drawn.
      const a = world.ma[p.member];
      const b = world.mb[p.member];
      const [node, y] = source.y1 >= source.y2 ? [a, source.y1] : [b, source.y2];
      return y - world.y[node] > SAG;
    });
  }

  /** The verdict, and the moving bridge it is about (-1 if none). */
  private judge(world: World, members: readonly DesignMember[]): { verdict: PortVerdict; mover: number } | null {
    if (world.status !== 'failed') return null;
    const pistons = world.hydraulics;
    const cause = (mover: number): Cause | null => {
      if (!pistons) return null;
      this.finish();
      if (this.jam && this.jam.mover === mover) return this.jam.kind;
      return pistons.pistons.some((p) => p.mover === mover && p.stalledAt >= 0) ? 'stall' : null;
    };
    const doing = (mover: number): 'closed' | 'opening' | 'open' | 'closing' => {
      const m = pistons?.movers[mover];
      if (!m || m.since < 0) return 'closed';
      if (m.open) return m.out && m.rate > 0 ? 'open' : 'opening';
      return pistons!.log.some((o) => o.mover === mover && !o.open && o.done >= 0 && o.t >= m.since) ? 'closed' : 'closing';
    };

    // A piece of a moving bridge that gave way while it was open or on its way, with no vehicle on it: what came after came of that.
    const first = world.breaks[0];
    const piece = first ? [...(this.level.preset ?? []), ...members][first.source] : undefined;
    if (first && piece && pistons && !first.blow) {
      const mid = 0.5 * (piece.x1 + piece.x2);
      const k = moverOf(this.zones, mid);
      const state = pistons.stateAt(k, first.t);
      if (mid > this.zones[k].x1 - REACH && mid < this.zones[k].x2 + REACH && state !== 'closed' && pistons.movers[k].rate > 0 && !this.loadedAt(k, first.t)) {
        let why = cause(k) ?? (this.strained[k] ? 'dead' : null);
        // What stopped the mechanism on the plan, far into its stroke, does not explain a piece that gave way at the start of it.
        const jam = this.jam && this.jam.mover === k ? this.jam : null;
        if (jam && why === jam.kind && jam.kind !== 'held' && state === 'opening' && opennessAt(this.plan.value.movers[k]?.spans ?? [], first.t) < jam.u - EARLY) why = null;
        if (why !== null && why !== 'stall') return { mover: k, verdict: { kind: 'manoeuvre', cause: why, during: state, mat: piece.mat, mode: first.mode } };
        // A bridge that pulled its pistons along as it opened did not need lifting: its counterweight is the heavier side.
        const runaway = pistons.weights.length > 0 && (this.outweighed[k] || (state !== 'closing' && pistons.pistons.some((p) => p.mover === k && p.hauled > OVERWEIGHT * p.push)));
        return { mover: k, verdict: { kind: 'manoeuvre', cause: runaway ? 'overweight' : 'lift', during: state, mat: piece.mat, mode: first.mode } };
      }
    }

    const wreck = world.boats?.list.find((b) => b.state === 'wrecked');
    if (world.failReason === 'boat' && wreck) {
      const passage = this.passages[wreck.index];
      const into: MaterialId | 'float' | 'weight' = wreck.hit >= 0 ? MATERIAL_LIST[world.mMat[wreck.hit]].id : world.hydraulics?.weights.some((w) => Math.hypot(world.x[w.node] - wreck.hitX, world.y[w.node] - wreck.hitY) < w.side + 0.6) ? 'weight' : 'float';
      // What it struck had already given way there, under a vehicle or under its own weight: the boat only found the pieces.
      const lane = this.lanes[passage.lane];
      const fallen = !!first && !!piece && !first.blow && Math.abs(0.5 * (piece.x1 + piece.x2) - lane.x) < lane.half + REACH;
      if (passage.mover < 0) return { mover: -1, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge: 'fixed', cause: fallen ? 'wreckage' : null, progress: 0 } };
      if (fallen) return { mover: passage.mover, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge: pistons ? pistons.stateAt(passage.mover, first!.t) : 'closed', cause: 'wreckage', progress: pistons?.movers[passage.mover]?.progress ?? 0 } };
      // Shut, as the plan has it for a boat that goes underneath: nothing was to open for it.
      if (this.plan.value.boats[wreck.index]?.under && pistons?.stateAt(passage.mover, world.time) === 'closed') {
        return { mover: passage.mover, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge: 'under', cause: null, progress: 0 } };
      }
      const mover = pistons?.movers[passage.mover];
      if (!mover || mover.rate === 0) {
        // Nothing drives it: it has stayed where it was, or fallen when its lock let go of it.
        const freed = !!pistons?.locks.some((l) => l.mover === passage.mover && l.freed >= 0);
        return { mover: passage.mover, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge: 'closed', cause: freed ? 'dropped' : 'idle', progress: 0 } };
      }
      const bridge = doing(passage.mover);
      if (bridge === 'open') {
        // Open on its marks and still in the way. Hit lower than anything of it stood when it was shut, it has opened downwards.
        let lowest = Infinity;
        for (const m of [...(this.level.preset ?? []), ...members]) {
          if (!actuatorOf(m.mat) && moverOf(this.zones, 0.5 * (m.x1 + m.x2)) === passage.mover) lowest = Math.min(lowest, m.y1, m.y2);
        }
        return { mover: passage.mover, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge, cause: wreck.hitY < lowest - 0.5 ? 'down' : null, progress: mover.progress } };
      }
      // What carries its winches has come down with them: the cable was reeled in, and the drum did not stay up.
      const why = cause(passage.mover);
      const sagged = (why === null || why === 'stall') && this.sagged(world, members, passage.mover);
      return { mover: passage.mover, verdict: { kind: 'crash', boat: wreck.spec.id, into, bridge, cause: sagged ? 'sag' : why, progress: mover.progress } };
    }

    // A vehicle lost on a stretch that was not closed under it.
    if (pistons && (world.failReason === 'water' || world.failReason === 'fall' || world.failReason === 'stuck' || world.failReason === 'flipped')) {
      const index = world.vehicles.findIndex((v) => v.state === 'failed');
      const lost = world.vehicles[index];
      if (lost) {
        while (this.road) this.thinkRoad(performance.now(), 1e9);
        for (let k = 0; k < this.zones.length; k++) {
          const zone = this.zones[k];
          if (lost.x < zone.x1 - 6 || lost.x > zone.x2 + 6) continue;
          // What the bridge was doing when the vehicle got to it: by the time the test is called lost, it may well have closed.
          const due = this.drives[index]?.on.find((w) => w.mover === k);
          const met = due ? pistons.stateAt(k, due.t0) : 'closed';
          const bridge = met !== 'closed' ? met : doing(k);
          if (bridge === 'closed') continue;
          // Down on its marks and not yet locked: by then if the vehicle met it on its way, at the end of the test if not.
          let down = bridge === 'closing' && pistons.movers[k].home;
          if (met === 'closing') {
            const told = pistons.log.filter((o) => o.mover === k && !o.open && o.t <= due!.t0).pop();
            const stalled = pistons.pistons.some((p) => p.mover === k && p.stalledAt >= 0);
            down = !!told && !stalled && due!.t0 >= told.t + (this.plan.value.movers[k]?.closes ?? 0);
          }
          // With nothing to drive it, it has been where its lock dropped it ever since it was told to open.
          return { mover: k, verdict: { kind: 'gap', vehicle: lost.spec.id, bridge: down ? 'unlocked' : bridge, cause: pistons.movers[k].rate === 0 ? 'dropped' : cause(k) } };
        }
      }
    }
    return null;
  }
}

/** The state of a boat in a test, or what stands for it on the plan. */
export type { BoatState };
