import { describe, expect, it } from 'vitest';
import { ground, points, viewBox, type LevelDef } from '../src/data/level-types';
import { EditorModel } from '../src/game/editor';
import { Blueprint, splitLine } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { Terrain } from '../src/sim/terrain';
import type { Design, LevelSim } from '../src/sim/types';
import { COUPLER_GAP, VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World } from '../src/sim/world';

const length = (m: { x1: number; y1: number; x2: number; y2: number }) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);

describe('a deck that climbs', () => {
  it('runs straight from joint to joint whatever its slope, in equal pieces two metres apart on the ground', () => {
    const parts = splitLine('road', 0, 0, 24, 3)!;
    expect(parts.length).toBe(12);
    parts.forEach((p, i) => {
      expect([p.x1, p.y1, p.x2, p.y2]).toEqual([2 * i, 0.25 * i, 2 * i + 2, 0.25 * i + 0.25]);
      expect(length(p)).toBeLessThanOrEqual(MATERIALS.road.maxLength);
    });
    // A direction with no even count of metres across: equal pieces all the same, as few as the material allows.
    const odd = splitLine('road', 0, 0, 7, 3)!;
    expect(odd.length).toBe(4);
    for (const p of odd) expect(length(p)).toBeCloseTo(Math.hypot(7, 3) / 4, 3);
    expect([odd[0].x1, odd[0].y1, odd[3].x2, odd[3].y2]).toEqual([0, 0, 7, 3]);
    // Each piece ends where the next begins, to the last digit: the same joint has one name.
    for (let i = 1; i < odd.length; i++) expect([odd[i].x1, odd[i].y1]).toEqual([odd[i - 1].x2, odd[i - 1].y2]);
  });

  it('changes nothing to what the grid already allowed', () => {
    expect(splitLine('road', 0, 0, 8, 0)!.map((p) => [p.x1, p.x2])).toEqual([
      [0, 2],
      [2, 4],
      [4, 6],
      [6, 8],
    ]);
    // One in two: the grid has a step for it, and the pieces keep their joints on it.
    expect(splitLine('road', 0, 1, 4, 3)).toEqual([
      { x1: 0, y1: 1, x2: 2, y2: 2, mat: 'road' },
      { x1: 2, y1: 2, x2: 4, y2: 3, mat: 'road' },
    ]);
    // Bars and cables gain nothing: what was too long still is.
    expect(splitLine('wood', 0, 0, 8, 1)).toBeNull();
    expect(splitLine('steel', 0, 0, 11, 1)).toBeNull();
    expect(splitLine('wood', 0, 0, 6, 0)!.length).toBe(2);
  });

  it('gives its joints to the bars: a bar may start from one, if it is short enough', () => {
    expect(splitLine('wood', 2, 0.25, 2, -2)).toEqual([{ x1: 2, y1: 0.25, x2: 2, y2: -2, mat: 'wood' }]);
    expect(splitLine('steel', 4, 0.5, 6, -3)!.length).toBe(1);
    // Too long, and no grid point to cut it at: it cannot be built in one stroke.
    expect(splitLine('wood', 2, 0.25, 9, -2)).toBeNull();
  });

  const site: LevelDef = {
    id: 'climb',
    world: 1,
    name: 'Climb',
    concept: '',
    brief: '',
    terrain: [ground([-20, 0], [0, 0], [0, -6], [1, -12], [15, -12], [16, -6], [16, 2], [40, 2])],
    anchors: points([0, 0], [16, 2], [0, -4], [16, -4]),
    vehicles: [{ type: 'van', x: -6, goalX: 24 }],
    bounds: { minX: -80, maxX: 120, minY: -40, maxY: 40 },
    view: viewBox(-8, 26, -6, 8),
    materials: ['road', 'wood', 'steel'],
    budget: 50000,
    expertBudget: 50000,
    hints: ['', '', ''],
    solution: { members: [], floats: [] },
    theme: 'meadow',
    weather: 'clear',
  };

  /** A deck from the low bank to the high one, on steel posts and diagonals down to a chord between the low anchors. */
  function climbing(): Design {
    const b = new Blueprint(site.anchors).road(0, 0, 16, 2);
    for (let x = 2; x < 16; x += 2) b.steel([x, x / 8], [x, -2]);
    b.steel([0, -4], [2, -2], [4, -2], [6, -2], [8, -2], [10, -2], [12, -2], [14, -2], [16, -4]);
    for (let x = 0; x < 16; x += 4) b.steel([x, x / 8], [x + 2, -2], [x + 4, (x + 4) / 8]);
    return b.build();
  }

  it('can be drawn, built upon, erased and drawn again in the editor', () => {
    const editor = new EditorModel(site);
    const plan = editor.plan('road', 0, 0, 16, 2);
    expect(plan.ok).toBe(true);
    expect(plan.parts.length).toBe(8);
    editor.commit([plan]);
    expect(editor.members.length).toBe(8);
    // Its joints are joints like any other: found under the finger, and a post can stand under one.
    expect(editor.nodeNear(6.1, 0.8, 0.5)).toEqual({ x: 6, y: 0.75 });
    const post = editor.plan('steel', 6, 0.75, 6, -2);
    expect(post.ok).toBe(true);
    editor.commit([post]);
    expect(editor.members.length).toBe(9);
    // Drawing the same deck again builds nothing new.
    expect(editor.plan('road', 0, 0, 16, 2)).toMatchObject({ ok: false, issue: 'exists' });
    // One piece erased, the others stay where they are; undo brings it back.
    editor.beginStroke();
    editor.eraseMember(editor.memberNear(7, 0.875, 0.4));
    expect(editor.members.length).toBe(8);
    expect(editor.undo()).toBe(true);
    expect(editor.members.length).toBe(9);
    // A whole bridge on a slope goes through the editor member by member, as a saved design does.
    const bridge = climbing();
    const again = new EditorModel(site);
    for (const m of bridge.members) {
      const one = again.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
      expect(one.ok, `${m.mat} ${m.x1},${m.y1} → ${m.x2},${m.y2}: ${one.issue}`).toBe(true);
      again.commit([one]);
    }
    expect(again.members.length).toBe(bridge.members.length);
  });

  it('is climbed by a van, which weighs on it as statics says: its whole weight, and a push back down the slope', () => {
    const world = new World(site, climbing());
    const van = world.vehicles[0];
    const weight = vehicleMass(van.spec) * GRAVITY;
    let onSlope = 0;
    let load = 0;
    let highest = 0;
    while (world.status === 'running' && world.time < 30) {
      world.step();
      highest = Math.max(highest, van.y);
      // Well on the bridge, at its cruising speed: the wheels carry the weight, no more, no less.
      if (van.x > 5 && van.x < 11 && world.steps % 24 === 0) {
        onSlope++;
        load += van.wLoad[0] + van.wLoad[1];
        expect(Math.atan2(Math.sin(van.angle), Math.cos(van.angle))).toBeCloseTo(Math.atan2(2, 16), 1);
      }
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(onSlope).toBeGreaterThan(50);
    // The ground reaction is measured across the deck: the weight times the cosine of the slope.
    expect(load / onSlope / weight).toBeGreaterThan(0.96);
    expect(load / onSlope / weight).toBeLessThan(1.02);
    // It ends two metres higher than it started.
    expect(highest - (van.spec.wheelRadius - van.spec.axleY)).toBeGreaterThan(1.9);
  });
});

describe('a site on several floors', () => {
  // A street, and a platform five metres above it on the left.
  const terrain = new Terrain([
    ground([-40, 0], [40, 0]),
    points([-40, 6], [0, 6], [0, 5], [-40, 5]),
  ]);

  it('knows which floor is meant: the nearest one, and never the underside of a platform', () => {
    expect(terrain.groundY(-10)).toBe(6);
    expect(terrain.groundNear(-10, 0)).toBe(0);
    expect(terrain.groundNear(-10, 2.9)).toBe(0);
    expect(terrain.groundNear(-10, 4.9)).toBe(6);
    expect(terrain.groundNear(-10, 7)).toBe(6);
    expect(terrain.groundNear(10, 7)).toBe(0);
  });

  it('starts each vehicle on its own floor, and each falls from its own road', () => {
    const level: LevelSim = {
      terrain: terrain.polys,
      anchors: [],
      vehicles: [
        { type: 'car', x: -10, y: 0, goalX: 20 },
        { type: 'van', x: -10, y: 6, goalX: -2 },
      ],
      bounds: { minX: -80, maxX: 80, minY: -40, maxY: 40 },
    };
    const world = new World(level, { members: [], floats: [] });
    const [car, van] = world.vehicles;
    expect(car.y).toBeCloseTo(car.spec.wheelRadius - car.spec.axleY, 6);
    expect(van.y).toBeCloseTo(6 + van.spec.wheelRadius - van.spec.axleY, 6);
    expect(car.failY).toBe(-4.5);
    expect(van.failY).toBe(1.5);
    // They drive one above the other without minding each other.
    world.advance(4);
    expect(car.x).toBeGreaterThan(-4);
    expect(van.x).toBeGreaterThan(-6);
    expect(world.bumps).toBe(0);
  });
});

describe('a metro train', () => {
  const flat: LevelSim = {
    terrain: [ground([-60, 0], [80, 0])],
    anchors: [],
    vehicles: [{ type: 'metro', x: -6, goalX: 30, cars: 3 }],
    bounds: { minX: -200, maxX: 200, minY: -40, maxY: 40 },
  };
  const spec = VEHICLE_SPECS.metro;
  const pitch = spec.length + COUPLER_GAP;

  /** Distance between the coupler of a car and that of the car ahead of it. */
  const coupler = (world: World, k: number) => {
    const b = world.vehicles[k];
    const a = b.ahead!;
    const h = spec.bodyBottom + 0.35;
    const half = spec.length / 2;
    const end = (v: typeof a, side: number) => [v.x + Math.cos(v.angle) * side * half - Math.sin(v.angle) * h, v.y + Math.sin(v.angle) * side * half + Math.cos(v.angle) * h];
    const [ax, ay] = end(a, -a.dir);
    const [bx, by] = end(b, b.dir);
    return Math.hypot(ax - bx, ay - by);
  };

  it('is so many cars, each a vehicle, one behind the other', () => {
    const world = new World(flat, { members: [], floats: [] });
    expect(world.vehicles.length).toBe(3);
    expect(world.vehicles.map((v) => v.x)).toEqual([-6, -6 - pitch, -6 - 2 * pitch]);
    expect(world.vehicles.map((v) => v.ahead)).toEqual([null, world.vehicles[0], world.vehicles[1]]);
    expect(new Set(world.vehicles.map((v) => v.train)).size).toBe(1);
    // A lone vehicle belongs to no train.
    const lone = new World({ ...flat, vehicles: [{ type: 'bus', x: -6, goalX: 30 }] }, { members: [], floats: [] });
    expect(lone.vehicles[0].train).toBe(-1);
  });

  it('runs as one: the couplers hold to the centimetre, from the start to the stop', () => {
    for (const hz of [2400, 4800]) {
      const world = new World(flat, { members: [], floats: [] }, { hz });
      let off = 0;
      let apart = 0;
      while (world.status === 'running' && world.time < 40) {
        world.step();
        if (world.steps % 48) continue;
        for (const k of [1, 2]) {
          off = Math.max(off, Math.abs(coupler(world, k) - COUPLER_GAP));
          apart = Math.max(apart, Math.abs(world.vehicles[k].vx - world.vehicles[k - 1].vx));
        }
      }
      expect(world.status).toBe('success');
      expect(off).toBeLessThan(0.01);
      expect(apart).toBeLessThan(0.1);
      expect(world.bumps).toBe(0);
      // Let it pull over: it stops as it ran, the last car past the line.
      world.advance(6);
      const [lead, middle, last] = world.vehicles;
      expect(Math.abs(lead.vx)).toBeLessThan(0.05);
      expect(last.x).toBeGreaterThan(30);
      expect(lead.x - middle.x).toBeCloseTo(pitch, 1);
      expect(middle.x - last.x).toBeCloseTo(pitch, 1);
    }
  });

  it('carries nothing in its couplers at a steady speed on the flat, and holds a car that goes over an edge', () => {
    const world = new World(flat, { members: [], floats: [] });
    world.advance(8);
    for (const k of [1, 2]) expect(Math.abs(coupler(world, k) - COUPLER_GAP)).toBeLessThan(0.002);
    // The same train driven off a cliff: the first car over the edge hangs from the second, which it drags after it.
    const cliff: LevelSim = { ...flat, terrain: [ground([-60, 0], [0, 0], [0, -30], [80, -30])], vehicles: [{ type: 'metro', x: -7, goalX: 60, cars: 3 }] };
    const fall = new World(cliff, { members: [], floats: [] });
    let stretched = 0;
    while (fall.status === 'running' && fall.time < 20) {
      fall.step();
      if (fall.steps % 24 === 0) stretched = Math.max(stretched, coupler(fall, 1) - COUPLER_GAP);
    }
    expect(fall.status).toBe('failed');
    // A coupler gives by three centimetres under a car's weight: it stretched under the jolt, and did not let go.
    expect(stretched).toBeGreaterThan(0.03);
    expect(stretched).toBeLessThan(0.6);
  });

  it('loads a bridge with all its cars at once: three times one car, once they are all on it', () => {
    // A deck forty metres long with a support under every joint: what the supports carry is what stands on it.
    const span = 40;
    const anchors = points(...Array.from({ length: span / 2 + 1 }, (_, i): [number, number] => [2 * i, 0]));
    const level = (cars: number): LevelSim => ({
      terrain: [ground([-60, 0], [0, 0], [0, -8], [span, -8], [span, 0], [120, 0])],
      anchors,
      vehicles: [{ type: 'metro', x: -7, goalX: span + 8, cars }],
      bounds: { minX: -200, maxX: 200, minY: -40, maxY: 40 },
    });
    const bridge = new Blueprint(anchors).road(0, 0, span, 0).build();
    const carried = (world: World) => {
      let sum = 0;
      for (let i = 0; i < world.nNodes; i++) if (world.fixed[i]) sum += world.ry[i];
      return sum;
    };
    /** The most the supports carried beyond the bridge's own weight. */
    const most = (cars: number) => {
      const world = new World(level(cars), bridge);
      world.advance(1.2);
      const own = carried(world);
      let peak = 0;
      while (world.status === 'running' && world.time < 40) {
        world.advance(0.05);
        peak = Math.max(peak, carried(world) - own);
      }
      expect(world.status).toBe('success');
      expect(world.breaks.length).toBe(0);
      return peak;
    };
    const car = vehicleMass(spec) * GRAVITY;
    const one = most(1);
    const three = most(3);
    expect(one / car).toBeGreaterThan(0.97);
    expect(one / car).toBeLessThan(1.1);
    expect(three / car).toBeGreaterThan(2.9);
    expect(three / car).toBeLessThan(3.2);
  });
});
