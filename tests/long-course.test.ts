import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { deckOnTruss, trussPoint } from '../src/data/trusses';
import { Scenery } from '../src/game/scenery';
import { THEMES } from '../src/game/themes';
import { weatherLook } from '../src/game/weather-look';
import { Blueprint, memberLength } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World, courseHeight } from '../src/sim/world';

// Courses of a hundred metres, simulated from end to end: a second of computing each, a minute on a busy machine.
// What drives a course has a test for each course, so that no test grows with the number of worlds.
vi.setConfig({ testTimeout: 240000 });

const ridge = LEVELS.find((l) => l.id === 'la-route-des-cretes')!;
/** Levels whose road climbs and comes down over several gaps. */
const long = LEVELS.filter((l) => l.course);
/** The same, each with its name: one test for each course. */
const each = long.map((level): [string, LevelDef] => [level.id, level]);
/** The deck of a level's reference bridge, and of the bridge that stands on the site already, where there is one. */
const deckOf = (level: LevelDef) => [...(level.preset ?? []), ...level.solution.members].filter((m) => m.mat === 'road');
/** Is the course in the air at this abscissa: over a gap the level says is flown across, not bridged? */
const flown = (level: LevelDef, x: number) => (level.flights ?? []).some(([from, to]) => x > from && x < to);

describe('a deck on a truss', () => {
  it('cuts a sloping deck every two metres and hangs the points of its V’s on the grid, about two metres under the road', () => {
    for (const [x1, y1, x2, y2] of [
      [0, 0, 16, 4],
      [56, 7, 72, 3],
      [80, 1, 94, 1],
      [0, 0, 24, 3],
      [10, 5, 30, -5],
    ]) {
      const b = new Blueprint([
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ]);
      deckOnTruss(b, x1, y1, x2, y2, { web: () => 'steel', chord: 'steel' });
      const design = b.build();
      const n = (x2 - x1) / 2;
      const deck = design.members.filter((m) => m.mat === 'road');
      expect(deck.length).toBe(n);
      // Two members for each V, and a chord between each point and the next.
      expect(design.members.length).toBe(n + 2 * n + (n - 1));
      for (let k = 0; k < n; k++) {
        const [px, py] = trussPoint(x1, y1, x2, y2, k);
        expect(Number.isInteger(px) && Number.isInteger(py)).toBe(true);
        const road = y1 + ((y2 - y1) * (px - x1)) / (x2 - x1);
        expect(road - py).toBeGreaterThanOrEqual(1.5);
        expect(road - py).toBeLessThanOrEqual(2.5);
      }
      // Nothing longer than a bar of wood can be: the same truss can be built in either material.
      for (const m of design.members) if (m.mat !== 'road') expect(memberLength(m)).toBeLessThanOrEqual(4.01);
    }
  });

  it('refuses a deck that does not run left to right over an even number of metres', () => {
    expect(() => deckOnTruss(new Blueprint([]), 0, 0, 7, 0, { web: () => 'wood', chord: 'wood' })).toThrow();
    expect(() => deckOnTruss(new Blueprint([]), 8, 0, 0, 0, { web: () => 'wood', chord: 'wood' })).toThrow();
  });
});

describe('the height of a course', () => {
  const course: [number, number][] = [
    [0, 0],
    [16, 4],
    [28, 7],
    [48, 7],
  ];
  it('is the line through its points, and level beyond its ends', () => {
    expect(courseHeight(course, -30)).toBe(0);
    expect(courseHeight(course, 0)).toBe(0);
    expect(courseHeight(course, 8)).toBeCloseTo(2, 12);
    expect(courseHeight(course, 16)).toBeCloseTo(4, 12);
    expect(courseHeight(course, 22)).toBeCloseTo(5.5, 12);
    expect(courseHeight(course, 40)).toBe(7);
    expect(courseHeight(course, 400)).toBe(7);
  });
});

describe('every long course', () => {
  it('there is at least one; each runs over fifty metres of road, but for the small works of the first world, which run over twenty', () => {
    expect(long.length).toBeGreaterThan(0);
    // A course is the road of a level that has relief. It was first that of the long levels, fifty metres and
    // more from the first joint of deck to the last. The valley has small ones too: a road that dips to a
    // river and climbs out, another that climbs to a quarry, with one bridge of twenty metres or so.
    const small = LEVELS.filter((l) => l.course && l.world === LEVELS[0].world && l !== LEVELS.filter((q) => q.world === LEVELS[0].world).at(-1));
    for (const level of long) {
      const deck = deckOf(level);
      const from = Math.min(...deck.flatMap((m) => [m.x1, m.x2]));
      const to = Math.max(...deck.flatMap((m) => [m.x1, m.x2]));
      expect(to - from, level.id).toBeGreaterThanOrEqual(small.includes(level) ? 20 : 50);
    }
  });

  it.each(each)('%s declares a road that its ground and its bridges really follow', (_id, level) => {
    const course = level.course!;
    const world = new World(level, level.solution);
    // Every piece of deck of the reference bridge lies on the course.
    for (const m of deckOf(level)) {
      expect(Math.abs(m.y1 - courseHeight(course, m.x1)), `deck at ${m.x1}`).toBeLessThan(0.01);
      expect(Math.abs(m.y2 - courseHeight(course, m.x2)), `deck at ${m.x2}`).toBeLessThan(0.01);
    }
    // Between two bridges, the ground is the road: within a hand of the course wherever no deck is,
    // but for the gaps that are flown across.
    const decked = (x: number) => deckOf(level).some((m) => x > Math.min(m.x1, m.x2) - 0.01 && x < Math.max(m.x1, m.x2) + 0.01);
    const first = level.vehicles[0];
    for (let x = first.x; x <= first.goalX; x += 0.5) {
      if (decked(x) || flown(level, x)) continue;
      const road = courseHeight(course, x);
      expect(Math.abs(world.terrain.groundNear(x, road) - road), `ground at ${x}`).toBeLessThan(0.1);
    }
    // And what a level says is flown across is a gap indeed: neither ground nor deck along the course there.
    for (const [from, to] of level.flights ?? []) {
      expect(to - from, `flight from ${from}`).toBeGreaterThan(1);
      for (let x = from + 0.5; x <= to - 0.5; x += 0.5) {
        const road = courseHeight(course, x);
        expect(decked(x), `deck in the flight at ${x}`).toBe(false);
        expect(Math.abs(world.terrain.groundNear(x, road) - road), `ground in the flight at ${x}`).toBeGreaterThan(0.5);
      }
    }
  });

  it('is never steeper than one in three where an engine has to drive, on the ground or on a bridge', () => {
    // The rule is about grip: an engine-driven vehicle climbs and holds the road at 33 % in any weather. It says
    // nothing of a vehicle that coasts (a tub needs no grip to run down an incline, nor has it any way to climb
    // but its speed), nor of the line of a course across a gap that is flown over. So it is asked of every course
    // an engine-driven vehicle follows, but for its flights; a level whose vehicles all coast is free of it.
    let asked = 0;
    for (const level of long) {
      const driven = level.vehicles.filter((v) => VEHICLE_SPECS[v.type].coasts === undefined);
      for (const course of new Set(driven.map((v) => v.course ?? level.course!))) {
        asked++;
        for (let i = 1; i < course.length; i++) {
          const [x1, y1] = course[i - 1];
          const [x2, y2] = course[i];
          if (flown(level, (x1 + x2) / 2)) continue;
          // Heights are given to the millimetre: a line at exactly one in three, cut every metre, shows 0.334 on one metre in three.
          expect(Math.abs(y2 - y1) / (x2 - x1), `${level.id} from ${x1} to ${x2}`).toBeLessThanOrEqual(1 / 3 + 0.0011 / (x2 - x1));
        }
      }
    }
    expect(asked).toBeGreaterThan(0);
  });

  it.each(each)('%s judges a fall against the road where the vehicle is, not against where it set off from', (_id, level) => {
    const world = new World(level, level.solution);
    const lead = world.vehicles[0];
    expect(lead.onCourse).toBe(true);
    const start = lead.y;
    let highest = -Infinity;
    let lowest = Infinity;
    while (world.status === 'running' && world.time < 120) {
      world.advance(0.05);
      highest = Math.max(highest, lead.y);
      lowest = Math.min(lowest, lead.y);
      // The height under which it would count as fallen follows the road under it, to within what it
      // has driven since the engine last looked (every 16 steps): next to nothing at 20 km/h, up to a
      // hand at the speed of a tub coming down an incline.
      const driven = Math.hypot(lead.vx, lead.vy) * 16 * world.dt;
      expect(Math.abs(lead.failY - (courseHeight(level.course!, lead.x) - 4.5))).toBeLessThan(0.05 + driven);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    // It has been well above or well below where it set off from, and nobody called that a fall.
    expect(Math.max(highest - start, start - lowest)).toBeGreaterThan(1.5);
  });
});

describe('a course of its own', () => {
  it('judges a vehicle against the road it was given, where the level declares none', () => {
    // The ridge road with no course of its own; the coach carries it instead. A second vehicle, given
    // nothing, is judged the old way: it has fallen once lower than where it set off from and stuck.
    const coach = { ...ridge.vehicles[0], course: ridge.course };
    const level: LevelDef = { ...ridge, course: undefined, vehicles: [coach] };
    const world = new World(level, ridge.solution);
    const v = world.vehicles[0];
    expect(v.onCourse).toBe(true);
    expect(v.course).toBe(ridge.course);
    while (world.status === 'running' && world.time < 120) world.advance(0.05);
    expect(world.status).toBe('success');
    const plain = new World({ ...ridge, course: undefined }, ridge.solution);
    expect(plain.vehicles[0].onCourse).toBe(false);
    expect(plain.vehicles[0].course).toBeNull();
  });
});

describe('the ridge road', () => {
  /** The reference bridge without the pieces that lie between two abscissas. */
  const without = (from: number, to: number): Design => ({ members: ridge.solution.members.filter((m) => Math.max(m.x1, m.x2) <= from || Math.min(m.x1, m.x2) >= to), floats: [] });

  it('is ninety-four metres of road over four gaps: up seven metres, then down six', () => {
    const deck = ridge.solution.members.filter((m) => m.mat === 'road');
    const spans = [
      [0, 16],
      [28, 48],
      [56, 72],
      [80, 94],
    ];
    for (const [a, b] of spans) expect(deck.filter((m) => Math.min(m.x1, m.x2) >= a && Math.max(m.x1, m.x2) <= b).length).toBe((b - a) / 2);
    expect(deck.length).toBe(33);
    const heights = ridge.course!.map(([, y]) => y);
    expect(Math.max(...heights) - heights[0]).toBe(7);
    expect(Math.max(...heights) - heights[heights.length - 1]).toBe(6);
  });

  it('takes the coach up to the summit and down again, and parks it a metre above where it set off', () => {
    const world = new World(ridge, ridge.solution);
    const coach = world.vehicles[0];
    const start = coach.y;
    let top = -Infinity;
    while (world.status === 'running' && world.time < 120) {
      world.advance(0.05);
      top = Math.max(top, coach.y);
    }
    expect(world.status).toBe('success');
    expect(top - start).toBeGreaterThan(6.8);
    expect(top - start).toBeLessThan(7.3);
    expect(coach.y - start).toBeGreaterThan(0.8);
    expect(coach.y - start).toBeLessThan(1.2);
  });

  it('stops the coach at whichever gap has no bridge: the fall is judged where it happens', () => {
    // Nothing at all: the first gap. Without the summit span: the second. Without the last bridge: the fourth.
    for (const [from, to] of [
      [0, 16],
      [28, 48],
      [56, 72],
      [80, 94],
    ]) {
      const world = new World(ridge, without(from, to));
      const coach = world.vehicles[0];
      while (world.status === 'running' && world.time < 120) world.advance(0.05);
      expect(world.status, `gap ${from}`).toBe('failed');
      // Down in the gap, or, where a rock stands close under the edge, jammed between the edge and the rock.
      expect(['fall', 'stuck'], `gap ${from}`).toContain(world.failReason);
      expect(coach.x, `gap ${from}`).toBeGreaterThan(from);
      expect(coach.x, `gap ${from}`).toBeLessThan(to);
    }
  });

  it('needs its stays: the summit span alone gives way under the coach', () => {
    const noStays: Design = { members: ridge.solution.members.filter((m) => m.mat !== 'cable'), floats: [] };
    expect(ridge.solution.members.length - noStays.members.length).toBe(10);
    const run = runDesign(ridge, noStays, 120);
    expect(run.status).toBe('failed');
    const first = noStays.members[run.breaks[0].source];
    expect(first.mat).toBe('road');
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(28);
    expect(Math.max(first.x1, first.x2)).toBeLessThanOrEqual(48);
  });

  it('weighs a lorry half as much again at the foot of a slope, and half as much over a crest', () => {
    // What its wheels put on the road, as a share of its weight, by stretch of road.
    const weigh = (speed?: number) => {
      const lorry: LevelDef = { ...ridge, vehicles: [{ type: 'truck', x: -7, goalX: 112, speed }] };
      const world = new World(lorry, ridge.solution);
      const v = world.vehicles[0];
      const weight = vehicleMass(v.spec) * GRAVITY;
      const most = new Map<string, number>();
      const least = new Map<string, number>();
      const zone = (x: number) => (x > -3 && x < 4 ? 'foot of the climb' : x > 17 && x < 23 ? 'climb' : x > 24 && x < 32 ? 'first crest' : x > 52 && x < 60 ? 'second crest' : x > 74 && x < 84 ? 'foot of the descent' : x > 96 && x < 104 ? 'level' : '');
      while (world.status === 'running' && world.time < 150) {
        world.advance(0.01);
        if (world.time < 3) continue;
        let sum = 0;
        for (let i = 0; i < v.n; i++) sum += v.wLoad[i];
        const z = zone(v.x);
        if (!z) continue;
        most.set(z, Math.max(most.get(z) ?? 0, sum / weight));
        least.set(z, Math.min(least.get(z) ?? 9, sum / weight));
      }
      expect(world.status).toBe('success');
      return { most, least };
    };
    const fast = weigh();
    // Where the road turns upward: heavier.
    expect(fast.most.get('foot of the climb')).toBeGreaterThan(1.25);
    expect(fast.most.get('foot of the descent')).toBeGreaterThan(1.35);
    expect(fast.most.get('foot of the descent')).toBeLessThan(1.7);
    // Where it turns downward: lighter.
    expect(fast.least.get('first crest')).toBeLessThan(0.6);
    expect(fast.least.get('second crest')).toBeLessThan(0.6);
    // On a steady slope of one in four: its weight times the cosine of the slope, 97 %.
    expect(fast.most.get('climb')).toBeLessThan(1.0);
    expect(fast.least.get('climb')).toBeGreaterThan(0.94);
    // On the level, its weight.
    expect(fast.most.get('level')).toBeLessThan(1.04);
    expect(fast.least.get('level')).toBeGreaterThan(0.96);
    // The same lorry at walking pace: the same places, much less of a difference.
    const slow = weigh(2.5);
    expect(slow.most.get('foot of the descent')).toBeLessThan(fast.most.get('foot of the descent')! - 0.15);
    expect(slow.least.get('second crest')).toBeGreaterThan(fast.least.get('second crest')! + 0.2);
  });
});

describe('the scenery of a long course', () => {
  it('lays the road wherever the course runs on the ground, and the far wall under the line of the road', () => {
    const scenery = new Scenery(ridge, THEMES[ridge.theme], weatherLook(ridge.weather), true);
    // Each stretch of ground between two bridges carries road: the slopes of one in four included.
    const roadAt = (x: number, y: number) => {
      for (let i = 0; i < scenery.roads.length; i += 4) {
        const [x1, y1, x2, y2] = scenery.roads.slice(i, i + 4);
        if (x >= x1 && x <= x2 && Math.abs(y1 + ((y2 - y1) * (x - x1)) / (x2 - x1) - y) < 0.05) return true;
      }
      return false;
    };
    for (const x of [-20, -2, 18, 22, 27, 50, 54, 74, 78, 96, 110]) expect(roadAt(x, courseHeight(ridge.course!, x)), `road at ${x}`).toBe(true);
    // Not at the bottom of the gaps, nor on the rocks that stand in them.
    expect(roadAt(8, -1)).toBe(false);
    expect(roadAt(64, 2)).toBe(false);
  });
});
