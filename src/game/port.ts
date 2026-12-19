import { signal } from '@preact/signals';
import type { LevelDef } from '../data/level-types';
import { BOAT_SPECS, clearance, standOutline, type BoatSpec, type BoatState } from '../sim/boats';
import { strokeOf, travelTime } from '../sim/fittings';
import { moverOf } from '../sim/hydraulics';
import { MATERIAL_LIST, type MaterialId } from '../sim/materials';
import type { BoatId, BoatPass, BreakMode, Design, DesignMember, LevelSim, Vec2, VehicleId, WaterDef } from '../sim/types';
import { GRAVITY, PHYSICS_HZ, SETTLE_TIME, World } from '../sim/world';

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
  /** `stall`: a piston has come to the end of what the linkage allows; `tear`: a piece has been pulled or crushed apart; `fold`: a deck has been bent where it has no hinge. */
  kind: 'stall' | 'tear' | 'fold';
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
  /** It has pistons to carry its orders out. */
  driven: boolean;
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
}

export interface VehiclePlan {
  type: VehicleId;
  dir: 1 | -1;
  depart: number;
  /** When it reaches its goal on a road without a gap; -1 if that has not been worked out yet. */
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
export type PortVerdict =
  | {
      kind: 'crash';
      boat: BoatId;
      /** What the boat ran into: a piece of the bridge, a float, a counterweight. */
      into: MaterialId | 'float' | 'weight';
      /** What the bridge in its lane was doing: `fixed` where it does not move. */
      bridge: 'fixed' | 'closed' | 'opening' | 'open' | 'closing';
      /** Why it was not out of the way: a piston that stalled, a shape that jams, a stretch with nothing to move it, or nothing in particular. */
      cause: 'stall' | 'jam' | 'fold' | 'idle' | null;
      /** How far open it was, from 0 to 1. */
      progress: number;
    }
  | {
      kind: 'gap';
      vehicle: VehicleId;
      /** `unlocked`: back down, its pistons home, and its lock not holding. */
      bridge: 'opening' | 'open' | 'closing' | 'unlocked';
      cause: 'stall' | 'jam' | 'fold' | null;
    }
  | {
      kind: 'manoeuvre';
      /** `jam`: the linkage cannot make this stroke; `fold`: a deck bent where it has no hinge; `lift`: a piece gave way under the weight of the bridge itself. */
      cause: 'jam' | 'fold' | 'lift';
      opening: boolean;
      mat: MaterialId;
      mode: BreakMode;
    };

/** Share of the site's gravity in which the mechanism is drawn open. */
const LIGHT = 0.1;
/** How many times faster than a test the mechanism is shown opening on the plan. */
const LOOK_RATE = 5;

const decimal = (n: number) => n.toFixed(1).replace('.', ',');
export { decimal };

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

  /** The vehicles driven along the road as if the bridge were the ground. */
  private road: World | null = null;
  private drives: { depart: number; arrive: number; on: { mover: number; t0: number; t1: number }[] }[] | null = null;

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
    let longest = 0;
    for (const m of this.design.members) longest = Math.max(longest, Math.abs(strokeOf(m)));
    return 1.6 * travelTime(longest, false) + 4;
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
      if (dry.events.length) {
        for (const e of dry.events) {
          if (this.jam || this.phase !== 'opening') break;
          if (e.type === 'stall') this.jam = { kind: 'stall', x: e.x, y: e.y, mover: pistons.pistons[pistons.pistonOf[e.member] - 1]?.mover ?? 0, u: pistons.pistons[pistons.pistonOf[e.member] - 1]?.u ?? 0 };
          else if (e.type === 'break') this.jam = { kind: e.mode === 'bending' ? 'fold' : 'tear', x: e.x, y: e.y, mover: moverOf(this.zones, e.x), u: Math.min(...pistons.movers.map((m) => m.progress)) };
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
        if (this.phase === 'opening') this.jam = { kind: 'stall', x: 0.5 * (this.zones[0].x1 + this.zones[0].x2), y: 0, mover: 0, u: Math.min(...pistons.movers.map((m) => m.progress)) };
        this.settle(this.phase === 'opening' ? 'open' : 'closed');
        return;
      }
      if ((dry.steps & 31) === 0 && performance.now() - start > budget) break;
    }
  }

  /** The mechanism has got where it was going. */
  private settle(at: 'open' | 'closed'): void {
    const dry = this.dry!;
    if (at === 'open') {
      this.openGaps = this.gaps(dry);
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
    const course = level.course;
    if (!course || !level.vehicles.length) {
      this.drives = level.vehicles.map((v) => ({ depart: SETTLE_TIME + (v.delay ?? 0), arrive: -1, on: [] }));
      return;
    }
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
    this.drives = null;
  }

  private thinkRoad(start: number, budget: number): void {
    const road = this.road;
    if (!road) return;
    const drives = (this.drives ??= road.vehicles.map((v) => ({ depart: v.startTime, arrive: -1, on: [] })));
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
    this.replan();
  }

  // ───────────────────────────── The plan ─────────────────────────────

  /** Puts together what the timeline shows, from the level, the bridge as drawn and what has been worked out so far. */
  private replan(): void {
    const { level } = this;
    const stages = level.stages ?? [];
    const movers: MoverPlan[] = this.zones.map((_, k) => {
      let stroke = 0;
      for (const m of this.design.members) {
        if (m.mat === 'piston' && moverOf(this.zones, 0.5 * (m.x1 + m.x2)) === k) stroke = Math.max(stroke, Math.abs(strokeOf(m)));
      }
      const driven = stroke > 0;
      const jam = this.jam && this.jam.mover === k ? this.jam : null;
      const opens = driven ? travelTime(stroke, true) : 0;
      const closes = driven ? travelTime(stroke, false) : 0;
      const orders = stages.filter((s) => s.bridge === undefined || s.bridge === k).map((s) => ({ t: SETTLE_TIME + s.time, open: s.open }));
      const spans: MoverPlan['spans'] = [];
      let value = 0;
      orders.forEach((order, i) => {
        if (!driven) return;
        const target = order.open ? (jam ? jam.u : 1) : 0;
        const whole = (order.open ? opens : closes) * Math.abs(target - value);
        const next = orders[i + 1]?.t ?? Infinity;
        const t1 = Math.min(order.t + whole, next);
        const reached = whole > 0 ? value + ((target - value) * (t1 - order.t)) / whole : target;
        spans.push({ t0: order.t, t1, from: value, to: reached });
        value = reached;
      });
      return { orders, spans, driven, stroke, opens, closes, jam };
    });
    const boats: BoatPlan[] = this.passages.map((p) => {
      let clash = false;
      if (p.mover >= 0 && movers[p.mover].orders.length) {
        const { least, most } = opennessBetween(movers[p.mover].spans, p.enter, p.leave);
        // Neither wide open nor shut for the whole of the passage. A bridge with orders and nothing to carry them out stays shut.
        clash = !(least >= 0.999 || most <= 0.001);
      }
      return { type: p.pass.type, dir: p.dir, enter: p.enter, leave: p.leave, mover: p.mover, clash };
    });
    const vehicles: VehiclePlan[] = level.vehicles.map((v, i) => {
      const drive = this.drives?.[i];
      return {
        type: v.type,
        dir: v.dir ?? 1,
        depart: drive?.depart ?? SETTLE_TIME + (v.delay ?? 0),
        arrive: drive?.arrive ?? -1,
        on: (drive?.on ?? []).map((w) => ({ ...w, clash: opennessBetween(movers[w.mover].spans, w.t0, w.t1).most > 0.001 })),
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

  /** Why the manoeuvre lost the test, if it did; null when the bridge failed the way any bridge does. */
  verdict(world: World, members: readonly DesignMember[]): PortVerdict | null {
    if (world.status !== 'failed') return null;
    const pistons = world.hydraulics;
    const t = world.endTime;
    const cause = (mover: number): 'stall' | 'jam' | 'fold' | null => {
      if (!pistons) return null;
      this.finish();
      if (this.jam && this.jam.mover === mover) return this.jam.kind === 'fold' ? 'fold' : 'jam';
      return pistons.pistons.some((p) => p.mover === mover && p.stalledAt >= 0) ? 'stall' : null;
    };
    const doing = (mover: number): 'closed' | 'opening' | 'open' | 'closing' => {
      const m = pistons?.movers[mover];
      if (!m || m.since < 0) return 'closed';
      if (m.open) return m.out && m.rate > 0 ? 'open' : 'opening';
      return pistons!.log.some((o) => o.mover === mover && !o.open && o.done >= 0 && o.t >= m.since) ? 'closed' : 'closing';
    };

    const wreck = world.boats?.list.find((b) => b.state === 'wrecked');
    if (world.failReason === 'boat' && wreck) {
      const passage = this.passages[wreck.index];
      const into: MaterialId | 'float' | 'weight' = wreck.hit >= 0 ? MATERIAL_LIST[world.mMat[wreck.hit]].id : world.hydraulics?.weights.some((w) => Math.hypot(world.x[w.node] - wreck.hitX, world.y[w.node] - wreck.hitY) < w.side + 0.6) ? 'weight' : 'float';
      if (passage.mover < 0) return { kind: 'crash', boat: wreck.spec.id, into, bridge: 'fixed', cause: null, progress: 0 };
      const mover = pistons?.movers[passage.mover];
      const bridge = doing(passage.mover);
      const idle = !mover || mover.rate === 0;
      return { kind: 'crash', boat: wreck.spec.id, into, bridge: idle ? 'closed' : bridge, cause: idle ? 'idle' : bridge === 'open' ? null : cause(passage.mover), progress: mover ? mover.progress : 0 };
    }

    // A piece that gave way while the bridge was on its way, with no vehicle on the stretch that moves.
    const first = world.breaks[0];
    if (first && pistons && !first.blow) {
      const moving = pistons.movingAt(first.t);
      if (moving >= 0) {
        const zone = this.zones[moving];
        const loaded = world.vehicles.some((v) => v.state !== 'waiting' && v.x + v.spec.length / 2 > zone.x1 && v.x - v.spec.length / 2 < zone.x2);
        const all: readonly DesignMember[] = [...(this.level.preset ?? []), ...members];
        const piece = all[first.source];
        if (!loaded && piece) {
          const order = [...pistons.log].reverse().find((o) => o.mover === moving && o.t <= first.t);
          const why = cause(moving);
          return { kind: 'manoeuvre', cause: why === 'fold' ? 'fold' : why === 'jam' ? 'jam' : 'lift', opening: order?.open ?? true, mat: piece.mat, mode: first.mode };
        }
      }
    }

    // A vehicle lost on a stretch that was not closed under it.
    if (pistons && (world.failReason === 'water' || world.failReason === 'fall' || world.failReason === 'stuck' || world.failReason === 'flipped')) {
      const lost = world.vehicles.find((v) => v.state === 'failed');
      if (lost) {
        for (let k = 0; k < this.zones.length; k++) {
          const zone = this.zones[k];
          if (lost.x < zone.x1 - 6 || lost.x > zone.x2 + 6) continue;
          const bridge = doing(k);
          if (bridge === 'closed') continue;
          const down = bridge === 'closing' && pistons.movers[k].home;
          return { kind: 'gap', vehicle: lost.spec.id, bridge: down ? 'unlocked' : bridge, cause: cause(k) };
        }
      }
    }
    void t;
    return null;
  }
}

/** The state of a boat in a test, or what stands for it on the plan. */
export type { BoatState };
