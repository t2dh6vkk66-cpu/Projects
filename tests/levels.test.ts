import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/lessons';
import { LEVELS } from '../src/data/levels';
import { EditorModel } from '../src/game/editor';
import { designCost } from '../src/sim/design';
import { runDesign } from '../src/sim/run';

describe('levels', () => {
  it('have unique ids and a notebook page that exists', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    for (const level of LEVELS) {
      expect(level.hints.length).toBe(3);
      if (level.lesson) expect(LESSONS.some((l) => l.id === level.lesson)).toBe(true);
      expect(level.expertBudget).toBeLessThanOrEqual(level.budget);
    }
  });

  for (const level of LEVELS) {
    describe(level.id, () => {
      it('is solved by its reference bridge, within budget and without damage', () => {
        const result = runDesign(level, level.solution, 80);
        expect(result.status).toBe('success');
        expect(result.breaks.length).toBe(0);
        expect(designCost(level.solution)).toBeLessThanOrEqual(level.budget);
      });

      it('cannot be crossed on a bare deck', () => {
        const bare = { members: level.solution.members.filter((m) => m.mat === 'road'), floats: [] };
        if (bare.members.length === level.solution.members.length && level.solution.floats.length === 0) return;
        expect(runDesign(level, bare, 80).status).toBe('failed');
      });

      it('lets the player build its reference bridge with the tools provided', () => {
        const editor = new EditorModel(level);
        for (const m of level.solution.members) {
          expect(level.materials).toContain(m.mat);
          const plan = editor.plan(m.mat, m.x1, m.y1, m.x2, m.y2);
          expect(plan.ok, `${m.mat} ${m.x1},${m.y1} → ${m.x2},${m.y2}: ${plan.issue}`).toBe(true);
          editor.commit([plan]);
        }
        for (const f of level.solution.floats) expect(editor.toggleFloat(f.x, f.y)).toBe(true);
        expect(editor.members.length).toBe(level.solution.members.length);
        expect(editor.cost).toBe(designCost(level.solution));
      });
    });
  }
});
