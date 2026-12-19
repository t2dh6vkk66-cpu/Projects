import { describe, expect, it, vi } from 'vitest';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { CANAL, CANAL_HOLDS, canalBridge, canalFlat, canalReach, canalRoad } from '../src/data/levels-city';
import { allowances } from '../src/data/limits';
import { designCost } from '../src/sim/design';
import { MATERIALS } from '../src/sim/materials';
import { runDesign } from '../src/sim/run';
import type { Design } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World } from '../src/sim/world';

// A bridge of 56 m followed from end to end several times: seconds of computing, more on a busy machine.
vi.setConfig({ testTimeout: 60000 });

const canal: LevelDef = LEVELS.find((l) => l.id === 'le-canal')!;
/** The joints of the deck that stand on nothing. */
const joints: number[] = [];
for (let x = 2; x < CANAL.length; x += 2) if (!CANAL.piers.includes(x)) joints.push(x);
/** How stiffly a cable holds a joint up, N per metre the joint goes down: E·A·sin²/L. */
const stiffness = (c: { degrees: number; length: number }) => (MATERIALS.cable.EA * Math.sin((c.degrees * Math.PI) / 180) ** 2) / c.length;
/** How far each joint goes down under the traffic, in a crossing where nothing can break, m. */
function drops(level: LevelDef, design: Design): Map<number, number> {
  const world = new World(level, design, { unbreakable: true });
  world.advance(1.5);
  const nodes = joints.map((x) => world.nodeAt(x, canalRoad(x)));
  const rest = nodes.map((n) => world.y[n]);
  const most = joints.map(() => 0);
  while (world.status === 'running' && world.time < 40) {
    world.advance(0.02);
    nodes.forEach((n, i) => (most[i] = Math.max(most[i], rest[i] - world.y[n])));
  }
  return new Map(joints.map((x, i) => [x, most[i]]));
}
const single = canalBridge([]);

describe('the canal: a bridge hung from two towers, that climbs', () => {
  it('rises seven metres in fifty-six, in three spans over two piers; between the piers nothing may hang under the deck', () => {
    expect(canal.rev).toBe(2);
    const deck = canal.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(28);
    deck.forEach((m) => expect((m.y2 - m.y1) / (m.x2 - m.x1)).toBeCloseTo(1 / 8, 9));
    expect(deck.some((m) => !Number.isInteger(m.y1))).toBe(true);
    expect(CANAL.piers).toEqual([16, 40]);
    expect(canalRoad(CANAL.length)).toBe(CANAL.rise);
    // The street climbs to the quay at the slope of the bridge: the foot of the ramp is on the ground, eight metres before the canal.
    const course = canal.course!;
    const foot = course.findIndex(([x]) => x === 0) - 1;
    expect((course[foot + 1][1] - course[foot][1]) / (course[foot + 1][0] - course[foot][0])).toBeCloseTo(1 / 8, 9);
    // Six places to hang a cable from, and no anchor under the road anywhere.
    expect(CANAL_HOLDS.length).toBe(6);
    for (const a of canal.anchors) expect(a.y).toBeGreaterThanOrEqual(canalRoad(a.x));
    // The channel of the barges: from pier to pier, from the bed to less than a metre under the lowest joint of the span.
    const [zone] = canal.noBuild!;
    expect(zone.x1).toBeGreaterThan(CANAL.piers[0]);
    expect(zone.x2).toBeLessThan(CANAL.piers[1]);
    expect(zone.x2 - zone.x1).toBeGreaterThan(20);
    expect(canalRoad(CANAL.piers[0] + 2) - zone.y2).toBeLessThan(1);
    expect(zone.y2 - canal.water!.level).toBeGreaterThan(3.5);
  });

  it('carries the bus straight down, while its tyres push the road back with its weight times the slope', () => {
    const world = new World({ ...canal, vehicles: [canal.vehicles[0]] }, canal.solution);
    const carried = () => {
      let up = 0;
      let along = 0;
      for (let i = 0; i < world.nNodes; i++) {
        if (!world.fixed[i]) continue;
        up += world.ry[i];
        along += world.rx[i];
      }
      return { up, along };
    };
    const bus = world.vehicles[0];
    const R = bus.spec.wheelRadius;
    world.advance(1.2);
    const empty = carried();
    let along = 0;
    let borne = 0;
    let grip = 0;
    let looks = 0;
    while (world.status === 'running' && world.time < 40) {
      world.advance(0.05);
      // Wholly on the bridge, at its cruising speed.
      if (bus.x < 6 || bus.x > 50) continue;
      const now = carried();
      along += now.along - empty.along;
      borne += now.up - empty.up;
      // What the engine gives: each wheel is driven in proportion to its lag behind the speed asked of it.
      const asked = Math.min(bus.cruise, bus.speedLimit) / R;
      for (let i = 0; i < bus.n; i++) grip += (bus.motorGain * (asked + bus.dir * bus.wOmega[i])) / R;
      looks++;
    }
    expect(world.status).toBe('success');
    expect(looks).toBeGreaterThan(100);
    const weight = vehicleMass(bus.spec) * GRAVITY;
    const slope = Math.atan2(CANAL.rise, CANAL.length);
    // A weight stays vertical, slope or no slope: towers, posts, piers and quays carry all of it together, and nothing along the bridge.
    expect(borne / looks / weight).toBeGreaterThan(0.98);
    expect(borne / looks / weight).toBeLessThan(1.02);
    expect(Math.abs(along / looks) / weight).toBeLessThan(0.005);
    // But seen from the road, part of it runs along the deck, and only the grip of the tyres holds it:
    // the weight times the sine of the slope, a tonne and a half here, for as long as the bus climbs.
    expect(grip / looks / (weight * Math.sin(slope))).toBeGreaterThan(0.95);
    expect(grip / looks / (weight * Math.sin(slope))).toBeLessThan(1.1);
    expect((weight * Math.sin(slope)) / GRAVITY).toBeGreaterThan(1500);
    expect((weight * Math.sin(slope)) / GRAVITY).toBeLessThan(1700);
  });

  it('offers each joint a cable from the hold that reaches it most steeply: from nearly upright next to a tower to 28° in the middle of the great span', () => {
    for (const x of joints) {
      const reach = canalReach(x);
      expect(reach.length).toBeGreaterThan(0);
      for (const c of reach) expect(c.length).toBeLessThanOrEqual(14.01);
    }
    expect(canalReach(14)[0].degrees).toBeGreaterThan(75);
    expect(canalReach(28)[0].degrees).toBeLessThan(29);
    expect(canalReach(28)[0].length).toBeGreaterThan(13.5);
    // The bridge climbs towards the head of the first tower: on that side its cables lie flatter than on the other, joint for joint.
    for (const d of [6, 8, 10]) expect(canalReach(16 + d)[0].degrees).toBeLessThan(canalReach(16 - d)[0].degrees - 5);
    // The seven joints whose cable is flatter than 45°, which the reference bridge holds twice.
    expect(canalFlat(45)).toEqual([6, 24, 26, 28, 30, 48, 50]);
    expect(canal.solution.members.filter((m) => m.mat === 'cable').length).toBe(joints.length + 7);
  });

  it('goes down under the bus as its cables stretch: 2 cm next to a tower, 10 cm in the middle of the great span, as E·A·sin²/L says', () => {
    const under = drops(canal, single);
    expect(under.get(14)!).toBeGreaterThan(0.015);
    expect(under.get(14)!).toBeLessThan(0.024);
    expect(under.get(28)!).toBeGreaterThan(0.09);
    expect(under.get(28)!).toBeLessThan(0.115);
    expect(under.get(28)! / under.get(14)!).toBeGreaterThan(4.5);
    // The softer the cable by the formula, the further the joint goes down: the three softest are the three that go down most.
    const byFormula = [...joints].sort((a, b) => stiffness(canalReach(a)[0]) - stiffness(canalReach(b)[0]));
    const byDrop = [...joints].sort((a, b) => under.get(b)! - under.get(a)!);
    expect(byFormula.slice(0, 3).sort()).toEqual([26, 28, 6].sort());
    expect(byDrop.slice(0, 3).sort()).toEqual([26, 28, 6].sort());
    // And the load a joint takes, drop times stiffness, is of the order of an axle of the bus (6.4 t) everywhere:
    // a stiff joint takes a little more than its share from its soft neighbours, never twice as much.
    const axle = (vehicleMass(VEHICLE_SPECS.bus) * GRAVITY) / 2;
    for (const x of joints) {
      const load = under.get(x)! * stiffness(canalReach(x)[0]);
      expect(load / axle, `joint ${x}`).toBeGreaterThan(0.6);
      expect(load / axle, `joint ${x}`).toBeLessThan(2);
    }
    // Under the van the same joints go down four times less.
    const van: LevelDef = { ...canal, vehicles: [{ type: 'van', x: -14, goalX: 69 }] };
    expect(drops(van, single).get(28)!).toBeLessThan(0.035);
  });

  it('breaks under the bus with one cable a joint: the deck folds in the middle of the great span, and no cable has broken before it; a van would cross', () => {
    const run = runDesign(canal, single, 80);
    expect(run.status).toBe('failed');
    const first = single.members[run.breaks[0].source];
    expect(run.breaks[0].mode).toBe('bending');
    expect(first.mat).toBe('road');
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(26);
    expect(Math.max(first.x1, first.x2)).toBeLessThanOrEqual(32);
    const van: LevelDef = { ...canal, vehicles: [{ type: 'van', x: -14, goalX: 69 }, { type: 'car', x: -24, goalX: 62 }] };
    const light = runDesign(van, single, 80);
    expect(light.status).toBe('success');
    expect(light.breaks.length).toBe(0);
    expect(light.peakUtil).toBeLessThan(0.35);
  });

  it('holds with a second cable where the first lies flat: the joint of the middle goes down half as far', () => {
    const run = runDesign(canal, canal.solution, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeGreaterThan(0.78);
    expect(run.peakUtil).toBeLessThan(0.9);
    // No cable works at more than 55 % of its strength: it was never a matter of strength.
    const cables = canal.solution.members.map((m, i) => (m.mat === 'cable' ? run.peaks[i] : 0));
    expect(Math.max(...cables)).toBeLessThan(0.55);
    const held = drops(canal, canal.solution);
    expect(held.get(28)!).toBeLessThan(0.05);
    expect(held.get(28)! / drops(canal, single).get(28)!).toBeLessThan(0.5);
    expect(held.get(6)!).toBeLessThan(0.03);
  });

  it('has a budget that does not pay for two cables everywhere, and a third star for doubling the four softest joints only', () => {
    const everywhere = canalBridge(joints.filter((x) => canalReach(x).length > 1));
    expect(runDesign(canal, everywhere, 80).status).toBe('success');
    expect(designCost(everywhere)).toBeGreaterThan(canal.budget);
    // Nor does the site deliver them: thirty-two cables, one for each joint and seven more. The reference bridge uses them all.
    expect(canal.limits).toEqual({ cable: { pieces: 32 } });
    expect(allowances(canal.limits, canal.solution)[0]).toMatchObject({ pick: 'cable', metres: false, max: 32, used: 32, left: 0 });
    expect(everywhere.members.filter((m) => m.mat === 'cable').length).toBe(48);
    expect(designCost(canal.solution)).toBeLessThan(canal.budget);
    expect(designCost(canal.solution)).toBeGreaterThan(canal.expertBudget);
    // The four joints the formula gives as the softest: the four whose cable is both long and flat.
    const softest = [...joints].sort((a, b) => stiffness(canalReach(a)[0]) - stiffness(canalReach(b)[0])).slice(0, 4);
    expect(softest.sort((a, b) => a - b)).toEqual([6, 26, 28, 30]);
    const thrifty = canalBridge(softest);
    const run = runDesign(canal, thrifty, 80);
    expect(run.status).toBe('success');
    expect(run.breaks.length).toBe(0);
    expect(run.peakUtil).toBeLessThan(0.9);
    expect(canal.expertBudget / designCost(thrifty)).toBeGreaterThan(1.05);
    expect(canal.expertBudget / designCost(thrifty)).toBeLessThan(1.08);
  });
});
