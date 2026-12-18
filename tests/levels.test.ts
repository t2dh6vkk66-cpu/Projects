import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { EditorModel } from '../src/game/editor';
import { designCost } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design } from '../src/sim/types';
import { VEHICLE_SPECS } from '../src/sim/vehicles';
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
