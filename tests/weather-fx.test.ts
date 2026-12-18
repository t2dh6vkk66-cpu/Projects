import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { sandboxLevel } from '../src/data/sandbox';
import { Camera } from '../src/game/camera';
import { THEMES } from '../src/game/themes';
import { WeatherFx } from '../src/game/weather-fx';
import { weatherLook } from '../src/game/weather-look';
import { Terrain } from '../src/sim/terrain';

describe('rain on a river', () => {
  const rivers = [...LEVELS.filter((l) => l.water && (l.weather === 'rain' || l.weather === 'storm')), sandboxLevel({ site: 'fleuve', span: 20, weather: 'storm', vehicles: ['car'] })];

  it('is tried on at least one level and on the workshop', () => {
    expect(rivers.length).toBeGreaterThan(1);
  });

  it('leaves its rings on open water, never on the banks', () => {
    for (const level of rivers) {
      const fx = new WeatherFx(level, THEMES[level.theme], weatherLook(level.weather));
      const terrain = new Terrain(level.terrain);
      // A picture much wider than the river, so that most drops fall on the banks.
      const cam = new Camera();
      cam.width = 1366;
      cam.height = 1024;
      cam.scale = 14;
      cam.cx = 10;
      cam.cy = 0;
      let rings = 0;
      for (let i = 0; i < 240; i++) {
        fx.update(1 / 60, i / 60, 8, cam);
        const ripples = (fx as unknown as { ripples: { x: number }[] }).ripples;
        rings += ripples.length;
        // Half a metre of water on each side: a ring spreads that far before it fades.
        for (const r of ripples) {
          for (const x of [r.x - 0.5, r.x, r.x + 0.5]) expect(terrain.groundY(x), `${level.id}: a ring at x = ${r.x.toFixed(1)}`).toBeLessThan(level.water!.level);
        }
      }
      expect(rings, level.id).toBeGreaterThan(0);
    }
  });
});
