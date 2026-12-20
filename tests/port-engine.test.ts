import { describe, expect, it, vi } from 'vitest';
import { BOAT_SPECS, Boat, clearance, standOutline } from '../src/sim/boats';
import { Blueprint, designCost } from '../src/sim/design';
import {
  HINGE_COST,
  LOCK_COST,
  LOCK_REACH,
  LOCK_TIME,
  PISTON_PUSH,
  PISTON_SPEED,
  WEIGHT_COST,
  WEIGHT_DENSITY,
  WINCH_LEAST,
  WINCH_PULL,
  WINCH_SPEED,
  clampStroke,
  clampWeight,
  defaultStroke,
  fullPace,
  strokeLimits,
  strokeOf,
  travelTime,
  travelTimeAt,
  weightSide,
} from '../src/sim/fittings';
import { lockParts } from '../src/sim/hydraulics';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { BoatId, Design, DesignMember, LevelSim, SimEvent, Stage, Vec2, VehicleId } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { F_DEBRIS, GRAVITY, SETTLE_TIME, World } from '../src/sim/world';
import { design, emptyLevel, member } from './helpers';

// Bridges of several tonnes opened and closed, several times over in a test: seconds of computing on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const g = GRAVITY;

/** A site with nothing in it but anchors, and the orders given to the bridge. */
const site = (anchors: Vec2[], stages: Stage[] = [], extra: Partial<LevelSim> = {}): LevelSim => emptyLevel(anchors, { bounds: { minX: -60, maxX: 80, minY: -60, maxY: 60 }, stages, ...extra });

/** The member of the world that a member of the design has become. */
function memberOf(world: World, source: number): number {
  for (let m = 0; m < world.nMembers; m++) if (world.mSource[m] === source && !(world.mFlags[m] & F_DEBRIS)) return m;
  return -1;
}

/** Weight of everything that is not fixed, N; its moment about the abscissa `px`, N·m (positive when it turns the bridge clockwise); its height times its weight, J. */
function weigh(world: World, px = 0): { weight: number; moment: number; energy: number } {
  let weight = 0;
  let moment = 0;
  let energy = 0;
  for (let i = 0; i < world.nNodes; i++) {
    if (world.fixed[i]) continue;
    weight += world.gmass[i] * g;
    moment += world.gmass[i] * g * (world.x[i] - px);
    energy += world.gmass[i] * g * world.y[i];
  }
  return { weight, moment, energy };
}

/** Runs a world until a time, and returns the events of the run. */
function until(world: World, time: number, each?: () => void): SimEvent[] {
  const events: SimEvent[] = [];
  while (world.time < time) {
    world.step();
    if (world.events.length) {
      events.push(...world.events);
      world.events.length = 0;
    }
    each?.();
  }
  return events;
}

/**
 * A leaf ten metres long: a deck on a truss, held by the anchor at (0, 0), locked on the anchor
 * at (10, 0), and pushed from the anchor at (0, -4) by a piston that holds its low chord 3 m out.
 */
function leaf(stroke: number, web: 'wood' | 'steel' = 'wood'): { anchors: Vec2[]; design: Design } {
  const anchors = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 0, y: -4 },
  ];
  const b = new Blueprint(anchors).road(0, 0, 10, 0);
  for (let x = 0; x < 10; x += 2) b.add(web, x, 0, x + 1, -2).add(web, x + 1, -2, x + 2, 0);
  b.path(web, [1, -2], [3, -2], [5, -2], [7, -2], [9, -2]);
  b.piston(0, -4, 3, -2, stroke).lock(10, 0);
  return { anchors, design: b.build() };
}

/**
 * The same deck with its truss above it, on an upright piston that stands `at` metres from the
 * hinge: the arm of the piston about the hinge is then `at`, and nothing else.
 */
function uprightLeaf(at: number, stroke: number, web: 'wood' | 'steel' = 'wood'): { anchors: Vec2[]; design: Design } {
  const anchors = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: at, y: -3 },
  ];
  const b = new Blueprint(anchors).road(0, 0, 10, 0);
  for (let x = 0; x < 10; x += 2) b.add(web, x, 0, x + 1, 2).add(web, x + 1, 2, x + 2, 0);
  b.path(web, [1, 2], [3, 2], [5, 2], [7, 2], [9, 2]);
  b.piston(at, -3, at, 0, stroke).lock(10, 0);
  return { anchors, design: b.build() };
}

/**
 * A bascule: a steel leaf that runs `span` metres one way from its pivot at (0, 0) and four
 * metres the other way, its deck doubled by a girder over the pivot, a lock at each end, and a
 * piston from the anchor 3 m under the pivot. A counterweight of `weight` kg hangs under the tail.
 */
function bascule(span: number, weight: number, stroke = 2): { anchors: Vec2[]; design: Design } {
  const anchors = [
    { x: 0, y: 0 },
    { x: -4, y: 0 },
    { x: span, y: 0 },
    { x: 0, y: -3 },
  ];
  const b = new Blueprint(anchors).road(-4, 0, span, 0);
  for (let x = -4; x < span; x += 2) b.steel([x, 0], [x + 1, -2], [x + 2, 0]);
  for (let x = -3; x < span - 1; x += 2) b.steel([x, -2], [x + 2, -2]);
  b.steel([-4, 0], [0, 0], [6, 0]);
  b.piston(0, -3, 3, -2, stroke).lock(-4, 0).lock(span, 0);
  if (weight) b.weight(-3, -2, weight);
  return { anchors, design: b.build() };
}

describe('the fittings of a bridge that moves', () => {
  it('lets a piston lengthen by six tenths of its length and shorten by four, by the decimetre', () => {
    expect(strokeLimits(3)).toEqual({ min: -1.2, max: 1.8 });
    expect(strokeLimits(4.47)).toEqual({ min: -1.7, max: 2.6 });
    expect(clampStroke(3, 5)).toBe(1.8);
    expect(clampStroke(3, -5)).toBe(-1.2);
    expect(clampStroke(3, 0.74)).toBe(0.7);
    expect(clampStroke(3, -0.04)).toBe(0);
    expect(defaultStroke(3)).toBe(0.8);
    expect(defaultStroke(Math.hypot(4, 4))).toBe(1.4);
  });

  it('casts counterweights by the half tonne, and draws them as big as they are heavy', () => {
    expect(clampWeight(1240)).toBe(1000);
    expect(clampWeight(1260)).toBe(1500);
    expect(clampWeight(10)).toBe(500);
    expect(clampWeight(99999)).toBe(8000);
    // Four times the mass, twice the side: the same depth of concrete behind the picture.
    expect(weightSide(4000) / weightSide(1000)).toBeCloseTo(2, 12);
    const depth = 1000 / WEIGHT_DENSITY / weightSide(1000) ** 2;
    expect(depth).toBeGreaterThan(1);
    expect(depth).toBeLessThan(2);
  });

  it('prices a piston by the metre, and each counterweight, lock and hinge', () => {
    const b = new Blueprint().piston(0, 0, 3, 0, 1).weight(3, 0, 2000).lock(3, 0).hinge(0, 0);
    expect(designCost(b.build())).toBe(3 * MATERIALS.piston.cost + 2 * WEIGHT_COST + LOCK_COST + HINGE_COST);
    // A bridge with none of them says nothing of them, and costs what it did.
    const plain = new Blueprint().road(0, 0, 4, 0).build();
    expect(Object.keys(plain)).toEqual(['members', 'floats']);
    expect(designCost(plain)).toBe(4 * MATERIALS.road.cost);
  });

  it('is drawn by a blueprint, stroke and all, and mirrored with the rest', () => {
    const b = new Blueprint().road(0, 0, 4, 0).piston(0, -3, 2, 0, 9).weight(2, 0, 1500).lock(4, 0).hinge(0, 0).mirror(4);
    const d = b.build();
    const pistons = d.members.filter((m) => m.mat === 'piston');
    expect(pistons.length).toBe(2);
    // Asked for nine metres of stroke, a piston of 3.6 m gives what it can.
    expect(pistons.map((p) => p.stroke)).toEqual([2.1, 2.1]);
    expect(pistons[1]).toMatchObject({ x1: 8, y1: -3, x2: 6, y2: 0 });
    expect(d.weights).toEqual([
      { x: 2, y: 0, mass: 1500 },
      { x: 6, y: 0, mass: 1500 },
    ]);
    expect(d.locks).toEqual([{ x: 4, y: 0 }]);
    expect(d.hinges).toEqual([
      { x: 0, y: 0 },
      { x: 8, y: 0 },
    ]);
    // A piston runs from one joint to the next: it is not cut in two by a joint on its way.
    expect(() => new Blueprint([{ x: 0, y: -2 }]).piston(0, -4, 0, 0, 1)).toThrow();
  });
});

describe('a piston', () => {
  it('is a bar while nothing tells it to move: as strong pushed as pulled, and too stout to buckle', () => {
    const column = (load: number, mat: 'piston' | 'steel') => {
      const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, 5, mat)]));
      world.extFy[world.nodeAt(0, 5)] = -load;
      world.advance(3);
      return world;
    };
    const strength = MATERIALS.piston.crushMax;
    expect(MATERIALS.piston.tensionMax).toBe(strength);
    const held = column(0.97 * strength, 'piston');
    expect(held.breaks.length).toBe(0);
    expect(held.mForce[0] / (0.97 * strength + held.gmass[held.nodeAt(0, 5)] * g)).toBeCloseTo(-1, 3);
    // With no order to obey it has not moved a millimetre.
    expect(held.hydraulics!.pistons[0].u).toBe(0);
    expect(held.mL0[0]).toBe(5);
    const crushed = column(1.03 * strength, 'piston');
    expect(crushed.breaks.length).toBe(1);
    expect(crushed.breaks[0].mode).toBe('compression');
    // Five metres of steel bar buckle at half of that.
    expect(column(0.55 * strength, 'steel').breaks[0].mode).toBe('buckling');
  });

  it('changes length at a finite speed: half a metre a second at most, and the time its stroke says', () => {
    const { anchors, design: d } = leaf(2);
    const world = new World(site(anchors, [{ time: 1, open: true }]), d);
    const p = world.hydraulics!.pistons[0];
    const order = SETTLE_TIME + 1;
    let fastest = 0;
    let arrived = NaN;
    let started = NaN;
    until(world, 12, () => {
      fastest = Math.max(fastest, Math.abs(p.speed));
      if (Number.isNaN(started) && p.u > 0) started = world.time;
      if (Number.isNaN(arrived) && p.u === 1) arrived = world.time;
    });
    // It waits for the lock of its bridge to have let go, then starts; it gets going and stops gently, and runs at full speed in between.
    expect(started - order).toBeGreaterThanOrEqual(LOCK_TIME);
    expect(started - order).toBeLessThan(LOCK_TIME + 0.01);
    expect(fastest).toBeGreaterThan(0.999 * PISTON_SPEED);
    expect(fastest).toBeLessThan(1.001 * PISTON_SPEED);
    expect(arrived - order).toBeCloseTo(LOCK_TIME + travelTime(2, true), 1);
    expect(world.mL0[p.member]).toBeCloseTo(p.closed + 2, 9);
    // Two metres at half a metre a second, and the time to get going and to stop: two seconds and a half more.
    expect(travelTime(2, true)).toBeGreaterThan(2 / PISTON_SPEED + 2.2);
    expect(travelTime(2, true)).toBeLessThan(2 / PISTON_SPEED + 2.6);
    // Coming home takes a little longer: the leaf is set down, not dropped.
    expect(travelTime(2, false)).toBeGreaterThan(travelTime(2, true) + 0.2);
    expect(travelTime(2, false)).toBeLessThan(travelTime(2, true) + 1);
    // A stroke twice as long takes four seconds more, not twice the time.
    expect(travelTime(4, true) - travelTime(2, true)).toBeCloseTo(2 / PISTON_SPEED, 1);
  });

  it('arrives together with the other pistons of its bridge, whatever their strokes', () => {
    // Two leaves side by side that have nothing to do with one another, one piston with twice the stroke of the other.
    const anchors = [
      { x: 0, y: 0 },
      { x: 0, y: -4 },
      { x: 20, y: 0 },
      { x: 20, y: -4 },
    ];
    const b = new Blueprint(anchors);
    for (const [x0, stroke] of [
      [0, 2],
      [20, 1],
    ]) {
      b.wood([x0, 0], [x0 + 2, 0], [x0 + 1, -2], [x0, 0]).wood([x0 + 1, -2], [x0 + 3, -2], [x0 + 2, 0]);
      b.piston(x0, -4, x0 + 3, -2, stroke);
    }
    const world = new World(site(anchors, [{ time: 0.5, open: true }]), b.build());
    const [long, short] = world.hydraulics!.pistons;
    expect([long.stroke, short.stroke]).toEqual([2, 1]);
    let fastLong = 0;
    let fastShort = 0;
    until(world, 10, () => {
      // At every instant they are as far along, each in its own stroke.
      expect(Math.abs(long.u - short.u)).toBeLessThan(1e-9);
      fastLong = Math.max(fastLong, long.speed);
      fastShort = Math.max(fastShort, short.speed);
    });
    expect(long.u).toBe(1);
    expect(short.u).toBe(1);
    expect(fastLong).toBeCloseTo(PISTON_SPEED, 3);
    expect(fastShort).toBeCloseTo(PISTON_SPEED / 2, 3);
  });

  it('turns a leaf about its hinge: the leaf stays the rigid thing it was, and comes back where it was', () => {
    const { anchors, design: d } = leaf(2);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 9, open: false },
      ]),
      d,
    );
    const lock = world.hydraulics!.locks[0];
    const tip = lock.nodes[1];
    const far = world.nodeAt(9, -2);
    until(world, 2.3);
    const rest = { x: world.x[tip], y: world.y[tip], force: world.mForce[world.hydraulics!.pistons[0].member] };
    until(world, 9.5);
    // Open: the tip has gone up six metres, and every joint is as far from the hinge as it was.
    expect(world.y[tip]).toBeGreaterThan(6);
    expect(Math.hypot(world.x[tip], world.y[tip])).toBeCloseTo(10, 1);
    expect(Math.hypot(world.x[far], world.y[far])).toBeCloseTo(Math.hypot(9, 2), 1);
    expect(world.breaks.length).toBe(0);
    until(world, 20);
    // Closed again: the same place to a tenth of a millimetre, the same force in the piston to 1 %.
    expect(world.hydraulics!.shut).toBe(true);
    expect(Math.hypot(world.x[tip] - rest.x, world.y[tip] - rest.y)).toBeLessThan(1e-4);
    expect(world.mForce[world.hydraulics!.pistons[0].member] / rest.force).toBeCloseTo(1, 2);
    expect(world.breaks.length).toBe(0);
  });

  it('does the work of lifting and no more: its push times its stroke is the weight times the height gained', () => {
    const { anchors, design: d } = leaf(2);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 9, open: false },
      ]),
      d,
    );
    const hyd = world.hydraulics!;
    until(world, 2.3);
    const low = weigh(world).energy;
    until(world, 10);
    const high = weigh(world).energy;
    const lift = high - low;
    // A tonne and a quarter raised by some three metres: about forty kilojoules. The piston gives that, to 2 %:
    // a little is lost in what swings, a little is taken or given back by the strain of the leaf itself.
    expect(lift).toBeGreaterThan(35e3);
    expect(hyd.work / lift).toBeGreaterThan(0.98);
    expect(hyd.work / lift).toBeLessThan(1.03);
    // Coming down, the weight gives it back: the piston holds the leaf back, and ends having spent almost nothing.
    until(world, 20);
    expect(hyd.work / lift).toBeGreaterThan(0);
    expect(hyd.work / lift).toBeLessThan(0.05);
  });

  it('pushes half as hard, over twice the stroke, when it stands twice as far from the hinge', () => {
    /** What a piston that does not move holds once the lock has let go, and what the lever law says it should, N. */
    const hang = (at: number) => {
      const { anchors, design: d } = uprightLeaf(at, 0);
      const world = new World(site(anchors, [{ time: 1, open: true }]), d);
      world.advance(7);
      expect(world.hydraulics!.locks[0].held).toBe(false);
      return { held: -world.mForce[world.hydraulics!.pistons[0].member], law: weigh(world).moment / at };
    };
    const lift = (at: number, stroke: number) => {
      const { anchors, design: d } = uprightLeaf(at, stroke);
      const world = new World(site(anchors, [{ time: 1, open: true }]), d);
      const p = world.hydraulics!.pistons[0];
      until(world, SETTLE_TIME + 0.99);
      const low = weigh(world).energy;
      let sum = 0;
      let n = 0;
      until(world, 12, () => {
        if (!p.moving) return;
        sum += -world.mForce[p.member];
        n++;
      });
      const pivot = world.nodeAt(0, 0);
      return { mean: sum / n, stroke: p.stroke, work: p.work, lift: weigh(world).energy - low, hinge: world.ry[pivot], weight: weigh(world).weight, push: -world.mForce[p.member] };
    };
    // Strokes that turn the leaf by the same 25°, to the decimetre.
    const near = lift(2, 0.8);
    const far = lift(4, 1.7);
    // What the piston holds is the moment of the leaf's weight over its own arm: to 2 %, two metres out and four.
    const holdNear = hang(2);
    const holdFar = hang(4);
    expect(holdNear.held / holdNear.law).toBeCloseTo(1, 1);
    expect(Math.abs(holdNear.held / holdNear.law - 1)).toBeLessThan(0.02);
    expect(Math.abs(holdFar.held / holdFar.law - 1)).toBeLessThan(0.02);
    expect(holdNear.held / holdFar.held).toBeGreaterThan(1.9);
    expect(holdNear.held / holdFar.held).toBeLessThan(2.1);
    // Twice the arm: half the force, twice the stroke, the same work.
    expect(near.mean / far.mean).toBeGreaterThan(1.7);
    expect(near.mean / far.mean).toBeLessThan(2.2);
    expect(far.stroke / near.stroke).toBeGreaterThan(1.9);
    expect(far.stroke / near.stroke).toBeLessThan(2.3);
    // To within the little that the strain of the leaf itself takes or gives back, and what the leaf came down by when its lock let go.
    for (const run of [near, far]) {
      expect(run.work / run.lift).toBeGreaterThan(0.98);
      expect(run.work / run.lift).toBeLessThan(1.06);
    }
    // (To the decimetre of stroke the two leaves do not turn by quite the same angle: 24° and 25°.)
    expect(near.work / far.work).toBeGreaterThan(0.88);
    expect(near.work / far.work).toBeLessThan(1);
    // And the hinge: pushed up close to it with more than the leaf weighs, the leaf has to be held down there.
    expect(near.push).toBeGreaterThan(2 * near.weight);
    expect(near.hinge).toBeLessThan(-near.weight);
    // Pushed up further out with about what it weighs, it hardly loads its hinge at all.
    expect(Math.abs(far.hinge)).toBeLessThan(0.3 * far.weight);
  });

  it('stops where it is when it is asked for more than it can push with: nothing breaks, and the gauge says why', () => {
    // Sixteen metres of steel leaf on a piston that holds it 3 m from its pivot.
    const { anchors, design: d } = bascule(16, 0);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 8, open: false },
      ]),
      d,
    );
    const p = world.hydraulics!.pistons[0];
    const events = until(world, 9);
    const stall = events.find((e) => e.type === 'stall');
    expect(stall).toBeDefined();
    expect(stall!.t).toBeLessThan(6);
    expect(p.stalled).toBe(true);
    // It has hardly moved, and pushes with what its pump can give, to within a few per cent.
    expect(p.u).toBeLessThan(0.1);
    expect(-world.mForce[p.member] / PISTON_PUSH).toBeGreaterThan(0.97);
    expect(-world.mForce[p.member] / PISTON_PUSH).toBeLessThan(1.06);
    expect(world.breaks.length).toBe(0);
    // A piston at its limit reads as a piece at its limit.
    expect(world.mPeak[p.member]).toBeGreaterThan(0.99);
    expect(world.mPeak[p.member]).toBeLessThanOrEqual(1);
    const loads = new Float64Array(world.nMembers);
    expect(world.memberLoads(loads)).toBeGreaterThan(0.99);
    expect(loads[p.member]).toBeGreaterThan(0.99);
    // Told to close, it comes back, and the bridge is whole and shut.
    until(world, 18);
    expect(p.stalled).toBe(false);
    expect(world.hydraulics!.shut).toBe(true);
    expect(world.breaks.length).toBe(0);
  });

  it('holds back a load that goes its way instead of fighting it: closing costs it no effort', () => {
    const { anchors, design: d } = leaf(2);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 9, open: false },
      ]),
      d,
    );
    const p = world.hydraulics!.pistons[0];
    let opening = 0;
    let closing = 0;
    until(world, 20, () => {
      if (!p.moving) return;
      if (world.hydraulics!.movers[0].open) opening = Math.max(opening, p.effort);
      else closing = Math.max(closing, p.effort);
    });
    expect(opening).toBeGreaterThan(0.2);
    expect(closing).toBe(0);
  });

  it('leaves the leaf swinging a little when it stops: a leaf has inertia, and a heavier one swings harder', () => {
    /** How much the force in the piston swings just after the stop at the open mark, and two seconds later, N. */
    const swing = (span: number, weight: number) => {
      const { anchors, design: d } = span === 10 ? leaf(2) : bascule(span, weight);
      const world = new World(site(anchors, [{ time: 1, open: true }]), d);
      const p = world.hydraulics!.pistons[0];
      // It gets to its mark when its stroke says, once the lock has let go (the heavy one a few tenths of a second later: its pump gave all it had to set it moving).
      until(world, SETTLE_TIME + 1 + LOCK_TIME + travelTime(2, true) + 0.4);
      expect(p.u).toBe(1);
      const range = (seconds: number) => {
        let lo = Infinity;
        let hi = -Infinity;
        until(world, world.time + seconds, () => {
          lo = Math.min(lo, world.mForce[p.member]);
          hi = Math.max(hi, world.mForce[p.member]);
        });
        return (hi - lo) / 2;
      };
      const first = range(1);
      until(world, world.time + 1);
      return { first, later: range(1), mass: world.structureMass(), breaks: world.breaks.length };
    };
    const light = swing(10, 0);
    const heavy = swing(16, 4000);
    expect(light.breaks + heavy.breaks).toBe(0);
    // A tonne and a quarter of wooden leaf: a tremor of a hundred newtons or so, which dies away.
    expect(light.first).toBeGreaterThan(50);
    expect(light.first).toBeLessThan(5e3);
    expect(light.later).toBeLessThan(0.7 * light.first);
    // Eight and a half tonnes of steel leaf and counterweight: tens of kilonewtons, though it was stopped as gently.
    expect(heavy.mass).toBeGreaterThan(6 * light.mass);
    expect(heavy.first).toBeGreaterThan(8 * light.first);
    expect(heavy.first).toBeLessThan(60e3);
    expect(heavy.later).toBeLessThan(0.8 * heavy.first);
  });
});

/** A block of `mass` kg on a hook, ten metres under the drum of a winch that is to reel in `haul` metres. */
function hoist(mass: number, haul: number): { anchors: Vec2[]; design: Design } {
  const anchors = [{ x: 0, y: 10 }];
  return { anchors, design: new Blueprint(anchors).winch(0, 10, 0, 0, haul).weight(0, 0, mass).build() };
}

/**
 * A span of twelve metres between two quays, locked on the edge of each, under two drums that
 * stand `lean` metres further out than its ends and `top` metres above them: two winches take
 * it by its ends and lift it `rise` metres.
 */
function liftSpan(rise: number, lean = 0, top = 12): { anchors: Vec2[]; design: Design } {
  const anchors = [
    { x: 0, y: 0 },
    { x: 12, y: 0 },
    { x: -lean, y: top },
    { x: 12 + lean, y: top },
  ];
  const b = new Blueprint(anchors).road(0, 0, 12, 0);
  for (let x = 0; x < 12; x += 2) b.steel([x, 0], [x + 1, 2], [x + 2, 0]);
  b.steel([1, 2], [3, 2], [5, 2], [7, 2], [9, 2], [11, 2]).lock(0, 0).lock(12, 0);
  // Each cable is shortened by what takes its hook straight up.
  const haul = Math.hypot(lean, top) - Math.hypot(lean, top - rise);
  b.winch(-lean, top, 0, 0, haul).winch(12 + lean, top, 12, 0, haul);
  return { anchors, design: b.build() };
}

describe('a winch', () => {
  it('only ever shortens: by all of its cable but the metre and a half of its block and hook', () => {
    expect(strokeLimits(10, 'winch')).toEqual({ min: -(10 - WINCH_LEAST), max: 0 });
    expect(strokeLimits(15.03, 'winch')).toEqual({ min: -13.5, max: 0 });
    // Too short to reel anything in: a stroke of nothing, and no minus sign on it.
    expect(Object.is(strokeLimits(1.2, 'winch').min, 0)).toBe(true);
    expect(clampStroke(10, 3, 'winch')).toBe(0);
    expect(clampStroke(10, -20, 'winch')).toBe(-8.5);
    expect(clampStroke(10, -6.04, 'winch')).toBe(-6);
    // Just drawn, it reels in half of its cable.
    expect(defaultStroke(10, 'winch')).toBe(-5);
    const b = new Blueprint([{ x: 0, y: 10 }]).winch(0, 10, 0, 0, 6);
    const d = b.build();
    expect(d.members[0]).toMatchObject({ mat: 'winch', stroke: -6 });
    expect(strokeOf(d.members[0])).toBe(-6);
    // Priced by the metre, as a cable is; and it runs from one joint to the next, with none on its way.
    expect(designCost(d)).toBe(10 * MATERIALS.winch.cost);
    expect(() => new Blueprint([{ x: 0, y: 4 }]).winch(0, 10, 0, 0, 6)).toThrow();
    expect(MATERIALS.winch.tensionOnly).toBe(true);
  });

  it('is a cable while nothing tells it to move: it carries what hangs on it, and nothing that pushes', () => {
    const { anchors, design: d } = hoist(2000, 6);
    const world = new World(site(anchors), d);
    until(world, 4);
    const w = world.hydraulics!.pistons[0];
    expect(w.kind).toBe('winch');
    expect(w.u).toBe(0);
    // It carries the block and half of its own cable; the drum carries the other half.
    const weight = weigh(world).weight;
    expect(weight).toBeGreaterThan(2000 * g);
    expect(world.mForce[w.member] / weight).toBeCloseTo(1, 2);
    // Stood on end under a block, it holds nothing up: the block falls as if nothing were there.
    const under = [{ x: 0, y: 0 }];
    const fall = new World(site(under), new Blueprint(under).winch(0, 0, 0, 4, 2).weight(0, 4, 2000).build());
    const top = fall.nodeAt(0, 4);
    until(fall, SETTLE_TIME + 0.5);
    expect(fall.y[top]).toBeLessThan(4 - 0.4 * g * 0.5 * 0.5);
    expect(fall.mForce[fall.hydraulics!.pistons[0].member]).toBe(0);
  });

  it('hauls what hangs on it straight up, a metre and a half a second at most; its pull is the weight, its work the weight times the height', () => {
    const { anchors, design: d } = hoist(2000, 6);
    const world = new World(site(anchors, [{ time: 1, open: true }]), d);
    const w = world.hydraulics!.pistons[0];
    const hook = world.nodeAt(0, 0);
    until(world, SETTLE_TIME + 1);
    const weight = weigh(world).weight;
    const low = world.y[hook];
    let fastest = 0;
    let arrived = -1;
    until(world, SETTLE_TIME + 12, () => {
      fastest = Math.max(fastest, world.vy[hook]);
      if (arrived < 0 && w.u === 1) arrived = world.time;
    });
    expect(w.stroke).toBe(-6);
    expect(world.y[hook] - low).toBeCloseTo(6, 2);
    expect(Math.abs(world.x[hook])).toBeLessThan(1e-6);
    expect(fastest).toBeGreaterThan(0.97 * WINCH_SPEED);
    expect(fastest).toBeLessThan(1.05 * WINCH_SPEED);
    // It takes the time its pace says: no lock to wait for here.
    expect(world.hydraulics!.movers[0].rate).toBeCloseTo(WINCH_SPEED / 6, 12);
    expect(arrived - (SETTLE_TIME + 1)).toBeCloseTo(travelTimeAt(WINCH_SPEED / 6, true), 1);
    expect(travelTimeAt(WINCH_SPEED / 6, true)).toBeLessThan(travelTime(6, true) / 2);
    // At rest again, it carries the weight, and no more.
    expect(world.mForce[w.member] / weight).toBeCloseTo(1, 2);
    expect(world.hydraulics!.work / (weight * 6)).toBeCloseTo(1, 1);
    expect(world.breaks.length).toBe(0);
  });

  it('lets down what it has hauled up as fast as it pays out, and no faster: the load does the work', () => {
    const { anchors, design: d } = hoist(2000, 6);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 10, open: false },
      ]),
      d,
    );
    const w = world.hydraulics!.pistons[0];
    const hook = world.nodeAt(0, 0);
    let fastest = 0;
    let closing = 0;
    let slack = false;
    until(world, SETTLE_TIME + 22, () => {
      if (world.hydraulics!.movers[0].open) return;
      fastest = Math.min(fastest, world.vy[hook]);
      closing = Math.max(closing, w.effort);
      if (world.mLen[w.member] < world.mL0[w.member] - 1e-4) slack = true;
    });
    expect(w.u).toBe(0);
    expect(world.y[hook]).toBeCloseTo(0, 1);
    expect(-fastest).toBeGreaterThan(0.97 * WINCH_SPEED);
    expect(-fastest).toBeLessThan(1.05 * WINCH_SPEED);
    // Paying out costs its motor nothing, and the cable never went slack: the block came down on it.
    expect(closing).toBe(0);
    expect(slack).toBe(false);
    // What it gave going up, it took back coming down.
    expect(Math.abs(world.hydraulics!.work)).toBeLessThan(0.05 * 2000 * g * 6);
  });

  it('stops where it is when the load is more than its motor can haul: nothing breaks, and the gauge says why', () => {
    // Four tonnes weigh more than its pull; three and a half are within it, near enough to its limit to slow it down.
    expect(4000 * g).toBeGreaterThan(WINCH_PULL);
    expect(3500 * g).toBeLessThan(WINCH_PULL);
    const heavy = hoist(4000, 6);
    const world = new World(
      site(heavy.anchors, [
        { time: 1, open: true },
        { time: 8, open: false },
      ]),
      heavy.design,
    );
    const w = world.hydraulics!.pistons[0];
    const events = until(world, SETTLE_TIME + 7);
    const stall = events.find((e) => e.type === 'stall');
    expect(stall).toBeDefined();
    expect(w.stalled).toBe(true);
    expect(w.u).toBeLessThan(0.02);
    expect(world.breaks.length).toBe(0);
    expect(world.mPeak[w.member]).toBeGreaterThan(0.99);
    expect(world.mPeak[w.member]).toBeLessThanOrEqual(1);
    // Told to close, it is back on its mark, and a cable again.
    until(world, SETTLE_TIME + 14);
    expect(w.u).toBe(0);
    expect(w.stalled).toBe(false);

    const near = hoist(3500, 6);
    const slow = new World(site(near.anchors, [{ time: 1, open: true }]), near.design);
    const p = slow.hydraulics!.pistons[0];
    let arrived = -1;
    const told = until(slow, SETTLE_TIME + 30, () => {
      if (arrived < 0 && p.u === 1) arrived = slow.time;
    });
    expect(told.some((e) => e.type === 'stall')).toBe(false);
    expect(arrived).toBeGreaterThan(0);
    expect(arrived - (SETTLE_TIME + 1)).toBeGreaterThan(1.3 * travelTimeAt(WINCH_SPEED / 6, true));
    expect(slow.mPeak[p.member]).toBeGreaterThan(0.9);
  });

  it('lifts a span by its two ends, level, once its locks have let go; sets it down again, and the locks take it back', () => {
    const { anchors, design: d } = liftSpan(8);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 14, open: false },
      ]),
      d,
    );
    const h = world.hydraulics!;
    const left = world.nodeAt(0, 0, 1);
    const right = world.nodeAt(12, 0, 1);
    expect(h.pistons.map((p) => p.stroke)).toEqual([-8, -8]);
    until(world, SETTLE_TIME + 1);
    const weight = weigh(world).weight;
    const settled = world.mForce[h.pistons[0].member];
    // While its locks let go, the winches wait: they do not haul against them.
    const events = until(world, SETTLE_TIME + 1 + 0.9 * LOCK_TIME);
    expect(h.pistons.every((p) => p.u === 0)).toBe(true);
    let tilt = 0;
    let sway = 0;
    let pull = 0;
    until(world, SETTLE_TIME + 13, () => {
      tilt = Math.max(tilt, Math.abs(world.y[left] - world.y[right]));
      sway = Math.max(sway, Math.abs(world.x[left]), Math.abs(world.x[right] - 12));
      pull = Math.max(pull, world.mForce[h.pistons[0].member], world.mForce[h.pistons[1].member]);
    });
    expect(h.movers[0].out).toBe(true);
    expect(world.y[left]).toBeCloseTo(8, 1);
    expect(world.y[right]).toBeCloseTo(8, 1);
    expect(tilt).toBeLessThan(0.01);
    expect(sway).toBeLessThan(0.05);
    // Each winch carries half of the span: a little more as it sets off, never half as much again.
    expect(world.mForce[h.pistons[0].member] / (weight / 2)).toBeCloseTo(1, 1);
    expect(pull).toBeLessThan(1.5 * (weight / 2));
    expect(events.filter((e) => e.type === 'lock' && !e.locked)).toHaveLength(2);
    // Down again: the locks take hold as its ends come within their reach, and carry the span as they did. Each
    // cable is taut beside a bearing eight times as stiff as it is: it keeps a ninth of what comes down there, as before the lift.
    const after = until(world, SETTLE_TIME + 30);
    expect(after.filter((e) => e.type === 'lock' && e.locked)).toHaveLength(2);
    expect(h.shut).toBe(true);
    expect(world.y[left]).toBeCloseTo(0, 2);
    expect(Math.abs(world.x[left])).toBeLessThan(0.005);
    expect(world.mForce[h.pistons[0].member]).toBeLessThan(0.15 * (weight / 2));
    expect(world.mForce[h.pistons[0].member] / settled).toBeCloseTo(1, 1);
    expect(world.breaks.length).toBe(0);
  });

  it('hauls harder on a cable that leans: only the part of its pull that points up lifts', () => {
    // The same span under drums that stand three metres further out than its ends, and only ten metres up.
    const straight = liftSpan(6, 0, 10);
    const leaning = liftSpan(6, 3, 10);
    const pulls = (bridge: { anchors: Vec2[]; design: Design }) => {
      const world = new World(site(bridge.anchors, [{ time: 1, open: true }]), bridge.design);
      const w = world.hydraulics!.pistons[0];
      until(world, SETTLE_TIME + 1);
      const weight = weigh(world).weight;
      until(world, SETTLE_TIME + 16);
      expect(world.hydraulics!.movers[0].out).toBe(true);
      // (To within what the span and its cables stretch under a pull that is no longer straight.)
      expect(Math.abs(world.y[world.nodeAt(0, 0, 1)] - 6)).toBeLessThan(0.1);
      return world.mForce[w.member] / (weight / 2);
    };
    expect(pulls(straight)).toBeCloseTo(1, 1);
    // Up there its cable runs three metres out for four metres up: it pulls five to lift four.
    expect(pulls(leaning)).toBeGreaterThan(1.2);
    expect(pulls(leaning)).toBeLessThan(1.3);
  });

  it('arrives together with a piston of its bridge: the pace is that of the one that would take longest', () => {
    // A winch with six metres to reel in, and a piston with one metre to make: four seconds at a winch's speed, two at a piston's.
    const anchors = [
      { x: 0, y: 10 },
      { x: 6, y: -3 },
    ];
    const b = new Blueprint(anchors).winch(0, 10, 0, 0, 6).weight(0, 0, 1000).piston(6, -3, 6, 0, 1).weight(6, 0, 500);
    const d = b.build();
    expect(fullPace(d.members)).toBeCloseTo(Math.min(WINCH_SPEED / 6, PISTON_SPEED / 1), 12);
    const world = new World(site(anchors, [{ time: 1, open: true }]), d);
    const [first, second] = world.hydraulics!.pistons;
    expect(world.hydraulics!.movers[0].rate).toBeCloseTo(WINCH_SPEED / 6, 12);
    let apart = 0;
    until(world, SETTLE_TIME + 12, () => {
      apart = Math.max(apart, Math.abs(first.u - second.u));
    });
    expect(first.u).toBe(1);
    expect(second.u).toBe(1);
    expect(apart).toBeLessThan(1e-9);
    // With twelve metres to reel in... it cannot: its cable is ten metres long. With a piston of three metres of stroke, the piston sets the pace.
    const slow = new Blueprint(anchors).winch(0, 10, 0, 0, 6).weight(0, 0, 1000).piston(6, -3, 6, 2, 3).build();
    expect(fullPace(slow.members)).toBeCloseTo(PISTON_SPEED / 3, 12);
  });
});

describe('a counterweight', () => {
  it('is mass on its joint: it weighs, and it has to be set moving', () => {
    const anchors = [{ x: 0, y: 0 }];
    const bare = new World(site(anchors), new Blueprint(anchors).steel([0, 0], [0, -3]).build());
    const hung = new World(site(anchors), new Blueprint(anchors).steel([0, 0], [0, -3]).weight(0, -3, 2000).build());
    const node = hung.nodeAt(0, -3);
    expect(hung.gmass[node] - bare.gmass[node]).toBe(2000);
    expect(hung.mass[node] - bare.mass[node]).toBe(2000);
    expect(hung.structureMass() - bare.structureMass()).toBe(2000);
    hung.advance(3);
    expect(hung.mForce[0] / (hung.gmass[node] * g)).toBeCloseTo(1, 3);
    // An anchor carries what is hung on it without a word: a weight there is no weight on the bridge.
    const onAnchor = new World(site(anchors), new Blueprint(anchors).steel([0, 0], [0, -3]).weight(0, 0, 2000).build());
    expect(onAnchor.hydraulics!.weights.length).toBe(0);
  });

  it('balances a lever: what is left for the tie is the moment the weights leave over, and the pivot carries the rest', () => {
    // A beam on a pivot, a mass on each arm, and a tie to the ground at the end of the long arm.
    const lever = (a: number, b: number, left: number, right: number) => {
      const anchors = [
        { x: 0, y: 0 },
        { x: b, y: -3 },
      ];
      const bp = new Blueprint(anchors).steel([-a, 0], [0, 0], [b, 0]).steel([-a, 0], [0, 2], [b, 0]).steel([0, 0], [0, 2]).steel([b, 0], [b, -3]);
      if (left) bp.weight(-a, 0, left);
      if (right) bp.weight(b, 0, right);
      const d = bp.build();
      const world = new World(site(anchors), d, { unbreakable: true });
      world.advance(5);
      const { weight, moment } = weigh(world);
      const tie = world.mForce[memberOf(world, d.members.length - 1)];
      // An anchor also carries the half of each bar that ends on it.
      const all = weight + (world.gmass[world.nodeAt(0, 0)] + world.gmass[world.nodeAt(b, -3)]) * g;
      return { tie, law: -moment / b, pivot: world.ry[world.nodeAt(0, 0)], foot: world.ry[world.nodeAt(b, -3)], weight, all };
    };
    for (const [a, b, left, right] of [
      [4, 4, 2000, 1000],
      [2, 4, 2000, 1000],
      [1, 4, 4000, 1000],
      [1, 3, 3000, 1000],
      [2, 4, 1000, 2000],
    ]) {
      const run = lever(a, b, left, right);
      // Force times distance, summed with its sign, to a fraction of a per cent of the weights.
      expect(Math.abs(run.tie - run.law), `arms ${a} and ${b}, ${left} and ${right} kg`).toBeLessThan(0.002 * run.weight);
      // Pivot and tie together carry all the weight there is.
      expect((run.pivot + run.foot) / run.all).toBeCloseTo(1, 3);
    }
    // One tonne at four metres balances two tonnes at two metres, and four tonnes at one: the tie has only the beam's own lopsidedness to hold.
    const twoToOne = lever(2, 4, 2000, 1000);
    const fourToOne = lever(1, 4, 4000, 1000);
    expect(Math.abs(twoToOne.tie)).toBeLessThan(0.06 * twoToOne.weight);
    expect(Math.abs(fourToOne.tie)).toBeLessThan(0.06 * fourToOne.weight);
    // Equal weights on equal arms, then one of them doubled: the tie holds the extra tonne, the pivot twice that.
    const even = lever(4, 4, 1000, 1000);
    const odd = lever(4, 4, 2000, 1000);
    expect((odd.tie - even.tie) / (1000 * g)).toBeCloseTo(1, 1);
    expect((odd.pivot - even.pivot) / (2000 * g)).toBeCloseTo(1, 1);
  });

  it('takes off the piston what its moment takes off the leaf’s, and puts its weight on the pivot', () => {
    /** The leaf hanging on its pivot and on a piston that does not move, its locks let go. */
    const hang = (weight: number) => {
      const { anchors, design: d } = bascule(12, weight, 0);
      const world = new World(site(anchors, [{ time: 1, open: true }]), d);
      world.advance(12);
      const p = world.hydraulics!.pistons[0];
      expect(world.hydraulics!.locks.every((l) => !l.held)).toBe(true);
      // The arm of the piston about the pivot, and how much of its push is upwards: it leans.
      const a = world.ma[p.member];
      const arm = Math.abs(world.mUx[p.member] * (0 - world.y[a]) - world.mUy[p.member] * (0 - world.x[a]));
      const push = -world.mForce[p.member];
      return { push, up: push * Math.abs(world.mUy[p.member]), arm, moment: weigh(world).moment, pivot: world.ry[world.nodeAt(0, 0)], weight: weigh(world).weight };
    };
    const open = (weight: number) => {
      const { anchors, design: d } = bascule(12, weight);
      const world = new World(site(anchors, [{ time: 1, open: true }]), d);
      const p = world.hydraulics!.pistons[0];
      until(world, SETTLE_TIME + 0.99);
      const low = weigh(world).energy;
      let sum = 0;
      let n = 0;
      until(world, 12, () => {
        if (!p.moving) return;
        sum += p.effort;
        n++;
      });
      return { mean: sum / n, work: p.work, lift: weigh(world).energy - low, breaks: world.breaks.length, u: p.u };
    };
    const alone = hang(0);
    const helped = hang(3000);
    // What the piston holds is the moment of all the weights about the pivot, over its arm: to 2 %.
    expect(Math.abs((alone.push * alone.arm) / alone.moment - 1)).toBeLessThan(0.02);
    expect(Math.abs((helped.push * helped.arm) / helped.moment - 1)).toBeLessThan(0.02);
    // Three tonnes, three metres behind the pivot: 88 kN·m off that moment, and the piston's push falls with it.
    expect((alone.moment - helped.moment) / (3000 * g * 3)).toBeCloseTo(1, 2);
    expect(helped.moment / alone.moment).toBeLessThan(0.45);
    expect(helped.push / alone.push).toBeCloseTo(helped.moment / alone.moment, 1);
    // The pivot carries the counterweight, and what the piston no longer lifts as well: more than three tonnes more.
    expect(helped.weight - alone.weight).toBeCloseTo(3000 * g, 6);
    expect(helped.pivot - alone.pivot).toBeGreaterThan(3000 * g);
    expect((helped.pivot - alone.pivot) / (3000 * g + alone.up - helped.up)).toBeCloseTo(1, 2);
    // Opening: the piston strains a third less (it has twice the mass to set moving), and does less
    // than six tenths of the work: the counterweight comes down while the leaf goes up, and pays for the rest.
    const lifted = open(0);
    const balanced = open(3000);
    expect(lifted.breaks + balanced.breaks).toBe(0);
    expect(lifted.u).toBe(1);
    expect(balanced.u).toBe(1);
    expect(balanced.mean).toBeLessThan(0.7 * lifted.mean);
    expect(balanced.work).toBeLessThan(0.6 * lifted.work);
    for (const run of [lifted, balanced]) {
      expect(run.work / run.lift).toBeGreaterThan(0.98);
      expect(run.work / run.lift).toBeLessThan(1.05);
    }
  });

  it('lets a piston open a leaf it could not lift alone', () => {
    const open = (weight: number) => {
      const { anchors, design: d } = bascule(16, weight);
      const world = new World(
        site(anchors, [
          { time: 1, open: true },
          { time: 10, open: false },
        ]),
        d,
      );
      const events = until(world, 10);
      const u = world.hydraulics!.pistons[0].u;
      until(world, 24);
      return { u, stalled: events.some((e) => e.type === 'stall'), breaks: world.breaks.length, shut: world.hydraulics!.shut };
    };
    const alone = open(0);
    expect(alone.stalled).toBe(true);
    expect(alone.u).toBeLessThan(0.1);
    const helped = open(4000);
    expect(helped.stalled).toBe(false);
    expect(helped.u).toBe(1);
    for (const run of [alone, helped]) {
      expect(run.breaks).toBe(0);
      expect(run.shut).toBe(true);
    }
  });

  it('weighs less under water, by the water it displaces', () => {
    const hang = (level: number | null) => {
      const anchors = [{ x: 0, y: 0 }];
      const world = new World(site(anchors, [], level === null ? {} : { water: { level } }), new Blueprint(anchors).steel([0, 0], [0, -3]).weight(0, -3, 3000).build());
      world.advance(4);
      return world.mForce[0];
    };
    const dry = hang(null);
    // The block hangs 30 cm under its joint and is 95 cm high: water at -2 covers it, water at mid-height half of it.
    const side = weightSide(3000);
    expect(side).toBeCloseTo(0.953, 3);
    const drowned = hang(-2);
    const half = hang(-3.3 - side / 2);
    // Three tonnes of concrete are 1.25 m³, and displace 1.25 t of water. The bar is in the water too, and is lightened a little itself.
    const displaced = (3000 / WEIGHT_DENSITY) * 1000 * g;
    expect((dry - drowned) / displaced).toBeGreaterThan(1);
    expect((dry - drowned) / displaced).toBeLessThan(1.01);
    expect((dry - half) / displaced).toBeGreaterThan(0.495);
    expect((dry - half) / displaced).toBeLessThan(0.505);
  });
});

describe('a lock', () => {
  const members = (list: [number, number, number, number, DesignMember['mat']?][]): DesignMember[] => list.map(([x1, y1, x2, y2, mat]) => member(x1, y1, x2, y2, mat ?? 'steel'));

  it('cuts the bridge where it stands: each side takes what is attached to it', () => {
    // Two leaves that meet at (10, 0), each with a bar under its tip.
    const two = members([
      [8, 0, 10, 0, 'road'],
      [10, 0, 12, 0, 'road'],
      [9, -2, 10, 0],
      [10, 0, 11, -2],
      [8, 0, 9, -2],
      [11, -2, 12, 0],
    ]);
    const parts = lockParts([], two, [{ x: 10, y: 0 }])!;
    expect(parts.counts).toEqual([2]);
    const side = (i: number) => (two[i].x1 === 10 && two[i].y1 === 0 ? parts.halves[2 * i] : parts.halves[2 * i + 1]);
    expect(side(0)).toBe(side(2));
    expect(side(1)).toBe(side(3));
    expect(side(0)).not.toBe(side(1));
    // Their far ends are not on a lock: they are on the one node there is.
    expect(parts.halves[2 * 4]).toBe(0);
    expect(parts.halves[2 * 5 + 1]).toBe(0);
  });

  it('gives an upright post to the leaf its foot belongs to, whichever side that is', () => {
    // The post under the lock stands on the low chord of the leaf on the right.
    const two = members([
      [8, 0, 10, 0, 'road'],
      [10, 0, 12, 0, 'road'],
      [10, 0, 10, -2],
      [10, -2, 12, -2],
      [12, -2, 12, 0],
      [8, 0, 8, -2],
    ]);
    const parts = lockParts([], two, [{ x: 10, y: 0 }])!;
    expect(parts.counts).toEqual([2]);
    expect(parts.halves[2 * 2]).toBe(parts.halves[2 * 1]);
    expect(parts.halves[2 * 2]).not.toBe(parts.halves[2 * 0 + 1]);
  });

  it('leaves a stay with the side it comes from, and makes a side of a hanger that belongs to neither', () => {
    // A leaf from the left, a stay from a tower on the left, and on the right a single piece of deck to the bank.
    const anchors = [
      { x: 0, y: 8 },
      { x: 12, y: 0 },
      { x: 0, y: 0 },
    ];
    const bridge = members([
      [8, 0, 10, 0, 'road'],
      [6, 0, 8, 0, 'road'],
      [0, 8, 10, 0, 'cable'],
      [10, 0, 12, 0, 'road'],
    ]);
    const parts = lockParts(anchors, bridge, [{ x: 10, y: 0 }])!;
    expect(parts.counts).toEqual([2]);
    expect(parts.halves[2 * 2 + 1]).toBe(parts.halves[2 * 0 + 1]);
    expect(parts.halves[2 * 3]).not.toBe(parts.halves[2 * 0 + 1]);
    // A hanger from an anchor straight above the lock is tied to neither leaf: a third side, which both leave when they open.
    const hung = [...bridge, member(10, 6, 10, 0, 'cable')];
    const three = lockParts([...anchors, { x: 10, y: 6 }], hung, [{ x: 10, y: 0 }])!;
    expect(three.counts).toEqual([3]);
    expect(new Set([three.halves[2 * 0 + 1], three.halves[2 * 3], three.halves[2 * 4 + 1]]).size).toBe(3);
  });

  it('frees in one piece everything that rests on an anchor, and parts nothing where the bridge is of one piece', () => {
    const anchors = [
      { x: 10, y: 0 },
      { x: 0, y: 0 },
    ];
    const onAnchor = members([
      [8, 0, 10, 0, 'road'],
      [9, -2, 10, 0],
      [8, 0, 9, -2],
      [10, -3, 10, 0, 'piston'],
    ]);
    const parts = lockParts(anchors, onAnchor, [{ x: 10, y: 0 }])!;
    // The anchor is one side, and all that was on it the other.
    expect(parts.counts).toEqual([2]);
    expect([parts.halves[1], parts.halves[3], parts.halves[7]]).toEqual([1, 1, 1]);
    // A lock in the deck of a truss whose low chord runs on under it: the joint is cut, and the bridge is still of one piece.
    const whole = members([
      [8, 0, 10, 0, 'road'],
      [10, 0, 12, 0, 'road'],
      [8, 0, 9, -2],
      [9, -2, 10, 0],
      [10, 0, 11, -2],
      [11, -2, 12, 0],
      [9, -2, 11, -2],
    ]);
    expect(lockParts([], whole, [{ x: 10, y: 0 }])!.counts).toEqual([2]);
    const world = new World(
      site(
        [
          { x: 8, y: 0 },
          { x: 12, y: 0 },
        ],
        [{ time: 0.5, open: true }],
      ),
      { members: whole, floats: [], locks: [{ x: 10, y: 0 }] },
    );
    expect(world.hydraulics!.locks.length).toBe(1);
    world.advance(6);
    // Told to open, the lock lets go, and nothing comes apart: the chord holds the two halves a hand apart at most.
    expect(world.hydraulics!.locks[0].held).toBe(false);
    expect(world.hydraulics!.locks[0].gap).toBeLessThan(0.1);
    expect(world.breaks.length).toBe(0);
    // A lock where a single member ends parts nothing: the joint is a joint.
    const end = new World(site([{ x: 8, y: 0 }]), { members: members([[8, 0, 10, 0]]), floats: [], locks: [{ x: 10, y: 0 }] });
    expect(end.hydraulics!.locks.length).toBe(0);
    expect(lockParts([], whole, [])).toBeNull();
  });

  it('on an anchor, lets go of the bridge and of nothing else: a tower that stands there stays, and so does what goes the other way', () => {
    // The end of a span on the edge of a quay, and on that same edge the post of a tower that stands on the quay behind it.
    const anchors = [
      { x: 10, y: 0 },
      { x: 6, y: 0 },
      { x: 10, y: 8 },
      { x: 12, y: 8 },
      { x: 8, y: 8 },
    ];
    const at = (list: DesignMember[]) => lockParts(anchors, list, [{ x: 10, y: 0 }])!;
    const site1 = members([
      [10, 0, 12, 0, 'road'],
      [10, 0, 11, 2],
      [11, 2, 12, 0],
      // The tower: a post on the edge, a leg on the other anchor, a rung and a diagonal between them.
      [10, 0, 10, 4],
      [6, 0, 6, 4],
      [6, 4, 10, 4],
      [6, 0, 10, 4],
      // A strut from the edge back up to the leg, and two winches from above: one to each end of the span.
      [10, 0, 6, 4],
      [10, 8, 10, 0, 'winch'],
      [12, 8, 12, 0, 'winch'],
    ]);
    const first = at(site1);
    expect(first.counts).toEqual([2]);
    // The deck and the diagonal of the span go; the post and the strut stay; the winch goes with what it lifts.
    expect([first.halves[0], first.halves[2]]).toEqual([1, 1]);
    expect([first.halves[6], first.halves[14]]).toEqual([0, 0]);
    expect(first.halves[17]).toBe(1);
    // And so does one that comes from behind, leaning over the quay.
    const leaning = at(
      members([
        [10, 0, 12, 0, 'road'],
        [8, 8, 10, 0, 'winch'],
      ]),
    );
    expect(leaning.halves[3]).toBe(1);
    // An upright that is of one piece with the span is its end post: it goes with it.
    const post = at(
      members([
        [10, 0, 12, 0, 'road'],
        [10, 0, 10, 2],
        [10, 2, 12, 2],
        [12, 2, 12, 0],
      ]),
    );
    expect(post.halves[2]).toBe(1);
    // With no deck there, or with deck on both sides, nothing says which is the bridge: all of it goes, as one piece.
    const bare = at(
      members([
        [10, 0, 12, 0],
        [10, 0, 8, 2],
      ]),
    );
    expect([bare.halves[0], bare.halves[2]]).toEqual([1, 1]);
    const through = at(
      members([
        [8, 0, 10, 0, 'road'],
        [10, 0, 12, 0, 'road'],
        [10, 0, 10, 3],
      ]),
    );
    expect([through.halves[1], through.halves[2], through.halves[4]]).toEqual([1, 1, 1]);
    // In the engine: the span hauled up by its two ends leaves the tower standing where it was.
    const d: Design = { members: site1, floats: [], locks: [{ x: 10, y: 0 }] };
    d.members[8].stroke = -4;
    d.members[9].stroke = -4;
    const world = new World(site(anchors, [{ time: 0.5, open: true }]), d);
    const top = world.nodeAt(10, 4);
    const end = world.nodeAt(10, 0, 1);
    world.advance(10);
    expect(world.breaks.length).toBe(0);
    expect(world.hydraulics!.pistons.map((p) => p.u)).toEqual([1, 1]);
    expect(world.y[end]).toBeCloseTo(4, 1);
    expect(Math.hypot(world.x[top] - 10, world.y[top] - 4)).toBeLessThan(0.01);
  });

  it('is a pin while the bridge is closed: a truss with a lock in it carries what it carried without', () => {
    const anchors = [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
    ];
    // Two trussed halves that lean on one another at the crown: an arch with three hinges, the third of which is the lock.
    const truss = (lock: boolean): Design => {
      const b = new Blueprint(anchors).steel([0, 0], [3, 3], [6, 4], [9, 3], [12, 0]).steel([0, 0], [3, 2], [6, 4], [9, 2], [12, 0]).steel([3, 2], [3, 3]).steel([9, 2], [9, 3]);
      if (lock) b.lock(6, 4);
      return b.build();
    };
    const settle = (d: Design) => {
      const world = new World(site(anchors), d, { unbreakable: true });
      world.extFy[world.nodeAt(3, 3)] = -40e3;
      world.advance(5);
      return world;
    };
    const plain = settle(truss(false));
    const locked = settle(truss(true));
    expect(locked.hydraulics!.locks.length).toBe(1);
    expect(locked.hydraulics!.locks[0].nodes.length).toBe(2);
    expect(locked.nNodes).toBe(plain.nNodes + 1);
    const scale = Math.max(...Array.from(plain.mForce.subarray(0, plain.nMembers)).map(Math.abs));
    for (let m = 0; m < plain.nMembers; m++) expect(Math.abs(locked.mForce[m] - plain.mForce[m]) / scale).toBeLessThan(0.002);
    // The two halves of the joint are two millimetres apart at most, and the lock carries what passes between them.
    const lock = locked.hydraulics!.locks[0];
    expect(lock.gap).toBeLessThan(0.002);
    expect(lock.force).toBeGreaterThan(10e3);
  });

  it('lets go when the bridge opens, handing over what it carried little by little; then nothing holds the two sides', () => {
    const { anchors, design: d } = leaf(0);
    // The piston has no stroke: the bridge is told to open, the lock lets go, and the leaf hangs on its piston.
    const world = new World(site(anchors, [{ time: 1, open: true }]), d);
    const lock = world.hydraulics!.locks[0];
    const p = world.hydraulics!.pistons[0];
    until(world, SETTLE_TIME + 0.9);
    const carried = lock.force;
    const locked = -world.mForce[p.member];
    expect(carried).toBeGreaterThan(2e3);
    let worst = 0;
    const events = until(world, SETTLE_TIME + 1 + LOCK_TIME + 3, () => (worst = Math.max(worst, -world.mForce[p.member])));
    expect(events.filter((e) => e.type === 'lock').map((e) => (e.type === 'lock' ? e.locked : null))).toEqual([false]);
    expect(lock.held).toBe(false);
    expect(lock.force).toBe(0);
    // The tip has come down a few centimetres: the leaf now holds itself up, on its hinge and its piston.
    expect(lock.gap).toBeGreaterThan(0.02);
    expect(lock.gap).toBeLessThan(LOCK_REACH);
    const hanging = -world.mForce[p.member];
    expect(hanging).toBeGreaterThan(2 * locked);
    // Handed over in a second rather than dropped: the piston never saw more than a twentieth above what it ends up holding.
    expect(worst / hanging).toBeLessThan(1.05);
  });

  it('takes hold again when the two sides come back within its reach, and is a pin once they are together', () => {
    const { anchors, design: d } = leaf(2);
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 9, open: false },
      ]),
      d,
    );
    const lock = world.hydraulics!.locks[0];
    const p = world.hydraulics!.pistons[0];
    const close = SETTLE_TIME + 9;
    let heldAt = NaN;
    let heldGap = NaN;
    let lowest = Infinity;
    const tip = lock.nodes[1];
    const events = until(world, 20, () => {
      if (world.time > close && Number.isNaN(heldAt) && lock.held) {
        heldAt = world.time;
        heldGap = lock.gap;
      }
      if (world.time > close) lowest = Math.min(lowest, world.y[tip]);
    });
    // It catches the leaf on its way down, as soon as the tip is within reach…
    expect(heldGap).toBeGreaterThan(0.5 * LOCK_REACH);
    expect(heldGap).toBeLessThanOrEqual(LOCK_REACH);
    // … is its seat from then on: the tip never goes below where it belongs by more than a few millimetres…
    expect(lowest).toBeGreaterThan(-0.01);
    // … and says it is shut once the two sides are together, a little before the piston is quite home.
    const shut = events.filter((e) => e.type === 'lock' && e.locked);
    expect(shut.length).toBe(1);
    expect(shut[0].t).toBeGreaterThan(heldAt);
    expect(shut[0].t).toBeLessThan(close + travelTime(2, false) + 0.5);
    expect(lock.shut).toBe(true);
    expect(lock.gap).toBeLessThan(0.002);
    expect(p.u).toBe(0);
  });

  it('does not catch a leaf that has not come back: its reach is thirty centimetres', () => {
    // A bascule whose tail is far too heavy: the piston has to pull the leaf down, and cannot.
    const { anchors, design: d } = bascule(12, 8000);
    d.weights!.push({ x: -2, y: 0, mass: 8000 }, { x: -1, y: -2, mass: 8000 });
    const world = new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 9, open: false },
      ]),
      d,
    );
    const hyd = world.hydraulics!;
    const events = until(world, 22);
    expect(world.breaks.length).toBe(0);
    // Open, then stalled on the way back: the pull it needs is more than it has.
    expect(events.some((e) => e.type === 'stall' && e.t > SETTLE_TIME + 9)).toBe(true);
    expect(hyd.pistons[0].u).toBeGreaterThan(0.05);
    expect(hyd.pistons[0].stalled).toBe(true);
    for (const lock of hyd.locks) {
      expect(lock.gap).toBeGreaterThan(LOCK_REACH);
      expect(lock.held).toBe(false);
      expect(lock.shut).toBe(false);
    }
    expect(hyd.shut).toBe(false);
    expect(LOCK_REACH).toBe(0.3);
  });

  it('is crossed without a jolt: a wheel weighs on it what it weighs on any other joint', () => {
    // Two leaves that meet at mid-span, opened and closed before the vehicle sets off.
    const cross = (type: VehicleId, moved: boolean) => {
      const anchors = [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 0, y: -4 },
        { x: 20, y: -4 },
      ];
      const bank = (x1: number, x2: number) => [
        { x: x1, y: 0 },
        { x: x2, y: 0 },
        { x: x2, y: -12 },
        { x: x1, y: -12 },
      ];
      const level: LevelSim = {
        terrain: [bank(-80, 0), bank(20, 100)],
        anchors,
        vehicles: [{ type, x: -8, goalX: 32, delay: moved ? 13 : 0 }],
        bounds: { minX: -80, maxX: 100, minY: -40, maxY: 40 },
        stages: moved
          ? [
              { time: 0.5, open: true },
              { time: 6, open: false },
            ]
          : [],
      };
      const b = new Blueprint(anchors).road(0, 0, 10, 0);
      for (let x = 0; x < 10; x += 2) b.steel([x, 0], [x + 1, -2], [x + 2, 0]);
      b.steel([1, -2], [3, -2], [5, -2], [7, -2], [9, -2]).piston(0, -4, 3, -2, 1.5).mirror(10).lock(10, 0);
      const world = new World(level, b.build());
      const v = world.vehicles[0];
      const weight = vehicleMass(v.spec) * g;
      const at = { lock: [9, 0], leaf: [9, 0] };
      let shutAt = NaN;
      while (world.status === 'running' && world.time < 60) {
        world.step();
        for (const e of world.events) if (e.type === 'lock' && e.locked) shutAt = e.t;
        world.events.length = 0;
        if (v.state !== 'driving') continue;
        let load = 0;
        for (let i = 0; i < v.n; i++) load += v.wLoad[i];
        // The whole vehicle over the lock, or on the leaf before it.
        const zone = v.x > 8 && v.x < 12 ? at.lock : v.x > 3 && v.x < 7 ? at.leaf : null;
        if (!zone) continue;
        zone[0] = Math.min(zone[0], load / weight);
        zone[1] = Math.max(zone[1], load / weight);
      }
      return { status: world.status, breaks: world.breaks.length, peak: world.peakUtil, lock: at.lock, leaf: at.leaf, shutAt, departed: v.startTime };
    };
    for (const type of ['scooter', 'car', 'truck'] as VehicleId[]) {
      const still = cross(type, false);
      const moved = cross(type, true);
      for (const run of [still, moved]) {
        expect(run.status, type).toBe('success');
        expect(run.breaks, type).toBe(0);
        // Over the lock the wheels carry the vehicle's weight, to within a tenth: no more of a bump than the leaf itself.
        expect(run.lock[0], type).toBeGreaterThan(0.9);
        expect(run.lock[1], type).toBeLessThan(1.1);
        expect(run.lock[1] - run.leaf[1], type).toBeLessThan(0.08);
      }
      // The lock was shut again before the vehicle set off, and having moved changes nothing to the crossing.
      expect(moved.shutAt).toBeLessThan(moved.departed);
      expect(Math.abs(moved.lock[1] - still.lock[1]), type).toBeLessThan(0.02);
    }
  });
});

describe('a hinge', () => {
  /** A fixed span, then a leaf that turns on the pier between them: the deck runs through from one to the other. */
  const pier = (hinged: boolean) => {
    const anchors = [
      { x: -8, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: -4 },
      { x: -8, y: -3 },
    ];
    const b = new Blueprint(anchors).road(-8, 0, 10, 0);
    for (let x = -8; x < 10; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
    b.wood([-7, -2], [-5, -2], [-3, -2], [-1, -2]).wood([-8, -3], [-7, -2]).wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2]);
    b.piston(0, -4, 3, -2, 1.6).lock(10, 0);
    if (hinged) b.hinge(0, 0);
    return new World(
      site(anchors, [
        { time: 1, open: true },
        { time: 8, open: false },
      ]),
      b.build(),
    );
  };

  it('lets the deck fold where a leaf turns: without it the deck is one girder, and tears there', () => {
    const rigid = pier(false);
    const events = until(rigid, 8);
    const first = events.find((e) => e.type === 'break');
    expect(first).toBeDefined();
    expect(first).toMatchObject({ type: 'break', mat: 'road', mode: 'bending' });
    // At the pier, as soon as the leaf has turned by a few degrees.
    if (first?.type === 'break') expect(Math.hypot(first.x, first.y)).toBeLessThan(0.3);
    expect(first!.t).toBeLessThan(SETTLE_TIME + 1 + LOCK_TIME + 2);
  });

  it('with it the leaf opens and closes, and the deck is bent nowhere', () => {
    const hinged = pier(true);
    expect(pier(false).nBends - hinged.nBends).toBe(1);
    let bent = 0;
    until(hinged, 18, () => {
      for (let b = 0; b < hinged.nBends; b++) if (hinged.bActive[b]) bent = Math.max(bent, hinged.bUtil[b]);
    });
    expect(hinged.breaks.length).toBe(0);
    expect(bent).toBeLessThan(0.2);
    expect(hinged.hydraulics!.shut).toBe(true);
  });
});

describe('boats', () => {
  it('have an outline seen from the bow: convex pieces, as wide and as high as their kind says', () => {
    for (const spec of Object.values(BOAT_SPECS)) {
      let top = -Infinity;
      let low = Infinity;
      let wide = 0;
      for (const piece of spec.shape) {
        const n = piece.length / 2;
        expect(n, spec.id).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < n; i++) {
          const [ax, ay] = [piece[2 * i], piece[2 * i + 1]];
          const [bx, by] = [piece[2 * ((i + 1) % n)], piece[2 * ((i + 1) % n) + 1]];
          const [cx, cy] = [piece[2 * ((i + 2) % n)], piece[2 * ((i + 2) % n) + 1]];
          // Counter-clockwise all the way round.
          expect((bx - ax) * (cy - by) - (by - ay) * (cx - bx), spec.id).toBeGreaterThanOrEqual(0);
          top = Math.max(top, ay);
          low = Math.min(low, ay);
        }
      }
      // The hull comes first, and is the widest thing at the waterline.
      for (let i = 0; i < spec.shape[0].length; i += 2) wide = Math.max(wide, Math.abs(spec.shape[0][i]));
      expect(top, spec.id).toBeCloseTo(spec.height, 6);
      expect(low, spec.id).toBeCloseTo(-spec.draught, 6);
      expect(2 * wide, spec.id).toBeCloseTo(spec.beam, 6);
      // From a few seconds to a dozen to go through.
      expect(spec.length / spec.speed, spec.id).toBeGreaterThan(2.5);
      expect(spec.length / spec.speed, spec.id).toBeLessThan(12);
    }
    // Of different heights: the barge passes where the yacht's mast does not.
    expect(BOAT_SPECS.barge.height).toBeLessThan(4);
    expect(BOAT_SPECS.trawler.height).toBeGreaterThan(2 * BOAT_SPECS.barge.height);
    expect(BOAT_SPECS.yacht.height).toBeGreaterThan(BOAT_SPECS.trawler.height);
    expect(BOAT_SPECS.tallship.height).toBeGreaterThan(BOAT_SPECS.coaster.height);
  });

  it('go through at their own time: bow at the bridge when the level says, stern past it a length later', () => {
    const boat = new Boat(0, { type: 'barge', x: 5, time: 8 });
    expect(boat.enter).toBeCloseTo(SETTLE_TIME + 8, 12);
    expect(boat.leave - boat.enter).toBeCloseTo(BOAT_SPECS.barge.length / BOAT_SPECS.barge.speed, 12);
    const slow = new Boat(1, { type: 'barge', x: 5, time: 8, speed: 2.5, dir: -1 });
    expect(slow.leave - slow.enter).toBeCloseTo(BOAT_SPECS.barge.length / 2.5, 12);
    expect([boat.dir, slow.dir]).toEqual([1, -1]);
    // Alone on a pond, with a car that has only to drive along the bank.
    const level: LevelSim = {
      terrain: [
        [
          { x: -100, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: -5 },
          { x: -100, y: -5 },
        ],
      ],
      anchors: [],
      vehicles: [{ type: 'car', x: 0, goalX: 10 }],
      bounds: { minX: -100, maxX: 100, minY: -20, maxY: 20 },
      boats: [{ type: 'yacht', x: 50, time: 6 }],
    };
    const world = new World(level, { members: [], floats: [] });
    const yacht = world.boats!.list[0];
    const states: string[] = [];
    let arrivedAt = NaN;
    while (world.status === 'running' && world.time < 30) {
      world.step();
      if (states[states.length - 1] !== yacht.state) states.push(yacht.state);
      if (Number.isNaN(arrivedAt) && world.vehicles[0].state === 'arrived') arrivedAt = world.time;
      // How far its bow is past the line: its speed times the time since it got there.
      expect(yacht.run).toBeCloseTo(yacht.speed * (world.time - world.dt - yacht.enter), 6);
    }
    expect(states).toEqual(['coming', 'crossing', 'through']);
    // The car was across long before, but the test is won only once the last boat is through.
    expect(arrivedAt).toBeLessThan(yacht.enter);
    expect(world.status).toBe('success');
    expect(world.endTime).toBeGreaterThanOrEqual(yacht.leave);
    expect(world.endTime).toBeLessThan(yacht.leave + 0.02);
  });

  it('ride the water of the level: up and down with its waves, and leaning with their slope', () => {
    const water = { level: -2, waveAmp: 0.3, waveLength: 11, wavePeriod: 3.2 };
    const world = new World(site([], [], { water, boats: [{ type: 'yacht', x: 3, time: 100 }] }), { members: [], floats: [] });
    const yacht = world.boats!.list[0];
    let high = -Infinity;
    let low = Infinity;
    let lean = 0;
    let top = 0;
    until(world, 8, () => {
      high = Math.max(high, yacht.y);
      low = Math.min(low, yacht.y);
      lean = Math.max(lean, Math.abs(yacht.roll));
      // The masthead: the top of the fourth piece of its outline.
      top = Math.max(top, Math.abs((yacht.outline[3][4] + yacht.outline[3][6]) / 2 - 3));
    });
    // Three quarters of the height of the waves: its hull lies across a third of their length, and rides their mean.
    expect(high - low).toBeGreaterThan(0.43);
    expect(high - low).toBeLessThan(0.48);
    expect((high + low) / 2).toBeCloseTo(-2, 1);
    // The waves slope by 0.17 at their steepest; across its beam a ballasted hull takes half of that…
    const steepest = (0.3 * 2 * Math.PI) / 11;
    expect(lean).toBeGreaterThan(0.45 * steepest);
    expect(lean).toBeLessThan(0.55 * steepest);
    // … which throws the head of a thirteen-metre mast a metre to either side.
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.2);
    // On still water it stands upright at the level of the water.
    const calm = new World(site([], [], { water: { level: -2 }, boats: [{ type: 'yacht', x: 3, time: 100 }] }), { members: [], floats: [] });
    calm.advance(1);
    expect(calm.boats!.list[0].y).toBe(-2);
    expect(calm.boats!.list[0].roll).toBe(0);
    expect(calm.boats!.list[0].maxY).toBeCloseTo(-2 + BOAT_SPECS.yacht.height, 9);
  });

  it('know how near the bridge comes to their outline: to the face of a bar, the underside of a deck, a float, a counterweight', () => {
    const spec = BOAT_SPECS.yacht;
    const outline = spec.shape.map((piece) => new Float64Array(piece.length));
    const box = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    standOutline(spec, 0, 0, 0, outline, box);
    expect([box.minX, box.maxX, box.minY, box.maxY]).toEqual([-1.8, 1.8, -1.9, 13]);
    const near = (d: Design, anchors: Vec2[]) => clearance(new World(site(anchors), d), outline, box, 5);
    const ends = (x1: number, y1: number, x2: number, y2: number) => [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
    // A steel bar across the mast, four metres up: in the outline.
    const across = near(design([member(-3, 4, 3, 4, 'steel')]), ends(-3, 4, 3, 4));
    expect(across.gap).toBeLessThan(0);
    expect(across.member).toBe(0);
    // The same bar above the masthead by a metre: a metre less half its thickness.
    const above = near(design([member(-3, 14, 3, 14, 'steel')]), ends(-3, 14, 3, 14));
    expect(above.gap).toBeCloseTo(1 - 0.085, 6);
    // A piece of deck whose joints are a metre above the masthead hangs 30 cm under their line.
    const deck = near(design([member(-2, 14, 2, 14, 'road')]), ends(-2, 14, 2, 14));
    expect(deck.gap).toBeCloseTo(0.7, 6);
    // An upright bar beside the hull, a metre off its widest point.
    const beside = near(design([member(2.8, -1, 2.8, 3, 'wood')]), ends(2.8, -1, 2.8, 3));
    expect(beside.gap).toBeGreaterThan(0.85);
    expect(beside.gap).toBeLessThan(0.95);
    // Nothing within reach: the reach itself.
    expect(near(design([member(20, 0, 24, 0, 'steel')]), ends(20, 0, 24, 0)).gap).toBe(5);
    // A counterweight of two tonnes hung over the cabin top: its block comes down to within reach of it.
    const hung = new Blueprint(ends(-4, 4, 4, 4)).steel([-4, 4], [0, 4], [4, 4]).weight(0, 4, 2000).build();
    const block = near(hung, ends(-4, 4, 4, 4));
    const side = weightSide(2000);
    expect(block.member).toBe(-1);
    // The mast goes straight through it.
    expect(block.gap).toBeLessThan(0);
    const off = new Blueprint(ends(-4, 4, 4, 4)).steel([-4, 4], [2, 4], [4, 4]).weight(2, 4, 2000).build();
    const clear = clearance(new World(site(ends(-4, 4, 4, 4)), off), outline, box, 5);
    // Beside the mast now: the bar is nearer to the mast (it crosses it) than the block is.
    expect(clear.gap).toBeLessThan(0);
    expect(clear.member).toBeGreaterThanOrEqual(0);
    expect(side).toBeGreaterThan(0.7);
  });

  /** Two quays twelve metres apart, the water 2.5 m under the road, and a drawbridge of one leaf between them. */
  const harbour = (boat: BoatId, lane: number, options: { stroke?: number; open?: number; close?: number; time?: number; deck?: number; vehicle?: VehicleId } = {}) => {
    const y = options.deck ?? 0;
    const quay = (x1: number, x2: number) => [
      { x: x1, y },
      { x: x2, y },
      { x: x2, y: -12 },
      { x: x1, y: -12 },
    ];
    const anchors = [
      { x: 0, y },
      { x: 12, y },
      { x: 0, y: y - 4 },
    ];
    const level: LevelSim = {
      terrain: [quay(-80, 0), quay(12, 92)],
      anchors,
      vehicles: [{ type: options.vehicle ?? 'car', x: -8, goalX: 22, delay: 19 }],
      bounds: { minX: -80, maxX: 92, minY: -40, maxY: 40 },
      water: { level: -2.5, waveAmp: 0.08, waveLength: 9, wavePeriod: 3.2 },
      stages: options.open === undefined ? [] : [{ time: options.open, open: true }, ...(options.close === undefined ? [] : [{ time: options.close, open: false }])],
      boats: [{ type: boat, x: lane, time: options.time ?? 8 }],
    };
    const b = new Blueprint(anchors).road(0, y, 12, y);
    for (let x = 0; x < 12; x += 2) b.steel([x, y], [x + 1, y + 2], [x + 2, y]);
    b.steel([1, y + 2], [3, y + 2], [5, y + 2], [7, y + 2], [9, y + 2], [11, y + 2]);
    b.piston(0, y - 4, 4, y, options.stroke ?? 1.9).lock(12, y);
    return { level, design: b.build() };
  };

  it('end the test when they find the bridge in their way, and the test says so', () => {
    // The bridge stays closed: the yacht's mast meets the deck the instant its bow gets there.
    const { level, design: d } = harbour('yacht', 6);
    const run = runDesign(level, d, 60);
    expect(run.status).toBe('failed');
    expect(run.failReason).toBe('boat');
    const yacht = run.world.boats!.list[0];
    expect(yacht.state).toBe('wrecked');
    expect(run.time).toBeGreaterThanOrEqual(yacht.enter);
    expect(run.time).toBeLessThan(yacht.enter + 0.01);
    const crash = run.world.events.find((e) => e.type === 'crash');
    expect(crash).toMatchObject({ type: 'crash', boat: 0 });
    if (crash?.type === 'crash') {
      // It is the deck that the mast has met, in its lane.
      expect(d.members[run.world.mSource[crash.member]].mat).toBe('road');
      expect(Math.abs(crash.x - 6)).toBeLessThan(1.2);
    }
    expect(run.breaks.length).toBe(0);
    // It stays where it struck.
    const ran = yacht.run;
    run.world.advance(1);
    expect(yacht.run).toBe(ran);
  });

  it('pass under a bridge that is high enough without it having to open, and not under one that is too low', () => {
    // The barge stands 3.4 m out of the water. A deck 2.5 m above the water is in its way; one at 5.5 m is not.
    const low = runDesign(harbour('barge', 6).level, harbour('barge', 6).design, 60);
    expect(low.failReason).toBe('boat');
    const high = harbour('barge', 6, { deck: 3 });
    const passed = runDesign(high.level, high.design, 60);
    expect(passed.status).toBe('success');
    expect(passed.world.boats!.list[0].state).toBe('through');
    expect(passed.breaks.length).toBe(0);
    // The trawler's mast is nine metres high: under the same deck it does not pass.
    const mast = harbour('trawler', 6, { deck: 3 });
    expect(runDesign(mast.level, mast.design, 60).failReason).toBe('boat');
  });

  it('pass a bridge that has opened in time and far enough, and the bridge then closes under the vehicle', () => {
    const { level, design: d } = harbour('yacht', 9.8, { open: 1, close: 13 });
    const run = runDesign(level, d, 60);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    const hyd = run.world.hydraulics!;
    const yacht = run.world.boats!.list[0];
    expect(yacht.state).toBe('through');
    // Open before the bow arrived, shut again before the car set off.
    expect(SETTLE_TIME + 1 + travelTime(1.9, true)).toBeLessThan(yacht.enter);
    expect(hyd.locks[0].caught).toBeGreaterThan(yacht.leave);
    expect(hyd.locks[0].caught).toBeLessThan(run.world.vehicles[0].startTime);
    expect(hyd.shut).toBe(true);
  });

  it('are struck by a bridge that opens too late, too little, or in the wrong place', () => {
    // Too late: the order comes when the bow is three seconds away, and the leaf takes more than five.
    const late = harbour('yacht', 9.8, { open: 5, close: 13 });
    expect(runDesign(late.level, late.design, 60).failReason).toBe('boat');
    // Too little: a stroke of 0.8 m raises the leaf by less than the mast needs.
    const little = harbour('yacht', 9.8, { open: 1, close: 13, stroke: 0.8 });
    expect(runDesign(little.level, little.design, 60).failReason).toBe('boat');
    // In the wrong place: a lane near the hinge, where the leaf is still low however far it turns.
    const wrong = harbour('yacht', 3, { open: 1, close: 13 });
    expect(runDesign(wrong.level, wrong.design, 60).failReason).toBe('boat');
  });

  it('lose the vehicle that sets off before the bridge has closed', () => {
    // The order to close comes as the car sets off: it reaches the hinge long before the leaf is down.
    const { level, design: d } = harbour('yacht', 9.8, { open: 1, close: 19 });
    const run = runDesign(level, d, 60);
    expect(run.status).toBe('failed');
    expect(['water', 'fall', 'stuck', 'flipped']).toContain(run.failReason);
    expect(run.world.boats!.list[0].state).toBe('through');
  });
});

describe('the stages of a test', () => {
  it('are orders given at their times, each told as it is given', () => {
    const { anchors, design: d } = leaf(1);
    const stages = [
      { time: 1, open: true },
      { time: 7, open: false },
      { time: 13, open: true },
    ];
    const world = new World(site(anchors, stages), d);
    const hyd = world.hydraulics!;
    const events = until(world, 22).filter((e) => e.type === 'stage');
    expect(events.map((e) => (e.type === 'stage' ? [e.stage, e.open] : null))).toEqual([
      [0, true],
      [1, false],
      [2, true],
    ]);
    events.forEach((e, i) => {
      expect(e.t).toBeGreaterThanOrEqual(SETTLE_TIME + stages[i].time);
      expect(e.t).toBeLessThan(SETTLE_TIME + stages[i].time + 2 * world.dt);
    });
    expect(hyd.given).toBe(3);
    expect(hyd.movers[0]).toMatchObject({ open: true, out: true, home: false, progress: 1 });
  });

  it('can be given outside the level’s own, to see the bridge open', () => {
    const { anchors, design: d } = leaf(1.5);
    const world = new World(site(anchors), d);
    world.advance(2);
    expect(world.hydraulics!.movers[0].open).toBe(false);
    world.hydraulics!.command(true);
    world.advance(LOCK_TIME + travelTime(1.5, true) + 0.1);
    expect(world.hydraulics!.pistons[0].u).toBe(1);
    expect(world.hydraulics!.locks[0].held).toBe(false);
    world.hydraulics!.command(false);
    world.advance(travelTime(1.5, false) + 1.5);
    expect(world.hydraulics!.shut).toBe(true);
    expect(world.breaks.length).toBe(0);
  });

  it('reach each moving bridge of a site that has several, and no other', () => {
    // Two leaves forty metres apart, each with its own orders.
    const anchors: Vec2[] = [];
    const b = new Blueprint(anchors);
    for (const x0 of [0, 40]) {
      anchors.push({ x: x0, y: 0 }, { x: x0 + 10, y: 0 }, { x: x0, y: -4 });
      b.road(x0, 0, x0 + 10, 0);
      for (let x = x0; x < x0 + 10; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
      b.wood([x0 + 1, -2], [x0 + 3, -2], [x0 + 5, -2], [x0 + 7, -2], [x0 + 9, -2]);
      b.piston(x0, -4, x0 + 3, -2, x0 === 0 ? 2 : 1).lock(x0 + 10, 0);
    }
    const level = site(
      anchors,
      [
        { time: 1, open: true, bridge: 1 },
        { time: 8, open: true, bridge: 0 },
        { time: 9, open: false, bridge: 1 },
      ],
      {
        movers: [
          { x1: -5, x2: 15 },
          { x1: 35, x2: 55 },
        ],
      },
    );
    const world = new World(level, b.build());
    const hyd = world.hydraulics!;
    expect(hyd.pistons.map((p) => p.mover)).toEqual([0, 1]);
    expect(hyd.locks.map((l) => l.mover)).toEqual([0, 1]);
    // Each bridge goes at the speed of its own longest stroke.
    expect(hyd.movers[1].rate / hyd.movers[0].rate).toBeCloseTo(2, 12);
    until(world, SETTLE_TIME + 7.5);
    expect(hyd.pistons.map((p) => p.u)).toEqual([0, 1]);
    expect(hyd.locks.map((l) => l.held)).toEqual([true, false]);
    until(world, SETTLE_TIME + 16);
    expect(hyd.pistons.map((p) => p.u)).toEqual([1, 0]);
    expect(hyd.locks.map((l) => l.shut)).toEqual([false, true]);
    expect(world.breaks.length).toBe(0);
  });
});

describe('a bridge that moves, at the game’s step and at half of it', () => {
  it('tells the same story: the same instants, the same loads', () => {
    const quay = (x1: number, x2: number) => [
      { x: x1, y: 0 },
      { x: x2, y: 0 },
      { x: x2, y: -12 },
      { x: x1, y: -12 },
    ];
    const anchors = [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
      { x: 0, y: -4 },
    ];
    const level: LevelSim = {
      terrain: [quay(-80, 0), quay(12, 92)],
      anchors,
      vehicles: [{ type: 'truck', x: -8, goalX: 22, delay: 17 }],
      bounds: { minX: -80, maxX: 92, minY: -40, maxY: 40 },
      water: { level: -2.5, waveAmp: 0.08, waveLength: 9, wavePeriod: 3.2 },
      stages: [
        { time: 1, open: true },
        { time: 10.5, open: false },
      ],
      boats: [{ type: 'yacht', x: 9.8, time: 7 }],
    };
    const b = new Blueprint(anchors).road(0, 0, 12, 0);
    for (let x = 0; x < 12; x += 2) b.steel([x, 0], [x + 1, 2], [x + 2, 0]);
    b.steel([1, 2], [3, 2], [5, 2], [7, 2], [9, 2], [11, 2]).piston(0, -4, 4, 0, 1.9).lock(12, 0);
    const d = b.build();
    const play = (hz: number) => {
      const world = new World(level, d, { hz });
      const told: [string, number][] = [];
      while (world.status === 'running' && world.time < 60) {
        world.step();
        for (const e of world.events) if (e.type === 'stage' || e.type === 'lock' || e.type === 'arrive') told.push([e.type, e.t]);
        world.events.length = 0;
      }
      const peaks = new Array<number>(d.members.length).fill(0);
      for (let m = 0; m < world.nMembers; m++) if (!(world.mFlags[m] & F_DEBRIS)) peaks[world.mSource[m]] = Math.max(peaks[world.mSource[m]], world.mPeak[m]);
      return { status: world.status, time: world.endTime, told, peaks, breaks: world.breaks.length, work: world.hydraulics!.work };
    };
    const game = play(2400);
    const fine = play(4800);
    expect(game.status).toBe('success');
    expect(fine.status).toBe('success');
    expect(game.breaks + fine.breaks).toBe(0);
    expect(Math.abs(fine.time - game.time)).toBeLessThan(0.05);
    expect(fine.told.map((e) => e[0])).toEqual(game.told.map((e) => e[0]));
    game.told.forEach((e, i) => expect(Math.abs(fine.told[i][1] - e[1]), e[0]).toBeLessThan(0.05));
    game.peaks.forEach((peak, i) => expect(Math.abs(fine.peaks[i] - peak), `piece ${i}`).toBeLessThan(0.02));
    expect(fine.work / game.work).toBeCloseTo(1, 1);
  });
});

describe('a bridge that does not move', () => {
  it('has no moving parts and no boats: the engine is the one it was', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ]),
      design([member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road'), member(0, 0, 2, -2, 'wood'), member(2, -2, 4, 0, 'wood'), member(2, -2, 2, 0, 'wood')]),
    );
    expect(world.hydraulics).toBeNull();
    expect(world.boats).toBeNull();
    expect(world.nodeAt(2, 0)).toBeGreaterThanOrEqual(0);
    expect(world.nodeAt(2, 0, 1)).toBe(-1);
  });
});
