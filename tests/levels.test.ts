import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { EditorModel } from '../src/game/editor';
import { designCost } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design } from '../src/sim/types';
import { VEHICLE_SPECS, vehicleMass } from '../src/sim/vehicles';
import { World } from '../src/sim/world';
import expertDesigns from './expert-designs.json';

/** Bridges that prove the third star can be won where the reference bridge is too dear for it. */
const EXPERT = expertDesigns as Record<string, Design>;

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
      const convoy = level.vehicles.slice().sort((a, b) => b.x - a.x);
      for (let i = 1; i < convoy.length; i++) {
        const room = (VEHICLE_SPECS[convoy[i - 1].type].length + VEHICLE_SPECS[convoy[i].type].length) / 2 + 1.5;
        expect(convoy[i - 1].goalX - convoy[i].goalX, level.id).toBeGreaterThanOrEqual(room);
      }
    }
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
        expect(result.world.failReason).toBe(level.water ? 'water' : 'fall');
        // Seconds from the start of the test, on the Moon included, where things fall slowly.
        expect(result.world.endTime).toBeLessThan(8);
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
