import { describe, expect, it, vi } from 'vitest';
import { finishBackX, finishX } from '../src/data/level-types';
import { LESSONS } from '../src/data/lessons';
import { PORT, PORT_LEVELS } from '../src/data/levels-port';
import { LEVELS, WORLDS } from '../src/data/levels';
import { Port } from '../src/game/port';
import { BOAT_SPECS } from '../src/sim/boats';
import { designCost } from '../src/sim/design';
import { Blueprint } from '../src/sim/design';
import { LOCK_TIME, PISTON_PUSH, WINCH_LEAST, WINCH_PULL, actuatorOf, defaultStroke, fullPace, strokeOf, travelTime, travelTimeAt } from '../src/sim/fittings';
import { moverOf } from '../src/sim/hydraulics';
import { Terrain } from '../src/sim/terrain';
import type { Counterweight, Design, DesignMember, SimEvent } from '../src/sim/types';
import { GRAVITY, SETTLE_TIME, World } from '../src/sim/world';
import { portFailure } from '../src/ui/port-text';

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
  it('is a world of its own, with a notebook page for each level', () => {
    // It takes its number from its place in the campaign, and its levels follow one another there.
    expect(WORLDS[PORT.id - 1]).toBe(PORT);
    const mine = LEVELS.filter((l) => l.world === PORT.id);
    expect(mine).toEqual(PORT_LEVELS);
    const first = LEVELS.indexOf(mine[0]);
    expect(LEVELS.slice(first, first + mine.length)).toEqual(mine);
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
        if (level.course) {
          const heights = level.course.map(([, y]) => y);
          expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThanOrEqual(3);
        } else {
          // A site with a level road is one that is built upwards: its reference stands ten metres and more above its quays.
          const quay = Math.max(...level.anchors.map((a) => a.y));
          expect(Math.max(...level.solution.members.flatMap((m) => [m.y1, m.y2])) - quay).toBeGreaterThanOrEqual(10);
        }
        // Pieces of deck inside a stretch that moves; and outside every one of them, more deck, or the towers that a span is hauled up.
        const movers = level.movers!;
        const moving = (m: DesignMember) => movers.some((z) => Math.min(m.x1, m.x2) >= z.x1 - 1e-6 && Math.max(m.x1, m.x2) <= z.x2 + 1e-6);
        const deck = level.solution.members.filter((m) => m.mat === 'road');
        expect(deck.some(moving)).toBe(true);
        const beside = level.solution.members.filter((m) => !actuatorOf(m.mat) && !moving(m));
        expect(deck.some((m) => !moving(m)) || beside.length >= 30).toBe(true);
        expect(level.solution.members.some((m) => actuatorOf(m.mat))).toBe(true);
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
        movers.forEach((_, k) => {
          const mine = stages.filter((s) => s.bridge === undefined || s.bridge === k);
          expect(mine.length, `bridge ${k}`).toBeGreaterThanOrEqual(2);
          // Open first, closed last, turn and turn about.
          mine.forEach((s, i) => expect(s.open).toBe(i % 2 === 0));
          // A piston, or a winch, belongs to the nearest stretch that moves, as the engine has it: its machinery may stand beside it.
          const drive = level.solution.members.filter((m) => strokeOf(m) !== 0 && moverOf(movers, 0.5 * (m.x1 + m.x2)) === k);
          expect(drive.length, `bridge ${k} has something to move it`).toBeGreaterThan(0);
          for (let i = 1; i < mine.length; i++) expect(mine[i].time - mine[i - 1].time).toBeGreaterThan(travelTimeAt(fullPace(drive), mine[i - 1].open) + 0.5);
        });
      });

      it('has a flag for each way the road is driven, clear of the stretches that move', () => {
        const both = level.vehicles.some((v) => v.dir === -1) && level.vehicles.some((v) => v.dir !== -1);
        const flags = [finishX(level), ...(both ? [finishBackX(level)!] : [])];
        for (const x of flags) for (const z of level.movers!) expect(x < z.x1 - 1 || x > z.x2 + 1, `flag at ${x}`).toBe(true);
      });

      it('has a plan that finds nothing to object to in its reference bridge, and shows it open clear of every boat', () => {
        const port = new Port(level);
        port.setDesign(level.solution);
        for (let i = 0; i < 40000 && !port.settled; i++) port.think(50, 1 / 60);
        expect(port.settled).toBe(true);
        const plan = port.plan.value;
        expect(plan.movers.filter((m) => m.jam)).toHaveLength(0);
        expect(plan.boats.filter((b) => b.clash).map((b) => b.type)).toEqual([]);
        expect(plan.vehicles.filter((v) => v.on.some((w) => w.clash)).map((v) => v.type)).toEqual([]);
        // Each vehicle comes onto a bridge at least a fifth of a second after the plan has it shut.
        plan.vehicles.forEach((v) => {
          for (const w of v.on) {
            const mover = plan.movers[w.mover];
            for (const s of mover.spans) if (s.to === 0 && s.t1 <= w.t0 + 1e-6) expect(w.t0 - s.t1, `${v.type} on bridge ${w.mover}`).toBeGreaterThanOrEqual(0.2);
          }
        });
        expect(port.openGaps).not.toBeNull();
        for (const g of port.openGaps!) expect(g.gap).toBeGreaterThan(0.2);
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

describe('le-contrepoids: a leaf too heavy for its piston, and the weight that balances it', () => {
  const level = byId('le-contrepoids');
  const axis = { x: 30, y: 1 };
  const hung = (weights: Counterweight[]): Design => ({ ...clone(level.solution), weights: weights.length ? weights : undefined });

  /** The bridge closed, with nothing on it: how hard the weight of what turns about the axis tries to shut it, N·m, and the lever arm of its piston, m. */
  function statics(d: Design): { moment: number; arm: number } {
    const world = new World({ ...level, vehicles: [], boats: undefined, stages: undefined }, d);
    const zone = level.movers![0];
    let moment = 0;
    for (let i = 0; i < world.nNodes; i++) {
      if (!world.fixed[i] && world.x[i] > zone.x1 - 0.1 && world.x[i] < zone.x2 + 0.1) moment += world.gmass[i] * GRAVITY * (world.x[i] - axis.x);
    }
    const p = d.members.find((m) => m.mat === 'piston')!;
    const along = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
    const arm = Math.abs((p.x2 - p.x1) * (axis.y - p.y1) - (p.y2 - p.y1) * (axis.x - p.x1)) / along;
    return { moment, arm };
  }

  /** The level's own orders given to the bridge with no boat and no vehicle about: what its piston made of them. */
  function manoeuvre(d: Design): { world: World; peak: number; stalled: boolean; opened: number; shut: boolean } {
    const world = new World({ ...level, vehicles: [], boats: undefined }, d);
    const pistons = world.hydraulics!;
    const end = SETTLE_TIME + level.stages![1].time + 14;
    while (world.time < end) world.step();
    const p = pistons.pistons[0];
    return { world, peak: world.mPeak[p.member], stalled: p.stalledAt >= 0, opened: pistons.log[0].done, shut: pistons.shut };
  }

  it('is what its briefing says: eighteen metres of water, a leaf of twenty, a mast more than five metres above the road', () => {
    const terrain = new Terrain(level.terrain);
    const wet = (x: number) => terrain.groundY(x) < level.water!.level;
    expect(wet(32.1) && wet(49.9)).toBe(true);
    expect(wet(31.9) || wet(50.1)).toBe(false);
    expect(level.anchors.some((a) => a.x === axis.x && a.y === axis.y)).toBe(true);
    expect(level.anchors.some((a) => a.x === 50 && a.y === axis.y)).toBe(true);
    const mast = level.water!.level + BOAT_SPECS.coaster.height - axis.y;
    expect(mast).toBeGreaterThan(5);
    expect(mast).toBeLessThan(6);
    expect(level.brief).toContain('dix-huit mètres');
    expect(level.brief).toContain('vingt mètres');
    expect(level.brief).toContain('plus de cinq mètres');
    expect(level.brief).toContain(`${PISTON_PUSH / 1000} kN`);
    expect(level.fittings).toEqual(['weight', 'lock']);
    // The pit behind the axis is dry, and deep enough for the tail of the reference bridge and what hangs on it.
    expect(terrain.groundY(27)).toBeGreaterThan(level.water!.level + 0.5);
    expect(terrain.groundY(27)).toBeLessThan(axis.y - 6);
  });

  it('has a leaf that its piston alone cannot lift: it stalls, and the coaster finds the bridge shut', () => {
    const bare = hung([]);
    const { moment, arm } = statics(bare);
    // Over four hundred kilonewton-metres to hold up, on a lever arm of a little more than four metres: more than its pump can give.
    expect(moment).toBeGreaterThan(400e3);
    expect(arm).toBeGreaterThan(4.2);
    expect(arm).toBeLessThan(4.3);
    expect(moment / arm).toBeGreaterThan(1.05 * PISTON_PUSH);
    const { world, events } = story(level.id, bare);
    expect(world.status).toBe('failed');
    expect(world.failReason).toBe('boat');
    const stall = events.find((e) => e.type === 'stall')!;
    expect(stall.t).toBeLessThan(world.boats!.list[0].enter);
    expect(world.hydraulics!.pistons[0].u).toBeLessThan(0.05);
    expect(world.breaks).toHaveLength(0);
  });

  it('is balanced by seven tonnes hung four metres behind the axis: the piston then has little left to hold, and opens the bridge on time', () => {
    const bare = statics(hung([]));
    const balanced = statics(level.solution);
    // A weight takes off the leaf its own weight times its distance to the axis, and nothing else.
    expect(bare.moment - balanced.moment).toBeCloseTo(7000 * GRAVITY * 4, 3);
    expect(balanced.moment / balanced.arm).toBeGreaterThan(0);
    expect(balanced.moment / balanced.arm).toBeLessThan(0.5 * PISTON_PUSH);
    const run = manoeuvre(level.solution);
    expect(run.stalled).toBe(false);
    expect(run.world.breaks).toHaveLength(0);
    expect(run.shut).toBe(true);
    // What is left for the piston is to set twelve tonnes moving, and to stop them.
    expect(run.peak).toBeGreaterThan(0.4);
    expect(run.peak).toBeLessThan(0.75);
    const order = SETTLE_TIME + level.stages![0].time;
    expect(run.opened - order).toBeGreaterThan(LOCK_TIME + travelTime(2.4, true) - 0.05);
    expect(run.opened - order).toBeLessThan(LOCK_TIME + travelTime(2.4, true) + 0.2);
  });

  it('counts a weight by its distance to the axis: seven tonnes at two metres do what three and a half do at four, and leave the piston at its limit', () => {
    const near = statics(hung([{ x: 28, y: 1, mass: 7000 }]));
    const half = statics(hung([{ x: 26, y: 1, mass: 3500 }]));
    expect(near.moment).toBeCloseTo(half.moment, 3);
    for (const weights of [[{ x: 28, y: 1, mass: 7000 }], [{ x: 26, y: 1, mass: 3500 }]]) {
      const run = manoeuvre(hung(weights));
      expect(run.world.breaks).toHaveLength(0);
      expect(run.peak).toBeGreaterThan(0.95);
    }
  });

  it('is run away with by too much of it, and told so', () => {
    const d = hung([
      { x: 26, y: 1, mass: 8000 },
      { x: 25, y: 3, mass: 8000 },
    ]);
    expect(statics(d).moment).toBeLessThan(-100e3);
    const port = new Port(level);
    port.setDesign(d);
    const { world } = story(level.id, d);
    expect(world.status).toBe('failed');
    expect(world.breaks.length).toBeGreaterThan(0);
    const verdict = port.verdict(world, d.members)!;
    expect(verdict).toMatchObject({ kind: 'manoeuvre', cause: 'overweight', during: 'opening' });
    const said = portFailure(verdict, level, world.failReason!);
    expect(said.why).toContain('contrepoids');
    expect(said.tip).toContain('Allège');
  });

  it('answers the bridge of the first level, a leaf from the axis and a piston, with what it lacks', () => {
    // A little fixed bridge over the pit, a leaf of steel from the axis to the far pier, a piston, a lock; the way down as the reference has it.
    const b = new Blueprint(level.anchors);
    b.road(24, 1, 30, 1).steel([24, 1], [25, 3], [26, 1], [27, 3], [28, 1], [29, 3], [30, 1]).steel([25, 3], [27, 3], [29, 3]);
    b.road(30, 1, 50, 1);
    for (let x = 30; x < 50; x += 2) b.steel([x, 1], [x + 1, 3], [x + 2, 1]);
    for (let x = 31; x < 49; x += 2) b.steel([x, 3], [x + 2, 3]);
    b.piston(32, -3, 36, 1, 2.4).lock(50, 1);
    const d = b.build();
    d.members.push(...level.solution.members.filter((m) => Math.min(m.x1, m.x2) >= 54));
    const port = new Port(level);
    port.setDesign(d);
    const { world } = story(level.id, d);
    expect(world.status).toBe('failed');
    // The lorry is across: the fixed bridge and the leaf carry it. It is the opening that fails.
    expect(world.vehicles[0].state).toBe('arrived');
    expect(world.breaks).toHaveLength(0);
    const verdict = port.verdict(world, d.members)!;
    expect(verdict).toMatchObject({ kind: 'crash', boat: 'coaster', bridge: 'opening', cause: 'stall' });
    expect(portFailure(verdict, level, world.failReason!).tip).toContain('contrepoids de l’autre côté de l’axe');
  });

  it('tells its story in order: the lorry across, the bridge open, the coaster through, the bridge shut, the car across', () => {
    const { world, events } = story(level.id);
    const at = (pick: (e: SimEvent) => boolean) => events.find(pick)!.t;
    const pistons = world.hydraulics!;
    const open = at((e) => e.type === 'stage' && e.open);
    const close = at((e) => e.type === 'stage' && !e.open);
    const boat = world.boats!.list[0];
    expect(pistons.log[0].done).toBeGreaterThan(open + 6);
    expect(pistons.log[0].done).toBeLessThan(boat.enter - 0.3);
    expect(boat.leave).toBeLessThan(close);
    expect(pistons.log[1].done).toBeGreaterThan(close + 6);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 0)).toBeLessThan(boat.enter);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 1)).toBeGreaterThan(pistons.log[1].done);
    expect(world.endTime).toBeLessThan(45);
  });
});

describe('les-deux-volees: a channel too wide for one leaf, and two leaves that meet', () => {
  const level = byId('les-deux-volees');
  const side = (x: number): number => 80 - x;
  const stays = (m: DesignMember) => m.mat === 'cable' && (m.x2 === 34 || m.x2 === 46);

  /** The two banks and their hung decks as the reference has them, and whatever `leaves` draws across the channel. */
  function across(leaves: (b: Blueprint) => void): Design {
    const b = new Blueprint(level.anchors);
    for (const at of [(x: number) => x, side]) {
      b.road(at(10), 2, at(20), 2);
      for (const x of [12, 14, 16, 18]) b.cable([at(23), 10], [at(x), 2]);
    }
    leaves(b);
    return b.build();
  }
  /** One leaf from the left pier, `length` metres long, with a truss of `mat` 2 m deep above it. */
  const leaf = (b: Blueprint, length: number, mat: 'wood' | 'steel') => {
    b.road(26, 2, 26 + length, 2);
    for (let x = 26; x < 26 + length; x += 2) b.add(mat, x, 2, x + 1, 4).add(mat, x + 1, 4, x + 2, 2);
    for (let x = 27; x < 25 + length; x += 2) b.add(mat, x, 4, x + 2, 4);
  };
  /** How hard the weight of what hangs over the channel from the left pier tries to shut it, N·m. */
  function moment(d: Design, upTo: number): number {
    const world = new World({ ...level, vehicles: [], boats: undefined, stages: undefined }, d);
    let sum = 0;
    for (let i = 0; i < world.nNodes; i++) {
      // The far side of a lock sits on the very joint of the near one: it belongs to the other leaf.
      if (!world.fixed[i] && world.x[i] > 26.1 && world.x[i] < upTo + 0.1 && !(world.x[i] > upTo - 0.1 && i === world.nodeAt(upTo, 2, 1))) sum += world.gmass[i] * GRAVITY * (world.x[i] - 26);
    }
    return sum;
  }
  function told(d: Design): { world: World; verdict: ReturnType<Port['verdict']>; words: string } {
    const port = new Port(level);
    port.setDesign(d);
    const { world } = story(level.id, d);
    const verdict = port.verdict(world, d.members);
    const said = verdict ? portFailure(verdict, level, world.failReason!) : null;
    return { world, verdict, words: said ? [said.title, said.text, said.why, said.tip].join(' ') : '' };
  }

  it('is what its briefing says: twenty-eight metres of water, masts fourteen metres above the road, sails nearly eleven metres wide', () => {
    const zone = level.movers![0];
    expect(zone.x2 - zone.x1).toBe(28);
    expect(level.axis).toBe(40);
    expect(level.boats![0]).toMatchObject({ type: 'tallship', x: 40 });
    const ship = BOAT_SPECS.tallship;
    expect(level.water!.level + ship.height - 2).toBe(14);
    const widest = Math.max(...ship.shape.flatMap((piece) => piece.filter((_, i) => i % 2 === 0)));
    expect(2 * widest).toBeGreaterThan(10.5);
    expect(2 * widest).toBeLessThan(11);
    expect(level.brief).toContain('vingt-huit mètres');
    expect(level.brief).toContain('quatorze mètres');
    expect(level.brief).toContain('près de onze');
    // A tower on each pier, and an anchor at its top within a cable's reach of the decks.
    for (const x of [23, side(23)]) expect(level.anchors.some((a) => a.x === x && a.y === 10)).toBe(true);
    expect(level.materials).toContain('cable');
    expect(level.fittings).toEqual(['lock']);
  });

  it('has leaves half as long as the channel, each four times easier to lift than one leaf across it', () => {
    // The same deck and the same truss, fourteen metres long and twenty-eight, with nothing else on them.
    const half = moment(
      across((b) => leaf(b, 14, 'wood')),
      40,
    );
    const whole = moment(
      across((b) => {
        leaf(b, 28, 'wood');
        b.lock(54, 2);
      }),
      54,
    );
    expect(whole / half).toBeGreaterThan(3.8);
    expect(whole / half).toBeLessThan(4.2);
    // Its piston pushes 2.8 m from the axis: half a leaf is well within what it can give, a whole one well beyond.
    const arm = 4 / Math.hypot(4, 4) / (1 / 4);
    expect(arm).toBeCloseTo(2.83, 2);
    expect(half / arm).toBeLessThan(0.6 * PISTON_PUSH);
    expect(whole / arm).toBeGreaterThan(1.5 * PISTON_PUSH);
  });

  it('answers one leaf across the whole channel: of wood it breaks under the van, of steel it tears itself off its axis when its lock lets go', () => {
    const wood = told(
      across((b) => {
        leaf(b, 28, 'wood');
        b.piston(26, -2, 30, 2, 2).lock(54, 2);
      }),
    );
    expect(wood.world.status).toBe('failed');
    expect(wood.world.breaks[0].t).toBeLessThan(SETTLE_TIME + level.stages![0].time);
    expect(wood.verdict).toBeNull();
    const steel = told(
      across((b) => {
        leaf(b, 28, 'steel');
        b.piston(26, -2, 30, 2, 2).lock(54, 2);
      }),
    );
    expect(steel.world.vehicles[0].state).toBe('arrived');
    expect(steel.verdict).toMatchObject({ kind: 'manoeuvre', cause: 'lift', during: 'opening' });
    expect(steel.words).toContain('porte-à-faux');
  });

  it('needs the lock where the leaves meet: without it they are one deck held at both piers, and it is told so', () => {
    const d = clone(level.solution);
    delete d.locks;
    const joined = told(d);
    expect(joined.verdict).toMatchObject({ kind: 'manoeuvre', cause: 'held' });
    expect(joined.words).toContain('Pose un verrou');
  });

  it('has stays that carry the leaves while the bridge is shut and hang slack once it lifts; without them the leaves break at the root under the van', () => {
    const world = new World({ ...level, vehicles: [], boats: undefined }, level.solution);
    const stay = level.solution.members.findIndex(stays);
    const member = () => {
      for (let m = 0; m < world.nMembers; m++) if (world.mSource[m] === stay) return m;
      return -1;
    };
    world.advance(SETTLE_TIME + 2);
    const shut = world.mForce[member()];
    expect(shut).toBeGreaterThan(2e3);
    world.advance(level.stages![0].time + 6);
    expect(world.hydraulics!.pistons[0].u).toBeGreaterThan(0.5);
    expect(world.mForce[member()]).toBeLessThan(1);
    const bare = clone(level.solution);
    bare.members = bare.members.filter((m) => !stays(m));
    const { world: broken } = story(level.id, bare);
    expect(broken.status).toBe('failed');
    expect(broken.breaks[0].mode).toBe('tension');
    expect(bare.members[broken.breaks[0].source].mat).toBe('wood');
    // The van was on the leaves, and the bridge still shut.
    expect(broken.breaks[0].t).toBeLessThan(SETTLE_TIME + level.stages![0].time);
    expect(Math.abs(broken.vehicles[0].x - 40)).toBeLessThan(14);
  });

  it('has to open wide for the yards: with the stroke a piston is drawn with, the sails find the leaves in their way', () => {
    const d = clone(level.solution);
    for (const m of d.members) if (m.mat === 'piston') m.stroke = 1.4;
    const narrow = told(d);
    expect(narrow.verdict).toMatchObject({ kind: 'crash', boat: 'tallship', bridge: 'open', cause: null });
    expect(narrow.words).toContain('plus de course');
  });

  it('tells its story in order: the van across, the leaves up, the three-master through, the leaves down and locked, the car across', () => {
    const { world, events } = story(level.id);
    const at = (pick: (e: SimEvent) => boolean) => events.find(pick)!.t;
    const pistons = world.hydraulics!;
    const open = at((e) => e.type === 'stage' && e.open);
    const close = at((e) => e.type === 'stage' && !e.open);
    const boat = world.boats!.list[0];
    expect(pistons.pistons).toHaveLength(2);
    expect(pistons.log[0].done).toBeGreaterThan(open + 6);
    expect(pistons.log[0].done).toBeLessThan(boat.enter - 0.3);
    expect(boat.leave).toBeLessThan(close);
    expect(pistons.log[1].done).toBeGreaterThan(close + 5);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 0)).toBeLessThan(boat.enter);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 1)).toBeGreaterThan(pistons.log[1].done);
    expect(world.endTime).toBeLessThan(45);
  });
});

describe('le-pont-levant: a span hung from two balance beams, lifted whole', () => {
  const level = byId('le-pont-levant');
  const each = (d: Design, change: (m: DesignMember) => void): Design => {
    d.members.forEach(change);
    return d;
  };
  const strokes = (stroke: number): Design =>
    each(clone(level.solution), (m) => {
      if (m.mat === 'piston') m.stroke = stroke;
    });
  function told(d: Design): { world: World; verdict: ReturnType<Port['verdict']>; words: string } {
    const port = new Port(level);
    port.setDesign(d);
    const { world } = story(level.id, d);
    const verdict = port.verdict(world, d.members);
    const said = verdict ? portFailure(verdict, level, world.failReason!) : null;
    return { world, verdict, words: said ? [said.title, said.text, said.why, said.tip].join(' ') : '' };
  }
  /** The span lifted by the level's own orders with nobody about: how high, how level, how hard on the pistons. */
  function lifted(d: Design): { world: World; rise: number; tilt: number; sway: number; peak: number; stalled: boolean } {
    const world = new World({ ...level, vehicles: [], boats: undefined }, d);
    const pistons = world.hydraulics!;
    const [left, mid, right] = [world.nodeAt(22, 0), world.nodeAt(28, 0), world.nodeAt(36, 0)];
    world.advance(SETTLE_TIME + level.stages![0].time + LOCK_TIME + travelTime(2.3, true) + 1.5);
    const x = world.x[mid];
    const rise = 0.5 * (world.y[left] + world.y[right]);
    return {
      world,
      rise,
      tilt: Math.abs(world.y[left] - world.y[right]),
      sway: Math.abs(x - 28),
      peak: Math.max(...pistons.pistons.map((p) => world.mPeak[p.member])),
      stalled: pistons.pistons.some((p) => p.stalledAt >= 0),
    };
  }

  it('is what its briefing says: eighteen metres of water, a mast six metres above the road, pistons that change by two or three metres', () => {
    const zone = level.movers![0];
    expect(level.anchors.filter((a) => a.y === 0 && a.x >= zone.x1 && a.x <= zone.x2).map((a) => a.x)).toEqual([20, 38]);
    expect(level.water!.level + BOAT_SPECS.trawler.height).toBe(6);
    expect(level.brief).toContain('dix-huit mètres');
    expect(level.brief).toContain('six mètres');
    // No ring under the road: an axle at the top of each pylon, and a ring behind it.
    for (const a of level.anchors) if (a.x < 50) expect(a.y === 0 || a.y >= 6).toBe(true);
    const piston = level.solution.members.find((m) => m.mat === 'piston')!;
    expect(Math.hypot(piston.x2 - piston.x1, piston.y2 - piston.y1)).toBe(6);
    expect(strokeOf({ ...piston, stroke: -9 })).toBeCloseTo(-2.4, 6);
    expect(strokeOf({ ...piston, stroke: 9 })).toBeCloseTo(3.6, 6);
    // Two boats: the trawler through the gate, the barge under the way up to the town, outside the stretch that moves.
    expect(level.boats!.map((b) => b.type).sort()).toEqual(['barge', 'trawler']);
    const barge = level.boats!.find((b) => b.type === 'barge')!;
    expect(barge.x - BOAT_SPECS.barge.beam / 2).toBeGreaterThan(zone.x2 + 10);
    expect(level.fittings).toEqual(['weight', 'lock']);
  });

  it('lifts its span four times as far as its pistons pull: level, without a sway, nine metres for 2.3 m', () => {
    const up = lifted(level.solution);
    expect(up.world.breaks).toHaveLength(0);
    expect(up.rise).toBeGreaterThan(8.6);
    expect(up.rise).toBeLessThan(9.8);
    expect(up.rise / 2.3).toBeGreaterThan(3.7);
    expect(up.tilt).toBeLessThan(0.05);
    expect(up.sway).toBeLessThan(0.1);
  });

  it('asks four times the effort of them: without counterweights they stall under a span of steel; with 4.5 t behind each axle they have a quarter to spare', () => {
    const bare = clone(level.solution);
    delete bare.weights;
    const alone = lifted(bare);
    expect(alone.stalled).toBe(true);
    expect(alone.rise).toBeLessThan(0.3);
    expect(alone.world.breaks).toHaveLength(0);
    const said = told(bare);
    expect(said.verdict).toMatchObject({ kind: 'crash', boat: 'trawler', cause: 'stall' });
    expect(said.words).toContain('contrepoids');
    const balanced = lifted(level.solution);
    expect(balanced.stalled).toBe(false);
    expect(balanced.peak).toBeGreaterThan(0.4);
    expect(balanced.peak).toBeLessThan(0.78);
  });

  it('answers pistons that lengthen, as they are drawn: they push the span down on its seats, and are told which way to go', () => {
    const said = told(strokes(1.5));
    expect(said.verdict).toMatchObject({ kind: 'crash', boat: 'trawler', cause: 'block' });
    expect(said.words).toContain('un vérin qui se raccourcit tire');
  });

  it('rises as far as its stroke says: with 1.6 m the mast of the trawler finds the span, with 2 m it is clear', () => {
    const low = told(strokes(-1.6));
    expect(low.verdict).toMatchObject({ kind: 'crash', boat: 'trawler', bridge: 'open', cause: null });
    const { world } = story(level.id, strokes(-2));
    expect(world.status).toBe('success');
  });

  it('lets the barge under its way up to the town as long as nothing hangs under that deck', () => {
    const { world } = story(level.id);
    const barge = world.boats!.list.find((b) => b.spec.id === 'barge')!;
    expect(barge.state).toBe('through');
    // The lorry was on that very span while the barge went under it.
    expect(barge.enter).toBeLessThan(13);
    expect(barge.leave).toBeGreaterThan(13);
    // The same crossing on a truss hung under the deck: the barge runs into it.
    const under = clone(level.solution);
    under.members = under.members.filter((m) => Math.min(m.x1, m.x2) < 60);
    const b = new Blueprint(level.anchors);
    b.road(60, 0, 76, 4);
    for (let k = 0; k < 8; k++) b.steel([60 + 2 * k, 0.5 * k], [61 + 2 * k, Math.round(0.5 * k - 1.75)], [62 + 2 * k, 0.5 * k + 0.5]);
    for (let k = 0; k < 7; k++) b.steel([61 + 2 * k, Math.round(0.5 * k - 1.75)], [63 + 2 * k, Math.round(0.5 * k - 1.25)]);
    under.members.push(...b.build().members);
    const said = told(under);
    expect(said.verdict).toMatchObject({ kind: 'crash', boat: 'barge', bridge: 'fixed' });
    expect(said.words).toContain('là où ton pont ne bouge pas');
  });

  it('tells its story in order: the lorry over the barge, the span up, the trawler under it, the span down and locked, the van across', () => {
    const { world, events } = story(level.id);
    const at = (pick: (e: SimEvent) => boolean) => events.find(pick)!.t;
    const pistons = world.hydraulics!;
    const open = at((e) => e.type === 'stage' && e.open);
    const close = at((e) => e.type === 'stage' && !e.open);
    const trawler = world.boats!.list.find((b) => b.spec.id === 'trawler')!;
    expect(pistons.pistons).toHaveLength(2);
    expect(pistons.log[0].done).toBeGreaterThan(open + 6);
    expect(pistons.log[0].done).toBeLessThan(trawler.enter - 0.3);
    expect(trawler.leave).toBeLessThan(close);
    expect(pistons.log[1].done).toBeGreaterThan(close + 6);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 1)).toBeGreaterThan(pistons.log[1].done);
    expect(world.endTime).toBeLessThan(42);
  });
});

describe('le-goulet: a span hauled up on two winches, and what has to carry them', () => {
  const level = byId('le-goulet');
  const side = (x: number): number => 60 - x;
  const both = [(x: number) => x, side];
  function told(d: Design): { world: World; verdict: ReturnType<Port['verdict']>; words: string; plan: Port['plan']['value'] } {
    const port = new Port(level);
    port.setDesign(d);
    for (let i = 0; i < 40000 && !port.settled; i++) port.think(50, 1 / 60);
    const { world } = story(level.id, d);
    const verdict = port.verdict(world, d.members);
    const said = verdict ? portFailure(verdict, level, world.failReason!) : null;
    return { world, verdict, words: said ? [said.title, said.text, said.why, said.tip].join(' ') : '', plan: port.plan.value };
  }
  /** The span of the reference, locked on both quays. */
  const span = (): Blueprint => {
    const b = new Blueprint(level.anchors).road(20, 2, 40, 2);
    for (let x = 20; x < 40; x += 2) b.steel([x, 2], [x + 1, 4], [x + 2, 2]);
    return b.steel([21, 4], [23, 4], [25, 4], [27, 4], [29, 4], [31, 4], [33, 4], [35, 4], [37, 4], [39, 4]).lock(20, 2).lock(40, 2);
  };
  /** A tower on the two blocks of each quay, up to `top`, with or without its diagonals. */
  const towers = (b: Blueprint, top: number, diagonals = true): Blueprint => {
    for (const at of both) {
      const p = (x: number, y: number): [number, number] => [at(x), y];
      for (let y = 2, k = 0; y < top; k++) {
        const next = Math.min(top, y + 3);
        b.steel(p(10, y), p(10, next)).steel(p(14, y), p(14, next)).steel(p(10, next), p(14, next));
        if (diagonals) b.steel(k % 2 === 0 ? p(10, y) : p(14, y), k % 2 === 0 ? p(14, next) : p(10, next));
        y = next;
      }
    }
    return b;
  };
  /** A winch on each side from the top of the front leg straight to the end of the span: it leans by six metres. */
  const leaning = (b: Blueprint, top: number, lift: number): Blueprint => {
    const haul = Math.hypot(6, top - 2) - Math.hypot(6, top - 2 - lift);
    for (const at of both) b.winch(at(14), top, at(20), 2, haul);
    return b;
  };
  /** The jib of the reference, and a winch straight down from its tip. */
  const jibs = (b: Blueprint, haul = 9.5): Blueprint => {
    for (const at of both) {
      const p = (x: number, y: number): [number, number] => [at(x), y];
      b.steel(p(14, 14), p(17, 14), p(20, 14)).steel(p(14, 14), p(14, 17)).steel(p(10, 14), p(14, 17)).steel(p(14, 17), p(17, 14)).cable(p(14, 17), p(20, 14));
      b.winch(at(20), 14, at(20), 2, haul);
    }
    return b;
  };
  /** The span lifted by the level's own orders with nobody about, and how things stand once it is up. */
  function lifted(d: Design) {
    const world = new World({ ...level, vehicles: [], boats: undefined }, d);
    const h = world.hydraulics!;
    const [left, right] = [world.nodeAt(20, 2, 1), world.nodeAt(40, 2, 1)];
    world.advance(SETTLE_TIME + level.stages![0].time - 0.2);
    let weight = 0;
    for (let i = 0; i < world.nNodes; i++) if (!world.fixed[i] && world.x[i] > 19.5 && world.x[i] < 40.5 && world.y[i] < 5) weight += world.gmass[i] * GRAVITY;
    const before = h.pistons.map((p) => world.mForce[p.member]);
    // Up, and three seconds to come to rest there: well before the order to close.
    world.advance(0.2 + LOCK_TIME + travelTimeAt(fullPace(d.members), true) + 3);
    return { world, weight, before, rise: 0.5 * (world.y[left] + world.y[right]) - 2, tilt: Math.abs(world.y[left] - world.y[right]), sway: Math.max(Math.abs(world.x[left] - 20), Math.abs(world.x[right] - 40)), pulls: h.pistons.map((p) => world.mForce[p.member]) };
  }

  it('is what its briefing says: twenty metres of water, blocks six and ten metres back, a coaster thirteen and a half metres high', () => {
    const zone = level.movers![0];
    expect(zone).toEqual({ x1: 20, x2: 40 });
    expect(level.brief).toContain('vingt mètres');
    expect(level.brief).toContain('six et dix mètres');
    expect(level.brief).toContain('treize mètres et demi');
    expect(BOAT_SPECS.coaster.height).toBe(13.5);
    // Everything stands on the quays, at their level: the seat of the span, two blocks and a ring on each side. Nothing under the road.
    expect(level.anchors.every((a) => a.y === 2)).toBe(true);
    expect(level.anchors.map((a) => a.x).sort((a, b) => a - b)).toEqual([4, 10, 14, 20, 40, 46, 50, 56]);
    // It offers a winch and no piston: here a bridge is hauled, not pushed.
    expect(level.materials).toContain('winch');
    expect(level.materials).not.toContain('piston');
    expect(level.fittings).toEqual(['lock']);
    // The barge goes under the shut span while the lorry is on it; the coaster needs the span nine metres up.
    const [barge, coaster] = level.boats!;
    expect([barge.type, coaster.type]).toEqual(['barge', 'coaster']);
    expect(level.water!.level + BOAT_SPECS.barge.height).toBeLessThan(2 - 0.5);
    expect(level.water!.level + BOAT_SPECS.coaster.height - 2).toBeGreaterThan(8);
    expect(level.brief).toContain('neuf mètres');
    // Its winches have cable enough for the lift, and a straight tower high enough for a steep cable would need more than they have.
    const winch = level.solution.members.find((m) => m.mat === 'winch')!;
    expect(winch.x1).toBe(winch.x2);
    expect(strokeOf(winch)).toBe(-9.5);
    expect(Math.abs(winch.y2 - winch.y1) - 9.5).toBeGreaterThanOrEqual(WINCH_LEAST);
    expect(Math.hypot(6, 17 - 2)).toBeGreaterThan(16);
  });

  it('lifts its span level, nine and a half metres for as much cable, each winch carrying half of it', () => {
    const up = lifted(level.solution);
    expect(up.world.breaks).toHaveLength(0);
    expect(up.rise).toBeGreaterThan(9.3);
    expect(up.rise).toBeLessThan(9.6);
    expect(up.tilt).toBeLessThan(0.02);
    expect(up.sway).toBeLessThan(0.1);
    for (const pull of up.pulls) {
      expect(pull / (up.weight / 2)).toBeGreaterThan(0.85);
      expect(pull / (up.weight / 2)).toBeLessThan(1.15);
      expect(pull).toBeLessThan(0.75 * WINCH_PULL);
    }
  });

  it('loads its towers only when it opens: shut, the span sits on its quays and they carry next to nothing of it', () => {
    const up = lifted(level.solution);
    // Before the order, each cable is taut beside the seat of the span, and takes a tenth of what comes down there.
    for (const pull of up.before) expect(pull).toBeLessThan(0.15 * (up.weight / 2));
    // The foot of the front leg of each tower: what it is pushed down with once the span hangs, against before.
    const world = new World({ ...level, vehicles: [], boats: undefined }, level.solution);
    const foot = (() => {
      for (let m = 0; m < world.nMembers; m++) {
        const s = level.solution.members[world.mSource[m]];
        if (s.mat === 'steel' && s.x1 === 14 && s.x2 === 14 && Math.min(s.y1, s.y2) === 2) return m;
      }
      return -1;
    })();
    expect(foot).toBeGreaterThanOrEqual(0);
    world.advance(SETTLE_TIME + level.stages![0].time - 0.2);
    const shut = -world.mForce[foot];
    world.advance(0.2 + LOCK_TIME + travelTimeAt(fullPace(level.solution.members), true) + 3);
    const open = -world.mForce[foot];
    // Shut, that leg carries the tower and its jib. Open, half of the span comes down the tower, and more than that
    // down its front leg: the jib reaches six metres out from it, and the rear leg is pulled up as a counterpart.
    expect(open - shut).toBeGreaterThan(up.weight / 2);
    expect(open / shut).toBeGreaterThan(2.5);
  });

  it('cannot be hauled up on a cable that leans: from a tower of 12 m on its blocks the winches stall, and the coaster finds the span in its way', () => {
    const straight = told(leaning(towers(span(), 14), 14, 9.5).build());
    expect(straight.world.status).toBe('failed');
    expect(straight.world.failReason).toBe('boat');
    expect(straight.verdict).toMatchObject({ kind: 'crash', boat: 'coaster', bridge: 'opening', cause: 'stall', motor: 'winch' });
    expect(straight.words).toContain('treuil a calé');
    expect(straight.words).toContain('penché');
    // The plan, which opens the bridge with next to no weight on it, had nothing to object to: it is the test that tells.
    expect(straight.plan.movers[0].jam).toBeNull();
    const pistons = straight.world.hydraulics!.pistons;
    expect(pistons.every((p) => p.stalledAt >= 0)).toBe(true);
    // They stalled near the end of their stroke, where the cable leans most.
    for (const p of pistons) expect(p.stalledU).toBeGreaterThan(0.9);
    // Lower still, it is worse: the towers of a player who builds no higher than the ship.
    const low = told(leaning(towers(span(), 11), 11, 8.7).build());
    expect(low.verdict).toMatchObject({ kind: 'crash', cause: 'stall' });
    for (const p of low.world.hydraulics!.pistons) expect(p.stalledU).toBeLessThan(0.9);
  });

  it('can be, from two metres higher: a steeper cable, at the very end of what a winch has', () => {
    const high = told(leaning(towers(span(), 16), 16, 9.5).build());
    expect(high.world.status).toBe('success');
    expect(high.verdict).toBeNull();
    // Harder on its winches than the reference, and no cheaper than it by much.
    expect(high.world.peakUtil).toBeGreaterThan(0.9);
    const winch = leaning(towers(span(), 16), 16, 9.5)
      .build()
      .members.find((m) => m.mat === 'winch')!;
    expect(Math.hypot(winch.x2 - winch.x1, winch.y2 - winch.y1)).toBeGreaterThan(15);
  });

  it('comes down with towers that have no diagonals, and with a jib that nothing holds: the sheet says what gave way', () => {
    const ladders = told(jibs(towers(span(), 14, false)).build());
    expect(ladders.world.status).toBe('failed');
    expect(ladders.verdict).toMatchObject({ kind: 'crash', boat: 'coaster', cause: 'sag' });
    expect(ladders.words).toContain('triangles');
    const bare = towers(span(), 14);
    for (const at of both) bare.steel([at(14), 14], [at(17), 14], [at(20), 14]).winch(at(20), 14, at(20), 2, 9.5);
    const limp = told(bare.build());
    expect(limp.verdict).toMatchObject({ kind: 'crash', cause: 'sag' });
    expect(limp.words).toContain('tirant');
  });

  it('lets the barge through under the shut span, unless something hangs under the deck', () => {
    const plan = told(level.solution).plan;
    expect(plan.boats.map((b) => b.under)).toEqual([true, false]);
    // A truss under the deck instead of above it: as strong, and in the barge's way.
    const b = new Blueprint(level.anchors).road(20, 2, 40, 2);
    for (let x = 20; x < 40; x += 2) b.steel([x, 2], [x + 1, 0], [x + 2, 2]);
    b.steel([21, 0], [23, 0], [25, 0], [27, 0], [29, 0], [31, 0], [33, 0], [35, 0], [37, 0], [39, 0]).lock(20, 2).lock(40, 2);
    const under = told(jibs(towers(b, 14)).build());
    expect(under.world.failReason).toBe('boat');
    expect(under.verdict).toMatchObject({ kind: 'crash', boat: 'barge', bridge: 'under', cause: null });
    expect(under.words).toContain('sous ton pont fermé');
    expect(under.words).toContain('Elle passe');
    // And a span whose web cannot carry the lorry has given way before the barge is through: the sheet does not blame the manoeuvre.
    const weak = new Blueprint(level.anchors).road(20, 2, 40, 2);
    for (let x = 20; x < 40; x += 2) weak.wood([x, 2], [x + 1, 4], [x + 2, 2]);
    weak.wood([21, 4], [23, 4], [25, 4], [27, 4], [29, 4], [31, 4], [33, 4], [35, 4], [37, 4], [39, 4]).lock(20, 2).lock(40, 2);
    const fallen = told(jibs(towers(weak, 14)).build());
    expect(fallen.world.breaks.length).toBeGreaterThan(0);
    if (fallen.verdict) {
      expect(fallen.verdict).toMatchObject({ kind: 'crash', cause: 'wreckage' });
      expect(fallen.words).toContain('avait déjà cédé');
    }
  });

  it('wants a lock at each end of its span, and the same haul on both winches', () => {
    const one = clone(level.solution);
    one.locks = [one.locks![0]];
    const held = told(one);
    expect(held.plan.movers[0].jam).toMatchObject({ kind: 'held' });
    expect(held.verdict).toMatchObject({ kind: 'crash', cause: 'held', motor: 'winch' });
    expect(held.words).toContain('verrou sur chaque joint');
    const uneven = clone(level.solution);
    uneven.members.filter((m) => m.mat === 'winch')[1].stroke = -6;
    const tilted = lifted(uneven);
    expect(tilted.tilt).toBeGreaterThan(3);
    expect(told(uneven).verdict).toMatchObject({ kind: 'crash', boat: 'coaster', bridge: 'open', cause: null });
  });

  it('lets a tower stand on the very edge of the quay, where the span is locked: the lock lets go of the span only', () => {
    const b = towers(span(), 14);
    for (const at of both) {
      const p = (x: number, y: number): [number, number] => [at(x), y];
      // A third leg on the edge, tied to the front leg at every floor, and the winch from its top.
      b.steel(p(20, 2), p(20, 5), p(20, 8), p(20, 11), p(20, 14));
      for (let y = 5; y <= 14; y += 3) b.steel(p(14, y), p(17, y), p(20, y));
      b.steel(p(14, 2), p(17, 5)).steel(p(17, 5), p(20, 2)).steel(p(14, 8), p(17, 5)).steel(p(17, 5), p(20, 8)).steel(p(14, 8), p(17, 11)).steel(p(17, 11), p(20, 8)).steel(p(14, 14), p(17, 11)).steel(p(17, 11), p(20, 14));
      b.winch(at(20), 14, at(22), 2, 9.4);
    }
    const d = b.build();
    const { world } = story(level.id, d);
    expect(world.status).toBe('success');
    expect(world.breaks).toHaveLength(0);
    expect(world.hydraulics!.shut).toBe(true);
  });
});

describe('la-grande-passe: the whole harbour at dusk, every bridge at its hour', () => {
  const level = byId('la-grande-passe');
  function told(d: Design): { world: World; verdict: ReturnType<Port['verdict']>; words: string } {
    const port = new Port(level);
    port.setDesign(d);
    const { world } = story(level.id, d);
    const verdict = port.verdict(world, d.members);
    const said = verdict ? portFailure(verdict, level, world.failReason!) : null;
    return { world, verdict, words: said ? [said.title, said.text, said.why, said.tip].join(' ') : '' };
  }

  it('is what its briefing says: four boats of four heights, one of them leaving, and a road driven both ways at dusk', () => {
    expect(level.theme).toBe('portdusk');
    const boats = level.boats!;
    expect(boats.map((b) => b.type)).toEqual(['barge', 'tallship', 'trawler', 'yacht']);
    const heights = boats.map((b) => BOAT_SPECS[b.type].height);
    expect(new Set(heights).size).toBe(4);
    expect(boats.filter((b) => b.dir === -1).map((b) => b.type)).toEqual(['yacht']);
    expect(level.vehicles.some((v) => v.dir === -1) && level.vehicles.some((v) => v.dir !== -1)).toBe(true);
    // The barge goes under the road: its whole height fits under a deck with nothing hung from it.
    expect(level.water!.level + BOAT_SPECS.barge.height).toBeLessThan(2 - 0.5);
    // Two bridges that move, each with its own orders; between them and before them, stretches that do not.
    expect(level.movers).toHaveLength(2);
    for (const k of [0, 1]) expect(level.stages!.filter((s) => s.bridge === k).map((s) => s.open)).toEqual([true, false]);
    expect(level.fittings).toEqual(['weight', 'lock']);
  });

  it('sends each boat where it belongs: the barge under the canal bridge, the three-master between the leaves, the trawler and the yacht through the pass', () => {
    const port = new Port(level);
    port.setDesign(level.solution);
    for (let i = 0; i < 40000 && !port.settled; i++) port.think(50, 1 / 60);
    const plan = port.plan.value;
    expect(plan.boats.map((b) => b.mover)).toEqual([-1, 0, 1, 1]);
    expect(plan.boats.some((b) => b.clash)).toBe(false);
    expect(plan.vehicles.some((v) => v.on.some((w) => w.clash))).toBe(false);
    expect(plan.movers.some((m) => m.jam)).toBe(false);
    // In the pass the two boats are abreast for a while, one coming in and one going out, and clear of one another.
    const [trawler, yacht] = [plan.boats[2], plan.boats[3]];
    expect(Math.min(trawler.leave, yacht.leave) - Math.max(trawler.enter, yacht.enter)).toBeGreaterThan(2);
    const gap = level.boats![3].x - BOAT_SPECS.yacht.beam / 2 - (level.boats![2].x + BOAT_SPECS.trawler.beam / 2);
    expect(gap).toBeGreaterThan(0.8);
    // Every vehicle crosses both bridges.
    for (const v of plan.vehicles) expect(v.on.map((w) => w.mover).sort()).toEqual([0, 1]);
  });

  it('answers a truss hung under the canal bridge: the barge runs into it', () => {
    const d = clone(level.solution);
    d.members = d.members.filter((m) => Math.max(m.x1, m.x2) > 16 || m.mat === 'road');
    const b = new Blueprint(level.anchors);
    for (let x = 0; x < 16; x += 2) b.steel([x, 2], [x + 1, 0], [x + 2, 2]);
    b.steel([1, 0], [3, 0], [5, 0], [7, 0], [9, 0], [11, 0], [13, 0], [15, 0]);
    d.members.push(...b.build().members);
    const said = told(d);
    expect(said.verdict).toMatchObject({ kind: 'crash', boat: 'barge', bridge: 'fixed' });
  });

  it('has a bascule on the pass that its counterweight relieves: without it the piston gets through at its limit, with it at three quarters', () => {
    const peak = (d: Design): number => {
      const { world } = story(level.id, d);
      expect(world.status).toBe('success');
      const pass = world.hydraulics!.pistons.find((p) => p.mover === 1)!;
      return world.mPeak[pass.member];
    };
    const bare = clone(level.solution);
    delete bare.weights;
    expect(peak(bare)).toBeGreaterThan(0.97);
    expect(peak(level.solution)).toBeLessThan(0.8);
  });

  it('answers one leaf across the great channel: it tears at its root when its lock lets go', () => {
    const d = clone(level.solution);
    // The right-hand piston and the lock in the middle taken away, the two trusses joined, a lock on the far pier: one leaf of twenty metres.
    d.members = d.members.filter((m) => !(m.mat === 'piston' && m.x1 === 44));
    d.members.push({ mat: 'steel', x1: 33, y1: 4, x2: 35, y2: 4 });
    d.locks = d.locks!.filter((l) => l.x !== 34).concat([{ x: 44, y: 2 }]);
    const said = told(d);
    expect(said.world.status).toBe('failed');
    // The van and the car were across: it is the opening that it cannot do.
    expect(said.world.vehicles[0].state).toBe('arrived');
    expect(said.verdict).toMatchObject({ kind: 'manoeuvre', cause: 'lift', during: 'opening' });
    expect(said.words).toContain('porte-à-faux');
  });

  it('has a stroke to find for its leaves: as drawn they stay in the way of the sails, much longer and their pistons reach their dead point', () => {
    const leaves = (stroke: (m: DesignMember) => number): Design => {
      const d = clone(level.solution);
      for (const m of d.members) if (m.mat === 'piston' && m.x1 < 46) m.stroke = stroke(m);
      return d;
    };
    const length = (m: DesignMember) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    // What a piston does when it has just been drawn: a quarter of its length, 1.4 m here.
    const drawn = told(leaves((m) => defaultStroke(length(m))));
    expect(drawn.verdict).toMatchObject({ kind: 'crash', boat: 'tallship', bridge: 'open', cause: null });
    expect(drawn.words).toContain('plus de course');
    // With its ring 4 m under the axis and its end 4 m along the leaf, a piston can reach 8 m and no further: 2.3 m of stroke.
    const far = told(leaves(() => 2.6));
    expect(far.verdict).toMatchObject({ kind: 'manoeuvre', cause: 'dead' });
    expect(far.words).toContain('point mort');
    // Between the two, two metres are enough for the yards, and are made in time.
    const { world } = story(level.id, leaves(() => 2));
    expect(world.status).toBe('success');
  });

  it('tells its story in order, and ends with both bridges shut', () => {
    const { world, events } = story(level.id);
    const at = (pick: (e: SimEvent) => boolean) => events.find(pick)!.t;
    const pistons = world.hydraulics!;
    expect(world.status).toBe('success');
    const byType = (id: string) => world.boats!.list.find((b) => b.spec.id === id)!;
    const orders = (k: number) => pistons.log.filter((o) => o.mover === k);
    // The great channel: open before the three-master, closing after it.
    expect(orders(0)[0].done).toBeLessThan(byType('tallship').enter - 0.3);
    expect(byType('tallship').leave).toBeLessThan(orders(0)[1].t);
    // The pass: open before the trawler, closing once the yacht and the trawler are both through.
    expect(orders(1)[0].done).toBeLessThan(byType('trawler').enter - 0.3);
    expect(Math.max(byType('trawler').leave, byType('yacht').leave)).toBeLessThan(orders(1)[1].t);
    // The van and the car cross before anything opens; the lorry after everything is shut.
    for (const v of [0, 1]) expect(at((e) => e.type === 'arrive' && e.vehicle === v)).toBeLessThan(byType('tallship').enter);
    expect(at((e) => e.type === 'arrive' && e.vehicle === 2)).toBeGreaterThan(Math.max(orders(0)[1].done, orders(1)[1].done));
    expect(pistons.shut).toBe(true);
    expect(world.endTime).toBeLessThan(52);
  });
});
