import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { DECKS_HELD, elevatedLine, lineY, metroLine, metroY, twoDecks, viaductBridge, type DecksPlan, type LinePlan, type MetroPier, type ViaductPlan } from '../src/data/levels-city';
import { EditorModel } from '../src/game/editor';
import { Blueprint, designCost, memberLength, splitLine } from '../src/sim/design';
import { compressionCapacity, MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { COUPLER_GAP, VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World } from '../src/sim/world';

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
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
  const site = level('le-metro-aerien');
  const L = 120;
  const STREET = -5;
  const column = (at: number): MetroPier => ({ at, back: 0, ahead: 0 });
  const vee = (at: number, back = 4, ahead = back): MetroPier => ({ at, back, ahead });
  const REFERENCE = [column(10), vee(24), vee(44), column(56), vee(66, 4, 8), vee(94, 8, 4), vee(106)];
  const build = (piers: MetroPier[] = REFERENCE) => metroLine(site.anchors, { piers }).build();
  const pieces = (d: Design) =>
    d.members
      .map((m) => {
        const ends = [`${m.x1},${m.y1}`, `${m.x2},${m.y2}`].sort();
        return `${m.mat} ${ends[0]} ${ends[1]}`;
      })
      .sort();
  /** A piece of the girder that runs under the track. */
  const underTrack = (m: DesignMember) => m.mat === 'girder' && m.x1 !== m.x2 && Math.abs(m.y1 - metroY(m.x1)) < 1e-6 && Math.abs(m.y2 - metroY(m.x2)) < 1e-6;
  /** Where the piers of a bridge hold the track. */
  const held = (d: Design): number[] => {
    const at = new Set<number>();
    for (const m of d.members) {
      if (m.mat !== 'girder' || underTrack(m)) continue;
      for (const [x, y] of [
        [m.x1, m.y1],
        [m.x2, m.y2],
      ]) if (Math.abs(y - metroY(x)) < 1e-6) at.add(x);
    }
    return [...at].sort((a, b) => a - b);
  };
  const first = (d: Design) => {
    const run = runDesign(site, d, 120);
    const b = run.breaks[0];
    return { run, piece: b ? d.members[b.source] : null, mode: b?.mode, t: b?.t ?? Infinity };
  };
  /** The train over the reference: run once for the tests that look at it. */
  let crossed: ReturnType<typeof runDesign> | null = null;
  const reference = () => (crossed ??= runDesign(site, site.solution, 120));
  /** These tests run the train over a hundred and twenty metres several times: they are given the time a busy machine needs. */
  const LONG = 360_000;
  /** The train, or a single car of it, over the reference with nothing allowed to break: how hard the girder under the track bends at each of its joints, and what its pieces carry. */
  const measured = new Map<number, ReturnType<typeof crossing>>();
  const measure = (cars: number) => {
    if (!measured.has(cars)) measured.set(cars, crossing(cars));
    return measured.get(cars)!;
  };
  const crossing = (cars: number) => {
    const d = site.solution;
    const world = new World({ ...site, vehicles: [{ ...site.vehicles[0], cars }] }, d, { unbreakable: true });
    const bend = new Map<number, number>();
    const pull = new Map<number, number>();
    const push = new Map<number, number>();
    const legs = new Map<string, number>();
    while (world.status === 'running' && world.time < 120) {
      world.advance(0.02);
      for (let b = 0; b < world.nBends; b++) {
        const m = d.members[world.mSource[world.bm1[b]]];
        const n = d.members[world.mSource[world.bm2[b]]];
        if (!underTrack(m) || !underTrack(n)) continue;
        const x = [m.x1, m.x2].find((v) => v === n.x1 || v === n.x2)!;
        bend.set(x, Math.max(bend.get(x) ?? 0, Math.abs(world.bMoment[b])));
      }
      for (let m = 0; m < world.nMembers; m++) {
        const q = d.members[world.mSource[m]];
        if (q.mat !== 'girder') continue;
        if (underTrack(q)) {
          const x = Math.min(q.x1, q.x2);
          pull.set(x, Math.max(pull.get(x) ?? 0, world.mForce[m]));
          push.set(x, Math.max(push.get(x) ?? 0, -world.mForce[m]));
        } else {
          // A piece of a pier, named by its foundation and the way it leans.
          const foot = REFERENCE.map((p) => p.at).reduce((a, b) => (Math.abs(b - (q.x1 + q.x2) / 2) < Math.abs(a - (q.x1 + q.x2) / 2) ? b : a));
          const lean = Math.sign((q.x1 + q.x2) / 2 - foot);
          const name = `${foot}${lean < 0 ? ' back' : lean > 0 ? ' ahead' : ''}`;
          legs.set(name, Math.max(legs.get(name) ?? 0, -world.mForce[m]));
        }
      }
    }
    expect(world.status).toBe('success');
    return { bend, pull, push, legs };
  };

  it('climbs six metres in a hundred and twenty, from the mouth of a tunnel to the station, over a street and a canal where nothing can be founded', () => {
    expect(site.rev).toBe(2);
    expect(site.anchors.slice(0, 2).map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 6],
    ]);
    const foundations = site.anchors.slice(2);
    expect(foundations.map((a) => a.x)).toEqual([4, 10, 16, 24, 44, 50, 56, 62, 66, 94, 100, 106, 112]);
    foundations.forEach((a) => expect(a.y).toBe(STREET));
    const [street, canal] = site.noBuild!;
    expect([street.label, canal.label]).toEqual(['Gabarit de la rue', 'Gabarit des péniches']);
    // Twenty metres from one foundation to the next across the street, twenty-eight across the canal.
    expect([street.x1 - 4, street.x2 + 4]).toEqual([24, 44]);
    expect([canal.x1 - 4, canal.x2 + 4]).toEqual([66, 94]);
    foundations.forEach((a) => expect((a.x > street.x1 && a.x < street.x2) || (a.x > canal.x1 && a.x < canal.x2)).toBe(false));
    expect(site.materials).toEqual(['road', 'steel', 'cable', 'girder']);
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(60);
    deck.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(0.05, 9));
    // The train: three cars, 44 tonnes over 36 metres, as the brief and the notebook say.
    const spec = VEHICLE_SPECS.metro;
    expect(site.vehicles).toEqual([expect.objectContaining({ type: 'metro', cars: 3 })]);
    expect((3 * vehicleMass(spec)) / 1000).toBeCloseTo(44.4, 6);
    expect(3 * spec.length + 2 * COUPLER_GAP).toBeCloseTo(36.2, 6);
    expect((3 * vehicleMass(spec)) / 1000 / (3 * spec.length + 2 * COUPLER_GAP)).toBeCloseTo(1.2, 1);
    const world = new World(site, site.solution);
    const lead = world.vehicles[0];
    const start = lead.y;
    while (world.status === 'running' && world.time < 120) world.advance(0.1);
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(lead.y - start).toBeGreaterThan(5.6);
    expect(lead.y - start).toBeLessThan(6.2);
  }, LONG);

  it('is built as its third hint says: one girder under the track, a pier in V on each side of the street and of the canal, its arm twice as long over the water', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 6);
    // Laid along the track, the girder follows it.
    b.add('girder', 0, 0, L, 6);
    for (const at of [10, 56]) b.add('girder', at, STREET, at, metroY(at));
    for (const [at, back, ahead] of [
      [24, 4, 4],
      [44, 4, 4],
      [66, 4, 8],
      [94, 8, 4],
      [106, 4, 4],
    ]) b.add('girder', at, STREET, at - back, metroY(at - back)).add('girder', at, STREET, at + ahead, metroY(at + ahead));
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    const under = site.solution.members.filter(underTrack);
    expect(under.length).toBe(60);
    // Every arm is a straight strut, steeper than one in one: none of them vaults.
    for (const m of site.solution.members.filter((q) => q.mat === 'girder' && !underTrack(q))) expect(Math.abs(m.y2 - m.y1)).toBeGreaterThan(Math.abs(m.x2 - m.x1));
    // Nowhere does the girder go further than twelve metres from one support to the next.
    const at = [0, ...held(site.solution), L];
    expect(at).toEqual([0, 10, 20, 28, 40, 48, 56, 62, 74, 86, 98, 102, 110, L]);
    at.slice(1).forEach((x, i) => expect(x - at[i]).toBeLessThanOrEqual(12));
    const run = reference();
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.55);
    expect(run.peakUtil).toBeLessThan(0.8);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  }, LONG);

  it('cannot stand on columns alone: twenty metres over the street are too far, and the girder breaks there as the train comes onto it', () => {
    const d = build([10, 24, 44, 56, 66, 94, 106].map(column));
    expect(held(d)).toEqual([10, 24, 44, 56, 66, 94, 106]);
    const { run, piece, mode } = first(d);
    expect(run.status).toBe('failed');
    expect(piece!.mat).toBe('girder');
    expect(mode).toBe('bending');
    expect(underTrack(piece!)).toBe(true);
    expect(Math.min(piece!.x1, piece!.x2)).toBeGreaterThanOrEqual(24);
    expect(Math.max(piece!.x1, piece!.x2)).toBeLessThanOrEqual(44);
    // The train never reaches the canal.
    expect(run.world.vehicles[0].x).toBeLessThan(66);
  });

  it('needs longer arms over the canal: four metres each leave twenty between them and the girder breaks; six hold, eight hold at ease', () => {
    const arms = (reach: number) => build([column(10), vee(24), vee(44), column(56), vee(66, 4, reach), vee(94, reach, 4), vee(106)]);
    const short = first(arms(4));
    expect(short.run.status).toBe('failed');
    expect(short.mode).toBe('bending');
    expect(underTrack(short.piece!)).toBe(true);
    expect(Math.min(short.piece!.x1, short.piece!.x2)).toBeGreaterThanOrEqual(62);
    expect(Math.max(short.piece!.x1, short.piece!.x2)).toBeLessThanOrEqual(98);
    // The train has crossed the street by then.
    expect(short.run.world.vehicles[0].x).toBeGreaterThan(44);
    const six = runDesign(site, arms(6), 120);
    expect(six.status).toBe('success');
    expect(six.breaks.length).toBe(0);
    // Eight metres are the reference's.
    expect(pieces(arms(8))).toEqual(pieces(site.solution));
    expect(six.peakUtil).toBeGreaterThan(reference().peakUtil + 0.15);
  }, LONG);

  it('is bent most over its piers by the train, which loads the spans on either side of them at once, and at mid-span by a single car', () => {
    const over = new Set(held(site.solution));
    const worst = (bend: Map<number, number>, supported: boolean) => Math.max(...[...bend.entries()].filter(([x]) => over.has(x) === supported).map(([, v]) => v));
    const train = measure(3);
    const car = measure(1);
    expect(worst(train.bend, true)).toBeGreaterThan(worst(train.bend, false) * 1.08);
    expect(worst(car.bend, false)).toBeGreaterThan(worst(car.bend, true) * 1.15);
    // And the train bends it more than one car does, though no axle of it is heavier.
    expect(worst(train.bend, true)).toBeGreaterThan(worst(car.bend, false) * 1.15);
    // Over the piers the train asks half as much again as one car.
    expect(worst(train.bend, true)).toBeGreaterThan(worst(car.bend, true) * 1.4);
  }, LONG);

  it('stands on arms that push: between the two heads of a V the girder is pulled, between two piers it is pushed, and the long arms over the canal push hardest', () => {
    const { pull, push, legs } = measure(3);
    const most = (of: Map<number, number>, from: number, to: number) => Math.max(...[...of.entries()].filter(([x]) => x >= from && x < to).map(([, v]) => v));
    // Inside the V on the foundation at 44 m, and inside the one at 66 m.
    expect(most(pull, 40, 48)).toBeGreaterThan(30e3);
    expect(most(push, 40, 48)).toBeLessThan(10e3);
    expect(most(pull, 62, 74)).toBeGreaterThan(45e3);
    // Over the canal, between the long arms of two piers that face each other.
    expect(most(push, 74, 86)).toBeGreaterThan(80e3);
    expect(most(pull, 74, 86)).toBeLessThan(10e3);
    // Every arm and every column is pushed, the long arms most of all.
    for (const [, v] of legs) expect(v).toBeGreaterThan(80e3);
    expect(legs.get('66 ahead')!).toBeGreaterThan(legs.get('66 back')! * 1.3);
    expect(legs.get('94 back')!).toBeGreaterThan(legs.get('94 ahead')! * 1.3);
    expect(Math.max(...legs.values())).toBe(legs.get('66 ahead'));
    expect(legs.get('66 ahead')!).toBeLessThan(MATERIALS.girder.crushMax * 0.4);
  }, LONG);

  it('keeps the street and the canal clear', () => {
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

  it('has a cheaper bridge on file: shorter arms over the canal, one column fewer, a column where the last V stood', () => {
    const thrifty = build([column(10), vee(24), vee(44), vee(66, 4, 6), vee(94, 6, 4), column(106)]);
    expect(designCost(thrifty)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    const run = runDesign(site, thrifty, 120);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.85);
  }, LONG);
});

describe('two decks: the load on its way down', () => {
  const site = level('deux-etages');
  const L = 96;
  const H = 5;
  const PIERS = [24, 48, 72];
  const EDGES = PIERS.flatMap((x) => [x - 2, x + 2]);
  const build = (plan: DecksPlan = {}) => twoDecks(site.anchors, plan).build();
  const pieces = (d: Design) =>
    d.members
      .map((m) => {
        const ends = [`${m.x1},${m.y1}`, `${m.x2},${m.y2}`].sort();
        return `${m.mat} ${ends[0]} ${ends[1]}`;
      })
      .sort();
  const first = (d: Design) => {
    const run = runDesign(site, d, 90);
    const b = run.breaks[0];
    return { run, piece: b ? d.members[b.source] : null, mode: b?.mode, t: b?.t ?? Infinity };
  };
  /** These tests run a train, a van and a car over ninety-six metres several times: they are given the time a busy machine needs. */
  const LONG = 360_000;
  /** The reference under its traffic with nothing allowed to break: what each post, each cable and each piece of the two decks carries at most, N. */
  let measured: ReturnType<typeof crossing> | null = null;
  const measure = () => (measured ??= crossing());
  const crossing = () => {
    const d = site.solution;
    const world = new World(site, d, { unbreakable: true });
    const posts = new Map<number, number>();
    const ties = new Map<string, number>();
    const track = new Map<number, { pull: number; push: number }>();
    const road = new Map<number, { pull: number; push: number }>();
    let struts = 0;
    while (world.status === 'running' && world.time < 90) {
      world.advance(0.02);
      for (let m = 0; m < world.nMembers; m++) {
        const q = d.members[world.mSource[m]];
        const f = world.mForce[m];
        if (q.x1 === q.x2) posts.set(q.x1, Math.max(posts.get(q.x1) ?? 0, -f));
        else if (q.mat === 'steel') struts = Math.max(struts, Math.abs(f));
        else if (q.mat === 'cable') {
          const k = q.y1 === 0 ? `${q.x1}>${q.x2}` : `${q.x2}>${q.x1}`;
          ties.set(k, Math.max(ties.get(k) ?? 0, f));
        } else if (q.mat === 'road') {
          const of = q.y1 === 0 ? road : track;
          const x = Math.min(q.x1, q.x2);
          const e = of.get(x) ?? { pull: 0, push: 0 };
          e.pull = Math.max(e.pull, f);
          e.push = Math.max(e.push, -f);
          of.set(x, e);
        }
      }
    }
    expect(world.status).toBe('success');
    return { posts, ties, track, road, struts };
  };

  it('is ninety-six metres over the river on three piers, the track five metres above the road, a barge due under it; the train and the van cross at the same time, each on its own floor', () => {
    expect(site.rev).toBe(2);
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [0, H],
      [L, H],
      ...PIERS.flatMap((x) => [
        [x - 2, 0],
        [x, 0],
        [x + 2, 0],
      ]),
    ]);
    expect(DECKS_HELD).toEqual([0, 22, 24, 26, 46, 48, 50, 70, 72, 74, L]);
    expect(site.axis).toBe(L / 2);
    expect(site.materials).toEqual(['road', 'steel', 'cable']);
    expect(site.boats).toEqual([{ type: 'barge', x: 36, time: 9 }]);
    const world = new World(site, site.solution);
    const [lead] = world.vehicles;
    const van = world.vehicles.find((v) => v.spec.id === 'van')!;
    expect(lead.spec.id).toBe('metro');
    expect(lead.y - van.y).toBeGreaterThan(4.5);
    let together = 0;
    while (world.status === 'running' && world.time < 90) {
      world.advance(0.1);
      if (lead.x > 2 && lead.x < L - 2 && van.x > 2 && van.x < L - 2) together++;
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(world.bumps).toBe(0);
    // More than ten seconds with the train and the van on the bridge together.
    expect(together).toBeGreaterThan(100);
    // And the barge has gone through under them.
    expect(world.boats!.list.map((b) => b.state)).toEqual(['through']);
  }, LONG);

  it('is built as its hints say: a post under every joint of the track, a cable from every joint of the road to the joint of the track four metres nearer a support, two in the middle of each span, and a strut to hold each post that stands on the edge of a pier', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0).road(0, H, L, H);
    // The struts: from the foot of the post on the axis of each pier to its two neighbours, three metres up.
    for (const x of PIERS) b.steel([x, 0], [x - 2, 3]).steel([x, 0], [x + 2, 3]);
    for (let x = 2; x < L; x += 2) b.steel([x, 0], [x, H]);
    // Span by span: from the support on its left to the support on its right.
    for (const [from, to] of [
      [0, 22],
      [26, 46],
      [50, 70],
      [74, L],
    ]) {
      const mid = (from + to) / 2;
      for (let x = from + 2; x < to; x += 2) {
        // Towards the nearer support, four metres, and no further than it.
        if (x <= mid + 2) b.cable([x, 0], [Math.max(from, x - 4), H]);
        if (x >= mid - 2) b.cable([x, 0], [Math.min(to, x + 4), H]);
      }
    }
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    const posts = site.solution.members.filter((m) => m.x1 === m.x2);
    // Forty-seven posts of steel; the six on the edges of the piers are cut where their strut holds them: three metres and two.
    expect(posts.length).toBe(41 + 12);
    for (const m of posts) {
      const length = Math.abs(m.y2 - m.y1);
      if (EDGES.includes(m.x1)) expect([2, 3]).toContain(length);
      else expect(length).toBe(H);
    }
    expect(site.solution.members.filter((m) => m.mat === 'steel' && m.x1 !== m.x2).length).toBe(6);
    // Nothing under the road: the river is left to the boats.
    for (const m of site.solution.members) expect(Math.min(m.y1, m.y2)).toBeGreaterThanOrEqual(0);
    const run = runDesign(site, site.solution, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.7);
    expect(run.peakUtil).toBeLessThan(0.9);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  }, LONG);

  it('cannot stand on posts alone, as the old bridge did, nor hang on cables alone: a deck bends before anything rolls on it', () => {
    const posts = first(build({ ties: false }));
    expect(posts.run.status).toBe('failed');
    expect(posts.piece!.mat).toBe('road');
    expect(posts.piece!.y1).toBe(0);
    expect(posts.mode).toBe('bending');
    expect(posts.t).toBeLessThan(1.3);
    const cables = first(build({ posts: false }));
    expect(cables.run.status).toBe('failed');
    expect(cables.piece!.mat).toBe('road');
    expect(cables.mode).toBe('bending');
    expect(cables.t).toBeLessThan(1.3);
  }, LONG);

  it('brings half a span down on each edge of a pier: a post of five metres buckles there as the train arrives; held half-way up it is two short bars, and the strut that holds it carries next to nothing', () => {
    const bare = build({ braced: 'none' });
    const { run, piece, mode, t } = first(bare);
    expect(run.status).toBe('failed');
    expect(piece!.mat).toBe('steel');
    expect(piece!.x1).toBe(piece!.x2);
    expect(EDGES).toContain(piece!.x1);
    expect(Math.abs(piece!.y2 - piece!.y1)).toBe(H);
    expect(mode).toBe('buckling');
    expect(t).toBeGreaterThan(5);
    const { posts, struts } = measure();
    const limit = compressionCapacity(MATERIALS.steel, H);
    expect(limit).toBeCloseTo(144e3, 0);
    expect(compressionCapacity(MATERIALS.steel, 3)).toBeCloseTo(400e3, 0);
    for (const x of EDGES) {
      expect(posts.get(x)!).toBeGreaterThan(170e3);
      expect(posts.get(x)!).toBeLessThan(200e3);
    }
    // The strut keeps the joint where it is, and that is all: the post carries the load, the strut a twentieth of it.
    expect(struts).toBeLessThan(10e3);
    // Everywhere else a bar of five metres does, with room to spare; least of all on the axis of a pier, where no cable arrives.
    for (const [x, v] of posts) if (!EDGES.includes(x)) expect(v).toBeLessThan(limit * 0.75);
    for (const x of PIERS) expect(posts.get(x)!).toBeLessThan(60e3);
    // What the page of the notebook says of it.
    expect(LESSONS.find((l) => l.id === site.lesson)!.body.join(' ')).toContain('toute une demi-travée, près de 200 kN sous la rame : plus qu’une barre d’acier de 5 m n’en tient');
  }, LONG);

  it('gathers the load on its way to a support: the cables that reach one carry twice what those of the middle of a span carry', () => {
    const { ties } = measure();
    const reaching = [...ties.entries()].filter(([k]) => DECKS_HELD.includes(Number(k.split('>')[1])));
    expect(reaching.length).toBe(16);
    const middle = ['10>14', '12>8', '34>38', '38>34', '58>62', '62>58', '84>80', '86>90'].map((k) => ties.get(k)!);
    middle.forEach((v) => expect(v).toBeGreaterThan(0));
    for (const [, v] of reaching) expect(v).toBeGreaterThan(Math.max(...middle) * 1.4);
    const mean = (of: number[]) => of.reduce((a, b) => a + b, 0) / of.length;
    expect(mean(reaching.map(([, v]) => v))).toBeGreaterThan(mean(middle) * 2);
    expect(LESSONS.find((l) => l.id === site.lesson)!.body.join(' ')).toContain('Un câble du milieu d’une travée porte deux fois moins que celui qui atteint la pile');
    // None of them is near what a cable holds.
    expect(Math.max(...ties.values())).toBeLessThan(MATERIALS.cable.tensionMax * 0.9);
  }, LONG);

  it('makes one beam of its two decks: over a pier the track is pulled and the road pushed, in the middle of a span the other way round', () => {
    const { track, road } = measure();
    for (const pier of PIERS) {
      // The two pieces of track over the pier, the pieces of road on either side of it.
      for (const x of [pier - 2, pier]) {
        expect(track.get(x)!.pull).toBeGreaterThan(90e3);
        expect(track.get(x)!.push).toBeLessThan(5e3);
      }
      for (const x of [pier - 4, pier + 2]) {
        expect(road.get(x)!.push).toBeGreaterThan(65e3);
        expect(road.get(x)!.pull).toBeLessThan(25e3);
      }
    }
    for (const mid of [36, 60]) {
      expect(track.get(mid - 2)!.push).toBeGreaterThan(70e3);
      expect(track.get(mid - 2)!.pull).toBeLessThan(25e3);
      expect(road.get(mid - 2)!.pull).toBeGreaterThan(65e3);
      expect(road.get(mid - 2)!.push).toBeLessThan(5e3);
    }
    // A deck holds 150 kN of pull: the track over the piers is the piece of the two decks that works hardest.
    expect(Math.max(...[...track.values()].map((e) => e.pull))).toBeLessThan(MATERIALS.road.tensionMax * 0.8);
  }, LONG);

  it('needs its cables crossed in the middle of a span: a train that covers one half of it sends the load the other way', () => {
    const { run, piece, mode } = first(build({ crossed: -1 }));
    expect(run.status).toBe('failed');
    expect(piece!.mat).toBe('road');
    expect(mode).toBe('bending');
    // In the first span, as the train comes onto it.
    expect(Math.max(piece!.x1, piece!.x2)).toBeLessThanOrEqual(22);
    expect(run.world.vehicles[0].x).toBeLessThan(30);
  }, LONG);

  it('brings everything down to the piers and the quays: the supports carry, at each instant, what stands on the two decks', () => {
    const world = new World(site, site.solution);
    world.advance(1.2);
    const empty = carried(world).up;
    let looks = 0;
    let most = 0;
    let worst = 0;
    while (world.status === 'running' && world.time < 90) {
      world.advance(0.05);
      // Count the vehicles wholly on the bridge; skip the instants when one is half on a quay.
      let on = 0;
      let astride = false;
      for (const v of world.vehicles) {
        const reach = Math.max(...Array.from(v.axleX, Math.abs)) + v.spec.wheelRadius;
        if (v.x - reach > 0 && v.x + reach < L) on += vehicleMass(v.spec) * GRAVITY;
        else if (v.x + reach > 0 && v.x - reach < L) astride = true;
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
    // And among those instants, the whole train on the bridge at once: 44 tonnes on posts and cables, between two decks.
    expect(most / GRAVITY).toBeGreaterThan(44000);
  }, LONG);

  it('leaves the river to the barge: a bar that hangs four metres under the road in its lane loses the test to it', () => {
    const hung: Design = { members: [...site.solution.members, { x1: 36, y1: 0, x2: 36, y2: -4, mat: 'steel' }], floats: [] };
    const run = runDesign(site, hung, 90);
    expect(run.status).toBe('failed');
    expect(run.failReason).toBe('boat');
  }, LONG);

  it('wins its third star as it is, and is cheaper still with struts that hold the posts lower; held too high, the bar under the strut is four metres long and works at its limit', () => {
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.expertBudget);
    const low = build({ heldAt: 2 });
    expect(designCost(low)).toBeLessThan(designCost(site.solution));
    const lowRun = runDesign(site, low, 90);
    expect(lowRun.status).toBe('success');
    expect(lowRun.breaks.length).toBe(0);
    const high = runDesign(site, build({ heldAt: 4 }), 90);
    expect(high.status).toBe('success');
    expect(high.peakUtil).toBeGreaterThan(lowRun.peakUtil + 0.08);
    expect(high.peakUtil).toBeGreaterThan(0.9);
  }, LONG);
});

describe('the elevated line: across the city', () => {
  const site = level('la-ligne-aerienne');
  const L = 200;
  const STREET = -5;
  const FOOT = -6;
  const column = (at: number): MetroPier => ({ at, back: 0, ahead: 0 });
  const build = (plan: LinePlan = {}) => elevatedLine(site.anchors, plan).build();
  const pieces = (d: Design) =>
    d.members
      .map((m) => {
        const ends = [`${m.x1},${m.y1}`, `${m.x2},${m.y2}`].sort();
        return `${m.mat} ${ends[0]} ${ends[1]}`;
      })
      .sort();
  const underTrack = (m: DesignMember) => m.mat === 'girder' && m.x1 !== m.x2 && Math.abs(m.y1 - lineY(m.x1)) < 1e-6 && Math.abs(m.y2 - lineY(m.x2)) < 1e-6;
  const first = (d: Design) => {
    const run = runDesign(site, d, 120);
    const b = run.breaks[0];
    return { run, piece: b ? d.members[b.source] : null, mode: b?.mode, t: b?.t ?? Infinity };
  };
  /** The train crosses two hundred metres: these tests are given the time a busy machine needs. */
  const LONG = 480_000;
  let crossed: ReturnType<typeof runDesign> | null = null;
  const reference = () => (crossed ??= runDesign(site, site.solution, 120));
  /** The train over a bridge with nothing allowed to break: how hard the girder under the track bends at each joint, and what the quays and the island receive. */
  const measure = (d: Design) => {
    const world = new World(site, d, { unbreakable: true });
    const node = (x: number, y: number): number => {
      for (let i = 0; i < world.nNodes; i++) if (Math.abs(world.x[i] - x) < 1e-6 && Math.abs(world.y[i] - y) < 1e-6) return i;
      throw new Error('no such joint');
    };
    const feet = { left: node(64, FOOT), island: node(100, FOOT), right: node(136, FOOT) };
    const along = { left: [0, 0], island: [0, 0], right: [0, 0] };
    const bend = new Map<number, number>();
    const start = world.vehicles[0].y;
    while (world.status === 'running' && world.time < 120) {
      world.advance(0.02);
      for (const k of ['left', 'island', 'right'] as const) {
        along[k][0] = Math.min(along[k][0], world.rx[feet[k]]);
        along[k][1] = Math.max(along[k][1], world.rx[feet[k]]);
      }
      for (let b = 0; b < world.nBends; b++) {
        const m = d.members[world.mSource[world.bm1[b]]];
        const n = d.members[world.mSource[world.bm2[b]]];
        if (!underTrack(m) || !underTrack(n)) continue;
        const x = [m.x1, m.x2].find((v) => v === n.x1 || v === n.x2)!;
        bend.set(x, Math.max(bend.get(x) ?? 0, Math.abs(world.bMoment[b])));
      }
    }
    expect(world.status).toBe('success');
    return { along, bend, rise: world.vehicles[0].y - start, boats: world.boats!.list.map((b) => b.state) };
  };
  let measured: ReturnType<typeof measure> | null = null;
  const measuredReference = () => (measured ??= measure(site.solution));

  it('climbs eight metres in two hundred, from the tunnel to the upper station: a boulevard with a street to keep open, a river with an island, an old quarter with a listed front', () => {
    expect(site.rev).toBe(2);
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 8],
      ...[8, 14, 20, 40, 46, 54, 146, 150, 156, 176, 182, 190].map((x) => [x, STREET]),
      [64, FOOT],
      [100, FOOT],
      [136, FOOT],
    ]);
    expect(site.noBuild!.map((z) => [z.label, z.x1, z.x2])).toEqual([
      ['Gabarit de la rue', 24, 36],
      ['Façade classée', 160, 172],
    ]);
    expect(site.boats).toEqual([{ type: 'barge', x: 82, time: 14 }]);
    expect(site.materials).toEqual(['road', 'steel', 'cable', 'girder']);
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(100);
    deck.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(0.04, 9));
    const { rise, boats } = measuredReference();
    expect(rise).toBeGreaterThan(7.6);
    expect(rise).toBeLessThan(8.2);
    expect(boats).toEqual(['through']);
  }, LONG);

  it('is built as its third hint says: columns and piers in V on the banks, two arches over the river with a post on each of their joints near the track, a pier in V on the island', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 8);
    b.add('girder', 0, 0, L, 8);
    for (const at of [8, 54, 146, 190]) b.add('girder', at, STREET, at, lineY(at));
    for (const at of [20, 40, 156, 176]) b.add('girder', at, STREET, at - 4, lineY(at - 4)).add('girder', at, STREET, at + 4, lineY(at + 4));
    // A column on the wall of each quay.
    for (const x of [64, 136]) b.add('girder', x, FOOT, x, lineY(x));
    // Each arch in two girders, from the track in the middle of the water down to the wall and to the island: they vault.
    for (const [from, to] of [
      [64, 100],
      [100, 136],
    ]) {
      const crown = (from + to) / 2;
      const before = b.members.length;
      b.add('girder', crown, lineY(crown), from, FOOT).add('girder', crown, lineY(crown), to, FOOT);
      for (const m of b.members.slice(before)) if (lineY(m.x2) - m.y2 > 0.3 && lineY(m.x2) - m.y2 <= 5) b.steel([m.x2, m.y2], [m.x2, lineY(m.x2)]);
    }
    b.add('girder', 100, FOOT, 96, lineY(96)).add('girder', 100, FOOT, 104, lineY(104));
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    // Eighteen posts in all, where an arch passes between thirty centimetres and five metres under the track; none of them longer than a bar of steel can be.
    const posts = site.solution.members.filter((m) => m.mat === 'steel');
    expect(posts.map((m) => m.x1).sort((a, b) => a - b)).toEqual([70, 72, 74, 76, 86, 88, 90, 92, 94, 106, 108, 110, 112, 114, 122, 124, 126, 128]);
    posts.forEach((m) => {
      expect(m.x1).toBe(m.x2);
      expect(Math.abs(m.y2 - m.y1)).toBeLessThanOrEqual(5);
    });
    const run = reference();
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.85);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  }, LONG);

  it('cannot stand on columns alone on the banks: the girder breaks over the street', () => {
    const { run, piece, mode } = first(build({ piers: [8, 20, 40, 54, 146, 156, 176, 190].map(column) }));
    expect(run.status).toBe('failed');
    expect(underTrack(piece!)).toBe(true);
    expect(mode).toBe('bending');
    expect(Math.min(piece!.x1, piece!.x2)).toBeGreaterThanOrEqual(20);
    expect(Math.max(piece!.x1, piece!.x2)).toBeLessThanOrEqual(40);
  }, LONG);

  it('cannot cross the river on its girder, even with a column on the island: thirty-six metres from a quay to the island are too far', () => {
    const { run, piece, mode } = first(build({ arches: false, island: 'column' }));
    expect(run.status).toBe('failed');
    expect(underTrack(piece!)).toBe(true);
    expect(mode).toBe('bending');
    expect(Math.min(piece!.x1, piece!.x2)).toBeGreaterThanOrEqual(64);
    expect(Math.max(piece!.x1, piece!.x2)).toBeLessThanOrEqual(136);
    // Nor on arches with no posts on them: the track does not touch them but in the middle of the water.
    expect(first(build({ posts: false })).run.status).toBe('failed');
  }, LONG);

  it('pushes on the walls of the quays, outwards, with half the weight of the train; and on the island from one side, then from the other', () => {
    const { along } = measuredReference();
    const train = 3 * vehicleMass(VEHICLE_SPECS.metro) * GRAVITY;
    // What the ground gives back to the left arch points to the right, and the other way round: the arches push outwards.
    expect(along.left[1]).toBeGreaterThan(0.45 * train);
    expect(along.left[0]).toBeGreaterThan(-5e3);
    expect(along.right[0]).toBeLessThan(-0.4 * train);
    expect(along.right[1]).toBeLessThan(5e3);
    // The island stands between the two: pushed one way while the train is on the first arch, the other way on the second.
    expect(along.island[0]).toBeLessThan(-0.3 * train);
    expect(along.island[1]).toBeGreaterThan(0.3 * train);
  }, LONG);

  it('stands on a pier in V on the island: a column there, stiff between two arches that give, draws the load to itself and the girder bends half as much again over it', () => {
    const { bend } = measuredReference();
    const stiff = build({ island: 'column' });
    const column100 = measure(stiff).bend;
    expect(column100.get(100)!).toBeGreaterThan(Math.max(bend.get(96)!, bend.get(104)!) * 1.35);
    // It is then the place where the girder works hardest; with the V, the columns of the quays are.
    expect(Math.max(...column100.values())).toBe(column100.get(100));
    expect([64, 136]).toContain([...bend.entries()].sort((a, b) => b[1] - a[1])[0][0]);
    // The column is cheaper by an arm, and it holds: the bridge that wins the third star.
    expect(designCost(stiff)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    const run = runDesign(site, stiff, 120);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(reference().peakUtil + 0.08);
  }, LONG);

  it('keeps the street and the listed front clear, and lets the barge through under the first arch', () => {
    for (const zone of site.noBuild!) {
      for (const m of site.solution.members) {
        for (const t of [0.05, 0.25, 0.5, 0.75, 0.95]) {
          const x = m.x1 + (m.x2 - m.x1) * t;
          const y = m.y1 + (m.y2 - m.y1) * t;
          expect(x > zone.x1 && x < zone.x2 && y > zone.y1 && y < zone.y2).toBe(false);
        }
      }
    }
    expect(measuredReference().boats).toEqual(['through']);
  }, LONG);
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
    const site = level('le-metro-aerien');
    const editor = new EditorModel(site);
    const deck = editor.plan('road', 0, 0, 120, 6);
    expect(deck.ok).toBe(true);
    editor.commit([deck]);
    const beam = editor.plan('girder', 0, 0, 120, 6);
    expect(beam.ok).toBe(true);
    expect(beam.parts.length).toBe(60);
    beam.parts.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(0.05, 9));
    editor.commit([beam]);
    const world = new World({ ...site, vehicles: [] }, { members: editor.members, floats: [] });
    // Fifty-nine joints between the banks: a spring of bending for the deck and one for the girder at each.
    expect(world.nBends).toBe(118);
  });
});
