import { describe, expect, it, vi } from 'vitest';
import { LEVELS, WORLDS } from '../src/data/levels';
import { levelKey, openingView, type LevelDef } from '../src/data/level-types';
import { deckOnTruss, trussPoint } from '../src/data/trusses';
import { SwingMeter } from '../src/game/swing';
import { Blueprint, designCost } from '../src/sim/design';
import { MATERIALS, MATERIAL_LIST, compressionCapacity, type MaterialId } from '../src/sim/materials';
import type { Design, DesignMember, LevelSim } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { World, courseHeight } from '../src/sim/world';
import { loadExpert } from './expert';

// Courses of 150 m, run several times over in a test.
vi.setConfig({ testTimeout: 60000 });

const EXPERT = loadExpert();
const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;

describe('the challenges rebuilt as long courses', () => {
  it('keep their ids, and say they are no longer the levels a player may have saved a bridge for', () => {
    for (const id of ['le-saut', 'la-secousse', 'mission-lune', 'le-grand-pont']) {
      const l = level(id);
      // Still the challenges, the last world of the campaign, whatever its number has become.
      expect(l.world).toBe(WORLDS[WORLDS.length - 1].id);
      expect(WORLDS[WORLDS.length - 1].name).toBe('Défis d’ingénieur');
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
  /** The great crater, from rim to rim. */
  const RIMS: [number, number] = [-4, 56];
  const landing = (m: DesignMember) => Math.min(m.x1, m.x2) >= 90;
  const overCrater = (m: DesignMember) => Math.max(m.x1, m.x2) <= RIMS[1];

  /** Drives a bridge under a gravity and says what the lorry weighed, how it flew, how hard the deck was pulled and what gave way. */
  function drive(on: LevelDef, design: Design, options: { unbreakable?: boolean } = {}) {
    const world = new World(on, design, options);
    const lorry = world.vehicles[0];
    const weight = lorry ? vehicleMass(lorry.spec) * world.gravity : 0;
    const deck: number[] = [];
    for (let m = 0; m < world.nMembers; m++) {
      const source = design.members[world.mSource[m]];
      if (source.mat === 'road' && overCrater(source)) deck.push(m);
    }
    const pull = () => deck.reduce((most, m) => Math.max(most, world.mForce[m]), 0);
    let airborne = 0;
    let from = NaN;
    let to = NaN;
    let landedAt = NaN;
    let blow = 0;
    let rolling = 0;
    let atRest = 0;
    let pulled = 0;
    let brokeAt = NaN;
    while (world.status === 'running' && world.time < 90 && (lorry || world.time < 12)) {
      world.step();
      world.events.length = 0;
      if (lorry && world.breaks.length && Number.isNaN(brokeAt)) brokeAt = lorry.x;
      if (world.time < 1.4) atRest = pull();
      pulled = Math.max(pulled, pull());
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
      if (lorry.x > RIMS[0] + 2 && lorry.x < RIMS[1] - 2) rolling = Math.max(rolling, load);
    }
    const peak = (which: (m: DesignMember) => boolean) => {
      let most = 0;
      for (let m = 0; m < world.nMembers; m++) if (which(design.members[world.mSource[m]])) most = Math.max(most, world.mPeak[m]);
      return most;
    };
    const first = world.breaks[0];
    return { world, lorry, weight, status: world.status, reason: world.failReason, airborne, from, to, landedAt, blow, rolling, atRest, pulled, peak, first, broken: first ? design.members[first.source] : null, brokeAt };
  }

  /**
   * A deck from rim to rim that is 1, 2, 3 m down… at so many metres from either rim (straight when none are given),
   * under a truss of wood so high over it (under it when negative, none when 0); the landing of the reference after it.
   */
  function across(drops: number[], over: number, extra?: (b: Blueprint) => void): Design {
    const [near, far] = RIMS;
    const line: [number, number][] = [[near, 0], ...drops.map((x, i): [number, number] => [near + x, -(i + 1)]), ...drops.map((x, i): [number, number] => [far - x, -(i + 1)]).reverse(), [far, 0]];
    const b = new Blueprint(site.anchors);
    for (let i = 1; i < line.length; i++) {
      if (over) deckOnTruss(b, ...line[i - 1], ...line[i], { web: () => 'wood', chord: 'wood', depth: -over });
      else b.road(...line[i - 1], ...line[i]);
    }
    if (over)
      for (let i = 1; i + 1 < line.length; i++) {
        const last = (line[i][0] - line[i - 1][0]) / 2 - 1;
        b.wood(trussPoint(...line[i - 1], ...line[i], last, -over), trussPoint(...line[i], ...line[i + 1], 0, -over));
      }
    extra?.(b);
    return { members: [...b.build().members, ...site.solution.members.filter(landing)], floats: [] };
  }
  const woodCost = (design: Design) => designCost({ members: design.members.filter((m) => overCrater(m) && m.mat === 'wood'), floats: [] });

  it('is 150 m of track under a sixth of our gravity: down from the base at 1 in 6, a crater of 60 m with nothing to stand on, a rim 2 m high, a rille nothing may span, a hollow to land over', () => {
    const course = site.course!;
    const y = (x: number) => courseHeight(course, x);
    expect(site.gravity).toBe(MOON);
    expect(site.materials).toEqual(['road', 'wood']);
    expect(site.vehicles).toEqual([{ type: 'truck', x: -36, goalX: 114, delay: 0, speed: undefined }]);
    // The track comes down from the base at 1 in 6 and runs straight into the crater at that slope; it leaves it the same way.
    expect([-36, -16, RIMS[0]].map(y)).toEqual([4, 2, 0]);
    expect([2, 10, 20, 32, 42, 50, RIMS[1]].map(y)).toEqual([-1, -2, -3, -3, -2, -1, 0]);
    expect(y(58) - y(RIMS[1])).toBeGreaterThan(0.25);
    expect(y(60)).toBeLessThan(0.5);
    // No anchor between the rims, nor under them but on the walls.
    expect(site.anchors.filter((a) => a.x > RIMS[0] && a.x < RIMS[1])).toEqual([]);
    // The rim of the small crater climbs 1 m in 4 to its lip; the landing of the reference goes down 1 m in 3.
    expect(y(LIP)).toBe(2);
    expect(y(LIP) - y(74)).toBeCloseTo(1, 6);
    expect([90, 102].map(y)).toEqual([0, -4]);
    expect(site.flights).toEqual([[LIP, 89.5]]);
    expect(site.noBuild).toEqual([{ x1: 79, y1: -12, x2: 89, y2: 12, label: 'Faille instable' }]);
    expect(y(114)).toBe(-6);
    // The lorry weighs 15.5 kN here, and 94 kN at home.
    const weight = vehicleMass(new World(site, site.solution).vehicles[0].spec);
    expect(weight).toBe(9590);
    expect((weight * MOON) / 1000).toBeCloseTo(15.5, 1);
    expect((weight * 9.81) / 1000).toBeCloseTo(94.1, 1);
  });

  it('crosses 60 m on a deck that hangs from rim to rim and is pulled like a rope: 110 kN where it can take 150; on Earth it would tear under its own weight', () => {
    const crater = site.solution.members.filter(overCrater);
    expect(crater.filter((m) => m.mat === 'road').length).toBe(30);
    // A V turned over on each piece of deck, and a chord from point to point.
    expect(crater.filter((m) => m.mat === 'wood').length).toBe(60 + 29);
    expect(across([6, 14, 24], 2).members).toEqual(site.solution.members);
    const here = drive(site, site.solution);
    expect(here.status).toBe('success');
    expect(here.world.breaks.length).toBe(0);
    expect(here.peak(overCrater)).toBeGreaterThan(0.65);
    expect(here.peak(overCrater)).toBeLessThan(0.82);
    // The deck carries by being pulled: a little by its own weight, seven times more as the lorry crosses.
    expect(MATERIALS.road.tensionMax).toBe(150e3);
    expect(here.atRest / 1000).toBeGreaterThan(11);
    expect(here.atRest / 1000).toBeLessThan(17);
    expect(here.pulled / 1000).toBeGreaterThan(102);
    expect(here.pulled / 1000).toBeLessThan(118);
    // The same bridge under our gravity, with nothing on it: the deck is torn from both rims within two seconds.
    const home = drive({ ...site, gravity: 9.81, vehicles: [] }, site.solution);
    expect(home.world.breaks.length).toBeGreaterThan(0);
    expect(home.first.t).toBeLessThan(2);
    expect(home.first.mode).toBe('tension');
    expect(home.broken!.mat).toBe('road');
    expect(home.broken!.x1 === RIMS[0] || home.broken!.x2 === RIMS[1]).toBe(true);
  });

  it('cannot cross on a straight truss of wood 2 or 3 m high, which breaks before the lorry is a third of the way; a beam 5 m deep holds, with more than twice the wood', () => {
    const third = RIMS[0] + 20;
    // 2 m over the deck: the deck, lower chord of the beam, is torn.
    const two = drive(site, across([], 2));
    expect(two.status).toBe('failed');
    expect(two.first.mode).toBe('tension');
    expect(two.broken!.mat).toBe('road');
    // 3 m over the deck: its upper chord is crushed.
    const three = drive(site, across([], 3));
    expect(three.status).toBe('failed');
    expect(three.first.mode).toBe('compression');
    expect(three.broken!).toMatchObject({ mat: 'wood', y1: 3, y2: 3 });
    for (const run of [two, three]) {
      expect(run.brokeAt).toBeGreaterThan(RIMS[0] + 10);
      expect(run.brokeAt).toBeLessThan(third);
    }
    // 3 m over it and 2 m under it: it holds, close to its limit.
    const deep = across([], 3, (b) => {
      for (let k = 0; k < 30; k++) {
        const point = trussPoint(RIMS[0], 0, RIMS[1], 0, k, 2);
        b.wood([RIMS[0] + 2 * k, 0], point, [RIMS[0] + 2 * k + 2, 0]);
        if (k) b.wood(trussPoint(RIMS[0], 0, RIMS[1], 0, k - 1, 2), point);
      }
    });
    const beam = drive(site, deep);
    expect(beam.status).toBe('success');
    expect(beam.world.breaks.length).toBe(0);
    expect(beam.peak(overCrater)).toBeGreaterThan(0.9);
    expect(woodCost(deep)).toBeGreaterThan(2 * woodCost(site.solution));
    expect(designCost(deep)).toBeGreaterThan(site.budget);
  });

  it('needs its truss, and over the deck rather than under it; and there is more than one way to hang it', () => {
    // The bare deck, hanging as in the reference: it folds under the wheels as soon as the lorry is on it.
    const bare = drive(site, across([6, 14, 24], 0));
    expect(bare.status).toBe('failed');
    expect(bare.first.mode).toBe('bending');
    expect(bare.broken!.mat).toBe('road');
    expect(Math.max(bare.broken!.x1, bare.broken!.x2)).toBeLessThan(RIMS[0] + 14);
    // A truss 1 m high under it: its chord, pulled with the deck and bent by the lorry, is torn.
    const under = drive(site, across([6, 14, 24], -1));
    expect(under.status).toBe('failed');
    expect(under.first.mode).toBe('tension');
    expect(under.broken!.mat).toBe('wood');
    // The same over it holds.
    const low = drive(site, across([6, 14, 24], 1));
    expect(low.status).toBe('success');
    expect(low.world.breaks.length).toBe(0);
    // Hanging 1 m, 2 m or 4 m instead of 3: each holds, and the deck is pulled about as hard in all of them.
    for (const [drops, over] of [
      [[12], 1],
      [[6, 16], 1],
      [[4, 10, 16, 24], 2],
    ] as [number[], number][]) {
      const label = `hanging ${drops.length} m under a truss of ${over} m`;
      const way = drive(site, across(drops, over));
      expect(way.status, label).toBe('success');
      expect(way.world.breaks.length, label).toBe(0);
      expect(way.peak(overCrater), label).toBeLessThan(0.9);
      expect(way.pulled / 1000, label).toBeGreaterThan(100);
      expect(way.pulled / 1000, label).toBeLessThan(122);
    }
    // The lightest of them costs 5 000 € less than the reference.
    expect(designCost(across([6, 16], 1))).toBeLessThan(designCost(site.solution) - 4500);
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

describe('a damper', () => {
  const damper = MATERIALS.damper;
  /** A span on the usual steel truss between two banks, a needle of rock under the middle of its low chord, and the ground shaking up and down. */
  function span(length: number, freq: number, under: MaterialId | null, options: { hz?: number } = {}) {
    const [px, py] = trussPoint(0, 0, length, 0, Math.floor(length / 4));
    const anchors = [
      { x: 0, y: 0 },
      { x: length, y: 0 },
      { x: px, y: py - 1 },
    ];
    const b = new Blueprint(anchors);
    deckOnTruss(b, 0, 0, length, 0, { web: () => 'steel', chord: 'steel' });
    if (under) b.add(under, px, py - 1, px, py);
    const design = b.build();
    const bank = (x1: number, x2: number) => [
      { x: x1, y: 0 },
      { x: x2, y: 0 },
      { x: x2, y: -30 },
      { x: x1, y: -30 },
    ];
    const level: LevelSim = {
      terrain: [bank(-40, 0), bank(length, length + 40)],
      anchors,
      vehicles: [],
      bounds: { minX: -60, maxX: length + 60, minY: -40, maxY: 40 },
      quake: { start: 2, duration: 10, accel: 0, freq, vertical: 6 },
    };
    const world = new World(level, design, { unbreakable: true, hz: options.hz });
    const mid = world.nodeAt(px, py);
    let rest = NaN;
    let bounce = 0;
    let atRest = 0;
    const last = design.members.length - 1;
    while (world.time < 14) {
      world.step();
      if (world.time > 1.9 && Number.isNaN(rest)) {
        rest = world.y[mid];
        if (under) for (let m = 0; m < world.nMembers; m++) if (world.mSource[m] === last) atRest = Math.abs(world.mForce[m]);
      }
      if (!Number.isNaN(rest)) bounce = Math.max(bounce, Math.abs(world.y[mid] - rest));
    }
    let peak = 0;
    let own = 0;
    for (let m = 0; m < world.nMembers; m++) {
      if (under && world.mSource[m] === last) own = world.mPeak[m];
      else peak = Math.max(peak, world.mPeak[m]);
    }
    return { peak, bounce, own, atRest };
  }

  it('is a material of its own: soft, 4 m at most, 80 kN either way whatever its length, 30 kN of push per metre per second', () => {
    expect(damper.viscous).toBe(30e3);
    expect(damper.maxLength).toBe(4.01);
    expect(damper.EA).toBeLessThan(MATERIALS.wood.EA / 50);
    expect(damper.tensionMax).toBe(80e3);
    for (const length of [1, 2, 3, 4]) expect(compressionCapacity(damper, length)).toBeCloseTo(80e3, -1);
    // Nothing else answers speed.
    for (const mat of MATERIAL_LIST) if (mat !== damper) expect(mat.viscous, mat.id).toBeUndefined();
    // Whatever its number: the engine finds each material by its place in the list, and a merge that adds one must not shift another.
    MATERIAL_LIST.forEach((mat, place) => expect(mat.index, mat.id).toBe(place));
    expect(MATERIAL_LIST).toContain(damper);
    expect(new Set(MATERIAL_LIST).size).toBe(Object.keys(MATERIALS).length);
  });

  it('holds a span of 30 m shaken at its own rhythm: a bounce of 2 m comes down to 10 cm, and it carries next to nothing at rest', () => {
    const free = span(30, 0.9, null);
    const damped = span(30, 0.9, 'damper');
    // Left to itself the span goes to three and a half times what its pieces can take.
    expect(free.peak).toBeGreaterThan(3);
    expect(free.bounce).toBeGreaterThan(1.6);
    expect(damped.peak).toBeLessThan(0.65);
    expect(damped.bounce).toBeLessThan(0.13);
    // The damper itself works at a third of its 80 kN, and at rest the span carries itself: under 5 kN in the damper, a sixteenth of what it can take.
    expect(damped.own).toBeGreaterThan(0.25);
    expect(damped.own).toBeLessThan(0.45);
    expect(damped.atRest).toBeLessThan(5e3);
  });

  it('does no better than a post of steel where both can stand, and does not hang on the time step', () => {
    const damped = span(24, 1.3, 'damper');
    const post = span(24, 1.3, 'steel');
    expect(span(24, 1.3, null).peak).toBeGreaterThan(3);
    expect(damped.peak).toBeLessThan(0.45);
    expect(post.peak).toBeLessThan(damped.peak);
    expect(post.bounce).toBeLessThan(0.02);
    const fine = span(24, 1.3, 'damper', { hz: 4800 });
    expect(Math.abs(fine.peak - damped.peak)).toBeLessThan(0.02);
    expect(Math.abs(fine.bounce - damped.bounce)).toBeLessThan(0.01);
  });
});

describe('the viaduct in the earthquake', () => {
  const site = level('la-secousse');
  type Span = { depth?: number; over?: boolean };
  /** The three spans on steel trusses, under the deck (as the reference has them) or over it, and whatever else is asked for. */
  function viaduct(spans: [Span, Span, Span], extra: (b: Blueprint) => void = () => {}): Design {
    const b = new Blueprint(site.anchors);
    const lay = (x1: number, y1: number, x2: number, y2: number, s: Span) => {
      if (!s.over) return deckOnTruss(b, x1, y1, x2, y2, { web: () => 'steel', chord: 'steel', depth: s.depth });
      b.road(x1, y1, x2, y2);
      const n = (x2 - x1) / 2;
      const deck = (k: number): [number, number] => [x1 + 2 * k, Math.round((y1 + ((y2 - y1) * k) / n) * 1000) / 1000];
      const top = (k: number): [number, number] => [x1 + 2 * k + 1, Math.round(y1 + ((y2 - y1) * (k + 0.5)) / n) + 2];
      for (let k = 0; k < n; k++) b.add('steel', ...deck(k), ...top(k)).add('steel', ...top(k), ...deck(k + 1));
      for (let k = 0; k + 1 < n; k++) b.add('steel', ...top(k), ...top(k + 1));
    };
    lay(0, 0, 24, 0, spans[0]);
    lay(28, 0, 58, 0, spans[1]);
    lay(62, 0, 80, 2, spans[2]);
    extra(b);
    return b.build();
  }
  const plain: [Span, Span, Span] = [{}, {}, {}];
  const spanOf = (m: DesignMember) => (Math.max(m.x1, m.x2) <= 24 ? 1 : Math.max(m.x1, m.x2) <= 58 ? 2 : 3);

  /** Runs a bridge through the quake: how far the middle of each span went from its rest before anything gave way, what each span's pieces took, what the result sheet would say. */
  function shake(design: Design) {
    const world = new World(site, design);
    const meter = new SwingMeter(world, design.members, site.quake!);
    const mids = [world.nodeAt(12, 0), world.nodeAt(42, 0), world.nodeAt(70, 0.889)];
    let rest: number[] | null = null;
    const bounce = [0, 0, 0];
    let next = 0;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      world.events.length = 0;
      if (world.time >= next) {
        // As the game does: once a frame.
        next += 1 / 60;
        meter.sample(world);
      }
      if (!rest && world.time >= 1.5) rest = mids.map((n) => world.y[n]);
      if (rest && !world.breaks.length) mids.forEach((n, i) => (bounce[i] = Math.max(bounce[i], Math.abs(world.y[n] - rest![i]))));
    }
    const peaks = [0, 0, 0];
    for (let m = 0; m < world.nMembers; m++) {
      const i = spanOf(design.members[world.mSource[m]]) - 1;
      peaks[i] = Math.max(peaks[i], world.mPeak[m]);
    }
    const first = world.breaks[0];
    const broken = first ? design.members[first.source] : null;
    const swing = first && broken ? meter.result((broken.x1 + broken.x2) / 2, first.t) : undefined;
    return { world, status: world.status, bounce, peaks, first, broken, swing, van: world.vehicles[0] };
  }

  it('is 144 m of road: down 5 m, the piers of an old viaduct 24, 30 and 18 m apart, up 5 m; the ground shakes at 1.2 Hz sideways and 1.64 Hz up and down', () => {
    const course = site.course!;
    const y = (x: number) => courseHeight(course, x);
    expect(site.vehicles).toEqual([{ type: 'van', x: -38, goalX: 106, delay: 0, speed: undefined }]);
    expect([-42, 0, 24, 28, 58, 62, 80, 106].map(y)).toEqual([5, 0, 0, 0, 0, 0, 2, 5]);
    expect(site.quake).toEqual({ start: 1.5, duration: 12, accel: 5, freq: 1.2, vertical: 6 });
    expect(site.materials).toEqual(['road', 'wood', 'steel', 'cable', 'damper']);
    // A needle of rock under the middle of the first span, 3 m under where the low chord of a truss 2 m deep passes; nothing under the others.
    expect(site.anchors).toEqual([
      { x: 0, y: 0 },
      { x: 24, y: 0 },
      { x: 28, y: 0 },
      { x: 58, y: 0 },
      { x: 62, y: 0 },
      { x: 80, y: 2 },
      { x: 12, y: -5 },
    ]);
    // The reference: three trusses of steel under the deck, and two bars of steel on the needle.
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect([1, 2, 3].map((i) => deck.filter((m) => spanOf(m) === i).length)).toEqual([12, 15, 9]);
    expect(site.solution.members.filter((m) => m.x1 === 12 && m.y1 === -5).map((m) => m.mat)).toEqual(['steel', 'steel']);
  });

  it('tears the span of 24 m from its bearings when it is built as usual: it swings a little further at each shake, 32 cm, and the van finds a hole', () => {
    const habit = shake(viaduct(plain));
    expect(habit.status).toBe('failed');
    expect(habit.first.t).toBeGreaterThan(4);
    expect(habit.first.t).toBeLessThan(8);
    // What gives way is the deck of the first span, pulled apart at one end, then at the other.
    expect(habit.broken!.mat).toBe('road');
    expect(spanOf(habit.broken!)).toBe(1);
    expect(habit.first.mode).toBe('tension');
    expect(habit.bounce[0]).toBeGreaterThan(0.28);
    expect(habit.bounce[0]).toBeLessThan(0.45);
    // Nothing on it then: the van is still on the descent, and falls into the first span when it gets there.
    expect(habit.van.x).toBeGreaterThan(0);
    expect(habit.van.x).toBeLessThan(24);
    expect(habit.world.breaks.every((b) => spanOf(viaduct(plain).members[b.source]) === 1)).toBe(true);
    // The sheet names it: a swing of a third of a metre, many times what following the ground would have given.
    expect(habit.swing).toBeDefined();
    expect(habit.swing!.amplitude).toBeGreaterThan(0.28);
    expect(habit.swing!.gain).toBeGreaterThan(4);
    // Its neighbours, under the same shaking: the long one sways and holds, the short one hardly moves.
    expect(habit.peaks[1]).toBeLessThan(0.92);
    expect(habit.peaks[2]).toBeLessThan(0.45);
    expect(habit.bounce[2]).toBeLessThan(0.08);
  });

  it('tears it too with the truss over the deck: there the deck is the tie, and gives way in the middle', () => {
    const over = shake(viaduct([{ over: true }, { over: true }, { over: true }]));
    expect(over.status).toBe('failed');
    expect(spanOf(over.broken!)).toBe(1);
    expect(over.bounce[0]).toBeGreaterThan(0.4);
    expect(over.swing).toBeDefined();
    expect(over.van.x).toBeLessThan(24);
  });

  it('holds with two bars of steel on the needle: the first span no longer moves, the long one sways 18 cm and holds, the short one is too quick', () => {
    const run = shake(site.solution);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.bounce[0]).toBeLessThan(0.03);
    expect(run.peaks[0]).toBeLessThan(0.45);
    expect(run.bounce[1]).toBeGreaterThan(0.12);
    expect(run.bounce[1]).toBeLessThan(0.25);
    expect(run.peaks[1]).toBeGreaterThan(0.7);
    expect(run.peaks[1]).toBeLessThan(0.92);
    expect(run.bounce[2]).toBeLessThan(0.08);
    expect(run.peaks[2]).toBeLessThan(0.45);
  });

  it('has more than one way through: a damper on the needle, a cable, a deeper truss, or the truss over the deck held from the needle', () => {
    const ways: Record<string, Design> = {
      damper: viaduct(plain, (b) => b.add('damper', 12, -5, 11, -2)),
      cable: viaduct(plain, (b) => b.cable([12, -5], [11, -2])),
      deeper: viaduct([{ depth: 3 }, {}, {}]),
      over: viaduct([{ over: true }, { over: true }, { over: true }], (b) => b.steel([12, -5], [10, -2], [10, 0]).steel([12, -5], [14, -2], [14, 0]).steel([10, -2], [14, -2])),
    };
    const runs = Object.fromEntries(Object.entries(ways).map(([name, design]) => [name, shake(design)]));
    for (const [name, run] of Object.entries(runs)) {
      expect(run.status, name).toBe('success');
      expect(run.world.breaks.length, name).toBe(0);
      expect(run.peaks[0], name).toBeLessThan(0.9);
    }
    // The damper does not carry the span, it slows it: 14 cm of swing where the steel leaves none, and the span at 74 % where the steel leaves it at 31 %.
    expect(runs.damper.bounce[0]).toBeGreaterThan(0.09);
    expect(runs.damper.bounce[0]).toBeLessThan(0.2);
    expect(runs.damper.peaks[0]).toBeGreaterThan(shake(site.solution).peaks[0] + 0.2);
    // And it costs a little more than one bar of steel to the same joint: where a post can stand, a post is as good.
    expect(designCost(ways.damper)).toBeGreaterThan(designCost(viaduct(plain, (b) => b.steel([12, -5], [11, -2]))));
  });

  it('is not won by strength: the long span on a truss 3 m deep comes to the rhythm of the quake, and is the one that tears', () => {
    const stiff = shake(viaduct([{}, { depth: 3 }, {}], (b) => b.steel([12, -5], [11, -2]).steel([12, -5], [13, -2])));
    expect(stiff.status).toBe('failed');
    expect(spanOf(stiff.broken!)).toBe(2);
    expect(stiff.first.t).toBeLessThan(site.quake!.start + site.quake!.duration);
    expect(stiff.swing).toBeDefined();
    expect(stiff.van.x).toBeGreaterThan(28);
    expect(stiff.van.x).toBeLessThan(58);
  });
});

describe('the great bridge', () => {
  const site = level('le-grand-pont');
  const part = (m: DesignMember) => (Math.max(m.x1, m.x2) <= 24 ? 'lagoon' : Math.max(m.x1, m.x2) <= 48 ? 'climb' : Math.max(m.x1, m.x2) <= 92 ? 'channel' : 'descent');
  const PARTS = ['lagoon', 'climb', 'channel', 'descent'];
  const others = (...not: string[]) => site.solution.members.filter((m) => !not.includes(part(m)));
  /** The channel on a truss of steel or of wood under the deck, with stays from the two pinnacles to the joints so many metres from each end. */
  function channel(web: MaterialId, stays: number[]): DesignMember[] {
    const b = new Blueprint(site.anchors);
    deckOnTruss(b, 54, 9, 90, 9, { web: () => web, chord: 'steel' });
    for (const reach of stays) {
      b.cable([52, 17], [54 + reach, 9]);
      if (reach < 18) b.cable([92, 17], [90 - reach, 9]);
    }
    return b.build().members;
  }
  function cross(design: Design) {
    const world = new World(site, design);
    let knocks = 0;
    while (world.status === 'running' && world.time < 90) {
      world.step();
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
    }
    const peaks: Record<string, number> = {};
    for (let m = 0; m < world.nMembers; m++) {
      const p = part(design.members[world.mSource[m]]);
      peaks[p] = Math.max(peaks[p] ?? 0, world.mPeak[m]);
    }
    const first = world.breaks[0];
    return { world, status: world.status, peaks, knocks, first, broken: first ? design.members[first.source] : null, car: world.vehicles[0], coach: world.vehicles[1] };
  }

  it('is 146 m of road in the rain and the wind: a lagoon of 24 m, a climb of 6 m, a channel of 36 m with two pinnacles over it, and the way down', () => {
    const course = site.course!;
    const y = (x: number) => courseHeight(course, x);
    expect(site.vehicles.map((v) => [v.type, v.x, v.goalX])).toEqual([
      ['car', -2, 140],
      ['bus', -19, 126],
    ]);
    expect(site.weather).toBe('rain');
    expect(site.grip).toBe(0.6);
    expect(site.wind!.speed).toBe(10);
    expect([0, 24, 30, 48, 54, 90, 96, 114, 120].map(y)).toEqual([1, 1, 2, 8, 9, 9, 8, 2, 1]);
    // One in three up and down, and the rock rounds the four changes of slope over 6 m each.
    expect(y(42) - y(39)).toBeCloseTo(1, 6);
    expect(y(99) - y(102)).toBeCloseTo(1, 6);
    expect(y(27)).toBeGreaterThan(1.2);
    expect(y(27)).toBeLessThan(1.3);
    // Nothing may stand in the channel lower than 2.6 m under the road; the pinnacles carry an anchor 8 m over it.
    expect(site.noBuild).toEqual([{ x1: 56, y1: -9, x2: 88, y2: 6.4, label: 'Chenal' }]);
    expect(site.anchors.filter((a) => a.y === 17)).toEqual([
      { x: 52, y: 17 },
      { x: 92, y: 17 },
    ]);
    expect(site.materials).toEqual(['road', 'wood', 'steel', 'cable']);
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(PARTS.map((p) => deck.filter((m) => part(m) === p).length)).toEqual([12, 9, 18, 9]);
    expect(site.solution.members.filter((m) => m.mat === 'cable' && (m.x1 === 52 || m.x1 === 92) && m.y1 === 17).length).toBe(7);
  });

  it('carries the car and the coach with a quarter of its strength to spare, and the coach, long and low, touches nothing on the way', () => {
    const run = cross(site.solution);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.world.bumps).toBe(0);
    expect(run.knocks).toBe(0);
    // The stays nearest the pinnacles work hardest; the parts that stand on rock, at under half.
    expect(run.peaks.channel).toBeGreaterThan(0.65);
    expect(run.peaks.channel).toBeLessThan(0.82);
    for (const p of ['lagoon', 'climb', 'descent']) expect(run.peaks[p], p).toBeLessThan(0.5);
  });

  it('cannot cross the channel on a truss alone: it carries the car, and tears as the coach comes onto it', () => {
    const run = cross({ members: [...others('channel'), ...channel('steel', [])], floats: [] });
    expect(run.status).toBe('failed');
    expect(part(run.broken!)).toBe('channel');
    // The car is across by then; the coach has come a few metres onto the span.
    expect(run.car.x).toBeGreaterThan(90);
    expect(run.coach.x).toBeGreaterThan(54);
    expect(run.coach.x).toBeLessThan(80);
  });

  it('has more than one way across the channel: three stays a side instead of four, or five and a web of wood', () => {
    const three = cross({ members: [...others('channel'), ...channel('steel', [6, 12, 18])], floats: [] });
    expect(three.status).toBe('success');
    expect(three.world.breaks.length).toBe(0);
    // Fewer stays, each pulling harder: 92 % where four leave 75 %.
    expect(three.peaks.channel).toBeGreaterThan(0.85);
    const five = { members: [...others('channel'), ...channel('wood', [4, 8, 12, 16, 18])], floats: [] };
    const light = cross(five);
    expect(light.status).toBe('success');
    expect(light.world.breaks.length).toBe(0);
    expect(light.peaks.channel).toBeLessThan(0.95);
    expect(designCost(five)).toBeLessThan(designCost(site.solution) - 10000);
    // A web of wood under four stays a side holds too, closer to its limit; with no stay at all it does not.
    const four = cross({ members: [...others('channel'), ...channel('wood', [6, 10, 14, 18])], floats: [] });
    expect(four.status).toBe('success');
    expect(four.world.breaks.length).toBe(0);
    expect(four.peaks.channel).toBeGreaterThan(light.peaks.channel);
    expect(cross({ members: [...others('channel'), ...channel('wood', [])], floats: [] }).status).toBe('failed');
  });

  it('leaves room to save elsewhere: the trusses of the ramps span their 18 m without the bar on the needle, at twice the load', () => {
    const posts = site.solution.members.filter((m) => m.x1 === m.x2 && (m.x1 === 39 || m.x1 === 105) && m.mat === 'steel' && Math.min(m.y1, m.y2) === 2);
    expect(posts.length).toBe(2);
    const set = cross(site.solution);
    const free = cross({ members: site.solution.members.filter((m) => !posts.includes(m)), floats: [] });
    expect(free.status).toBe('success');
    expect(free.world.breaks.length).toBe(0);
    for (const p of ['climb', 'descent']) {
      expect(free.peaks[p], p).toBeGreaterThan(1.6 * set.peaks[p]);
      expect(free.peaks[p], p).toBeLessThan(0.95);
    }
  });
});
