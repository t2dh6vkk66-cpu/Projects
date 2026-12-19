import { describe, expect, it } from 'vitest';
import { ground } from '../src/data/level-types';
import { groundUnder, lineHeight, roadLine, type Corner } from '../src/data/road-line';
import type { LevelSim, VehicleSpawn } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass, type Vehicle } from '../src/sim/vehicles';
import { GRAVITY, RHO_AIR, World } from '../src/sim/world';

const g = GRAVITY;
const none = { members: [], floats: [] };
const bounds = { minX: -200, maxX: 600, minY: -100, maxY: 100 };

/** A site whose ground is a rounded line, with vehicles on it. */
function site(corners: Corner[], vehicles: VehicleSpawn[], extra: Partial<LevelSim> = {}): LevelSim {
  const line = roadLine(corners);
  return { terrain: [ground(...line)], anchors: [], vehicles, bounds, course: line, ...extra };
}

/** Centre of mass of a vehicle, wheels included, and its velocity. */
function centre(v: Vehicle) {
  const total = vehicleMass(v.spec);
  let x = v.spec.mass * v.x;
  let y = v.spec.mass * v.y;
  let vx = v.spec.mass * v.vx;
  let vy = v.spec.mass * v.vy;
  for (let i = 0; i < v.n; i++) {
    x += v.spec.wheelMass * v.wx[i];
    y += v.spec.wheelMass * v.wy[i];
    vx += v.spec.wheelMass * v.wvx[i];
    vy += v.spec.wheelMass * v.wvy[i];
  }
  return { x: x / total, y: y / total, vx: vx / total, vy: vy / total };
}

/** The energy a vehicle holds, part by part, J. */
function energy(world: World, v: Vehicle) {
  let forward = 0.5 * v.spec.mass * (v.vx * v.vx + v.vy * v.vy) + 0.5 * v.inertia * v.w * v.w;
  let spin = 0;
  let height = v.spec.mass * world.gravity * v.y;
  for (let i = 0; i < v.n; i++) {
    forward += 0.5 * v.spec.wheelMass * (v.wvx[i] ** 2 + v.wvy[i] ** 2);
    spin += 0.5 * v.wInertia * v.wOmega[i] ** 2;
    height += v.spec.wheelMass * world.gravity * v.wy[i];
  }
  return { forward, spin, height };
}

const load = (v: Vehicle) => v.wLoad.reduce((sum, l) => sum + l, 0);

/** A straight slope of 30 % from a height, rounded into a long level road. */
const descent = (h: number): Corner[] => [
  [0, h],
  [h / 0.3, 0, 24],
  [h / 0.3 + 400, 0],
];

/**
 * Lets a tub go at the top of a descent and follows it to the level road: what its height has become
 * there, and what its wheels and the air have taken on the way.
 */
function rollDown(type: 'tub' | 'orecar', h: number, extra: Partial<LevelSim> = {}, hz?: number) {
  const world = new World(site(descent(h), [{ type, x: 1.5, goalX: 1e6 }], extra), none, { hz });
  const v = world.vehicles[0];
  const spec = v.spec;
  const rho = extra.air ?? RHO_AIR;
  while (v.state === 'waiting') world.step();
  const start = energy(world, v);
  let rolling = 0;
  let air = 0;
  let heaviest = 0;
  while (v.x < h / 0.3 + 16) {
    world.step();
    // What the two resistances take at this instant: a moment on each wheel times its turning, a force on the body times its speed.
    for (let i = 0; i < v.n; i++) rolling += spec.coasts! * v.wLoad[i] * spec.wheelRadius * Math.abs(v.wOmega[i]) * world.dt;
    const speed = Math.hypot(v.vx, v.vy);
    air += 0.5 * rho * 0.9 * spec.frontalArea * speed * (v.vx * v.vx + 0.5 * v.vy * v.vy) * world.dt;
    heaviest = Math.max(heaviest, load(v));
  }
  const end = energy(world, v);
  const given = start.height - end.height;
  return { given, forward: end.forward, spin: end.spin, rolling, air, speed: Math.hypot(v.vx, v.vy), ideal: Math.sqrt((2 * given) / vehicleMass(spec)), heaviest: heaviest / (vehicleMass(spec) * g), time: world.time };
}

describe('the line of a road', () => {
  const corners: Corner[] = [
    [0, 12],
    [40, 0, 20],
    [70, 0, 10],
    [100, 6, 0],
    [120, 6],
  ];

  it('lies on the straight lines between its corners, and turns evenly over the length given to each', () => {
    // Away from the corners: the straight line.
    for (const x of [0, 10, 30, 50, 60, 65, 75, 90]) {
      const k = corners.findIndex((c) => c[0] > x);
      const [x1, y1] = corners[k - 1];
      const [x2, y2] = corners[k];
      expect(lineHeight(corners, x)).toBeCloseTo(y1 + ((y2 - y1) * (x - x1)) / (x2 - x1), 12);
    }
    // At a rounded corner the road passes above a hollow, under a crest: by the change of slope times an eighth of the rounding.
    expect(lineHeight(corners, 40)).toBeCloseTo(0 + (0.3 * 20) / 8, 12);
    expect(lineHeight(corners, 70)).toBeCloseTo(0 + (0.2 * 10) / 8, 12);
    // A sharp corner stays where it is.
    expect(lineHeight(corners, 100)).toBe(6);
    // The slope changes by the same amount at every metre of the rounding, and nowhere else.
    const line = roadLine(corners);
    const slopes = line.slice(1).map(([x, y], i) => (y - line[i][1]) / (x - line[i][0]));
    for (let i = 1; i < slopes.length; i++) {
      const x = line[i][0];
      const turn = slopes[i] - slopes[i - 1];
      if (x > 30 && x < 50) expect(turn).toBeCloseTo(0.3 / 20, 2);
      else if (x > 65 && x < 75) expect(turn).toBeCloseTo(0.2 / 10, 2);
      // Where a rounding begins and ends, half a step.
      else if (x === 30 || x === 50) expect(turn).toBeCloseTo(0.3 / 40, 2);
      else if (x === 65 || x === 75) expect(turn).toBeCloseTo(0.2 / 20, 2);
      else if (x === 100) expect(turn).toBeCloseTo(-0.2, 2);
      else expect(Math.abs(turn)).toBeLessThan(2e-3);
    }
    // Never steeper than its steepest side.
    for (const s of slopes) expect(Math.abs(s)).toBeLessThanOrEqual(0.3 + 1e-3);
    // A point at every metre, each sharp corner among them.
    expect(line.length).toBe(121);
    expect(line.find(([x]) => x === 100)).toEqual([100, 6]);
  });

  it('refuses corners that leave no room to round them', () => {
    expect(() =>
      roadLine([
        [0, 0],
        [10, 2, 12],
        [18, 0, 8],
        [30, 0],
      ]),
    ).toThrow();
    expect(() =>
      roadLine([
        [0, 0],
        [10, 2],
        [5, 0],
      ]),
    ).toThrow();
  });

  it('is the ground, but for the gaps cut out of it', () => {
    const line = roadLine(corners);
    const bed: [number, number][] = [
      [50, -5],
      [51, -12],
      [59, -12],
      [60, -5],
    ];
    const cut = groundUnder(line, [{ from: 50, to: 60, bed }]);
    // Both edges stay; the nine points between them give way to the four of the bed.
    expect(cut.length).toBe(line.length - 9 + 4);
    const at = cut.findIndex(([x, y]) => x === 50 && y === 0);
    expect(cut.slice(at, at + 6)).toEqual([[50, 0], ...bed, [60, 0]]);
  });
});

describe('a tub with no engine', () => {
  it('waits on its slope, its wheels on the ground and its body along it, and does not creep until it is let go', () => {
    for (const type of ['tub', 'orecar'] as const) {
      const world = new World(site(descent(10), [{ type, x: 3, goalX: 1e6, delay: 4 }]), none);
      const v = world.vehicles[0];
      // Stood on the slope from the first instant: 16.7° for three in ten.
      expect(v.angle).toBeCloseTo(-Math.atan(0.3), 3);
      const x0 = v.wx[0];
      world.advance(1.4);
      // Its springs have given under its weight; its wheels have not moved along the road.
      expect(Math.abs(v.wx[0] - x0)).toBeLessThan(0.003);
      const settled = v.wx[0];
      // The ground carries it across the slope: its weight times the cosine.
      expect(load(v) / (vehicleMass(v.spec) * g)).toBeCloseTo(Math.cos(Math.atan(0.3)), 2);
      world.advance(3.9);
      expect(v.state).toBe('waiting');
      expect(Math.abs(v.wx[0] - settled)).toBeLessThan(0.001);
      expect(Math.abs(v.vx)).toBeLessThan(0.002);
      // Let go, it is off: after a second, it has the speed the slope gives in that time, less a little for its wheels.
      world.advance(1.1);
      expect(v.state).toBe('driving');
      const along = Math.hypot(v.vx, v.vy);
      expect(along).toBeGreaterThan(0.8 * g * Math.sin(Math.atan(0.3)) * 1.0);
      expect(along).toBeLessThan(g * Math.sin(Math.atan(0.3)) * 1.0);
    }
  });

  it('has nothing to set it going on level ground: the test says so within seconds', () => {
    const flat: Corner[] = [
      [-50, 0],
      [50, 0],
    ];
    const world = new World(site(flat, [{ type: 'tub', x: 0, goalX: 30 }]), none);
    while (world.status === 'running' && world.time < 20) world.step();
    expect(world.status).toBe('failed');
    expect(world.failReason).toBe('spent');
    expect(world.endTime).toBeLessThan(3.2);
    expect(Math.abs(world.vehicles[0].x)).toBeLessThan(0.01);
  });

  it('turns the height it loses into speed, and every part of m·g·h is found again', () => {
    for (const type of ['tub', 'orecar'] as const) {
      const spec = VEHICLE_SPECS[type];
      // Wheels that turn hold energy too: as much as 0.8 of their mass moving at the speed of the tub.
      const turning = (0.8 * spec.wheelMass * spec.axles.length) / (vehicleMass(spec) + 0.8 * spec.wheelMass * spec.axles.length);
      for (const h of [5, 10, 20]) {
        for (const air of [0, RHO_AIR]) {
          const r = rollDown(type, h, { air });
          const where = `${type} from ${h} m, air ${air}`;
          // The height lost is what was asked for, but for the rounding at the foot and the place the tub starts from.
          expect(r.given / (vehicleMass(spec) * g), where).toBeGreaterThan(h - 0.8);
          expect(r.given / (vehicleMass(spec) * g), where).toBeLessThan(h);
          // Speed of going forward, turning of the wheels, rolling resistance, air: together, the height lost, to one part in a hundred.
          const found = r.forward + r.spin + r.rolling + r.air;
          expect(found / r.given, where).toBeGreaterThan(0.985);
          expect(found / r.given, where).toBeLessThan(1.005);
          // The wheels take their fixed share of what is left as motion.
          expect(r.spin / (r.forward + r.spin), where).toBeCloseTo(turning, 2);
          // Rolling resistance: one hundredth of what the wheels carry, all along the road. On the slope they carry a
          // little less than the weight, in the hollow at its foot a good deal more.
          const road = h / 0.3 + 16;
          expect(r.rolling / (0.01 * vehicleMass(spec) * g), where).toBeGreaterThan(0.95 * road);
          expect(r.rolling / (0.01 * vehicleMass(spec) * g), where).toBeLessThan(1.12 * road);
          if (air === 0) expect(r.air).toBe(0);
          // The hollow at the foot is gentle: the tub never weighs twice its weight there.
          expect(r.heaviest, where).toBeLessThan(2);
        }
      }
    }
  });

  it('reaches the foot of a drop more slowly than √(2·g·h), the lighter tub more so', () => {
    const tub10 = rollDown('tub', 10);
    const ore10 = rollDown('orecar', 10);
    const tub20 = rollDown('tub', 20);
    const ore20 = rollDown('orecar', 20);
    // From 10 m: 13.7 m/s by the formula; the loaded tub is at 95 % of it, the empty one at 89 %.
    expect(ore10.ideal).toBeCloseTo(13.6, 0);
    expect(ore10.speed / ore10.ideal).toBeGreaterThan(0.935);
    expect(ore10.speed / ore10.ideal).toBeLessThan(0.965);
    expect(tub10.speed / tub10.ideal).toBeGreaterThan(0.875);
    expect(tub10.speed / tub10.ideal).toBeLessThan(0.905);
    // From 20 m the air takes more: 93 % and 86 %.
    expect(ore20.speed / ore20.ideal).toBeGreaterThan(0.915);
    expect(ore20.speed / ore20.ideal).toBeLessThan(0.945);
    expect(tub20.speed / tub20.ideal).toBeGreaterThan(0.845);
    expect(tub20.speed / tub20.ideal).toBeLessThan(0.88);
    // Without air, what is left after rolling resistance is shared between going forward and the turning of the wheels:
    // 48 kg's worth of turning for 330 kg of tub.
    const bare = rollDown('tub', 10, { air: 0 });
    expect((bare.speed * bare.speed) / (bare.ideal * bare.ideal)).toBeCloseTo((1 - bare.rolling / bare.given) * (1 - 48 / 378), 2);
  });

  it('does not hang on the time step', () => {
    for (const type of ['tub', 'orecar'] as const) {
      const game = rollDown(type, 15);
      const fine = rollDown(type, 15, {}, 4800);
      expect(Math.abs(fine.speed - game.speed)).toBeLessThan(0.02);
      expect(Math.abs(fine.time - game.time)).toBeLessThan(0.02);
    }
  });

  /** A valley: down from a height, thirty metres of level road, and a climb with no end. How high does a tub get? */
  function valley(type: 'tub' | 'orecar', h: number, air?: number) {
    const foot = h / 0.3;
    const corners: Corner[] = [
      [0, h],
      [foot, 0, 24],
      [foot + 30, 0, 24],
      [foot + 30 + 200, 50],
    ];
    const world = new World(site(corners, [{ type, x: 1.5, goalX: 1e6 }], { air }), none);
    const v = world.vehicles[0];
    while (v.state === 'waiting') world.step();
    const from = centre(v).y;
    let lowest = Infinity;
    let highest = -Infinity;
    let turned = NaN;
    while (world.status === 'running' && world.time < 90) {
      world.step();
      const y = centre(v).y;
      lowest = Math.min(lowest, y);
      if (v.x > foot + 30 && y > highest) {
        highest = y;
        turned = world.time;
      }
    }
    return { drop: from - lowest, back: highest - lowest, world, turned, v };
  }

  it('climbs back as high whatever it weighs where there is no air; in air, the heavier one climbs higher', () => {
    for (const h of [10, 20]) {
      const light = valley('tub', h, 0);
      const heavy = valley('orecar', h, 0);
      // No air: both lose the same share, one hundredth of the road they have covered and a little in their springs.
      expect(light.back / light.drop).toBeGreaterThan(0.88);
      expect(light.back / light.drop).toBeLessThan(0.93);
      expect(Math.abs(light.back / light.drop - heavy.back / heavy.drop)).toBeLessThan(0.005);
      // In air, the empty tub is held back four times as much for its weight.
      const lightAir = valley('tub', h);
      const heavyAir = valley('orecar', h);
      expect(heavyAir.back / heavyAir.drop).toBeGreaterThan(0.84);
      expect(lightAir.back / lightAir.drop).toBeLessThan(0.81);
      expect(heavyAir.back - lightAir.back).toBeGreaterThan(0.06 * h);
      // What the air took from each, for the same shape at nearly the same speed: the lighter one lost it from less.
      const lostLight = light.back - lightAir.back;
      const lostHeavy = heavy.back - heavyAir.back;
      expect(lostLight / lostHeavy).toBeGreaterThan(2.6);
      expect(lostLight / lostHeavy).toBeLessThan(4.6);
    }
  });

  it('is out of the test within a second of turning back: “spent”, not stuck, and not after five seconds', () => {
    for (const type of ['tub', 'orecar'] as const) {
      const r = valley(type, 10);
      expect(r.world.status).toBe('failed');
      expect(r.world.failReason).toBe('spent');
      expect(r.world.endTime - r.turned).toBeGreaterThan(0.4);
      expect(r.world.endTime - r.turned).toBeLessThan(1.1);
      // It is on the climb, on its wheels, a little below where it turned.
      expect(Math.abs(r.v.angle - Math.atan(0.25))).toBeLessThan(0.05);
      expect(r.v.vx).toBeLessThan(-0.3);
    }
  });

  it('comes to rest on a long level road, and that too is said at once', () => {
    const corners: Corner[] = [
      [0, 2],
      [8, 0, 8],
      [400, 0],
    ];
    const world = new World(site(corners, [{ type: 'tub', x: 1.5, goalX: 300 }]), none);
    const v = world.vehicles[0];
    while (world.status === 'running' && world.time < 200) world.step();
    expect(world.failReason).toBe('spent');
    // 1.5 m of height, one hundredth lost per metre, and the air: about a hundred metres of level road.
    expect(v.x).toBeGreaterThan(90);
    expect(v.x).toBeLessThan(150);
    expect(Math.abs(v.vx)).toBeLessThan(0.2);
  });

  it('leaves an engine-driven vehicle as it was: a car holds its speed down the same slope', () => {
    const world = new World(site(descent(10), [{ type: 'car', x: -20, goalX: 1e6 }]), none);
    const car = world.vehicles[0];
    let fastest = 0;
    while (car.x < 50 && world.time < 30) {
      world.step();
      if (car.x > 0) fastest = Math.max(fastest, Math.hypot(car.vx, car.vy));
    }
    expect(fastest).toBeLessThan(car.spec.speed * 1.15);
  });
});

describe('the brake of a tub', () => {
  // Down eight metres, thirty metres of level road, up four: the line is at the top.
  const corners: Corner[] = [
    [0, 8],
    [32, 0, 16],
    [62, 0, 16],
    [78, 4, 8],
    [200, 4],
  ];

  it('stops it once past the line, and not before', () => {
    const world = new World(site(corners, [{ type: 'tub', x: 3, goalX: 100 }]), none);
    const v = world.vehicles[0];
    let crossing = NaN;
    while (world.time < 40) {
      world.step();
      if (v.state === 'arrived' && Number.isNaN(crossing)) crossing = Math.hypot(v.vx, v.vy);
    }
    expect(world.status).toBe('success');
    // It crossed at the speed its height gave it, and stopped in a few metres.
    expect(crossing).toBeGreaterThan(4);
    expect(v.x).toBeGreaterThan(101);
    expect(v.x).toBeLessThan(100 + (crossing * crossing) / (2 * 0.45 * g));
    expect(Math.abs(v.vx)).toBeLessThan(0.01);
  });

  it('keeps it clear of the tub ahead, and of one that has stopped', () => {
    // The empty tub first, the loaded one three seconds behind: it is the faster of the two, and catches up.
    const world = new World(
      site(corners, [
        { type: 'tub', x: 5, goalX: 104 },
        { type: 'orecar', x: 2, goalX: 100, delay: 3 },
      ]),
      none,
    );
    const [first, second] = world.vehicles;
    let closest = Infinity;
    while (world.time < 40) {
      world.step();
      if (second.state !== 'waiting') closest = Math.min(closest, first.x - second.x - 1.8);
    }
    expect(world.status).toBe('success');
    expect(world.bumps).toBe(0);
    expect(closest).toBeGreaterThan(1.5);
    expect(first.x - second.x - 1.8).toBeGreaterThan(1.5);
    // The other way round they never come near: nothing to brake for, and the second arrives as fast as if it were alone.
    const alone = new World(site(corners, [{ type: 'tub', x: 2, goalX: 100, delay: 3 }]), none);
    const apart = new World(
      site(corners, [
        { type: 'orecar', x: 5, goalX: 110 },
        { type: 'tub', x: 2, goalX: 100, delay: 3 },
      ]),
      none,
    );
    const speedAtLine = (w: World, i: number) => {
      const v = w.vehicles[i];
      while (v.x < 99.5 && w.time < 40) w.step();
      return Math.hypot(v.vx, v.vy);
    };
    expect(speedAtLine(apart, 1)).toBeCloseTo(speedAtLine(alone, 0), 1);
    expect(apart.bumps).toBe(0);
  });
});

describe('a jump', () => {
  /** A run-up from a height, a ramp to a lip at (0, 0), a gap, and a landing: a plane through a point, on a given slope. */
  function jump(type: 'tub' | 'orecar', h: number, ramp: number, landing: { x: number; y: number; slope: number; from: number } | null, extra: Partial<LevelSim> = {}, hz?: number) {
    const up = 12;
    const low = -ramp * up;
    const run = (h - low) / 0.3;
    const approach = roadLine([
      [-up - 16 - run, h],
      [-up - 16, low, 20],
      [-up, low, 8],
      [0, 0, 0],
    ]);
    const first = ground(...approach);
    // The ground of the run-up ends at the lip: nothing beyond it but the drop.
    const at = first.findIndex((p) => p.x === 0 && p.y === 0);
    const left = [...first.slice(0, at + 1), { x: 0, y: -90 }, { x: first[0].x, y: -90 }];
    const terrain = [left];
    let course: [number, number][] = [...approach, [400, 0]];
    if (landing) {
      const a = { x: landing.from, y: landing.y + (landing.from - landing.x) * landing.slope };
      const b = { x: landing.x + 60, y: landing.y + 60 * landing.slope };
      terrain.push([a, b, { x: b.x + 300, y: b.y }, { x: b.x + 300, y: -90 }, { x: a.x, y: -90 }]);
      course = [...approach, [a.x, a.y], [b.x, b.y], [b.x + 300, b.y]];
    }
    const level: LevelSim = {
      terrain,
      anchors: [],
      vehicles: [{ type, x: approach[0][0] + 1.5, goalX: 1e6 }],
      bounds,
      course,
      ...extra,
    };
    const world = new World(level, none, { hz });
    const v = world.vehicles[0];
    // Take-off: the instant the last wheel passes the lip.
    while (Math.min(...v.wx) < 0.02 && world.time < 60) world.step();
    const off = centre(v);
    const offTime = world.time;
    return { world, v, off, offTime, course };
  }

  /** Follows a flight to the instant the wheels carry again: how far the centre of mass strays from the parabola of its take-off. */
  function flight(j: ReturnType<typeof jump>, gravity = g) {
    const { world, v, off } = j;
    const weight = vehicleMass(v.spec) * gravity;
    let t = 0;
    let worst = 0;
    let short = 0;
    let verdicts = 0;
    while (world.time < 90) {
      world.step();
      t += world.dt;
      if (world.status !== 'running') verdicts++;
      if (load(v) > 0.05 * weight && t > 0.1) break;
      const c = centre(v);
      const px = off.x + off.vx * t;
      const py = off.y + off.vy * t - 0.5 * gravity * t * t;
      worst = Math.max(worst, Math.hypot(c.x - px, c.y - py));
      short = px - c.x;
    }
    return { seconds: t, worst, short, verdicts, touch: centre(v) };
  }

  /** Where the parabola of a take-off comes back to a given height, the slope of the flight there, and after how long. */
  function parabola(off: { x: number; y: number; vx: number; vy: number }, y: number, gravity = g) {
    const t = (off.vy + Math.sqrt(off.vy * off.vy + 2 * gravity * (off.y - y))) / gravity;
    return { x: off.x + off.vx * t, t, slope: (off.vy - gravity * t) / off.vx };
  }

  it('follows the parabola of its take-off: to the millimetre without air, to a few centimetres with', () => {
    for (const type of ['tub', 'orecar'] as const) {
      for (const [h, ramp] of [
        [6, 0.2],
        [10, 1 / 3],
        [15, 0.25],
      ]) {
        const probe = jump(type, h, ramp, null, { air: 0, failY: -80 });
        const speed = Math.hypot(probe.off.vx, probe.off.vy);
        // Off the lip at the speed its height gave it, and not quite at the slope of the ramp: its nose has already begun to drop.
        expect(speed).toBeGreaterThan(0.8 * Math.sqrt(2 * g * h));
        expect(speed).toBeLessThan(Math.sqrt(2 * g * h));
        expect(probe.off.vy / probe.off.vx).toBeGreaterThan(ramp * 0.6);
        expect(probe.off.vy / probe.off.vx).toBeLessThan(ramp);
        // The landing: a slope a little gentler than the flight, where the parabola comes back to the height of the lip.
        const wheels = probe.off.y;
        const down = parabola(probe.off, wheels);
        const land = { x: down.x, y: 0, slope: down.slope + 0.1, from: Math.max(2, down.x - 3) };
        const vacuum = jump(type, h, ramp, land, { air: 0 });
        const f = flight(vacuum);
        expect(f.seconds).toBeGreaterThan(0.2);
        expect(f.worst).toBeLessThan(0.005);
        expect(f.verdicts).toBe(0);
        // In air the same jump falls short of its parabola: by centimetres, the empty tub more than the loaded one.
        const inAir = jump(type, h, ramp, land);
        const a = flight(inAir);
        expect(a.worst).toBeGreaterThan(f.worst);
        expect(a.worst).toBeLessThan(type === 'tub' ? 0.16 : 0.06);
        expect(a.short).toBeGreaterThan(0);
      }
    }
  });

  it('is not a fall: nothing is decided in the air, and a line crossed in the air is not crossed yet', () => {
    const probe = jump('orecar', 10, 1 / 3, null, { air: 0, failY: -80 });
    const down = parabola(probe.off, probe.off.y);
    const land = { x: down.x, y: 0, slope: down.slope + 0.1, from: Math.max(2, down.x - 3) };
    // The line is half-way across the gap.
    const j = jump('orecar', 10, 1 / 3, land, { air: 0 });
    j.world.level.vehicles[0].goalX = down.x / 2;
    const again = new World(j.world.level, none);
    const v = again.vehicles[0];
    let arrivedAt = NaN;
    let highest = -Infinity;
    while (again.status === 'running' && again.time < 60) {
      again.step();
      highest = Math.max(highest, centre(v).y);
      if (v.state === 'arrived' && Number.isNaN(arrivedAt)) arrivedAt = v.x;
    }
    expect(again.status).toBe('success');
    // It was over the line well before it was counted as across: it had to be back on its wheels.
    expect(arrivedAt).toBeGreaterThan(down.x - 1);
    expect(highest).toBeGreaterThan(probe.off.y + 0.5);
  });

  it('lands the harder the more squarely the flight meets the ground: gentle along the slope, brutal on the flat', () => {
    for (const type of ['tub', 'orecar'] as const) {
      const probe = jump(type, 10, 1 / 3, null, { failY: -80 });
      const down = parabola(probe.off, probe.off.y);
      const weight = vehicleMass(VEHICLE_SPECS[type]) * g;
      const blow = (slope: number) => {
        // The ground starts where the flight is still above it.
        const reach = (2 * probe.off.vx ** 2 * (slope - down.slope)) / g;
        const land = { x: down.x, y: 0, slope, from: Math.max(2, down.x - Math.min(4, 0.5 * reach)) };
        const j = jump(type, 10, 1 / 3, land);
        const f = flight(j);
        // Speed across the ground at the instant of touching.
        const across = Math.abs(f.touch.vy - f.touch.vx * slope) / Math.hypot(1, slope);
        let peak = 0;
        let knocks = 0;
        const until = j.world.time + 0.8;
        while (j.world.time < until) {
          j.world.step();
          peak = Math.max(peak, load(j.v));
          for (const e of j.world.events) if (e.type === 'impact') knocks++;
          j.world.events.length = 0;
        }
        return { across, peak: peak / weight, knocks };
      };
      // The flight comes down at about three in ten.
      expect(down.slope).toBeLessThan(-0.25);
      expect(down.slope).toBeGreaterThan(-0.33);
      const along = blow(down.slope + 0.05);
      const half = blow(down.slope / 2);
      const flat = blow(0);
      const against = blow(0.2);
      // Across the ground: about 1 m/s along the slope, over 3 on the flat, near 5 against a rise.
      expect(along.across).toBeLessThan(1.2);
      expect(flat.across).toBeGreaterThan(3);
      expect(against.across).toBeGreaterThan(4.5);
      // On the wheels: one and a half times the weight, then twice, then more than three times, then five; the body itself hits a rise.
      expect(along.peak).toBeLessThan(1.9);
      expect(half.peak).toBeGreaterThan(along.peak + 0.4);
      expect(flat.peak).toBeGreaterThan(half.peak + 0.6);
      expect(flat.peak).toBeGreaterThan(3.1);
      expect(against.peak).toBeGreaterThan(4.6);
      expect(along.knocks + half.knocks + flat.knocks).toBe(0);
      expect(against.knocks).toBeGreaterThan(0);
    }
  });

  it('tells the same story twice as finely', () => {
    const probe = jump('orecar', 10, 1 / 3, null, { failY: -80 });
    const down = parabola(probe.off, probe.off.y);
    const land = { x: down.x, y: 0, slope: 0, from: 2 };
    const peaks: number[] = [];
    const touches: number[] = [];
    for (const hz of [2400, 4800]) {
      const j = jump('orecar', 10, 1 / 3, land, {}, hz);
      const f = flight(j);
      touches.push(f.touch.x);
      let peak = 0;
      const until = j.world.time + 0.8;
      while (j.world.time < until) {
        j.world.step();
        peak = Math.max(peak, load(j.v));
      }
      peaks.push(peak);
    }
    expect(Math.abs(touches[1] - touches[0])).toBeLessThan(0.05);
    expect(Math.abs(peaks[1] - peaks[0]) / peaks[0]).toBeLessThan(0.03);
  });

  it('that falls short is a fall, not a lack of speed; a tub thrown back by the far wall has not “turned back”', () => {
    // A landing that begins well beyond where the flight comes down.
    const probe = jump('tub', 8, 0.25, null, { failY: -80 });
    const down = parabola(probe.off, probe.off.y);
    const j = jump('tub', 8, 0.25, { x: down.x + 6, y: 0, slope: 0, from: down.x + 3 });
    while (j.world.status === 'running' && j.world.time < 60) j.world.step();
    expect(j.world.status).toBe('failed');
    expect(j.world.failReason).toBe('fall');
    expect(j.world.endTime - j.offTime).toBeLessThan(4);
  });

  it('that ends on its roof is lost: “flipped”', () => {
    // A step of 1.2 m taken at walking pace: the tub noses over the edge and lands upside down on the road below.
    const terrain = ground([-10, 2], [0, 1.6], [0, 0.4], [60, 0.4]);
    const level: LevelSim = {
      terrain: [terrain],
      anchors: [],
      vehicles: [{ type: 'tub', x: -8, goalX: 50 }],
      bounds,
      course: [
        [-10, 2],
        [0, 1.6],
        [0.5, 0.4],
        [60, 0.4],
      ],
    };
    const world = new World(level, none);
    while (world.status === 'running' && world.time < 60) world.step();
    expect(world.failReason).toBe('flipped');
    const v = world.vehicles[0];
    expect(Math.abs(Math.atan2(Math.sin(v.angle), Math.cos(v.angle)))).toBeGreaterThan(2.5);
    // On the road, not under it: this is not a fall.
    expect(v.y).toBeGreaterThan(v.downY);
  });

  it('goes as far on the Moon as on Earth from the same height, and takes two and a half times as long', () => {
    const moon = 1.62;
    const earth = jump('orecar', 10, 0.25, null, { air: 0, failY: -80 });
    const lunar = jump('orecar', 10, 0.25, null, { air: 0, failY: -80, gravity: moon });
    // The speed at the lip is what the height gives under each gravity: √6 times less on the Moon.
    const ratio = Math.hypot(earth.off.vx, earth.off.vy) / Math.hypot(lunar.off.vx, lunar.off.vy);
    expect(ratio).toBeGreaterThan(0.97 * Math.sqrt(g / moon));
    expect(ratio).toBeLessThan(1.03 * Math.sqrt(g / moon));
    // The range of a flight is v²·sin(2θ)/g: a speed squared six times smaller, a gravity six times weaker.
    const onEarth = parabola(earth.off, earth.off.y);
    const onMoon = parabola(lunar.off, lunar.off.y, moon);
    expect(onMoon.x / onEarth.x).toBeGreaterThan(0.9);
    expect(onMoon.x / onEarth.x).toBeLessThan(1.1);
    expect(onMoon.t / onEarth.t).toBeGreaterThan(2.2);
    expect(onMoon.t / onEarth.t).toBeLessThan(2.7);
    // An engine gives a car the same speed on both: there it jumps six times as far, and more. On Earth its nose
    // drops while its rear wheels are still on the ramp, and it leaves flatter than the ramp; on the Moon, hardly.
    const drive = (gravity?: number) => {
      const line = roadLine([
        [-150, -2],
        [-8, -2, 8],
        [0, 0, 0],
      ]);
      const first = ground(...line);
      const at = first.findIndex((p) => p.x === 0 && p.y === 0);
      const terrain = [[...first.slice(0, at + 1), { x: 0, y: -90 }, { x: first[0].x, y: -90 }]];
      const world = new World({ terrain, anchors: [], vehicles: [{ type: 'car', x: -140, goalX: 1e6, speed: 14 }], bounds, failY: -80, gravity }, none);
      const v = world.vehicles[0];
      while (Math.min(...v.wx) < 0.02 && world.time < 60) world.step();
      return centre(v);
    };
    const car = drive();
    const carMoon = drive(moon);
    expect(Math.hypot(carMoon.vx, carMoon.vy) / Math.hypot(car.vx, car.vy)).toBeGreaterThan(0.93);
    expect(Math.hypot(carMoon.vx, carMoon.vy) / Math.hypot(car.vx, car.vy)).toBeLessThan(1.07);
    const far = parabola(carMoon, carMoon.y, moon).x / parabola(car, car.y).x;
    expect(far).toBeGreaterThan(6);
    expect(far).toBeLessThan(9);
  });
});
