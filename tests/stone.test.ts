import { describe, expect, it } from 'vitest';
import { levelById } from '../src/data/levels';
import { ringAt } from '../src/data/levels-stone';
import { EditorModel } from '../src/game/editor';
import { openedJoint } from '../src/game/stone-report';
import { Blueprint, designCost } from '../src/sim/design';
import { OPEN_ANGLE } from '../src/sim/masonry';
import { MATERIAL_LIST, type MaterialId } from '../src/sim/materials';
import type { Design, LevelSim } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { F_PRESS_ONLY, SETTLE_TIME, World } from '../src/sim/world';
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

  it('is drawn in 25 strokes with the mirror: the road, three half rings, a column and twenty posts', () => {
    const editor = new EditorModel(level);
    const axis = level.axis!;
    let strokes = 0;
    const stroke = (mat: MaterialId, x1: number, y1: number, x2: number, y2: number) => {
      const plan = editor.plan(mat, x1, y1, x2, y2);
      expect(plan.ok, `${mat} ${x1},${y1} → ${x2},${y2}: ${plan.issue}`).toBe(true);
      const mirrored = editor.plan(mat, 2 * axis - x1, y1, 2 * axis - x2, y2);
      editor.commit(mirrored.ok ? [plan, mirrored] : [plan]);
      strokes++;
    };
    stroke('road', 0, 0, 84, 0);
    stroke('ashlar', 0, S, 14, -1);
    stroke('ashlar', 28, S, 14, -1);
    stroke('ashlar', 28, S, 42, -1);
    stroke('stone', 28, S, 28, 0);
    for (const x1 of [0, 28]) for (let x = x1 + 2; x < x1 + 28 && x <= axis; x += 2) stroke('stone', x, ringAt(x, x1, x1 + 28, S, -1), x, 0);
    expect(strokes).toBe(25);
    expect(editor.members.length).toBe(level.solution.members.length);
    expect(editor.cost).toBe(designCost(level.solution));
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
