import { describe, expect, it, vi } from 'vitest';
import { LEVELS, WORLDS } from '../src/data/levels';
import { levelKey, type LevelDef } from '../src/data/level-types';
import { Blueprint, designCost, memberLength } from '../src/sim/design';
import { MATERIALS, compressionCapacity } from '../src/sim/materials';
import type { Design, DesignMember } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { World, courseHeight } from '../src/sim/world';
import { countStrokes } from '../scripts/strokes';
import { loadExpert } from './expert';

// Bridges of twenty to thirty metres driven several times over in a test, and built stroke by stroke: seconds of
// computing, minutes on a busy machine.
vi.setConfig({ testTimeout: 240000 });

const EXPERT = loadExpert();
const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const valley = LEVELS.filter((l) => l.world === WORLDS[0].id);
const is = (m: DesignMember, x1: number, y1: number, x2: number, y2: number) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1);

/**
 * Drives a bridge and says how it went: the highest load of each piece, the most it was pulled and the most it
 * was pushed (N, once the bridge has taken its own weight), the first piece to give way and where the vehicles
 * were at that instant.
 */
function drive(site: LevelDef, design: Design) {
  const world = new World(site, design);
  const most = new Float64Array(world.nMembers);
  const least = new Float64Array(world.nMembers);
  let at: number[] | null = null;
  while (world.status === 'running' && world.time < 80) {
    world.step();
    world.events.length = 0;
    if (world.breaks.length && !at) at = world.vehicles.map((v) => v.x);
    if (world.time < 1.4) continue;
    for (let m = 0; m < world.nMembers; m++) {
      if (world.mForce[m] > most[m]) most[m] = world.mForce[m];
      if (world.mForce[m] < least[m]) least[m] = world.mForce[m];
    }
  }
  const peaks = design.members.map(() => 0);
  const pull = design.members.map(() => 0);
  const push = design.members.map(() => 0);
  for (let m = 0; m < world.nMembers; m++) {
    const s = world.mSource[m];
    peaks[s] = Math.max(peaks[s], world.mPeak[m]);
    pull[s] = Math.max(pull[s], most[m]);
    push[s] = Math.min(push[s], least[m]);
  }
  const first = world.breaks[0];
  return { world, status: world.status, reason: world.failReason, peaks, pull, push, peak: Math.max(0, ...peaks), first, broken: first ? design.members[first.source] : null, at: at ?? [] };
}

describe('the valley', () => {
  it('is seven levels: three gestures to learn, three small works each of its own kind, and a road through the hills', () => {
    expect(valley.map((l) => l.id)).toEqual(['premiers-pas', 'la-pile', 'le-triangle', 'par-dessus', 'la-camionnette', 'le-ravin', 'la-route-des-collines']);
    // How far each goes from its first joint of deck to its last.
    const span = (l: LevelDef) => {
      const xs = l.solution.members.filter((m) => m.mat === 'road').flatMap((m) => [m.x1, m.x2]);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(valley.slice(0, 6).map(span)).toEqual([4, 8, 8, 20, 26, 28]);
    for (const l of valley) expect(l.materials.every((m) => m === 'road' || m === 'wood'), l.id).toBe(true);
    // The three that were rebuilt have a mirror, and are no longer the levels a player may have saved a bridge for.
    for (const id of ['par-dessus', 'la-camionnette', 'le-ravin']) {
      const l = level(id);
      expect(l.rev).toBe(2);
      expect(levelKey(l)).toBe(id + '@2');
      expect(l.axis, id).toBe(span(l) / 2);
      expect(l.hints.length).toBe(3);
    }
  });

  it('still opens on the level the check of the iOS application plays: a deck of 4 m from one anchor to the other, then La pile', () => {
    const first = valley[0];
    expect([first.id, first.name, first.rev]).toEqual(['premiers-pas', 'Premiers pas', undefined]);
    expect(first.anchors).toEqual([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
    ]);
    expect(first.vehicles.map((v) => [v.type, v.x, v.goalX])).toEqual([['car', -5, 9]]);
    expect(first.solution.members.map((m) => m.mat)).toEqual(['road', 'road']);
    expect(valley[1].name).toBe('La pile');
  });

  it('is built by hand: each of the three works in 25 strokes at most, 13 with the mirror', () => {
    for (const [id, hand, mirrored] of [
      ['par-dessus', 22, 12],
      ['la-camionnette', 22, 12],
      ['le-ravin', 24, 13],
    ] as const) {
      const site = level(id);
      const plain = countStrokes(site, { series: false, mirror: false });
      const mirror = countStrokes(site, { series: false, mirror: true });
      expect([plain.exact, mirror.exact], id).toEqual([true, true]);
      expect(plain.gestures.length, id).toBe(hand);
      expect(mirror.gestures.length, id).toBe(mirrored);
    }
  });

  it('keeps the third star for a bridge leaner than the one the last hint shows', () => {
    for (const id of ['par-dessus', 'la-camionnette', 'le-ravin']) {
      const site = level(id);
      expect(designCost(site.solution), id).toBeLessThanOrEqual(site.budget);
      expect(designCost(site.solution), id).toBeGreaterThan(site.expertBudget);
      expect(designCost(EXPERT[id]), id).toBeLessThanOrEqual(site.expertBudget);
      // With room to spare: nothing on file works above four fifths of its strength.
      const run = drive(site, EXPERT[id]);
      expect(run.status, id).toBe('success');
      expect(run.peak, id).toBeLessThan(0.8);
    }
  });
});

describe('the river (par-dessus)', () => {
  const site = level('par-dessus');
  const L = 20;
  const chord = (m: DesignMember) => m.mat === 'wood' && m.y1 === m.y2 && m.y1 > 0;
  /** A truss over the deck whose points stand at these heights, from a bank to the middle. */
  function truss(heights: number[], o: { chord?: boolean } = {}): Design {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    const h = (x: number) => heights[Math.min((x - 1) / 2, (L - 1 - x) / 2)];
    for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, h(x + 1)], [x + 2, 0]);
    if (o.chord !== false) for (let x = 1; x < L - 1; x += 2) b.wood([x, h(x)], [x + 2, h(x + 2)]);
    return b.build();
  }

  it('is twenty metres of river at the bottom of a valley: the road comes down 2 m to it at one in three, and climbs 2 m out', () => {
    const y = (x: number) => courseHeight(site.course!, x);
    expect([-13, -9, -6, -3, 0, L, L + 3, L + 6, L + 9, L + 13].map((x) => Math.round(y(x) * 1000) / 1000)).toEqual([2, 1.875, 1, 0.125, 0, 0, 0.125, 1, 1.875, 2]);
    expect(site.anchors).toEqual([
      { x: 0, y: 0 },
      { x: L, y: 0 },
    ]);
    expect(site.vehicles.map((v) => [v.type, v.x, v.goalX])).toEqual([['car', -13, L + 13]]);
    expect(vehicleMass(new World(site, site.solution).vehicles[0].spec)).toBe(1168);
    // A metre of water over a flat bed, 2 m under the road: nothing may stand in it, nor between it and the road.
    expect(site.water!.level).toBe(-2);
    const world = new World(site, site.solution);
    for (const x of [2, 10, 18]) expect(world.terrain.groundNear(x, -3)).toBeCloseTo(-3.2, 6);
    expect(site.noBuild).toEqual([{ x1: 0.5, y1: -3.2, x2: L - 0.5, y2: -0.5, label: 'Rivière en crue' }]);
    // Five times the first bridge of the game.
    expect(L).toBe(5 * 4);
  });

  it('is crossed on a truss 2 m over the deck: its chord is pushed from end to end, hardest in the middle, at three quarters of its strength', () => {
    expect(truss([2, 2, 2, 2, 2]).members).toEqual(site.solution.members);
    const run = drive(site, site.solution);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.peak).toBeGreaterThan(0.68);
    expect(run.peak).toBeLessThan(0.82);
    const worst = site.solution.members[run.peaks.indexOf(run.peak)];
    expect(chord(worst)).toBe(true);
    expect(Math.abs((worst.x1 + worst.x2) / 2 - L / 2)).toBeLessThanOrEqual(2);
    // Over the road, every piece of the chord is pushed; the deck under it is pulled.
    const pieces = site.solution.members.map((m, i) => ({ m, i })).filter(({ m }) => chord(m));
    expect(pieces.length).toBe(9);
    for (const { i } of pieces) {
      expect(run.push[i]).toBeLessThan(-15e3);
      expect(run.pull[i]).toBeLessThan(1e3);
    }
    expect(Math.min(...pieces.map(({ i }) => run.push[i])) / 1000).toBeLessThan(-55);
    const deck = site.solution.members.map((m, i) => (m.mat === 'road' ? run.pull[i] : 0));
    expect(Math.max(...deck) / 1000).toBeGreaterThan(20);
  });

  it('is too flat 1 m high: the chord is crushed as the car drives on, before it is a third of the way; 3 m high, it holds as well', () => {
    const flat = truss([1, 1, 1, 1, 1]);
    const run = drive(site, flat);
    expect(run.status).toBe('failed');
    expect(run.reason).toBe('water');
    expect(run.first.mode).toBe('compression');
    expect(run.broken!.mat).toBe('wood');
    expect([run.broken!.y1, run.broken!.y2]).toEqual([1, 1]);
    expect(run.at[0]).toBeGreaterThan(0);
    expect(run.at[0]).toBeLessThan(L / 3);
    const tall = drive(site, truss([3, 3, 3, 3, 3]));
    expect(tall.status).toBe('success');
    expect(tall.world.breaks.length).toBe(0);
    expect(designCost(truss([3, 3, 3, 3, 3]))).toBeGreaterThan(site.budget);
  });

  it('needs its chord and its diagonals: without either, or on a bare deck, the car ends in the river, and never crosses on the wreck', () => {
    const posts = new Blueprint(site.anchors).road(0, 0, L, 0).wood([0, 0], [2, 2]).wood([L, 0], [L - 2, 2]);
    for (let x = 2; x <= L - 2; x += 2) posts.wood([x, 0], [x, 2]);
    posts.wood([2, 2], [L - 2, 2]);
    const half = new Blueprint(site.anchors).road(0, 0, L, 0);
    for (let x = 0; x < L; x += 4) half.wood([x, 0], [x + 1, 2], [x + 2, 0]);
    half.wood([1, 2], [L - 1, 2]);
    for (const [name, design] of [
      ['a bare deck', { members: site.solution.members.filter((m) => m.mat === 'road'), floats: [] }],
      ['triangles with no chord', truss([2, 2, 2, 2, 2], { chord: false })],
      ['posts and a beam, no diagonal', posts.build()],
      ['a chord and half the triangles', half.build()],
      ['a truss on the first half only', { members: site.solution.members.filter((m) => m.mat === 'road' || Math.max(m.x1, m.x2) <= L / 2), floats: [] }],
    ] as [string, Design][]) {
      const run = drive(site, design);
      expect(run.status, name).toBe('failed');
      expect(run.reason, name).toBe('water');
      expect(run.world.vehicles[0].x, name).toBeLessThan(L);
    }
  });

  it('leaves the third star to a truss lower at its two ends, where the chord has next to nothing to carry', () => {
    const lean = truss([1, 2, 2, 2, 2]);
    expect(lean.members).toEqual(EXPERT['par-dessus'].members);
    expect(designCost(lean)).toBe(9996);
    const run = drive(site, lean);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    // No harder worked than the reference: the pieces that were lowered are not the ones that matter.
    expect(run.peak).toBeLessThan(0.82);
    // Lower over two triangles at each end, it still holds, close to its limit.
    const leaner = drive(site, truss([1, 1, 2, 2, 2]));
    expect(leaner.status).toBe('success');
    expect(leaner.peak).toBeGreaterThan(0.88);
  });
});

describe('the quarry (la-camionnette)', () => {
  const site = level('la-camionnette');
  const L = 26;
  const B = 6;
  const post = (m: DesignMember) => m.mat === 'wood' && m.x1 === m.x2;
  const chord = (m: DesignMember) => m.mat === 'wood' && m.y1 === m.y2;
  /** Posts on the benches, and under the deck over the pit V's whose points hang at these depths, from a bench to the middle. */
  function bridge(o: { posts?: boolean; depths?: number[] | null; chord?: 'free' | 'tied' | 'none' } = {}): Design {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    if (o.posts !== false) for (let x = 2; x <= B; x += 2) b.wood([x, -2], [x, 0]).wood([L - x, -2], [L - x, 0]);
    const depths = o.depths === undefined ? [2, 2, 2, 2] : o.depths;
    if (!depths) return b.build();
    const d = (x: number) => depths[Math.min((x - B - 1) / 2, (L - B - 1 - x) / 2)];
    for (let x = B; x < L - B; x += 2) b.wood([x, 0], [x + 1, -d(x + 1)], [x + 2, 0]);
    if (o.chord !== 'none') for (let x = B + 1; x < L - B - 1; x += 2) b.wood([x, -d(x)], [x + 2, -d(x + 2)]);
    if (o.chord === 'tied') b.wood([B, -2], [B + 1, -2]).wood([L - B, -2], [L - B - 1, -2]);
    return b.build();
  }

  it('is an old quarry of 26 m on a hillside: two benches 6 m wide, 2 m under the road, a pit of 14 m between them, and 2 m to climb beyond', () => {
    const y = (x: number) => courseHeight(site.course!, x);
    expect([-7, 0, L, L + 3, L + 6, L + 9, L + 14].map((x) => Math.round(y(x) * 1000) / 1000)).toEqual([0, 0, 0, 0.125, 1, 1.875, 2]);
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [2, -2],
      [4, -2],
      [6, -2],
      [L - 6, -2],
      [L - 4, -2],
      [L - 2, -2],
    ]);
    const world = new World(site, site.solution);
    for (const x of [1, 3, 5, L - 5, L - 3, L - 1]) expect(world.terrain.groundNear(x, -2)).toBeCloseTo(-2, 6);
    // Nothing to stand on over the pit, 9 m deep.
    for (let x = 8; x <= L - 8; x += 2) expect(world.terrain.groundNear(x, -9)).toBeLessThan(-8.5);
    expect(site.vehicles.map((v) => [v.type, v.x, v.goalX])).toEqual([['van', -7, L + 14]]);
    const van = vehicleMass(world.vehicles[0].spec);
    expect(van).toBe(2820);
    // Two and a half times the car.
    expect(van / 1168).toBeGreaterThan(2.35);
    expect(van / 1168).toBeLessThan(2.55);
  });

  it('stands on posts that are pushed and on a truss whose low chord is pulled from end to end, as the Efforts view shows them', () => {
    expect(bridge().members).toEqual(site.solution.members);
    const run = drive(site, site.solution);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.peak).toBeGreaterThan(0.55);
    expect(run.peak).toBeLessThan(0.7);
    const members = site.solution.members.map((m, i) => ({ m, i }));
    const posts = members.filter(({ m }) => post(m));
    expect(posts.length).toBe(6);
    // Each post is pushed, the two at the edge of the pit hardest (they carry the ends of the truss), and never pulled.
    for (const { m, i } of posts) {
      expect(run.pull[i]).toBeLessThan(500);
      const edge = m.x1 === B || m.x1 === L - B;
      expect(run.push[i] / 1000).toBeLessThan(edge ? -28 : -11);
      expect(run.push[i] / 1000).toBeGreaterThan(edge ? -40 : -18);
    }
    // Each piece of the chord is pulled, hardest in the middle, and never pushed.
    const low = members.filter(({ m }) => chord(m)).sort((a, b) => a.m.x1 - b.m.x1);
    expect(low.length).toBe(6);
    for (const { i } of low) {
      expect(run.push[i]).toBeGreaterThan(-500);
      expect(run.pull[i] / 1000).toBeGreaterThan(20);
    }
    const pulls = low.map(({ i }) => run.pull[i]);
    expect(Math.max(pulls[2], pulls[3]) / 1000).toBeGreaterThan(45);
    expect(Math.max(pulls[2], pulls[3])).toBeGreaterThan(1.6 * Math.max(pulls[0], pulls[5]));
    // And the deck over it is pushed.
    expect(Math.min(...members.filter(({ m }) => m.mat === 'road').map(({ i }) => run.push[i])) / 1000).toBeLessThan(-25);
  });

  it('cannot do with posts alone, nor with V’s that no chord ties, nor with a truss 1 m deep, whose chord is pulled apart as the van reaches the middle of the pit', () => {
    const alone = drive(site, bridge({ depths: null }));
    expect(alone.status).toBe('failed');
    expect(alone.first.mode).toBe('bending');
    // The first piece of deck over the pit, as the van comes off the bench.
    expect(Math.min(alone.broken!.x1, alone.broken!.x2)).toBe(B);
    expect(alone.at[0]).toBeGreaterThan(2);
    expect(alone.at[0]).toBeLessThan(8);
    // V's without a chord hang from the deck and carry nothing: it gives way under them before the van has set off.
    const hanging = drive(site, bridge({ chord: 'none' }));
    expect(hanging.status).toBe('failed');
    expect(hanging.first.t).toBeLessThan(2);
    expect(hanging.at[0]).toBeCloseTo(site.vehicles[0].x, 1);
    const flat = drive(site, bridge({ depths: [1, 1, 1, 1] }));
    expect(flat.status).toBe('failed');
    expect(flat.first.mode).toBe('tension');
    expect(flat.broken!.mat).toBe('wood');
    expect([flat.broken!.y1, flat.broken!.y2]).toEqual([-1, -1]);
    expect(Math.abs(flat.at[0] - L / 2)).toBeLessThan(3);
    // Nor without the posts: the deck gives way before the van is over the pit.
    const bare = drive(site, bridge({ posts: false }));
    expect(bare.status).toBe('failed');
    expect(bare.first.mode).toBe('bending');
    expect(bare.at[0]).toBeLessThan(B);
  });

  it('becomes something of an arch when its chord is tied to the benches: the two pieces at its ends are then pushed, and the truss works less', () => {
    const tied = bridge({ chord: 'tied' });
    const run = drive(site, tied);
    expect(run.status).toBe('success');
    expect(run.peak).toBeLessThan(0.52);
    const ends = tied.members.map((m, i) => ({ m, i })).filter(({ m }) => is(m, B, -2, B + 1, -2) || is(m, L - B, -2, L - B - 1, -2));
    expect(ends.length).toBe(2);
    for (const { i } of ends) expect(run.push[i] / 1000).toBeLessThan(-25);
    // 200 € more than the reference: it is not the way to the third star.
    expect(designCost(tied)).toBe(designCost(site.solution) + 200);
  });

  it('leaves the third star to a truss shallower at its two ends', () => {
    const lean = bridge({ depths: [1, 2, 2, 2] });
    expect(lean.members).toEqual(EXPERT['la-camionnette'].members);
    expect(designCost(lean)).toBe(10452);
    const run = drive(site, lean);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.peak).toBeLessThan(0.7);
    // Every V is needed: without the one in the middle of the pit, the deck gives way there.
    const gap = drive(site, { members: site.solution.members.filter((m) => !(is(m, 12, 0, 13, -2) || is(m, 13, -2, 14, 0))), floats: [] });
    expect(gap.status).toBe('failed');
  });
});

describe('the ravine (le-ravin)', () => {
  const site = level('le-ravin');
  const L = 28;
  const c = L / 2;
  const without = (gone: (m: DesignMember) => boolean): Design => ({ members: site.solution.members.filter((m) => !gone(m)), floats: [] });
  /** The ledges as in the reference, and on the needle two poles of 4 m with a fan to the deck. */
  function poles(): Design {
    const b = new Blueprint(site.anchors).road(0, 0, L, 0);
    for (const s of [0, 1]) {
      const x = (d: number) => (s ? L - d : d);
      b.wood([x(2), -2], [x(2), 0]).wood([x(4), -2], [x(4), 0]).wood([x(6), -2], [x(6), 0]).wood([x(6), -2], [x(8), 0]);
    }
    b.wood([c - 1, -6], [c - 1, -2]).wood([c + 1, -6], [c + 1, -2]).wood([c - 1, -2], [c + 1, -2]);
    for (const s of [-1, 1]) b.wood([c + s, -2], [c + 2 * s, 0]).wood([c + s, -2], [c, 0]).wood([c + s, -2], [c + 4 * s, 0]);
    return b.build();
  }

  it('is 28 m across and 16 deep: a ledge 6 m wide on each wall, 2 m under the road, and in the middle a needle that stops 6 m under it', () => {
    expect(site.anchors.map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [L, 0],
      [2, -2],
      [4, -2],
      [6, -2],
      [L - 6, -2],
      [L - 4, -2],
      [L - 2, -2],
      [c - 1, -6],
      [c + 1, -6],
    ]);
    const world = new World(site, site.solution);
    for (const x of [1, 3, 5, L - 5, L - 3, L - 1]) expect(world.terrain.groundNear(x, -2)).toBeCloseTo(-2, 6);
    for (const x of [c - 1, c, c + 1]) expect(world.terrain.groundNear(x, -6)).toBeCloseTo(-6, 6);
    for (const x of [10, 11, 17, 18]) expect(world.terrain.groundNear(x, -16)).toBeCloseTo(-16, 6);
    expect(site.course).toBeUndefined();
    expect(world.vehicles.map((v) => [v.spec.id, vehicleMass(v.spec)])).toEqual([
      ['car', 1168],
      ['van', 2820],
    ]);
    // What the brief says of wood: at 4 m, a quarter of what it carries at 2 m.
    expect(compressionCapacity(MATERIALS.wood, 2)).toBeCloseTo(80e3, -1);
    expect(compressionCapacity(MATERIALS.wood, 4) / compressionCapacity(MATERIALS.wood, 2)).toBeCloseTo(0.25, 3);
  });

  it('is crossed on a tower of two storeys braced by crosses, whose head spreads: no piece longer than 2.9 m, none above half its strength', () => {
    const run = drive(site, site.solution);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.peak).toBeGreaterThan(0.4);
    expect(run.peak).toBeLessThan(0.56);
    for (const m of site.solution.members) expect(memberLength(m)).toBeLessThan(2.9);
    // The uprights are in pieces of 2 m: the crosses, laid first, made the joints where they are cut.
    const uprights = site.solution.members.filter((m) => m.mat === 'wood' && m.x1 === m.x2 && Math.abs(m.x1 - c) === 1);
    expect(uprights.length).toBe(4);
    for (const m of uprights) expect(memberLength(m)).toBe(2);
    // Every joint of the deck has something under it.
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    for (let x = 2; x < L; x += 2) {
      expect(site.solution.members.some((m) => m.mat === 'wood' && ((m.x1 === x && m.y1 === 0) || (m.x2 === x && m.y2 === 0))), `joint at ${x}`).toBe(true);
    }
    expect(deck.length).toBe(L / 2);
  });

  it('is not crossed on two poles of 4 m: the car passes, and they buckle under the van', () => {
    const run = drive(site, poles());
    expect(run.status).toBe('failed');
    expect(run.reason).toBe('fall');
    expect(run.first.mode).toBe('buckling');
    expect(run.broken!.mat).toBe('wood');
    expect(memberLength(run.broken!)).toBe(4);
    expect(Math.abs(run.broken!.x1 - c)).toBe(1);
    // The car is past the pier; the van has just come onto the part of the deck that the pier carries.
    expect(run.at[0]).toBeGreaterThan(c + 2);
    expect(run.at[1]).toBeGreaterThan(c - 7);
    expect(run.at[1]).toBeLessThan(c - 2);
  });

  it('needs a support under every joint for the van: without the strut of a ledge, the deck gives way between the ledge and the pier', () => {
    const run = drive(site, without((m) => is(m, 6, -2, 8, 0)));
    expect(run.status).toBe('failed');
    expect(run.first.mode).toBe('bending');
    expect(Math.min(run.broken!.x1, run.broken!.x2)).toBeGreaterThanOrEqual(6);
    expect(Math.max(run.broken!.x1, run.broken!.x2)).toBeLessThanOrEqual(10);
    // The car has crossed: it is the van that finds the joint.
    expect(run.at[0]).toBeGreaterThan(c);
  });

  it('holds without its crosses, but close to its limit; the third star goes to the tower with a single cross, under the head', () => {
    // The four diagonals between the uprights.
    const none = drive(site, without((m) => m.mat === 'wood' && Math.abs(m.x1 - c) === 1 && Math.abs(m.x2 - c) === 1 && m.x1 !== m.x2 && m.y1 !== m.y2));
    expect(none.status).toBe('success');
    expect(none.peak).toBeGreaterThan(0.88);
    const lean = without((m) => is(m, c - 1, -6, c + 1, -4) || is(m, c + 1, -6, c - 1, -4));
    expect(lean.members).toEqual(EXPERT['le-ravin'].members);
    expect(designCost(lean)).toBe(11690);
    const run = drive(site, lean);
    expect(run.status).toBe('success');
    expect(run.world.breaks.length).toBe(0);
    expect(run.peak).toBeLessThan(0.65);
  });
});
