import { describe, expect, it } from 'vitest';
import { SANDBOX_VEHICLES, SANDBOX_WEATHERS, SITES, SPAN_MAX, cleanConfig, maxRise, sandboxLevel } from '../src/data/sandbox';
import { EditorModel } from '../src/game/editor';
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import { VEHICLE_SPECS } from '../src/sim/vehicles';
import { World } from '../src/sim/world';

describe('free-play workshop', () => {
  it('repairs whatever settings were stored', () => {
    expect(cleanConfig(undefined)).toEqual({ site: 'ravin', span: 12, rise: 0, weather: 'clear', vehicles: ['car'] });
    expect(cleanConfig({ site: 'nowhere' as never, span: 999, weather: 'space', vehicles: [] })).toEqual({ site: 'ravin', span: 40, rise: 0, weather: 'clear', vehicles: ['car'] });
    expect(cleanConfig({ span: 13 }).span % 2).toBe(0);
    // Settings stored before the far bank could be raised have none: the site stays level.
    expect(cleanConfig({ site: 'fleuve', span: 20, weather: 'rain', vehicles: ['van'] }).rise).toBe(0);
  });

  it('keeps the road between the banks gentler than one in six', () => {
    expect(maxRise(8)).toBe(1);
    expect(maxRise(12)).toBe(2);
    expect(maxRise(24)).toBe(4);
    expect(maxRise(SPAN_MAX)).toBe(4);
    expect(cleanConfig({ span: 8, rise: 4 }).rise).toBe(1);
    expect(cleanConfig({ span: 30, rise: 9 }).rise).toBe(4);
    expect(cleanConfig({ span: 30, rise: -2 }).rise).toBe(0);
    expect(cleanConfig({ span: 30, rise: Number.NaN }).rise).toBe(0);
    for (let span = 8; span <= SPAN_MAX; span += 2) expect(maxRise(span) / span).toBeLessThanOrEqual(1 / 6);
  });

  it('builds a sound site for every setting', () => {
    for (const site of SITES) {
      for (const span of [8, 16, 18, 30, 40]) {
        for (const rise of [0, maxRise(span)]) {
          for (const weather of SANDBOX_WEATHERS) {
            const level = sandboxLevel({ site: site.id, span, rise, weather, vehicles: SANDBOX_VEHICLES });
            const label = `${level.id} ${weather}`;
            expect(level.sandbox, label).toBe(true);
            // The deck can be started from the left bank, and drawn in one stroke to the far one, however high it is.
            const editor = new EditorModel(level);
            expect(editor.plan('road', 0, 0, 2, 0).ok, label).toBe(true);
            if (span <= 12) expect(editor.plan('road', 0, 0, span, rise).ok, label).toBe(true);
            // Both banks offer an anchor at the level of their road.
            expect(level.anchors.some((a) => a.x === 0 && a.y === 0), label).toBe(true);
            expect(level.anchors.some((a) => a.x === span && a.y === rise), label).toBe(true);
            // The convoy is in order, and every vehicle must get wholly past the same finish line.
            for (let i = 1; i < level.vehicles.length; i++) expect(level.vehicles[i].x, label).toBeLessThan(level.vehicles[i - 1].x);
            for (const v of level.vehicles) expect(v.goalX - VEHICLE_SPECS[v.type].length / 2, label).toBeCloseTo(span + 5, 6);
          }
        }
      }
    }
  });

  it('gives each site and each height its own name, so that nothing kept for one is used for another', () => {
    const ids = new Set<string>();
    for (const site of SITES) for (const span of [12, 24]) for (let rise = 0; rise <= maxRise(span); rise++) ids.add(sandboxLevel({ site: site.id, span, rise, weather: 'clear', vehicles: ['car'] }).id);
    expect(ids.size).toBe(SITES.length * (3 + 5));
  });

  it('puts stone piers under the long spans of the city: none, one in the middle, two at the thirds', () => {
    const piers = (span: number) => {
      const level = sandboxLevel({ site: 'ville', span, weather: 'clear', vehicles: ['car'] });
      return level.anchors.filter((a) => a.x > 0 && a.x < span).map((a) => a.x);
    };
    expect(piers(12)).toEqual([]);
    expect(piers(16)).toEqual([8]);
    expect(piers(22)).toEqual([12]);
    expect(piers(30)).toEqual([10, 20]);
    expect(piers(40)).toEqual([14, 26]);
  });

  it('lets a car climb to a far bank one metre higher, on a sturdy bridge, on every site', () => {
    for (const site of SITES) {
      const level = sandboxLevel({ site: site.id, span: 8, rise: 1, weather: 'clear', vehicles: ['car'] });
      const nothing = runDesign(level, { members: [], floats: [] }, 40);
      expect(['fall', 'water'], level.id).toContain(nothing.failReason);
      // The deck from bank to bank, and a truss above it whose points stay on the grid.
      const b = new Blueprint(level.anchors).road(0, 0, 8, 1);
      for (let k = 0; k < 4; k++) b.steel([2 * k, 0.25 * k], [2 * k + 1, 2], [2 * k + 2, 0.25 * (k + 1)]);
      b.steel([1, 2], [3, 2], [5, 2], [7, 2]);
      const crossing = runDesign(level, b.build(), 60);
      expect(crossing.status, level.id).toBe('success');
      expect(crossing.breaks.length, level.id).toBe(0);
      // It has arrived a metre higher than it set out.
      const car = crossing.world.vehicles[0];
      expect(car.y - new World(level, { members: [], floats: [] }).vehicles[0].y, level.id).toBeGreaterThan(0.85);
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
