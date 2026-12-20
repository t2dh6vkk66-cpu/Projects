import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { Blockers, Outline, castFan, headlight, lightAt, raySegment, sunDirection, vehicleLights, type Light } from '../src/game/lighting';
import { THEMES } from '../src/game/themes';
import { Blueprint } from '../src/sim/design';
import { F_DECK, World } from '../src/sim/world';
import { gapLevel } from './helpers';

const level = (id: string) => LEVELS.find((l) => l.id === id)!;

describe('a ray against a segment', () => {
  it('stops where it meets it, and tells how far that is', () => {
    // A wall from (5,-1) to (5,3), a ray along +x from the origin.
    expect(raySegment(0, 0, 1, 0, 5, -1, 5, 3)).toBeCloseTo(5, 12);
    // Along a diagonal: the wall is met at (5,5)… which is above its top: a miss.
    expect(raySegment(0, 0, 1, 1, 5, -1, 5, 3)).toBe(Infinity);
    expect(raySegment(0, 0, Math.SQRT1_2, Math.SQRT1_2, 5, -1, 5, 6)).toBeCloseTo(5 * Math.SQRT2, 12);
  });

  it('does not see what is behind it, nor what runs alongside it', () => {
    expect(raySegment(0, 0, -1, 0, 5, -1, 5, 3)).toBe(Infinity);
    expect(raySegment(0, 0, 1, 0, 2, 1, 9, 1)).toBe(Infinity);
  });

  it('meets a segment at its very end', () => {
    expect(raySegment(0, 0, 1, 0, 4, 0, 4, 2)).toBeCloseTo(4, 12);
  });
});

describe('a fan of rays', () => {
  it('goes as far as the first thing each ray meets, or to the end of its reach', () => {
    // A near post that only the middle rays meet, and a far wall behind it.
    const segments = [3, -0.2, 3, 0.2, 8, -10, 8, 10];
    const out = new Float64Array(5);
    castFan(0, 0, 0.5, -0.5, 5, 20, segments, 2, out);
    expect(out[0]).toBeCloseTo(8 / Math.cos(0.5), 9);
    expect(out[1]).toBeCloseTo(8 / Math.cos(0.25), 9);
    expect(out[2]).toBeCloseTo(3, 9);
    expect(out[4]).toBeCloseTo(8 / Math.cos(0.5), 9);
    // Nothing in the way: the reach.
    castFan(0, 0, 2.5, 3.5, 5, 6, segments, 2, out);
    expect(Array.from(out)).toEqual([6, 6, 6, 6, 6]);
  });
});

describe('the way the sun shines', () => {
  it('is a direction: downwards, and away from the side of the sky the sun is in', () => {
    for (const theme of Object.values(THEMES)) {
      const d = sunDirection(theme.sunX, theme.sunY);
      expect(Math.hypot(d.x, d.y)).toBeCloseTo(1, 12);
      expect(d.y).toBeLessThan(-0.4);
      if (theme.sunX > 0.55) expect(d.x).toBeLessThan(0);
      if (theme.sunX < 0.45) expect(d.x).toBeGreaterThan(0);
    }
    expect(sunDirection(0.5, 0.2).x).toBeCloseTo(0, 12);
  });

  it('throws longer shadows from a sun low in the sky', () => {
    const high = sunDirection(0.8, 0.15);
    const low = sunDirection(0.8, 0.55);
    expect(Math.abs(low.x / low.y)).toBeGreaterThan(Math.abs(high.x / high.y) * 1.5);
  });
});

describe('what a light reaches', () => {
  const lamp: Light = { x: 0, y: 5, reach: 6, power: 0.8 };
  const beam: Light = { x: 0, y: 0, reach: 10, power: 1, ax: 1, ay: 0, cos: Math.cos(0.3) };

  it('is brightest at the lamp, fades with distance, and ends at its reach', () => {
    expect(lightAt(lamp, 0, 5)).toBeCloseTo(0.8, 12);
    expect(lightAt(lamp, 0, 2)).toBeCloseTo(0.8 * 0.25, 12);
    expect(lightAt(lamp, 3, 5)).toBeCloseTo(lightAt(lamp, 0, 2), 12);
    expect(lightAt(lamp, 0, -1)).toBe(0);
    expect(lightAt(lamp, 7, 5)).toBe(0);
  });

  it('stays inside its cone when it is a beam', () => {
    expect(lightAt(beam, 4, 0)).toBeGreaterThan(0.3);
    expect(lightAt(beam, 4, 1)).toBeGreaterThan(0);
    // 0.3 rad either side of the axis: at 4 m, 1.24 m.
    expect(lightAt(beam, 4, 1.3)).toBe(0);
    expect(lightAt(beam, -4, 0)).toBe(0);
  });
});

describe('the bridge as the light sees it', () => {
  const site = level('le-ravin');

  it('is every piece on the drawing board, road marked as road', () => {
    const outline = new Outline().addDesign(site.solution.members);
    expect(outline.n).toBe(site.solution.members.length);
    site.solution.members.forEach((m, i) => {
      expect(outline.deck[i]).toBe(m.mat === 'road' ? 1 : 0);
      expect(Array.from(outline.xy.subarray(i * 4, i * 4 + 4))).toEqual([m.x1, m.y1, m.x2, m.y2]);
    });
  });

  it('follows the bridge under test, and forgets what has broken', () => {
    // Eight metres of road hung in the middle from one cable, and a lorry: the cable snaps. A site of
    // its own, so that no level rebuilt one day takes this bridge away.
    const hung = gapLevel(8, 12, { vehicles: [{ type: 'truck', x: -8, goalX: 20, dir: 1 }] });
    hung.anchors.push({ x: 4, y: 5 });
    const plain = new Blueprint(hung.anchors).road(0, 0, 8, 0).add('cable', 4, 5, 4, 0).build();
    const world = new World(hung, plain);
    const whole = new Outline().addWorld(world);
    expect(whole.n).toBe(plain.members.length);
    const snapped = () => {
      for (let m = 0; m < world.nMembers; m++) if (world.mBroken[m]) return true;
      return false;
    };
    while (!snapped() && world.time < 30) world.advance(0.1);
    expect(snapped()).toBe(true);
    const after = new Outline().addWorld(world);
    let standing = 0;
    for (let m = 0; m < world.nMembers; m++) if (!world.mBroken[m]) standing++;
    // The piece that snapped is gone; its two stubs, which hang from the joints, are there.
    expect(standing).toBeLessThan(world.nMembers);
    expect(after.n).toBe(standing);
    // Where the joints are now, not where they were drawn.
    let moved = false;
    for (let i = 0, m = 0; m < world.nMembers; m++) {
      if (world.mBroken[m]) continue;
      expect(after.xy[i * 4 + 1]).toBe(world.y[world.ma[m]]);
      expect(after.deck[i]).toBe(world.mFlags[m] & F_DECK ? 1 : 0);
      if (m < whole.n && Math.abs(after.xy[i * 4 + 1] - whole.xy[m * 4 + 1]) > 0.02) moved = true;
      i++;
    }
    expect(moved).toBe(true);
  });

  it('grows when there are more pieces than it had room for', () => {
    const outline = new Outline();
    for (let i = 0; i < 700; i++) outline.add(i, 0, i + 1, 0, i % 2 === 0);
    expect(outline.n).toBe(700);
    expect(outline.xy[699 * 4]).toBe(699);
    expect(outline.deck[698]).toBe(1);
    expect(outline.clear().n).toBe(0);
  });
});

describe('a headlight', () => {
  const crossing = level('le-croisement');

  it('is at the front of the vehicle and points the way it drives, whichever way that is', () => {
    const world = new World(crossing, crossing.solution);
    const [east, west] = world.vehicles;
    expect(east.dir).toBe(1);
    expect(west.dir).toBe(-1);
    const a = headlight(east);
    const b = headlight(west);
    expect(a.x).toBeGreaterThan(east.x + east.spec.length / 2 - 0.3);
    expect(b.x).toBeLessThan(west.x - west.spec.length / 2 + 0.3);
    expect(Math.cos(a.angle)).toBeCloseTo(1, 3);
    expect(Math.cos(b.angle)).toBeCloseTo(-1, 3);
    // Both at the same height above the road they stand on.
    expect(a.y - east.y).toBeCloseTo(b.y - west.y, 6);
  });

  it('lands on the road ahead: the lower a ray points, the nearer it lands, at the height of the lamp over its tangent', () => {
    // A lorry on level ground, before a level bridge of fourteen metres on a steel truss.
    const flat = gapLevel(14, 12, { vehicles: [{ type: 'truck', x: -7, goalX: 21 }] });
    const bridge = new Blueprint(flat.anchors).road(0, 0, 14, 0);
    for (let x = 0; x < 14; x += 2) bridge.steel([x, 0], [x + 1, -2], [x + 2, 0]);
    const world = new World(flat, bridge.steel([1, -2], [13, -2]).build());
    world.advance(1.5);
    const truck = world.vehicles[0];
    const lamp = headlight(truck);
    const blockers = new Blockers().gather(truck.x, truck.y, 20, new Outline().addWorld(world), flat.terrain, world.vehicles, truck);
    expect(blockers.n).toBeGreaterThan(0);
    const ground = world.terrain.groundNear(lamp.x, lamp.y);
    const height = lamp.y - ground;
    expect(height).toBeGreaterThan(0.4);
    const out = new Float64Array(3);
    castFan(lamp.x, lamp.y, lamp.angle - 0.1, lamp.angle - 0.2, 3, 50, blockers.xy, blockers.n, out);
    // On level ground, a ray that dips by an angle a under the horizon lands at height / sin(a) from the lamp.
    // The lorry itself is never quite level: its own pitch counts.
    expect(Math.abs(lamp.angle)).toBeLessThan(0.05);
    // (Within two per cent: the far ray lands on the bridge, which sags a centimetre under its own weight.)
    expect(out[0] / (height / Math.sin(0.1 - lamp.angle))).toBeGreaterThan(0.98);
    expect(out[0] / (height / Math.sin(0.1 - lamp.angle))).toBeLessThan(1.02);
    expect(out[2] / (height / Math.sin(0.2 - lamp.angle))).toBeGreaterThan(0.98);
    expect(out[2] / (height / Math.sin(0.2 - lamp.angle))).toBeLessThan(1.02);
    expect(out[2]).toBeLessThan(out[1]);
    expect(out[1]).toBeLessThan(out[0]);
    // A ray that points up meets nothing.
    castFan(lamp.x, lamp.y, lamp.angle + 0.3, lamp.angle + 0.3, 1, 50, blockers.xy, blockers.n, out);
    expect(out[0]).toBe(50);
  });

  it('is stopped by the vehicle ahead, but not by the cars of its own train', () => {
    const metro = level('le-metro-aerien');
    const world = new World(metro, metro.solution);
    const lead = world.vehicles[0];
    const second = world.vehicles[1];
    expect(second.train).toBe(lead.train);
    // From the second car, looking forward: its own train is not in the way.
    const own = new Blockers().gather(second.x, second.y, 30, new Outline(), [], world.vehicles, second);
    expect(own.n).toBe(0);
    // A stranger at the same place would see the four sides of each of the three cars.
    const stranger = new Blockers().gather(second.x, second.y, 30, new Outline(), [], world.vehicles, null);
    expect(stranger.n).toBe(12);
    // On the canal, the car waits behind the bus: its beam ends on the back of the bus.
    const canal = level('le-canal');
    const queue = new World(canal, canal.solution);
    const [bus, car] = queue.vehicles;
    expect(bus.spec.id).toBe('bus');
    expect(car.x).toBeLessThan(bus.x);
    const lamp = headlight(car);
    const ahead = new Blockers().gather(car.x, car.y, 30, new Outline(), [], queue.vehicles, car);
    expect(ahead.n).toBe(4);
    const out = new Float64Array(1);
    castFan(lamp.x, lamp.y, lamp.angle, lamp.angle, 1, 40, ahead.xy, ahead.n, out);
    expect(out[0]).toBeCloseTo(bus.x - bus.spec.length / 2 - lamp.x, 1);
    expect(out[0]).toBeGreaterThan(2);
  });

  it('comes with the lights of a lit carriage, for what the train passes', () => {
    const metro = level('le-metro-aerien');
    const world = new World(metro, metro.solution);
    const lights: Light[] = [];
    vehicleLights(world.vehicles[0], lights);
    // The headlight, a beam; and two glows inside the carriage.
    expect(lights.length).toBe(3);
    expect(lights[0].cos).toBeDefined();
    expect(lights[1].cos).toBeUndefined();
    const car = world.vehicles[0];
    for (const l of lights.slice(1)) {
      expect(Math.abs(l.x - car.x)).toBeLessThan(car.spec.length / 2);
      expect(l.y).toBeGreaterThan(car.y + car.spec.bodyBottom);
      expect(l.y).toBeLessThan(car.y + car.spec.bodyTop);
    }
    // The cars it pulls have their windows lit, and no headlight of their own.
    const towed: Light[] = [];
    vehicleLights(world.vehicles[1], towed);
    expect(towed.length).toBe(2);
    expect(towed.every((l) => l.cos === undefined)).toBe(true);
    const plain: Light[] = [];
    vehicleLights(new World(level('le-ravin'), level('le-ravin').solution).vehicles[0], plain);
    expect(plain.length).toBe(1);
  });
});
