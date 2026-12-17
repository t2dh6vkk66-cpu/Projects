import { describe, expect, it } from 'vitest';
import { SANDBOX_VEHICLES, SANDBOX_WEATHERS, SITES, cleanConfig, sandboxLevel } from '../src/data/sandbox';
import { EditorModel } from '../src/game/editor';
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import { VEHICLE_SPECS } from '../src/sim/vehicles';

describe('free-play workshop', () => {
  it('repairs whatever settings were stored', () => {
    expect(cleanConfig(undefined)).toEqual({ site: 'ravin', span: 12, weather: 'clear', vehicles: ['car'] });
    expect(cleanConfig({ site: 'nowhere' as never, span: 999, weather: 'space', vehicles: [] })).toEqual({ site: 'ravin', span: 30, weather: 'clear', vehicles: ['car'] });
    expect(cleanConfig({ span: 13 }).span % 2).toBe(0);
  });

  it('builds a sound site for every setting', () => {
    for (const site of SITES) {
      for (const span of [8, 16, 18, 30]) {
        for (const weather of SANDBOX_WEATHERS) {
          const level = sandboxLevel({ site: site.id, span, weather, vehicles: SANDBOX_VEHICLES });
          const label = `${level.id} ${weather}`;
          expect(level.sandbox, label).toBe(true);
          // The deck can be started from the left bank, and every anchor is reachable.
          const editor = new EditorModel(level);
          expect(editor.plan('road', 0, 0, 2, 0).ok, label).toBe(true);
          // The convoy is in order, and every vehicle must get wholly past the same finish line.
          for (let i = 1; i < level.vehicles.length; i++) expect(level.vehicles[i].x, label).toBeLessThan(level.vehicles[i - 1].x);
          for (const v of level.vehicles) expect(v.goalX - VEHICLE_SPECS[v.type].length / 2, label).toBeCloseTo(span + 5, 6);
        }
      }
    }
  });

  it('lets vehicles reach the gap, and cross it on a sturdy bridge', () => {
    for (const site of SITES) {
      const level = sandboxLevel({ site: site.id, span: 12, weather: 'storm', vehicles: ['scooter', 'car', 'van'] });
      const nothing = runDesign(level, { members: [], floats: [] }, 40);
      expect(['fall', 'water'], level.id).toContain(nothing.failReason);
      const b = new Blueprint(level.anchors).road(0, 0, 12, 0);
      for (let x = 0; x < 12; x += 2) b.steel([x, 0], [x + 1, 2], [x + 2, 0]);
      b.steel([1, 2], [3, 2], [5, 2], [7, 2], [9, 2], [11, 2]);
      const crossing = runDesign(level, b.build(), 60);
      expect(crossing.status, level.id).toBe('success');
      expect(crossing.breaks.length, level.id).toBe(0);
    }
  });
});
