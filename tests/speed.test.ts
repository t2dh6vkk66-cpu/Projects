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

describe('the ramp', () => {
  const site = level('le-tremplin');
  /** The reference bridge with another ramp at the edge of the ravine: a deck along a line, held so that it cannot fail. */
  function withRamp(line: [number, number][], breakable = false) {
    const rest = site.solution.members.filter((m) => Math.max(m.x1, m.x2) <= 40 || Math.min(m.x1, m.x2) >= 100);
    const members: DesignMember[] = [...rest];
    const anchors = [...site.anchors];
    for (let i = 1; i < line.length; i++) {
      const [x1, y1] = line[i - 1];
      const [x2, y2] = line[i];
      const n = Math.round((x2 - x1) / 2);
      for (let k = 0; k < n; k++) {
        const at = (u: number): [number, number] => [x1 + (x2 - x1) * u, Math.round((y1 + (y2 - y1) * u) * 1000) / 1000];
        const [ax, ay] = at(k / n);
        const [bx, by] = at((k + 1) / n);
        members.push({ x1: ax, y1: ay, x2: bx, y2: by, mat: 'road' }, { x1: bx, y1: by - 3, x2: bx, y2: by, mat: 'steel' });
        anchors.push({ x: bx, y: by - 3 });
      }
    }
    return fly({ ...site, anchors }, { members, floats: [] }, !breakable);
  }

  /** Runs a bridge and follows the first flight past the edge of the ravine. */
  function fly(on: LevelDef, design: Design, unbreakable = false) {
    const world = new World(on, design, { unbreakable });
    const tub = world.vehicles[0];
    const weight = vehicleMass(tub.spec) * GRAVITY;
    let from = NaN;
    let to = NaN;
    let off = { vx: 0, vy: 0 };
    let down = { vx: 0, vy: 0 };
    let airborne = 0;
    let landing = 0;
    let foot = 0;
    let knocks = 0;
    let landedAt = NaN;
    let verdictInAir = false;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
      const carried = tub.wLoad.reduce((sum, l) => sum + l, 0) / weight;
      if (tub.x > 30 && tub.x < 46 && Number.isNaN(from)) foot = Math.max(foot, carried);
      if (tub.x > 40 && Number.isNaN(to)) {
        if (carried < 0.03) {
          if (Number.isNaN(from)) {
            from = tub.x;
            off = { vx: tub.vx, vy: tub.vy };
          }
          airborne += world.dt;
          down = { vx: tub.vx, vy: tub.vy };
          if (world.status !== 'running') verdictInAir = true;
        } else if (airborne > 0.2) {
          to = tub.x;
          landedAt = world.time;
        }
      }
      if (!Number.isNaN(landedAt) && world.time < landedAt + 0.6) landing = Math.max(landing, carried);
    }
    return { world, tub, from, to, off, down, airborne, landing, foot, knocks, verdictInAir, status: world.status, reason: world.failReason };
  }

  it('is a site of 155 m: down 16 m, a ravine of 14 m that cannot be bridged within the budget, a landing hill, and up 13 m', () => {
    const course = site.course!;
    const at = (x: number) => courseHeight(course, x);
    expect(at(-3)).toBeGreaterThan(29);
    expect(at(40)).toBe(17);
    expect(at(54)).toBeCloseTo(17.95, 6);
    expect(at(126)).toBe(23);
    expect(site.flights).toEqual([[46, 54]]);
    // The hill comes down more and more steeply for 8 m, then eases into the hollow.
    const slopes = [54, 56, 58, 60].map((x) => (at(x + 2) - at(x)) / 2);
    for (let i = 1; i < slopes.length; i++) expect(slopes[i]).toBeLessThan(slopes[i - 1]);
    expect(slopes[3]).toBeCloseTo(-0.5, 6);
    expect((at(80) - at(78)) / 2).toBeGreaterThan(-0.12);
  });

  it('throws the loaded tub 14 m further and 2 m lower, onto the slope of the hill: no blow to speak of, and speed left for the climb', () => {
    const f = fly(site, site.solution);
    expect(f.status).toBe('success');
    expect(f.world.breaks.length).toBe(0);
    // Off the lip at 13.5 m/s, and flatter than the ramp: its nose has begun to drop (the ramp climbs at 0.25).
    expect(Math.hypot(f.off.vx, f.off.vy)).toBeGreaterThan(13);
    expect(Math.hypot(f.off.vx, f.off.vy)).toBeLessThan(14);
    expect(f.off.vy / f.off.vx).toBeGreaterThan(0.1);
    expect(f.off.vy / f.off.vx).toBeLessThan(0.22);
    // Nearly a second in the air; nothing is decided while it flies.
    expect(f.airborne).toBeGreaterThan(0.7);
    expect(f.airborne).toBeLessThan(1.2);
    expect(f.verdictInAir).toBe(false);
    expect(f.to - f.from).toBeGreaterThan(10);
    expect(f.to - f.from).toBeLessThan(16);
    // It comes down at about one in two onto a hill that goes down at four in ten there.
    expect(f.to).toBeGreaterThan(56);
    expect(f.to).toBeLessThan(63);
    expect(f.down.vy / f.down.vx).toBeLessThan(-0.35);
    expect(f.down.vy / f.down.vx).toBeGreaterThan(-0.7);
    expect(f.landing).toBeLessThan(2.8);
    expect(f.knocks).toBe(0);
  });

  it('has to be a ramp: none, a level one or a short one, and the tub falls into the ravine or hits the knoll', () => {
    const rest: Design = { members: site.solution.members.filter((m) => Math.max(m.x1, m.x2) <= 40 || Math.min(m.x1, m.x2) >= 100), floats: [] };
    const none = fly(site, rest);
    expect(none.status).toBe('failed');
    expect(none.reason).toBe('fall');
    const level4 = withRamp([
      [40, 17],
      [44, 17],
    ]);
    expect(level4.status).toBe('failed');
    expect(level4.reason).toBe('fall');
    // Four metres at one in four: it reaches the knoll, and hits its edge.
    const short = withRamp([
      [40, 17],
      [44, 18],
    ]);
    expect(short.status).toBe('failed');
    expect(short.tub.x).toBeLessThan(56);
  });

  it('must not throw it too far: past the slope the hill flattens, the tub lands hard and has no speed left for the climb', () => {
    const reference = withRamp([
      [40, 17],
      [46, 18.5],
    ]);
    expect(reference.status).toBe('success');
    for (const line of [
      // Longer: ten metres at one in four.
      [
        [40, 17],
        [50, 19.5],
      ],
      // Steeper: one in two, for four metres and for six.
      [
        [40, 17],
        [44, 19],
      ],
      [
        [40, 17],
        [46, 20],
      ],
    ] as [number, number][][]) {
      const far = withRamp(line);
      expect(far.to).toBeGreaterThan(reference.to + 2);
      // It comes down steeper than the hill is there, and hits it: over five times its weight on its wheels, or its body on the ground.
      expect(far.down.vy / far.down.vx).toBeLessThan(-0.85);
      expect(far.landing > reference.landing + 1.2 || far.knocks > 0).toBe(true);
      expect(far.status).toBe('failed');
      expect(far.reason).toBe('spent');
    }
    // And a steep ramp is a blow at its foot, where the track turns at once: nearly four times the weight, against two.
    const steep = withRamp([
      [40, 17],
      [44, 19],
    ]);
    expect(steep.foot).toBeGreaterThan(3.3);
    expect(reference.foot).toBeLessThan(2.2);
  });
});

describe('the landing', () => {
  const site = level('la-reception');
  /** Runs a bridge and follows the flight from the lip of rock. */
  function fly(on: LevelDef, design: Design, unbreakable = false) {
    const world = new World(on, design, { unbreakable });
    const tub = world.vehicles[0];
    const weight = vehicleMass(tub.spec) * GRAVITY;
    let airborne = 0;
    let to = NaN;
    let landedAt = NaN;
    let down = { vx: 0, vy: 0 };
    let landing = 0;
    let knocks = 0;
    let verdictInAir = false;
    let lowest = Infinity;
    const lip = tub.spec.wheelRadius - tub.spec.axleY + 18.5;
    while (world.status === 'running' && world.time < 60) {
      world.step();
      for (const e of world.events) if (e.type === 'impact') knocks++;
      world.events.length = 0;
      const carried = tub.wLoad.reduce((sum, l) => sum + l, 0) / weight;
      if (tub.x > 44 && Number.isNaN(to)) {
        if (carried < 0.03) {
          airborne += world.dt;
          down = { vx: tub.vx, vy: tub.vy };
          lowest = Math.min(lowest, tub.y - lip);
          if (world.status !== 'running') verdictInAir = true;
        } else if (airborne > 0.3) {
          to = tub.x;
          landedAt = world.time;
        }
      }
      if (!Number.isNaN(landedAt) && world.time < landedAt + 0.6) landing = Math.max(landing, carried);
    }
    // Speed across a deck that goes down at 1 in 2, and across a level one.
    const across = Math.abs(down.vy + 0.5 * down.vx) / Math.hypot(1, 0.5);
    return { world, tub, airborne, to, down, across, fall: -lowest, landing, knocks, verdictInAir, status: world.status, reason: world.failReason, landedAt };
  }
  /** The reference bridge with another landing: a deck along a line, on posts from rock that is not there, that nothing can break. */
  function withLanding(line: [number, number][]) {
    const members: DesignMember[] = site.solution.members.filter((m) => Math.max(m.x1, m.x2) <= 44 || Math.min(m.x1, m.x2) >= 100);
    const anchors = [...site.anchors];
    for (let i = 1; i < line.length; i++) {
      const [x1, y1] = line[i - 1];
      const [x2, y2] = line[i];
      const n = Math.round((x2 - x1) / 2);
      for (let k = 0; k < n; k++) {
        const at = (u: number): [number, number] => [x1 + (x2 - x1) * u, Math.round((y1 + (y2 - y1) * u) * 1000) / 1000];
        const [ax, ay] = at(k / n);
        const [bx, by] = at((k + 1) / n);
        members.push({ x1: ax, y1: ay, x2: bx, y2: by, mat: 'road' });
        if (!anchors.some((a) => a.x === bx && a.y === by)) {
          members.push({ x1: bx, y1: by - 2.5, x2: bx, y2: by, mat: 'steel' });
          anchors.push({ x: bx, y: by - 2.5 });
        }
      }
    }
    return fly({ ...site, anchors }, { members, floats: [] }, true);
  }

  it('is a site of 157 m where the rock is the ramp: a lip, 23 m of void with two needles in it, and a bank 7.5 m lower', () => {
    const course = site.course!;
    const at = (x: number) => courseHeight(course, x);
    expect(at(44)).toBe(18.5);
    expect(at(67)).toBe(11);
    expect(site.flights).toEqual([[44, 54.5]]);
    // The track climbs at 1 in 4 to the lip; the reference landing comes down at 1 in 2.
    expect(at(44) - at(40)).toBeCloseTo(1, 6);
    expect(at(55) - at(57)).toBeCloseTo(1, 6);
    expect(at(141)).toBe(23);
  });

  it('catches the loaded tub 18 m from the lip and nearly 6 m lower, along its flight: a blow of four times its weight, and it rolls on', () => {
    const f = fly(site, site.solution);
    expect(f.status).toBe('success');
    expect(f.world.breaks.length).toBe(0);
    expect(f.verdictInAir).toBe(false);
    expect(f.airborne).toBeGreaterThan(1.1);
    expect(f.airborne).toBeLessThan(1.6);
    expect(f.to).toBeGreaterThan(61);
    expect(f.to).toBeLessThan(66);
    expect(f.fall).toBeGreaterThan(4.5);
    // It comes down at 17 m/s and at eight in ten; the deck goes down at one in two: 3 to 4 m/s across it.
    expect(Math.hypot(f.down.vx, f.down.vy)).toBeGreaterThan(16);
    expect(f.down.vy / f.down.vx).toBeLessThan(-0.7);
    expect(f.down.vy / f.down.vx).toBeGreaterThan(-0.9);
    expect(f.across).toBeGreaterThan(2.8);
    expect(f.across).toBeLessThan(4.6);
    expect(f.landing).toBeGreaterThan(3);
    expect(f.landing).toBeLessThan(5.5);
    expect(f.knocks).toBe(0);
  });

  it('is brutal on a level deck at the height of the bank: all its falling speed at once, seventeen times its weight, and no speed left', () => {
    const along = withLanding([
      [55, 17],
      [67, 11],
    ]);
    const flat = withLanding([
      [55, 11],
      [67, 11],
    ]);
    expect(along.status).toBe('success');
    expect(along.landing).toBeLessThan(5.5);
    expect(flat.status).toBe('failed');
    // Across a level deck: its whole vertical speed.
    expect(Math.abs(flat.down.vy)).toBeGreaterThan(10.5);
    expect(flat.landing).toBeGreaterThan(12);
    expect(flat.landing).toBeGreaterThan(3 * along.landing);
    expect(flat.knocks).toBeGreaterThan(0);
  });

  it('gives way where the tub comes down when the struts under that point are of wood', () => {
    const wood: Design = { members: site.solution.members.map((m) => (m.mat === 'steel' && m.x1 > 50 && m.x1 < 70 ? { ...m, mat: 'wood' as const } : m)), floats: [] };
    const f = fly(site, wood);
    expect(f.world.breaks.length).toBeGreaterThan(0);
    const first = f.world.breaks[0];
    const piece = wood.members[first.source];
    // Within a quarter of a second of the landing, and within two joints of it.
    expect(first.t - f.landedAt).toBeGreaterThan(-0.05);
    expect(first.t - f.landedAt).toBeLessThan(0.3);
    expect(Math.min(piece.x1, piece.x2)).toBeGreaterThanOrEqual(f.to - 3);
    expect(Math.max(piece.x1, piece.x2)).toBeLessThanOrEqual(f.to + 5);
    expect(f.status).toBe('failed');
  });
});
