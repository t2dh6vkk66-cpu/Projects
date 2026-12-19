import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { viaductBridge, type ViaductPlan } from '../src/data/levels-city';
import { EditorModel } from '../src/game/editor';
import { Blueprint, designCost, memberLength, splitLine } from '../src/sim/design';
import { compressionCapacity, MATERIALS } from '../src/sim/materials';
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
  const site = level('le-viaduc');
  const L = 120;
  const build = (plan: ViaductPlan = {}) => viaductBridge(site.anchors, plan).build();
  /** The pieces of a bridge, whichever end each was drawn from. */
  const pieces = (d: Design) =>
    d.members
      .map((m) => {
        const ends = [`${m.x1},${m.y1}`, `${m.x2},${m.y2}`].sort();
        return `${m.mat} ${ends[0]} ${ends[1]}`;
      })
      .sort();
  const metres = (d: Design, mat: string) => d.members.filter((m) => m.mat === mat).reduce((sum, m) => sum + memberLength(m), 0);
  const upright = (m: DesignMember) => m.mat === 'steel' && m.x1 === m.x2;
  /** The first piece to give way, and when. */
  const first = (d: Design) => {
    const run = runDesign(site, d, 90);
    const b = run.breaks[0];
    return { run, piece: b ? d.members[b.source] : null, mode: b?.mode, t: b?.t ?? Infinity };
  };
  /** When the bus, which waits eight metres from the bank, drives onto the bridge. */
  const BUS_ON_BRIDGE = 3.3;

  it('is a hundred and twenty metres above a valley, on three plinths of stone that stop sixteen and twenty-four metres under the road', () => {
    expect(site.rev).toBe(2);
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [0, -10],
      [L, -10],
      ...[
        [30, -16],
        [60, -24],
        [90, -16],
      ].flatMap(([x, y]) => [
        [x - 2, y],
        [x, y],
        [x + 2, y],
      ]),
    ]);
    expect(site.axis).toBe(L / 2);
    expect(site.materials).toEqual(['road', 'steel', 'cable', 'girder']);
    // The valley is thirty metres deep under the middle of the bridge.
    expect(Math.max(...site.terrain[2].map((p) => p.y))).toBe(-30);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['bus', 'truck']);
  });

  it('is built as its hints say: two legs of 4 m bars on each plinth, a rung at every joint, two ties crossed in every panel, a girder and its struts', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    b.add('girder', 0, 0, L, 0);
    for (const [at, foot] of [
      [30, -16],
      [60, -24],
      [90, -16],
    ]) {
      for (const x of [at - 2, at + 2]) for (let y = foot; y < 0; y += 4) b.steel([x, y], [x, y + 4]);
      for (let y = foot + 4; y < 0; y += 4) b.steel([at - 2, y], [at + 2, y]);
      for (let y = foot; y < 0; y += 4) b.cable([at - 2, y], [at + 2, y + 4]).cable([at + 2, y], [at - 2, y + 4]);
      // A strut from each leg, eight metres under the road, to the joint of the deck six metres further.
      b.add('girder', at - 2, -8, at - 8, 0).add('girder', at + 2, -8, at + 8, 0);
    }
    b.add('girder', 0, -10, 8, 0).add('girder', L, -10, L - 8, 0);
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    // The legs: sixteen metres of steel on the side plinths, twenty-four in the middle, in bars of four.
    const legs = site.solution.members.filter(upright);
    expect(legs.length).toBe(2 * (4 + 6 + 4));
    legs.forEach((m) => expect(Math.abs(m.y2 - m.y1)).toBe(4));
    // The girder is never more than fourteen metres from a support to the next.
    const held = [0, 8, 22, 28, 32, 38, 52, 58, 62, 68, 82, 88, 92, 98, 112, L];
    for (const x of held) expect(site.solution.members.some((m) => m.mat !== 'road' && (m.y1 !== 0 || m.y2 !== 0) && ((m.x1 === x && m.y1 === 0) || (m.x2 === x && m.y2 === 0))) || x === 0 || x === L, `support at ${x}`).toBe(true);
    held.slice(1).forEach((x, i) => expect(x - held[i]).toBeLessThanOrEqual(14));
    const run = runDesign(site, site.solution, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.8);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  });

  it('counts the girder: enough for the road and its struts, not for the piers', () => {
    const ration = (site.limits!.girder as { metres: number }).metres;
    expect(ration).toBe(210);
    const used = metres(site.solution, 'girder');
    expect(used).toBeGreaterThan(200);
    expect(used).toBeLessThanOrEqual(ration);
    // Three columns of girder would take fifty-six metres more.
    expect(used + 16 + 24 + 16).toBeGreaterThan(ration + 40);
  });

  it('is what its page of the notebook says of a steel bar: 400 kN up to 3 m, 225 at 4 m, 144 at 5 m', () => {
    const steel = MATERIALS.steel;
    expect(compressionCapacity(steel, 2)).toBe(400e3);
    expect(compressionCapacity(steel, 3)).toBeCloseTo(400e3, 0);
    expect(compressionCapacity(steel, 4)).toBeCloseTo(225e3, 0);
    expect(compressionCapacity(steel, 5)).toBeCloseTo(144e3, 0);
    expect(Math.floor(steel.maxLength)).toBe(5);
    const page = LESSONS.find((l) => l.id === site.lesson)!;
    expect(page.body.join(' ')).toContain('400 kN, jusqu’à 3 m ; à 4 m il lui en reste 225, et à 5 m, sa longueur maximale, 144');
  });

  it('folds like a chain when a pier is a single file of bars: before the bus is even on the bridge', () => {
    const d = build({ legs: 1 });
    expect(d.members.filter(upright).length).toBe(4 + 6 + 4);
    const { run, t } = first(d);
    expect(run.status).toBe('failed');
    expect(t).toBeLessThan(BUS_ON_BRIDGE);
  });

  it('lies down when a pier is a ladder: two legs and their rungs, without ties', () => {
    const { run, t } = first(build({ ties: false }));
    expect(run.status).toBe('failed');
    expect(t).toBeLessThan(BUS_ON_BRIDGE);
  });

  it('needs the rungs as much as the ties: cables alone pull the two legs together', () => {
    const { run, t } = first(build({ rungs: false }));
    expect(run.status).toBe('failed');
    expect(t).toBeLessThan(BUS_ON_BRIDGE);
  });

  it('stands at rest on legs drawn in one stroke, which are bars of 5 m, and buckles as the bus comes to the first pier', () => {
    const d = build({ panel: 5 });
    const legs = d.members.filter(upright);
    expect(Math.max(...legs.map((m) => Math.abs(m.y2 - m.y1)))).toBe(5);
    const { run, piece, mode, t } = first(d);
    expect(run.status).toBe('failed');
    expect(t).toBeGreaterThan(BUS_ON_BRIDGE + 2);
    expect(mode).toBe('buckling');
    expect(upright(piece!)).toBe(true);
    expect(Math.abs(piece!.y2 - piece!.y1)).toBe(5);
    // It is a leg of the first pier.
    expect(piece!.x1).toBeLessThan(L / 2 - 20);
  });

  it('puts the bus on one leg: the strut brings it there, and the bar under the strut carries nine tenths of it more than at rest', () => {
    const d = site.solution;
    const world = new World({ ...site, vehicles: [site.vehicles[0]] }, d, { unbreakable: true });
    const bar = (x: number, low: number): number => {
      for (let m = 0; m < world.nMembers; m++) {
        const q = d.members[world.mSource[m]];
        if (upright(q) && q.x1 === x && Math.min(q.y1, q.y2) === low) return m;
      }
      throw new Error('no such bar');
    };
    const under = bar(28, -12);
    const top = bar(28, -4);
    const foot = bar(28, -16);
    world.advance(1.5);
    const rest = { under: -world.mForce[under], top: -world.mForce[top], foot: -world.mForce[foot] };
    const most = { under: 0, top: 0, foot: 0 };
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.02);
      most.under = Math.max(most.under, -world.mForce[under]);
      most.top = Math.max(most.top, -world.mForce[top]);
      most.foot = Math.max(most.foot, -world.mForce[foot]);
    }
    expect(world.status).toBe('success');
    const weight = vehicleMass(world.vehicles[0].spec) * GRAVITY;
    expect(weight).toBeGreaterThan(125e3);
    expect(most.under - rest.under).toBeGreaterThan(0.85 * weight);
    expect(most.under - rest.under).toBeLessThan(1.05 * weight);
    // Above the strut the leg carries much less; and under it, the ties have passed some on to the other leg by the foot.
    expect(most.top - rest.top).toBeLessThan(0.65 * weight);
    expect(most.foot).toBeLessThan(most.under * 0.9);
    // More than a bar of five metres can take, less than one of four.
    expect(most.under).toBeGreaterThan(144e3);
    expect(most.under).toBeLessThan(225e3 * 0.8);
  });

  it('cannot leave the girder alone between two piers: twenty-six metres are too far, it breaks by bending', () => {
    const d = build({ knees: false });
    const { run, piece, mode, t } = first(d);
    expect(run.status).toBe('failed');
    expect(piece!.mat).toBe('girder');
    expect(mode).toBe('bending');
    // The bus is well on the bridge by then: the girder carried itself.
    expect(t).toBeGreaterThan(BUS_ON_BRIDGE + 4);
    const bank = first(build({ walls: false }));
    expect(bank.run.status).toBe('failed');
    expect(bank.piece!.mat).toBe('girder');
    expect(Math.max(bank.piece!.x1, bank.piece!.x2)).toBeLessThanOrEqual(20);
  });

  it('keeps clear of the tramway and of the listed spire', () => {
    expect(site.noBuild!.map((z) => z.label)).toEqual(['Gabarit du tramway', 'Clocher classé']);
    for (const zone of site.noBuild!) {
      for (const m of site.solution.members) {
        for (const t of [0.05, 0.25, 0.5, 0.75, 0.95]) {
          const x = m.x1 + (m.x2 - m.x1) * t;
          const y = m.y1 + (m.y2 - m.y1) * t;
          expect(x > zone.x1 && x < zone.x2 && y > zone.y1 && y < zone.y2).toBe(false);
        }
      }
    }
  });

  it('has a cheaper bridge on file: struts that leave the legs four metres under the road and vault, no ties in the top panels', () => {
    const thrifty = build({ ties: 'below', knees: { reach: 8, under: 4 }, walls: 6 });
    expect(designCost(thrifty)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    const run = runDesign(site, thrifty, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    // The girder works harder on its shallower struts.
    expect(run.peakUtil).toBeGreaterThan(runDesign(site, site.solution, 90).peakUtil + 0.05);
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

describe('a girder laid along a deck that slopes', () => {
  const ends = [
    { x: 0, y: 0 },
    { x: 60, y: 3 },
  ];
  const along = (m: DesignMember) => [m.x1, m.y1, m.x2, m.y2];
  const tenth = (v: number) => Math.round(v * 10) / 10;

  it('follows it: where the joints of the deck stand on the straight line from end to end, it goes through them', () => {
    const b = new Blueprint(ends).road(0, 0, 60, 3);
    const deck = b.members.slice();
    expect(deck.length).toBe(30);
    b.add('girder', 0, 0, 60, 3);
    const girder = b.members.filter((m) => m.mat === 'girder');
    expect(girder.map(along)).toEqual(deck.map(along));
    girder.forEach((m, i) => expect(along(m)).toEqual([2 * i, tenth(0.1 * i), 2 * i + 2, tenth(0.1 * (i + 1))]));
    // From the top down, the same pieces, the other way round; and so from any joint of the deck to any other.
    const down = new Blueprint(ends).road(0, 0, 60, 3).add('girder', 60, 3, 0, 0).members.filter((m) => m.mat === 'girder');
    expect(down.map(along)).toEqual(deck.map((m) => [m.x2, m.y2, m.x1, m.y1]).reverse());
    const part = new Blueprint(ends).road(0, 0, 60, 3).add('girder', 20, 1, 44, 2.2).members.filter((m) => m.mat === 'girder');
    expect(part.length).toBe(12);
    part.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(0.05, 9));
  });

  it('still vaults where no deck runs under it, or where the deck stops short', () => {
    const free = splitLine('girder', 0, 0, 60, 3)!;
    // A vault arrives level: its last piece hardly climbs, and half way it is well above the straight line.
    const last = free[free.length - 1];
    expect((last.y2 - last.y1) / (last.x2 - last.x1)).toBeLessThan(0.01);
    expect(free.find((m) => m.x2 === 30)!.y2).toBeGreaterThan(1.5 + 0.5);
    const short = new Blueprint(ends).road(0, 0, 40, 2);
    const before = short.members.length;
    short.add('girder', 0, 0, 60, 3);
    const vault = short.members.slice(before);
    expect(vault.some((m) => Math.abs(m.y2 - 0.05 * m.x2) > 0.3)).toBe(true);
  });

  it('is laid by the editor in one stroke, and is one continuous beam: two pieces in line at every joint', () => {
    const site = level('le-canal');
    const editor = new EditorModel({ ...site, materials: ['road', 'girder'] });
    const deck = editor.plan('road', 0, 0, 24, 3);
    expect(deck.ok).toBe(true);
    editor.commit([deck]);
    const beam = editor.plan('girder', 0, 0, 24, 3);
    expect(beam.ok).toBe(true);
    expect(beam.parts.length).toBe(12);
    beam.parts.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(1 / 8, 9));
    editor.commit([beam]);
    const world = new World({ ...site, vehicles: [] }, { members: editor.members, floats: [] });
    // Eleven joints between the banks: a spring of bending for the deck and one for the girder at each.
    expect(world.nBends).toBe(22);
  });
});

