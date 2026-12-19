import { describe, expect, it, vi } from 'vitest';
import { finishBackX, finishX, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { CROSSING_ROAD } from '../src/data/levels-river';
import { deckOnTruss } from '../src/data/trusses';
import { Blueprint, designCost } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { VEHICLE_SPECS } from '../src/sim/vehicles';
import { F_DEBRIS, World, courseHeight } from '../src/sim/world';

// A hundred metres of bridge crossed several times over in a test: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);

describe('the crossing', () => {
  const crossing = level('le-croisement');
  const members = crossing.solution.members;
  const at = (x1: number, y1: number, x2: number, y2: number) => members.findIndex((m) => is(m, x1, y1, x2, y2));
  /** The level with only the traffic that drives one way; with only its lorries; with one lorry alone. */
  const way = (dir: 1 | -1): LevelDef => ({ ...crossing, vehicles: crossing.vehicles.filter((v) => (v.dir ?? 1) === dir) });
  const lorries: LevelDef = { ...crossing, vehicles: crossing.vehicles.filter((v) => v.type === 'truck') };
  const lorry = (i: number): LevelDef => ({ ...crossing, vehicles: [lorries.vehicles[i]] });
  /** The truss that carries one lorry, two metres deep, under the summit span as under the ramps. */
  const sameEverywhere = (): Design => {
    const b = new Blueprint(crossing.anchors);
    for (const i of [0, 2, 4, 6, 8]) deckOnTruss(b, ...CROSSING_ROAD[i], ...CROSSING_ROAD[i + 1], { web: () => 'steel', chord: 'steel' });
    return b.build();
  };

  it('is a humpback bridge of five spans on four piers: ninety-eight metres, seven metres up and down again', () => {
    const deck = members.filter((m) => m.mat === 'road');
    // Four ramps of sixteen metres and a level span of eighteen, in pieces of two metres of ground.
    expect(deck.length).toBe(4 * 8 + 9);
    const slopes = deck.map((m) => (m.y2 - m.y1) / (m.x2 - m.x1));
    const count = (s: number) => slopes.filter((v) => Math.abs(v - s) < 1e-9).length;
    expect([count(1 / 4), count(1 / 8), count(0), count(-1 / 8), count(-1 / 4)]).toEqual([8, 8, 9, 8, 8]);
    expect(Math.max(...CROSSING_ROAD.map(([, y]) => y))).toBe(7);
    expect(CROSSING_ROAD[CROSSING_ROAD.length - 1]).toEqual([98, 0]);
    // The road is the same seen from either bank, and the site can be built in a mirror.
    for (const [x, y] of CROSSING_ROAD) expect(courseHeight(crossing.course!, 98 - x)).toBeCloseTo(y, 9);
    expect(crossing.axis).toBe(49);
    // Between two bridges the road runs on the top of a pier: stone, four metres long.
    const world = new World(crossing, crossing.solution);
    for (const x of [18, 38, 60, 80]) expect(world.terrain.groundY(x)).toBeCloseTo(courseHeight(crossing.course!, x), 9);
    expect(crossing.groundStyles).toEqual(['earth', 'masonry', 'masonry', 'masonry', 'masonry']);
  });

  it('sends a lorry from each bank at the same instant; they pass one another in the middle of the summit span without touching', () => {
    const [a, b] = crossing.vehicles;
    expect(a.dir ?? 1).toBe(1);
    expect(b.dir).toBe(-1);
    // Same lorry, same distance to the summit, same start: they meet in the middle.
    expect(a.type).toBe('truck');
    expect(b.type).toBe('truck');
    expect(a.x + b.x).toBe(98);
    expect(a.delay ?? 0).toBe(b.delay ?? 0);
    const world = new World(crossing, crossing.solution);
    let met = NaN;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      if (Number.isNaN(met) && world.vehicles[0].x >= world.vehicles[1].x) met = world.vehicles[0].x;
    }
    expect(world.status).toBe('success');
    expect(Math.abs(met - 49)).toBeLessThan(0.3);
    expect(world.bumps).toBe(0);
    // Each has reached the other bank, and so has the lighter vehicle that followed it.
    const [east, west, car, van] = world.vehicles;
    expect(east.x).toBeGreaterThan(100);
    expect(west.x).toBeLessThan(-2);
    expect(car.x).toBeGreaterThan(99.6);
    expect(van.x).toBeLessThan(-1.6);
  });

  it('has a flag on each bank, where a level crossed one way has one', () => {
    // Just past the bridge, in front of the lorry that waits there for its own start.
    const right = finishX(crossing);
    const left = finishBackX(crossing)!;
    expect(right).toBeGreaterThan(98 + 1);
    expect(right).toBeLessThan(98 + 2.5);
    expect(left + right).toBe(98);
    // The cloth is 1.15 m long and flies away from the bridge, towards the lorry that waits: it must not
    // be tucked behind its cab.
    const cloth = 1.15;
    for (const v of lorries.vehicles) {
      const nose = v.x + ((v.dir ?? 1) * VEHICLE_SPECS[v.type].length) / 2;
      const flag = v.dir === -1 ? right : left;
      expect(Math.abs(nose - flag)).toBeGreaterThan(cloth + 0.25);
    }
    for (const other of LEVELS) {
      if (other.vehicles.some((v) => v.dir === -1)) continue;
      expect(finishBackX(other), other.id).toBeNull();
      expect(finishX(other), other.id).toBe(other.finish ?? Math.min(...other.vehicles.map((v) => v.goalX)));
    }
  });

  it('adds up, bar by bar, what each lorry asks of the bridge', () => {
    const both = runDesign(lorries, crossing.solution, 60);
    const left = runDesign(lorry(0), crossing.solution, 60);
    const right = runDesign(lorry(1), crossing.solution, 60);
    for (const run of [both, left, right]) expect(run.status).toBe('success');
    members.forEach((m, i) => {
      const where = `${m.mat} ${m.x1},${m.y1} → ${m.x2},${m.y2}`;
      // Never more than the two efforts added (each of them counts the weight of the bridge itself).
      expect(both.peaks[i], where).toBeLessThanOrEqual(left.peaks[i] + right.peaks[i] + 0.02);
    });
    // In the middle of the low chord of the summit span, where both weigh at once, the effort nearly doubles.
    for (const middle of [at(47, 4, 49, 4), at(49, 4, 51, 4)]) {
      expect(middle).toBeGreaterThan(-1);
      expect(both.peaks[middle]).toBeGreaterThan(1.6 * left.peaks[middle]);
      expect(both.peaks[middle]).toBeGreaterThan(1.6 * right.peaks[middle]);
    }
    // So does the pull in the deck next to each pier: the deck is the top chord of the truss.
    for (const end of [at(40, 7, 42, 7), at(56, 7, 58, 7)]) {
      expect(end).toBeGreaterThan(-1);
      expect(both.peaks[end]).toBeGreaterThan(1.6 * Math.max(left.peaks[end], right.peaks[end]));
    }
    // Efforts add up with their signs. The diagonals of the middle V carry the difference between
    // what comes from the left and what comes from the right: one lorry loads them, two that mirror
    // one another leave them idle.
    for (const diagonal of [at(48, 7, 49, 4), at(49, 4, 50, 7)]) {
      expect(diagonal).toBeGreaterThan(-1);
      expect(left.peaks[diagonal]).toBeGreaterThan(0.06);
      expect(right.peaks[diagonal]).toBeGreaterThan(0.06);
      expect(both.peaks[diagonal]).toBeLessThan(0.015);
    }
    // The diagonals next to a pier, by contrast, work hardest when both lorries weigh on the span.
    for (const diagonal of [at(40, 7, 41, 4), at(41, 4, 42, 7)]) {
      expect(both.peaks[diagonal]).toBeGreaterThan(1.2 * Math.max(left.peaks[diagonal], right.peaks[diagonal]));
    }
    // The whole traffic, with the car and the van that follow the lorries: the same story, a little more of it.
    const all = runDesign(crossing, crossing.solution, 60);
    const ways = [runDesign(way(1), crossing.solution, 60), runDesign(way(-1), crossing.solution, 60)];
    members.forEach((_, i) => expect(all.peaks[i]).toBeLessThanOrEqual(ways[0].peaks[i] + ways[1].peaks[i] + 0.02));
    expect(all.peakUtil).toBeGreaterThan(both.peakUtil);
    expect(all.peakUtil).toBeLessThan(both.peakUtil + 0.06);
    // The bridge works hardest where the lorries meet: in the deck of the summit span, next to a pier.
    const most = members[all.peaks.indexOf(all.peakUtil)];
    expect(most.mat).toBe('road');
    expect(Math.min(most.x1, most.x2) === 40 || Math.max(most.x1, most.x2) === 58).toBe(true);
  });

  it('breaks, where the lorries meet, the bridge that either of them alone would have crossed', () => {
    const forOne = sameEverywhere();
    expect(designCost(forOne)).toBeLessThan(designCost(crossing.solution));
    for (const alone of [runDesign(way(1), forOne, 60), runDesign(way(-1), forOne, 60)]) {
      expect(alone.status).toBe('success');
      expect(alone.breaks.length).toBe(0);
      expect(alone.peakUtil).toBeLessThan(0.75);
    }
    const together = runDesign(crossing, forOne, 60);
    expect(together.status).toBe('failed');
    // It gives way while both lorries are on the summit span: the deck is pulled apart next to a pier.
    const first = together.breaks[0];
    const piece = forOne.members[first.source];
    expect(first.mode).toBe('tension');
    expect(piece.mat).toBe('road');
    expect(Math.min(piece.x1, piece.x2) === 40 || Math.max(piece.x1, piece.x2) === 58).toBe(true);
    const world = new World(crossing, forOne);
    world.advance(first.t);
    for (const v of world.vehicles.slice(0, 2)) {
      expect(v.x).toBeGreaterThan(40);
      expect(v.x).toBeLessThan(58);
    }
    // Two lorries following one another, by contrast, are hardly worse than one.
    const convoy: LevelDef = { ...crossing, vehicles: [crossing.vehicles[0], { ...crossing.vehicles[0], x: -18 }] };
    const following = runDesign(convoy, forOne, 60);
    expect(following.status).toBe('success');
    expect(following.peakUtil).toBeLessThan(0.75);
  });

  it('is saved by a deeper truss under that span alone: half as deep again, its chords work a third less', () => {
    // What each truss asks of its most loaded pieces when the lorries meet, had nothing given way.
    const asked = (design: Design) => {
      const world = new World(crossing, design, { unbreakable: true });
      while (world.status === 'running' && world.time < 60) world.step();
      let deck = 0;
      let chord = 0;
      for (let m = 0; m < world.nMembers; m++) {
        if (world.mFlags[m] & F_DEBRIS) continue;
        const s = design.members[world.mSource[m]];
        if (Math.min(s.x1, s.x2) < 40 || Math.max(s.x1, s.x2) > 58) continue;
        if (s.mat === 'road') deck = Math.max(deck, world.mPeak[m]);
        else if (s.y1 === s.y2) chord = Math.max(chord, world.mPeak[m]);
      }
      return { deck, chord };
    };
    const shallow = asked(sameEverywhere());
    const deep = asked(crossing.solution);
    expect(shallow.deck).toBeGreaterThan(1.05);
    expect(deep.deck).toBeLessThan(0.85);
    // Two metres against three: a lever arm half as long again.
    for (const ratio of [shallow.deck / deep.deck, shallow.chord / deep.chord]) {
      expect(ratio).toBeGreaterThan(1.3);
      expect(ratio).toBeLessThan(1.6);
    }
    // Only the summit span is deeper: under the ramps, the points of the V's stay within 2.5 m of the road.
    for (const m of members) {
      if (m.mat === 'road' || m.y1 !== m.y2) continue;
      const depth = courseHeight(crossing.course!, (m.x1 + m.x2) / 2) - m.y1;
      if (m.x1 > 40 && m.x2 < 58) expect(depth).toBe(3);
      else expect(depth).toBeLessThanOrEqual(2.5);
    }
  });
});
