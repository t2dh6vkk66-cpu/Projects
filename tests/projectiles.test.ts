import { describe, expect, it } from 'vitest';
import { firstHit } from '../src/sim/forecast';
import { MATERIALS } from '../src/sim/materials';
import { BOULDER_DENT, ROCK_DENSITY, STRIKE_FATAL, aim, boulderMass, flightAt, type Projectile } from '../src/sim/projectiles';
import { Terrain } from '../src/sim/terrain';
import type { Attack, DesignMember, LevelSim, SimEvent, Vec2 } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, RHO_WATER, SETTLE_TIME, World } from '../src/sim/world';
import { design, emptyLevel, gapLevel, member } from './helpers';

const g = GRAVITY;

/** A boulder let go at (x, y) with velocity (vx, vy), `time` seconds after the bridge has settled. */
const boulder = (x: number, y: number, vx: number, vy: number, radius = 0.3, time = 0): Attack => ({ time, x, y, vx, vy, radius, mass: boulderMass(radius) });

const flat = (extra: Partial<LevelSim> = {}): LevelSim => ({
  terrain: [
    [
      { x: -100, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: -5 },
      { x: -100, y: -5 },
    ],
  ],
  anchors: [],
  vehicles: [],
  bounds: { minX: -100, maxX: 100, minY: -5, maxY: 40 },
  ...extra,
});

/** Runs a world for `seconds`, and returns everything it reported. */
function run(world: World, seconds: number): SimEvent[] {
  const events: SimEvent[] = [];
  const end = world.time + seconds;
  while (world.time < end) {
    world.step();
    if (world.events.length) {
      events.push(...world.events);
      world.events.length = 0;
    }
  }
  return events;
}

const strikes = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'strike' }> => e.type === 'strike');
const shot = (world: World, i = 0): Projectile => world.projectiles!.list[i];

describe('a boulder in flight', () => {
  it('follows the parabola to the last digit, whatever the number of steps a second and the instant it is let go', () => {
    // Let go between two steps, at 2400 as at 4800 steps a second.
    const attack = boulder(-3, 7, 9, 6.5, 0.3, 0.37123);
    for (const hz of [2400, 4800, 1000]) {
      const world = new World(emptyLevel([], { attacks: [attack] }), design([]), { hz });
      const p = shot(world);
      const at = { x: 0, y: 0 };
      let checked = 0;
      while (world.time < SETTLE_TIME + 0.37123 + 2.5) {
        world.step();
        if (!p.thrown) continue;
        flightAt(attack, g, world.time - p.releaseTime, at);
        expect(Math.abs(p.x - at.x)).toBeLessThan(1e-9);
        expect(Math.abs(p.y - at.y)).toBeLessThan(1e-9);
        checked++;
      }
      expect(checked).toBeGreaterThan(2000);
    }
  });

  it('is not thrown before its time, and is reported when it is', () => {
    const world = new World(emptyLevel([], { attacks: [boulder(0, 5, 4, 3, 0.3, 1.5)] }), design([]));
    const p = shot(world);
    const before = run(world, SETTLE_TIME + 1.49);
    expect(p.thrown).toBe(false);
    expect([p.x, p.y]).toEqual([0, 5]);
    expect(before.filter((e) => e.type === 'launch').length).toBe(0);
    const after = run(world, 0.02).filter((e) => e.type === 'launch');
    expect(p.thrown).toBe(true);
    expect(after.length).toBe(1);
    expect(after[0].t).toBeCloseTo(SETTLE_TIME + 1.5, 3);
  });

  it('comes down where the textbook says: as far as v²·sin(2θ)/g on level ground', () => {
    const speed = 15;
    for (const degrees of [30, 45, 60]) {
      const angle = (degrees * Math.PI) / 180;
      const r = 0.3;
      // Thrown from ground level (its centre one radius up), it comes back to that height at the textbook range.
      const attack = boulder(0, r, speed * Math.cos(angle), speed * Math.sin(angle), r);
      const world = new World(flat({ attacks: [attack] }), design([]));
      const hit = strikes(run(world, SETTLE_TIME + 4))[0];
      expect(hit.on).toBe('ground');
      expect(hit.x / ((speed * speed * Math.sin(2 * angle)) / g)).toBeCloseTo(1, 2);
      // It lands at the speed it was thrown with: what it meets is the vertical part of it.
      expect(hit.speed / (speed * Math.sin(angle))).toBeCloseTo(1, 2);
    }
  });

  it('falls more slowly on the Moon, along the parabola of the Moon', () => {
    const attack = boulder(0, 10, 3, 0);
    const world = new World(flat({ gravity: 1.62, attacks: [attack] }), design([]));
    const hit = strikes(run(world, SETTLE_TIME + 6))[0];
    const fall = Math.sqrt((2 * (10 - 0.3)) / 1.62);
    expect(hit.t - SETTLE_TIME).toBeCloseTo(fall, 2);
    expect(hit.x).toBeCloseTo(3 * fall, 1);
  });

  it('can be aimed: a throw worked out for a target and a time of flight arrives there then', () => {
    const from = { x: -12, y: 8 };
    const to = { x: 9, y: 2 };
    const v = aim(from, to, 2.2, g);
    const at = { x: 0, y: 0 };
    flightAt({ time: 0, ...from, ...v, mass: 100, radius: 0.25 }, g, 2.2, at);
    expect(at.x).toBeCloseTo(9, 9);
    expect(at.y).toBeCloseTo(2, 9);
  });
});

describe('a boulder against a piece of the bridge', () => {
  /** A bar floating free in empty space, far from any weight, and a boulder thrown at it. */
  const adrift = (conservative: boolean, u = 0.5, drift = 0) => {
    const level = emptyLevel([], { gravity: 0, attacks: [boulder(u * 2, 2, drift, -8, 0.3)] });
    const world = new World(level, design([member(0, 0, 2, 0, 'wood')]), { conservative });
    return { world, p: shot(world), a: world.nodeAt(0, 0), b: world.nodeAt(2, 0) };
  };
  const momentum = (world: World, p: Projectile) => {
    let px = p.mass * p.vx;
    let py = p.mass * p.vy;
    // About the origin.
    let spin = p.mass * (p.x * p.vy - p.y * p.vx) + p.inertia * p.w;
    for (let i = 0; i < world.nNodes; i++) {
      px += world.mass[i] * world.vx[i];
      py += world.mass[i] * world.vy[i];
      spin += world.mass[i] * (world.x[i] * world.vy[i] - world.y[i] * world.vx[i]);
    }
    return { px, py, spin };
  };
  const energy = (world: World, p: Projectile) => {
    let e = 0.5 * p.mass * (p.vx * p.vx + p.vy * p.vy) + 0.5 * p.inertia * p.w * p.w;
    for (let i = 0; i < world.nNodes; i++) e += 0.5 * world.mass[i] * (world.vx[i] ** 2 + world.vy[i] ** 2);
    for (let m = 0; m < world.nMembers; m++) {
      const ext = Math.hypot(world.x[world.mb[m]] - world.x[world.ma[m]], world.y[world.mb[m]] - world.y[world.ma[m]]) - world.mL0[m];
      e += 0.5 * world.mK[m] * ext * ext;
    }
    return e;
  };

  it('gives it exactly the momentum it loses, in a line and in rotation', () => {
    for (const conservative of [true, false]) {
      for (const u of [0.5, 0.2]) {
        // It comes in a little askew, and spinning: the blow has to account for that too.
        const { world, p } = adrift(conservative, u, 0.4);
        run(world, SETTLE_TIME + 0.05);
        const before = momentum(world, p);
        expect(before.py).toBeCloseTo(-p.mass * 8, 6);
        // Through the blow, to the instant the two part.
        const hits: SimEvent[] = [];
        while (!p.onBridge) hits.push(...run(world, world.dt));
        while (p.onBridge) world.step();
        const after = momentum(world, p);
        expect(strikes(hits)[0]).toMatchObject({ on: 'bridge', mat: 'wood' });
        // The boulder has been slowed by the bar, four times lighter than itself, which has gone off with what it lost.
        expect(p.vy).toBeGreaterThan(-7);
        expect(p.vy).toBeLessThan(-4);
        // To the last digit in empty space; to a ten-thousandth when the bar moves through air, which slows it a little.
        const scale = p.mass * 8;
        const digits = conservative ? 9 : 3;
        expect((after.px - before.px) / scale).toBeCloseTo(0, digits);
        expect((after.py - before.py) / scale).toBeCloseTo(0, digits);
        expect((after.spin - before.spin) / scale).toBeCloseTo(0, digits);
      }
    }
  });

  it('keeps all the energy of the blow when nothing is there to absorb it, and loses some of it otherwise', () => {
    const elastic = adrift(true);
    run(elastic.world, SETTLE_TIME + 0.05);
    const e0 = energy(elastic.world, elastic.p);
    run(elastic.world, 0.6);
    expect(energy(elastic.world, elastic.p) / e0).toBeCloseTo(1, 2);

    const real = adrift(false);
    run(real.world, SETTLE_TIME + 0.05);
    const e1 = energy(real.world, real.p);
    run(real.world, 0.6);
    expect(energy(real.world, real.p) / e1).toBeLessThan(0.9);
    expect(energy(real.world, real.p) / e1).toBeGreaterThan(0.2);
  });

  it('shares its blow between the two joints of the piece by the lever rule', () => {
    for (const u of [0.5, 0.25, 0.1]) {
      const { world, p, a, b } = adrift(false, u);
      run(world, SETTLE_TIME + 0.05);
      const start = p.mass * p.vy;
      // Just after the blow, before the bar has had time to turn.
      while (!p.onBridge) world.step();
      while (p.onBridge) world.step();
      const given = start - p.mass * p.vy;
      const toA = world.mass[a] * world.vy[a];
      const toB = world.mass[b] * world.vy[b];
      expect((toA + toB) / given).toBeCloseTo(1, 2);
      expect(toB / (toA + toB)).toBeCloseTo(u, 2);
    }
  });

  it('is stopped and thrown back in a fiftieth of a second by what does not move, whatever its mass', () => {
    // A piece of deck between two anchors: nothing gives.
    for (const radius of [0.2, 0.3, 0.4]) {
      const level = emptyLevel(
        [
          { x: 0, y: 0 },
          { x: 2, y: 0 },
        ],
        { gravity: 0, attacks: [boulder(1, 2, 0, -8, radius)] },
      );
      const world = new World(level, design([member(0, 0, 2, 0, 'road')]));
      const p = shot(world);
      while (!p.onBridge) world.step();
      const t0 = world.time;
      let deepest = 0;
      while (p.onBridge) {
        world.step();
        deepest = Math.max(deepest, radius - p.y);
      }
      // Half a period of the boulder on the spring of its contact, a little less with the damping.
      const half = Math.PI * Math.sqrt(BOULDER_DENT / g);
      expect(half).toBeCloseTo(0.02, 3);
      expect((world.time - t0) / half).toBeGreaterThan(0.7);
      expect((world.time - t0) / half).toBeLessThan(1);
      // It comes back at about a third of its speed, and never sinks into the piece by more than a few centimetres.
      expect(p.vy / 8).toBeGreaterThan(0.25);
      expect(p.vy / 8).toBeLessThan(0.45);
      expect(deepest).toBeLessThan(0.06);
      // The piece itself has felt nothing along its length: the anchors took the blow.
      expect(world.mPeak[0]).toBeLessThan(0.01);
    }
  });

  it('weighs on it, once at rest, exactly as a wheel does: its weight, shared by the lever rule', () => {
    const anchors = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    ];
    const bare = new World(emptyLevel(anchors), design([member(0, 0, 2, 0, 'road')]));
    bare.advance(3);
    for (const x of [1, 0.5, 1.6]) {
      const world = new World(emptyLevel(anchors, { attacks: [boulder(x, 0.32, 0, 0, 0.3)] }), design([member(0, 0, 2, 0, 'road')]));
      const p = shot(world);
      world.advance(SETTLE_TIME + 4);
      const weight = p.mass * g;
      expect(Math.abs(p.vx) + Math.abs(p.vy)).toBeLessThan(1e-3);
      expect(Math.abs(p.x - x)).toBeLessThan(0.01);
      const left = world.ry[world.nodeAt(0, 0)] - bare.ry[bare.nodeAt(0, 0)];
      const right = world.ry[world.nodeAt(2, 0)] - bare.ry[bare.nodeAt(2, 0)];
      expect((left + right) / weight).toBeCloseTo(1, 3);
      expect(right / weight).toBeCloseTo(p.x / 2, 3);
      // At rest it no longer threatens anyone.
      expect(p.live).toBe(false);
    }
  });

  it('rests on a bar, not in it', () => {
    const anchors = [
      { x: 0, y: 3 },
      { x: 2, y: 3 },
    ];
    const world = new World(emptyLevel(anchors, { attacks: [boulder(1, 3.6, 0, 0, 0.3)] }), design([member(0, 3, 2, 3, 'wood')]));
    world.advance(SETTLE_TIME + 3);
    // Its underside lies on the top of the bar, which is 20 cm thick.
    expect(shot(world).y - 0.3 - 3).toBeCloseTo(0.1, 2);
  });

  it('pushes back from the side it came from, even a boulder driven deep into a piece', () => {
    // A very fast boulder against a piece between two anchors: it goes in by more than a hand, and comes back out the way it came.
    const level = emptyLevel(
      [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
      ],
      { gravity: 0, attacks: [boulder(1, 3, 0, -60, 0.2)] },
    );
    const world = new World(level, design([member(0, 0, 2, 0, 'road')]));
    const p = shot(world);
    let lowest = Infinity;
    while (world.time < SETTLE_TIME + 1) {
      world.step();
      lowest = Math.min(lowest, p.y);
    }
    expect(lowest).toBeLessThan(0.2 - 0.12);
    expect(p.y).toBeGreaterThan(1);
    expect(p.vy).toBeGreaterThan(10);
  });
});

describe('what a blow does to a bridge', () => {
  /** A deck of 4 m whose middle joint stands on a wooden post, and a boulder dropped on that joint from `height`. */
  const propped = (radius: number, height: number, hz = 2400) => {
    const level = emptyLevel(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 2, y: -2 },
      ],
      { attacks: [boulder(2, height, 0, 0, radius)] },
    );
    const world = new World(level, design([member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road'), member(2, -2, 2, 0, 'wood')]), { hz });
    return world;
  };

  it('breaks a piece only when the blow takes the effort in it past its strength: no other rule', () => {
    // 57 kg from two metres: the post holds. 191 kg from eight: it is crushed.
    const light = propped(0.2, 2);
    run(light, SETTLE_TIME + 2);
    expect(light.breaks.length).toBe(0);
    expect(light.mPeak[2]).toBeGreaterThan(0.15);
    expect(light.mPeak[2]).toBeLessThan(1);

    const heavy = propped(0.3, 8);
    const events = run(heavy, SETTLE_TIME + 2.5);
    expect(heavy.breaks.length).toBeGreaterThan(0);
    const first = heavy.breaks[0];
    expect(first.source).toBe(2);
    expect(first.mode).toBe('compression');
    // It gave way to the blow, an instant after it, and the effort at that instant was its strength.
    expect(first.blow).toBe(true);
    const hit = strikes(events)[0];
    expect(first.t - hit.t).toBeGreaterThan(0);
    expect(first.t - hit.t).toBeLessThan(0.05);
    expect(Math.abs(first.force) / first.capacity).toBeGreaterThan(1);
    expect(Math.abs(first.force) / first.capacity).toBeLessThan(1.05);
  });

  it('is a force far greater than the weight of the boulder: the post feels tens of times that weight', () => {
    const world = propped(0.25, 5);
    const weight = boulderMass(0.25) * g;
    run(world, SETTLE_TIME + 3);
    expect(world.breaks.length).toBe(0);
    const peak = world.mPeak[2] * MATERIALS.wood.crushMax;
    expect(peak / weight).toBeGreaterThan(20);
    // Once the boulder lies on the deck, the post carries its weight and that of the deck, no more.
    const rest = -world.mForce[2];
    expect(rest).toBeLessThan(peak / 10);
  });

  it('is not said of a piece that breaks with no boulder near', () => {
    const level = emptyLevel([{ x: 0, y: 0 }], { attacks: [boulder(30, 5, 0, 0)] });
    const world = new World(level, design([member(0, 0, 0, -2, 'cable')]));
    world.extFy[world.nodeAt(0, -2)] = -1.05 * MATERIALS.cable.tensionMax;
    world.advance(3);
    expect(world.breaks.length).toBe(1);
    expect(world.breaks[0].blow).toBe(false);
  });

  it('tells the same story computed twice as finely', () => {
    const peaks = (hz: number) => {
      const world = propped(0.25, 5, hz);
      run(world, SETTLE_TIME + 3);
      return { breaks: world.breaks.length, post: world.mPeak[2], deck: world.mPeak[0], x: shot(world).x, y: shot(world).y };
    };
    const game = peaks(2400);
    const fine = peaks(4800);
    expect(fine.breaks).toBe(game.breaks);
    expect(Math.abs(fine.post - game.post)).toBeLessThan(0.01);
    expect(Math.abs(fine.deck - game.deck)).toBeLessThan(0.01);
    expect(Math.abs(fine.y - game.y)).toBeLessThan(0.01);
  });

  it('is the same blow every time', () => {
    const once = () => {
      const world = propped(0.25, 5);
      run(world, SETTLE_TIME + 3);
      return [shot(world).x, shot(world).y, shot(world).angle, world.mPeak[2]];
    };
    expect(once()).toEqual(once());
  });
});

describe('a boulder against a cable', () => {
  const anchors = [
    { x: 0, y: 6 },
    { x: 10, y: 6 },
  ];
  const single = (attack: Attack, options = {}) => new World(emptyLevel(anchors, { attacks: [attack] }), design([member(0, 6, 10, 6, 'cable')]), options);

  it('bends it: the cable is stretched by the detour, and pulls its two joints towards the boulder', () => {
    const world = single(boulder(5, 8, 0, 0, 0.2));
    const p = shot(world);
    const events = run(world, SETTLE_TIME + 6);
    const hit = strikes(events)[0];
    expect(hit.on).toBe('bridge');
    expect(hit.mat).toBe('cable');
    // It has come to rest in the hollow of the cable: its underside hangs below the line between the anchors.
    expect(Math.abs(p.vy)).toBeLessThan(0.01);
    expect(p.y - p.radius).toBeLessThan(6 - 0.05);
    expect(world.projectiles!.wrapped[0]).toBe(1);
    // The cable runs from each anchor to the boulder: its tension is T = P / (2·sin θ), θ being how far it dips.
    const path = { x1: 0, y1: 0, x2: 0, y2: 0, cx: 0, cy: 0, r: 0, from: 0, to: 0, ccw: true };
    expect(world.projectiles!.path(0, path)).toBe(true);
    const dip = Math.atan2(6 - path.y1, path.x1);
    expect(dip).toBeGreaterThan(0.01);
    expect(world.mForce[0] / ((p.mass * g) / (2 * Math.sin(dip)))).toBeCloseTo(1, 2);
    // Its length is that of the detour, and its tension the one any cable of that length has.
    const detour = Math.hypot(path.x1, 6 - path.y1) + Math.hypot(10 - path.x2, 6 - path.y2) + path.r * Math.abs(path.to - path.from);
    expect(world.mLen[0]).toBeCloseTo(detour, 6);
    expect(world.mForce[0] / (world.mK[0] * (detour - 10))).toBeCloseTo(1, 3);
    // The anchors hold the weight of the boulder between them (the cable itself weighs 30 kg).
    const held = world.ry[world.nodeAt(0, 6)] + world.ry[world.nodeAt(10, 6)];
    expect(held / ((p.mass + 30 + 12) * g)).toBeCloseTo(1, 2);
  });

  it('never pushes: a boulder thrown up at a slack cable goes through its slack first', () => {
    // A cable 10.2 m long hung between anchors 10 m apart: it has 20 cm to spare.
    const world = new World(
      emptyLevel(
        [
          { x: 0, y: 6 },
          { x: 10, y: 6 },
        ],
        { gravity: 0, attacks: [boulder(5, 3, 0, 4, 0.2)] },
      ),
      design([member(0, 6, 10, 6, 'cable')]),
    );
    world.mL0[0] = 10.2;
    const p = shot(world);
    let firstPull = NaN;
    while (world.time < SETTLE_TIME + 2) {
      world.step();
      if (Number.isNaN(firstPull) && world.mForce[0] > 1) firstPull = p.y;
    }
    // Nothing held it until the detour had taken up the slack: the cable, pushed up by the top of
    // the boulder, had then risen a metre above the line (two sides of 5.1 m over a base of 10 m).
    expect(firstPull + 0.2 + 0.035).toBeCloseTo(6 + Math.sqrt(5.1 * 5.1 - 25), 1);
    expect(world.breaks.length).toBe(0);
  });

  it('is sent back with all its energy by an ideal cable, and with less than half its speed by a real one', () => {
    const rebound = (conservative: boolean) => {
      const world = single(boulder(5, 8, 0, -9, 0.2), { conservative });
      const p = shot(world);
      while (!p.wraps && world.time < 5) world.step();
      const speed = Math.hypot(p.vx, p.vy);
      while (p.wraps && world.time < 5) world.step();
      return Math.hypot(p.vx, p.vy) / speed;
    };
    expect(rebound(true)).toBeCloseTo(1, 2);
    // A rope that has caught a boulder gives back about a quarter of what it took, its own damping aside.
    expect(rebound(false)).toBeGreaterThan(0.25);
    expect(rebound(false)).toBeLessThan(0.5);
  });

  it('holds at rest exactly what a cable of that length holds: the loss is only in the recoil', () => {
    const anchors = [
      { x: 0, y: 6 },
      { x: 10, y: 6 },
    ];
    const chain = design([member(0, 6, 3, 5, 'cable'), member(3, 5, 7, 5, 'cable'), member(7, 5, 10, 6, 'cable')]);
    const world = new World(emptyLevel(anchors, { attacks: [boulder(5, 7, 0, 0, 0.3)] }), chain);
    run(world, SETTLE_TIME + 14);
    const p = shot(world);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(0.02);
    // Every cable of the chain is marked as holding the boulder, and each pulls as hard as its stretch says.
    for (let m = 0; m < 3; m++) {
      expect(world.projectiles!.held[m]).toBe(1);
      const ext = Math.max(0, world.mLen[m] - world.mL0[m]);
      if (world.projectiles!.wrapped[m] === 0) expect(world.mForce[m]).toBeCloseTo(world.mK[m] * ext, -1);
      expect(world.mForce[m]).toBeGreaterThan(0.5 * p.mass * 9.81);
    }
    // The two end cables carry the boulder between them: what they pull down on their anchors
    // is its weight, and the chain's own.
    let carried = 0;
    for (let m = 0; m < 3; m++) {
      const a = world.ma[m];
      const b = world.mb[m];
      if (world.fixed[a]) carried += (world.mForce[m] * (world.y[a] - world.y[b])) / world.mLen[m];
      else if (world.fixed[b]) carried += (world.mForce[m] * (world.y[b] - world.y[a])) / world.mLen[m];
    }
    const chainWeight = MATERIALS.cable.density * (Math.hypot(3, 1) + 4 + Math.hypot(3, 1)) * 9.81;
    expect(carried).toBeGreaterThan(0.98 * (p.mass * 9.81 + chainWeight));
    expect(carried).toBeLessThan(1.02 * (p.mass * 9.81 + chainWeight));
  });

  it('snaps it when the detour asks more of it than its strength, and goes on', () => {
    const world = single(boulder(5, 12, 0, 0, 0.3));
    const p = shot(world);
    run(world, SETTLE_TIME + 4);
    expect(world.breaks.length).toBe(1);
    expect(world.breaks[0].mode).toBe('tension');
    expect(world.breaks[0].blow).toBe(true);
    expect(world.projectiles!.wrapped[0]).toBe(0);
    expect(p.y).toBeLessThan(0);
  });

  it('is caught by a net that gives way, where a single taut cable would have snapped', () => {
    // The same boulder, the same fall. A chain of four cables hanging between the same anchors gives way under it.
    const chain = design([member(0, 6, 2, 5, 'cable'), member(2, 5, 5, 4, 'cable'), member(5, 4, 8, 5, 'cable'), member(8, 5, 10, 6, 'cable')]);
    const world = new World(emptyLevel(anchors, { attacks: [boulder(5.4, 12, 0, 0, 0.3)] }), chain);
    const p = shot(world);
    run(world, SETTLE_TIME + 12);
    expect(world.breaks.length).toBe(0);
    expect(Math.max(...world.mPeak.subarray(0, 4))).toBeGreaterThan(0.5);
    // It lies in the net.
    expect(p.y).toBeGreaterThan(3);
    expect(p.y).toBeLessThan(5);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(0.3);
  });

  it('keeps the momentum of the two together', () => {
    // A cable between two free joints, each weighted by a wooden bar, adrift in empty space.
    const level = emptyLevel([], { gravity: 0, attacks: [boulder(2, 2, 0, -8, 0.3)] });
    const world = new World(level, design([member(0, 0, 4, 0, 'cable'), member(0, 0, -2, 0, 'wood'), member(4, 0, 6, 0, 'wood')]), { conservative: true });
    const p = shot(world);
    const total = () => {
      let px = p.mass * p.vx;
      let py = p.mass * p.vy;
      for (let i = 0; i < world.nNodes; i++) {
        px += world.mass[i] * world.vx[i];
        py += world.mass[i] * world.vy[i];
      }
      return { px, py };
    };
    run(world, SETTLE_TIME + 0.05);
    const before = total();
    run(world, 0.8);
    const after = total();
    expect(p.vy).toBeGreaterThan(-7);
    expect((after.py - before.py) / (p.mass * 8)).toBeCloseTo(0, 9);
    expect((after.px - before.px) / (p.mass * 8)).toBeCloseTo(0, 9);
  });
});

describe('a boulder on the ground', () => {
  it('bounces a little, rolls, and comes to rest', () => {
    const world = new World(flat({ attacks: [boulder(0, 5, 3, 0)] }), design([]));
    const p = shot(world);
    const hits = strikes(run(world, SETTLE_TIME + 8));
    expect(hits[0].on).toBe('ground');
    expect(hits[0].speed).toBeCloseTo(Math.sqrt(2 * g * 4.7), 1);
    // The second landing is far softer than the first: it keeps less than a third of its speed.
    expect(hits[1].speed / hits[0].speed).toBeLessThan(0.3);
    expect(hits[1].speed / hits[0].speed).toBeGreaterThan(0.08);
    // It has rolled on, and stopped.
    expect(p.x).toBeGreaterThan(3);
    expect(p.x).toBeLessThan(5);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(1e-3);
    expect(p.y - p.radius).toBeCloseTo(0, 2);
    expect(p.live).toBe(false);
  });

  it('rolls down a slope like a ball: 5/7 of what a sliding block would gain, less what its roughness takes', () => {
    // A slope of 40 %: steeper than the 25 % a rough block stops on.
    const slope = 0.4;
    const ramp: Vec2[] = [
      { x: -50, y: 15 },
      { x: 50, y: 15 - 100 * slope },
      { x: 50, y: -40 },
      { x: -50, y: -40 },
    ];
    const angle = Math.atan(slope);
    const r = 0.3;
    const start = { x: -40 + r * Math.sin(angle), y: 12 + r * Math.cos(angle) + 0.001 };
    const world = new World({ terrain: [ramp], anchors: [], vehicles: [], bounds: { minX: -50, maxX: 50, minY: -40, maxY: 20 }, attacks: [boulder(start.x, start.y, 0, 0, r)] }, design([]));
    const p = shot(world);
    world.advance(SETTLE_TIME + 1);
    const v1 = Math.hypot(p.vx, p.vy);
    world.advance(1);
    const v2 = Math.hypot(p.vx, p.vy);
    const expected = (5 / 7) * g * (Math.sin(angle) - 0.25 * Math.cos(angle));
    expect((v2 - v1) / expected).toBeCloseTo(1, 1);
    // It rolls without slipping.
    expect(Math.abs(p.w) * r).toBeCloseTo(v2, 1);
  });

  it('stays put on a gentle slope', () => {
    const ramp: Vec2[] = [
      { x: -50, y: 5 },
      { x: 50, y: -5 },
      { x: 50, y: -40 },
      { x: -50, y: -40 },
    ];
    const world = new World({ terrain: [ramp], anchors: [], vehicles: [], bounds: { minX: -50, maxX: 50, minY: -40, maxY: 20 }, attacks: [boulder(0, 0.35, 0, 0)] }, design([]));
    world.advance(SETTLE_TIME + 4);
    expect(Math.abs(shot(world).x)).toBeLessThan(0.05);
  });
});

describe('a boulder in the water', () => {
  const pond = (attack: Attack): LevelSim => ({
    terrain: [
      [
        { x: -100, y: -12 },
        { x: 100, y: -12 },
        { x: 100, y: -20 },
        { x: -100, y: -20 },
      ],
    ],
    anchors: [],
    vehicles: [],
    bounds: { minX: -100, maxX: 100, minY: -20, maxY: 40 },
    water: { level: 0 },
    attacks: [attack],
  });

  it('is slowed at once, then sinks at the speed where the drag of the water balances what is left of its weight', () => {
    const world = new World(pond(boulder(0, 6, 2, 0)), design([]));
    const p = shot(world);
    while (p.submerged < 0.999 && world.time < 10) world.step();
    // It met the water at 10.5 m/s, and has stopped gaining speed.
    expect(-p.vy).toBeLessThan(10.5);
    expect(-p.vy).toBeGreaterThan(8);
    world.advance(1.5);
    // Archimedes: under water it weighs its weight less that of the water it displaces.
    const light = p.mass * g * (1 - RHO_WATER / ROCK_DENSITY);
    const terminal = Math.sqrt(light / (0.5 * RHO_WATER * 0.5 * Math.PI * 0.3 * 0.3));
    expect(-p.vy / terminal).toBeCloseTo(1, 1);
    expect(Math.abs(p.vx)).toBeLessThan(0.2);
    expect(p.live).toBe(false);
    // And it ends on the bed.
    world.advance(6);
    expect(p.y - p.radius).toBeCloseTo(-12, 1);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(0.01);
  });
});

describe('a boulder against a vehicle', () => {
  /** A car driven off a cliff. */
  const cliff = (attacks: Attack[] = []) =>
    new World(gapLevel(60, 80, { vehicles: [{ type: 'car', x: -12, goalX: 200, speed: 12 }], failY: -200, attacks }), design([]));
  const centre = (world: World) => {
    const v = world.vehicles[0];
    const p = shot(world);
    const total = vehicleMass(v.spec) + p.mass;
    let x = v.spec.mass * v.x + p.mass * p.x;
    let y = v.spec.mass * v.y + p.mass * p.y;
    for (let i = 0; i < v.n; i++) {
      x += v.spec.wheelMass * v.wx[i];
      y += v.spec.wheelMass * v.wy[i];
    }
    return { x: x / total, y: y / total };
  };

  it('pushes it for real: the two together go on along one parabola through the blow', () => {
    // A first run, with no boulder, tells where the car is in the air 0.45 s after it has left the cliff.
    const alone = cliff();
    while (Math.min(...alone.vehicles[0].wx) < 0.5) alone.step();
    const left = alone.time;
    alone.advance(0.45);
    const car = alone.vehicles[0];
    // The boulder is thrown to be there at that instant, coming from ahead of the car and from above.
    const from = { x: car.x + 5, y: car.y + 2.5 };
    const to = { x: car.x + 1.2, y: car.y + 0.4 };
    const world = cliff([{ time: left + 0.45 - 0.5 - SETTLE_TIME, ...from, ...aim(from, to, 0.5, g), mass: boulderMass(0.3), radius: 0.3 }]);
    const v = world.vehicles[0];
    const p = shot(world);
    while (world.time < left + 0.25) world.step();
    expect(p.thrown).toBe(true);
    const h = 0.2;
    const p0 = centre(world);
    const speed = v.vx;
    const events = run(world, h);
    const p1 = centre(world);
    events.push(...run(world, h));
    const p2 = centre(world);
    // They have met during those four tenths of a second, hard enough to put the car out of action…
    const hit = strikes(events).find((e) => e.on === 'vehicle')!;
    expect(hit).toBeDefined();
    expect(hit.speed).toBeGreaterThan(STRIKE_FATAL);
    expect(world.failReason).toBe('struck');
    // … the car has been slowed by the blow and the boulder carried off with it…
    expect(v.vx).toBeLessThan(speed - 0.5);
    expect(p.vx).toBeGreaterThan(0);
    // … and their common centre of mass has fallen as if nothing had happened.
    expect((p0.y - 2 * p1.y + p2.y) / (h * h)).toBeCloseTo(-g, 1);
    expect((p0.x - 2 * p1.x + p2.x) / (h * h)).toBeCloseTo(0, 1);
  });

  const road = (attack: Attack, delay = 0): LevelSim => flat({ vehicles: [{ type: 'car', x: 0, goalX: 60, delay }], attacks: [attack] });

  it('puts it out of action when it strikes it hard, and that is what the test reports', () => {
    // Dropped from 6 m on the roof of a car that has not yet set off.
    const world = new World(road(boulder(0, 7, 0, 0), 30), design([]));
    const v = world.vehicles[0];
    const events = run(world, SETTLE_TIME + 3);
    const hit = strikes(events).find((e) => e.on === 'vehicle')!;
    expect(hit).toBeDefined();
    expect(hit.vehicle).toBe(0);
    expect(hit.speed).toBeGreaterThan(STRIKE_FATAL);
    expect(v.state).toBe('failed');
    expect(world.status).toBe('failed');
    expect(world.failReason).toBe('struck');
    expect(world.endTime).toBeCloseTo(hit.t, 2);
    expect(events.some((e) => e.type === 'fail' && e.reason === 'struck')).toBe(true);
    // The boulder has not gone through the car: it lies on its roof.
    expect(shot(world).y - 0.3).toBeGreaterThan(1.3);
    expect(shot(world).live).toBe(true);
  });

  it('spares it when it only touches it', () => {
    // Let go a hand above the roof: a knock of 1.4 m/s.
    const world = new World(road(boulder(0, 1.58 + 0.3 + 0.1, 0, 0), 30), design([]));
    run(world, SETTLE_TIME + 3);
    expect(world.vehicles[0].state).toBe('waiting');
    expect(world.status).toBe('running');
  });

  it('lets it pass once it has come to rest: a boulder by the side of the road stops no one', () => {
    // It lands well ahead of the car, which sets off afterwards.
    const world = new World(road(boulder(20, 3, 0, 0), 2.5), design([]));
    const p = shot(world);
    const events = run(world, SETTLE_TIME + 14);
    expect(p.live).toBe(false);
    expect(Math.abs(p.x - 20)).toBeLessThan(0.5);
    expect(strikes(events).filter((e) => e.on === 'vehicle').length).toBe(0);
    expect(world.status).toBe('success');
  });
});

describe('two boulders', () => {
  it('do not lie in the same place: the second rests against the first', () => {
    const world = new World(flat({ attacks: [boulder(0, 3, 0, 0), boulder(0.05, 3, 0, 0, 0.3, 3)] }), design([]));
    run(world, SETTLE_TIME + 10);
    const [a, b] = world.projectiles!.list;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.59);
    expect(a.y - a.radius).toBeCloseTo(0, 2);
    expect(b.y - b.radius).toBeCloseTo(0, 2);
  });
});

describe('what the player is shown before a test', () => {
  it('is where the boulder first touches in the test: the piece, the place and the instant', () => {
    // A deck on a wooden truss, with a trestle standing on it, and throws that end on the deck,
    // on a leg of the trestle, and on the ground of either bank.
    const level = gapLevel(8, 12);
    const members: DesignMember[] = [0, 2, 4, 6].map((x) => member(x, 0, x + 2, 0, 'road'));
    members.push(member(0, 0, 2, -2, 'wood'), member(2, -2, 2, 0, 'wood'), member(2, -2, 4, 0, 'wood'), member(4, 0, 6, -2, 'wood'), member(6, -2, 6, 0, 'wood'), member(6, -2, 8, 0, 'wood'), member(2, -2, 6, -2, 'wood'));
    members.push(member(2, 0, 4, 3, 'wood'), member(4, 3, 6, 0, 'wood'));
    const terrain = new Terrain(level.terrain);
    const from = { x: -15, y: 9 };
    const cases: { to: Vec2; seconds: number; on: 'bridge' | 'ground'; mat?: string }[] = [
      { to: { x: 1, y: 0 }, seconds: 2, on: 'bridge', mat: 'road' },
      { to: { x: 3, y: 1.5 }, seconds: 1.8, on: 'bridge', mat: 'wood' },
      { to: { x: -6, y: 0 }, seconds: 1.6, on: 'ground' },
      { to: { x: 12, y: 0 }, seconds: 2.4, on: 'ground' },
    ];
    for (const c of cases) {
      const attack: Attack = { time: 0.5, ...from, ...aim(from, c.to, c.seconds, g), mass: boulderMass(0.25), radius: 0.25 };
      const shown = firstHit(attack, g, terrain, members, undefined);
      expect(shown.on).toBe(c.on);
      if (c.mat) expect(members[shown.member].mat).toBe(c.mat);
      const world = new World({ ...level, attacks: [attack] }, design(members));
      const hit = strikes(run(world, SETTLE_TIME + 0.5 + 4))[0];
      expect(hit.on).toBe(c.on);
      if (c.mat) expect(hit.mat).toBe(c.mat);
      // The bridge has sagged a little under its own weight since the plan was drawn: a few centimetres, a few thousandths of a second.
      expect(Math.hypot(hit.x - shown.px, hit.y - shown.py)).toBeLessThan(0.08);
      expect(Math.abs(hit.t - (SETTLE_TIME + 0.5 + shown.flight))).toBeLessThan(0.01);
    }
  });

  it('ends on the water where there is some, and nowhere when the boulder leaves the site', () => {
    const terrain = new Terrain([]);
    const wet = firstHit(boulder(0, 5, 2, 0), g, terrain, [], { level: -1 });
    expect(wet.on).toBe('water');
    expect(wet.py).toBe(-1);
    expect(wet.flight).toBeCloseTo(Math.sqrt((2 * (5 - 0.3 + 1)) / g), 3);
    expect(firstHit(boulder(0, 5, 2, 0), g, terrain, [], undefined, 5).on).toBeNull();
  });
});
