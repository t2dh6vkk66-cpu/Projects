import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { heightLacking } from '../src/sim/coasting';
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { Design, DesignMember } from '../src/sim/types';
import { vehicleMass } from '../src/sim/vehicles';
import { GRAVITY, World, courseHeight } from '../src/sim/world';

// Courses of 130 m run several times over in a test.
vi.setConfig({ testTimeout: 60000 });

const level = (id: string): LevelDef => LEVELS.find((l) => l.id === id)!;
const load = (world: World, i = 0) => world.vehicles[i].wLoad.reduce((sum, l) => sum + l, 0) / (vehicleMass(world.vehicles[i].spec) * GRAVITY);

describe('the mine', () => {
  const mine = LEVELS.filter((l) => l.world === 9);

  it('is made of long courses with real relief, run by tubs that coast', () => {
    expect(mine.length).toBeGreaterThanOrEqual(1);
    for (const l of mine) {
      const course = l.course!;
      const first = l.vehicles[0];
      const heights = course.filter(([x]) => x >= first.x && x <= first.goalX).map(([, y]) => y);
      expect(first.goalX - first.x, l.id).toBeGreaterThanOrEqual(100);
      expect(first.goalX - first.x, l.id).toBeLessThanOrEqual(155);
      expect(Math.max(...heights) - Math.min(...heights), l.id).toBeGreaterThanOrEqual(15);
      expect(Math.max(...heights) - Math.min(...heights), l.id).toBeLessThanOrEqual(32);
    }
  });
});

describe('the incline', () => {
  const site = level('le-plan-incline');
  // The hollow, from wall to wall, and the line of the reference deck across it.
  const dip: [number, number][] = [
    [36, 7],
    [44, 4],
    [52, 2],
    [60, 1],
    [68, 1],
    [76, 2],
    [84, 4],
    [92, 7],
  ];

  it('is 146 m of track: down 25 m to the bottom of a hollow 56 m wide, and up 18 m to the bins', () => {
    const course = site.course!;
    const at = (x: number) => courseHeight(course, x);
    expect(at(-3)).toBeGreaterThan(25);
    expect(at(64)).toBe(1);
    expect(at(133)).toBe(19.5);
    // One in two down the incline, three in eight on either side of the hollow.
    expect(at(10) - at(12)).toBeCloseTo(1, 6);
    expect(at(34) - at(36)).toBeCloseTo(0.75, 6);
    expect(at(96) - at(94)).toBeCloseTo(0.75, 6);
    const deck = site.solution.members.filter((m) => m.mat === 'road');
    expect(deck.filter((m) => m.x1 >= 36).length).toBe(28);
    expect(deck.filter((m) => m.x2 <= 16).length).toBe(6);
  });

  it('takes the loaded tub down at over 70 km/h and up again with speed to spare, never much heavier than twice its weight', () => {
    const world = new World(site, site.solution);
    const tub = world.vehicles[0];
    let fastest = 0;
    let heaviest = 0;
    let knocks = 0;
    let crossing = NaN;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      fastest = Math.max(fastest, Math.hypot(tub.vx, tub.vy));
      if (tub.x > 30 && tub.x < 96) heaviest = Math.max(heaviest, load(world));
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
      if (tub.state === 'arrived' && Number.isNaN(crossing)) crossing = Math.hypot(tub.vx, tub.vy);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    expect(fastest).toBeGreaterThan(19.5);
    expect(fastest).toBeLessThan(21);
    // Each turn of the deck is a small blow: up to two and a half times its weight, never the body on the deck.
    expect(heaviest).toBeGreaterThan(1.8);
    expect(heaviest).toBeLessThan(3.2);
    expect(knocks).toBe(0);
    // At the top it still has the speed of a metre of height or more.
    expect(crossing).toBeGreaterThan(4);
    expect(crossing).toBeLessThan(6.5);
  });

  /**
   * The hollow crossed on a deck of a given line, held by a post under every joint from rock that is
   * not there, and that nothing can break: only the shape of the road is on trial. Returns how the run ends.
   */
  function across(line: [number, number][]) {
    const b = new Blueprint(site.anchors);
    b.road(4, 22, 16, 16);
    for (let i = 1; i < line.length; i++) b.road(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]);
    const members: DesignMember[] = b.build().members;
    const extra: { x: number; y: number }[] = [];
    const seen = new Set<string>();
    for (const m of members.slice()) {
      for (const [x, y] of [
        [m.x1, m.y1],
        [m.x2, m.y2],
      ]) {
        if (seen.has(x + ',' + y) || site.anchors.some((a) => a.x === x && a.y === y)) continue;
        seen.add(x + ',' + y);
        extra.push({ x, y: y - 2.5 });
        members.push({ x1: x, y1: y - 2.5, x2: x, y2: y, mat: 'steel' });
      }
    }
    const world = new World({ ...site, anchors: [...site.anchors, ...extra] }, { members, floats: [] }, { unbreakable: true });
    const tub = world.vehicles[0];
    let heaviest = 0;
    let knocks = 0;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      if (tub.x > 30 && tub.x < 96) heaviest = Math.max(heaviest, load(world));
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
    }
    return { status: world.status, reason: world.failReason, heaviest, knocks, lacking: heightLacking(world), reached: courseHeight(site.course!, tub.progress) };
  }

  it('is lost on a deck that crosses the hollow straight and level: a blow at each end, and the tub never sees the top', () => {
    const straight = across([
      [36, 7],
      [92, 7],
    ]);
    expect(straight.status).toBe('failed');
    // It arrives going down at three in eight and is thrown level at once: five times its weight, its body on
    // the deck. It ends on its side, or stops metres short of the top.
    expect(['spent', 'flipped']).toContain(straight.reason);
    expect(straight.heaviest).toBeGreaterThan(4);
    expect(straight.knocks).toBeGreaterThan(0);
    // What the result sheet would say: how much higher the track still climbed.
    expect(straight.lacking).toBeGreaterThan(1.5);
    expect(straight.reached).toBeLessThan(18);
  });

  it('is lost, too, on a deck that turns by a quarter at a time; won when it turns by an eighth', () => {
    // Five strokes: the slope changes by 1/4 at four joints.
    const coarse = across([
      [36, 7],
      [44, 4],
      [52, 3],
      [76, 3],
      [84, 4],
      [92, 7],
    ]);
    expect(coarse.status).toBe('failed');
    expect(coarse.reason).toBe('spent');
    expect(coarse.heaviest).toBeGreaterThan(4);
    expect(coarse.lacking).toBeGreaterThan(0.2);
    // The line of the reference bridge: seven strokes, an eighth at each turn.
    const fine = across(dip);
    expect(fine.status).toBe('success');
    expect(fine.heaviest).toBeLessThan(3.2);
    expect(fine.knocks).toBe(0);
  });

  it('breaks wooden struts on the way up, where the tub weighs most, and not on the way down', () => {
    // The reference bridge with every short strut of the hollow in wood.
    const allWood: Design = { members: site.solution.members.map((m) => (m.mat === 'steel' && Math.abs(m.x2 - m.x1) === 2 ? { ...m, mat: 'wood' as const } : m)), floats: [] };
    expect(allWood.members.filter((m, i) => m.mat !== site.solution.members[i].mat).length).toBe(9);
    const run = runDesign(site, allWood, 60);
    expect(run.breaks.length).toBeGreaterThan(0);
    const first = allWood.members[run.breaks[0].source];
    expect(first.mat).toBe('wood');
    expect(run.breaks[0].mode).toBe('buckling');
    expect(Math.min(first.x1, first.x2)).toBeGreaterThanOrEqual(60);
    // In the reference bridge the wooden struts of the way down have room to spare.
    const ref = runDesign(site, site.solution, 60);
    site.solution.members.forEach((m, i) => {
      if (m.mat === 'wood' && Math.min(m.x1, m.x2) >= 36) expect(ref.peaks[i], `${m.x1},${m.y1} → ${m.x2},${m.y2}`).toBeLessThan(0.8);
    });
  });
});
