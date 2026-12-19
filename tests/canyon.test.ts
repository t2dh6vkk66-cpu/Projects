import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { allowances } from '../src/data/limits';
import { EditorModel } from '../src/game/editor';
import { Blueprint, designCost, memberLength, splitLine } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { World } from '../src/sim/world';

// Bridges of a hundred metres, simulated from end to end several times in a test: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 120000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);
const nothing: Design = { members: [], floats: [] };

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
    expect(site.course!.map(([, y]) => y)).toEqual([6, 6, 0, 0, 0, 0, 6, 6]);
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
