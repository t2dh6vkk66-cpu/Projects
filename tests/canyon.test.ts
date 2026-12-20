import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { archBridge, archY, cantileverBridge, corniche, CORNICHE_RINGS, crossingBridges, mastBridge, mineGirder } from '../src/data/levels-canyon';
import type { LevelDef } from '../src/data/level-types';
import { allowances } from '../src/data/limits';
import { EditorModel } from '../src/game/editor';
import { Blueprint, designCost, memberLength, splitLine } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { F_DEBRIS, World, courseHeight } from '../src/sim/world';

// Bridges of a hundred metres, simulated from end to end several times in a test: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 120000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);
const nothing: Design = { members: [], floats: [] };
const lengthOf = (d: { members: readonly DesignMember[] }, mat: DesignMember['mat']): number => d.members.filter((m) => m.mat === mat).reduce((s, m) => s + memberLength(m), 0);

describe('the girder of the mine', () => {
  const site = level('poids-lourd');
  const L = 80;
  const needles = [16, 32, 48, 64];
  const fromNeedle = (x: number) => Math.min(...needles.map((n) => Math.abs(x - n)));
  /** The steel of the reference: three V's on each side of a needle, two at each rim; the chord but for three pieces over each needle. */
  const webOfReference = (x: number) => fromNeedle(x) <= 5 || x <= 3 || x >= L - 3;
  const chordOfReference = (x: number) => fromNeedle(x) > 2;
  const allWood = mineGirder(site.anchors, () => false, () => false).build();
  const allSteel = mineGirder(site.anchors, () => true, () => true).build();
  const isWeb = (m: DesignMember) => m.mat !== 'road' && Math.abs(m.x1 - m.x2) === 1;
  const isChord = (m: DesignMember) => m.mat !== 'road' && m.y1 === 2 && m.y2 === 2;

  it('is eighty metres of level deck on four needles, a truss above the road, and a climb of ten metres to the mine', () => {
    const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();
    expect(pieces(mineGirder(site.anchors, webOfReference, chordOfReference).build())).toEqual(pieces(site.solution));
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([[0, 0], [L, 0], ...needles.map((x) => [x, 0])]);
    expect(site.solution.members.filter((m) => m.mat === 'road').length).toBe(40);
    // Nothing of the bridge is below the road: the lorry drives inside its girder.
    expect(site.solution.members.every((m) => m.y1 >= 0 && m.y2 >= 0)).toBe(true);
    expect(site.solution.members.filter(isWeb).length).toBe(80);
    expect(site.solution.members.filter(isChord).length).toBe(39);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['truck']);
    const lorry = world.vehicles[0];
    const start = lorry.y;
    while (world.status === 'running' && world.time < 80) world.advance(0.1);
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    // After the bridge, the lorry climbs to the mine.
    expect(lorry.y - start).toBeGreaterThan(9.7);
    expect(lorry.y - start).toBeLessThan(10.3);
  });

  it('is offered steel as the notebook describes it: five times as strong as wood, three times as heavy, three times the price', () => {
    const { wood, steel } = MATERIALS;
    expect(steel.tensionMax / wood.tensionMax).toBe(5);
    expect(steel.crushMax / wood.crushMax).toBe(5);
    expect(steel.density / wood.density).toBe(3);
    expect(steel.cost / wood.cost).toBe(3);
  });

  it('breaks under the lorry when it is all of wood, and carries it with room to spare when it is all of steel', () => {
    const wooden = runDesign(site, allWood, 80);
    expect(wooden.status).toBe('failed');
    // The first piece to go is a piece of the chord in the middle of the first span, crushed at all a piece of wood can take.
    const first = allWood.members[wooden.breaks[0].source];
    expect(isChord(first)).toBe(true);
    expect(wooden.breaks[0].mode).toBe('compression');
    expect(wooden.breaks[0].capacity).toBe(MATERIALS.wood.crushMax);
    expect((first.x1 + first.x2) / 2).toBeGreaterThan(4);
    expect((first.x1 + first.x2) / 2).toBeLessThan(12);
    const steely = runDesign(site, allSteel, 80);
    expect(steely.status).toBe('success');
    expect(steely.peakUtil).toBeLessThan(0.6);
  });

  it('cannot be all of steel: the mine delivers 190 m, the girder would take 257 m, and the budget would not pay for it either', () => {
    expect(site.limits).toEqual({ steel: { metres: 190 } });
    expect(lengthOf(allSteel, 'steel')).toBeGreaterThan(250);
    expect(designCost(allSteel)).toBeGreaterThan(site.budget);
    expect(lengthOf(site.solution, 'steel')).toBeGreaterThan(170);
    expect(lengthOf(site.solution, 'steel')).toBeLessThan(190);
    // Laid piece by piece in the editor, the steel runs out before the girder is finished.
    const editor = new EditorModel(site);
    let refused: ReturnType<EditorModel['plan']> | null = null;
    for (const m of allSteel.members) {
      const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
      if (!plan.ok) {
        refused = plan;
        break;
      }
      editor.commit([plan]);
    }
    expect(refused).toMatchObject({ ok: false, issue: 'limit' });
    expect(refused!.refusal!.short).toBe('Pas assez d’acier');
    const [ration] = allowances(site.limits, editor);
    expect(ration.left).toBeLessThan(2.3);
    // Wood is not rationed, and takes the place of a steel piece when it is drawn over it: the steel comes back.
    const back = editor.members.find((m) => m.mat === 'steel')!;
    const swap = editor.plan('wood', back.x1, back.y1, back.x2, back.y2);
    expect(swap.ok).toBe(true);
    editor.commit([swap]);
    expect(allowances(site.limits, editor)[0].left).toBeGreaterThan(ration.left + 2);
  });

  it('asks for steel in two places, as its second hint says: the diagonals next to every support, the chord in the middle of every span', () => {
    // What each piece of the all-steel girder has to carry at most, against what a piece of wood of its length could.
    const run = runDesign(site, allSteel, 80);
    const tooMuchForWood = allSteel.members.filter((m, i) => m.mat === 'steel' && run.peaks[i] * MATERIALS.steel.tensionMax > (isWeb(m) ? 64e3 : 80e3));
    const webs = tooMuchForWood.filter(isWeb);
    const chords = tooMuchForWood.filter(isChord);
    expect(webs.length + chords.length).toBe(tooMuchForWood.length);
    // Diagonals: every one of them within five metres of a needle or of a rim…
    for (const m of webs) {
      const x = (m.x1 + m.x2) / 2;
      expect(Math.min(fromNeedle(x), x, L - x), `diagonal at ${x}`).toBeLessThan(5);
    }
    // … and on both sides of every needle, and at both rims.
    for (const n of needles) {
      expect(webs.some((m) => m.x1 + m.x2 === 2 * n - 1)).toBe(true);
      expect(webs.some((m) => m.x1 + m.x2 === 2 * n + 1)).toBe(true);
    }
    expect(webs.some((m) => m.x1 + m.x2 === 1)).toBe(true);
    expect(webs.some((m) => m.x1 + m.x2 === 2 * L - 1)).toBe(true);
    // Chord: none of them within four metres of a needle; some in every one of the five spans.
    for (const m of chords) expect(fromNeedle((m.x1 + m.x2) / 2), `chord at ${(m.x1 + m.x2) / 2}`).toBeGreaterThanOrEqual(4);
    for (const [a, b] of [[0, 16], [16, 32], [32, 48], [48, 64], [64, 80]]) expect(chords.some((m) => m.x1 > a && m.x2 < b)).toBe(true);
    // Either family left in wood, and the lorry does not pass.
    const chordOnly = mineGirder(site.anchors, () => false, chordOfReference).build();
    const websOnly = mineGirder(site.anchors, webOfReference, () => false).build();
    const a = runDesign(site, chordOnly, 80);
    expect(a.status).toBe('failed');
    expect(isWeb(chordOnly.members[a.breaks[0].source])).toBe(true);
    expect(a.breaks[0].mode).toBe('buckling');
    const b = runDesign(site, websOnly, 80);
    expect(b.status).toBe('failed');
    expect(isChord(websOnly.members[b.breaks[0].source])).toBe(true);
    // The same weight of steel put where the wood of the reference is, and wood where its steel is: it fails.
    const inverse = mineGirder(site.anchors, (x) => !webOfReference(x), (x) => !chordOfReference(x)).build();
    expect(runDesign(site, inverse, 80).status).toBe('failed');
  });

  it('is carried by its reference with wood as its most loaded piece: the wood is where wood is enough', () => {
    const run = runDesign(site, site.solution, 80);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.85);
    expect(site.solution.members[run.peaks.indexOf(run.peakUtil)].mat).toBe('wood');
    const steelPeak = Math.max(...site.solution.members.map((m, i) => (m.mat === 'steel' ? run.peaks[i] : 0)));
    expect(steelPeak).toBeLessThan(0.5);
    // Where the chord passes over a needle it is pulled, not pushed, and by less than wood can take.
    for (const n of needles) {
      const over = site.solution.members.findIndex((m) => isChord(m) && m.x1 + m.x2 === 2 * n);
      expect(site.solution.members[over].mat).toBe('wood');
      expect(run.peaks[over]).toBeLessThan(0.8);
    }
    const world = new World(site, site.solution);
    const pulled = new Map<number, number>();
    while (world.status === 'running' && world.time < 80) {
      world.advance(0.05);
      for (let m = 0; m < world.nMembers; m++) {
        const d = site.solution.members[world.mSource[m]];
        if (!isChord(d) || fromNeedle((d.x1 + d.x2) / 2) !== 0) continue;
        const n = (d.x1 + d.x2) / 2;
        if (Math.abs(world.mForce[m]) > Math.abs(pulled.get(n) ?? 0)) pulled.set(n, world.mForce[m]);
      }
    }
    // (Tension is counted positive.)
    for (const n of needles) expect(pulled.get(n)!, `chord over the needle at ${n}`).toBeGreaterThan(20e3);
  });

  it('can be found by following the colours: wood first, then steel for what gives way and what turns orange, and the ration is not reached', () => {
    // A player who tests, turns to steel the piece that gave way and those that had reached the orange by then,
    // does the same on the other half of the bridge (the mirror), and tests again.
    let design = allWood;
    let tests = 0;
    for (;;) {
      const world = new World(site, design);
      while (world.status === 'running' && world.breaks.length === 0 && world.time < 80) world.step();
      tests++;
      const peaks = new Array<number>(design.members.length).fill(0);
      for (let m = 0; m < world.nMembers; m++) if (!(world.mFlags[m] & F_DEBRIS)) peaks[world.mSource[m]] = Math.max(peaks[world.mSource[m]], world.mPeak[m]);
      const turn = new Set<number>();
      if (world.breaks.length) turn.add(world.breaks[0].source);
      design.members.forEach((m, i) => {
        if (m.mat === 'wood' && peaks[i] >= 0.7) turn.add(i);
      });
      for (const i of [...turn]) {
        const m = design.members[i];
        const twin = design.members.findIndex((q) => is(q, L - m.x1, m.y1, L - m.x2, m.y2));
        if (twin >= 0) turn.add(twin);
      }
      const wooden = [...turn].filter((i) => design.members[i].mat === 'wood');
      if (world.status === 'success' && wooden.length === 0) break;
      // It is always wood that gives way, never the steel already laid.
      expect(wooden.length, `test ${tests}`).toBeGreaterThan(0);
      expect(tests).toBeLessThan(20);
      design = { members: design.members.map((m, i) => (turn.has(i) ? { ...m, mat: 'steel' as const } : m)), floats: [] };
    }
    const steel = lengthOf(design, 'steel');
    expect(steel).toBeLessThan(190);
    expect(steel).toBeGreaterThan(120);
    expect(designCost(design)).toBeLessThanOrEqual(site.budget);
    const run = runDesign(site, design, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
  });
});

describe('a stay', () => {
  // One piece of deck hinged on the bank, its free end held by one cable; snow on it, so that the joint
  // weighs 10 kN: the example of the notebook.
  const hung = (ringX: number, ringY: number) => {
    const anchors = [
      { x: 0, y: 0 },
      { x: ringX, y: ringY },
    ];
    const site = {
      terrain: [
        [
          { x: -60, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: -40 },
          { x: -60, y: -40 },
        ],
      ],
      anchors,
      vehicles: [],
      bounds: { minX: -70, maxX: 60, minY: -50, maxY: 40 },
      deckLoad: 950,
    };
    const design = new Blueprint(anchors).road(0, 0, 2, 0).cable([ringX, ringY], [2, 0]).build();
    const world = new World(site, design);
    world.advance(8);
    const at = (mat: 'road' | 'cable') => {
      for (let m = 0; m < world.nMembers; m++) if (design.members[world.mSource[m]].mat === mat) return world.mForce[m];
      return NaN;
    };
    return { stay: at('cable'), deck: at('road'), drop: -world.y[world.nodeAt(2, 0)], breaks: world.breaks.length };
  };

  it('pulls what it carries when it is vertical, twice as much at thirty degrees, and far more when it lies nearly flat', () => {
    const weight = ((70 + 950) * 2 * 9.81) / 2;
    expect(weight).toBeGreaterThan(9.9e3);
    expect(weight).toBeLessThan(10.1e3);
    const upright = hung(2, 6);
    expect(upright.breaks).toBe(0);
    expect(upright.stay / weight).toBeGreaterThan(0.99);
    expect(upright.stay / weight).toBeLessThan(1.03);
    // Seven along for four up: 29.7 degrees, whose sine is 0.496.
    const leaning = hung(-5, 4);
    expect(leaning.stay / weight).toBeGreaterThan(1.97);
    expect(leaning.stay / weight).toBeLessThan(2.08);
    // The formula of the notebook, T = P / sin(angle), to within a few per cent (the stay has a weight of its own).
    expect((leaning.stay * 4) / Math.hypot(7, 4) / weight).toBeGreaterThan(0.98);
    expect((leaning.stay * 4) / Math.hypot(7, 4) / weight).toBeLessThan(1.04);
    // Eight along for two up: 14 degrees. More than four times the weight, and more than the formula says:
    // the joint has gone down, and the deck that the stay pushes against the bank now pushes it further down.
    const flat = hung(-6, 2);
    expect(flat.stay / weight).toBeGreaterThan(Math.hypot(8, 2) / 2);
    expect(flat.stay / weight).toBeLessThan(6);
  });

  it('pushes the deck towards the bank as it pulls at an angle, and lets the joint down the more it lies flat', () => {
    const upright = hung(2, 6);
    const leaning = hung(-5, 4);
    const flat = hung(-6, 2);
    // Compression is counted negative: none under a vertical stay, the horizontal share of the pull under a leaning one.
    expect(Math.abs(upright.deck)).toBeLessThan(300);
    expect(-leaning.deck / leaning.stay).toBeGreaterThan(0.85);
    expect(-leaning.deck / leaning.stay).toBeLessThan(0.89);
    expect(-flat.deck).toBeGreaterThan(-leaning.deck * 1.8);
    // Millimetres under the vertical stay, centimetres under the flat one.
    expect(upright.drop).toBeLessThan(0.004);
    expect(leaning.drop).toBeGreaterThan(upright.drop * 3);
    expect(flat.drop).toBeGreaterThan(leaning.drop * 3);
    expect(flat.drop).toBeGreaterThan(0.03);
  });

  it('is as long as the site asks: a cable reaches any joint, whatever the direction and the slope of the deck', () => {
    // On the grid, where the direction has a step short enough: cut there, as ever.
    expect(splitLine('cable', 0, 16, 28, 0)!.map((p) => [p.x2, p.y2])).toEqual([
      [7, 12],
      [14, 8],
      [21, 4],
      [28, 0],
    ]);
    // On the grid, but in a direction whose only step is longer than a piece of cable: equal pieces, off the grid.
    const odd = splitLine('cable', 28, 15, 24, 0)!;
    expect(odd.length).toBe(2);
    expect(odd[0]).toMatchObject({ x1: 28, y1: 15, x2: 26, y2: 7.5 });
    expect(odd[1]).toMatchObject({ x1: 26, y1: 7.5, x2: 24, y2: 0 });
    // To a joint of a deck that slopes, which is off the grid.
    const far = splitLine('cable', 0, 20, 30, -6.4)!;
    expect(far.length).toBe(3);
    for (const p of far) expect(memberLength(p)).toBeLessThanOrEqual(MATERIALS.cable.maxLength);
    expect(far[2]).toMatchObject({ x2: 30, y2: -6.4 });
    expect(far.reduce((s, p) => s + memberLength(p), 0)).toBeCloseTo(Math.hypot(30, 26.4), 2);
    // Wood and steel still stop where they did: a bar has a length it cannot exceed.
    expect(splitLine('steel', 28, 15, 24, 0)).toBeNull();
    expect(splitLine('wood', 0, 0, 5, 0.4)).toBeNull();
    // In the editor: drawn, counted as the pieces it is made of, undone in one step.
    const editor = new EditorModel(level('le-mat'));
    const before = editor.members.length;
    const plan = editor.plan('cable', 0, 0, 17, 7);
    expect(plan.ok).toBe(true);
    expect(plan.parts.length).toBe(2);
    editor.commit([plan]);
    expect(editor.members.length).toBe(before + 2);
    editor.undo();
    expect(editor.members.length).toBe(before);
  });
});

describe('the corniche', () => {
  const site = level('les-falaises');
  const L = 60;
  const y = (x: number) => Math.round(-0.2 * x * 1000) / 1000;
  type Ring = [number, number];
  const high: Ring[] = [
    [0, 11],
    [20, 7],
    [40, 3],
    [60, -1],
  ];
  const low: Ring[] = [
    [10, 3],
    [30, -1],
    [50, -5],
  ];
  const degrees = (r: Ring, x: number) => (Math.atan2(r[1] - y(x), Math.abs(r[0] - x)) * 180) / Math.PI;
  const lengthTo = (r: Ring, x: number) => Math.hypot(r[0] - x, r[1] - y(x));
  const steepest = (x: number) => CORNICHE_RINGS.reduce((a, b) => (degrees(b, x) > degrees(a, x) ? b : a));
  const shortest = (x: number) => CORNICHE_RINGS.reduce((a, b) => (lengthTo(b, x) < lengthTo(a, x) ? b : a));
  /** The shortest stay among those at least `min` degrees steep. */
  const thrifty = (min: number) => (x: number) => CORNICHE_RINGS.filter((r) => degrees(r, x) >= min).reduce((a, b) => (lengthTo(b, x) < lengthTo(a, x) ? b : a));
  const stays = (d: Design) => d.members.filter((m) => m.mat === 'cable');
  const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();

  it('is sixty metres of road hung along a cliff, down twelve metres, under two rows of rings', () => {
    expect(CORNICHE_RINGS).toEqual([...high, ...low]);
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([[0, 0], [L, -12], ...high, ...low]);
    // The upper row is eleven or twelve metres above the road, the lower row five.
    for (const [x, ringY] of high) expect(Math.abs(ringY - y(x) - 11)).toBeLessThanOrEqual(0.01);
    for (const [x, ringY] of low) expect(ringY - y(x)).toBe(5);
    // Nothing to stand on: a wall behind the road, no anchor below it, and no wood or steel on site.
    expect(site.backdrop!.length).toBe(1);
    expect(site.anchors.every((a) => a.y >= y(a.x))).toBe(true);
    expect(site.materials).toEqual(['road', 'cable']);
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(30);
    for (const m of deck) expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(-0.2, 6);
    // The coach drives down the hanging road.
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['bus']);
    expect(Math.round(vehicleMass(VEHICLE_SPECS.bus) / 10) / 100).toBe(12.86);
    const coach = world.vehicles[0];
    const start = coach.y;
    while (world.status === 'running' && world.time < 80) world.advance(0.1);
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(start - coach.y).toBeGreaterThan(11.7);
    expect(start - coach.y).toBeLessThan(12.3);
  });

  it('holds with every joint hung from the ring that gives it the steepest stay: what its third hint describes', () => {
    expect(pieces(corniche(site.anchors, steepest).build())).toEqual(pieces(site.solution));
    // In the words of the hint: from each low ring, the joint under it and its two neighbours; every other joint from the nearest high ring.
    const byHint = (x: number): Ring => low.find((r) => Math.abs(r[0] - x) <= 2) ?? high.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    expect(pieces(corniche(site.anchors, byHint).build())).toEqual(pieces(site.solution));
    expect(stays(site.solution).length).toBe(29);
    // Every stay is in one piece, and at least 55 degrees steep.
    for (const m of stays(site.solution)) {
      expect(memberLength(m)).toBeLessThan(14);
      expect(degrees([m.x1, m.y1], m.x2)).toBeGreaterThan(55);
    }
    const run = runDesign(site, site.solution, 80);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.85);
    // The stays themselves are far from their limit: what works hardest is the deck, between a long stay and a short one.
    const stayPeak = Math.max(...site.solution.members.map((m, i) => (m.mat === 'cable' ? run.peaks[i] : 0)));
    expect(stayPeak).toBeLessThan(0.65);
  });

  it('breaks when its joints are hung from the nearest ring: stays that lie flat let the deck bend', () => {
    const flat = corniche(site.anchors, shortest).build();
    // Cheaper by a fifth, and within the ration: nothing but the test says it is wrong.
    expect(designCost(flat)).toBeLessThan(designCost(site.solution) * 0.85);
    expect(stays(flat).length).toBe(29);
    const flattest = Math.min(...stays(flat).map((m) => degrees([m.x1, m.y1], m.x2)));
    expect(flattest).toBeLessThan(35);
    const run = runDesign(site, flat, 80);
    expect(run.status).toBe('failed');
    const first = flat.members[run.breaks[0].source];
    expect(first.mat).toBe('road');
    expect(run.breaks[0].mode).toBe('bending');
    // The deck gives way at a joint whose stay is flatter than 50 degrees.
    const heldFlat = (x: number) => degrees(shortest(x), x) < 50;
    expect(heldFlat(first.x1) || heldFlat(first.x2)).toBe(true);
    // Stays of 45 degrees and more are not enough either; from 55 degrees on, the coach passes.
    expect(runDesign(site, corniche(site.anchors, thrifty(45)).build(), 80).status).toBe('failed');
    const enough = runDesign(site, corniche(site.anchors, thrifty(55)).build(), 80);
    expect(enough.status).toBe('success');
    expect(enough.breaks.length).toBe(0);
  });

  it('asks so much because the coach is heavy: a car and a van cross on the flat stays', () => {
    const flat = corniche(site.anchors, shortest).build();
    for (const type of ['car', 'van'] as const) {
      const run = runDesign({ ...site, vehicles: [{ ...site.vehicles[0], type }] }, flat, 80);
      expect(run.status, type).toBe('success');
      expect(run.breaks.length, type).toBe(0);
    }
  });

  it('needs every one of its twenty-nine stays, and the site gives twenty-nine cables', () => {
    expect(site.limits).toEqual({ cable: { pieces: 29 } });
    for (const x of [2, 10, 20, 26, 30, 44, 58]) {
      const without: Design = { members: site.solution.members.filter((m) => !(m.mat === 'cable' && m.x2 === x)), floats: [] };
      expect(stays(without).length).toBe(28);
      expect(runDesign(site, without, 80).status, `no stay at ${x}`).toBe('failed');
    }
    const editor = new EditorModel(site);
    for (const m of site.solution.members) {
      const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
      expect(plan.ok).toBe(true);
      editor.commit([plan]);
    }
    expect(allowances(site.limits, editor)[0]).toMatchObject({ pick: 'cable', metres: false, max: 29, used: 29, left: 0 });
    // No joint can be held twice.
    const second = editor.plan('cable', 10, 3, 14, y(14));
    expect(second).toMatchObject({ ok: false, issue: 'limit' });
    expect(second.refusal).toEqual({ short: 'Plus de câble', text: 'Les 29 câbles du chantier sont posés : il n’en reste plus.' });
    // A stay moved to another ring is still one stay: take it away, draw it again.
    editor.eraseMember(editor.members.findIndex((m) => m.mat === 'cable' && m.x2 === 14));
    expect(editor.plan('cable', 10, 3, 14, y(14)).ok).toBe(true);
  });

  it('leaves the third star to who sees that a low ring holds one joint more on the downhill side', () => {
    // Downhill the road falls away from the ring: the stay to the second joint is steeper there than uphill.
    for (const [x] of low) {
      expect(degrees([x, y(x) + 5], x + 4)).toBeGreaterThan(55);
      expect(degrees([x, y(x) + 5], x - 4)).toBeLessThan(47);
    }
    const lean = corniche(site.anchors, thrifty(55)).build();
    const moved = stays(lean).filter((m) => !site.solution.members.some((q) => is(q, m.x1, m.y1, m.x2, m.y2)));
    expect(moved.map((m) => m.x2)).toEqual([14, 34, 54]);
    expect(designCost(lean)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  });
});

describe('the mast', () => {
  const site = level('le-mat');
  const L = 60;
  const at = 30;
  const empty: LevelDef = { ...site, vehicles: [] };
  const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();
  const build = (plan: Parameters<typeof mastBridge>[1] = {}) => mastBridge(site.anchors, plan).build();
  /** The pull of every cable that ends at a joint, as a vector, and the push of the steel bar under it. */
  const atJoint = (world: World, design: Design, x: number, y: number) => {
    const node = world.nodeAt(x, y);
    let left = 0;
    let right = 0;
    let down = 0;
    let bar = 0;
    for (let m = 0; m < world.nMembers; m++) {
      const a = world.ma[m];
      const b = world.mb[m];
      if (a !== node && b !== node) continue;
      const other = a === node ? b : a;
      const d = design.members[world.mSource[m]];
      const ux = world.x[other] - world.x[node];
      const uy = world.y[other] - world.y[node];
      const len = Math.hypot(ux, uy);
      if (d.mat === 'cable') {
        const t = Math.max(0, world.mForce[m]);
        if (ux < 0) left += (t * -ux) / len;
        else right += (t * ux) / len;
        down += (t * -uy) / len;
      } else if (d.mat === 'steel' && uy < 0) bar = world.mForce[m];
    }
    return { left, right, down, bar, x: world.x[node] };
  };

  it('is sixty metres across on one needle, between a descent of nine metres and another of six', () => {
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [at, -3],
    ]);
    expect(site.solution.members.filter((m) => m.mat === 'road').length).toBe(30);
    expect(site.course!.map(([, y]) => y)).toEqual([9, 9, 0, 0, 0, 0, -6, -6]);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['van', 'van']);
    const lead = world.vehicles[0];
    const start = lead.y;
    let onBridge = NaN;
    while (world.status === 'running' && world.time < 80) {
      world.advance(0.1);
      if (Number.isNaN(onBridge) && lead.x > at) onBridge = lead.y;
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(start - onBridge).toBeGreaterThan(8.6);
    expect(start - onBridge).toBeLessThan(9.4);
    expect(onBridge - lead.y).toBeGreaterThan(5.6);
    expect(onBridge - lead.y).toBeLessThan(6.4);
  });

  it('is built as its third hint says: a mast of six bars, a fan from its top, a stay to each bank, and every joint of the mast held on both sides', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    // From the needle to the deck, then five bars of 3 m above it.
    for (let y = -3; y < 15; y += 3) b.steel([at, y], [at, y + 3]);
    for (const s of [-1, 1]) {
      for (const d of [6, 12, 18, 24, 30]) b.cable([at, 15], [at + s * d, 0]);
      for (const [h, d] of [
        [3, 4],
        [6, 8],
        [9, 12],
        [12, 16],
      ]) {
        b.cable([at, h], [at + s * d, 0]);
      }
    }
    // A thin girder: a V under each piece of deck, its point 1 m under the road, and a chord from point to point.
    for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, -1], [x + 2, 0]);
    b.add('wood', 1, -1, L - 1, -1);
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    const run = runDesign(site, site.solution, 80);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.55);
    expect(run.peakUtil).toBeLessThan(0.8);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
    // The mirror draws every cable on both sides at once.
    expect(site.axis).toBe(at);
  });

  it('balances the pulls at the top of its mast: the horizontal shares cancel, the vertical ones add up and push the mast down', () => {
    const world = new World(empty, site.solution);
    world.advance(8);
    const top = atJoint(world, site.solution, at, 15);
    expect(top.left).toBeGreaterThan(20e3);
    // To the left and to the right: the same, to within two per cent.
    expect(Math.abs(top.left - top.right) / top.left).toBeLessThan(0.02);
    // What the cables pull down, the bar under the top pushes back (compression is counted negative),
    // and a little more: the joint weighs half of the bar and half of every cable that hangs from it.
    expect(-top.bar).toBeGreaterThan(top.down);
    expect(-top.bar).toBeLessThan(top.down * 1.08);
    // And so at every joint of the mast: each bar pushes more than the one above it.
    let above = -top.bar;
    for (const y of [12, 9, 6, 3]) {
      const j = atJoint(world, site.solution, at, y);
      expect(Math.abs(j.left - j.right)).toBeLessThan(0.02 * top.left);
      expect(-j.bar).toBeGreaterThan(above);
      above = -j.bar;
    }
  });

  it('leans towards the vans when they load one side, and is held back by the long stay to the other bank', () => {
    const world = new World(site, site.solution);
    const lead = world.vehicles[0];
    const back = world.vehicles[1];
    world.advance(4);
    const rest = atJoint(world, site.solution, at, 15);
    // Until both vans are on the left half of the bridge.
    while (world.status === 'running' && !(back.x > 6 && lead.x > 14)) world.advance(0.05);
    expect(lead.x).toBeLessThan(at - 4);
    const loaded = atJoint(world, site.solution, at, 15);
    // The top has moved to the left, by a few centimetres only…
    expect(rest.x - loaded.x).toBeGreaterThan(0.01);
    expect(rest.x - loaded.x).toBeLessThan(0.12);
    // … because the pull to the right has grown with the pull to the left, and it is the long stay to the right bank that took it.
    expect(loaded.left).toBeGreaterThan(rest.left * 1.1);
    expect(Math.abs(loaded.left - loaded.right) / loaded.left).toBeLessThan(0.05);
    const stayToBank = (w: World) => {
      for (let m = 0; m < w.nMembers; m++) {
        const d = site.solution.members[w.mSource[m]];
        if (d.mat === 'cable' && (is(d, at, 15, L, 0) || (d.x2 === L && d.y2 === 0 && d.x1 > at))) return w.mForce[m];
      }
      return NaN;
    };
    const restWorld = new World(empty, site.solution);
    restWorld.advance(8);
    expect(stayToBank(world)).toBeGreaterThan(stayToBank(restWorld) * 2);
  });

  it('breaks without its two stays to the banks: the mast leans, the deck comes down', () => {
    const design = build({ back: false });
    expect(design.members.length).toBe(site.solution.members.length - 6);
    const world = new World(site, design);
    const top = world.nodeAt(at, 15);
    world.advance(4);
    const rest = world.x[top];
    let lean = 0;
    while (world.status === 'running' && world.breaks.length === 0 && world.time < 80) {
      world.advance(0.05);
      lean = Math.max(lean, rest - world.x[top]);
    }
    expect(world.breaks.length).toBeGreaterThan(0);
    // The vans are on the left half; the top of the mast has gone to the left several times further than with the stays.
    expect(world.vehicles[0].x).toBeLessThan(at);
    expect(lean).toBeGreaterThan(0.15);
    expect(runDesign(site, design, 80).status).toBe('failed');
  });

  it('folds when a joint of its mast is not held on both sides, and falls at once with stays on one side only', () => {
    // A fan from the top and nothing on the other joints of the mast: a chain of five bars, pushed from above.
    const chain = build({ braces: false });
    const run = runDesign(site, chain, 80);
    expect(run.status).toBe('failed');
    // No bar of the mast breaks: it folds at its joints, and the deck it no longer carries gives way.
    expect(run.breaks.every((k) => chain.members[k.source].mat !== 'steel')).toBe(true);
    const world = new World(site, chain);
    const mid = world.nodeAt(at, 9);
    while (world.breaks.length === 0 && world.time < 80) world.advance(0.05);
    expect(Math.abs(world.x[mid] - at)).toBeGreaterThan(0.3);
    // Stays on the left only: before the first van is on the bridge.
    const oneSide = build({ side: -1 });
    const fall = runDesign(site, oneSide, 80);
    expect(fall.status).toBe('failed');
    expect(fall.breaks[0].t).toBeLessThan(3);
  });

  it('is given 150 m of wood: a thin girder, which needs the stays to the banks; not the thick one, which would do without', () => {
    expect(site.limits).toEqual({ wood: { metres: 150 } });
    expect(lengthOf(site.solution, 'wood')).toBeGreaterThan(140);
    expect(lengthOf(site.solution, 'wood')).toBeLessThan(150);
    const thick = build({ depth: 2, back: false });
    expect(lengthOf(thick, 'wood')).toBeGreaterThan(185);
    // It would carry the vans without the long stays…
    expect(runDesign(site, thick, 80).status).toBe('success');
    // … but the site refuses it.
    const editor = new EditorModel(site);
    let refused: ReturnType<EditorModel['plan']> | null = null;
    for (const m of thick.members) {
      const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
      if (!plan.ok) {
        refused = plan;
        break;
      }
      editor.commit([plan]);
    }
    expect(refused).toMatchObject({ ok: false, issue: 'limit' });
    expect(refused!.refusal!.short).toBe('Pas assez de bois');
    // No girder at all, and the deck bends between two stays under the first van.
    const bare = runDesign(site, build({ depth: 0 }), 80);
    expect(bare.status).toBe('failed');
    expect(bare.breaks[0].mode).toBe('bending');
  });

  it('forgives the mast: three to six bars above the road, a fan every six or eight metres', () => {
    for (const bars of [3, 4, 6]) {
      for (const every of [6, 8]) {
        const run = runDesign(site, build({ bars, every }), 80);
        expect(run.status, `${bars} bars, every ${every} m`).toBe('success');
        expect(run.breaks.length, `${bars} bars, every ${every} m`).toBe(0);
        expect(run.peakUtil, `${bars} bars, every ${every} m`).toBeLessThan(0.93);
      }
    }
    // The third star: a mast of four bars and a fan every ten metres.
    const lean = build({ bars: 4, every: 10 });
    expect(designCost(lean)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
  });
});

describe('the girder', () => {
  const girder = MATERIALS.girder;
  const steel = MATERIALS.steel;
  /** A gap with flat banks and nothing in it. */
  const gap = (L: number, extra: Partial<LevelDef> = {}) => ({
    terrain: [
      [
        { x: -60, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: -40 },
        { x: -60, y: -40 },
      ],
      [
        { x: L, y: 0 },
        { x: L + 60, y: 0 },
        { x: L + 60, y: -40 },
        { x: L, y: -40 },
      ],
    ],
    anchors: [
      { x: 0, y: 0 },
      { x: L, y: 0 },
    ],
    vehicles: [],
    bounds: { minX: -70, maxX: L + 70, minY: -50, maxY: 40 },
    ...extra,
  });
  /** The largest bending moment in the pieces of a material, N·m. */
  const bending = (world: World, design: Design, mat: DesignMember['mat']) => {
    let most = 0;
    for (let b = 0; b < world.nBends; b++) if (design.members[world.mSource[world.bm1[b]]].mat === mat) most = Math.max(most, Math.abs(world.bMoment[b]));
    return most;
  };

  it('is a steel beam: twice the strength and the weight of a bar, three times its price, and it resists bending', () => {
    expect(girder.tensionMax).toBe(2 * steel.tensionMax);
    expect(girder.crushMax).toBe(2 * steel.crushMax);
    expect(girder.density).toBe(2 * steel.density);
    expect(girder.cost).toBe(3 * steel.cost);
    expect(girder.EA).toBe(2 * steel.EA);
    expect(girder.bendMax).toBe(300e3);
    expect(girder.bendEI).toBe(5e7);
    // A bar, a cable: none at all. The deck: thirty times less.
    expect(steel.bendMax).toBe(0);
    expect(MATERIALS.wood.bendMax).toBe(0);
    expect(MATERIALS.road.bendMax * 30).toBe(girder.bendMax);
    // Its pieces are four metres at most, and none of them buckles before it is crushed.
    expect(girder.maxLength).toBeCloseTo(4, 1);
    expect(girder.tensionOnly).toBe(false);
  });

  it('is offered only where the reference bridge is built with it, and never in the first world', () => {
    // It was the canyon's alone; the summits and the city build with it too. No site lists it for show.
    const offered = LEVELS.filter((l) => l.materials.includes('girder'));
    for (const l of offered) {
      expect(l.solution.members.some((m) => m.mat === 'girder'), l.id).toBe(true);
      expect(l.world, l.id).toBeGreaterThan(1);
    }
    expect(offered.map((l) => l.id)).toContain('l-arche');
  });

  it('carries as a beam does: under a load spread along twelve metres, the moment w·L²/8 in its middle and the sag 5·w·L⁴/384·E·I', () => {
    const L = 12;
    const site = gap(L, { deckLoad: 840 });
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    b.add('girder', 0, 0, L, 0);
    const design = b.build();
    // Laid along the deck, it is cut at every joint of the deck: six pieces, one beam.
    expect(design.members.filter((m) => m.mat === 'girder').length).toBe(6);
    const world = new World(site, design);
    world.advance(10);
    expect(world.breaks.length).toBe(0);
    const w = (840 + MATERIALS.road.density + girder.density) * 9.81;
    const moment = bending(world, design, 'girder');
    expect(moment / ((w * L * L) / 8)).toBeGreaterThan(0.95);
    expect(moment / ((w * L * L) / 8)).toBeLessThan(1.05);
    const sag = -world.y[world.nodeAt(L / 2, 0)];
    const theory = (5 * w * L ** 4) / (384 * girder.bendEI);
    expect(theory).toBeGreaterThan(0.05);
    expect(sag / theory).toBeGreaterThan(0.9);
    expect(sag / theory).toBeLessThan(1.12);
    // Four metres longer, and the same load breaks it by bending: w·L²/8 is then more than it can take.
    expect((w * 16 * 16) / 8).toBeGreaterThan(girder.bendMax);
    const longer = gap(16, { deckLoad: 840 });
    const long = new Blueprint(longer.anchors).road(0, 0, 16, 0).add('girder', 0, 0, 16, 0).build();
    const broken = new World(longer, long);
    broken.advance(10);
    expect(broken.breaks[0].mode).toBe('bending');
    expect(long.members[broken.breaks[0].source].mat).toBe('girder');
    expect(broken.breaks[0].capacity).toBe(girder.bendMax);
  });

  it('is bent four times as hard when it is twice as long, and crosses twelve metres under a lorry, not twenty: what its page of the notebook says', () => {
    const moment = (L: number) => {
      const site = gap(L, { deckLoad: 400 });
      const design = new Blueprint(site.anchors).road(0, 0, L, 0).add('girder', 0, 0, L, 0).build();
      const world = new World(site, design);
      world.advance(10);
      expect(world.breaks.length).toBe(0);
      return bending(world, design, 'girder');
    };
    // (Eight and sixteen metres: both have a joint in their middle, where the moment is largest.)
    expect(moment(16) / moment(8)).toBeGreaterThan(3.8);
    expect(moment(16) / moment(8)).toBeLessThan(4.2);
    const crossing = (L: number) => {
      const site = gap(L, { vehicles: [{ type: 'truck', x: -7, goalX: L + 10 }] });
      return runDesign(site, new Blueprint(site.anchors).road(0, 0, L, 0).add('girder', 0, 0, L, 0).build(), 40);
    };
    const short = crossing(12);
    expect(short.status).toBe('success');
    expect(short.breaks.length).toBe(0);
    expect(short.peakUtil).toBeLessThan(0.85);
    const long = crossing(20);
    expect(long.status).toBe('failed');
    expect(long.breaks[0].mode).toBe('bending');
    // And on forty-eight metres it breaks before anything rolls on it: w·L²/8 for the deck and the girder alone is more than it can take.
    const own = (MATERIALS.road.density + girder.density) * 9.81;
    expect((own * 48 * 48) / 8).toBeGreaterThan(girder.bendMax);
    expect((own * 28 * 28) / 8).toBeLessThan(girder.bendMax);
  });

  it('keeps its line where bars laid end to end fold: a van crosses twelve metres on a girder, not on steel bars', () => {
    const site = gap(12, { vehicles: [{ type: 'van', x: -6, goalX: 20 }] });
    const bars = new Blueprint(site.anchors).road(0, 0, 12, 0);
    for (let x = 0; x < 12; x += 2) bars.steel([x, 0], [x + 2, 0]);
    // Bars are hinged at their joints: only the deck holds them in line, and it gives way under the van.
    const chain = runDesign(site, bars.build(), 30);
    expect(chain.status).toBe('failed');
    expect(chain.breaks[0].mode).toBe('bending');
    const beam = runDesign(site, new Blueprint(site.anchors).road(0, 0, 12, 0).add('girder', 0, 0, 12, 0).build(), 30);
    expect(beam.status).toBe('success');
    expect(beam.breaks.length).toBe(0);
    expect(beam.peakUtil).toBeLessThan(0.6);
  });

  it('vaults from a joint to a higher one: a parabola cut every two metres, level where it arrives', () => {
    const parts = splitLine('girder', 0, 0, 28, 12)!;
    expect(parts.length).toBe(14);
    expect(parts.map((p) => p.x2)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28]);
    for (const p of parts) {
      expect(p.mat).toBe('girder');
      // Every joint on the curve 12·(1 − ((x − 28) / 28)²), to the millimetre: a hanging cable upside down.
      expect(p.y2).toBeCloseTo(12 * (1 - ((p.x2 - 28) / 28) ** 2), 3);
      expect(p.y2).toBe(archY(p.x2, 12));
      expect(memberLength(p)).toBeLessThan(girder.maxLength);
    }
    // Steepest at its foot, level at its crown; the slope changes by the same amount at every joint.
    const slopes = parts.map((p) => (p.y2 - p.y1) / (p.x2 - p.x1));
    expect(slopes[0]).toBeGreaterThan(0.8);
    expect(slopes[13]).toBeLessThan(0.04);
    for (let i = 1; i < slopes.length; i++) expect(slopes[i] - slopes[i - 1]).toBeCloseTo((-2 * 12 * 2) / 28 ** 2, 3);
    // Drawn from the crown down to the foot, it is the same curve.
    const back = splitLine('girder', 28, 12, 0, 0)!;
    expect(back.map((p) => [p.x2, p.y2, p.x1, p.y1]).reverse()).toEqual(parts.map((p) => [p.x1, p.y1, p.x2, p.y2]));
    // The mirror image of the cable that hangs between the same joints.
    const cable = splitLine('maincable', 0, 12, 28, 0)!;
    for (const c of cable) expect(c.y2).toBeCloseTo(12 - archY(c.x2, 12), 3);
  });

  it('is a straight line when it is level or steep: a beam, a column, a strut', () => {
    expect(splitLine('girder', 0, 0, 12, 0)!.map((p) => [p.x1, p.x2])).toEqual([
      [0, 4],
      [4, 8],
      [8, 12],
    ]);
    const column = splitLine('girder', 6, -3, 6, 9)!;
    expect(column.map((p) => [p.y1, p.y2])).toEqual([
      [-3, 1],
      [1, 5],
      [5, 9],
    ]);
    // Steeper than one in one, in a direction where the grid has no step short enough: equal pieces.
    const strut = splitLine('girder', 0, 0, 3, 8)!;
    expect(strut.length).toBe(3);
    for (const p of strut) expect(memberLength(p)).toBeCloseTo(Math.hypot(3, 8) / 3, 2);
    // A steel bar in the same place cannot be built.
    expect(splitLine('steel', 0, 0, 3, 8)).toBeNull();
  });

  it('touches a joint it would pass a hand away from: a rib that comes up under a deck meets it before its end, and runs along it', () => {
    const deck = (x: number, y: number) => y === 0 && x % 2 === 0;
    // From ten metres under the road to the road, fourteen metres away: its last joint but one would be 20 cm under a joint of the deck.
    const free = splitLine('girder', 0, -10, 14, 0)!;
    expect(free[5].y2).toBeCloseTo(-0.204, 3);
    const strut = splitLine('girder', 0, -10, 14, 0, deck)!;
    expect(strut.length).toBe(7);
    expect(strut[5]).toMatchObject({ x2: 12, y2: 0 });
    expect(strut[6]).toMatchObject({ x1: 12, y1: 0, x2: 14, y2: 0 });
    // Every other joint is where the curve puts it: 82 cm under the road is a post's length, not a touch.
    for (let i = 0; i < 5; i++) expect(strut[i].y2).toBe(free[i].y2);
    expect(strut[4].y2).toBeCloseTo(-0.816, 3);
    // The arch of the great arch springs from the road and never comes back near it.
    expect(splitLine('girder', 0, 0, 28, 12, deck)).toEqual(splitLine('girder', 0, 0, 28, 12));
    // A cable that hangs does not touch: it is drawn where it hangs.
    expect(splitLine('maincable', 0, 12, 50, 0, deck)).toEqual(splitLine('maincable', 0, 12, 50, 0));
  });

  it('drawn in one stroke or in several, is the same arch: pushed higher by its free end, it vaults anew from its foot', () => {
    const site = level('l-arche');
    const once = new EditorModel(site);
    once.commit([once.plan('girder', 0, 0, 28, 12)]);
    expect(once.members.length).toBe(14);
    const twice = new EditorModel(site);
    twice.commit([twice.plan('girder', 0, 0, 12, 6)]);
    expect(twice.members.length).toBe(6);
    const second = twice.plan('girder', 12, 6, 28, 12);
    expect(second.ok).toBe(true);
    expect(second.drops?.length).toBe(6);
    expect(second.parts.length).toBe(14);
    expect(second.cost).toBe(once.cost - twice.cost);
    twice.commit([second]);
    expect(twice.members).toEqual(once.members);
    twice.undo();
    expect(twice.members.length).toBe(6);
    // From the crown down to the other foot: the other half, level at the same joint.
    const down = once.plan('girder', 28, 12, 56, 0);
    expect(down.ok).toBe(true);
    expect(down.drops).toBeUndefined();
    once.commit([down]);
    expect(once.members.length).toBe(28);
    // A column is not an arch: raised by its top, it simply grows.
    const column = new EditorModel(site);
    column.commit([column.plan('girder', 0, 0, 0, 4)]);
    const taller = column.plan('girder', 0, 4, 0, 8);
    expect(taller.ok).toBe(true);
    expect(taller.drops).toBeUndefined();
  });
});

describe('the great arch', () => {
  const site = level('l-arche');
  const L = 56;
  const empty: LevelDef = { ...site, vehicles: [] };
  const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();
  const build = (plan: Parameters<typeof archBridge>[1] = {}) => archBridge(site.anchors, plan).build();
  const ribOf = (d: Design) => d.members.filter((m) => m.mat === 'girder');
  /** The crossing with nothing allowed to break: the largest bending moment the arch had to take, and where. */
  const bendingOfArch = (d: Design, lv: LevelDef = site) => {
    const world = new World(lv, d, { unbreakable: true });
    let most = 0;
    let at = 0;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.02);
      for (let b = 0; b < world.nBends; b++) {
        if (d.members[world.mSource[world.bm1[b]]].mat !== 'girder') continue;
        const moment = Math.abs(world.bMoment[b]);
        if (moment > most) {
          most = moment;
          at = world.x[world.bj[b]];
        }
      }
    }
    return { most, at };
  };

  it('is fifty-six metres from rim to rim, between a climb of six metres and another of eight, with no bar on site', () => {
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
    ]);
    expect(site.materials).toEqual(['road', 'cable', 'girder']);
    // The foot of the climb beyond the arch is rounded over 8 m, from 4 m after the rim: 31 cm of rock where the corner was.
    const y = (x: number) => courseHeight(site.course!, x);
    expect([-120, -46, -22, 0, L, L + 4, L + 34, L + 140].map(y)).toEqual([-6, -6, 0, 0, 0, 0, 8, 8]);
    expect(y(L + 8)).toBeCloseTo(0.308, 3);
    expect(y(L + 12)).toBeCloseTo((8 * 4) / 26, 3);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['truck', 'van']);
    const lorry = world.vehicles[0];
    const start = lorry.y;
    let onBridge = NaN;
    while (world.status === 'running' && world.time < 80) {
      world.advance(0.1);
      if (Number.isNaN(onBridge) && lorry.x > L / 2) onBridge = lorry.y;
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(onBridge - start).toBeGreaterThan(5.6);
    expect(onBridge - start).toBeLessThan(6.4);
    expect(lorry.y - onBridge).toBeGreaterThan(7.6);
    expect(lorry.y - onBridge).toBeLessThan(8.4);
  });

  it('is built as its third hint says: an arch twelve metres high, two hangers from each of its joints, six metres to the left and to the right', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    b.add('girder', 0, 0, 28, 12).add('girder', L, 0, 28, 12);
    for (let x = 2; x < L; x += 2) {
      if (x - 6 > 0) b.cable([x, archY(x, 12)], [x - 6, 0]);
      if (x + 6 < L) b.cable([x, archY(x, 12)], [x + 6, 0]);
    }
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    // Forty-eight hangers, each in one piece; every joint of the deck hangs from one at least.
    const hangers = site.solution.members.filter((m) => m.mat === 'cable');
    expect(hangers.length).toBe(48);
    for (const h of hangers) expect(memberLength(h)).toBeLessThan(MATERIALS.cable.maxLength);
    for (let x = 2; x < L; x += 2) expect(hangers.some((h) => h.x2 === x && h.y2 === 0)).toBe(true);
    const run = runDesign(site, site.solution, 80);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.55);
    expect(run.peakUtil).toBeLessThan(0.75);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  });

  it('carries by compression alone, and pushes on the rock of its banks: twice as hard when it is half as high', () => {
    const atRest = (rise: number) => {
      const d = build({ rise });
      const world = new World(empty, d);
      world.advance(8);
      let crown = 0;
      let foot = 0;
      let footSlope = 0;
      let pulled = 0;
      for (let m = 0; m < world.nMembers; m++) {
        const q = d.members[world.mSource[m]];
        if (q.mat !== 'girder') continue;
        pulled = Math.max(pulled, world.mForce[m]);
        if (Math.max(q.x1, q.x2) === L / 2) crown = -world.mForce[m];
        if (Math.min(q.x1, q.x2) === 0) {
          foot = -world.mForce[m];
          footSlope = Math.abs(q.y2 - q.y1) / Math.abs(q.x2 - q.x1);
        }
      }
      return { crown, foot, push: foot / Math.hypot(1, footSlope), pulled };
    };
    const high = atRest(12);
    const low = atRest(6);
    // Not one piece of the arch is pulled.
    expect(high.pulled).toBe(0);
    expect(low.pulled).toBe(0);
    expect(high.crown).toBeGreaterThan(50e3);
    // What the foot pushes sideways on the bank is what the crown carries: the thrust runs the whole length of the arch.
    expect(high.push / high.crown).toBeGreaterThan(0.9);
    expect(high.push / high.crown).toBeLessThan(1.1);
    // Half the height: nearly twice the thrust.
    expect(low.crown / high.crown).toBeGreaterThan(1.7);
    expect(low.crown / high.crown).toBeLessThan(2.1);
  });

  it('bends and breaks under the lorry when its hangers come straight down, near a quarter of its span', () => {
    const straight = build({ lean: 0 });
    expect(straight.members.filter((m) => m.mat === 'cable').length).toBe(27);
    const run = runDesign(site, straight, 80);
    expect(run.status).toBe('failed');
    const first = straight.members[run.breaks[0].source];
    expect(first.mat).toBe('girder');
    expect(run.breaks[0].mode).toBe('bending');
    expect(run.breaks[0].capacity).toBe(MATERIALS.girder.bendMax);
    // The lorry is on the first third of the bridge; the arch gives way between 6 and 16 m from the bank.
    expect(run.world.vehicles[0].x).toBeGreaterThan(4);
    expect(run.world.vehicles[0].x).toBeLessThan(20);
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(6);
    expect(Math.max(first.x1, first.x2)).toBeLessThanOrEqual(16);
    // A van alone crosses it: the arch bends in proportion to what rolls under it.
    const van = runDesign({ ...site, vehicles: [{ ...site.vehicles[0], type: 'van' }] }, straight, 80);
    expect(van.status).toBe('success');
    expect(van.breaks.length).toBe(0);
  });

  it('bends less than half as much when its hangers lean and cross: the triangles spread the load along the arch', () => {
    const straight = bendingOfArch(build({ lean: 0 }));
    const crossed = bendingOfArch(site.solution);
    expect(straight.most).toBeGreaterThan(MATERIALS.girder.bendMax * 1.2);
    expect(crossed.most).toBeLessThan(MATERIALS.girder.bendMax * 0.75);
    expect(straight.most / crossed.most).toBeGreaterThan(2);
    // Under hangers that come straight down, the worst place is near a quarter of the span.
    expect(Math.min(straight.at, L - straight.at)).toBeGreaterThan(8);
    expect(Math.min(straight.at, L - straight.at)).toBeLessThan(20);
    // Hangers that lean a little are not enough; from four metres on, the lorry passes.
    expect(runDesign(site, build({ lean: 2 }), 80).status).toBe('failed');
    for (const lean of [4, 6, 8]) {
      const run = runDesign(site, build({ lean }), 80);
      expect(run.status, `leaning ${lean} m`).toBe('success');
      expect(run.breaks.length, `leaning ${lean} m`).toBe(0);
    }
  });

  it('forgives the height of the arch from eight to sixteen metres, and fails when it is nearly flat', () => {
    for (const rise of [8, 10, 14, 16]) {
      const run = runDesign(site, build({ rise }), 80);
      expect(run.status, `${rise} m high`).toBe('success');
      expect(run.breaks.length, `${rise} m high`).toBe(0);
      expect(run.peakUtil, `${rise} m high`).toBeLessThan(0.85);
    }
    expect(runDesign(site, build({ rise: 4 }), 80).status).toBe('failed');
    // The third star: an arch eight metres high. Lower hangers are shorter, and the arch itself is shorter.
    const low = build({ rise: 8 });
    expect(designCost(low)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
  });

  it('is given one arch and no more: sixty-six metres of girder', () => {
    expect(site.limits).toEqual({ girder: { metres: 66 } });
    expect(lengthOf(site.solution, 'girder')).toBeGreaterThan(62);
    expect(lengthOf(site.solution, 'girder')).toBeLessThan(62.5);
    const editor = new EditorModel(site);
    const half = editor.plan('girder', 0, 0, 28, 12);
    const other = editor.plan('girder', L, 0, 28, 12, half.parts);
    expect(other.ok).toBe(true);
    editor.commit([half, other]);
    expect(ribOf({ members: editor.members, floats: [] }).length).toBe(28);
    expect(allowances(site.limits, editor)[0]).toMatchObject({ pick: 'girder', metres: true, max: 66 });
    // What is left would not make a beam along the deck, nor a second arch under the first.
    const beam = editor.plan('girder', 0, 0, L, 0);
    expect(beam).toMatchObject({ ok: false, issue: 'limit' });
    expect(beam.refusal?.short).toBe('Pas assez de poutre');
    // Cable is not rationed.
    expect(editor.plan('cable', 28, 12, 22, 0).ok).toBe(true);
  });

  it('could not be a chain of bars: hinged at every joint, an arch gives way before anything rolls on it', () => {
    // The level has no bars to offer; this is what its girder is for. The same curve in steel bars, the same hangers straight down.
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    for (let x = 0; x < L; x += 2) b.steel([x, archY(x, 12)], [x + 2, archY(x + 2, 12)]);
    for (let x = 2; x < L; x += 2) b.cable([x, archY(x, 12)], [x, 0]);
    const chain = b.build();
    const world = new World(empty, chain);
    world.advance(6);
    expect(world.breaks.length).toBeGreaterThan(0);
    expect(world.breaks[0].t).toBeLessThan(4);
    // The girder along the same curve does not move by more than a hand.
    const arch = new World(empty, build({ lean: 0 }));
    const crown = arch.nodeAt(L / 2, 12);
    arch.advance(6);
    expect(arch.breaks.length).toBe(0);
    expect(12 - arch.y[crown]).toBeLessThan(0.1);
  });
});

describe('a bracket', () => {
  // A girder hinged on the bank and held level by a cable from a ring above it; snow on the deck it carries,
  // so that the weight is known: what the notebook says of the lever arm, measured.
  const bracket = (reach: number, height: number) => {
    const anchors = [
      { x: 0, y: 0 },
      { x: 0, y: height },
    ];
    const site = {
      terrain: [
        [
          { x: -60, y: height + 4 },
          { x: 0, y: height + 4 },
          { x: 0, y: -40 },
          { x: -60, y: -40 },
        ],
      ],
      anchors,
      vehicles: [],
      bounds: { minX: -70, maxX: 80, minY: -50, maxY: 60 },
      deckLoad: 400,
    };
    const design = new Blueprint(anchors).road(0, 0, reach, 0).add('girder', 0, 0, reach, 0).cable([0, height], [reach, 0]).build();
    const world = new World(site, design);
    world.advance(10);
    let tie = 0;
    let push = 0;
    for (let m = 0; m < world.nMembers; m++) {
      const d = design.members[world.mSource[m]];
      if (d.mat === 'cable') tie = Math.max(tie, world.mForce[m]);
      // The girder and the deck that lies on it push on the bank together.
      if ((d.mat === 'girder' || d.mat === 'road') && Math.min(d.x1, d.x2) === 0) push -= world.mForce[m];
    }
    // The moment of every weight about the bank: the deck and its snow, the girder, the cable.
    const perMetre = (MATERIALS.road.density + 400 + MATERIALS.girder.density) * 9.81;
    const cable = MATERIALS.cable.density * Math.hypot(reach, height) * 9.81;
    const moment = (perMetre * reach * reach) / 2 + (cable * reach) / 2;
    return { tie, pullAtRing: (tie * reach) / Math.hypot(reach, height), push, moment, breaks: world.breaks.length, tip: -world.y[world.nodeAt(reach, 0)] };
  };

  it('is held by a couple: the ring above pulls, the bank below pushes, each by the moment of the weights divided by the distance between them', () => {
    const b = bracket(8, 6);
    expect(b.breaks).toBe(0);
    expect(b.moment).toBeGreaterThan(150e3);
    // Moment = force × lever arm, to within a few per cent (the tip has come down a little).
    expect((b.pullAtRing * 6) / b.moment).toBeGreaterThan(0.95);
    expect((b.pullAtRing * 6) / b.moment).toBeLessThan(1.05);
    // What the ring pulls sideways, the bank pushes back, through the girder and the deck.
    expect(b.push / b.pullAtRing).toBeGreaterThan(0.97);
    expect(b.push / b.pullAtRing).toBeLessThan(1.03);
  });

  it('works half as hard when its two attachments are twice as far apart, and harder the further it reaches', () => {
    const near = bracket(8, 4);
    const far = bracket(8, 8);
    expect(far.breaks + near.breaks).toBe(0);
    expect(near.pullAtRing / far.pullAtRing).toBeGreaterThan(1.9);
    expect(near.pullAtRing / far.pullAtRing).toBeLessThan(2.15);
    // The same weight per metre reaching half as far again: the moment grows as the square of the reach.
    const long = bracket(12, 8);
    expect(long.moment / far.moment).toBeGreaterThan(2.2);
    expect(long.pullAtRing / far.pullAtRing).toBeGreaterThan(2.1);
    expect(long.pullAtRing / far.pullAtRing).toBeLessThan(2.4);
  });

  it('cannot do without one of the two: a girder held at one point turns about it', () => {
    const anchors = [{ x: 0, y: 0 }];
    const site = {
      terrain: [
        [
          { x: -60, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: -40 },
          { x: -60, y: -40 },
        ],
      ],
      anchors,
      vehicles: [],
      bounds: { minX: -70, maxX: 80, minY: -50, maxY: 60 },
    };
    const design = new Blueprint(anchors).road(0, 0, 8, 0).add('girder', 0, 0, 8, 0).build();
    const world = new World(site, design);
    world.advance(3);
    // Nothing breaks: the whole arm swings down about the bank, like a door about its hinge.
    expect(world.y[world.nodeAt(8, 0)]).toBeLessThan(-3);
  });
});

describe('the two cantilevers', () => {
  const site = level('le-porte-a-faux');
  const L = 68;
  const P = 14;
  const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();
  const build = (plan: Parameters<typeof cantileverBridge>[1] = {}) => cantileverBridge(site.anchors, plan).build();
  const lorry = (run: ReturnType<typeof runDesign>) => run.world.vehicles[1];

  it('is sixty-eight metres at the top of a pass, on two needles that stop ten metres under the road', () => {
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [P, -10],
      [L - P, -10],
    ]);
    expect(site.materials).toEqual(['road', 'steel', 'cable', 'girder']);
    expect(site.course!.map(([, y]) => y)).toEqual([-6, -6, 0, 0, 0, 0, -6, -6]);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['scooter', 'truck']);
    const truck = world.vehicles[1];
    const start = truck.y;
    let top = -Infinity;
    while (world.status === 'running' && world.time < 90) {
      world.advance(0.1);
      top = Math.max(top, truck.y);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    // Up six metres to the bridge, and down six metres after it.
    expect(top - start).toBeGreaterThan(5.6);
    expect(top - start).toBeLessThan(6.6);
    expect(top - truck.y).toBeGreaterThan(5.6);
    expect(top - truck.y).toBeLessThan(6.6);
  });

  it('is built as its third hint says: a column and a tower on each needle, two struts from its foot, two ties from its top', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    for (const p of [P, L - P]) {
      // One girder of 18 m, from the rock to 8 m above the road.
      b.add('girder', p, -10, p, 8);
      for (const dir of [-1, 1]) {
        const tip = p + dir * 14;
        // A strut between the foot and the road, 14 m away: it vaults, touches the road 2 m before its end, and runs along it.
        // (Drawn from the foot up or from the road down, it is the same curve.)
        expect(pieces({ members: splitLine('girder', p, -10, tip, 0, (x, y) => y === 0 && x % 2 === 0)!, floats: [] }).length).toBe(7);
        b.add('girder', tip, 0, p, -10);
        for (const t of [4, 6, 8]) {
          const x = tip - dir * t;
          const y = Math.round(-10 * (t / 14) ** 2 * 1000) / 1000;
          expect(-y).toBeGreaterThan(0.5);
          expect(-y).toBeLessThan(4);
          b.steel([x, y], [x, 0]);
        }
        b.cable([p, 8], [tip, 0]);
        b.cable([p, 8], [p + dir * 4, 0]);
        b.cable([p, 4], [p + dir * 2, 0]);
      }
    }
    b.add('girder', P + 14, 0, L - P - 14, 0);
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    // Every joint of the deck is held: by a post, a cable, a strut, a column, or the girder of the middle.
    for (let x = 2; x < L; x += 2) {
      expect(site.solution.members.some((m) => m.mat !== 'road' && ((m.x1 === x && m.y1 === 0) || (m.x2 === x && m.y2 === 0))), `joint at ${x}`).toBe(true);
    }
    const run = runDesign(site, site.solution, 90);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.85);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  });

  it('cannot be a girder laid from one column to the other: forty metres are too far, it breaks by bending under the lorry', () => {
    const plain = build({ struts: false, tower: 0, beam: true });
    expect(plain.members.filter((m) => m.mat === 'steel' || m.mat === 'cable').length).toBe(0);
    const run = runDesign(site, plain, 90);
    expect(run.status).toBe('failed');
    const first = plain.members[run.breaks[0].source];
    expect(first.mat).toBe('girder');
    expect(run.breaks[0].mode).toBe('bending');
    // The lorry is between the two columns.
    expect(lorry(run).x).toBeGreaterThan(P);
    expect(lorry(run).x).toBeLessThan(L - P);
  });

  it('needs its struts: towers and ties alone do not hold its arms, and the span between them needs its girder', () => {
    expect(runDesign(site, build({ struts: false }), 90).status).toBe('failed');
    const open = runDesign(site, build({ span: false }), 90);
    expect(open.status).toBe('failed');
    // The deck gives way where the arms end.
    const first = build({ span: false }).members[open.breaks[0].source];
    expect(first.mat).toBe('road');
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(P + 14);
    expect(Math.max(first.x1, first.x2)).toBeLessThanOrEqual(L - P - 14);
  });

  it('is relieved by its ties: the strut pushes less and the girders bend less, and the further apart the two, the less they work', () => {
    const measured = (plan: Parameters<typeof cantileverBridge>[1]) => {
      const d = build(plan);
      const world = new World(site, d, { unbreakable: true });
      let strut = 0;
      let bend = 0;
      while (world.status === 'running' && world.time < 90) {
        world.advance(0.02);
        for (let m = 0; m < world.nMembers; m++) {
          const q = d.members[world.mSource[m]];
          if (q.mat === 'girder' && q.y1 < 0 && q.x1 !== q.x2 && Math.min(q.x1, q.x2) >= P && Math.max(q.x1, q.x2) <= P + 14) strut = Math.max(strut, -world.mForce[m]);
        }
        for (let b = 0; b < world.nBends; b++) if (d.members[world.mSource[world.bm1[b]]].mat === 'girder') bend = Math.max(bend, Math.abs(world.bMoment[b]));
      }
      return { strut, bend };
    };
    const whole = measured({});
    const untied = measured({ ties: false });
    expect(untied.bend).toBeGreaterThan(whole.bend * 1.1);
    expect(untied.strut).toBeGreaterThan(whole.strut);
    // Without the ties the lorry still passes, but with nothing to spare.
    const bare = runDesign(site, build({ ties: false }), 90);
    expect(bare.status).toBe('success');
    expect(bare.peakUtil).toBeGreaterThan(0.88);
    // A tower half as high: the couple has 14 m between its two members instead of 18, and the strut pushes a quarter more.
    const low = measured({ tower: 4 });
    expect(low.strut / whole.strut).toBeGreaterThan(1.2);
  });

  it('may not rise above nine metres: the cable of the mine passes there', () => {
    expect(site.noBuild).toEqual([{ x1: -30, y1: 9, x2: L + 30, y2: 14, label: 'Câble de la mine' }]);
    const editor = new EditorModel(site);
    expect(editor.plan('girder', P, -10, P, 8).ok).toBe(true);
    expect(editor.plan('girder', P, -10, P, 12)).toMatchObject({ ok: false, issue: 'zone' });
    editor.commit([editor.plan('girder', P, -10, P, 8)]);
    expect(editor.plan('cable', P, 8, P + 14, 0).ok).toBe(true);
    expect(editor.plan('girder', P, 8, P, 10)).toMatchObject({ ok: false, issue: 'zone' });
  });

  it('forgives the length of its arms from twelve to sixteen metres, and leaves the third star to a girder along the whole road', () => {
    for (const reach of [12, 16]) {
      const run = runDesign(site, build({ reach }), 90);
      expect(run.status, `arms of ${reach} m`).toBe('success');
      expect(run.breaks.length, `arms of ${reach} m`).toBe(0);
    }
    // Arms of ten metres leave twenty metres between them: too far for a girder.
    expect(runDesign(site, build({ reach: 10 }), 90).status).toBe('failed');
    // The third star: no strut, no post; one girder from bank to bank, held by the four ties of the towers.
    const lean = build({ beam: true, struts: false });
    expect(lean.members.filter((m) => m.mat === 'steel').length).toBe(0);
    expect(designCost(lean)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    const run = runDesign(site, lean, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
  });
});

describe('the crossing', () => {
  const site = level('la-traversee-du-canyon');
  // Whichever end a piece was drawn from.
  const pieces = (d: Design) => d.members.map((m) => (m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 < m.y2) ? `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}` : `${m.mat} ${m.x2},${m.y2} ${m.x1},${m.y1}`)).sort();
  const build = (plan: Parameters<typeof crossingBridges>[1] = {}) => crossingBridges(site.anchors, plan).build();
  const lorry = (run: ReturnType<typeof runDesign>) => run.world.vehicles[0];

  it('is three gaps on a road that goes down twelve metres into the canyon and comes out again', () => {
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      // Nothing around the first gap.
      [0, 0],
      [28, 0],
      // Two needles over the second, at the bottom.
      [52, -6],
      [100, -6],
      [52, 6],
      [100, 6],
      // A needle under the third.
      [124, 0],
      [164, 0],
      [144, -4],
    ]);
    expect(site.backdrop!.length).toBe(2);
    expect(site.materials).toEqual(['road', 'steel', 'cable', 'maincable', 'girder']);
    // Three bridges that are not each other's image: the site has no mirror to offer.
    expect(site.axis).toBeUndefined();
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(14 + 24 + 20);
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['truck', 'van']);
    const truck = world.vehicles[0];
    const start = truck.y;
    let lowest = Infinity;
    while (world.status === 'running' && world.time < 90) {
      world.advance(0.1);
      lowest = Math.min(lowest, truck.y);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(start - lowest).toBeGreaterThan(11.6);
    expect(start - lowest).toBeLessThan(12.5);
    expect(Math.abs(truck.y - start)).toBeLessThan(0.4);
  });

  it('is built as its third hint says: a cable under the first girder, stays over the second, struts under the third', () => {
    const b = new Blueprint(site.anchors);
    for (const [x1, x2, y] of [
      [0, 28, 0],
      [52, 100, -6],
      [124, 164, 0],
    ]) {
      b.road(x1, y, x2, y).add('girder', x1, y, x2, y);
    }
    // The main cable from each bank to four metres under the middle of the girder, and a post on each of its joints.
    b.add('maincable', 0, 0, 14, -4).add('maincable', 28, 0, 14, -4);
    for (const x of [4, 8, 12, 14, 16, 20, 24]) b.steel([x, Math.round(-4 * (1 - ((x - 14) / 14) ** 2) * 1000) / 1000], [x, 0]);
    // From each needle, a stay to the girder 8, 16 and 24 m from the bank.
    for (const d of [8, 16, 24]) b.cable([52, 6], [52 + d, -6]).cable([100, 6], [100 - d, -6]);
    // From the needle, two girders up to the road, 8 m to either side.
    b.add('girder', 144, -4, 136, 0).add('girder', 144, -4, 152, 0);
    expect(pieces(b.build())).toEqual(pieces(site.solution));
    expect(pieces(build())).toEqual(pieces(site.solution));
    const run = runDesign(site, site.solution, 90);
    expect(run.status).toBe('success');
    expect(run.peakUtil).toBeGreaterThan(0.6);
    expect(run.peakUtil).toBeLessThan(0.85);
    expect(designCost(site.solution)).toBeLessThanOrEqual(site.budget);
  });

  it('cannot be three girders and nothing else: the two long ones break under their own weight, the short one under the lorry', () => {
    const plain = build({ under: 0, stays: false, struts: 0 });
    expect(plain.members.every((m) => m.mat === 'road' || m.mat === 'girder')).toBe(true);
    const world = new World(site, plain);
    world.advance(4);
    // Before the lorry has reached the first bridge.
    expect(world.vehicles[0].x).toBeLessThan(0);
    const broken = world.breaks.map((k) => plain.members[k.source]);
    expect(world.breaks[0].mode).toBe('bending');
    expect(broken[0].mat).toBe('girder');
    expect(world.breaks[0].t).toBeLessThan(2);
    expect(broken.some((m) => m.mat === 'girder' && m.x1 >= 52 && m.x2 <= 100)).toBe(true);
    expect(broken.some((m) => m.mat === 'girder' && m.x1 >= 124 && m.x2 <= 164)).toBe(true);
    expect(broken.some((m) => m.x2 <= 28)).toBe(false);
    // The girder of 28 m holds until the lorry is on it.
    const first = runDesign(site, build({ under: 0 }), 90);
    expect(first.status).toBe('failed');
    const piece = build({ under: 0 }).members[first.breaks[0].source];
    expect(piece.mat).toBe('girder');
    expect(piece.x2).toBeLessThanOrEqual(28);
    expect(lorry(first).x).toBeGreaterThan(2);
    expect(lorry(first).x).toBeLessThan(28);
  });

  it('holds its first girder up from below: the cable pulls, the posts push; a plain cable snaps there, and the deck cannot do without the girder', () => {
    const world = new World(site, site.solution);
    let cable = 0;
    let post = 0;
    while (world.status === 'running' && world.vehicles[1].x < 30) {
      world.advance(0.05);
      for (let m = 0; m < world.nMembers; m++) {
        const d = site.solution.members[world.mSource[m]];
        if (d.mat === 'maincable') cable = Math.max(cable, world.mForce[m]);
        if (d.mat === 'steel') post = Math.min(post, world.mForce[m]);
      }
    }
    // The cable is pulled by more than a plain cable could take; every post is pushed, never pulled.
    expect(cable).toBeGreaterThan(MATERIALS.cable.tensionMax);
    expect(cable).toBeLessThan(MATERIALS.maincable.tensionMax * 0.5);
    expect(post).toBeLessThan(-20e3);
    const thin = build({ underWith: 'cable' });
    const run = runDesign(site, thin, 90);
    expect(run.status).toBe('failed');
    expect(thin.members[run.breaks[0].source].mat).toBe('cable');
    expect(run.breaks[0].mode).toBe('tension');
    expect(lorry(run).x).toBeLessThan(28);
    // Cable, posts and stays but no girder: the deck bends between two posts.
    const bare = runDesign(site, build({ girders: false }), 90);
    expect(bare.status).toBe('failed');
    expect(bare.breaks[0].mode).toBe('bending');
    // From two to five metres under the girder, the cable does its work.
    for (const under of [2, 3, 5]) expect(runDesign(site, build({ under }), 90).status, `${under} m under`).toBe('success');
  });

  it('holds its second girder up from above, and its third on two struts: a single column leaves twenty metres on either side', () => {
    expect(runDesign(site, build({ stays: false }), 90).status).toBe('failed');
    const column = build({ struts: 'column' });
    const run = runDesign(site, column, 90);
    expect(run.status).toBe('failed');
    const first = column.members[run.breaks[0].source];
    expect(first.mat).toBe('girder');
    expect(run.breaks[0].mode).toBe('bending');
    // The lorry is between the bank and the column.
    expect(lorry(run).x).toBeGreaterThan(124);
    expect(lorry(run).x).toBeLessThan(144);
    for (const struts of [4, 6, 10]) {
      const spread = runDesign(site, build({ struts }), 90);
      expect(spread.status, `struts to ${struts} m`).toBe('success');
      expect(spread.breaks.length, `struts to ${struts} m`).toBe(0);
    }
  });

  it('is given 140 m of girder and 32 m of main cable: each has its place', () => {
    expect(site.limits).toEqual({ girder: { metres: 140 }, maincable: { metres: 32 } });
    expect(lengthOf(site.solution, 'girder')).toBeGreaterThan(130);
    expect(lengthOf(site.solution, 'girder')).toBeLessThan(140);
    expect(lengthOf(site.solution, 'maincable')).toBeGreaterThan(28);
    expect(lengthOf(site.solution, 'maincable')).toBeLessThan(32);
    const editor = new EditorModel(site);
    for (const m of site.solution.members) {
      const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
      expect(plan.ok).toBe(true);
      editor.commit([plan]);
    }
    const left = allowances(site.limits, editor);
    expect(left.map((a) => a.pick)).toEqual(['girder', 'maincable']);
    // The main cable that is left would not go under another girder, nor hang between the needles.
    const second = editor.plan('maincable', 52, -6, 76, -10);
    expect(second).toMatchObject({ ok: false, issue: 'limit' });
    expect(second.refusal?.short).toBe('Pas assez de câble porteur');
    expect(editor.plan('maincable', 52, 6, 76, -4)).toMatchObject({ ok: false, issue: 'limit' });
    // Nor is there girder left for an arch.
    expect(editor.plan('girder', 52, -6, 76, 4)).toMatchObject({ ok: false, issue: 'limit' });
  });

  it('leaves the third star to a cable closer under the girder with fewer posts, and struts less spread', () => {
    const lean = build({ under: 2, struts: 4 });
    const trimmed: Design = { members: lean.members.filter((m) => !(m.mat === 'steel' && [4, 12, 16, 24].includes(m.x1))), floats: [] };
    expect(trimmed.members.filter((m) => m.mat === 'steel').length).toBe(3);
    expect(designCost(trimmed)).toBeLessThanOrEqual(site.expertBudget);
    expect(designCost(site.solution)).toBeGreaterThan(site.expertBudget);
    const run = runDesign(site, trimmed, 90);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.9);
  });
});

describe('the main cable', () => {
  const cable = MATERIALS.cable;
  const main = MATERIALS.maincable;

  it('is four cables in one: four times the strength, the stiffness, the weight and the price of a cable', () => {
    expect(main.tensionMax).toBe(4 * cable.tensionMax);
    expect(main.EA).toBe(4 * cable.EA);
    expect(main.density).toBe(4 * cable.density);
    expect(main.cost).toBe(4 * cable.cost);
    // Four times the section is twice the diameter.
    expect(main.windWidth).toBe(2 * cable.windWidth);
    expect(main.tensionOnly).toBe(true);
    expect(main.maxLength).toBe(cable.maxLength);
  });

  it('is offered by no level but those of the canyon that name it', () => {
    const with5 = LEVELS.filter((l) => l.materials.includes('maincable')).map((l) => l.id);
    for (const id of with5) expect(level(id).world).toBe(2);
    expect(with5).toContain('le-pont-suspendu');
  });

  it('hangs from a joint to a lower one: a parabola cut every four metres, level where it arrives', () => {
    const parts = splitLine('maincable', 0, 12, 50, 2)!;
    // Twelve pieces of four metres along, and a last one of two.
    expect(parts.length).toBe(13);
    expect(parts.map((p) => p.x2)).toEqual([4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 50]);
    for (const p of parts) {
      expect(p.mat).toBe('maincable');
      // Every joint on the curve 2 + 10·((x − 50) / 50)², to the millimetre.
      expect(p.y2).toBeCloseTo(2 + 10 * ((p.x2 - 50) / 50) ** 2, 3);
      expect(memberLength(p)).toBeLessThan(9);
    }
    // The slope changes by the same amount at every joint: that is what a parabola is, and what lets
    // hangers evenly spaced carry even shares.
    const slopes = parts.slice(0, 12).map((p) => (p.y2 - p.y1) / (p.x2 - p.x1));
    for (let i = 1; i < slopes.length; i++) expect(slopes[i] - slopes[i - 1]).toBeCloseTo((2 * 10 * 4) / 50 ** 2, 3);
    // Steepest where it leaves, level where it arrives.
    expect(slopes[0]).toBeCloseTo(-0.384, 3);
    const last = parts[12];
    expect(Math.abs(last.y2 - last.y1)).toBeLessThan(0.02);
    // Drawn from the low end to the high one, it is the same curve.
    const back = splitLine('maincable', 50, 2, 0, 12)!;
    expect(back.map((p) => [p.x2, p.y2, p.x1, p.y1]).reverse()).toEqual(parts.map((p) => [p.x1, p.y1, p.x2, p.y2]));
  });

  it('is a straight line like any other between two joints at the same height, or steeper than one in one', () => {
    const flat = splitLine('maincable', 0, 12, 28, 12)!;
    expect(flat.map((p) => [p.x1, p.y1, p.x2, p.y2])).toEqual([
      [0, 12, 14, 12],
      [14, 12, 28, 12],
    ]);
    const steep = splitLine('maincable', 0, 12, 6, 0)!;
    expect(steep.length).toBe(1);
    expect(steep[0]).toMatchObject({ x1: 0, y1: 12, x2: 6, y2: 0 });
    // And the cable itself, the thin one, never hangs.
    expect(splitLine('cable', 0, 12, 10, 2)!.every((p) => Number.isInteger(p.y2))).toBe(true);
  });

  it('drawn in one stroke or in several, is the same cable: pulled by its free end, it hangs anew from where it is held', () => {
    const site = level('le-pont-suspendu');
    const once = new EditorModel(site);
    once.commit([once.plan('maincable', 0, 12, 50, 2)]);
    const twice = new EditorModel(site);
    twice.commit([twice.plan('maincable', 0, 12, 24, 6)]);
    expect(twice.members.length).toBe(6);
    const second = twice.plan('maincable', 24, 6, 50, 2);
    expect(second.ok).toBe(true);
    // The six pieces of the first stroke go, the thirteen of the whole cable come.
    expect(second.drops?.length).toBe(6);
    expect(second.parts.length).toBe(13);
    // It costs what the cable gains in length, not the whole of it again.
    expect(second.cost).toBe(once.cost - twice.cost);
    twice.commit([second]);
    expect(twice.members).toEqual(once.members);
    expect(twice.cost).toBe(once.cost);
    // One step back gives the first stroke again.
    twice.undo();
    expect(twice.members.length).toBe(6);
    // From its lowest point up to the other needle: a new half, level at the same joint.
    const up = once.plan('maincable', 50, 2, 100, 12);
    expect(up.ok).toBe(true);
    expect(up.drops).toBeUndefined();
    once.commit([up]);
    expect(once.members.length).toBe(26);
    // Both halves meet there: no free end is left to pull on.
    expect(once.plan('maincable', 50, 2, 60, 1).drops).toBeUndefined();
  });

  it('is rationed on the great bridge: enough for one cable from needle to needle, not for a second', () => {
    const site = level('le-pont-suspendu');
    expect(site.limits).toEqual({ maincable: { metres: 110 } });
    const editor = new EditorModel(site);
    const half = editor.plan('maincable', 0, 12, 50, 2);
    const other = editor.plan('maincable', 100, 12, 50, 2, half.parts);
    expect(other.ok).toBe(true);
    editor.commit([half, other]);
    const [ration] = allowances(site.limits, editor);
    expect(ration.used).toBeGreaterThan(102);
    expect(ration.used).toBeLessThan(104);
    // What is left would not reach the deck from a needle, let alone cross.
    const more = editor.plan('maincable', 0, 12, 12, 0);
    expect(more).toMatchObject({ ok: false, issue: 'limit' });
    expect(more.refusal?.short).toBe('Pas assez de câble porteur');
    // The hangers are of plain cable, which the site does not ration.
    expect(editor.plan('cable', 4, 0, 4, 10.464).ok).toBe(true);
  });
});

describe('the great suspension bridge', () => {
  const site = level('le-pont-suspendu');
  const L = 100;
  const empty: LevelDef = { ...site, vehicles: [] };

  /** The reference bridge with its cable, its hangers or its girder otherwise. */
  const bridge = (o: { lowX?: number; low?: number; girder?: boolean; straight?: boolean } = {}): Design => {
    const chain = 'maincable';
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    if (o.straight) b.add(chain, 0, 12, L, 12);
    else b.add(chain, 0, 12, o.lowX ?? 50, o.low ?? 2).add(chain, L, 12, o.lowX ?? 50, o.low ?? 2);
    const hung = new Set<number>();
    for (const m of b.members.slice()) {
      if (m.mat !== chain) continue;
      for (const [x, y] of [
        [m.x1, m.y1],
        [m.x2, m.y2],
      ]) {
        if (x <= 0 || x >= L || x % 4 !== 0 || hung.has(x) || y < 0.3) continue;
        hung.add(x);
        b.cable([x, y], [x, 0]);
      }
    }
    if (o.girder !== false) {
      for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
      for (let x = 1; x < L - 1; x += 2) b.wood([x, -2], [x + 2, -2]);
    }
    return b.build();
  };

  it('is a hundred metres of level deck between two needles, reached by a road that climbs six metres', () => {
    // The bridge this file builds piece by piece is the level's own, whatever the order of its pieces.
    const pieces = (d: Design) => d.members.map((m) => `${m.mat} ${m.x1},${m.y1} ${m.x2},${m.y2}`).sort();
    expect(pieces(bridge())).toEqual(pieces(site.solution));
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(50);
    expect(deck.every((m) => m.y1 === 0 && m.y2 === 0)).toBe(true);
    expect(site.backdrop!.length).toBe(2);
    // The two needles carry the cable twelve metres above the road.
    expect(site.anchors.filter((a) => a.y === 12).map((a) => a.x)).toEqual([0, L]);
    // Four vehicles wait at the foot of the climb, six metres below the bridge.
    const world = new World(site, site.solution);
    expect(world.vehicles.map((v) => v.spec.id)).toEqual(['van', 'car', 'van', 'car']);
    const lead = world.vehicles[0];
    const start = lead.y;
    while (world.status === 'running' && world.time < 80) world.advance(0.1);
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(lead.y - start).toBeGreaterThan(5.7);
    expect(lead.y - start).toBeLessThan(6.3);
    // No steel here: wood and cables.
    expect(site.materials).toEqual(['road', 'wood', 'cable', 'maincable']);
  });

  it('shares the weight of the deck evenly between its hangers, and keeps the shape it was drawn with', () => {
    const world = new World(empty, site.solution);
    world.advance(6);
    const hangers: number[] = [];
    const cable: number[] = [];
    let moved = 0;
    let tautest: DesignMember | null = null;
    for (let m = 0; m < world.nMembers; m++) {
      const d = site.solution.members[world.mSource[m]];
      if (d.mat === 'cable') hangers.push(world.mForce[m]);
      if (d.mat !== 'maincable') continue;
      if (world.mForce[m] >= Math.max(0, ...cable)) tautest = d;
      cable.push(world.mForce[m]);
      moved = Math.max(moved, Math.hypot(world.x[world.ma[m]] - d.x1, world.y[world.ma[m]] - d.y1));
    }
    expect(world.breaks.length).toBe(0);
    expect(hangers.length).toBe(24);
    const mean = hangers.reduce((a, b) => a + b, 0) / hangers.length;
    // 4.8 kN each, to within a few per cent: the parabola is the shape of an evenly spread load.
    expect(mean).toBeGreaterThan(4500);
    expect(mean).toBeLessThan(5100);
    for (const f of hangers) expect(Math.abs(f - mean) / mean).toBeLessThan(0.06);
    // The cable pulls 163 to 176 kN, hardest at the needles: under a third of what it can take…
    expect(Math.min(...cable)).toBeGreaterThan(155e3);
    expect(Math.max(...cable)).toBeLessThan(185e3);
    expect(Math.max(...cable)).toBeLessThan(MATERIALS.maincable.tensionMax / 3);
    expect(Math.max(tautest!.y1, tautest!.y2)).toBe(12);
    // … and it stretches: its lowest point comes down by a hand or two, no more.
    expect(moved).toBeGreaterThan(0.15);
    expect(moved).toBeLessThan(0.4);
  });

  it('needs the main cable: a single cable in its place snaps under the weight of the bridge alone', () => {
    // The reference bridge, piece for piece, with plain cable along the same curve.
    const design: Design = { members: site.solution.members.map((m) => (m.mat === 'maincable' ? { ...m, mat: 'cable' as const } : m)), floats: [] };
    expect(design.members.some((m) => m.mat === 'maincable')).toBe(false);
    const world = new World(site, design);
    while (world.breaks.length === 0 && world.time < 10) world.step();
    // Before the first van has even reached the bridge.
    expect(world.time).toBeLessThan(2);
    expect(world.vehicles[0].x).toBeLessThan(-20);
    const first = design.members[world.breaks[0].source];
    expect(first.mat).toBe('cable');
    expect(first.y1).toBeGreaterThan(2);
    expect(world.breaks[0].mode).toBe('tension');
    expect(world.breaks[0].capacity).toBe(MATERIALS.cable.tensionMax);
  });

  it('carries nothing when its cable is pulled straight from needle to needle', () => {
    const run = runDesign(site, bridge({ straight: true }), 80);
    expect(run.status).toBe('failed');
    // It gives way under its own weight, before the convoy reaches it.
    expect(run.breaks[0].t).toBeLessThan(3);
    expect(run.world.vehicles[0].x).toBeLessThan(15);
  });

  it('pulls harder the less its cable sags, and snaps when it sags too little', () => {
    const tension = (low: number): number => {
      const world = new World(empty, bridge({ low }));
      world.advance(6);
      let most = 0;
      for (let m = 0; m < world.nMembers; m++) if (world.mMat[m] === MATERIALS.maincable.index) most = Math.max(most, world.mForce[m]);
      return most;
    };
    const deep = tension(2);
    const shallow = tension(7);
    // Ten metres of sag against five: a third more pull, at rest. (Not twice: a cable that sags little
    // stretches more, and the girder then carries part of the deck to the banks.)
    expect(shallow / deep).toBeGreaterThan(1.3);
    expect(shallow / deep).toBeLessThan(1.6);
    // With three metres of sag, the convoy breaks it, and the first piece to go is the main cable itself,
    // pulled apart where it pulls hardest: at a needle.
    const flat = bridge({ low: 9 });
    const run = runDesign(site, flat, 80);
    expect(run.status).toBe('failed');
    const first = flat.members[run.breaks[0].source];
    expect(first.mat).toBe('maincable');
    expect(Math.max(first.y1, first.y2)).toBe(12);
    expect(run.breaks[0].mode).toBe('tension');
  });

  it('changes shape under the convoy: its cable goes down on one side and up on the other', () => {
    const world = new World(site, site.solution);
    const joints: { x: number; node: number; rest: number }[] = [];
    for (const m of site.solution.members) if (m.mat === 'maincable' && m.x1 > 0 && m.x1 < L) joints.push({ x: m.x1, node: world.nodeAt(m.x1, m.y1), rest: 0 });
    world.advance(1.3);
    for (const j of joints) j.rest = world.y[j.node];
    let down = 0;
    let upMeanwhile = 0;
    let where = 0;
    let rising = 0;
    while (world.status === 'running' && world.time < 80) {
      world.advance(0.05);
      const moves = joints.map((j) => world.y[j.node] - j.rest);
      const lowest = Math.min(...moves);
      if (lowest < down) {
        down = lowest;
        upMeanwhile = Math.max(...moves);
        where = joints[moves.indexOf(lowest)].x;
        rising = joints[moves.indexOf(upMeanwhile)].x;
      }
    }
    expect(world.status).toBe('success');
    // More than half a metre down where the convoy is, and at that instant more than half a metre up in the other half:
    // what the notebook says of it.
    expect(down).toBeLessThan(-0.6);
    expect(upMeanwhile).toBeGreaterThan(0.5);
    expect(Math.abs(where - rising)).toBeGreaterThan(30);
  });

  it('needs its stiffening girder: hung every four metres and nothing more, the deck bends and breaks under the first van', () => {
    const bare = bridge({ girder: false });
    const run = runDesign(site, bare, 80);
    expect(run.status).toBe('failed');
    expect(run.breaks[0].mode).toBe('bending');
    expect(bare.members[run.breaks[0].source].mat).toBe('road');
    // The two cars alone would have crossed it: what a deck can do between two hangers depends on what rolls on it.
    const cars: LevelDef = { ...site, vehicles: site.vehicles.filter((v) => v.type === 'car') };
    const light = runDesign(cars, bare, 80);
    expect(light.status).toBe('success');
    expect(light.breaks.length).toBe(0);
  });

  it('forgives the curve: a lowest point anywhere from the deck to six metres above it, or four metres off the middle', () => {
    for (const [lowX, low] of [
      [50, 0],
      [50, 4],
      [50, 6],
      [46, 2],
      [54, 2],
    ]) {
      const run = runDesign(site, bridge({ lowX, low }), 80);
      expect(run.status, `lowest point at ${lowX}, ${low}`).toBe('success');
      expect(run.breaks.length, `lowest point at ${lowX}, ${low}`).toBe(0);
      expect(run.peakUtil, `lowest point at ${lowX}, ${low}`).toBeLessThan(0.93);
    }
  });

  it('could hang from stays instead, as the brief says: hundreds of metres of them, for more than the budget', () => {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    for (let x = 4; x <= 48; x += 4) b.cable([0, 12], [x, 0]).cable([L, 12], [L - x, 0]);
    for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
    for (let x = 1; x < L - 1; x += 2) b.wood([x, -2], [x + 2, -2]);
    const stayed = b.build();
    const length = stayed.members.filter((m) => m.mat === 'cable').reduce((s, m) => s + memberLength(m), 0);
    expect(length).toBeGreaterThan(600);
    // The furthest stays reach the middle at less than one in four.
    expect(12 / 48).toBeLessThanOrEqual(0.25);
    const run = runDesign(site, stayed, 80);
    expect(run.status).toBe('success');
    expect(designCost(stayed)).toBeGreaterThan(site.budget);
    expect(designCost(site.solution)).toBeLessThan(site.budget);
  });
});

describe('the old bridge', () => {
  const site = level('le-vieux-pont');
  const old = site.preset!;
  const lorry = site.vehicles[0];
  const piers = [11, 27, 41];
  const bar = (x1: number, y1: number, x2: number, y2: number, mat: 'steel' | 'wood' = 'steel'): DesignMember => ({ x1, y1, x2, y2, mat });
  /** Does this old diagonal come down on the top of a pier? */
  const leansOnPier = (m: DesignMember) => m.mat === 'wood' && Math.min(m.y1, m.y2) === -2 && Math.max(m.y1, m.y2) === 0 && piers.includes(m.y1 === -2 ? m.x1 : m.x2);

  it('is fifty-two metres of wood on three stone piers, at the bottom of a ravine the road comes down into and climbs out of', () => {
    const deck = old.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(26);
    expect(old.filter((m) => m.mat === 'wood').length).toBe(52 + 25);
    expect(old.every((m) => m.mat === 'road' || m.mat === 'wood')).toBe(true);
    // The low chord rests on the piers: four spans of 11, 16, 14 and 11 m.
    expect(site.anchors.filter((a) => a.y === -2).map((a) => a.x)).toEqual(piers);
    expect(site.groundStyles).toEqual(['masonry', 'masonry', 'masonry', 'earth']);
    // The road comes down six metres to the bridge, and climbs six metres out again.
    // The feet of the two slopes are rounded over 8 m each: 30 cm of rock where the corners were, 10 m before the
    // bridge and 6 m after it.
    const y = (x: number) => courseHeight(site.course!, x);
    expect([-100, -30, -6, 0, 52, 54, 78, 152].map(y)).toEqual([6, 6, 0, 0, 0, 0, 6, 6]);
    expect([-14, -10, 58, 62].map((x) => Math.round(y(x) * 1000) / 1000)).toEqual([1.2, 0.3, 0.3, 1.2]);
    const world = new World(site, site.solution);
    const v = world.vehicles[0];
    const start = v.y;
    let lowest = Infinity;
    while (world.status === 'running' && world.time < 80) {
      world.advance(0.1);
      lowest = Math.min(lowest, v.y);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    // The lorry sets off from the top, drives down to the bridge, and ends as high as it started.
    expect(start - lowest).toBeGreaterThan(5.7);
    expect(start - lowest).toBeLessThan(6.3);
    expect(Math.abs(v.y - start)).toBeLessThan(0.3);
  });

  it('carries what it was built for, and shows where it works hardest: the diagonals that lean on the piers', () => {
    const light = runDesign({ ...site, vehicles: [{ ...lorry, type: 'van' }] }, nothing, 80);
    expect(light.status).toBe('success');
    expect(light.breaks.length).toBe(0);
    const ranked = old.map((m, i) => ({ m, peak: light.peaks[i] })).sort((a, b) => b.peak - a.peak);
    // The six most loaded pieces are the six diagonals that come down on the tops of the piers.
    expect(old.filter(leansOnPier).length).toBe(6);
    for (const { m } of ranked.slice(0, 6)) expect(leansOnPier(m)).toBe(true);
    expect(ranked[0].peak).toBeGreaterThan(0.5);
    expect(ranked[0].peak).toBeLessThan(0.65);
    // The lorry weighs 3.4 times the van: by that measure it asks twice what the bridge can give.
    const ratio = vehicleMass(VEHICLE_SPECS.truck) / vehicleMass(VEHICLE_SPECS.van);
    expect(ranked[0].peak * ratio).toBeGreaterThan(1.8);
    expect(ranked[0].peak * ratio).toBeLessThan(2.2);
  });

  it('gives way under the lorry by the diagonal that leans on the first pier: it buckles at 64 kN', () => {
    const run = runDesign(site, nothing, 80);
    expect(run.status).toBe('failed');
    const first = run.breaks[0];
    expect(first.mode).toBe('buckling');
    expect(is(old[first.source], 10, 0, 11, -2)).toBe(true);
    expect(Math.round(first.capacity / 1000)).toBe(64);
    // The lorry has come down the slope and has not reached the pier yet.
    expect(run.world.vehicles[0].x).toBeGreaterThan(0);
    expect(run.world.vehicles[0].x).toBeLessThan(11);
    expect(run.time).toBeLessThan(20);
  });

  it('takes the lorry further with each bar of steel, and across with the bars of its reference', () => {
    // Where along the bridge the first piece gives way, as the bars of the reference are laid from left to right.
    const order = [bar(0, -3, 3, -2), bar(10, -5, 7, -2), bar(12, -5, 15, -2), bar(19, -6, 19, -2), bar(26, -5, 23, -2), bar(28, -5, 31, -2), bar(40, -5, 37, -2), bar(42, -5, 45, -2), bar(52, -3, 49, -2)];
    expect(site.solution.members.length).toBe(9);
    expect(order.every((b) => site.solution.members.some((m) => is(m, b.x1, b.y1, b.x2, b.y2)))).toBe(true);
    let reached = 0;
    const firstBreaks: number[] = [];
    for (let n = 0; n <= order.length; n++) {
      const design: Design = { members: order.slice(0, n), floats: [] };
      const run = runDesign(site, design, 80);
      if (n < 8) {
        expect(run.status, `${n} bars`).toBe('failed');
        // Always a piece of the old bridge, never one of the new bars: a diagonal that leans on a pier or stands next to one.
        expect(run.breaks[0].source, `${n} bars`).toBeLessThan(old.length);
        expect(run.breaks[0].mode, `${n} bars`).toBe('buckling');
        const broken = old[run.breaks[0].source];
        const at = Math.min(broken.x1, broken.x2);
        expect(at, `${n} bars`).toBeGreaterThanOrEqual(reached);
        reached = at;
        firstBreaks.push(at);
      } else {
        expect(run.status, `${n} bars`).toBe('success');
        expect(run.breaks.length, `${n} bars`).toBe(0);
      }
    }
    // From before the first pier to the last one.
    expect(firstBreaks[0]).toBe(10);
    expect(firstBreaks[firstBreaks.length - 1]).toBe(41);
    expect(new Set(firstBreaks).size).toBeGreaterThanOrEqual(5);
    // With the nine, the old diagonals still work hardest, but with room to spare.
    const whole = runDesign(site, site.solution, 80);
    expect(whole.peakUtil).toBeGreaterThan(0.6);
    expect(whole.peakUtil).toBeLessThan(0.85);
    const worst = old[whole.peaks.indexOf(whole.peakUtil)];
    expect(leansOnPier(worst)).toBe(true);
    // And the piece that gave way first now holds, with room to spare: what the notebook says of it.
    expect(whole.peaks[old.findIndex((m) => is(m, 10, 0, 11, -2))]).toBeLessThan(0.8);
  });

  it('is held by the two struts of each pier alone: the bridge that wins the third star', () => {
    const b = new Blueprint(site.anchors);
    for (const x of piers) b.steel([x - 1, -5], [x - 4, -2]).steel([x + 1, -5], [x + 4, -2]);
    const six = b.build();
    expect(designCost(six)).toBeLessThanOrEqual(site.expertBudget);
    const run = runDesign(site, six, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    // One pier left without its struts, and the lorry does not pass.
    for (const x of piers) {
      const four: Design = { members: six.members.filter((m) => Math.abs(m.x1 - x) !== 1), floats: [] };
      expect(four.members.length).toBe(4);
      expect(runDesign(site, four, 80).status, `without the struts of the pier at ${x}`).toBe('failed');
    }
  });

  it('gains nothing from wood: a strut too slender to push buckles', () => {
    // The two struts from the rings of the walls can be made of wood (3.2 m); those of the piers are too long for it.
    expect(memberLength(bar(10, -5, 7, -2))).toBeGreaterThan(MATERIALS.wood.maxLength);
    const wooden: Design = { members: site.solution.members.map((m) => (m.x1 === 0 || m.x1 === 52 ? { ...m, mat: 'wood' as const } : m)), floats: [] };
    expect(wooden.members.filter((m) => m.mat === 'wood').length).toBe(2);
    const run = runDesign(site, wooden, 80);
    expect(run.breaks.length).toBeGreaterThan(0);
    const first = run.breaks[0];
    expect(first.mode).toBe('buckling');
    expect(first.source).toBeGreaterThanOrEqual(old.length);
    expect(wooden.members[first.source - old.length].mat).toBe('wood');
  });

  it('cannot be taken apart, and nothing may be built over its road', () => {
    const editor = new EditorModel(site);
    expect(editor.members.length).toBe(0);
    expect(editor.cost).toBe(0);
    // No piece of the old bridge answers the eraser…
    for (const m of old) expect(editor.memberNear((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2, 0.5)).toBe(-1);
    // … and a new bar cannot take the place of an old one.
    expect(editor.plan('steel', 10, 0, 11, -2)).toMatchObject({ ok: false, issue: 'exists' });
    // Its joints are there to build from.
    expect(editor.plan('steel', 10, -5, 7, -2).ok).toBe(true);
    // The site is listed: no post, no arch, nothing above the deck.
    expect(site.noBuild).toEqual([{ x1: -2, y1: 0.4, x2: 54, y2: 10, label: 'Site classé' }]);
    expect(editor.plan('steel', 4, 0, 4, 3)).toMatchObject({ ok: false, issue: 'zone' });
    expect(editor.plan('wood', 0, 0, 3, 2)).toMatchObject({ ok: false, issue: 'zone' });
  });

  it('counts its bars of steel: ten, and no more', () => {
    expect(site.limits).toEqual({ steel: { pieces: 10 } });
    const editor = new EditorModel(site);
    for (const m of site.solution.members) editor.commit([editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2)]);
    expect(allowances(site.limits, editor)[0]).toMatchObject({ pick: 'steel', metres: false, max: 10, used: 9, left: 1 });
    const tenth = editor.plan('steel', 19, -6, 17, -2);
    expect(tenth.ok).toBe(true);
    editor.commit([tenth]);
    const eleventh = editor.plan('steel', 19, -6, 21, -2);
    expect(eleventh).toMatchObject({ ok: false, issue: 'limit' });
    expect(eleventh.refusal).toEqual({ short: 'Plus d’acier', text: 'Les 10 barres d’acier du chantier sont posées : il n’en reste plus.' });
    // Wood is not counted, but it is no use here.
    expect(editor.plan('wood', 19, -6, 21, -2).ok).toBe(true);
  });
});
