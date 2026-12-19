import { describe, expect, it } from 'vitest';
import { OPEN_ANGLE } from '../src/sim/masonry';
import { MATERIALS, type MaterialId } from '../src/sim/materials';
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
  while (world.status === 'running' && world.time < 60) world.step();
  let widest = 0;
  const joints = world.masonry!;
  for (let b = 0; b < joints.n; b++) widest = Math.max(widest, joints.widest[b]);
  let stone = 0;
  for (let m = 0; m < world.nMembers; m++) if (world.mFlags[m] & F_PRESS_ONLY) stone = Math.max(stone, world.mPeak[m]);
  return { world, widest, stone };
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
    // Nothing was crushed: the stones were at a fifth of their strength when the arch turned into a mechanism.
    expect(thin.stone).toBeLessThan(0.3);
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
