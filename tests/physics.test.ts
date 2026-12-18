import { describe, expect, it } from 'vitest';
import { FLOAT_DROP, FLOAT_RADIUS, FLOAT_WIDTH, MATERIALS, compressionCapacity } from '../src/sim/materials';
import type { DesignMember, LevelSim, SimEvent } from '../src/sim/types';
import { vehicleMass, type Vehicle } from '../src/sim/vehicles';
import { GRAVITY, PHYSICS_HZ, RHO_WATER, World } from '../src/sim/world';
import { design, emptyLevel, gapLevel, member, staticForces, totalEnergy } from './helpers';

const g = GRAVITY;

describe('statics of pin-jointed structures', () => {
  it('a hanging member carries exactly the weight below it', () => {
    const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, -2, 'wood')]));
    world.extFy[world.nodeAt(0, -2)] = -5000;
    world.advance(4);
    const weight = world.gmass[world.nodeAt(0, -2)] * g + 5000;
    expect(world.mForce[0]).toBeCloseTo(weight, 0);
    expect(world.ry[world.nodeAt(0, 0)]).toBeCloseTo(weight + world.gmass[world.nodeAt(0, 0)] * g, 0);
  });

  it('a two-bar truss matches the method of joints', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ]),
      design([member(0, 0, 2, 2, 'steel'), member(4, 0, 2, 2, 'steel')]),
    );
    const apex = world.nodeAt(2, 2);
    const load = 100e3;
    world.extFy[apex] = -load;
    world.advance(4);
    const dx = world.x[apex];
    const dy = world.y[apex];
    const sin = dy / Math.hypot(dx, dy);
    const expected = -(load + world.gmass[apex] * g) / (2 * sin);
    expect(world.mForce[0] / expected).toBeCloseTo(1, 3);
    expect(world.mForce[1] / expected).toBeCloseTo(1, 3);
  });

  it('a Warren truss settles to the forces given by the direct stiffness method', () => {
    const members: DesignMember[] = [];
    const span = 12;
    for (let x = 0; x < span; x += 2) members.push(member(x, 0, x + 2, 0, 'wood'));
    for (let x = 1; x < span - 1; x += 2) members.push(member(x, 2, x + 2, 2, 'steel'));
    for (let x = 0; x < span; x += 2) {
      members.push(member(x, 0, x + 1, 2, 'steel'));
      members.push(member(x + 1, 2, x + 2, 0, 'steel'));
    }
    const level = emptyLevel([
      { x: 0, y: 0 },
      { x: span, y: 0 },
    ]);
    const world = new World(level, design(members), { unbreakable: true });
    // Light loads keep the deflection tiny, where linear theory is exact.
    world.extFy[world.nodeAt(6, 0)] = -6e3;
    world.extFy[world.nodeAt(4, 0)] = -2.5e3;
    const reference = staticForces(world);
    world.advance(5);
    let worst = 0;
    const scale = Math.max(...reference.map(Math.abs));
    for (let m = 0; m < world.nMembers; m++) {
      worst = Math.max(worst, Math.abs(world.mForce[m] - reference[m]) / scale);
    }
    // Linear theory ignores the change of geometry under load (about deflection / depth).
    expect(worst).toBeLessThan(0.005);
    // In the deflected shape, every joint is in equilibrium (to 0.02 % of the largest force).
    for (let i = 0; i < world.nNodes; i++) {
      if (world.fixed[i]) continue;
      let rx = world.extFx[i];
      let ry = world.extFy[i] - world.gmass[i] * g;
      for (let m = 0; m < world.nMembers; m++) {
        const sign = world.ma[m] === i ? 1 : world.mb[m] === i ? -1 : 0;
        rx += sign * world.mForce[m] * world.mUx[m];
        ry += sign * world.mForce[m] * world.mUy[m];
      }
      expect(Math.hypot(rx, ry) / scale).toBeLessThan(2e-4);
    }
    // The two supports together carry every newton of weight and load.
    let weight = 8.5e3;
    for (let i = 0; i < world.nNodes; i++) weight += world.gmass[i] * g;
    expect((world.ry[world.nodeAt(0, 0)] + world.ry[world.nodeAt(span, 0)]) / weight).toBeCloseTo(1, 3);
    expect(Math.abs(world.rx[world.nodeAt(0, 0)] + world.rx[world.nodeAt(span, 0)])).toBeLessThan(5);
  });

  it('a loaded cable takes the tension dictated by its sag', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 8, y: 0 },
      ]),
      design([member(0, 0, 4, -3, 'cable'), member(8, 0, 4, -3, 'cable')]),
    );
    const mid = world.nodeAt(4, -3);
    world.extFy[mid] = -40e3;
    world.advance(4);
    const sin = -world.y[mid] / Math.hypot(world.x[mid], world.y[mid]);
    const expected = (40e3 + world.gmass[mid] * g) / (2 * sin);
    expect(world.mForce[0] / expected).toBeCloseTo(1, 3);
    expect(world.y[mid]).toBeLessThan(-3);
  });

  it('cables go slack instead of pushing', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 0, y: -6 },
      ]),
      design([member(0, 0, 0, -3, 'wood'), member(0, -6, 0, -3, 'cable')]),
    );
    world.extFy[world.nodeAt(0, -3)] = -20e3;
    world.advance(3);
    expect(world.mForce[1]).toBe(0);
    expect(world.mForce[0]).toBeGreaterThan(20e3);
  });
});

describe('failure criteria', () => {
  const column = (load: number) => {
    const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, 4, 'wood')]));
    world.extFy[world.nodeAt(0, 4)] = -load;
    world.advance(3);
    return world;
  };

  it('a slender column buckles at Euler’s load, far below its crushing strength', () => {
    const capacity = compressionCapacity(MATERIALS.wood, 4);
    expect(capacity).toBeCloseTo(MATERIALS.wood.crushMax / 4, 0);
    const safe = column(capacity * 0.97);
    expect(safe.breaks.length).toBe(0);
    expect(safe.mPeak[0]).toBeGreaterThan(0.97);
    const failed = column(capacity * 1.03);
    expect(failed.breaks.length).toBe(1);
    expect(failed.breaks[0].mode).toBe('buckling');
  });

  it('a tie breaks when the pull exceeds its tensile strength', () => {
    const pull = (load: number) => {
      const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, -2, 'cable')]));
      world.extFy[world.nodeAt(0, -2)] = -load;
      world.advance(3);
      return world;
    };
    expect(pull(MATERIALS.cable.tensionMax * 0.98).breaks.length).toBe(0);
    const snapped = pull(MATERIALS.cable.tensionMax * 1.02);
    expect(snapped.breaks.length).toBe(1);
    expect(snapped.breaks[0].mode).toBe('tension');
    // The two halves stay in the simulation as debris.
    expect(snapped.nMembers).toBe(3);
  });
});

describe('bending of the deck', () => {
  const deck = (load: number) => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ]),
      design([member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road')]),
    );
    world.extFy[world.nodeAt(2, 0)] = -load;
    world.advance(4);
    return world;
  };

  it('a deck spanning two supports carries M = W·L/4 at mid-span', () => {
    const world = deck(1000);
    const mid = world.nodeAt(2, 0);
    const weight = world.gmass[mid] * g + 1000;
    expect(world.nBends).toBe(1);
    // The slight sag also lets the deck pull on its supports, which relieves the bending a little.
    expect(Math.abs(world.bMoment[0]) / ((weight * 4) / 4)).toBeGreaterThan(0.98);
    expect(Math.abs(world.bMoment[0]) / ((weight * 4) / 4)).toBeLessThanOrEqual(1.0001);
    // Deflection of two rigid halves hinged on an angular spring: δ = M·L / (4·k), k = E·I / 2 m.
    const k = MATERIALS.road.bendEI / 2;
    expect(-world.y[mid] / ((Math.abs(world.bMoment[0]) * 4) / (4 * k))).toBeCloseTo(1, 2);
  });

  it('the deck snaps in bending when the moment exceeds its strength', () => {
    const limit = MATERIALS.road.bendMax;
    const selfWeight = (6 + 70 * 2) * g;
    const safe = deck(limit * 0.93 - selfWeight);
    expect(safe.breaks.length).toBe(0);
    const failed = deck(limit * 1.12 - selfWeight);
    expect(failed.breaks.length).toBe(1);
    expect(failed.breaks[0].mode).toBe('bending');
  });
});

describe('dynamics', () => {
  it('a pendulum conserves energy and swings with the textbook period', () => {
    const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 2, 0, 'steel')]), { conservative: true, unbreakable: true });
    const bob = world.nodeAt(2, 0);
    const e0 = totalEnergy(world).total;
    let worst = 0;
    const crossings: number[] = [];
    let prev = world.x[bob];
    const steps = 12 * PHYSICS_HZ;
    for (let i = 0; i < steps; i++) {
      world.step();
      if (i % 240 === 0) worst = Math.max(worst, Math.abs(totalEnergy(world).total - e0));
      const x = world.x[bob];
      if (prev > 0 && x <= 0) crossings.push(world.time);
      prev = x;
    }
    const swing = world.gmass[bob] * g * 2;
    expect(worst / swing).toBeLessThan(0.002);
    // Released from the horizontal: T = 4·√(L/g)·K(sin 45°).
    const period = 4 * Math.sqrt(2 / g) * 1.8540746773;
    expect((crossings[1] - crossings[0]) / period).toBeCloseTo(1, 2);
  });

  it('stays stable with the stiffest, shortest members', () => {
    const members: DesignMember[] = [];
    for (let x = 0; x < 6; x++) {
      for (let y = 0; y < 3; y++) {
        members.push(member(x, y, x + 1, y, 'steel'));
        members.push(member(x, y, x, y + 1, 'steel'));
        members.push(member(x, y, x + 1, y + 1, 'steel'));
        members.push(member(x + 1, y, x, y + 1, 'cable'));
      }
      members.push(member(x, 3, x + 1, 3, 'steel'));
    }
    for (let y = 0; y < 3; y++) members.push(member(6, y, 6, y + 1, 'steel'));
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 0, y: 3 },
      ]),
      design(members),
      { unbreakable: true },
    );
    world.advance(6);
    let speed = 0;
    for (let i = 0; i < world.nNodes; i++) speed = Math.max(speed, Math.hypot(world.vx[i], world.vy[i]));
    expect(speed).toBeLessThan(1e-3);
    expect(Number.isFinite(world.x[world.nNodes - 1])).toBe(true);
  });

  it('is deterministic', () => {
    const run = () => {
      const level = gapLevel(8, 12, { vehicles: [{ type: 'car', x: -6, goalX: 14 }] });
      const members = [0, 2, 4, 6].map((x) => member(x, 0, x + 2, 0, 'road'));
      members.push(member(0, 0, 2, -2, 'wood'), member(2, -2, 2, 0, 'wood'), member(2, -2, 4, 0, 'wood'));
      const world = new World(level, design(members));
      world.advance(6);
      return world;
    };
    const a = run();
    const b = run();
    expect(Array.from(a.x.subarray(0, a.nNodes))).toEqual(Array.from(b.x.subarray(0, b.nNodes)));
    expect(a.vehicles[0].x).toBe(b.vehicles[0].x);
  });
});

describe('vehicles', () => {
  const flat = () => ({
    terrain: [
      [
        { x: -100, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: -5 },
        { x: -100, y: -5 },
      ],
    ],
    anchors: [],
    bounds: { minX: -100, maxX: 100, minY: -5, maxY: 10 },
  });

  it('rest on their tyres with the ground carrying their whole weight', () => {
    for (const type of ['scooter', 'car', 'van', 'truck', 'bus'] as const) {
      const world = new World({ ...flat(), vehicles: [{ type, x: 0, goalX: 1000, delay: 100 }] }, design([]));
      world.advance(4);
      const v = world.vehicles[0];
      const load = v.wLoad.reduce((a, b) => a + b, 0);
      expect(load / (vehicleMass(v.spec) * g)).toBeCloseTo(1, 3);
      expect(Math.abs(v.vx)).toBeLessThan(1e-3);
      expect(Math.abs(v.angle)).toBeLessThan(0.02);
    }
  });

  it('roll without slipping at their cruise speed', () => {
    const world = new World({ ...flat(), vehicles: [{ type: 'car', x: -50, goalX: 1000 }] }, design([]));
    world.advance(8);
    const v = world.vehicles[0];
    expect(v.vx / v.spec.speed).toBeCloseTo(1, 1);
    for (let i = 0; i < v.n; i++) {
      expect(Math.abs(v.vx + v.spec.wheelRadius * v.wOmega[i])).toBeLessThan(0.05);
    }
  });

  it('follow a parabola once they leave the ground', () => {
    const level = gapLevel(60, 80, { vehicles: [{ type: 'car', x: -12, goalX: 200, speed: 12 }], failY: -200 });
    const world = new World(level, design([]));
    const v = world.vehicles[0];
    const com = () => {
      const total = vehicleMass(v.spec);
      let y = v.spec.mass * v.y;
      let x = v.spec.mass * v.x;
      for (let i = 0; i < v.n; i++) {
        y += v.spec.wheelMass * v.wy[i];
        x += v.spec.wheelMass * v.wx[i];
      }
      return { x: x / total, y: y / total };
    };
    while (Math.min(...v.wx) < 0.5) world.step();
    const h = 0.25;
    const p0 = com();
    world.advance(h);
    const p1 = com();
    world.advance(h);
    const p2 = com();
    expect((p0.y - 2 * p1.y + p2.y) / (h * h)).toBeCloseTo(-g, 2);
    expect((p0.x - 2 * p1.x + p2.x) / (h * h)).toBeCloseTo(0, 2);
  });

  it('load a bridge with exactly their weight', () => {
    const span = 8;
    const level = gapLevel(span, 12, {
      anchors: [0, 2, 4, 6, 8].map((x) => ({ x, y: 0 })),
      vehicles: [{ type: 'truck', x: -8, goalX: 200, speed: 1.5 }],
    });
    const world = new World(level, design([0, 2, 4, 6].map((x) => member(x, 0, x + 2, 0, 'road'))));
    const v = world.vehicles[0];
    while (Math.min(...v.wx) < 0.4) world.step();
    world.advance(0.3);
    let support = 0;
    let dead = 0;
    for (let i = 0; i < world.nNodes; i++) {
      support += world.ry[i];
      dead += world.gmass[i] * g;
    }
    expect(Math.max(...v.wx)).toBeLessThan(span - 0.4);
    expect((support - dead) / (vehicleMass(v.spec) * g)).toBeCloseTo(1, 2);
  });
});

describe('weather', () => {
  const flat = () => ({
    terrain: [
      [
        { x: -100, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: -5 },
        { x: -100, y: -5 },
      ],
    ],
    anchors: [],
    bounds: { minX: -100, maxX: 100, minY: -5, maxY: 10 },
  });

  it('snow adds its weight to every metre of deck, and the supports carry it', () => {
    const level = emptyLevel(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ],
      { deckLoad: 150 },
    );
    const members = [member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road'), member(0, 0, 2, -2, 'wood'), member(2, -2, 4, 0, 'wood'), member(2, -2, 2, 0, 'wood')];
    const bare = new World(emptyLevel(level.anchors), design(members));
    const world = new World(level, design(members));
    const total = (w: World) => {
      let sum = 0;
      for (let i = 0; i < w.nNodes; i++) sum += w.gmass[i];
      return sum;
    };
    // 4 m of deck under 150 kg/m of snow: 600 kg more, and nothing on the wooden members.
    expect(total(world) - total(bare)).toBeCloseTo(600, 6);
    world.advance(4);
    const reaction = world.ry[world.nodeAt(0, 0)] + world.ry[world.nodeAt(4, 0)];
    expect(reaction / (total(world) * g)).toBeCloseTo(1, 3);
  });

  it('a wet road limits acceleration to µ·g', () => {
    const launch = (grip: number) => {
      const world = new World({ ...flat(), grip, vehicles: [{ type: 'car', x: 0, goalX: 1000 }] }, design([]));
      const v = world.vehicles[0];
      while (v.state !== 'driving') world.step();
      world.advance(0.15);
      const v0 = v.vx;
      world.advance(0.3);
      return (v.vx - v0) / 0.3;
    };
    const wet = launch(0.3);
    expect(wet).toBeLessThan(0.9 * 0.3 * g * 1.03);
    expect(wet).toBeGreaterThan(0.9 * 0.3 * g * 0.8);
    // On a dry road the engine, not the tyres, sets the limit.
    expect(launch(1)).toBeGreaterThan(0.4 * g);
  });

  it('drivers keep their distance from the vehicle ahead', () => {
    const world = new World(
      {
        ...flat(),
        vehicles: [
          { type: 'truck', x: 0, goalX: 1000, speed: 3 },
          { type: 'car', x: -14, goalX: 990, speed: 9 },
        ],
      },
      design([]),
    );
    const [truck, car] = world.vehicles;
    let closest = Infinity;
    for (let i = 0; i < 12 * PHYSICS_HZ; i++) {
      world.step();
      closest = Math.min(closest, truck.x - car.x - (truck.spec.length + car.spec.length) / 2);
    }
    expect(closest).toBeGreaterThan(1);
    expect(closest).toBeLessThan(4);
    // The car has settled at the truck's pace.
    expect(car.vx).toBeCloseTo(truck.vx, 0);
  });
});

describe('water', () => {
  it('a float sinks until it displaces its own weight of water (Archimedes)', () => {
    const level = emptyLevel([], { water: { level: -0.5 - FLOAT_DROP } });
    const world = new World(level, design([member(0, 0, 2, 0, 'road')], [{ x: 0, y: 0 }, { x: 2, y: 0 }]));
    world.advance(12);
    const i = world.nodeAt(0, 0);
    const weight = world.gmass[i] * g;
    const depth = -0.5 - FLOAT_DROP - (world.y[i] - FLOAT_DROP - FLOAT_RADIUS);
    const d = FLOAT_RADIUS - depth;
    const area = FLOAT_RADIUS ** 2 * Math.acos(d / FLOAT_RADIUS) - d * Math.sqrt(FLOAT_RADIUS ** 2 - d ** 2);
    expect((RHO_WATER * g * area * FLOAT_WIDTH) / weight).toBeCloseTo(1, 3);
    expect(depth).toBeGreaterThan(0.02);
    expect(Math.abs(world.vy[i])).toBeLessThan(1e-3);
  });

  it('wood debris floats, steel debris sinks', () => {
    const level = emptyLevel([{ x: 0, y: 3 }], { water: { level: 0 } });
    const run = (mat: 'wood' | 'steel') => {
      const world = new World(level, design([member(0, 3, 0, 1, mat), member(0, 1, 2, 1, mat)]));
      world.extFy[world.nodeAt(0, 1)] = -1.05 * MATERIALS[mat].tensionMax;
      while (world.breaks.length === 0) world.step();
      world.extFy[world.nodeAt(0, 1)] = 0;
      world.advance(14);
      return world.y[world.nodeAt(2, 1)];
    };
    expect(run('wood')).toBeGreaterThan(-1);
    expect(run('steel')).toBeLessThan(-5);
  });
});

describe('wind', () => {
  it('pushes on a mast with the dynamic pressure ½·ρ·C·v²', () => {
    const level = emptyLevel(
      [
        { x: 0, y: 0 },
        { x: -4, y: 0 },
      ],
      { wind: { speed: 30 } },
    );
    const world = new World(level, design([member(0, 0, 0, 4, 'wood'), member(-4, 0, 0, 4, 'cable')]), { unbreakable: true });
    world.advance(5);
    const top = world.nodeAt(0, 4);
    const push = 0.5 * 1.2 * 1.2 * MATERIALS.wood.windWidth * 4 * 30 * 30;
    // Half of the mast's wind load goes to its top, where the guy cable resists it.
    const cable = world.mForce[1];
    const cos = (world.x[top] + 4) / Math.hypot(world.x[top] + 4, world.y[top]);
    expect((cable * cos) / (push / 2)).toBeGreaterThan(0.9);
    expect((cable * cos) / (push / 2)).toBeLessThan(1.25);
  });
});

describe('vehicles against each other', () => {
  /** How far the corners of `a` reach into the body of `b`, m. */
  const overlap = (a: Vehicle, b: Vehicle): number => {
    let deepest = 0;
    for (let h = 0; h < a.hull.length; h += 2) {
      const px = a.x + Math.cos(a.angle) * a.hull[h] - Math.sin(a.angle) * a.hull[h + 1] - b.x;
      const py = a.y + Math.sin(a.angle) * a.hull[h] + Math.cos(a.angle) * a.hull[h + 1] - b.y;
      const qx = Math.cos(b.angle) * px + Math.sin(b.angle) * py;
      const qy = Math.cos(b.angle) * py - Math.sin(b.angle) * px;
      const depth = Math.min(qx + b.spec.length / 2, b.spec.length / 2 - qx, qy - b.spec.bodyBottom, b.spec.bodyTop - qy);
      if (depth > deepest) deepest = depth;
    }
    return deepest;
  };
  /** Two parked vehicles on a long flat road. */
  const parked = () =>
    new World(
      gapLevel(4, 12, {
        vehicles: [
          { type: 'van', x: -20, goalX: 60, delay: 1000 },
          { type: 'car', x: -30, goalX: 60, delay: 1000 },
        ],
      }),
      design([]),
    );
  const shift = (v: Vehicle, dx: number, dy: number) => {
    v.x += dx;
    v.y += dy;
    for (let i = 0; i < v.n; i++) {
      v.wx[i] += dx;
      v.wy[i] += dy;
    }
  };

  it('never touch while they keep their distance', () => {
    const world = parked();
    world.advance(3);
    expect(world.bumps).toBe(0);
  });

  it('are pushed apart when one is inside the other', () => {
    const world = parked();
    const [van, car] = world.vehicles;
    world.advance(1);
    // The nose of the car is put half a metre inside the back of the van.
    shift(car, van.x - van.spec.length / 2 - car.spec.length / 2 + 0.5 - car.x, 0);
    expect(overlap(car, van)).toBeGreaterThan(0.3);
    world.advance(3);
    expect(world.bumps).toBeGreaterThan(0);
    expect(overlap(car, van)).toBeLessThan(0.03);
    expect(overlap(van, car)).toBeLessThan(0.03);
    // Parked with their brakes on, they have not been thrown about.
    expect(Math.abs(car.vx) + Math.abs(van.vx)).toBeLessThan(0.3);
    expect(Math.abs(car.angle)).toBeLessThan(0.1);
  });

  it('land on one another instead of passing through', () => {
    const world = parked();
    const [van, car] = world.vehicles;
    world.advance(1);
    // The car is let go two metres above the roof of the van.
    shift(car, van.x - car.x, van.spec.bodyTop - car.spec.bodyBottom + car.spec.wheelRadius + 2);
    let worst = 0;
    for (let i = 0; i < 400; i++) {
      world.advance(0.01);
      worst = Math.max(worst, overlap(car, van), overlap(van, car));
      expect(Number.isFinite(car.x + car.y + car.angle + van.x + van.y + van.angle)).toBe(true);
    }
    expect(world.bumps).toBeGreaterThan(0);
    // The wheels sink a little into the roof on impact, the body never.
    expect(worst).toBeLessThan(0.12);
    // And the van is still standing on the road.
    expect(Math.abs(van.y - world.vehicles[0].spec.wheelRadius + van.spec.axleY)).toBeLessThan(0.3);
  });
});

describe('a vehicle that goes down', () => {
  /** A ditch 4 m wide with a floor `depth` below the road, and a car driving at it. */
  const ditch = (depth: number): LevelSim => ({
    terrain: [
      [
        { x: -60, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: -depth },
        { x: 4, y: -depth },
        { x: 4, y: 0 },
        { x: 60, y: 0 },
        { x: 60, y: -40 },
        { x: -60, y: -40 },
      ],
    ],
    anchors: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
    ],
    vehicles: [{ type: 'car', x: -8, goalX: 12 }],
    bounds: { minX: -60, maxX: 60, minY: -40, maxY: 15 },
  });
  /** Runs to the verdict and `after` seconds beyond it; returns what the simulation reported. */
  const run = (world: World, after = 0): SimEvent[] => {
    const events: SimEvent[] = [];
    let end = Infinity;
    while (world.time < 40 && world.time < end + after) {
      world.step();
      if (world.status !== 'running' && end === Infinity) end = world.time;
      events.push(...world.events);
      world.events.length = 0;
    }
    return events;
  };

  it('has fallen once it lies in a ditch, even one too shallow to disappear into', () => {
    const world = new World(ditch(3.5), design([]));
    run(world);
    expect(world.status).toBe('failed');
    expect(world.failReason).toBe('fall');
    const car = world.vehicles[0];
    // It is in the ditch, far above the depth at which a fall used to be the only verdict.
    expect(car.y).toBeGreaterThan(world.failY);
    expect(car.y).toBeLessThan(world.downY);
    // No waiting for it to be declared stuck: the verdict follows the fall.
    expect(world.endTime).toBeLessThan(6);
  });

  it('is not written off for sagging below the road while it keeps moving', () => {
    // A road that dips two and a half metres into a wide hollow and comes back up.
    const level: LevelSim = {
      terrain: [
        [
          { x: -60, y: 0 },
          { x: 0, y: 0 },
          { x: 8, y: -2.5 },
          { x: 16, y: -2.5 },
          { x: 24, y: 0 },
          { x: 80, y: 0 },
          { x: 80, y: -40 },
          { x: -60, y: -40 },
        ],
      ],
      anchors: [{ x: 0, y: 0 }],
      vehicles: [{ type: 'car', x: -8, goalX: 32 }],
      bounds: { minX: -60, maxX: 80, minY: -40, maxY: 15 },
    };
    const world = new World(level, design([]));
    let lowest = Infinity;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      lowest = Math.min(lowest, world.vehicles[0].y);
    }
    expect(lowest).toBeLessThan(world.downY);
    expect(world.status).toBe('success');
  });

  it('reports the knock of its body where it lands, once per knock', () => {
    const world = new World(ditch(3.5), design([]));
    const knocks = run(world, 3).filter((e) => e.type === 'impact');
    expect(knocks.length).toBeGreaterThan(0);
    expect(knocks.length).toBeLessThan(10);
    for (const k of knocks) {
      if (k.type !== 'impact') continue;
      expect(k.ground).toBe(true);
      expect(k.strength).toBeGreaterThan(2.5);
      // In the ditch or on the edge its belly drops onto, never on the open road.
      expect(k.x).toBeGreaterThan(-1.5);
      expect(k.x).toBeLessThan(4.2);
      expect(k.y).toBeLessThan(0.2);
    }
    for (let i = 1; i < knocks.length; i++) expect(knocks[i].t - knocks[i - 1].t).toBeGreaterThan(0.25);
  });

  it('is not followed into the gap: the vehicle behind brakes and stays on the bank', () => {
    const level = gapLevel(6, 30, {
      vehicles: [
        { type: 'car', x: -6, goalX: 20 },
        { type: 'van', x: -24, goalX: 20 },
      ],
    });
    const world = new World(level, design([]));
    run(world, 6);
    const [car, van] = world.vehicles;
    expect(world.status).toBe('failed');
    expect(car.state).toBe('failed');
    // The van had set off, and has stopped short of the edge with its wheels on the road.
    expect(van.x).toBeGreaterThan(-23);
    expect(van.x + van.spec.length / 2).toBeLessThan(0);
    expect(Math.abs(van.vx)).toBeLessThan(0.05);
    expect(van.state).toBe('driving');
  });

  it('knocks nothing on a sound bridge', () => {
    const world = new World(ditch(3.5), design([member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road'), member(0, 0, 2, -1, 'wood'), member(2, -1, 4, 0, 'wood'), member(2, -1, 2, 0, 'wood')]));
    const events = run(world);
    expect(world.status).toBe('success');
    expect(events.filter((e) => e.type === 'impact').length).toBe(0);
  });
});
