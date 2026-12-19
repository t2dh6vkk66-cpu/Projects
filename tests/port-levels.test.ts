import { describe, expect, it, vi } from 'vitest';
import { finishBackX, finishX } from '../src/data/level-types';
import { LESSONS } from '../src/data/lessons';
import { PORT, PORT_LEVELS } from '../src/data/levels-port';
import { LEVELS, WORLDS } from '../src/data/levels';
import { BOAT_SPECS } from '../src/sim/boats';
import { designCost } from '../src/sim/design';
import { PISTON_PUSH, strokeOf, travelTime } from '../src/sim/fittings';
import { Terrain } from '../src/sim/terrain';
import type { Design, DesignMember, SimEvent } from '../src/sim/types';
import { GRAVITY, SETTLE_TIME, World } from '../src/sim/world';

// Whole levels run from start to finish, several times over: seconds of computing on a busy machine.
vi.setConfig({ testTimeout: 120000 });

const byId = (id: string) => PORT_LEVELS.find((l) => l.id === id)!;
const clone = (d: Design): Design => JSON.parse(JSON.stringify(d)) as Design;

/** Runs a level's reference bridge to the end, and returns the world and everything that happened in it. */
function story(id: string, design?: Design): { world: World; events: SimEvent[] } {
  const level = byId(id);
  const world = new World(level, design ?? level.solution);
  const events: SimEvent[] = [];
  while (world.status === 'running' && world.time < 120) {
    world.step();
    if (world.events.length) {
      for (const e of world.events) if (e.type !== 'impact') events.push(e);
      world.events.length = 0;
    }
  }
  return { world, events };
}

describe('the harbour', () => {
  it('is a world of its own, after the challenges, with a notebook page for each level', () => {
    expect(WORLDS[WORLDS.length - 1]).toBe(PORT);
    expect(PORT.id).toBe(8);
    const mine = LEVELS.filter((l) => l.world === PORT.id);
    expect(mine).toEqual(PORT_LEVELS);
    expect(LEVELS.slice(-mine.length)).toEqual(mine);
    for (const level of mine) {
      expect(level.theme === 'port' || level.theme === 'portdusk', level.id).toBe(true);
      expect(LESSONS.some((l) => l.id === level.lesson), level.id).toBe(true);
    }
    // The pages of the harbour follow the page on the way down to the lake, in the order of its levels.
    const at = LESSONS.findIndex((l) => l.id === 'descente');
    const pages = [...new Set(mine.map((l) => l.lesson))];
    pages.forEach((id, i) => expect(LESSONS[at + 1 + i].id).toBe(id));
  });

  for (const level of PORT_LEVELS) {
    describe(level.id, () => {
      const terrain = new Terrain(level.terrain);
      const water = level.water!;

      it('is a long site with relief, that mixes what moves with what does not', () => {
        const xs = level.anchors.map((a) => a.x);
        const long = Math.max(...xs) - Math.min(...xs);
        expect(long).toBeGreaterThanOrEqual(50);
        expect(level.view.maxX - level.view.minX).toBeGreaterThanOrEqual(60);
        expect(level.view.maxX - level.view.minX).toBeLessThanOrEqual(150);
        const heights = level.course!.map(([, y]) => y);
        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThanOrEqual(3);
        // Pieces of deck inside a stretch that moves, and pieces outside every one of them.
        const movers = level.movers!;
        const moving = (m: DesignMember) => movers.some((z) => Math.min(m.x1, m.x2) >= z.x1 - 1e-6 && Math.max(m.x1, m.x2) <= z.x2 + 1e-6);
        const deck = level.solution.members.filter((m) => m.mat === 'road');
        expect(deck.some(moving)).toBe(true);
        expect(deck.some((m) => !moving(m))).toBe(true);
        expect(level.solution.members.some((m) => m.mat === 'piston')).toBe(true);
      });

      it('gives every boat water to float in, a lane inside the view, and room to be seen coming', () => {
        expect(level.boats!.length).toBeGreaterThan(0);
        for (const b of level.boats!) {
          const spec = BOAT_SPECS[b.type];
          const half = spec.beam / 2;
          for (const x of [b.x - half, b.x, b.x + half]) {
            // Half a metre of water under its keel, trough of the waves included, across its whole beam.
            expect(terrain.groundY(x), `${b.type} at ${x}`).toBeLessThan(water.level - (water.waveAmp ?? 0) - spec.draught - 0.5);
          }
          expect(b.x - half - 3).toBeGreaterThan(level.view.minX);
          expect(b.x + half + 3).toBeLessThan(level.view.maxX);
          // Its mast inside the picture, and under the bar at the top of the screen.
          expect(water.level + spec.height).toBeLessThan(level.view.maxY - 1);
          // A boat that comes is seen coming for six seconds at least, and from thirty metres off.
          if ((b.dir ?? 1) === 1) {
            expect(b.time + SETTLE_TIME).toBeGreaterThanOrEqual(6);
            expect((b.speed ?? spec.speed) * (b.time + SETTLE_TIME)).toBeGreaterThanOrEqual(30);
          }
        }
      });

      it('gives its orders far enough apart for the reference bridge to carry each out before the next', () => {
        const stages = level.stages!;
        expect(stages.length).toBeGreaterThanOrEqual(2);
        const movers = level.movers!;
        movers.forEach((zone, k) => {
          const mine = stages.filter((s) => s.bridge === undefined || s.bridge === k);
          expect(mine.length, `bridge ${k}`).toBeGreaterThanOrEqual(2);
          // Open first, closed last, turn and turn about.
          mine.forEach((s, i) => expect(s.open).toBe(i % 2 === 0));
          let stroke = 0;
          for (const m of level.solution.members) {
            const mid = 0.5 * (m.x1 + m.x2);
            if (m.mat === 'piston' && mid >= zone.x1 && mid <= zone.x2) stroke = Math.max(stroke, Math.abs(strokeOf(m)));
          }
          expect(stroke, `bridge ${k} has a piston`).toBeGreaterThan(0);
          for (let i = 1; i < mine.length; i++) expect(mine[i].time - mine[i - 1].time).toBeGreaterThan(travelTime(stroke, mine[i - 1].open) + 0.5);
        });
      });

      it('has a flag for each way the road is driven, clear of the stretches that move', () => {
        const both = level.vehicles.some((v) => v.dir === -1) && level.vehicles.some((v) => v.dir !== -1);
        const flags = [finishX(level), ...(both ? [finishBackX(level)!] : [])];
        for (const x of flags) for (const z of level.movers!) expect(x < z.x1 - 1 || x > z.x2 + 1, `flag at ${x}`).toBe(true);
      });

      it('is won by its reference bridge, every boat through, nothing stalled, nothing strained past nine tenths', () => {
        const { world, events } = story(level.id);
        expect(world.status).toBe('success');
        expect(world.breaks).toHaveLength(0);
        expect(world.boats!.list.every((b) => b.state === 'through')).toBe(true);
        expect(events.some((e) => e.type === 'stall' || e.type === 'crash')).toBe(false);
        expect(world.peakUtil).toBeGreaterThanOrEqual(0.5);
        expect(world.peakUtil).toBeLessThanOrEqual(0.9);
        // Every bridge ends the test closed and locked.
        expect(world.hydraulics!.shut).toBe(true);
        // What it costs leaves the player a tenth to a fifth of the budget to spare.
        const cost = designCost(level.solution);
        expect(level.budget / cost).toBeGreaterThanOrEqual(1.08);
        expect(level.budget / cost).toBeLessThanOrEqual(1.2);
      });
    });
  }
});

describe('le-pont-levis: a piston, a lock, and the law of the lever', () => {
  const level = byId('le-pont-levis');
  const hinge = { x: 40, y: 0 };

  /** The leaf held a little open, with nothing on it: the world at rest, and what its piston carries. */
  function held(attach: number, stroke: number, unbreakable = false): { world: World; force: number; arm: number; moment: number; work: number; rise: number } {
    const d = clone(level.solution);
    const p = d.members.find((m) => m.mat === 'piston')!;
    p.x2 = attach;
    p.stroke = stroke;
    const world = new World({ ...level, vehicles: [], boats: undefined, stages: [{ time: 0, open: true }] }, d, { unbreakable });
    const pistons = world.hydraulics!;
    const height = () => {
      let sum = 0;
      for (let i = 0; i < world.nNodes; i++) if (!world.fixed[i] && world.x[i] > 39.9) sum += world.gmass[i] * GRAVITY * world.y[i];
      return sum;
    };
    world.advance(SETTLE_TIME - 0.01);
    const before = height();
    world.advance(travelTime(stroke, true) + 6);
    const m = pistons.pistons[0].member;
    // The leaf goes on swinging a little on its piston for a long while: what the piston carries is read over a few swings.
    let force = 0;
    const swings = Math.round(4 / world.dt);
    for (let i = 0; i < swings; i++) {
      world.step();
      force -= world.mForce[m] / swings;
    }
    // How far the line of the piston passes from the axis: its lever arm.
    const ex = world.x[world.mb[m]] - hinge.x;
    const ey = world.y[world.mb[m]] - hinge.y;
    const arm = Math.abs(ex * world.mUy[m] - ey * world.mUx[m]);
    let moment = 0;
    for (let i = 0; i < world.nNodes; i++) if (!world.fixed[i] && world.x[i] > 39.9) moment += world.gmass[i] * GRAVITY * (world.x[i] - hinge.x);
    return { world, force, arm, moment, work: pistons.work, rise: height() - before };
  }

  it('what the piston pushes with, times its lever arm, is the weight of the leaf times its own', () => {
    // A matter of statics: the leaf is held a fifth of the way up, and nothing is allowed to give way while it settles.
    const far = held(44, 0.8, true);
    const near = held(42, 0.5, true);
    for (const rig of [far, near]) {
      expect(rig.force * rig.arm).toBeGreaterThan(0.97 * rig.moment);
      expect(rig.force * rig.arm).toBeLessThan(1.03 * rig.moment);
    }
    // Attached 4 m from the axis instead of 2 m, its line passes 2.8 m from it instead of 1.8 m: it pushes that much less.
    expect(far.arm / near.arm).toBeGreaterThan(1.45);
    expect(far.arm / near.arm).toBeLessThan(1.7);
    expect(near.force / far.force).toBeGreaterThan(0.95 * (far.arm / near.arm));
    expect(near.force / far.force).toBeLessThan(1.05 * (far.arm / near.arm));
    // Both within what its pump can give at rest, the near one with much less to spare.
    expect(far.force).toBeLessThan(0.6 * PISTON_PUSH);
    expect(near.force).toBeGreaterThan(0.7 * PISTON_PUSH);
    expect(near.force).toBeLessThan(PISTON_PUSH);
  });

  it('nearer the axis it needs less stroke for the same lift, and is there sooner; the work is the same', () => {
    // The leaf turned by 56°: 2 m of stroke from 4 m out, 1.3 m from 2 m out. A matter of strokes and of work:
    // from 2 m out nothing is allowed to give way.
    const far = held(44, 2);
    const near = held(42, 1.3, true);
    const tip = (w: World) => w.y[w.nodeAt(54, 0, 1)];
    expect(tip(far.world)).toBeGreaterThan(11);
    expect(Math.abs(tip(far.world) - tip(near.world))).toBeLessThan(0.35);
    expect(travelTime(2, true) - travelTime(1.3, true)).toBeGreaterThan(1.2);
    expect(far.world.breaks).toHaveLength(0);
    for (const rig of [far, near]) {
      // What the piston gives is what the leaf gains in height, and a little more that its swinging wears away.
      expect(rig.work).toBeGreaterThan(0.98 * rig.rise);
      expect(rig.work).toBeLessThan(1.1 * rig.rise);
    }
    expect(Math.abs(far.work - near.work) / far.work).toBeLessThan(0.05);
    // The price of the short stroke: half as hard again, on a leaf drawn for the push from further out.
    // Once its lock has let go, the wooden strut next to the piston buckles.
    const real = held(42, 1.3);
    expect(real.world.breaks.length).toBeGreaterThan(0);
    expect(real.world.breaks[0].mode).toBe('buckling');
  });

  it('tells its story in order: the car across, the bridge open, the yacht through, the bridge shut, the van across', () => {
    const { world, events } = story(level.id);
    const at = (pick: (e: SimEvent) => boolean) => events.find(pick)!.t;
    const pistons = world.hydraulics!;
    const open = at((e) => e.type === 'stage' && e.open);
    const close = at((e) => e.type === 'stage' && !e.open);
    const freed = at((e) => e.type === 'lock' && !e.locked);
    const caught = at((e) => e.type === 'lock' && e.locked);
    const boat = world.boats!.list[0];
    const opened = pistons.log[0].done;
    expect(open).toBeCloseTo(SETTLE_TIME + 4.5, 2);
    expect(freed).toBeCloseTo(open, 2);
    // The car is off the leaf before it opens; the leaf is open before the bow, with half a second to spare.
    expect(at((e) => e.type === 'depart' && e.vehicle === 0)).toBeLessThan(open);
    expect(opened).toBeGreaterThan(open + 4);
    expect(opened).toBeLessThan(boat.enter - 0.5);
    // The stern is past before the order to close; the lock has caught before the van is on the leaf.
    expect(boat.leave).toBeLessThan(close);
    expect(caught).toBeGreaterThan(close);
    expect(caught).toBeLessThan(close + travelTime(2, false) + 0.05);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 1)).toBeGreaterThan(caught + 2);
    expect(world.endTime).toBeLessThan(30);
  });

  it('is what its briefing says: fourteen metres of water, and a mast more than eight metres above the road', () => {
    const zone = level.movers![0];
    expect(zone.x2 - zone.x1).toBe(14);
    const mast = level.water!.level + BOAT_SPECS.yacht.height;
    expect(mast).toBeGreaterThan(8);
    expect(mast).toBeLessThan(9);
    expect(level.brief).toContain('quatorze mètres');
    expect(level.brief).toContain('plus de huit mètres');
    expect(level.materials).toEqual(['road', 'wood', 'steel', 'piston']);
    expect(level.fittings).toEqual(['lock']);
  });
});
