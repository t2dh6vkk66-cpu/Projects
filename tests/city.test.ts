import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World } from '../src/sim/world';

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);
/** What all the supports carry together, across the bridge and along it. */
const carried = (world: World) => {
  let up = 0;
  let along = 0;
  for (let i = 0; i < world.nNodes; i++) {
    if (!world.fixed[i]) continue;
    up += world.ry[i];
    along += world.rx[i];
  }
  return { up, along };
};

describe('the canal: a bridge that climbs', () => {
  const canal = level('le-canal');

  it('rises three metres in twenty-four, in one straight deck whose joints are off the grid', () => {
    const deck = canal.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(12);
    deck.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(1 / 8, 9));
    expect(deck.some((m) => !Number.isInteger(m.y1))).toBe(true);
  });

  it('carries the bus straight down, while its tyres push the road back with its weight times the slope', () => {
    const world = new World({ ...canal, vehicles: [canal.vehicles[0]] }, canal.solution);
    const bus = world.vehicles[0];
    const R = bus.spec.wheelRadius;
    world.advance(1.2);
    const empty = carried(world);
    let along = 0;
    let borne = 0;
    let grip = 0;
    let looks = 0;
    while (world.status === 'running' && world.time < 30) {
      world.advance(0.05);
      // Wholly on the bridge, at its cruising speed.
      if (bus.x < 7 || bus.x > 17) continue;
      const now = carried(world);
      along += now.along - empty.along;
      borne += now.up - empty.up;
      // What the engine gives: each wheel is driven in proportion to its lag behind the speed asked of it.
      const asked = Math.min(bus.cruise, bus.speedLimit) / R;
      for (let i = 0; i < bus.n; i++) grip += (bus.motorGain * (asked + bus.dir * bus.wOmega[i])) / R;
      looks++;
    }
    expect(world.status).toBe('success');
    expect(looks).toBeGreaterThan(20);
    const weight = vehicleMass(bus.spec) * GRAVITY;
    const slope = Math.atan2(3, 24);
    // A weight stays vertical, slope or no slope: the supports carry all of it, and nothing along the bridge.
    expect(borne / looks / weight).toBeGreaterThan(0.97);
    expect(borne / looks / weight).toBeLessThan(1.03);
    expect(Math.abs(along / looks) / weight).toBeLessThan(0.01);
    // But seen from the road, part of it runs along the deck, and only the grip of the tyres holds it:
    // the weight times the sine of the slope, a tonne and a half here, for as long as the bus climbs.
    expect(grip / looks / (weight * Math.sin(slope))).toBeGreaterThan(0.95);
    expect(grip / looks / (weight * Math.sin(slope))).toBeLessThan(1.25);
    expect((weight * Math.sin(slope)) / GRAVITY).toBeGreaterThan(1500);
    expect((weight * Math.sin(slope)) / GRAVITY).toBeLessThan(1700);
  });
});

describe('the viaduct: tall piers', () => {
  const viaduct = level('le-viaduc');
  /** A truss two metres deep: the tall pier then needs six metres of steel, more than one bar. */
  const shallow = (braced: boolean): Design => {
    const b = new Blueprint(viaduct.anchors).road(0, 0, 40, 0);
    for (let x = 0; x < 40; x += 2) b.steel([x, 0], [x + 1, -2], [x + 2, 0]);
    for (let x = 1; x < 39; x += 2) b.steel([x, -2], [x + 2, -2]);
    b.steel([11, -8], [11, -3], [11, -2]).steel([21, -4], [21, -2]).steel([31, -6], [31, -2]);
    if (braced) b.steel([11, -3], [9, -2]).steel([11, -3], [13, -2]);
    return b.build();
  };

  it('stands on three piers of three heights, the tallest a single bar of the longest steel there is', () => {
    const columns = viaduct.solution.members.filter((m) => m.x1 === m.x2 && m.y1 < -3);
    expect(columns.map((m) => Math.abs(m.y2 - m.y1)).sort()).toEqual([1, 3, 5]);
    const run = runDesign(viaduct, viaduct.solution, 80);
    expect(run.status).toBe('success');
    // The tallest works hardest for what it is: a bar of five metres has a third of the strength of a short one.
    const tall = viaduct.solution.members.findIndex((m) => is(m, 11, -8, 11, -3));
    expect(run.peaks[tall]).toBe(Math.max(...run.peaks));
    expect(run.peaks[tall]).toBeGreaterThan(0.6);
  });

  it('folds at the knee when its tall pier is two bars end to end, and stands when triangles hold that joint', () => {
    const folded = runDesign(viaduct, shallow(false), 80);
    expect(folded.status).toBe('failed');
    const held = runDesign(viaduct, shallow(true), 80);
    expect(held.status).toBe('success');
    expect(held.breaks.length).toBe(0);
  });

  it('leaves the street clear: nothing of the reference bridge is in its gauge', () => {
    const [zone] = viaduct.noBuild!;
    for (const m of viaduct.solution.members) {
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const x = m.x1 + (m.x2 - m.x1) * t;
        const y = m.y1 + (m.y2 - m.y1) * t;
        expect(x > zone.x1 && x < zone.x2 && y > zone.y1 && y < zone.y2).toBe(false);
      }
    }
  });
});

describe('the elevated metro: a train of loads', () => {
  const metro = level('le-metro-aerien');
  /** The reference bridge without the steel that doubles its deck. */
  const plain: Design = { members: metro.solution.members.filter((m) => !(m.mat === 'steel' && m.y1 === 0 && m.y2 === 0)), floats: [] };
  const cars = (n: number): LevelDef => ({ ...metro, vehicles: [{ ...metro.vehicles[0], cars: n }] });

  it('is a train of three cars, as long as the bridge', () => {
    const world = new World(metro, metro.solution);
    expect(world.vehicles.length).toBe(3);
    expect(metro.solution.members.length - plain.members.length).toBe(4);
  });

  it('pulls the deck apart over the pier when the truss is left plain: there the beam arches its back', () => {
    const run = runDesign(metro, plain, 80);
    expect(run.status).toBe('failed');
    const first = plain.members[run.breaks[0].source];
    expect(run.breaks[0].mode).toBe('tension');
    expect(first.mat).toBe('road');
    // One of the two pieces of deck that meet above the pier.
    expect([16, 18]).toContain(Math.min(first.x1, first.x2));
  });

  it('is what the length of the train does: one car alone crosses the plain truss', () => {
    const one = runDesign(cars(1), plain, 80);
    expect(one.status).toBe('success');
    expect(one.breaks.length).toBe(0);
    const three = runDesign(cars(3), plain, 80);
    const overPier = plain.members.findIndex((m) => m.mat === 'road' && is(m, 16, 0, 18, 0));
    // The same piece of deck: much more loaded when the train covers both spans than under a single car.
    expect(one.peaks[overPier]).toBeLessThan(0.85);
    expect(three.peaks[overPier]).toBeGreaterThan(one.peaks[overPier] + 0.15);
  });

  it('holds once the deck is doubled with steel where it is pulled', () => {
    const run = runDesign(metro, metro.solution, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(Math.max(...run.peaks)).toBeLessThan(0.7);
  });
});

describe('two decks: the load on its way down', () => {
  const two = level('deux-etages');

  it('runs the metro above the road, each on its own floor, at the same time', () => {
    const world = new World(two, two.solution);
    const [lead] = world.vehicles;
    const van = world.vehicles.find((v) => v.spec.id === 'van')!;
    expect(lead.spec.id).toBe('metro');
    expect(lead.y - van.y).toBeGreaterThan(4.5);
    let together = 0;
    while (world.status === 'running' && world.time < 40) {
      world.advance(0.1);
      if (lead.x > 2 && lead.x < 34 && van.x > 2 && van.x < 34) together++;
    }
    expect(world.status).toBe('success');
    expect(world.bumps).toBe(0);
    // More than two seconds with the train and the van on the bridge together.
    expect(together).toBeGreaterThan(20);
  });

  it('brings everything down to the piers and the quays: the supports carry, at each instant, what stands on the two decks', () => {
    const world = new World(two, two.solution);
    world.advance(1.2);
    const empty = carried(world).up;
    const span = 36;
    let looks = 0;
    let most = 0;
    let worst = 0;
    while (world.status === 'running' && world.time < 40) {
      world.advance(0.05);
      // Count the vehicles wholly on the bridge; skip the instants when one is half on a quay.
      let on = 0;
      let astride = false;
      for (const v of world.vehicles) {
        const reach = Math.max(...Array.from(v.axleX, Math.abs)) + v.spec.wheelRadius;
        if (v.x - reach > 0 && v.x + reach < span) on += vehicleMass(v.spec) * GRAVITY;
        else if (v.x + reach > 0 && v.x - reach < span) astride = true;
      }
      if (astride || on === 0) continue;
      const borne = carried(world).up - empty;
      worst = Math.max(worst, Math.abs(borne / on - 1));
      most = Math.max(most, on);
      looks++;
    }
    expect(world.status).toBe('success');
    expect(looks).toBeGreaterThan(5);
    // Never more than a few per cent of bounce between what rolls above and what the ground receives below.
    expect(worst).toBeLessThan(0.08);
    // And among those instants, the whole train on the bridge at once: 44 tonnes on posts, on a road bridge, on piers.
    expect(most / GRAVITY).toBeGreaterThan(44000);
  });

  it('needs the posts: without them the track has nothing under it', () => {
    const noPosts: Design = { members: two.solution.members.filter((m) => !(m.x1 === m.x2 && m.mat === 'steel' && Math.abs(m.y2 - m.y1) === 5)), floats: [] };
    expect(two.solution.members.length - noPosts.members.length).toBe(17);
    expect(runDesign(two, noPosts, 80).status).toBe('failed');
  });

  it('loads the bridge under the road with the train too: its piers work harder than under the road traffic alone', () => {
    const roadOnly: LevelDef = { ...two, vehicles: two.vehicles.filter((v) => v.type !== 'metro') };
    const quiet = runDesign(roadOnly, two.solution, 80);
    const busy = runDesign(two, two.solution, 80);
    expect(quiet.status).toBe('success');
    // The diagonals that stand on the pier anchors.
    const onPiers = two.solution.members.map((m, i) => ({ m, i })).filter(({ m }) => m.mat === 'steel' && ((m.y1 === -2 && m.y2 === 0) || (m.y1 === 0 && m.y2 === -2)) && [11, 13, 23, 25].some((x) => m.x1 === x || m.x2 === x));
    expect(onPiers.length).toBeGreaterThan(3);
    for (const { i } of onPiers) expect(busy.peaks[i]).toBeGreaterThan(quiet.peaks[i] * 2);
  });
});
