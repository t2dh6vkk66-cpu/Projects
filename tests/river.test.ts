import { describe, expect, it, vi } from 'vitest';
import { finishBackX, finishX, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { CHANNEL, CROSSING_ROAD, LAKE, LAKE_ARMS, LAKE_CLIFFS, LAKE_FLOATS, SWELL, SWELL_LAKE, channelTruss, lakeRoad, lakeViaduct, pontoons, swellBridge } from '../src/data/levels-river';
import { allowances } from '../src/data/limits';
import { deckOnTruss } from '../src/data/trusses';
import { sky } from '../src/data/weather';
import { Blueprint, designCost, memberLength } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { FLOAT_DROP, FLOAT_RADIUS, FLOAT_WIDTH } from '../src/sim/materials';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { F_DEBRIS, GRAVITY, RHO_WATER, World, courseHeight } from '../src/sim/world';

// A hundred metres of bridge crossed several times over in a test: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);

describe('Archimedes: two pontoons on calm water', () => {
  const lake = level('archimede');
  const d = lake.solution;
  const every = (step: number, length: number, first = 2) => Array.from({ length: Math.ceil((length - first) / step) }, (_, i) => first + step * i);
  /** What the water pushes a float up with, from how deep its joint sits: the weight of the water it displaces. */
  const lift = (y: number) => {
    const r = FLOAT_RADIUS;
    const h = Math.min(2 * r, Math.max(0, lake.water!.level - (y - FLOAT_DROP - r)));
    const area = r * r * Math.acos(Math.max(-1, Math.min(1, (r - h) / r))) - (r - h) * Math.sqrt(Math.max(0, r * r - (r - h) ** 2));
    return RHO_WATER * GRAVITY * area * FLOAT_WIDTH;
  };
  const lifted = (world: World) => d.floats.reduce((sum, f) => sum + lift(world.y[world.nodeAt(f.x, f.y)]), 0);
  const held = (world: World) => {
    let up = 0;
    for (let i = 0; i < world.nNodes; i++) if (world.fixed[i]) up += world.ry[i];
    return up;
  };

  it('is a lake with an island in the middle: a pontoon of 24 m, a hill of 2.5 m, a pontoon of 32 m', () => {
    expect(LAKE_ARMS).toEqual([
      [0, 24],
      [58, 90],
    ]);
    expect(d.members.every((m) => m.mat === 'road' && m.y1 === 0 && m.y2 === 0)).toBe(true);
    expect(d.members.length).toBe(12 + 16);
    expect(lake.materials).toEqual(['road']);
    expect(lake.floats).toBe(true);
    expect(Math.max(...lake.course!.map(([, y]) => y))).toBe(2.5);
    // Nothing but floats: two under the first pontoon, eight under the second.
    expect(d).toEqual(pontoons([8, 16], every(4, 32)));
    expect(d.floats.filter((f) => f.x < 24).length).toBe(2);
    expect(d.floats.filter((f) => f.x > 58).length).toBe(8);
  });

  it('sends a scooter from the shore over both pontoons, and a car from the island over the second one only', () => {
    const [a, b] = lake.vehicles;
    expect(a.type).toBe('scooter');
    expect(b.type).toBe('car');
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(50);
    expect(b.x).toBeLessThan(58);
    const world = new World(lake, d);
    const [scooter, car] = world.vehicles;
    const start = scooter.y;
    let top = -Infinity;
    let together = 0;
    let carOnFirst = false;
    let gap = Infinity;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.02);
      top = Math.max(top, scooter.y);
      if (car.x < 50) carOnFirst = true;
      if (scooter.x > 58 && scooter.x < 90 && car.x > 58 && car.x < 90) together += 0.02;
      if (car.state === 'driving') gap = Math.min(gap, car.x - scooter.x);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(world.bumps).toBe(0);
    expect(carOnFirst).toBe(false);
    // The scooter has climbed the hill of the island, and the car pulled out just ahead of it:
    // they are on the second pontoon together for a moment, a few metres apart.
    expect(top - start).toBeGreaterThan(2.3);
    expect(together).toBeGreaterThan(1);
    expect(gap).toBeGreaterThan(4);
    expect(gap).toBeLessThan(16);
  });

  it('floats: at rest the water carries the two pontoons, by the weight of the water their floats displace', () => {
    const world = new World(lake, d);
    world.advance(1.3);
    let weight = 0;
    for (let i = 0; i < world.nNodes; i++) weight += world.gmass[i] * world.gravity;
    // The floats and the four anchors hold the bridge up between them, to within half a per cent…
    expect(Math.abs(lifted(world) + held(world) - weight) / weight).toBeLessThan(0.005);
    // … and the floats do nine tenths of it. One that carries four metres of deck sits 18 cm deep in
    // the water; one that carries eight, 28 cm: more load, more water displaced.
    expect(lifted(world) / weight).toBeGreaterThan(0.88);
    const draught = (x: number) => lake.water!.level - (world.y[world.nodeAt(x, 0)] - FLOAT_DROP - FLOAT_RADIUS);
    expect(draught(64)).toBeGreaterThan(0.15);
    expect(draught(64)).toBeLessThan(0.21);
    expect(draught(8)).toBeGreaterThan(0.24);
    expect(draught(8)).toBeLessThan(0.32);
  });

  it('sinks under the car by just as much as it takes to displace the weight of the car', () => {
    const world = new World(lake, d);
    world.advance(1.3);
    const before = lifted(world);
    const rest = d.floats.map((f) => world.y[world.nodeAt(f.x, f.y)]);
    const deepest = d.floats.map(() => 0);
    const [scooter, car] = world.vehicles;
    let more = NaN;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.02);
      d.floats.forEach((f, i) => (deepest[i] = Math.max(deepest[i], rest[i] - world.y[world.nodeAt(f.x, f.y)])));
      // The car in the middle of the second pontoon, the scooter still on the island.
      if (Number.isNaN(more) && car.x > 74 && scooter.x < 58) more = lifted(world) - before;
    }
    const weight = vehicleMass(car.spec) * GRAVITY;
    expect(weight).toBeGreaterThan(11e3);
    expect(Math.abs(more - weight) / weight).toBeLessThan(0.06);
    // Each float of the second pontoon goes down 13 to 21 cm as the car passes; those under the scooter, 4 cm.
    const under = (from: number, to: number) => deepest.filter((_, i) => d.floats[i].x > from && d.floats[i].x < to);
    expect(Math.max(...under(58, 90))).toBeGreaterThan(0.15);
    expect(Math.max(...under(58, 90))).toBeLessThan(0.26);
    expect(Math.min(...under(58, 90))).toBeGreaterThan(0.1);
    expect(Math.max(...under(0, 24))).toBeLessThan(0.07);
    // A float could displace seven and a half tonnes of water: the car is far from drowning one.
    expect(lift(-100) / GRAVITY).toBeGreaterThan(7500);
  });

  it('needs a float every four metres under the car, and half as many under the scooter: the third star is to see who drives where', () => {
    const run = (design: typeof d) => runDesign(lake, design, 60);
    const ok = (design: typeof d) => {
      const r = run(design);
      return r.status === 'success' && r.breaks.length === 0;
    };
    const reference = run(d);
    expect(reference.status).toBe('success');
    expect(reference.peakUtil).toBeLessThan(0.9);
    // Under the car, floats eight or six metres apart let the deck fold.
    expect(ok(pontoons([8, 16], [8, 16, 24]))).toBe(false);
    expect(ok(pontoons([8, 16], [4, 10, 16, 22, 28]))).toBe(false);
    // Under the scooter, six times lighter, two floats do; a float every four metres there is money in the water, and more floats than the site has.
    const same = pontoons(every(4, 24), every(4, 32));
    expect(ok(same)).toBe(true);
    expect(designCost(same)).toBeGreaterThan(lake.expertBudget);
    // And the site has ten floats, no more: the same float every four metres under both pontoons would take fourteen.
    expect(lake.limits).toEqual({ float: { pieces: 10 } });
    expect(allowances(lake.limits, d)[0]).toMatchObject({ pick: 'float', max: 10, used: 10, left: 0 });
    expect(same.floats.length).toBe(14);
    expect(designCost(same)).toBeLessThanOrEqual(lake.budget);
    expect(designCost(d)).toBeLessThanOrEqual(lake.expertBudget);
    // And nothing at all under either pontoon sends the car to the bottom.
    const bare = run(pontoons([], []));
    expect(bare.status).toBe('failed');
    expect(bare.failReason).toBe('water');
  });
});

describe('the swell: a floating bridge two waves long', () => {
  const lake = level('la-houle');
  const calm: LevelDef = { ...lake, water: { ...SWELL, waveAmp: 0 } };
  const gentle: LevelDef = { ...lake, water: { ...SWELL, waveAmp: 0.3 } };
  /** The bridge with nobody on it: what breaks, or how far its deck rides the swell and how loaded its chords and its deck get. */
  const ride = (lv: LevelDef, d: Design, seconds = 40) => {
    const broken = new World({ ...lv, vehicles: [] }, d);
    broken.advance(seconds);
    const world = new World({ ...lv, vehicles: [] }, d, { unbreakable: true });
    world.advance(10);
    const nodes = [8, 16, 32, 48].map((x) => world.nodeAt(x, 0));
    const hi = nodes.map(() => -Infinity);
    const lo = nodes.map(() => Infinity);
    for (let k = 0; k < 1200; k++) {
      world.advance(0.025);
      nodes.forEach((n, i) => {
        hi[i] = Math.max(hi[i], world.y[n]);
        lo[i] = Math.min(lo[i], world.y[n]);
      });
    }
    const sway = nodes.map((_, i) => (hi[i] - lo[i]) / 2);
    let chord = 0;
    let deck = 0;
    for (let m = 0; m < broken.nMembers; m++) {
      if (broken.mFlags[m] & F_DEBRIS) continue;
      const s = d.members[broken.mSource[m]];
      if (s.mat === 'road') deck = Math.max(deck, broken.mPeak[m]);
      else if (s.y1 === s.y2) chord = Math.max(chord, broken.mPeak[m]);
    }
    return { breaks: broken.breaks.map((b) => d.members[b.source]), most: Math.max(...sway), least: Math.min(...sway), chord, deck };
  };
  const crossed = (lv: LevelDef, d: Design) => {
    const run = runDesign(lv, d, 60);
    return run.status === 'success' && run.breaks.length === 0 ? run.peakUtil : Infinity;
  };

  it('is sixty-four metres of lake under a swell of 1.2 m from trough to crest, two of whose waves fit under the bridge', () => {
    expect(lake.water).toEqual(SWELL);
    expect(SWELL_LAKE).toBe(64);
    expect(SWELL_LAKE / SWELL.waveLength).toBe(2);
    expect(2 * SWELL.waveAmp).toBeCloseTo(1.2, 9);
    // A wave of that length on deep water takes about that long to pass: the square root of 2 π L / g.
    expect(Math.abs(SWELL.wavePeriod - Math.sqrt((2 * Math.PI * SWELL.waveLength) / 9.81))).toBeLessThan(0.1);
    const deck = lake.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(32);
    expect(deck.every((m) => m.y1 === 0 && m.y2 === 0)).toBe(true);
    // The reference bridge: a float every four metres, and a wooden truss one metre high from shore to shore.
    expect(lake.solution).toEqual(swellBridge(4, 1));
    expect(lake.solution.floats.length).toBe(15);
    expect(lake.solution.members.every((m) => m.mat === 'road' || m.mat === 'wood')).toBe(true);
    // The road comes down four metres to the shore and climbs four on the other side.
    const world = new World(lake, lake.solution);
    const van = world.vehicles[0];
    const start = van.y;
    let lowest = Infinity;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.05);
      lowest = Math.min(lowest, van.y);
    }
    expect(world.status).toBe('success');
    expect(start - lowest).toBeGreaterThan(3.8);
    expect(Math.abs(van.y - start)).toBeLessThan(0.3);
  });

  it('would be crossed on calm water by a deck on floats close enough together; a truss lets them stand further apart', () => {
    // A float under every joint: the van gets across, with little to spare. Every four metres: the deck folds under it.
    expect(crossed(calm, swellBridge(2, 0))).toBeLessThan(0.9);
    expect(crossed(calm, swellBridge(4, 0))).toBe(Infinity);
    expect(crossed(calm, swellBridge(4, 1))).toBeLessThan(0.55);
    // And the water does nothing to the bridge: it lies still.
    const still = ride(calm, swellBridge(4, 1));
    expect(still.most).toBeLessThan(0.03);
    expect(still.chord).toBeLessThan(0.08);
  });

  it('breaks a deck that merely floats, with nobody on it, next to a shore: there the land is still and the bridge is not', () => {
    for (const every of [2, 4]) {
      const bare = ride(lake, swellBridge(every, 0));
      expect(bare.breaks.length).toBeGreaterThan(0);
      const first = bare.breaks[0];
      expect(first.mat).toBe('road');
      expect(Math.min(first.x1, first.x2) <= 4 || Math.max(first.x1, first.x2) >= SWELL_LAKE - 4).toBe(true);
      // Left alone, such a deck goes up and down with the water under it, almost all the way.
      expect(bare.most).toBeGreaterThan(0.5);
    }
    // In a swell half as high it survives, bent to two thirds of what it can take and more.
    const half = ride(gentle, swellBridge(4, 0));
    expect(half.breaks.length).toBe(0);
    expect(half.deck).toBeGreaterThan(0.6);
  });

  it('is held in one piece by a truss: the bridge rides little more than half the swell, and the swell alone takes three quarters of the strength of its chords', () => {
    const beam = ride(lake, lake.solution);
    expect(beam.breaks.length).toBe(0);
    // The water goes up and down 0.6 m; the bridge, 0.33 to 0.37 m.
    expect(beam.most).toBeLessThan(0.42);
    expect(beam.least).toBeGreaterThan(0.28);
    expect(beam.chord).toBeGreaterThan(0.68);
    expect(beam.chord).toBeLessThan(0.8);
    // The van and the car add next to nothing: the swell is the load.
    const run = runDesign(lake, lake.solution, 60);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(beam.chord - 0.01);
    expect(run.peakUtil).toBeLessThan(beam.chord + 0.05);
    const most = lake.solution.members[run.peaks.indexOf(run.peakUtil)];
    expect(most.mat).toBe('wood');
    expect(most.y1).toBe(1);
    expect(most.y2).toBe(1);
    // Half the swell: half the effort, and the vehicles count again.
    const less = ride(gentle, lake.solution);
    expect(less.chord / beam.chord).toBeGreaterThan(0.4);
    expect(less.chord / beam.chord).toBeLessThan(0.6);
  });

  it('moves half as much with a truss twice as high, whose chords work less', () => {
    const low = ride(lake, swellBridge(4, 1));
    const high = ride(lake, swellBridge(4, 2));
    expect(high.breaks.length).toBe(0);
    expect(high.most / low.most).toBeGreaterThan(0.45);
    expect(high.most / low.most).toBeLessThan(0.7);
    expect(high.chord).toBeLessThan(low.chord - 0.1);
    expect(crossed(lake, swellBridge(4, 2))).toBeLessThan(0.72);
  });

  it('does as well on half as many floats, and no longer on a quarter of them', () => {
    // The idea of the third star: so stiff a beam shares each load between floats that stand far apart.
    const thrifty = swellBridge(8, 1);
    expect(thrifty.floats.length).toBe(7);
    expect(designCost(thrifty)).toBeLessThanOrEqual(lake.expertBudget);
    expect(designCost(thrifty)).toBeGreaterThan(lake.expertBudget * 0.92);
    expect(crossed(lake, thrifty)).toBeLessThan(0.8);
    expect(crossed(lake, swellBridge(16, 1))).toBe(Infinity);
  });
});

describe('the channel: a truss over the deck', () => {
  const site = level('le-chenal');
  const d = site.solution;
  const { from, to, deck } = CHANNEL;
  const mid = (from + to) / 2;
  const overChannel = (m: DesignMember) => Math.min(m.x1, m.x2) >= from;
  /** What a piece of the channel span is. */
  const kind = (m: DesignMember): 'deck' | 'chord' | 'post' | 'cable' => (m.mat === 'road' ? 'deck' : m.mat === 'cable' ? 'cable' : m.x1 === m.x2 ? 'post' : 'chord');
  /** The reference ramp, with another truss over the channel. */
  const withTruss = (steelPosts: number, crossed: number): Design => {
    const b = new Blueprint(site.anchors);
    for (const m of d.members) if (!overChannel(m)) b.add(m.mat, m.x1, m.y1, m.x2, m.y2);
    channelTruss(b, steelPosts, crossed);
    return b.build();
  };
  /** A crossing of a design, with the hardest pull and the hardest push each of its pieces has known, N. */
  const efforts = (design: Design) => {
    const world = new World(site, design);
    const pull = design.members.map(() => 0);
    const push = design.members.map(() => 0);
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.01);
      for (let m = 0; m < world.nMembers; m++) {
        if (world.mFlags[m] & F_DEBRIS) continue;
        const s = world.mSource[m];
        pull[s] = Math.max(pull[s], world.mForce[m]);
        push[s] = Math.max(push[s], -world.mForce[m]);
      }
    }
    return { world, pull, push };
  };

  it('climbs six metres on a ramp of 24 m, then crosses 32 m in one span to the plateau, with nothing in the channel', () => {
    const rampDeck = d.members.filter((m) => m.mat === 'road' && !overChannel(m));
    expect(rampDeck.length).toBe(12);
    rampDeck.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(1 / 4, 9));
    const spanDeck = d.members.filter((m) => m.mat === 'road' && overChannel(m));
    expect(spanDeck.length).toBe(16);
    expect(spanDeck.every((m) => m.y1 === deck && m.y2 === deck)).toBe(true);
    expect([from, to, deck]).toEqual([28, 60, 6]);
    // The channel: from pier to cliff, from the river bed to just under the deck. Nothing of the bridge is in it.
    const [zone] = site.noBuild!;
    expect(zone.x1).toBeGreaterThan(from);
    expect(zone.x1).toBeLessThan(from + 1);
    expect(zone.x2).toBeGreaterThan(to - 1);
    expect(zone.x2).toBeLessThan(to);
    expect(zone.y2).toBeGreaterThan(deck - 0.6);
    expect(zone.y2).toBeLessThan(deck);
    for (const m of d.members) {
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const x = m.x1 + (m.x2 - m.x1) * t;
        const y = m.y1 + (m.y2 - m.y1) * t;
        expect(x > zone.x1 && x < zone.x2 && y > zone.y1 && y < zone.y2).toBe(false);
      }
    }
    // Everything that carries the channel span stands on the deck, not under it.
    for (const m of d.members) if (overChannel(m)) expect(Math.min(m.y1, m.y2)).toBeGreaterThanOrEqual(deck);
    // The van ends six metres above where it set off.
    const world = new World(site, d);
    const van = world.vehicles[0];
    const start = van.y;
    while (world.status === 'running' && world.time < 60) world.advance(0.05);
    expect(world.status).toBe('success');
    expect(van.y - start).toBeGreaterThan(5.8);
    expect(van.y - start).toBeLessThan(6.2);
  });

  it('works each material the way it likes: the top chord is only ever pushed, the cables only ever pulled, the posts pushed', () => {
    const { world, pull, push } = efforts(d);
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    const of = (k: string) => d.members.map((m, i) => ({ m, i })).filter(({ m }) => overChannel(m) && kind(m) === k);
    for (const { i } of of('chord')) expect(pull[i]).toBeLessThan(1000);
    expect(Math.max(...of('chord').map(({ i }) => push[i]))).toBeGreaterThan(150e3);
    for (const { i } of of('cable')) expect(push[i]).toBe(0);
    expect(Math.max(...of('cable').map(({ i }) => pull[i]))).toBeGreaterThan(50e3);
    // The deck is the bottom chord: pulled, hardest in the middle of the span.
    const bottom = of('deck').sort((a, b) => pull[b.i] - pull[a.i])[0].m;
    expect(Math.abs((bottom.x1 + bottom.x2) / 2 - mid)).toBeLessThan(5);
    // The posts: pushed three times as hard six metres from a support as in the middle, where a
    // wooden post three metres long (it buckles at 35 kN) has strength to spare.
    const post = (x: number) => push[of('post').find(({ m }) => m.x1 === x)!.i];
    expect(post(from + 6)).toBeGreaterThan(36e3);
    expect(post(to - 6)).toBeGreaterThan(36e3);
    expect(post(mid)).toBeLessThan(18e3);
    expect(Math.max(post(from + 6), post(to - 6)) / post(mid)).toBeGreaterThan(2.5);
    for (const { m } of of('post')) expect(m.mat).toBe(Math.min(m.x1 - from, to - m.x1) <= 10 ? 'steel' : 'wood');
  });

  it('buckles a wooden post next to a support, and holds with steel there and wood in the middle', () => {
    const wooden = withTruss(0, 6);
    const run = runDesign(site, wooden, 60);
    expect(run.status).toBe('failed');
    const first = wooden.members[run.breaks[0].source];
    expect(run.breaks[0].mode).toBe('buckling');
    expect(first.mat).toBe('wood');
    expect(first.x1).toBe(first.x2);
    expect(Math.min(first.x1 - from, to - first.x1)).toBeLessThanOrEqual(8);
    // Steel for the posts within six metres of a support is not enough; within ten, it is.
    expect(runDesign(site, withTruss(6, 6), 60).status).toBe('failed');
    const reference = runDesign(site, withTruss(10, 6), 60);
    expect(reference.status).toBe('success');
    expect(reference.breaks.length).toBe(0);
    expect(withTruss(10, 6)).toEqual(d);
  });

  it('needs its cables crossed near mid-span: a load that rolls turns the effort round there, and a cable holds one way only', () => {
    // Cables that all come down towards mid-span carry the bridge's own weight, and fold under the van.
    for (const crossed of [0, 2]) {
      const design = withTruss(10, crossed);
      const run = runDesign(site, design, 60);
      expect(run.status).toBe('failed');
      const first = design.members[run.breaks[0].source];
      expect(first.mat).toBe('road');
      expect(run.breaks[0].mode).toBe('bending');
      expect(Math.abs((first.x1 + first.x2) / 2 - mid)).toBeLessThan(6);
    }
    expect(runDesign(site, withTruss(10, 4), 60).status).toBe('success');
    // Crossed in every panel: the cables that come down away from mid-span pull in the six middle
    // panels, and hang slack in the others.
    const all = withTruss(10, 99);
    const { world, pull } = efforts(all);
    expect(world.status).toBe('success');
    const counters = all.members.map((m, i) => ({ m, i })).filter(({ m }) => {
      if (!overChannel(m) || m.mat !== 'cable') return false;
      const [topX, footX] = m.y1 > m.y2 ? [m.x1, m.x2] : [m.x2, m.x1];
      return Math.abs(footX - mid) > Math.abs(topX - mid);
    });
    expect(counters.length).toBe(14);
    const near = counters.filter(({ m }) => Math.abs((m.x1 + m.x2) / 2 - mid) < 6);
    const far = counters.filter(({ m }) => Math.abs((m.x1 + m.x2) / 2 - mid) > 6);
    expect(near.length).toBe(6);
    expect(Math.max(...near.map(({ i }) => pull[i]))).toBeGreaterThan(10e3);
    for (const { i } of far) expect(pull[i]).toBeLessThan(2e3);
  });

  it('stands its ramp on struts from the bank, two rocks and the pier: each is pushed, none pulled, and the deck alone does not cross the channel', () => {
    const { pull, push } = efforts(d);
    const struts = d.members.map((m, i) => ({ m, i })).filter(({ m }) => !overChannel(m) && m.mat === 'steel');
    expect(struts.length).toBe(11);
    for (const { i } of struts) {
      expect(pull[i]).toBeLessThan(1500);
      expect(push[i]).toBeGreaterThan(8e3);
    }
    // Every joint of the ramp's deck has its strut.
    for (let x = 2; x < 24; x += 2) expect(struts.some(({ m }) => (m.x1 === x && m.y1 === x / 4) || (m.x2 === x && m.y2 === x / 4)), `joint at ${x}`).toBe(true);
    const bare: Design = { members: d.members.filter((m) => !overChannel(m) || m.mat === 'road'), floats: [] };
    const run = runDesign(site, bare, 60);
    expect(run.status).toBe('failed');
    expect(bare.members[run.breaks[0].source].x1).toBeGreaterThanOrEqual(from);
    // The idea of the third star: a strut of three metres or so is short enough for wood (it buckles
    // at 31 to 35 kN, and the van asks 37 kN of the most loaded strut only, a long one).
    const short = struts.filter(({ m }) => memberLength(m) < 3.3);
    expect(short.length).toBe(5);
    for (const { i } of short) expect(push[i]).toBeLessThan(30e3);
    const thrifty: Design = { members: d.members.map((m, i) => (short.some((q) => q.i === i) ? { ...m, mat: 'wood' as const } : m)), floats: [] };
    const saved = runDesign(site, thrifty, 60);
    expect(saved.status).toBe('success');
    expect(saved.breaks.length).toBe(0);
    expect(saved.peakUtil).toBeLessThan(0.9);
    expect(designCost(thrifty)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(d)).toBeGreaterThan(site.expertBudget);
  });
});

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

describe('the crossing: its third star', () => {
  const site = level('le-croisement');
  it('is won by reading the loads: the steel bars that never pass a tenth of their strength can be wood, and no others', () => {
    const d = site.solution;
    const test = runDesign(site, d, 90);
    expect(test.status).toBe('success');
    const swap = (limit: number): Design => ({ floats: [], members: d.members.map((m, i) => (m.mat === 'steel' && test.peaks[i] < limit && memberLength(m) <= 4.01 ? { ...m, mat: 'wood' as const } : m)) });
    const green = swap(0.1);
    expect(green.members.filter((m) => m.mat === 'wood').length).toBe(15);
    const run = runDesign(site, green, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.9);
    expect(site.expertBudget / designCost(green)).toBeGreaterThan(1.05);
    expect(site.expertBudget / designCost(green)).toBeLessThan(1.08);
    expect(designCost(d)).toBeGreaterThan(site.expertBudget);
    // Bars that reach 15 % are too much for wood: one of them buckles under the first lorry.
    const greedy = runDesign(site, swap(0.15), 90);
    expect(greedy.status).toBe('failed');
    expect(greedy.breaks[0].mode).toBe('buckling');
  });
});

describe('the descent to the lake: a road on stilts that float', () => {
  const lake = level('la-descente-au-lac');
  const ref = lake.solution;
  const built = (o: { posts: boolean; legs: boolean; keel: boolean; every?: number }) => lakeViaduct(o);
  /** How far the floats go, across and down, in a test where nothing can break. */
  const drift = (d: Design, seconds: number) => {
    const world = new World(lake, d, { unbreakable: true });
    world.advance(1.5);
    const nodes = d.floats.map((f) => world.nodeAt(f.x, f.y));
    const x0 = nodes.map((n) => world.x[n]);
    const y0 = nodes.map((n) => world.y[n]);
    let across = 0;
    let down = 0;
    while (world.status === 'running' && world.time < seconds) {
      world.advance(0.05);
      nodes.forEach((n, i) => {
        across = Math.max(across, Math.abs(world.x[n] - x0[i]));
        down = Math.max(down, y0[i] - world.y[n]);
      });
    }
    return { across, down };
  };
  /** The mass of the water the floats displace, kg. */
  const displaced = (world: World) => {
    let volume = 0;
    for (let i = 0; i < world.nNodes; i++) {
      if (!world.floatR[i]) continue;
      const r = FLOAT_RADIUS;
      const h = Math.max(0, Math.min(2 * r, lake.water!.level - (world.y[i] - FLOAT_DROP - r)));
      volume += (r * r * Math.acos(Math.max(-1, Math.min(1, (r - h) / r))) - (r - h) * Math.sqrt(Math.max(0, r * r - (r - h) ** 2))) * FLOAT_WIDTH;
    }
    return volume * RHO_WATER;
  };

  it('comes down four metres in sixteen, runs level three metres over its floats, and climbs four metres in sixteen: 72 m with no rock but the two cliffs', () => {
    expect(lake.rev).toBe(2);
    expect(LAKE).toEqual({ length: 72, top: 7, low: 3, ramp: 16 });
    expect(lakeRoad(0)).toBe(7);
    expect(lakeRoad(16)).toBe(3);
    expect(lakeRoad(36)).toBe(3);
    expect(lakeRoad(72)).toBe(7);
    const deck = ref.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(36);
    expect(deck.filter((m) => Math.abs(Math.abs((m.y2 - m.y1) / (m.x2 - m.x1)) - 0.25) < 1e-9).length).toBe(16);
    // Two anchors on each cliff: the road's, and one four metres under it. Nothing else to stand on.
    expect(lake.anchors.length).toBe(4);
    expect(LAKE_CLIFFS.map(([, y]) => lakeRoad(0) - y)).toEqual([4, 4]);
    // The road comes to the cliff from eleven metres up, at the slope of the ramp: the crest is on the rock.
    const course = lake.course!;
    const edge = course.findIndex(([x]) => x === 0);
    expect((course[edge][1] - course[edge - 1][1]) / (course[edge][0] - course[edge - 1][0])).toBeCloseTo(-0.25, 9);
    expect(course[0][1] - lakeRoad(36)).toBe(8);
    // Fifteen floats, one every four metres from 8 m off each cliff; next to the cliffs the road is out of their reach.
    expect(LAKE_FLOATS.length).toBe(15);
    expect(ref.floats.map((f) => f.x)).toEqual(LAKE_FLOATS);
    expect(ref.members.some((m) => (m.x1 === 6 && m.y1 === lakeRoad(6)) || (m.x2 === 6 && m.y2 === lakeRoad(6)) ? m.mat !== 'road' : false)).toBe(false);
  });

  it('stands on posts alone until the floats wander: they hold nothing sideways, drift two metres, and the road comes down', () => {
    const posts = built({ posts: true, legs: false, keel: false });
    const rest = new World({ ...lake, vehicles: [] }, posts);
    rest.advance(4);
    expect(rest.breaks.length).toBe(0);
    const wandering = drift(posts, 12);
    expect(wandering.across).toBeGreaterThan(1.5);
    const run = runDesign(lake, posts, 80);
    expect(run.status).toBe('failed');
    // Not at once: the car is two thirds of the way across when the first piece gives.
    expect(run.breaks[0].t).toBeGreaterThan(10);
    expect(run.breaks[0].mode).toBe('bending');
    // A keel between the floats does not stop them: a row of posts on a bar is still a row of posts.
    expect(runDesign(lake, built({ posts: true, legs: false, keel: true }), 80).status).toBe('failed');
  });

  it('is held by triangles: two legs from each float to the joints on either side, and the floats stay within a hand of their place', () => {
    const fans = built({ posts: true, legs: true, keel: false });
    const held = drift(fans, 30);
    expect(held.across).toBeLessThan(0.25);
    const run = runDesign(lake, fans, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    // It crosses, but on the edge: each float sinks alone under the car.
    expect(run.peakUtil).toBeGreaterThan(0.93);
    expect(held.down).toBeGreaterThan(0.16);
  });

  it('shares the car among all its floats once a keel joins them: the most a float goes down is 14 cm, and the bridge works at 85 %', () => {
    const run = runDesign(lake, ref, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.78);
    expect(run.peakUtil).toBeLessThan(0.9);
    const together = drift(ref, 30);
    expect(together.across).toBeLessThan(0.08);
    expect(together.down).toBeLessThan(0.16);
    expect(together.down).toBeLessThan(drift(built({ posts: true, legs: true, keel: false }), 30).down - 0.02);
    // The pieces that work hardest are the deck next to the cliffs, where what floats meets what does not.
    const worst = ref.members[Array.from(run.peaks).indexOf(run.peakUtil)];
    expect(worst.mat).toBe('road');
    expect(Math.min(worst.x1, LAKE.length - worst.x2)).toBeLessThan(8);
  });

  it('floats by Archimedes: at rest its floats displace ten tonnes of water; with the car at mid-lake, a car more', () => {
    const calm: LevelDef = { ...lake, water: { ...lake.water!, waveAmp: 0 } };
    const rest = new World({ ...calm, vehicles: [] }, ref);
    rest.advance(12);
    const empty = displaced(rest);
    expect(empty).toBeGreaterThan(9500);
    expect(empty).toBeLessThan(10800);
    const world = new World({ ...calm, vehicles: [lake.vehicles[0]] }, ref);
    const car = world.vehicles[0];
    while (world.status === 'running' && car.x < 36) world.advance(0.02);
    let most = 0;
    for (let k = 0; k < 10; k++) {
      world.advance(0.05);
      most = Math.max(most, displaced(world));
    }
    const mass = vehicleMass(VEHICLE_SPECS.car);
    expect((most - empty) / mass).toBeGreaterThan(0.9);
    expect((most - empty) / mass).toBeLessThan(1.1);
    // Fifteen floats is what the site delivers, and what the bridge needs.
    expect(lake.limits).toEqual({ float: { pieces: 15 } });
    expect(allowances(lake.limits, ref)[0]).toMatchObject({ pick: 'float', max: 15, used: 15, left: 0 });
    // With one float in two, the bridge sits twice as deep at rest, and the car is too much.
    expect(runDesign(lake, built({ posts: true, legs: true, keel: true, every: 2 }), 80).status).toBe('failed');
  });

  it('holds the car on its ramps by the grip of its tyres alone: a quarter of its weight, back on the way down, forward on the way up', () => {
    const world = new World({ ...lake, vehicles: [lake.vehicles[0]] }, ref);
    const car = world.vehicles[0];
    const R = car.spec.wheelRadius;
    const along = vehicleMass(car.spec) * GRAVITY * Math.sin(Math.atan2(1, 4));
    const grip = (from: number, to: number) => {
      let sum = 0;
      let looks = 0;
      while (world.status === 'running' && car.x < to) {
        world.advance(0.02);
        if (car.x < from) continue;
        const asked = Math.min(car.cruise, car.speedLimit) / R;
        for (let i = 0; i < car.n; i++) sum += (car.motorGain * (asked + car.dir * car.wOmega[i])) / R;
        looks++;
      }
      expect(looks).toBeGreaterThan(50);
      return sum / looks;
    };
    const down = grip(2, 14);
    const up = grip(58, 70);
    expect(down / along).toBeLessThan(-0.9);
    expect(down / along).toBeGreaterThan(-1.15);
    expect(up / along).toBeGreaterThan(0.95);
    expect(up / along).toBeLessThan(1.2);
    // 283 kg of the car's 1 168.
    expect(along / GRAVITY).toBeGreaterThan(275);
    expect(along / GRAVITY).toBeLessThan(290);
  });

  it('sits in a game where a wet or a snowy road is climbed less steeply than a dry one: a van takes a slope of one in two dry or in the rain, not on snow', () => {
    // Nine metres to climb on solid ground, at one in two, then at two in five.
    const climb = (slope: number, weather: ReturnType<typeof sky.clear>) => {
      const length = 9 / slope;
      const hill = {
        terrain: [[{ x: -200, y: 0 }, { x: 0, y: 0 }, { x: length, y: 9 }, { x: length + 200, y: 9 }, { x: length + 200, y: -80 }, { x: -200, y: -80 }]],
        anchors: [],
        vehicles: [{ type: 'van' as const, x: -8, goalX: length + 30 }],
        course: [[-200, 0], [0, 0], [length, 9], [length + 200, 9]] as [number, number][],
        grip: weather.grip,
        bounds: { minX: -140, maxX: length + 140, minY: -60, maxY: 60 },
      };
      const world = new World(hill, { members: [], floats: [] });
      while (world.status === 'running' && world.time < 60) world.advance(0.05);
      return world.status;
    };
    expect(climb(0.5, sky.clear())).toBe('success');
    expect(climb(0.5, sky.rain())).toBe('success');
    expect(climb(0.5, sky.snow())).toBe('failed');
    expect(climb(0.4, sky.snow())).toBe('success');
  });

  it('gives its third star for leaving the posts out once the keel is there: each joint of the deck still has a leg or two', () => {
    const lean = built({ posts: false, legs: true, keel: true });
    const run = runDesign(lake, lean, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.94);
    expect(lake.expertBudget / designCost(lean)).toBeGreaterThan(1.05);
    expect(lake.expertBudget / designCost(lean)).toBeLessThan(1.08);
    expect(designCost(ref)).toBeGreaterThan(lake.expertBudget);
    // Without the keel, the legs alone do not do.
    expect(runDesign(lake, built({ posts: false, legs: true, keel: false }), 80).status).toBe('failed');
  });
});
