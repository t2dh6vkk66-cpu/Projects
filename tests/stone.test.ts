import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LESSONS } from '../src/data/lessons';
import { STONE_LESSONS } from '../src/data/lessons-stone';
import { levelById } from '../src/data/levels';
import { ringAt } from '../src/data/levels-stone';
import { EditorModel } from '../src/game/editor';
import { openedJoint } from '../src/game/stone-report';
import { EVERY_SERIES, planSeries, seriesMemory, type SeriesPlan } from '../src/game/tools-series';
import { Blueprint, designCost, sameSlot } from '../src/sim/design';
import { OPEN_ANGLE } from '../src/sim/masonry';
import { MATERIAL_LIST, type MaterialId } from '../src/sim/materials';
import type { Design, DesignMember, LevelSim } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { F_PRESS_ONLY, SETTLE_TIME, World } from '../src/sim/world';
import { STONE_FIGURES } from '../src/ui/figures-stone';
import { breakTip, openedSentence, openedTip } from '../src/ui/format';
import { loadExpert } from './expert';

/** Runs a bridge to its outcome, and says what its stones went through on the way. */
function cross(level: LevelSim, design: Design, hz?: number) {
  const world = new World(level, design, { hz });
  const built = world.nMembers;
  const joints = world.masonry!;
  // How near to the edge of a joint the thrust came, and how near to crushing a stone: two different things.
  let lean = 0;
  let crush = 0;
  let tick = 0;
  while (world.status === 'running' && world.time < 90) {
    world.step();
    if (++tick % 4) continue;
    for (let b = 0; b < joints.n; b++) lean = Math.max(lean, Math.abs(joints.lean[b]));
    for (let m = 0; m < built; m++) if (world.mFlags[m] & F_PRESS_ONLY) crush = Math.max(crush, -world.mForce[m] / MATERIAL_LIST[world.mMat[m]].crushMax);
  }
  let widest = 0;
  for (let b = 0; b < joints.n; b++) widest = Math.max(widest, joints.widest[b]);
  let peak = 0;
  let road = 0;
  for (let m = 0; m < built; m++) {
    peak = Math.max(peak, world.mPeak[m]);
    if (!(world.mFlags[m] & F_PRESS_ONLY)) road = Math.max(road, world.mPeak[m]);
  }
  return { world, lean, crush, widest, peak, road };
}

/** What is worked out once and looked at by several tests. */
function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}

/** What a work of stone pushes an anchor with, sideways and down, once it has settled, N. */
function reaction(level: LevelSim, design: Design, x: number, y: number): { rx: number; ry: number } {
  const world = new World({ ...level, vehicles: [] }, design);
  world.advance(SETTLE_TIME + 6);
  for (let i = 0; i < world.nNodes; i++) if (world.fixed[i] && world.x[i] === x && world.y[i] === y) return { rx: world.rx[i], ry: world.ry[i] };
  throw new Error(`no anchor at ${x}, ${y}`);
}

/**
 * A bridge on file for the third star is the reference bridge but for some stones of its rings, of plain
 * stone in place of blocks. For each of them: the arch it belongs to, and how far it is from the nearest springing.
 */
function thinnerStones(level: { solution: Design }, expert: Design, spans: [number, number][]): { span: [number, number]; from: number }[] {
  expect(expert.members.length).toBe(level.solution.members.length);
  const thinner: { span: [number, number]; from: number }[] = [];
  expert.members.forEach((m, i) => {
    const ref = level.solution.members[i];
    expect([m.x1, m.y1, m.x2, m.y2]).toEqual([ref.x1, ref.y1, ref.x2, ref.y2]);
    if (m.mat === ref.mat) return;
    expect(ref.mat).toBe('ashlar');
    expect(m.mat).toBe('stone');
    const mid = (m.x1 + m.x2) / 2;
    const span = spans.find(([x1, x2]) => mid > x1 && mid < x2);
    expect(span, `a stone at ${mid} m that belongs to no arch`).toBeDefined();
    thinner.push({ span: span!, from: Math.min(mid - span![0], span![1] - mid) });
  });
  return thinner;
}

/**
 * What a player draws, stroke by stroke. Where the site has an axis the mirror is on: each stroke
 * is laid with its image, where the image can be.
 */
function drawing(level: LevelDef) {
  const editor = new EditorModel(level);
  const axis = level.axis;
  let strokes = 0;
  return {
    editor,
    get strokes(): number {
      return strokes;
    },
    /** A stroke of the finger from one point to another. */
    stroke(mat: MaterialId, x1: number, y1: number, x2: number, y2: number): void {
      const plan = editor.plan(mat, x1, y1, x2, y2);
      expect(plan.ok, `${mat} ${x1},${y1} → ${x2},${y2}: ${plan.issue}`).toBe(true);
      const mirrored = axis === undefined ? null : editor.plan(mat, 2 * axis - x1, y1, 2 * axis - x2, y2);
      editor.commit(mirrored?.ok ? [plan, mirrored] : [plan]);
      strokes++;
    },
    /** A slide of the Série tool along the road, from one of its joints to another: what it lays. */
    slide(mat: MaterialId, x1: number, x2: number): SeriesPlan {
      const memory = seriesMemory();
      let plan: SeriesPlan | null = null;
      for (let i = 1; i <= 6; i++) plan = planSeries(editor, mat, { x: x1, y: 0 }, { x: x1 + ((x2 - x1) * i) / 6, y: 0.1 }, memory, EVERY_SERIES, undefined, axis);
      expect(plan?.ok, `a slide of ${mat} along the road from ${x1} to ${x2}: ${plan ? plan.issue : 'not a series'}`).toBe(true);
      editor.commit(memory.mirror ? [plan!, memory.mirror] : [plan!]);
      strokes++;
      return plan!;
    },
  };
}

/** The same bridge: the same pieces of the same materials between the same joints, whatever their order and whichever end they were laid from. */
function expectSameBridge(built: DesignMember[], wanted: DesignMember[]): void {
  const has = (list: DesignMember[], w: DesignMember): boolean => list.some((m) => m.mat === w.mat && sameSlot(m, w));
  expect(wanted.filter((w) => !has(built, w))).toEqual([]);
  expect(built.filter((b) => !has(wanted, b))).toEqual([]);
  expect(built.length).toBe(wanted.length);
}

describe('le pont de pierre', () => {
  const level = levelById('le-pont-de-pierre')!;
  const S = -8;

  /** The bridge of the level as the player would draw it: rings of one stone or the other, a post under every joint of the road or under every other one. */
  function bridge(ring: MaterialId, crown = -1, every = 2): Design {
    const b = new Blueprint(level.anchors).road(0, 0, 84, 0);
    for (const x1 of [0, 28, 56]) {
      b.add(ring, x1, S, x1 + 14, crown).add(ring, x1 + 14, crown, x1 + 28, S);
      for (let x = x1 + every; x < x1 + 28; x += every) b.add('stone', x, ringAt(x, x1, x1 + 28, S, crown), x, 0);
    }
    for (const x of [28, 56]) b.add('stone', x, S, x, 0);
    return b.build();
  }
  const thin = bridge('stone');
  const reference = once(() => cross(level, level.solution));
  const folded = once(() => cross(level, thin));

  it('is what its brief says: 84 m of river, two rocks in the stream, a cart and a wagon of more than four tonnes', () => {
    const xs = level.anchors.map((a) => a.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(84);
    // Two rocks: anchors that are neither on a bank nor at its foot.
    expect(level.anchors.filter((a) => a.x > 0 && a.x < 84).map((a) => [a.x, a.y])).toEqual([
      [28, S],
      [56, S],
    ]);
    // The arches spring a metre above the water, 8 m under the road: they show in the river.
    expect(level.water!.level).toBe(S - 1);
    expect(level.vehicles.map((v) => v.type)).toEqual(['cart', 'wagon']);
    expect(vehicleMass(VEHICLE_SPECS.wagon)).toBeGreaterThan(4000);
    expect(level.materials).toEqual(['road', 'stone', 'ashlar']);
    // The road comes down 4 m from the hill before it reaches the bridge.
    expect(level.course![0][1] - level.course![3][1]).toBe(4);
  });

  it('is its reference bridge: rings of blocks, posts and columns of plain stone', () => {
    expect(level.solution).toEqual(bridge('ashlar'));
    expect(designCost(level.solution) / level.budget).toBeGreaterThan(0.85);
    expect(designCost(level.solution) / level.budget).toBeLessThan(0.91);
  });

  it('crosses on rings of blocks with no joint opening: the thrust stays within three quarters of the way to the edge', () => {
    const r = reference();
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeGreaterThan(0.5);
    expect(r.lean).toBeLessThan(0.78);
    // That is what the gauge shows; the stones themselves are five times further from being crushed.
    expect(r.peak).toBeCloseTo(r.lean, 2);
    expect(r.crush).toBeLessThan(0.15);
  });

  it('stands on thin rings until something rolls on it, then folds at the haunch of the first arch with no stone crushed: the first idea', () => {
    expect(designCost(thin)).toBeLessThan(designCost(level.solution));
    // Alone, it stands: nothing opens.
    const alone = new World({ ...level, vehicles: [] }, thin);
    alone.advance(SETTLE_TIME + 8);
    expect(alone.masonry!.openNow).toBe(0);
    expect(alone.masonry!.first).toBe(-1);
    // Under the cart, the lighter of the two, the first arch folds.
    const r = folded();
    expect(r.world.status).toBe('failed');
    const opened = openedJoint(r.world, thin.members)!;
    expect(opened).not.toBeNull();
    expect(opened.place).toBe('haunch');
    expect(opened.mat).toBe('stone');
    expect(opened.x).toBeGreaterThan(2);
    expect(opened.x).toBeLessThan(12);
    // What broke, broke after: the road, bent by the ring that had sagged under it.
    const first = r.world.breaks[0];
    expect(thin.members[first.source].mat).toBe('road');
    expect(first.t).toBeGreaterThan(r.world.masonry!.firstTime);
    // The sheet says so, and what to do about it with what the level offers.
    expect(openedSentence(opened.place)).toContain('à mi-pente');
    expect(openedTip(opened.place, opened.mat, level)).toContain('les blocs, deux fois plus épais');
  });

  it('holds better on thin rings when they are flatter, as the sheet says where there are no blocks: the cart crosses, the thrust is half as much again', () => {
    const flat = bridge('stone', -4);
    const r = cross({ ...level, vehicles: level.vehicles.slice(0, 1) }, flat);
    expect(r.world.status).toBe('success');
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    // The same cart folds the tall ring (see above). What the flat one pays is its thrust on the cliff.
    const tall = reaction(level, thin, 0, S);
    const low = reaction(level, flat, 0, S);
    expect(Math.abs(low.rx) / Math.abs(tall.rx)).toBeGreaterThan(1.5);
    expect(openedTip('haunch', 'stone', { materials: ['road', 'stone'] })).toContain('plus plate, elle pousse plus fort');
    expect(openedTip('haunch', 'ashlar', level)).toContain('plus plate, elle pousse plus fort');
  });

  it('asks for a post under every joint of the road: with one in two, the road carries the cart and breaks in bending under the wagon', () => {
    const sparse = bridge('ashlar', -1, 4);
    const light = cross({ ...level, vehicles: level.vehicles.slice(0, 1) }, sparse);
    expect(light.world.status).toBe('success');
    expect(light.road).toBeGreaterThan(0.85);
    const heavy = cross(level, sparse);
    expect(heavy.world.status).toBe('failed');
    const first = heavy.world.breaks[0];
    expect(first.mode).toBe('bending');
    expect(sparse.members[first.source].mat).toBe('road');
    // No joint of the masonry is to blame, and the sheet does not say so: it says what the level has to say about the road.
    expect(openedJoint(heavy.world, sparse.members)).toBeNull();
    expect(level.failTips!.bending).toContain('un poteau de pierre tous les 2 m');
    // With a post under every joint, the road is at a tenth of what it can bear.
    expect(reference().road).toBeLessThan(0.15);
    // Where a level has nothing to say, the general advice offers what a level of stone has: a post.
    expect(breakTip('bending', 'road', { materials: ['road', 'stone', 'ashlar'] })).toContain('un poteau de pierre de plus');
  });

  it('pushes each rock straight down: the two arches that meet on it push against each other', () => {
    const rock = reaction(level, level.solution, 28, S);
    const cliff = reaction(level, level.solution, 0, S);
    // The rock carries two half arches and is pushed neither way; the cliff carries one and takes all its thrust.
    expect(Math.abs(rock.rx)).toBeLessThan(0.02 * rock.ry);
    expect(rock.ry / cliff.ry).toBeGreaterThan(1.8);
    expect(Math.abs(cliff.rx)).toBeGreaterThan(0.6 * cliff.ry);
  });

  it('is drawn in 5 strokes with the mirror and the Série tool: the road, three half rings, and one slide of stone along the road for its 39 posts and 2 columns', () => {
    const d = drawing(level);
    d.stroke('road', 0, 0, 84, 0);
    d.stroke('ashlar', 0, S, 14, -1);
    d.stroke('ashlar', 28, S, 14, -1);
    d.stroke('ashlar', 28, S, 42, -1);
    // One slide of plain stone along the road: from each of its joints, a post down to the joint of the ring, or to the rock, right under it.
    const posts = d.slide('stone', 0, 84);
    expect(posts.series).toBe('posts');
    expect(posts.count).toBe(41);
    expect(d.strokes).toBe(5);
    expectSameBridge(d.editor.members, level.solution.members);
    expect(d.editor.cost).toBe(designCost(level.solution));
    // Laid from the road down, and not from the ring up, they are the same posts: the bridge crosses as the reference does.
    const r = cross(level, { members: d.editor.members.slice(), floats: [] });
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(Math.abs(r.lean - reference().lean)).toBeLessThan(0.02);
  });

  it('gives its third star to whoever finds where the ring can be thinner: plain stone within 3 m of each springing', () => {
    const expert = loadExpert()[level.id];
    expect(designCost(level.solution)).toBeGreaterThan(level.expertBudget);
    expect(designCost(expert)).toBeLessThanOrEqual(level.expertBudget);
    // The same bridge as the reference, but for 18 stones of the rings.
    expect(expert.members.length).toBe(level.solution.members.length);
    const changed = expert.members.filter((m, i) => m.mat !== level.solution.members[i].mat);
    expect(changed.length).toBe(18);
    for (const m of changed) {
      expect(m.mat).toBe('stone');
      const from = Math.min(...[0, 28, 56, 84].map((x) => Math.abs((m.x1 + m.x2) / 2 - x)));
      expect(from).toBeLessThan(3);
    }
    // It holds with room to spare: no joint opens, the thrust stays a tenth of the depth from the edge.
    const r = cross(level, expert);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('tells the same story at twice the rate', () => {
    const game = reference();
    const fine = cross(level, level.solution, 4800);
    expect(fine.world.status).toBe(game.world.status);
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    expect(Math.abs(fine.lean - game.lean)).toBeLessThan(0.02);
    for (let m = 0; m < level.solution.members.length; m++) expect(Math.abs(fine.world.mPeak[m] - game.world.mPeak[m])).toBeLessThan(0.03);
    // And the bridge that falls, falls the same way: the same arch, the same joint to within a stone or two.
    const a = folded();
    const b = cross(level, thin, 4800);
    expect(b.world.status).toBe('failed');
    const [one, two] = [openedJoint(a.world, thin.members)!, openedJoint(b.world, thin.members)!];
    expect(two.place).toBe(one.place);
    expect(Math.abs(two.x - one.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.world.endTime - a.world.endTime)).toBeLessThan(0.3);
  });
});

describe('les cinq voûtes', () => {
  const level = levelById('les-cinq-voutes')!;
  const S = -10;
  const spans: [number, number][] = [
    [0, 24],
    [24, 40],
    [40, 64],
    [64, 80],
    [80, 104],
  ];
  const feet = level.anchors.filter((a) => a.x > 0 && a.x < 104);

  /** The viaduct as the player would draw it: the crown of the arches of 24 m and of those of 16 m, under the road. */
  function viaduct(big: number, small: number): Design {
    const b = new Blueprint(level.anchors).road(0, 0, 104, 0);
    for (const foot of feet) b.add('ashlar', foot.x, foot.y, foot.x, S).add('stone', foot.x, S, foot.x, 0);
    for (const [x1, x2] of spans) {
      const crown = x2 - x1 === 24 ? big : small;
      const cx = (x1 + x2) / 2;
      b.add('ashlar', x1, S, cx, crown).add('ashlar', cx, crown, x2, S);
      for (let x = x1 + 2; x < x2; x += 2) b.add('stone', x, ringAt(x, x1, x2, S, crown), x, 0);
    }
    return b.build();
  }
  const reference = once(() => cross(level, level.solution));

  it('is what its brief says: 104 m of valley thirty metres above a torrent, rock in four places, a rider and a cart', () => {
    const xs = level.anchors.map((a) => a.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(104);
    expect(level.water!.level).toBeLessThan(-30);
    expect(level.water!.level).toBeGreaterThan(-31);
    // Four piers to build, 12 and 19 m tall, for arches of 24 and 16 m in turn.
    expect(feet.map((a) => [a.x, a.y])).toEqual([
      [24, -22],
      [40, -29],
      [64, -29],
      [80, -22],
    ]);
    expect(level.vehicles.map((v) => v.type)).toEqual(['rider', 'cart']);
    expect(level.materials).toEqual(['road', 'stone', 'ashlar']);
    // The road climbs 6 m to the edge of the valley.
    expect(level.course![3][1] - level.course![0][1]).toBe(6);
  });

  it('is its reference bridge: arches of 24 m that rise 9 m, arches of 16 m that rise 5 m only', () => {
    expect(level.solution).toEqual(viaduct(-1, -5));
    expect(designCost(level.solution) / level.budget).toBeGreaterThan(0.85);
    expect(designCost(level.solution) / level.budget).toBeLessThan(0.91);
  });

  it('comes down before anything rolls on it when every arch rises as high: the great arches push the piers towards the small ones', () => {
    const naive = viaduct(-1, -1);
    const world = new World({ ...level, vehicles: [] }, naive);
    const top = (x: number) => {
      for (let i = 0; i < world.nNodes; i++) if (Math.abs(world.x[i] - x) < 0.01 && Math.abs(world.y[i] - S) < 0.01) return i;
      throw new Error('no pier there');
    };
    const heads = [24, 40, 64, 80].map(top);
    world.advance(SETTLE_TIME);
    // Each pier leans towards the arch of 16 m it carries: those at 24 and 64 m to the right, those at 40 and 80 m to the left.
    expect(world.x[heads[0]] - 24).toBeGreaterThan(0.02);
    expect(world.x[heads[1]] - 40).toBeLessThan(-0.02);
    expect(world.x[heads[2]] - 64).toBeGreaterThan(0.02);
    expect(world.x[heads[3]] - 80).toBeLessThan(-0.02);
    world.advance(8);
    let lowest = 0;
    for (let i = 0; i < heads.length; i++) lowest = Math.min(lowest, world.y[heads[i]] - S);
    expect(lowest).toBeLessThan(-5);
    // A joint is named, and the level says what to do about it.
    const opened = openedJoint(world, naive.members)!;
    expect(opened).not.toBeNull();
    expect(level.failTips!.opened).toContain('donne moins de hauteur aux petites');
  });

  it('stands and carries its convoy once the thrusts balance: the line of thrust runs down the middle of each pier', () => {
    const world = new World({ ...level, vehicles: [] }, level.solution);
    world.advance(SETTLE_TIME + 8);
    const joints = world.masonry!;
    expect(joints.openNow).toBe(0);
    // In the piers, at rest, the thrust passes within a sixth of the way from the middle to the edge.
    let pier = 0;
    for (let b = 0; b < joints.n; b++) {
      if (joints.minor[b]) continue;
      const upright = Math.abs(world.x[joints.k[b]] - world.x[joints.j[b]]) < 0.05 && (joints.i[b] < 0 || Math.abs(world.x[joints.i[b]] - world.x[joints.j[b]]) < 0.05);
      if (upright && world.y[joints.j[b]] < S + 0.01) pier = Math.max(pier, Math.abs(joints.lean[b]));
    }
    expect(pier).toBeLessThan(0.17);
    // Each rock is pushed straight down.
    for (const foot of feet) {
      const r = reaction(level, level.solution, foot.x, foot.y);
      expect(Math.abs(r.rx)).toBeLessThan(0.03 * r.ry);
    }
    const r = reference();
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeGreaterThan(0.5);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('gives its third star to whoever finds where a ring can be thinner: plain stone between 2 and 5 m from each springing', () => {
    const expert = loadExpert()[level.id];
    expect(designCost(level.solution)).toBeGreaterThan(level.expertBudget);
    expect(designCost(expert)).toBeLessThanOrEqual(level.expertBudget);
    // The same bridge as the reference, but for 36 stones of the rings: in each of the five arches, on both sides.
    const thinner = thinnerStones(level, expert, spans);
    expect(thinner.length).toBe(36);
    for (const stone of thinner) {
      expect(stone.from).toBeGreaterThanOrEqual(2);
      expect(stone.from).toBeLessThan(5);
    }
    for (const span of spans) expect(thinner.filter((stone) => stone.span === span).length).toBeGreaterThanOrEqual(6);
    // It holds with room to spare: no joint gapes, the thrust stays a tenth of the depth from the edge.
    const r = cross(level, expert);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('is drawn in 9 strokes with the mirror and the Série tool: the road, two piers, five half rings, and one slide of stone along the road for its 47 posts and 4 columns', () => {
    const d = drawing(level);
    d.stroke('road', 0, 0, 104, 0);
    for (const foot of feet.slice(0, 2)) d.stroke('ashlar', foot.x, foot.y, foot.x, S);
    d.stroke('ashlar', 0, S, 12, -1);
    d.stroke('ashlar', 24, S, 12, -1);
    d.stroke('ashlar', 24, S, 32, -5);
    d.stroke('ashlar', 40, S, 32, -5);
    d.stroke('ashlar', 40, S, 52, -1);
    const posts = d.slide('stone', 0, 104);
    expect(posts.series).toBe('posts');
    expect(posts.count).toBe(51);
    expect(d.strokes).toBe(9);
    expectSameBridge(d.editor.members, level.solution.members);
    expect(d.editor.cost).toBe(designCost(level.solution));
  });

  it('tells the same story at twice the rate', () => {
    const game = reference();
    const fine = cross(level, level.solution, 4800);
    expect(fine.world.status).toBe('success');
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    expect(Math.abs(fine.lean - game.lean)).toBeLessThan(0.03);
    // And the first idea comes down at either rate.
    const naive = viaduct(-1, -1);
    for (const hz of [2400, 4800]) {
      const world = new World({ ...level, vehicles: [] }, naive, { hz });
      world.advance(SETTLE_TIME + 6);
      expect(world.breaks.length, `${hz} Hz`).toBeGreaterThan(0);
    }
  });
});

describe('la culée', () => {
  const level = levelById('la-culee')!;
  const S = -8;
  const FLOOR = -16;

  /** Three piers, three arches of 24 m, a column on the rock at the foot of the far cliff; and, or not, half an arch from that rock to the head of the last pier. */
  function bridge(half: boolean): Design {
    const b = new Blueprint(level.anchors).road(0, 0, 82, 0);
    for (const x of [24, 48, 72]) b.add('ashlar', x, FLOOR, x, S).add('stone', x, S, x, 0);
    for (const x1 of [0, 24, 48]) {
      b.add('ashlar', x1, S, x1 + 12, -1).add('ashlar', x1 + 12, -1, x1 + 24, S);
      for (let x = x1 + 2; x < x1 + 24; x += 2) b.add('stone', x, ringAt(x, x1, x1 + 24, S, -1), x, 0);
    }
    if (half) {
      b.add('ashlar', 80, -13, 72, S);
      // The half arch is half of an arch of 16 m that would rise 5 m: the posts stand on its joints.
      for (const x of [74, 76, 78]) b.add('stone', x, ringAt(x, 64, 80, -13, S), x, 0);
    }
    b.add('stone', 80, -13, 80, 0);
    return b.build();
  }
  const reference = once(() => cross(level, level.solution));

  it('is what its brief says: a dry valley of 82 m, three rocks 24 m apart, and a far cliff that offers rock only at its foot', () => {
    const xs = level.anchors.map((a) => a.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(82);
    expect(level.water).toBeUndefined();
    expect(level.anchors.filter((a) => a.y === FLOOR).map((a) => a.x)).toEqual([24, 48, 72]);
    // On the near cliff an arch can spring 8 m under the road; on the far one there is the edge of the road, and the rock 13 m down.
    expect(level.anchors.filter((a) => a.x === 0).map((a) => a.y)).toEqual([0, S]);
    expect(level.anchors.filter((a) => a.x >= 80).map((a) => [a.x, a.y])).toEqual([
      [82, 0],
      [80, -13],
    ]);
    expect(level.vehicles.map((v) => v.type)).toEqual(['cart', 'wagon']);
    // The road comes down 8 m to the bridge.
    expect(level.course![0][1] - level.course![3][1]).toBe(8);
  });

  it('is its reference bridge: three arches, and half an arch from the rock to the head of the last pier', () => {
    expect(level.solution).toEqual(bridge(true));
    expect(designCost(level.solution) / level.budget).toBeGreaterThan(0.85);
    expect(designCost(level.solution) / level.budget).toBeLessThan(0.91);
  });

  it('loses its last pier at once when nothing leans on it: one arch pushes it over', () => {
    const open = bridge(false);
    const world = new World({ ...level, vehicles: [] }, open);
    const at = (x: number, y: number) => {
      for (let i = 0; i < world.nNodes; i++) if (Math.abs(world.x[i] - x) < 0.01 && Math.abs(world.y[i] - y) < 0.01) return i;
      throw new Error('no joint there');
    };
    const heads = [24, 48, 72].map((x) => at(x, S));
    world.advance(SETTLE_TIME + 1.5);
    // The last pier has gone over towards the cliff, where nothing holds it; the others have hardly moved yet.
    expect(world.x[heads[2]] - 72).toBeGreaterThan(1);
    expect(Math.abs(world.x[heads[0]] - 24)).toBeLessThan(0.3);
    // It is the pier that is named, and the level says what it lacked.
    const opened = openedJoint(world, open.members)!;
    expect(opened).not.toBeNull();
    expect(opened.x).toBe(72);
    expect(opened.place).toBe('foot');
    expect(openedSentence(opened.place)).toContain('le pilier a basculé, en s’ouvrant comme une charnière à son pied');
    expect(level.failTips!.opened).toContain('une demi-voûte qui part du banc de roche');
  });

  it('stands once half an arch leans on the last pier: it pushes the rock as hard as a whole arch pushes the near cliff', () => {
    const near = reaction(level, level.solution, 0, S);
    const rock = reaction(level, level.solution, 80, -13);
    // Opposite ways, and as hard as each other to within a third.
    expect(near.rx * rock.rx).toBeLessThan(0);
    expect(Math.abs(rock.rx) / Math.abs(near.rx)).toBeGreaterThan(0.67);
    expect(Math.abs(rock.rx) / Math.abs(near.rx)).toBeLessThan(1.5);
    // Every pier, the last included, is pushed straight down.
    for (const x of [24, 48, 72]) {
      const r = reaction(level, level.solution, x, FLOOR);
      expect(Math.abs(r.rx), `pier at ${x}`).toBeLessThan(0.08 * r.ry);
    }
    const r = reference();
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeGreaterThan(0.5);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('gives its third star to whoever finds where a ring can be thinner: plain stone between 2 and 5 m from the springings of the first and of the last arch', () => {
    const spans: [number, number][] = [
      [0, 24],
      [24, 48],
      [48, 72],
    ];
    const expert = loadExpert()[level.id];
    expect(designCost(level.solution)).toBeGreaterThan(level.expertBudget);
    expect(designCost(expert)).toBeLessThanOrEqual(level.expertBudget);
    // The same bridge as the reference, but for 12 stones of the rings; the arch in the middle keeps all its blocks.
    const thinner = thinnerStones(level, expert, spans);
    expect(thinner.length).toBe(12);
    for (const stone of thinner) {
      expect(stone.from).toBeGreaterThanOrEqual(2);
      expect(stone.from).toBeLessThan(5);
      expect(stone.span).not.toBe(spans[1]);
    }
    // It holds with room to spare: no joint gapes, the thrust stays a tenth of the depth from the edge.
    const r = cross(level, expert);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('is drawn in 12 strokes with the Série tool, and no mirror for a bridge whose two ends differ: the road, three piers, six half rings, the half arch, and one slide of stone for its 36 posts and 4 columns', () => {
    expect(level.axis).toBeUndefined();
    const d = drawing(level);
    d.stroke('road', 0, 0, 82, 0);
    for (const x of [24, 48, 72]) d.stroke('ashlar', x, FLOOR, x, S);
    for (const x1 of [0, 24, 48]) {
      d.stroke('ashlar', x1, S, x1 + 12, -1);
      d.stroke('ashlar', x1 + 24, S, x1 + 12, -1);
    }
    d.stroke('ashlar', 80, -13, 72, S);
    // The posts of the three arches and of the half arch, the columns on the piers and the one on the rock at the foot of the far cliff.
    const posts = d.slide('stone', 0, 82);
    expect(posts.series).toBe('posts');
    expect(posts.count).toBe(40);
    expect(d.strokes).toBe(12);
    expectSameBridge(d.editor.members, level.solution.members);
    expect(d.editor.cost).toBe(designCost(level.solution));
  });

  it('tells the same story at twice the rate', () => {
    const game = reference();
    const fine = cross(level, level.solution, 4800);
    expect(fine.world.status).toBe('success');
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    expect(Math.abs(fine.lean - game.lean)).toBeLessThan(0.03);
    const open = bridge(false);
    const world = new World({ ...level, vehicles: [] }, open, { hz: 4800 });
    world.advance(SETTLE_TIME + 1.5);
    expect(openedJoint(world, open.members)!.x).toBe(72);
  });
});

describe('le pont aux sept arches', () => {
  const level = levelById('le-pont-aux-sept-arches')!;
  const S = -8;
  const FLOOR = -16;
  const LEDGE = -13;
  const piers = [10, 34, 50, 74, 90, 114];
  const spans: [number, number][] = [
    [10, 34],
    [34, 50],
    [50, 74],
    [74, 90],
    [90, 114],
  ];

  /** The bridge as the player would draw it: the stone of the rings, the crown of the arches of 16 m, and whether half an arch leans on each end pier. */
  function bridge(ring: MaterialId = 'ashlar', small = -4, half = true): Design {
    const b = new Blueprint(level.anchors).road(0, 0, 124, 0);
    for (const x of piers) b.add('ashlar', x, FLOOR, x, S).add('stone', x, S, x, 0);
    for (const [x1, x2] of spans) {
      const crown = x2 - x1 === 24 ? -1 : small;
      const cx = (x1 + x2) / 2;
      b.add(ring, x1, S, cx, crown).add(ring, cx, crown, x2, S);
      for (let x = x1 + 2; x < x2; x += 2) b.add('stone', x, ringAt(x, x1, x2, S, crown), x, 0);
    }
    for (const [foot, head] of [
      [2, 10],
      [122, 114],
    ]) {
      if (half) {
        b.add(ring, foot, LEDGE, head, S);
        const step = head > foot ? 2 : -2;
        // Half of an arch of 16 m that would rise 5 m, its crown on the head of the pier.
        for (let x = foot + step; x !== head; x += step) b.add('stone', x, ringAt(x, head - 8, head + 8, LEDGE, S), x, 0);
      }
      b.add('stone', foot, LEDGE, foot, 0);
    }
    return b.build();
  }
  const reference = once(() => cross(level, level.solution));

  it('is what its brief says: 124 m of river, six rocks 24 and 16 m apart in turn, rock only at the foot of each cliff, a rider, a cart and a wagon', () => {
    const xs = level.anchors.map((a) => a.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(124);
    expect(level.anchors.filter((a) => a.y === FLOOR).map((a) => a.x)).toEqual(piers);
    expect(piers.slice(1).map((x, i) => x - piers[i])).toEqual([24, 16, 24, 16, 24]);
    // On each cliff: the edge of the road, and the rock 13 m down. Nothing at the height where the arches spring.
    expect(level.anchors.filter((a) => a.x < 10).map((a) => [a.x, a.y])).toEqual([
      [0, 0],
      [2, LEDGE],
    ]);
    expect(level.anchors.filter((a) => a.x > 114).map((a) => [a.x, a.y])).toEqual([
      [124, 0],
      [122, LEDGE],
    ]);
    expect(level.vehicles.map((v) => v.type)).toEqual(['rider', 'cart', 'wagon']);
    expect(level.water!.level).toBeLessThan(FLOOR);
  });

  it('is its reference bridge: the three ideas of the chapter at once', () => {
    expect(level.solution).toEqual(bridge());
    expect(designCost(level.solution) / level.budget).toBeGreaterThan(0.85);
    expect(designCost(level.solution) / level.budget).toBeLessThan(0.91);
    const r = reference();
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    // No joint of the work gapes on the way: it is intact.
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.lean).toBeGreaterThan(0.5);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('loses both end piers at once without the half arches', () => {
    const open = bridge('ashlar', -4, false);
    const world = new World({ ...level, vehicles: [] }, open);
    const head = (x: number) => {
      for (let i = 0; i < world.nNodes; i++) if (Math.abs(world.x[i] - x) < 0.01 && Math.abs(world.y[i] - S) < 0.01) return i;
      throw new Error('no pier there');
    };
    const [first, last] = [head(10), head(114)];
    world.advance(SETTLE_TIME + 1.5);
    // Each goes over towards its cliff.
    expect(world.x[first] - 10).toBeLessThan(-1);
    expect(world.x[last] - 114).toBeGreaterThan(1);
    const opened = openedJoint(world, open.members)!;
    expect([10, 114]).toContain(opened.x);
    expect(opened.place).toBe('foot');
  });

  it('holds with every crown at the same height, but not intact: joints open where the small arches are squeezed', () => {
    const level_ = bridge('ashlar', -1);
    const r = cross(level, level_);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    // That is what costs the star of an intact work: the thrust has been to the edge of a joint, and the joint has gaped.
    expect(r.world.masonry!.gaped).toBe(true);
    expect(r.lean).toBeGreaterThan(0.99);
  });

  it('folds under the convoy when its rings are of plain stone', () => {
    const thin = bridge('stone');
    const r = cross(level, thin);
    expect(r.world.status).toBe('failed');
    expect(openedJoint(r.world, thin.members)).not.toBeNull();
  });

  it('gives its third star to whoever finds where a ring can be thinner: plain stone between 2 and 5 m from the springings of the arches of 24 m', () => {
    const expert = loadExpert()[level.id];
    expect(designCost(level.solution)).toBeGreaterThan(level.expertBudget);
    expect(designCost(expert)).toBeLessThanOrEqual(level.expertBudget);
    // The same bridge as the reference, but for 18 stones of the rings of the three great arches.
    const thinner = thinnerStones(level, expert, spans);
    expect(thinner.length).toBe(18);
    for (const stone of thinner) {
      expect(stone.from).toBeGreaterThanOrEqual(2);
      expect(stone.from).toBeLessThan(5);
      expect(stone.span[1] - stone.span[0]).toBe(24);
    }
    // It holds with room to spare: no joint gapes, the thrust stays a tenth of the depth from the edge.
    const r = cross(level, expert);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.world.masonry!.gaped).toBe(false);
    expect(r.lean).toBeLessThan(0.9);
  });

  it('is drawn in 11 strokes with the mirror and the Série tool: the road, three piers, a half arch, five half rings, and one slide of stone for its 53 posts and 8 columns', () => {
    const d = drawing(level);
    d.stroke('road', 0, 0, 124, 0);
    for (const x of piers.slice(0, 3)) d.stroke('ashlar', x, FLOOR, x, S);
    d.stroke('ashlar', 2, LEDGE, 10, S);
    d.stroke('ashlar', 10, S, 22, -1);
    d.stroke('ashlar', 34, S, 22, -1);
    d.stroke('ashlar', 34, S, 42, -4);
    d.stroke('ashlar', 50, S, 42, -4);
    d.stroke('ashlar', 50, S, 62, -1);
    const posts = d.slide('stone', 0, 124);
    expect(posts.series).toBe('posts');
    expect(posts.count).toBe(61);
    expect(d.strokes).toBe(11);
    expectSameBridge(d.editor.members, level.solution.members);
    expect(d.editor.cost).toBe(designCost(level.solution));
  });

  it('tells the same story at twice the rate', () => {
    const game = reference();
    const fine = cross(level, level.solution, 4800);
    expect(fine.world.status).toBe('success');
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    expect(Math.abs(fine.lean - game.lean)).toBeLessThan(0.03);
    const open = bridge('ashlar', -4, false);
    const world = new World({ ...level, vehicles: [] }, open, { hz: 4800 });
    world.advance(SETTLE_TIME + 1.5);
    expect([10, 114]).toContain(openedJoint(world, open.members)!.x);
  });
});

describe('the pages of the notebook that stone opens', () => {
  it('come right after the page on the arch, in the order of the levels that open them', () => {
    const ids = LESSONS.map((l) => l.id);
    const after = ids.indexOf('arc') + 1;
    expect(after).toBeGreaterThan(0);
    expect(ids.slice(after, after + STONE_LESSONS.length)).toEqual(STONE_LESSONS.map((l) => l.id));
    expect(STONE_LESSONS.map((l) => l.id)).toEqual(['voute', 'poussee', 'culee']);
    expect(['le-pont-de-pierre', 'les-cinq-voutes', 'la-culee'].map((id) => levelById(id)!.lesson)).toEqual(['voute', 'poussee', 'culee']);
  });

  it('have a figure each', () => {
    for (const lesson of STONE_LESSONS) expect(STONE_FIGURES[lesson.id], lesson.id).toBeTypeOf('function');
  });

  it('say of thrust what the rings of the engine do: nearly four times for twice the span, nearly half for twice the rise', () => {
    // A ring alone, drawn in two strokes; what it pushes its left support with once it has settled.
    const thrust = (span: number, rise: number) => {
      const anchors = [
        { x: 0, y: 0 },
        { x: span, y: 0 },
      ];
      const ring = new Blueprint(anchors).add('ashlar', 0, 0, span / 2, rise).add('ashlar', span / 2, rise, span, 0).build();
      return Math.abs(reaction({ terrain: [], anchors, vehicles: [], bounds: { minX: -60, maxX: 120, minY: -80, maxY: 80 } }, ring, 0, 0).rx);
    };
    const wide = thrust(32, 6) / thrust(16, 6);
    expect(wide).toBeGreaterThan(3.4);
    expect(wide).toBeLessThan(4);
    const tall = thrust(24, 4) / thrust(24, 8);
    expect(tall).toBeGreaterThan(1.6);
    expect(tall).toBeLessThan(2);
  });
});

describe('the words for a work of stone that came down', () => {
  it('say where it opened, in the words of a builder', () => {
    expect(openedSentence('crown')).toContain('la voûte s’est ouverte comme une charnière, près de son sommet');
    expect(openedSentence('haunch')).toContain('à mi-pente');
    expect(openedSentence('springing')).toContain('à sa naissance, contre le rocher');
    expect(openedSentence('foot')).toContain('le pilier a basculé, en s’ouvrant comme une charnière à son pied');
    expect(openedSentence('column')).toContain('à mi-hauteur');
    // Nothing broke: every one of them says so first.
    for (const place of ['crown', 'haunch', 'springing', 'foot', 'column'] as const) expect(openedSentence(place).startsWith('Aucune pierre n’a été écrasée')).toBe(true);
  });

  it('never advise a stone the level does not have', () => {
    expect(openedTip('haunch', 'stone', { materials: ['road', 'stone'] })).not.toContain('blocs');
    expect(openedTip('haunch', 'ashlar', { materials: ['road', 'stone', 'ashlar'] })).not.toContain('blocs');
    expect(openedTip('foot', 'stone', { materials: ['road', 'stone', 'ashlar'] })).toContain('une voûte de chaque côté');
  });
});
