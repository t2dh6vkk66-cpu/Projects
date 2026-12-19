import { describe, expect, it } from 'vitest';
import { openingView } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { Camera, type Insets } from '../src/game/camera';
import { meetingFraming } from '../src/game/meeting';
import { World } from '../src/sim/world';

describe('the view of a road driven both ways', () => {
  const crossing = LEVELS.find((l) => l.id === 'le-croisement')!;
  const insets: Insets = { top: 64, right: 12, bottom: 96, left: 12 };
  /** A phone on its side, and a tablet. */
  const screens: [number, number][] = [
    [852, 393],
    [1366, 1024],
  ];
  const camera = (width: number, height: number) => {
    const cam = new Camera();
    cam.width = width;
    cam.height = height;
    return cam;
  };
  /** Screen abscissa and height of a world point under a framing. */
  const onScreen = (cam: Camera, f: { cx: number; cy: number; scale: number }, x: number, y: number) => ({ x: cam.width / 2 + (x - f.cx) * f.scale, y: cam.height / 2 - (y - f.cy) * f.scale });

  it('is the whole site while the convoys wait on their banks, and again once they have changed banks', () => {
    for (const [w, h] of screens) {
      const cam = camera(w, h);
      const home = cam.framing(openingView(crossing), insets);
      const world = new World(crossing, crossing.solution);
      expect(meetingFraming(cam, insets, world.vehicles, home)).toEqual(home);
      while (world.status === 'running' && world.time < 60) world.advance(0.1);
      expect(world.status).toBe('success');
      expect(meetingFraming(cam, insets, world.vehicles, home)).toEqual(home);
    }
  });

  it('draws in on the meeting: both lorries and those that follow them, on the span they meet on, twice as large', () => {
    for (const [w, h] of screens) {
      const cam = camera(w, h);
      const home = cam.framing(openingView(crossing), insets);
      const world = new World(crossing, crossing.solution);
      let closest = home;
      let before = home.scale;
      while (world.status === 'running' && world.time < 60) {
        world.advance(0.1);
        const f = meetingFraming(cam, insets, world.vehicles, home);
        // Never wider than the site, never closer than the bridge can be read at.
        expect(f.scale).toBeGreaterThanOrEqual(home.scale);
        expect(f.scale).toBeLessThanOrEqual(home.scale * 2.4 + 1e-9);
        // No jump from one instant to the next: a tenth of a second changes the scale by a few per cent at most.
        expect(Math.abs(f.scale / before - 1)).toBeLessThan(0.08);
        before = f.scale;
        if (f.scale > closest.scale) closest = f;
        // Drawn in, it holds every vehicle whole in the free part of the screen. (At the scale of the site, those
        // that follow the lorries wait out of the picture, as on any long course.)
        if (f.scale < home.scale * 1.25) continue;
        for (const v of world.vehicles) {
          for (const end of [-1, 1]) {
            const p = onScreen(cam, f, v.x + (end * v.spec.length) / 2, v.y);
            expect(p.x).toBeGreaterThan(insets.left);
            expect(p.x).toBeLessThan(w - insets.right);
            expect(p.y).toBeGreaterThan(insets.top);
            expect(p.y).toBeLessThan(h - insets.bottom);
          }
        }
      }
      expect(closest.scale).toBeGreaterThan(home.scale * 2);
      // At its closest, the middle of the summit span is near the middle of the screen.
      const summit = onScreen(cam, closest, 49, 7);
      expect(Math.abs(summit.x - w / 2)).toBeLessThan(0.12 * w);
    }
  });

  it('lets go of a vehicle that has fallen', () => {
    const cam = camera(852, 393);
    const home = cam.framing(openingView(crossing), insets);
    const world = new World(crossing, { members: [], floats: [] });
    while (world.status === 'running' && world.time < 20) world.advance(0.1);
    expect(world.status).toBe('failed');
    const fallen = world.vehicles.filter((v) => v.state === 'failed');
    expect(fallen.length).toBeGreaterThan(0);
    const f = meetingFraming(cam, insets, world.vehicles, home);
    // The view does not dive into the river after it.
    expect(f.cy).toBeGreaterThan(home.cy - 6);
  });
});
