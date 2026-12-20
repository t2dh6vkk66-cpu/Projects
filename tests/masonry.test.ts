import { describe, expect, it } from 'vitest';
import { openedJoint } from '../src/game/stone-report';
import { Outline } from '../src/game/lighting';
import { archLine } from '../src/sim/arch';
import { Blueprint, splitLine } from '../src/sim/design';
import { OPEN_ANGLE } from '../src/sim/masonry';
import { MATERIAL_LIST, MATERIALS, type MaterialId } from '../src/sim/materials';
import type { DesignMember, LevelSim, Vec2, VehicleSpawn } from '../src/sim/types';
import { F_PRESS_ONLY, GRAVITY, SETTLE_TIME, World } from '../src/sim/world';

const r3 = (v: number) => Math.round(v * 1000) / 1000;
type Stone = 'stone' | 'ashlar';
type Shape = (x: number) => number;
/** A parabola through two springings at height `crown - rise`, with its crown in the middle. */
const parabola = (x1: number, x2: number, crown: number, rise: number): Shape => (x) => r3(crown - rise * ((2 * x - x1 - x2) / (x2 - x1)) ** 2);
/** A ring of stones along a curve, with a joint above every abscissa given. */
const ring = (mat: Stone, xs: number[], shape: Shape): DesignMember[] => xs.slice(1).map((x, i) => ({ mat, x1: xs[i], y1: shape(xs[i]), x2: x, y2: shape(x) }));
const every = (x1: number, x2: number, step = 1): number[] => Array.from({ length: Math.round((x2 - x1) / step) + 1 }, (_, i) => r3(x1 + i * step));
/** Stations along a steep curve, close enough for no stone to be longer than 1.5 m. */
function along(x1: number, x2: number, shape: Shape): number[] {
  const xs = [x1];
  let x = x1;
  while (x < x2 - 1e-6) {
    let step = Math.min(1.4, x2 - x);
    while (Math.hypot(step, shape(x + step) - shape(x)) > 1.5) step *= 0.8;
    x = r3(x + step);
    if (x2 - x < 0.25) x = x2;
    xs.push(x);
  }
  return xs;
}
/** A straight line of stones, in blocks no longer than 1.5 m. */
function course(mat: Stone, x1: number, y1: number, x2: number, y2: number): DesignMember[] {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 1.5));
  return Array.from({ length: n }, (_, i) => ({ mat, x1: r3(x1 + ((x2 - x1) * i) / n), y1: r3(y1 + ((y2 - y1) * i) / n), x2: r3(x1 + ((x2 - x1) * (i + 1)) / n), y2: r3(y1 + ((y2 - y1) * (i + 1)) / n) }));
}
const deck = (x1: number, x2: number, y = 0): DesignMember[] => Array.from({ length: (x2 - x1) / 2 }, (_, i) => ({ mat: 'road' as MaterialId, x1: x1 + 2 * i, y1: y, x2: x1 + 2 * i + 2, y2: y }));
/** A post of stone under every joint of the deck, from the arch up to the road. */
const posts = (mat: Stone, x1: number, x2: number, shape: Shape, y = 0): DesignMember[] =>
  every(x1 + 2, x2 - 2, 2)
    .filter((x) => y - shape(x) > 0.3)
    .flatMap((x) => course(mat, x, shape(x), x, y));

const air = (anchors: Vec2[]): LevelSim => ({ terrain: [], anchors, vehicles: [], bounds: { minX: -60, maxX: 120, minY: -80, maxY: 80 } });
/** Two banks at height 0 with a gap between them, and a vehicle waiting on the left one. */
function site(span: number, anchors: Vec2[], vehicle: VehicleSpawn['type'] | null): LevelSim {
  const bank = (x1: number, x2: number): Vec2[] => [
    { x: x1, y: 0 },
    { x: x2, y: 0 },
    { x: x2, y: -40 },
    { x: x1, y: -40 },
  ];
  return {
    terrain: [bank(-60, 0), bank(span, span + 60)],
    anchors: [{ x: 0, y: 0 }, { x: span, y: 0 }, ...anchors],
    vehicles: vehicle ? [{ type: vehicle, x: -8, goalX: span + 12 }] : [],
    bounds: { minX: -60, maxX: span + 60, minY: -45, maxY: 30 },
  };
}
const weight = (members: DesignMember[]) => members.reduce((w, m) => w + MATERIALS[m.mat].density * GRAVITY * Math.hypot(m.x2 - m.x1, m.y2 - m.y1), 0);
/** Lets a work stand for a while: how far it has sunk, what it pushes its left supports with. */
function stand(level: LevelSim, members: DesignMember[], seconds = 8) {
  const world = new World(level, { members, floats: [] });
  const y0 = Array.from(world.y.subarray(0, world.nNodes));
  world.advance(SETTLE_TIME + seconds);
  let sunk = 0;
  // Only the joints it was built with: a piece that breaks makes new ones.
  for (let i = 0; i < y0.length; i++) sunk = Math.max(sunk, y0[i] - world.y[i]);
  const mid = (Math.min(...level.anchors.map((a) => a.x)) + Math.max(...level.anchors.map((a) => a.x))) / 2;
  let thrust = 0;
  for (let i = 0; i < world.nNodes; i++) if (world.fixed[i] && world.x[i] < mid) thrust += world.rx[i];
  return { world, sunk, thrust };
}
function cross(level: LevelSim, members: DesignMember[], hz?: number) {
  const world = new World(level, { members, floats: [] }, { hz });
  const built = world.nMembers;
  // How hard the stones were pressed, over what crushes them: the joints are another matter.
  let crush = 0;
  while (world.status === 'running' && world.time < 60) {
    world.step();
    for (let m = 0; m < built; m++) if (world.mFlags[m] & F_PRESS_ONLY) crush = Math.max(crush, -world.mForce[m] / MATERIAL_LIST[world.mMat[m]].crushMax);
  }
  let widest = 0;
  const joints = world.masonry!;
  for (let b = 0; b < joints.n; b++) widest = Math.max(widest, joints.widest[b]);
  // The load of a stone: that of its joints, or its crushing where that is the greater.
  let stone = 0;
  for (let m = 0; m < built; m++) if (world.mFlags[m] & F_PRESS_ONLY) stone = Math.max(stone, world.mPeak[m]);
  return { world, widest, stone, crush };
}

describe('stone', () => {
  it('pushes back when pressed and holds nothing when pulled', () => {
    // Two stones stood on an anchor: each is pressed by what is above it.
    const column: DesignMember[] = [
      { mat: 'stone', x1: 0, y1: 0, x2: 0, y2: 1.5 },
      { mat: 'stone', x1: 0, y1: 1.5, x2: 0, y2: 3 },
    ];
    const stood = new World(air([{ x: 0, y: 0 }]), { members: column, floats: [] });
    stood.advance(SETTLE_TIME + 2);
    const half = 0.75 * MATERIALS.stone.density * GRAVITY;
    // (To within the few kilograms the engine gives each joint.)
    expect(-stood.mForce[0] / (3 * half)).toBeGreaterThan(0.99);
    expect(-stood.mForce[0] / (3 * half)).toBeLessThan(1.04);
    expect(-stood.mForce[1] / half).toBeGreaterThan(0.99);
    expect(-stood.mForce[1] / half).toBeLessThan(1.05);
    // The same two stones hung from an anchor: nothing holds them, the joints open and they fall.
    const hung = new World(air([{ x: 0, y: 3 }]), { members: column, floats: [] });
    hung.advance(SETTLE_TIME + 1);
    expect(Math.abs(hung.mForce[0])).toBeLessThan(1e-6);
    expect(Math.abs(hung.mForce[1])).toBeLessThan(1e-6);
    let lowest = Infinity;
    for (let n = 0; n < hung.nNodes; n++) lowest = Math.min(lowest, hung.y[n]);
    expect(lowest).toBeLessThan(-1);
  });

  it('carries its own weight as an arch of three stones: the supports bear it all, and push back as hard as each other', () => {
    const members: DesignMember[] = [
      { mat: 'stone', x1: 0, y1: 0, x2: 1.2, y2: 1 },
      { mat: 'stone', x1: 1.2, y1: 1, x2: 2.8, y2: 1 },
      { mat: 'stone', x1: 2.8, y1: 1, x2: 4, y2: 0 },
    ];
    const { world, sunk } = stand(
      air([
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ]),
      members,
      3,
    );
    expect(sunk).toBeLessThan(0.01);
    let lift = 0;
    let push = 0;
    for (let n = 0; n < world.nNodes; n++) {
      if (!world.fixed[n]) continue;
      lift += world.ry[n];
      push += world.rx[n];
    }
    // All of the weight goes down into the two supports (the joints themselves weigh a few kilograms each).
    expect(lift / weight(members)).toBeGreaterThan(1);
    expect(lift / weight(members)).toBeLessThan(1.03);
    expect(Math.abs(push)).toBeLessThan(5);
    for (let m = 0; m < 3; m++) expect(world.mForce[m]).toBeLessThan(-3000);
    expect(world.masonry!.openNow).toBe(0);
  });

  it('pushes its supports apart the harder the flatter the arch: half the rise, twice the thrust', () => {
    const thrust = (rise: number) => {
      const shape = parabola(0, 24, rise, rise);
      const members = ring('stone', along(0, 24, shape), shape);
      const r = stand(
        air([
          { x: 0, y: 0 },
          { x: 24, y: 0 },
        ]),
        members,
      );
      expect(r.sunk).toBeLessThan(0.1);
      // A weight spread evenly along the span would push W·L/(8·f); the haunches of a ring weigh a little more than its crown.
      expect(r.thrust / ((weight(members) * 24) / (8 * rise))).toBeGreaterThan(0.85);
      expect(r.thrust / ((weight(members) * 24) / (8 * rise))).toBeLessThan(1.02);
      return r.thrust;
    };
    const [flat, middling, tall] = [3, 6, 12].map(thrust);
    expect(flat / middling).toBeGreaterThan(1.7);
    expect(flat / middling).toBeLessThan(2);
    expect(middling / tall).toBeGreaterThan(1.5);
  });

  it('pushes four times as hard when it is twice as wide and rises as high', () => {
    // A ring alone, of the same stone: twice the span is twice the weight, carried twice as far from the supports.
    const thrust = (span: number) => {
      const shape = parabola(0, span, 6, 6);
      const members = ring('stone', along(0, span, shape), shape);
      const r = stand(
        air([
          { x: 0, y: 0 },
          { x: span, y: 0 },
        ]),
        members,
      );
      expect(r.sunk).toBeLessThan(0.1);
      return r.thrust;
    };
    const ratio = thrust(32) / thrust(16);
    // A little under four: the narrow ring is the steeper, and has more stone for each metre it spans.
    expect(ratio).toBeGreaterThan(3.2);
    expect(ratio).toBeLessThan(4.1);
  });

  it('holds at a joint no more moment than the thrust times half the depth of the stone', () => {
    const shape = parabola(0, 24, -1, 3);
    const members = [...ring('stone', every(0, 24), shape), ...posts('stone', 0, 24, shape), ...deck(0, 24)];
    const world = new World(
      site(
        24,
        [
          { x: 0, y: -4 },
          { x: 24, y: -4 },
        ],
        'wagon',
      ),
      { members, floats: [] },
    );
    const joints = world.masonry!;
    let pressed = 0;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      for (let b = 0; b < joints.n; b++) {
        const m1 = joints.m1[b];
        const thrust = Math.max(0, Math.min(-world.mForce[joints.m2[b]], m1 >= 0 ? -world.mForce[m1] : Infinity));
        expect(Math.abs(joints.moment[b])).toBeLessThanOrEqual(joints.half[b] * thrust + 1e-6);
        if (Math.abs(joints.moment[b]) > 0.5 * joints.half[b] * thrust && thrust > 1000) pressed++;
      }
    }
    expect(world.status).toBe('success');
    // And the wagon did ask for it: joints have held more than half of what they can.
    expect(pressed).toBeGreaterThan(100);
  });

  it('lets a half circle of thin stones fall under its own weight, and one of great blocks stand', () => {
    const shape: Shape = (x) => r3(Math.sqrt(Math.max(0, 144 - (x - 12) ** 2)));
    const anchors = [
      { x: 0, y: 0 },
      { x: 24, y: 0 },
    ];
    const xs = along(0, 24, shape);
    // 0.8 m of depth for 12 m of radius is a fifteenth: the old rule asks for a tenth at least.
    expect(stand(air(anchors), ring('stone', xs, shape)).sunk).toBeGreaterThan(5);
    const stout = stand(air(anchors), ring('ashlar', xs, shape));
    expect(stout.sunk).toBeLessThan(0.15);
    expect(stout.world.masonry!.openNow).toBe(0);
  });

  it('is opened by a wagon at the haunch when its stones are thin, and not when they are deep', () => {
    const shape = parabola(0, 24, -1, 6);
    const anchors = [
      { x: 0, y: -7 },
      { x: 24, y: -7 },
    ];
    const bridge = (mat: Stone) => [...ring(mat, every(0, 24), shape), ...posts('stone', 0, 24, shape), ...deck(0, 24)];
    const light = cross(site(24, anchors, 'cart'), bridge('stone'));
    expect(light.world.status).toBe('success');
    expect(light.widest).toBeLessThan(OPEN_ANGLE);
    const thin = cross(site(24, anchors, 'wagon'), bridge('stone'));
    expect(thin.world.status).toBe('failed');
    expect(thin.world.masonry!.first).toBeGreaterThanOrEqual(0);
    // Nothing was crushed: the stones were at a fifth of their strength when the arch turned into a
    // mechanism. Their load said so all the same: it is that of the joints, and they were at their limit.
    expect(thin.crush).toBeLessThan(0.3);
    expect(thin.stone).toBeGreaterThan(0.99);
    const deep = cross(site(24, anchors, 'wagon'), bridge('ashlar'));
    expect(deep.world.status).toBe('success');
    expect(deep.widest).toBeLessThan(OPEN_ANGLE);
    expect(deep.world.breaks.length).toBe(0);
  });

  it('stands as two arches on a pier, and pushes the pier over when one of them is missing', () => {
    const left = parabola(0, 16, -1, 4);
    const right = parabola(16, 32, -1, 4);
    const anchors = [
      { x: 0, y: -5 },
      { x: 32, y: -5 },
      { x: 16, y: -13 },
    ];
    const pier = [...course('ashlar', 16, -13, 16, -5), ...course('ashlar', 16, -5, 16, 0)];
    const one = [...ring('ashlar', every(0, 16), left), ...posts('stone', 0, 16, left)];
    const other = [...ring('ashlar', every(16, 32), right), ...posts('stone', 16, 32, right)];
    const both = cross(site(32, anchors, 'wagon'), [...pier, ...one, ...other, ...deck(0, 32)]);
    expect(both.world.status).toBe('success');
    expect(both.world.breaks.length).toBe(0);
    const alone = stand(site(32, anchors, null), [...pier, ...one, ...deck(0, 16)], 6);
    expect(alone.sunk).toBeGreaterThan(3);
  });

  it('tells the same story at twice the rate', () => {
    const shape = parabola(0, 24, -1, 3);
    const members = [...ring('stone', every(0, 24), shape), ...posts('stone', 0, 24, shape), ...deck(0, 24)];
    const level = site(
      24,
      [
        { x: 0, y: -4 },
        { x: 24, y: -4 },
      ],
      'wagon',
    );
    const game = cross(level, members);
    const fine = cross(level, members, 4800);
    expect(fine.world.status).toBe(game.world.status);
    expect(Math.abs(fine.world.endTime - game.world.endTime)).toBeLessThan(0.1);
    for (let m = 0; m < game.world.nMembers; m++) expect(Math.abs(fine.world.mPeak[m] - game.world.mPeak[m])).toBeLessThan(0.02);
    expect(Math.abs(fine.widest - game.widest)).toBeLessThan(0.004);
  });
});

/** An arch as the player draws it: a stroke of stone from each springing to the crown, a post under every other joint of the road. */
function drawn(mat: Stone, span: number, rise: number, road: boolean): DesignMember[] {
  const foot = -1 - rise;
  const b = new Blueprint([
    { x: 0, y: 0 },
    { x: span, y: 0 },
    { x: 0, y: foot },
    { x: span, y: foot },
  ]);
  if (road) b.road(0, 0, span, 0);
  b.add(mat, 0, foot, span / 2, -1).add(mat, span / 2, -1, span, foot);
  if (road) {
    for (let x = 2; x < span; x += 2) {
      const y = r3(-1 - rise * ((2 * x - span) / span) ** 2);
      if (-y > 0.3) b.add('stone', x, y, x, 0);
    }
  }
  return b.build().members;
}
const feet = (span: number, rise: number): Vec2[] => [
  { x: 0, y: -1 - rise },
  { x: span, y: -1 - rise },
];

describe('the load of a stone', () => {
  it('is that of its joints: where the line of thrust passes, from the middle of the stone (0) to its edge (1)', () => {
    // A ring alone under its own weight, in the shape the stroke gives it: the thrust runs near the middle of every stone.
    const alone = new World(site(24, feet(24, 6), null), { members: drawn('stone', 24, 6, false), floats: [] });
    alone.advance(SETTLE_TIME + 6);
    const joints = alone.masonry!;
    let ring = 0;
    let foot = 0;
    for (let b = 0; b < joints.n; b++) {
      if (joints.i[b] < 0) foot = Math.max(foot, Math.abs(joints.lean[b]));
      else ring = Math.max(ring, Math.abs(joints.lean[b]));
    }
    expect(ring).toBeLessThan(0.2);
    expect(foot).toBeLessThan(0.3);
    // What the gauge reads is that, and not the crushing, which is twenty times further from its limit.
    const loads = new Float64Array(alone.nMembers);
    expect(alone.memberLoads(loads)).toBeCloseTo(Math.max(ring, foot), 6);
    let crush = 0;
    for (let m = 0; m < alone.nMembers; m++) crush = Math.max(crush, alone.mUtil[m]);
    expect(crush).toBeLessThan(0.08);
    expect(joints.loadOf(0)).toBeCloseTo(loads[0], 6);
  });

  it('goes to the edge under a cart, and comes back when the cart has gone', () => {
    const members = drawn('stone', 24, 6, true);
    const world = new World(site(24, feet(24, 6), 'cart'), { members, floats: [] });
    const joints = world.masonry!;
    world.advance(SETTLE_TIME + 1);
    let before = 0;
    for (let b = 0; b < joints.n; b++) before = Math.max(before, Math.abs(joints.lean[b]));
    let worst = 0;
    while (world.status === 'running' && world.time < 40) {
      world.step();
      for (let b = 0; b < joints.n; b++) {
        const lean = Math.abs(joints.lean[b]);
        // Never beyond the edge: there the joint opens instead.
        expect(lean).toBeLessThanOrEqual(1 + 1e-9);
        if (lean > worst) worst = lean;
      }
    }
    expect(world.status).toBe('success');
    expect(before).toBeLessThan(0.6);
    expect(worst).toBeGreaterThan(0.85);
    // The cart is on the far bank: the line is back where it was.
    world.advance(3);
    let after = 0;
    for (let b = 0; b < joints.n; b++) after = Math.max(after, Math.abs(joints.lean[b]));
    expect(Math.abs(after - before)).toBeLessThan(0.05);
    // And the peak each stone remembers is that of its joints.
    let peak = 0;
    for (let m = 0; m < members.length; m++) peak = Math.max(peak, world.mPeak[m]);
    expect(peak).toBeCloseTo(worst, 2);
  });

  it('bears on the rock stone by stone, and carries on only into the stone that lies in line with it', () => {
    // Two arches and a column on one rock, a post on a joint of the first ring.
    const anchors = [
      { x: 0, y: -8 },
      { x: 16, y: -8 },
      { x: 32, y: -8 },
      { x: 0, y: 0 },
      { x: 32, y: 0 },
    ];
    const b = new Blueprint(anchors).road(0, 0, 32, 0);
    b.add('ashlar', 0, -8, 8, -1).add('ashlar', 8, -1, 16, -8).add('ashlar', 16, -8, 24, -1).add('ashlar', 24, -1, 32, -8);
    b.add('stone', 16, -8, 16, 0).add('stone', 4, -2.75, 4, 0);
    const level: LevelSim = { terrain: [], anchors, vehicles: [], bounds: { minX: -60, maxX: 120, minY: -80, maxY: 80 } };
    const world = new World(level, b.build());
    const joints = world.masonry!;
    const at = (x: number, y: number) => {
      const found: number[] = [];
      for (let j = 0; j < joints.n; j++) if (Math.abs(world.x[joints.j[j]] - x) < 1e-6 && Math.abs(world.y[joints.j[j]] - y) < 1e-6) found.push(j);
      return found;
    };
    // On the rock in the middle: the two rings and the column, each for itself.
    const rock = at(16, -8);
    expect(rock.length).toBe(3);
    for (const j of rock) expect(joints.i[j]).toBe(-1);
    // Where the post stands on the ring: one joint, between the two stones of the ring; the post is only set down there.
    const under = at(4, -2.75);
    expect(under.length).toBe(1);
    const [one, two] = [joints.m1[under[0]], joints.m2[under[0]]];
    expect(world.mMat[one]).toBe(MATERIALS.ashlar.index);
    expect(world.mMat[two]).toBe(MATERIALS.ashlar.index);
    // Between two stones of the post: one joint, as deep as the lesser stone.
    const post = at(4, -1.375);
    expect(post.length).toBe(1);
    expect(joints.half[post[0]]).toBe(0.4);
    expect(joints.half[under[0]]).toBe(0.8);
  });

  it('leans on the pier it springs from, as on the rock; what only props the road stands on the pier without being one piece with it', () => {
    // Two arches on a pier 6 m tall, a column from the head of the pier up to the road, a post under every other joint of the road.
    const anchors = [
      { x: 0, y: -8 },
      { x: 16, y: -14 },
      { x: 32, y: -8 },
      { x: 0, y: 0 },
      { x: 32, y: 0 },
    ];
    const b = new Blueprint(anchors).road(0, 0, 32, 0);
    b.add('ashlar', 16, -14, 16, -8);
    b.add('ashlar', 0, -8, 8, -1).add('ashlar', 8, -1, 16, -8).add('ashlar', 16, -8, 24, -1).add('ashlar', 24, -1, 32, -8);
    b.add('stone', 16, -8, 16, 0);
    for (const x1 of [0, 16]) for (let x = x1 + 2; x < x1 + 16; x += 2) b.add('stone', x, r3(-1 - 7 * ((x - x1 - 8) / 8) ** 2), x, 0);
    const level: LevelSim = { terrain: [], anchors, vehicles: [], bounds: { minX: -60, maxX: 120, minY: -80, maxY: 80 } };
    const world = new World(level, b.build());
    const joints = world.masonry!;
    const upright = (a: number, c: number) => Math.abs(world.x[a] - world.x[c]) < 1e-6;
    const at = (x: number, y: number) => {
      const found: number[] = [];
      for (let j = 0; j < joints.n; j++) if (Math.abs(world.x[joints.j[j]] - x) < 1e-6 && Math.abs(world.y[joints.j[j]] - y) < 1e-6) found.push(j);
      return found;
    };
    // At the head of the pier: each ring leans on the top block of the pier; the column above makes no joint with it.
    const head = at(16, -8);
    expect(head.length).toBe(2);
    for (const j of head) {
      const [i, k] = [joints.i[j], joints.k[j]];
      // One of the two stones is the pier, below; the other a ring, to one side: never the column, above.
      expect(upright(i, joints.j[j]) !== upright(k, joints.j[j])).toBe(true);
      const pier = upright(i, joints.j[j]) ? i : k;
      expect(world.y[pier]).toBeLessThan(-8);
      expect(joints.minor[j]).toBe(0);
      expect(joints.half[j]).toBe(0.8);
    }
    expect(new Set(head.map((j) => (upright(joints.i[j], joints.j[j]) ? joints.k[j] : joints.i[j]))).size).toBe(2);
    // The joints of the column and of the post are those of props: they are left out of the load of the work.
    const column = at(16, -4);
    expect(column.length).toBe(1);
    expect(joints.minor[column[0]]).toBe(1);
    const post = at(4, -1.375);
    expect(joints.minor[post[0]]).toBe(1);
    // Those of the pier and of the rings are not.
    expect(joints.minor[at(16, -11)[0]]).toBe(0);
    expect(joints.minor[at(16, -14)[0]]).toBe(0);
    expect(joints.minor[at(4, -2.75)[0]]).toBe(0);
    // It stands, and the pier is pushed neither way: two equal arches lean on it.
    world.advance(SETTLE_TIME + 6);
    expect(joints.openNow).toBe(0);
    for (let n = 0; n < world.nNodes; n++) if (world.fixed[n] && world.x[n] === 16) expect(Math.abs(world.rx[n])).toBeLessThan(0.02 * world.ry[n]);
    // A prop's joints say nothing in the gauge: the load of the work is that of its other joints.
    const loads = new Float64Array(world.nMembers);
    const most = world.memberLoads(loads);
    let proper = 0;
    for (let j = 0; j < joints.n; j++) if (!joints.minor[j]) proper = Math.max(proper, Math.abs(joints.lean[j]));
    expect(most).toBeCloseTo(proper, 6);
  });
});

describe('a stroke of stone', () => {
  it('from a springing up to a crown is half an arch: a parabola, level at the crown, cut above every whole abscissa', () => {
    const half = archLine('stone', 0, -7, 12, -1);
    expect(half[0]).toMatchObject({ x1: 0, y1: -7 });
    expect(half[half.length - 1]).toMatchObject({ x2: 12, y2: -1 });
    for (let i = 0; i < half.length; i++) {
      const m = half[i];
      // On the curve to the millimetre, and no stone longer than an arch stone may be.
      expect(m.y2).toBeCloseTo(-1 - 6 * ((m.x2 - 12) / 12) ** 2, 3);
      expect(Math.hypot(m.x2 - m.x1, m.y2 - m.y1)).toBeLessThanOrEqual(1.5 + 1e-9);
      if (i > 0) expect([m.x1, m.y1]).toEqual([half[i - 1].x2, half[i - 1].y2]);
    }
    // A joint above every metre of span, where a post may stand; where the ring is steep, one more in between.
    const xs = new Set(half.map((m) => m.x2));
    for (let x = 1; x <= 12; x++) expect(xs.has(x)).toBe(true);
    // Level at the crown: the last stone rises a twentieth of what the first does.
    const first = half[0];
    const last = half[half.length - 1];
    expect((last.y2 - last.y1) / (last.x2 - last.x1)).toBeLessThan(0.05);
    expect((first.y2 - first.y1) / (first.x2 - first.x1)).toBeGreaterThan(0.9);
  });

  it('drawn from the crown down gives the same stones, and the two halves meet without a break of slope', () => {
    const up = archLine('ashlar', 28, -8, 14, -1);
    const down = archLine('ashlar', 14, -1, 28, -8);
    expect(down.map((m) => [m.x2, m.y2, m.x1, m.y1]).reverse()).toEqual(up.map((m) => [m.x1, m.y1, m.x2, m.y2]));
    expect(down[0]).toMatchObject({ x1: 14, y1: -1 });
    const left = archLine('ashlar', 0, -8, 14, -1);
    const slope = (m: DesignMember) => (m.y2 - m.y1) / (m.x2 - m.x1);
    expect(slope(left[left.length - 1])).toBeCloseTo(-slope(down[0]), 6);
  });

  it('is an arch only when it slopes and is longer than one block: a post is a column, a single block stays where it is put', () => {
    const anchored = () => false;
    // Sloping, and long: an arch.
    expect(splitLine('stone', 0, -7, 12, -1, anchored)!.length).toBe(archLine('stone', 0, -7, 12, -1).length);
    // Upright on the grid: blocks of a metre.
    const pier = splitLine('ashlar', 28, -8, 28, 0, anchored)!;
    expect(pier.length).toBe(8);
    expect(pier.every((m) => m.x1 === 28 && m.x2 === 28 && m.y2 - m.y1 === 1)).toBe(true);
    // Upright from a joint of an arch, off the grid: equal blocks, as few as the length of a block allows.
    const post = splitLine('stone', 4, -4.333, 4, 0, anchored)!;
    expect(post.length).toBe(3);
    for (const m of post) expect(m.y2 - m.y1).toBeCloseTo(4.333 / 3, 2);
    // One block on a slope: itself, so that a ring can be mended stone by stone.
    expect(splitLine('stone', 3, -4.75, 4, -4, anchored)).toEqual([{ mat: 'stone', x1: 3, y1: -4.75, x2: 4, y2: -4 }]);
    // Other materials are not concerned.
    expect(splitLine('wood', 0, 0, 3, 2, anchored)!.length).toBe(1);
  });
});

describe('a fall that began with a joint', () => {
  it('is told from one that began with a break: the joint that folded is named, and where it is', () => {
    const members = drawn('stone', 24, 6, true);
    const thin = new World(site(24, feet(24, 6), 'wagon'), { members, floats: [] });
    while (thin.status === 'running' && thin.time < 60) thin.step();
    expect(thin.status).toBe('failed');
    // The road did break, but after the ring had folded under it: the ring is what is named.
    expect(thin.breaks.length).toBeGreaterThan(0);
    const opened = openedJoint(thin, members)!;
    expect(opened).not.toBeNull();
    expect(opened.place).toBe('haunch');
    expect(opened.mat).toBe('stone');
    // On the side the wagon came from, a quarter of the way across, on the ring.
    expect(opened.x).toBeGreaterThanOrEqual(3);
    expect(opened.x).toBeLessThanOrEqual(8);
    expect(opened.y).toBeCloseTo(-1 - 6 * ((opened.x - 12) / 12) ** 2, 3);
  });

  it('is not claimed where the bridge held, nor where there is no stone', () => {
    const members = drawn('ashlar', 24, 6, true);
    const deep = new World(site(24, feet(24, 6), 'wagon'), { members, floats: [] });
    while (deep.status === 'running' && deep.time < 60) deep.step();
    expect(deep.status).toBe('success');
    expect(openedJoint(deep, members)).toBeNull();
    // A road with nothing under it: it breaks, and no joint is to blame.
    const bare = members.filter((m) => m.mat === 'road');
    const fallen = new World(site(24, [], 'wagon'), { members: bare, floats: [] });
    while (fallen.status === 'running' && fallen.time < 60) fallen.step();
    expect(fallen.status).toBe('failed');
    expect(openedJoint(fallen, bare)).toBeNull();
  });

  it('names the pier when it is a pier that went over', () => {
    const left = parabola(0, 16, -1, 4);
    const anchors = [
      { x: 0, y: -5 },
      { x: 32, y: -5 },
      { x: 16, y: -13 },
    ];
    const members = [...course('ashlar', 16, -13, 16, -5), ...course('ashlar', 16, -5, 16, 0), ...ring('ashlar', every(0, 16), left), ...posts('stone', 0, 16, left), ...deck(0, 16)];
    const { world } = stand(site(32, anchors, null), members, 6);
    const opened = openedJoint(world, members)!;
    expect(opened).not.toBeNull();
    expect(['foot', 'column']).toContain(opened.place);
    expect(opened.x).toBe(16);
  });
});

describe('the shadow of stone', () => {
  it('is as deep as the stone: a block mirrors in the water as a block, a bar as a bar', () => {
    const outline = new Outline().addDesign([
      { mat: 'ashlar', x1: 0, y1: 0, x2: 1, y2: 1 },
      { mat: 'stone', x1: 1, y1: 1, x2: 2, y2: 1 },
      { mat: 'wood', x1: 2, y1: 1, x2: 3, y2: 0 },
      { mat: 'road', x1: 0, y1: 2, x2: 2, y2: 2 },
    ]);
    expect(Array.from(outline.half.subarray(0, 4))).toEqual([0.8, 0.4, 0, 0].map((v) => Math.fround(v)));
    expect(Array.from(outline.deck.subarray(0, 4))).toEqual([0, 0, 0, 1]);
  });
});
