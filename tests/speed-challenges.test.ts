import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { levelKey, openingView, type LevelDef } from '../src/data/level-types';
import type { Design, DesignMember } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { World, courseHeight } from '../src/sim/world';
import { loadExpert } from './expert';

// Courses of 150 m, run several times over in a test.
vi.setConfig({ testTimeout: 60000 });

const EXPERT = loadExpert();
const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;

describe('the challenges rebuilt as long courses', () => {
  it('keep their ids, and say they are no longer the levels a player may have saved a bridge for', () => {
    for (const id of ['le-saut', 'mission-lune']) {
      const l = level(id);
      expect(l.world).toBe(7);
      expect(l.rev).toBe(2);
      expect(levelKey(l)).toBe(id + '@2');
      expect(l.course, id).toBeDefined();
      const first = l.vehicles[0];
      expect(first.goalX - first.x, id).toBeGreaterThanOrEqual(60);
      expect(first.goalX - first.x, id).toBeLessThanOrEqual(155);
    }
  });
});

describe('the jump', () => {
  const site = level('le-saut');
  const LIP = 6;
  const KNOLL = 16;
  const CREST: [number, number] = [72, 80];

  /** Drives a bridge and says what the car weighed along the road, where it flew and how it came down. */
  function drive(on: LevelDef, design: Design, hz = 2400) {
    const world = new World(on, design, { hz });
    const car = world.vehicles[0];
    const weight = vehicleMass(car.spec) * world.gravity;
    const zones: Record<string, [number, number]> = { road: [-30, -12], curve: [-12, -1], hollow: [38, 58], foot: [96, 110] };
    const most: Record<string, number> = {};
    const flights: { from: number; to: number; time: number; landing: number; slope: number; nose: number }[] = [];
    let airborne = 0;
    let from = 0;
    let landed = -Infinity;
    let knocks = 0;
    let overCrest = 0;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
      const load = car.wLoad.reduce((sum, l) => sum + l, 0) / weight;
      for (const [name, [a, b]] of Object.entries(zones)) if (car.x > a && car.x < b) most[name] = Math.max(most[name] ?? 0, load);
      // Both axles over the second gap: what do the wheels carry?
      if (car.x - 1.3 > CREST[0] && car.x + 1.3 < CREST[1]) overCrest = Math.max(overCrest, load);
      if (load < 0.02) {
        if (airborne === 0) from = car.x;
        airborne += world.dt;
      } else {
        if (airborne > 0.3) {
          flights.push({ from, to: car.x, time: airborne, landing: 0, slope: car.vy / car.vx, nose: car.angle });
          landed = world.time;
        }
        airborne = 0;
      }
      if (world.time < landed + 0.5) flights[flights.length - 1].landing = Math.max(flights[flights.length - 1].landing, load);
    }
    return { world, car, status: world.status, reason: world.failReason, most, flights, knocks, overCrest };
  }
  const at = (speed: number, extra: Partial<LevelDef> = {}): LevelDef => ({ ...site, ...extra, vehicles: [{ ...site.vehicles[0], speed }] });
  const inHollow = (m: DesignMember) => Math.min(m.x1, m.x2) >= 38 && Math.max(m.x1, m.x2) <= 58;

  it('is 150 m of road for a car at 58 km/h: a canyon nothing may span, a hollow of 20 m, a crest and a second gap', () => {
    const course = site.course!;
    const y = (x: number) => courseHeight(course, x);
    expect(site.vehicles).toEqual([{ type: 'car', x: -34, goalX: 116, delay: 0, speed: 16 }]);
    // The car waits in the picture.
    expect(openingView(site).minX).toBeLessThan(-36);
    // The road curves up to the edge and reaches it climbing 1 m in 3; the ramp of the reference bridge goes on likewise.
    expect(y(-12)).toBe(0);
    expect(y(0) - y(-1.5)).toBeCloseTo(0.5, 6);
    expect(y(LIP)).toBe(4);
    expect(y(LIP) - y(3)).toBeCloseTo(1, 6);
    // Nothing may be built over the canyon beyond the ramp; the knoll across stands a hand under the lip.
    expect(site.noBuild).toEqual([{ x1: 7, y1: -13, x2: KNOLL, y2: 12, label: 'Ligne à haute tension' }]);
    expect(y(LIP) - y(KNOLL)).toBeCloseTo(1 / 6, 3);
    // Down 1 m in 3 to the hollow, which turns by sixths: 6 m down 1, 8 m level, 6 m up 1.
    expect(y(35) - y(38)).toBeCloseTo(1, 3);
    expect([38, 44, 52, 58].map(y)).toEqual([-3, -4, -4, -3]);
    // Up 1 m in 3 to the crest, and a gap of 8 m just past it.
    expect(y(70) - y(67)).toBeCloseTo(1, 6);
    expect([70, 72, 80].map(y)).toEqual([1, 1, 1]);
    expect(site.flights).toEqual([
      [LIP, KNOLL],
      CREST,
    ]);
    expect(y(116)).toBe(-4.5);
    // The reference bridge: a ramp and a bridge in the hollow, and nothing over the second gap.
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.filter((m) => m.x2 <= LIP).length).toBe(3);
    expect(deck.filter(inHollow).length).toBe(10);
    expect(deck.length).toBe(13);
  });

  it('flies twice: a second from the ramp onto the slope of the knoll, 17 m from the crest over the second gap, and comes down on its wheels', () => {
    for (const design of [site.solution, EXPERT['le-saut']]) {
      const run = drive(site, design);
      expect(run.status).toBe('success');
      expect(run.world.breaks.length).toBe(0);
      expect(run.knocks).toBe(0);
      expect(run.flights.length).toBe(2);
      const [first, second] = run.flights;
      // From the ramp: about a second in the air (a lighter ramp gives a little and throws it less far), down on the slope of the knoll well past its edge.
      expect(first.time).toBeGreaterThan(0.9);
      expect(first.time).toBeLessThan(1.4);
      expect(first.to).toBeGreaterThan(KNOLL + 5);
      expect(first.to).toBeLessThan(KNOLL + 14);
      // From the crest, where the rock is the ramp: the whole gap and the bank beyond it are flown over.
      expect(second.from).toBeLessThan(CREST[0] + 1.5);
      expect(second.to).toBeGreaterThan(CREST[1] + 5);
      expect(second.to).toBeLessThan(CREST[1] + 13);
      expect(run.overCrest).toBeLessThan(0.01);
      // It comes down at five or six in ten on a slope of one in three: under three times its weight, nose first but no further than 35°.
      for (const flight of run.flights) {
        expect(flight.slope).toBeLessThan(-0.4);
        expect(flight.slope).toBeGreaterThan(-0.65);
        expect(flight.landing).toBeLessThan(3.2);
        expect(flight.nose).toBeGreaterThan(-0.62);
      }
    }
  });

  it('does not hang on the time step: twice as fine, the same flights', () => {
    for (const design of [site.solution, EXPERT['le-saut']]) {
      const coarse = drive(site, design, 2400);
      const fine = drive(site, design, 4800);
      expect(fine.status).toBe('success');
      expect(fine.knocks).toBe(0);
      expect(fine.flights.length).toBe(2);
      fine.flights.forEach((flight, i) => {
        expect(Math.abs(flight.to - coarse.flights[i].to)).toBeLessThan(1);
        expect(Math.abs(flight.time - coarse.flights[i].time)).toBeLessThan(0.1);
      });
    }
  });

  it('needs a ramp that goes on climbing: with none, or with a level one, the car ends in the canyon', () => {
    const rest = site.solution.members.filter((m) => Math.max(m.x1, m.x2) > LIP);
    const level6: DesignMember[] = [0, 2, 4].map((x) => ({ x1: x, y1: 2, x2: x + 2, y2: 2, mat: 'road' as const }));
    const props: DesignMember[] = [
      { x1: 0, y1: -1, x2: 2, y2: 2, mat: 'steel' },
      { x1: 0, y1: -1, x2: 4, y2: 2, mat: 'steel' },
      { x1: 4, y1: 2, x2: 6, y2: 2, mat: 'steel' },
    ];
    for (const ramp of [[], [...level6, ...props]]) {
      for (const hz of [2400, 4800]) {
        const run = drive(site, { members: [...ramp, ...rest], floats: [] }, hz);
        expect(run.status).toBe('failed');
        expect(run.car.x).toBeLessThan(KNOLL + 1);
      }
    }
  });

  it('weighs 2.4 times its weight in the hollow at 58 km/h, 1.5 times at 25 km/h: the same wooden strut works at 87 % and at 54 %', () => {
    // At 25 km/h the car cannot fly: for that run, the two gaps it would fall into are decked on posts that stand on nothing.
    const anchors = [...site.anchors];
    const scaffold: DesignMember[] = [];
    const deck = (x1: number, y1: number, x2: number, y2: number) => {
      const n = (x2 - x1) / 2;
      for (let k = 0; k < n; k++) {
        const point = (u: number): [number, number] => [x1 + (x2 - x1) * u, Math.round((y1 + (y2 - y1) * u) * 1000) / 1000];
        const [ax, ay] = point(k / n);
        const [bx, by] = point((k + 1) / n);
        scaffold.push({ x1: ax, y1: ay, x2: bx, y2: by, mat: 'road' });
        if (anchors.some((a) => a.x === bx && a.y === by)) continue;
        scaffold.push({ x1: bx, y1: by - 2.5, x2: bx, y2: by, mat: 'steel' });
        anchors.push({ x: bx, y: by - 2.5 });
      }
    };
    deck(LIP, 4, KNOLL, courseHeight(site.course!, KNOLL));
    deck(CREST[0], 1, CREST[1], 1);
    const wooden = site.solution.members.map((m) => (m.mat === 'steel' ? { ...m, mat: 'wood' as const } : m));
    const strut = wooden.findIndex((m) => m.x1 === 44 && m.y1 === -7 && m.x2 === 46 && m.y2 === -4);
    expect(strut).toBeGreaterThanOrEqual(0);
    const peakOf = (world: World) => {
      let peak = 0;
      for (let m = 0; m < world.nMembers; m++) if (world.mSource[m] === strut) peak = Math.max(peak, world.mPeak[m]);
      return peak;
    };
    const fast = drive(at(16), { members: wooden, floats: [] });
    const slow = drive(at(7, { anchors, noBuild: [] }), { members: [...wooden, ...scaffold], floats: [] });
    expect(fast.status).toBe('success');
    expect(slow.status).toBe('success');
    expect(slow.flights.length).toBe(0);
    // On the level road before the curve, its weight and nothing more, at either speed.
    expect(fast.most.road).toBeLessThan(1.05);
    expect(slow.most.road).toBeLessThan(1.05);
    expect(fast.most.hollow).toBeGreaterThan(2.2);
    expect(fast.most.hollow).toBeLessThan(2.6);
    expect(slow.most.hollow).toBeGreaterThan(1.35);
    expect(slow.most.hollow).toBeLessThan(1.65);
    expect(peakOf(fast.world)).toBeGreaterThan(0.8);
    expect(peakOf(fast.world)).toBeLessThan(0.95);
    expect(peakOf(slow.world)).toBeGreaterThan(0.45);
    expect(peakOf(slow.world)).toBeLessThan(0.62);
    // The curve of rock before the ramp is a hollow too, of 24 m of radius: more than twice its weight at 58 km/h.
    expect(fast.most.curve).toBeGreaterThan(2);
    expect(fast.most.curve).toBeLessThan(2.6);
  });

  it('breaks the deck of the hollow when nothing holds it up, and never touches a deck laid over the second gap', () => {
    const bare: Design = { members: site.solution.members.filter((m) => !inHollow(m) || m.mat === 'road'), floats: [] };
    const fallen = drive(site, bare);
    expect(fallen.status).toBe('failed');
    expect(inHollow(bare.members[fallen.world.breaks[0].source])).toBe(true);
    expect(fallen.car.x).toBeGreaterThan(38);
    expect(fallen.car.x).toBeLessThan(58);
    const decked: Design = { members: [...site.solution.members, ...[72, 74, 76, 78].map((x) => ({ x1: x, y1: 1, x2: x + 2, y2: 1, mat: 'road' as const }))], floats: [] };
    const over = drive(site, decked);
    expect(over.status).toBe('success');
    expect(over.overCrest).toBeLessThan(0.01);
    expect(over.flights[1].to).toBeGreaterThan(CREST[1] + 5);
  });
});

describe('the lunar road', () => {
  const site = level('mission-lune');
  const MOON = 1.62;
  const LIP = 78;
  const landing = (m: DesignMember) => Math.min(m.x1, m.x2) >= 90;

  /** Drives a bridge under a gravity and says what the lorry weighed, how it flew, and what gave way. */
  function drive(on: LevelDef, design: Design, options: { unbreakable?: boolean } = {}) {
    const world = new World(on, design, options);
    const lorry = world.vehicles[0];
    const weight = lorry ? vehicleMass(lorry.spec) * world.gravity : 0;
    let airborne = 0;
    let from = NaN;
    let to = NaN;
    let landedAt = NaN;
    let blow = 0;
    let rolling = 0;
    while (world.status === 'running' && world.time < 90 && (lorry || world.time < 12)) {
      world.step();
      world.events.length = 0;
      if (!lorry) continue;
      const load = lorry.wLoad.reduce((sum, l) => sum + l, 0) / weight;
      if (lorry.x > 70 && Number.isNaN(to)) {
        if (load < 0.02) {
          if (Number.isNaN(from)) from = lorry.x;
          airborne += world.dt;
        } else if (airborne > 0.3) {
          to = lorry.x;
          landedAt = world.time;
        }
      }
      if (world.time < landedAt + 0.6) blow = Math.max(blow, load);
      if (lorry.x > 22 && lorry.x < 54) rolling = Math.max(rolling, load);
    }
    const peak = (which: (m: DesignMember) => boolean) => {
      let most = 0;
      for (let m = 0; m < world.nMembers; m++) if (which(design.members[world.mSource[m]])) most = Math.max(most, world.mPeak[m]);
      return most;
    };
    return { world, lorry, weight, status: world.status, reason: world.failReason, airborne, from, to, landedAt, blow, rolling, peak };
  }

  it('is 154 m of track under a sixth of our gravity: a crater of 36 m, a rim 2 m high, a rille nothing may span, a hollow to land over', () => {
    const course = site.course!;
    const y = (x: number) => courseHeight(course, x);
    expect(site.gravity).toBe(MOON);
    expect(site.materials).toEqual(['road', 'wood']);
    expect(site.vehicles).toEqual([{ type: 'truck', x: -8, goalX: 146, delay: 0, speed: undefined }]);
    expect([-8, 20, 56, 66].map(y)).toEqual([4, 0, 0, 0]);
    // The rim of the small crater climbs 1 m in 4 to its lip; the landing of the reference goes down 1 m in 3.
    expect(y(LIP)).toBe(2);
    expect(y(LIP) - y(74)).toBeCloseTo(1, 6);
    expect([90, 102].map(y)).toEqual([0, -4]);
    expect(site.flights).toEqual([[LIP, 89.5]]);
    expect(site.noBuild).toEqual([{ x1: 79, y1: -12, x2: 89, y2: 12, label: 'Faille instable' }]);
    expect(y(146)).toBe(-3);
    // The lorry weighs 15.5 kN here, and 94 kN at home.
    const weight = vehicleMass(new World(site, site.solution).vehicles[0].spec);
    expect(weight).toBe(9590);
    expect((weight * MOON) / 1000).toBeCloseTo(15.5, 1);
    expect((weight * 9.81) / 1000).toBeCloseTo(94.1, 1);
  });

  it('crosses 36 m on wood alone, which on Earth would break under its own weight before the lorry came', () => {
    const wood = site.solution.members.filter((m) => m.x2 <= 56 && m.mat !== 'road');
    expect(wood.length).toBe(36 + 17);
    const here = drive(site, site.solution);
    expect(here.status).toBe('success');
    expect(here.world.breaks.length).toBe(0);
    expect(here.peak((m) => m.x2 <= 56)).toBeGreaterThan(0.7);
    expect(here.peak((m) => m.x2 <= 56)).toBeLessThan(0.9);
    // On the bridge the lorry weighs its weight and a quarter, no more.
    expect(here.rolling).toBeLessThan(1.4);
    // The same bridge under our gravity, with nothing on it: it gives way within two seconds.
    const home = drive({ ...site, gravity: 9.81, vehicles: [] }, site.solution);
    expect(home.world.breaks.length).toBeGreaterThan(0);
    expect(home.world.breaks[0].t).toBeLessThan(2);
    expect(site.solution.members[home.world.breaks[0].source].x2).toBeLessThanOrEqual(56);
    // And with a truss only 2 m high, as on a span of 24 m, it gives way here too, under the lorry.
    const low: Design = {
      members: site.solution.members.map((m) => (m.x2 <= 56 && m.mat !== 'road' ? { ...m, y1: m.y1 === 3 ? 2 : m.y1, y2: m.y2 === 3 ? 2 : m.y2 } : m)),
      floats: [],
    };
    const shallow = drive(site, low);
    expect(shallow.status).toBe('failed');
    expect(shallow.lorry.x).toBeGreaterThan(20);
    expect(shallow.lorry.x).toBeLessThan(56);
  });

  it('flies 14 m in 2.6 s from a rim of 2 m at 20 km/h; on Earth the same lorry at the same speed ends in the rille', () => {
    const here = drive(site, site.solution);
    expect(here.airborne).toBeGreaterThan(2.4);
    expect(here.airborne).toBeLessThan(2.9);
    expect(here.to - here.from).toBeGreaterThan(13);
    expect(here.to - here.from).toBeLessThan(16);
    // It comes down on the deck, between its second and its fourth joint.
    expect(here.to).toBeGreaterThan(92);
    expect(here.to).toBeLessThan(98);
    const home = drive({ ...site, gravity: 9.81 }, site.solution, { unbreakable: true });
    expect(home.status).toBe('failed');
    expect(home.lorry.x).toBeGreaterThan(LIP);
    expect(home.lorry.x).toBeLessThan(90);
    expect(home.airborne).toBeLessThan(1.2);
  });

  it('lands with four to five times its weight here, most of what it weighs on Earth: a long strut that carries it rolling buckles under it', () => {
    const here = drive(site, site.solution);
    expect(here.blow).toBeGreaterThan(4);
    expect(here.blow).toBeLessThan(5.2);
    // In newtons: between two thirds and nine tenths of its weight at home.
    const atHome = vehicleMass(here.lorry.spec) * 9.81;
    expect((here.blow * here.weight) / atHome).toBeGreaterThan(0.65);
    expect((here.blow * here.weight) / atHome).toBeLessThan(0.9);
    // The reference holds it on bars of 2 m at most.
    for (const m of site.solution.members.filter((q) => landing(q) && q.mat === 'wood' && q.x1 > 92 && q.x1 < 100)) expect(Math.hypot(m.x2 - m.x1, m.y2 - m.y1)).toBeLessThanOrEqual(2.01);
    // The same landing on two struts of 3.3 m from the needle to the joints beside the post.
    const stocky = (m: DesignMember) => landing(m) && m.mat === 'wood' && Math.min(m.x1, m.x2) >= 94 && Math.max(m.x1, m.x2) <= 98 && !(m.x1 === 96 && m.x2 === 96);
    const long: DesignMember[] = [
      { x1: 96, y1: -4, x2: 94, y2: -1.333, mat: 'wood' },
      { x1: 96, y1: -4, x2: 98, y2: -2.667, mat: 'wood' },
    ];
    const simple: Design = { members: [...site.solution.members.filter((m) => !stocky(m)), ...long], floats: [] };
    expect(site.solution.members.length - simple.members.length).toBe(4);
    const landed = drive(site, simple);
    expect(landed.world.breaks.length).toBeGreaterThan(0);
    const first = landed.world.breaks[0];
    expect(simple.members[first.source]).toEqual(long[0]);
    expect(first.mode).toBe('buckling');
    expect(first.t - landed.landedAt).toBeGreaterThan(-0.05);
    expect(first.t - landed.landedAt).toBeLessThan(0.4);
    // Rolling onto it at 7 km/h, over a deck on posts laid across the rille for the test: the same struts work at less than half.
    const anchors = [...site.anchors];
    const scaffold: DesignMember[] = [];
    const mm = (v: number) => Math.round(v * 1000) / 1000;
    for (let x = LIP; x < 90; x += 2) {
      const at = (u: number) => mm(2 - (u - LIP) / 6);
      scaffold.push({ x1: x, y1: at(x), x2: x + 2, y2: at(x + 2), mat: 'road' });
      if (x + 2 >= 90) continue;
      scaffold.push({ x1: x + 2, y1: mm(at(x + 2) - 2.5), x2: x + 2, y2: at(x + 2), mat: 'wood' });
      anchors.push({ x: x + 2, y: mm(at(x + 2) - 2.5) });
    }
    const slow: LevelDef = { ...site, anchors, noBuild: [], vehicles: [{ ...site.vehicles[0], x: 60, speed: 2 }] };
    const rolled = drive(slow, { members: [...simple.members, ...scaffold], floats: [] });
    expect(rolled.status).toBe('success');
    expect(rolled.world.breaks.length).toBe(0);
    expect(rolled.airborne).toBeLessThan(0.1);
    expect(rolled.peak((m) => long.some((l) => l.x2 === m.x2 && l.x1 === m.x1 && l.y1 === m.y1))).toBeLessThan(0.5);
  });
});
