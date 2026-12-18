import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { MATERIAL_LIST } from '../src/sim/materials';
import type { DesignMember, LevelSim, Vec2 } from '../src/sim/types';
import { vehicleMass, type Vehicle } from '../src/sim/vehicles';
import { F_DEBRIS, F_DECK, GRAVITY, World } from '../src/sim/world';
import { design, gapLevel, member, solveTruss } from './helpers';

const g = GRAVITY;

/** A steel Warren truss under a deck of `span` metres: stiff, so that a crossing is a slow succession of static states. */
function truss(span: number): DesignMember[] {
  const members: DesignMember[] = [];
  for (let x = 0; x < span; x += 2) {
    members.push(member(x, 0, x + 2, 0, 'road'), member(x, 0, x + 1, -2, 'steel'), member(x + 1, -2, x + 2, 0, 'steel'));
    if (x + 3 < span + 1) members.push(member(x + 1, -2, x + 3, -2, 'steel'));
  }
  return members;
}

const weightOf = (v: Vehicle) => vehicleMass(v.spec) * g;
const deadWeight = (world: World) => {
  let sum = 0;
  for (let i = 0; i < world.nNodes; i++) sum += world.gmass[i] * g;
  return sum;
};
/** Centre of mass of a vehicle: its body and its wheels. */
const centre = (v: Vehicle) => {
  let x = v.spec.mass * v.x;
  for (let i = 0; i < v.n; i++) x += v.spec.wheelMass * v.wx[i];
  return x / vehicleMass(v.spec);
};

/**
 * The forces statics gives in every member for the bridge as it is now: its own weight on every joint,
 * and each wheel's load shared between the two joints of the piece of deck it stands on.
 */
function staticsUnder(world: World, v: Vehicle): number[] {
  const nodes = [];
  for (let i = 0; i < world.nNodes; i++) nodes.push({ x: world.x[i], y: world.y[i], fixed: world.fixed[i] === 1, fx: 0, fy: -world.gmass[i] * g });
  for (let w = 0; w < v.n; w++) {
    for (let m = 0; m < world.nMembers; m++) {
      if (!(world.mFlags[m] & F_DECK)) continue;
      const a = world.ma[m];
      const b = world.mb[m];
      const u = (v.wx[w] - world.x[a]) / (world.x[b] - world.x[a]);
      if (u < 0 || u >= 1) continue;
      nodes[a].fy -= v.wLoad[w] * (1 - u);
      nodes[b].fy -= v.wLoad[w] * u;
      break;
    }
  }
  const members = [];
  for (let m = 0; m < world.nMembers; m++) members.push({ a: world.ma[m], b: world.mb[m], ea: MATERIAL_LIST[world.mMat[m]].EA });
  return solveTruss(nodes, members);
}

describe('a vehicle crossing a bridge', () => {
  const span = 12;
  const cross = (type: 'car' | 'van' | 'truck', speed: number) => {
    const level = gapLevel(span, 12, { vehicles: [{ type, x: -9, goalX: 200, speed }] });
    const world = new World(level, design(truss(span)), { unbreakable: true });
    return { world, v: world.vehicles[0] };
  };

  it('shares its weight between the two banks by the lever rule, all the way across', () => {
    for (const type of ['car', 'truck'] as const) {
      const { world, v } = cross(type, 1.5);
      const left = world.nodeAt(0, 0);
      const right = world.nodeAt(span, 0);
      const dead = deadWeight(world);
      world.advance(1.5);
      const emptyRight = world.ry[right];
      let samples = 0;
      while (Math.max(...v.wx) < span - 0.3) {
        world.advance(0.25);
        // Only while every wheel is on the bridge.
        if (Math.min(...v.wx) < 0.3 || Math.max(...v.wx) > span - 0.3) continue;
        samples++;
        const where = `${type} at ${centre(v).toFixed(1)} m`;
        // Both banks together carry the bridge and the vehicle (which still rocks a little on its springs)…
        expect(Math.abs((world.ry[left] + world.ry[right] - dead) / weightOf(v) - 1), where).toBeLessThan(0.015);
        // …and the far bank takes the share of the vehicle that its distance from the near bank gives it.
        expect(Math.abs(world.ry[right] - emptyRight - (weightOf(v) * centre(v)) / span) / weightOf(v), where).toBeLessThan(0.015);
      }
      expect(samples).toBeGreaterThan(10);
    }
  });

  it('puts in every bar, at every moment, the force statics gives for where its wheels are', () => {
    for (const type of ['car', 'truck'] as const) {
      const { world, v } = cross(type, 1.5);
      let samples = 0;
      let worst = 0;
      while (Math.max(...v.wx) < span - 0.3) {
        world.advance(0.5);
        if (Math.min(...v.wx) < 0.3 || Math.max(...v.wx) > span - 0.3) continue;
        samples++;
        const reference = staticsUnder(world, v);
        const scale = Math.max(...reference.map(Math.abs));
        for (let m = 0; m < world.nMembers; m++) worst = Math.max(worst, Math.abs(world.mForce[m] - reference[m]) / scale);
      }
      expect(samples).toBeGreaterThan(5);
      // What is left is the little the deck carries by bending from one joint to the next.
      expect(worst, type).toBeLessThan(0.02);
    }
  });

  it('loads the bars in proportion to its weight', () => {
    // The same crossing by a car and by a van, each seen when its centre is at mid-span, and the bridge alone.
    const at = (type: 'car' | 'van') => {
      const { world, v } = cross(type, 1.5);
      world.advance(1.5);
      const empty = Array.from(world.mForce.subarray(0, world.nMembers));
      while (centre(v) < span / 2) world.step();
      return { live: Array.from(world.mForce.subarray(0, world.nMembers)).map((f, m) => f - empty[m]), v };
    };
    const car = at('car');
    const van = at('van');
    const ratio = weightOf(van.v) / weightOf(car.v);
    // The bottom chord at mid-span: the bar a load in the middle pulls hardest.
    const chord = truss(span).findIndex((m) => m.mat === 'steel' && m.y1 === -2 && m.y2 === -2 && m.x1 === 5);
    expect(chord).toBeGreaterThan(-1);
    expect(car.live[chord]).toBeGreaterThan(3000);
    // Not exactly the ratio of the weights: the van's axles stand further apart, which spares the middle a little.
    expect(van.live[chord] / car.live[chord] / ratio).toBeGreaterThan(0.9);
    expect(van.live[chord] / car.live[chord] / ratio).toBeLessThan(1.02);
  });

  it('pushes the bridge forward when it brakes, with exactly the momentum it loses', () => {
    const { world, v } = cross('car', 7);
    const anchors = [world.nodeAt(0, 0), world.nodeAt(span, 0)];
    const hold = () => anchors.reduce((sum, i) => sum + world.rx[i], 0);
    const momentum = () => v.spec.mass * v.vx + v.spec.wheelMass * (v.wvx[0] + v.wvx[1]);
    while (Math.min(...v.wx) < 1) world.step();
    // Rolling at a steady pace, it pushes the bridge neither way.
    expect(Math.abs(hold())).toBeLessThan(0.03 * weightOf(v));
    // The driver stands on the brakes.
    (v as unknown as { cruise: number }).cruise = 0;
    world.advance(0.1);
    const before = momentum();
    let impulse = 0;
    const steps = Math.round(0.6 / world.dt);
    for (let i = 0; i < steps; i++) {
      world.step();
      impulse -= hold() * world.dt;
    }
    const lost = before - momentum();
    expect(Math.max(...v.wx)).toBeLessThan(span - 0.3);
    // A hard stop: about half its weight.
    expect(lost / 0.6 / weightOf(v)).toBeGreaterThan(0.4);
    // The braking makes the bridge ring a little from bank to bank: over half a second, what its supports
    // have held back is the momentum the car has lost.
    expect(impulse / lost).toBeCloseTo(1, 1);
    expect(Math.abs(impulse / lost - 1)).toBeLessThan(0.03);
  });
});

describe('speed', () => {
  /** A road with a hollow (depth > 0) or a hump (depth < 0) of length `length`, flat before and after. */
  const road = (depth: number, length: number): LevelSim => {
    const surface: Vec2[] = [{ x: -200, y: 0 }];
    for (let x = 0; x <= length + 1e-9; x += 0.25) surface.push({ x, y: (-depth * (1 - Math.cos((2 * Math.PI * x) / length))) / 2 });
    surface.push({ x: 300, y: 0 }, { x: 300, y: -20 }, { x: -200, y: -20 });
    return { terrain: [surface], anchors: [], vehicles: [], bounds: { minX: -200, maxX: 300, minY: -20, maxY: 20 } };
  };
  /** The weight the road carries when the vehicle is at the middle of the hollow or hump, as a share of its weight at rest. */
  const weighAtMiddle = (depth: number, length: number, speed: number) => {
    const world = new World({ ...road(depth, length), vehicles: [{ type: 'car', x: -60, goalX: 1000, speed }] }, design([]));
    const v = world.vehicles[0];
    while (centre(v) < length / 2) world.step();
    expect(v.vx / speed).toBeCloseTo(1, 1);
    return { share: v.wLoad.reduce((a, b) => a + b, 0) / weightOf(v), speed: v.vx };
  };
  // At the middle the road curves with a radius R = L² / (2·π²·depth).
  const radius = (depth: number, length: number) => (length * length) / (2 * Math.PI * Math.PI * Math.abs(depth));

  it('makes a vehicle heavier at the bottom of a hollow: m·(g + v²/R)', () => {
    const R = radius(1.5, 40);
    expect(R).toBeCloseTo(54, 0);
    for (const speed of [4, 8, 12]) {
      const { share, speed: v } = weighAtMiddle(1.5, 40, speed);
      expect(share / (1 + (v * v) / (R * g)), `${speed} m/s`).toBeCloseTo(1, 1);
      expect(Math.abs(share - (1 + (v * v) / (R * g))), `${speed} m/s`).toBeLessThan(0.03);
    }
    // Three times the speed, nine times the extra weight.
    const slow = weighAtMiddle(1.5, 40, 4).share - 1;
    const fast = weighAtMiddle(1.5, 40, 12).share - 1;
    expect(fast / slow).toBeGreaterThan(7.5);
    expect(fast / slow).toBeLessThan(10.5);
  });

  it('makes it lighter over a hump: m·(g − v²/R)', () => {
    const R = radius(1.5, 40);
    for (const speed of [6, 12]) {
      const { share, speed: v } = weighAtMiddle(-1.5, 40, speed);
      expect(Math.abs(share - (1 - (v * v) / (R * g))), `${speed} m/s`).toBeLessThan(0.03);
    }
  });

  it('lifts it off the road over a hump taken faster than √(g·R)', () => {
    // A sharper hump: R = 8.2 m, so that the wheels leave the road from 9 m/s on.
    const R = radius(-2, 18);
    expect(Math.sqrt(g * R)).toBeCloseTo(9, 0);
    const airborne = (speed: number) => {
      const world = new World({ ...road(-2, 18), vehicles: [{ type: 'car', x: -60, goalX: 1000, speed }] }, design([]));
      const v = world.vehicles[0];
      let time = 0;
      while (centre(v) < 30 && world.time < 40) {
        world.step();
        if (centre(v) > 0 && v.wLoad[0] + v.wLoad[1] < 0.01 * weightOf(v)) time += world.dt;
      }
      return time;
    };
    expect(airborne(6)).toBe(0);
    expect(airborne(12)).toBeGreaterThan(0.2);
  });
});

describe('arriving', () => {
  it('means being past the line and on its wheels: a vehicle in the air has not arrived yet', () => {
    // The road drops by 1.5 m at x = 0, and the finish line is 4 m further: a fast car flies over it.
    const step: LevelSim = {
      terrain: [
        [
          { x: -200, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: -1.5 },
          { x: 300, y: -1.5 },
          { x: 300, y: -20 },
          { x: -200, y: -20 },
        ],
      ],
      anchors: [],
      vehicles: [{ type: 'car', x: -40, goalX: 4, speed: 12 }],
      bounds: { minX: -200, maxX: 300, minY: -20, maxY: 20 },
    };
    const world = new World(step, design([]));
    const v = world.vehicles[0];
    while (v.x < 4.5) world.step();
    world.advance(0.02);
    // Over the line, wheels in the air: not there yet.
    expect(v.wLoad[0] + v.wLoad[1]).toBeLessThan(0.05 * weightOf(v));
    expect(v.state).toBe('driving');
    expect(world.status).toBe('running');
    // Back on its wheels, it has arrived.
    world.advance(1.5);
    expect(v.state).toBe('arrived');
    expect(world.status).toBe('success');
  });
});

describe('the time step', () => {
  const peaks = (id: string, hz: number) => {
    const level = LEVELS.find((l) => l.id === id)!;
    const world = new World(level, level.solution, { hz });
    while (world.status === 'running' && world.time < 60) world.step();
    const out = new Array<number>(level.solution.members.length).fill(0);
    for (let m = 0; m < world.nMembers; m++) {
      if (!(world.mFlags[m] & F_DEBRIS) && world.mPeak[m] > out[world.mSource[m]]) out[world.mSource[m]] = world.mPeak[m];
    }
    return { status: world.status, breaks: world.breaks.length, peaks: out };
  };

  it('does not decide the load of a bridge: twice as fine, the same result within a point or two', () => {
    // A truss, a cable-stayed bridge, a floating bridge in a swell, a suspension bridge.
    for (const id of ['le-ravin', 'le-mat', 'la-houle', 'le-pont-suspendu']) {
      const coarse = peaks(id, 2400);
      const fine = peaks(id, 4800);
      expect(coarse.status, id).toBe('success');
      expect(fine.status, id).toBe('success');
      expect(fine.breaks, id).toBe(0);
      const gap = Math.max(...coarse.peaks.map((p, m) => Math.abs(p - fine.peaks[m])));
      expect(gap, id).toBeLessThan(0.02);
    }
  });
});
