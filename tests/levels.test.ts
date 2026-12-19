import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import { finishBackX, finishX, openingView, type LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { EditorModel } from '../src/game/editor';
import { designCost } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { World } from '../src/sim/world';
import { loadExpert } from './expert';

/** Bridges that prove the third star can be won where the reference bridge is too dear for it. */
const EXPERT = loadExpert();

function expectBuildable(level: LevelDef, design: Design): void {
  const editor = new EditorModel(level);
  for (const m of design.members) {
    expect(level.materials).toContain(m.mat);
    const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
    expect(plan.ok, `${m.mat} ${m.x1},${m.y1} → ${m.x2},${m.y2}: ${plan.issue}`).toBe(true);
    editor.commit([plan]);
  }
  for (const f of design.floats) expect(editor.toggleFloat(f.x, f.y)).toBe(true);
  expect(editor.members.length).toBe(design.members.length);
  // A bridge that moves: the stroke of each piston, and what sits on its joints, from what the level offers.
  design.members.forEach((m, i) => {
    if (m.mat !== 'piston') return;
    editor.fittings.setStroke(i, m.stroke ?? 0);
    expect(editor.members[i].stroke, `stroke of the piston ${m.x1},${m.y1} → ${m.x2},${m.y2}`).toBe(m.stroke ?? 0);
  });
  for (const [kind, list] of [['weight', design.weights], ['lock', design.locks], ['hinge', design.hinges]] as const) {
    for (const f of list ?? []) {
      expect(level.fittings ?? []).toContain(kind);
      expect(editor.fittings.toggle(kind, f.x, f.y), `${kind} at ${f.x},${f.y}`).toBeNull();
    }
  }
  for (const w of design.weights ?? []) editor.fittings.setWeight(w.x, w.y, w.mass);
  expect(editor.design.weights ?? []).toEqual(design.weights ?? []);
  expect(editor.cost).toBe(designCost(design));
}

describe('levels', () => {
  it('have unique ids and a notebook page that exists', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    for (const level of LEVELS) {
      expect(level.hints.length).toBe(3);
      if (level.lesson) expect(LESSONS.some((l) => l.id === level.lesson)).toBe(true);
      expect(level.expertBudget).toBeLessThanOrEqual(level.budget);
    }
  });

  it('have weather whose look and physics agree', () => {
    for (const level of LEVELS) {
      const gale = level.weather === 'wind' || level.weather === 'storm';
      const wet = level.weather === 'rain' || level.weather === 'storm' || level.weather === 'snow';
      expect(Math.abs(level.wind?.speed ?? 0) >= 15, level.id).toBe(gale);
      expect((level.grip ?? 1) < 1, level.id).toBe(wet);
      expect((level.deckLoad ?? 0) > 0, level.id).toBe(level.weather === 'snow');
    }
  });

  it('park each vehicle clear of the one ahead', () => {
    for (const level of LEVELS) {
      // Each direction of travel has its own lane, and its own queue; so has each floor of a bridge.
      const floors = [...new Set(level.vehicles.map((v) => v.y))];
      for (const [dir, floor] of floors.flatMap((f) => [1, -1].map((d) => [d, f] as const))) {
        const convoy = level.vehicles.filter((v) => (v.dir ?? 1) === dir && v.y === floor).sort((a, b) => (b.x - a.x) * dir);
        for (let i = 1; i < convoy.length; i++) {
          const room = (VEHICLE_SPECS[convoy[i - 1].type].length + VEHICLE_SPECS[convoy[i].type].length) / 2 + 1.5;
          expect((convoy[i - 1].goalX - convoy[i].goalX) * dir, level.id).toBeGreaterThanOrEqual(room);
        }
      }
    }
  });

  it('open on a view that shows the waiting vehicle whole, and the cloth of the flags', () => {
    for (const level of LEVELS) {
      const site = level.view;
      const view = openingView(level);
      // Never less than the site, and nothing changes from top to bottom.
      expect(view.minX, level.id).toBeLessThanOrEqual(site.minX);
      expect(view.maxX, level.id).toBeGreaterThanOrEqual(site.maxX);
      expect([view.minY, view.maxY], level.id).toEqual([site.minY, site.maxY]);
      expect(view.maxX, level.id).toBeGreaterThanOrEqual(finishX(level) + 1.15);
      let widest = site.minX;
      for (const v of level.vehicles) {
        const half = VEHICLE_SPECS[v.type].length / 2;
        const [rear, nose] = v.dir === -1 ? [v.x + half, v.x - half] : [v.x - half, v.x + half];
        const shows = v.dir === -1 ? nose < site.maxX : nose > site.minX;
        if (!shows) continue;
        // A vehicle that shows at all shows whole, with a little room behind it.
        if (v.dir === -1) expect(view.maxX, level.id).toBeGreaterThan(rear + 0.3);
        else {
          expect(view.minX, level.id).toBeLessThan(rear - 0.3);
          widest = Math.min(widest, rear - 0.4);
        }
      }
      // The view is not widened for those that wait out of sight: they come in when their turn comes.
      if (finishBackX(level) === null) expect(view.minX, level.id).toBeCloseTo(widest, 6);
      // And it stays a view of the bridge: never more than a sixth wider than the site.
      expect((view.maxX - view.minX) / (site.maxX - site.minX), level.id).toBeLessThan(1.17);
    }
    // The jump: the car starts far away, out of sight; the view is the site's.
    const jump = LEVELS.find((l) => l.id === 'le-saut')!;
    expect(openingView(jump).minX).toBe(jump.view.minX);
  });

  for (const level of LEVELS) {
    describe(level.id, () => {
      it('is solved by its reference bridge, within budget and without damage', () => {
        const result = runDesign(level, level.solution, 80);
        expect(result.status).toBe('success');
        expect(result.breaks.length).toBe(0);
        expect(designCost(level.solution)).toBeLessThanOrEqual(level.budget);
        // On a bridge that holds, the vehicles keep their distance from start to finish.
        expect(result.world.bumps).toBe(0);
      });

      it('cannot be crossed on a bare deck', () => {
        const bare = { members: level.solution.members.filter((m) => m.mat === 'road'), floats: [] };
        if (bare.members.length === level.solution.members.length && level.solution.floats.length === 0) return;
        expect(runDesign(level, bare, 80).status).toBe('failed');
      });

      it('ends at once when nothing is built: the vehicle falls or sinks, it does not sit there', () => {
        const result = runDesign(level, { members: [], floats: [] }, 80);
        expect(result.status).toBe('failed');
        // Into the water where the road runs just above it; on a course that starts from a cliff high
        // over a lake, the vehicle has fallen long before it gets wet.
        expect(level.water ? (level.course ? ['water', 'fall'] : ['water']) : ['fall']).toContain(result.world.failReason);
        // Seconds from the start of the test, on the Moon included, where things fall slowly. A long
        // course may begin with a road of its own before its first gap: it is given the time to drive it.
        expect(result.world.endTime).toBeLessThan(level.course ? 20 : 8);
      });

      it('lets the player build its reference bridge with the tools provided', () => {
        expectBuildable(level, level.solution);
      });

      it('can be won with three stars', () => {
        const design = designCost(level.solution) <= level.expertBudget ? level.solution : EXPERT[level.id];
        expect(design, 'no bridge on file within the expert budget').toBeDefined();
        expect(designCost(design)).toBeLessThanOrEqual(level.expertBudget);
        if (design === level.solution) return;
        const result = runDesign(level, design, 80);
        expect(result.status).toBe('success');
        expect(result.breaks.length).toBe(0);
        expectBuildable(level, design);
      });
    });
  }
});

describe('the jump', () => {
  const level = LEVELS.find((l) => l.id === 'le-saut')!;

  /** Flies a ramp and says how the flight went. */
  const fly = (design: Design, hz: number) => {
    const world = new World(level, design, { hz });
    const car = world.vehicles[0];
    const weight = vehicleMass(car.spec) * world.gravity;
    let knocks = 0;
    let airborne = 0;
    let landedAt = NaN;
    let hardest = 0;
    let steepest = 0;
    let wasOnTheRoad = true;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
      const load = car.wLoad[0] + car.wLoad[1];
      const onTheRoad = load > 0.03 * weight;
      if (!onTheRoad && car.x > 1) airborne += world.dt;
      if (onTheRoad && !wasOnTheRoad && Number.isNaN(landedAt) && airborne > 0.5) landedAt = car.x;
      if (!Number.isNaN(landedAt)) {
        hardest = Math.max(hardest, load / weight);
        steepest = Math.max(steepest, Math.abs(car.angle));
      }
      wasOnTheRoad = onTheRoad;
    }
    return { status: world.status, knocks, airborne, landedAt, hardest, steepest };
  };

  it('is a clean one: the car flies, comes down on its wheels along the slope and drives on', () => {
    const flight = fly(level.solution, 2400);
    expect(flight.status).toBe('success');
    // More than a second in the air, over a gap of fifteen metres.
    expect(flight.airborne).toBeGreaterThan(1.2);
    expect(flight.landedAt).toBeGreaterThan(17);
    expect(flight.landedAt).toBeLessThan(30);
    // The body touches nothing, the car never tips further than the slope it lands on,
    // and the landing loads the wheels less than the foot of the ramp did.
    expect(flight.knocks).toBe(0);
    expect(flight.steepest).toBeLessThan(0.7);
    expect(flight.hardest).toBeLessThan(4.5);
  });

  it('does not hang on the time step: twice as fine, the same flight', () => {
    for (const design of [level.solution, EXPERT['le-saut']]) {
      const coarse = fly(design, 2400);
      const fine = fly(design, 4800);
      expect(fine.status).toBe('success');
      expect(fine.knocks).toBe(0);
      expect(Math.abs(fine.landedAt - coarse.landedAt)).toBeLessThan(1.5);
      expect(Math.abs(fine.airborne - coarse.airborne)).toBeLessThan(0.15);
    }
  });

  it('needs a ramp that points upwards: a flat or a missing one sends the car into the hill', () => {
    const flat: Design = {
      members: [
        { x1: 0, y1: 1, x2: 2, y2: 1, mat: 'road' },
        { x1: 2, y1: 1, x2: 4, y2: 1, mat: 'road' },
        { x1: 0, y1: -2, x2: 2, y2: 1, mat: 'steel' },
        { x1: 0, y1: -2, x2: 4, y2: 1, mat: 'steel' },
      ],
      floats: [],
    };
    for (const hz of [2400, 4800]) {
      const flight = fly(flat, hz);
      expect(flight.status).toBe('failed');
    }
  });
});

describe('the old bridge', () => {
  const level = LEVELS.find((l) => l.id === 'le-vieux-pont')!;
  const old = level.preset!;
  const nothing: Design = { members: [], floats: [] };
  const lowChord = (i: number) => old[i].y1 === -2 && old[i].y2 === -2;

  it('carries what it was built for, and tells where it works hardest: the middle of its low chord', () => {
    const light = runDesign({ ...level, vehicles: [{ type: 'van', x: -7, goalX: 19 }] }, nothing, 60);
    expect(light.status).toBe('success');
    expect(light.breaks.length).toBe(0);
    // The low chord is pulled more and more towards mid-span: what the colours show the player.
    const chord = old.map((m, i) => ({ m, peak: light.peaks[i] })).filter((_, i) => lowChord(i));
    expect(chord.length).toBe(5);
    const byX = chord.sort((a, b) => a.m.x1 - b.m.x1).map((c) => c.peak);
    expect(byX[2]).toBeGreaterThan(byX[1]);
    expect(byX[1]).toBeGreaterThan(byX[0]);
    expect(byX[2]).toBeGreaterThan(byX[3]);
    expect(byX[3]).toBeGreaterThan(byX[4]);
    expect(Math.max(...light.peaks)).toBe(byX[2]);
  });

  it('gives way under the lorry by that very piece, pulled apart', () => {
    const run = runDesign(level, nothing, 60);
    expect(run.status).toBe('failed');
    const first = run.breaks[0];
    expect(first.mode).toBe('tension');
    expect(old[first.source]).toMatchObject({ x1: 5, y1: -2, x2: 7, y2: -2, mat: 'wood' });
  });

  it('is saved by two new supports, not by one, and not by a strut too slender to push', () => {
    const strut = (mat: 'wood' | 'steel', side: number): Design['members'][number] =>
      side < 0 ? { x1: 0, y1: -3, x2: 3, y2: -2, mat } : { x1: 12, y1: -3, x2: 9, y2: -2, mat };
    const both = runDesign(level, { members: [strut('steel', -1), strut('steel', 1)], floats: [] }, 60);
    expect(both.status).toBe('success');
    expect(both.breaks.length).toBe(0);
    // The piece that used to snap now has room to spare.
    const middle = old.findIndex((m) => m.x1 === 5 && m.y1 === -2 && m.x2 === 7 && m.y2 === -2);
    expect(both.peaks[middle]).toBeLessThan(0.6);

    const one = runDesign(level, { members: [strut('steel', -1)], floats: [] }, 60);
    expect(one.status).toBe('failed');

    const slender = runDesign(level, { members: [strut('wood', -1), strut('wood', 1)], floats: [] }, 60);
    expect(slender.status).toBe('failed');
    expect(slender.breaks[0].mode).toBe('buckling');
    expect(slender.breaks[0].source).toBeGreaterThanOrEqual(old.length);
  });

  it('cannot be taken apart: its pieces are not the player’s, and nothing can be built in their place', () => {
    const editor = new EditorModel(level);
    expect(editor.members.length).toBe(0);
    expect(editor.cost).toBe(0);
    // No piece of the old bridge answers the eraser…
    for (const m of old) expect(editor.memberNear((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2, 0.5)).toBe(-1);
    // … and a new bar cannot take the place of an old one.
    expect(editor.plan('steel', 5, -2, 7, -2)).toMatchObject({ ok: false, issue: 'exists' });
    // Its joints are there to build from.
    expect(editor.plan('steel', 0, -3, 3, -2).ok).toBe(true);
  });
});

describe('the crossing', () => {
  const level = LEVELS.find((l) => l.id === 'le-croisement')!;
  const only = (i: number): LevelDef => ({ ...level, vehicles: [level.vehicles[i]] });
  const members = level.solution.members;
  const at = (x1: number, y1: number, x2: number, y2: number) => members.findIndex((m) => m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2);

  it('sends a lorry from each bank at the same instant; they pass one another at mid-span without touching', () => {
    const [a, b] = level.vehicles;
    expect(a.dir ?? 1).toBe(1);
    expect(b.dir).toBe(-1);
    // Same lorry, same distance to the bridge, same start: they meet in the middle.
    expect(a.type).toBe(b.type);
    expect(a.x + b.x).toBe(14);
    expect(a.delay ?? 0).toBe(b.delay ?? 0);
    const world = new World(level, level.solution);
    let met = NaN;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      if (Number.isNaN(met) && world.vehicles[0].x >= world.vehicles[1].x) met = world.vehicles[0].x;
    }
    expect(world.status).toBe('success');
    expect(Math.abs(met - 7)).toBeLessThan(0.3);
    expect(world.bumps).toBe(0);
    // Each has reached the other bank.
    expect(world.vehicles[0].x).toBeGreaterThan(16);
    expect(world.vehicles[1].x).toBeLessThan(-2);
  });

  it('has a flag on each bank, where every other level has one', () => {
    // Just past the bridge, in front of the lorry that waits there for its own start.
    const right = finishX(level);
    const left = finishBackX(level)!;
    expect(right).toBeGreaterThan(14 + 1);
    expect(right).toBeLessThan(14 + 2.5);
    expect(left + right).toBe(14);
    // The cloth is 1.15 m long and flies away from the bridge, towards the lorry that waits: it must not
    // be tucked behind its cab.
    const cloth = 1.15;
    for (const v of level.vehicles) {
      const nose = v.x + ((v.dir ?? 1) * VEHICLE_SPECS[v.type].length) / 2;
      const flag = v.dir === -1 ? right : left;
      expect(Math.abs(nose - flag)).toBeGreaterThan(cloth + 0.25);
    }
    for (const other of LEVELS) {
      if (other === level) continue;
      // The harbour has roads that run both ways too: they have their two flags, and tests of their own.
      if (other.vehicles.some((v) => v.dir === -1) && other.vehicles.some((v) => v.dir !== -1)) {
        expect(finishBackX(other), other.id).not.toBeNull();
        continue;
      }
      expect(finishBackX(other), other.id).toBeNull();
      expect(finishX(other), other.id).toBe(other.finish ?? Math.min(...other.vehicles.map((v) => v.goalX)));
    }
  });

  it('adds up, bar by bar, what each lorry asks of the bridge', () => {
    const both = runDesign(level, level.solution, 60);
    const left = runDesign(only(0), level.solution, 60);
    const right = runDesign(only(1), level.solution, 60);
    for (const run of [both, left, right]) expect(run.status).toBe('success');
    members.forEach((m, i) => {
      const where = `${m.mat} ${m.x1},${m.y1} → ${m.x2},${m.y2}`;
      // Never more than the two efforts added (each of them counts the weight of the bridge itself).
      expect(both.peaks[i], where).toBeLessThanOrEqual(left.peaks[i] + right.peaks[i] + 0.02);
    });
    // In the middle of the low chord, where both weigh at once, the effort nearly doubles.
    const middle = at(7, -2, 9, -2);
    expect(middle).toBeGreaterThan(-1);
    expect(both.peaks[middle]).toBeGreaterThan(1.6 * left.peaks[middle]);
    expect(both.peaks[middle]).toBeGreaterThan(1.6 * right.peaks[middle]);
    // Efforts add up with their signs. The diagonals of the middle V carry the difference between
    // what comes from the left and what comes from the right: one lorry loads them, two that mirror
    // one another leave them almost idle.
    for (const diagonal of [at(6, 0, 7, -2), at(7, -2, 8, 0)]) {
      expect(diagonal).toBeGreaterThan(-1);
      expect(left.peaks[diagonal]).toBeGreaterThan(0.25);
      expect(right.peaks[diagonal]).toBeGreaterThan(0.25);
      expect(both.peaks[diagonal]).toBeLessThan(0.08);
    }
  });

  it('breaks the bridge that either lorry alone would have crossed', () => {
    // Steel for the low chord and the V at each bank only: enough for one lorry.
    const forOne: Design = {
      members: members.map((m) => (m.mat === 'steel' && m.y1 !== m.y2 && Math.min(m.x1, m.x2) >= 2 && Math.max(m.x1, m.x2) <= 12 ? { ...m, mat: 'wood' as const } : m)),
      floats: [],
    };
    expect(designCost(forOne)).toBeLessThan(designCost(level.solution));
    for (const i of [0, 1]) {
      const alone = runDesign(only(i), forOne, 60);
      expect(alone.status).toBe('success');
      expect(alone.breaks.length).toBe(0);
    }
    const together = runDesign(level, forOne, 60);
    expect(together.status).toBe('failed');
    // It gives way while both are on the bridge, by a wooden diagonal that buckles.
    const first = together.breaks[0];
    expect(first.mode).toBe('buckling');
    expect(forOne.members[first.source].mat).toBe('wood');
    // Two lorries following one another, by contrast, are no worse than one.
    const convoy: LevelDef = { ...level, vehicles: [level.vehicles[0], { ...level.vehicles[0], x: -18 }] };
    expect(runDesign(convoy, forOne, 60).status).toBe('success');
  });
});
