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
  for (let m = 0; m < built; m++) peak = Math.max(peak, world.mPeak[m]);
  return { world, lean, crush, widest, peak };
}

describe('le pont de pierre', () => {
  const level = levelById('le-pont-de-pierre')!;
  const S = -8;

  /** The bridge of the level with rings of one stone or the other, as the player would draw it. */
  function bridge(ring: MaterialId): Design {
    const b = new Blueprint(level.anchors).road(0, 0, 84, 0);
    for (const x1 of [0, 28, 56]) {
      b.add(ring, x1, S, x1 + 14, -1).add(ring, x1 + 14, -1, x1 + 28, S);
      for (let x = x1 + 2; x < x1 + 28; x += 2) b.add('stone', x, ringAt(x, x1, x1 + 28, S, -1), x, 0);
    }
    for (const x of [28, 56]) b.add('stone', x, S, x, 0);
    return b.build();
  }

  it('is what its brief says: 84 m of river 10 m under the road, two rocks in the stream, a cart and a wagon of more than four tonnes', () => {
    const xs = level.anchors.map((a) => a.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(84);
    expect(level.water!.level).toBe(-10);
    // Two rocks: anchors that are neither on a bank nor at its foot.
    expect(level.anchors.filter((a) => a.x > 0 && a.x < 84).map((a) => [a.x, a.y])).toEqual([
      [28, S],
      [56, S],
    ]);
    expect(level.vehicles.map((v) => v.type)).toEqual(['cart', 'wagon']);
    expect(vehicleMass(VEHICLE_SPECS.wagon)).toBeGreaterThan(4000);
    expect(level.materials).toEqual(['road', 'stone', 'ashlar']);
    // The road comes down 4 m from the hill before it reaches the bridge.
    expect(level.course![0][1] - level.course![3][1]).toBe(4);
  });

  it('is its reference bridge: rings of great blocks, posts and columns of plain stone', () => {
    expect(level.solution).toEqual(bridge('ashlar'));
  });

  it('crosses on rings of great blocks with no joint opening: the thrust stays within seven tenths of the way to the edge', () => {
    const r = cross(level, level.solution);
    expect(r.world.status).toBe('success');
    expect(r.world.breaks.length).toBe(0);
    expect(r.widest).toBeLessThan(OPEN_ANGLE);
    expect(r.lean).toBeGreaterThan(0.5);
    expect(r.lean).toBeLessThan(0.9);
    // That is what the gauge shows; the stones themselves are seven times further from being crushed.
    expect(r.peak).toBeCloseTo(r.lean, 2);
    expect(r.crush).toBeLessThan(0.2);
  });

  it('stands on thin rings until something rolls on it, then folds at the haunch of the first arch with no stone crushed: the first idea', () => {
    const thin = bridge('stone');
    expect(designCost(thin)).toBeLessThan(designCost(level.solution));
    // Alone, it stands: nothing opens.
    const alone = new World({ ...level, vehicles: [] }, thin);
    alone.advance(SETTLE_TIME + 8);
    expect(alone.masonry!.openNow).toBe(0);
    expect(alone.masonry!.first).toBe(-1);
    // Under the cart, the lighter of the two, the first arch folds.
    const r = cross(level, thin);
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
  });

  it('pushes each rock straight down: the two arches that meet on it push against each other', () => {
    const world = new World({ ...level, vehicles: [] }, level.solution);
    world.advance(SETTLE_TIME + 6);
    const at = (x: number, y: number) => {
      for (let i = 0; i < world.nNodes; i++) if (world.fixed[i] && world.x[i] === x && world.y[i] === y) return i;
      throw new Error('no anchor there');
    };
    const rock = at(28, S);
    const cliff = at(0, S);
    // The rock carries two half arches and pushes neither way; the cliff carries one and is pushed back by all its thrust.
    expect(Math.abs(world.rx[rock])).toBeLessThan(0.02 * world.ry[rock]);
    expect(world.ry[rock] / world.ry[cliff]).toBeGreaterThan(1.8);
    expect(Math.abs(world.rx[cliff])).toBeGreaterThan(0.6 * world.ry[cliff]);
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

  it('tells the same story at twice the rate', () => {
    const game = cross(level, level.solution);
    const fine = cross(level, level.solution, 4800);
    expect(fine.world.status).toBe(game.world.status);
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    expect(Math.abs(fine.lean - game.lean)).toBeLessThan(0.02);
    for (let m = 0; m < level.solution.members.length; m++) expect(Math.abs(fine.world.mPeak[m] - game.world.mPeak[m])).toBeLessThan(0.03);
    // And the bridge that falls, falls the same way: the same arch, the same joint to within a stone.
    const thin = bridge('stone');
    const a = cross(level, thin);
    const b = cross(level, thin, 4800);
    expect(b.world.status).toBe('failed');
    const [one, two] = [openedJoint(a.world, thin.members)!, openedJoint(b.world, thin.members)!];
    expect(two.place).toBe(one.place);
    expect(Math.abs(two.x - one.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(b.world.endTime - a.world.endTime)).toBeLessThan(0.3);
  });
});
