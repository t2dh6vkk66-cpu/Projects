import { describe, expect, it } from 'vitest';
import { LOAD_GRADIENT, LOAD_STOPS, loadColor, loadRgb } from '../src/game/themes';
import { MATERIALS } from '../src/sim/materials';
import { GRAVITY, World } from '../src/sim/world';
import { design, emptyLevel, member } from './helpers';

describe('the colour of a piece by its load', () => {
  it('is light green with nothing on it and red at the breaking point', () => {
    const [r0, g0, b0] = loadRgb(0);
    expect(g0).toBeGreaterThan(r0 + 60);
    expect(g0).toBeGreaterThan(b0 + 60);
    // Light: "slightly green", not a traffic-light green.
    expect(r0 + g0 + b0).toBeGreaterThan(400);
    const [r1, g1, b1] = loadRgb(1);
    expect(r1).toBeGreaterThan(g1 + 180);
    expect(r1).toBeGreaterThan(b1 + 160);
  });

  it('goes from green to red without ever turning back', () => {
    let last = Infinity;
    for (let u = 0; u <= 1.0001; u += 0.01) {
      const [r, g] = loadRgb(u);
      // Green minus red: the lead of green shrinks all the way, then red takes over.
      expect(g - r, `at ${Math.round(u * 100)} %`).toBeLessThan(last);
      last = g - r;
    }
  });

  it('is yellow at half the strength: neither green nor red has the upper hand', () => {
    const [r, g, b] = loadRgb(0.5);
    expect(Math.abs(r - g)).toBeLessThan(30);
    expect(Math.min(r, g)).toBeGreaterThan(b + 120);
  });

  it('changes smoothly: one hundredth more load never jumps by more than a few levels', () => {
    for (let u = 0; u < 1; u += 0.01) {
      const a = loadRgb(u);
      const b = loadRgb(u + 0.01);
      for (let c = 0; c < 3; c++) expect(Math.abs(a[c] - b[c])).toBeLessThan(8);
    }
  });

  it('stays at its ends beyond them', () => {
    expect(loadRgb(-0.2)).toEqual(loadRgb(0));
    expect(loadRgb(1.7)).toEqual(loadRgb(1));
    expect(loadRgb(NaN)).toEqual(loadRgb(0));
  });

  it('is the scale the legend shows', () => {
    for (const [u, r, g, b] of LOAD_STOPS) {
      expect(loadColor(u)).toBe(`rgb(${r}, ${g}, ${b})`);
      expect(LOAD_GRADIENT).toContain(`rgb(${r}, ${g}, ${b}) ${u * 100}%`);
    }
  });

  it('is brightened under a dim sky, and never past white', () => {
    expect(loadColor(0, [1.25, 1.25, 1.25])).toBe('rgb(148, 255, 165)');
  });
});

describe('the load of each piece of a bridge', () => {
  it('is the pull in a tie, as a share of its tensile strength', () => {
    const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, -2, 'wood')]));
    const tip = world.nodeAt(0, -2);
    world.extFy[tip] = -(MATERIALS.wood.tensionMax / 2 - world.gmass[tip] * GRAVITY);
    world.advance(4);
    const loads = new Float64Array(world.nMembers);
    expect(world.memberLoads(loads)).toBeCloseTo(0.5, 3);
    expect(loads[0]).toBeCloseTo(0.5, 3);
  });

  it('is the push in a strut, as a share of what its length lets it carry', () => {
    // A wooden column of 4 m buckles at a quarter of what a short one is crushed by.
    const world = new World(emptyLevel([{ x: 0, y: 0 }]), design([member(0, 0, 0, 4, 'wood')]));
    const top = world.nodeAt(0, 4);
    world.extFy[top] = -(MATERIALS.wood.crushMax / 8 - world.gmass[top] * GRAVITY);
    world.advance(4);
    const loads = new Float64Array(world.nMembers);
    world.memberLoads(loads);
    expect(loads[0]).toBeCloseTo(0.5, 2);
  });

  it('is the bending at a joint of the deck, shown on the two pieces that meet there', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 4, y: 0 },
      ]),
      design([member(0, 0, 2, 0, 'road'), member(2, 0, 4, 0, 'road')]),
    );
    const mid = world.nodeAt(2, 0);
    // M = W·L/4 at mid-span, with L = 4 m: a weight equal to half the bending strength, in newtons per metre.
    world.extFy[mid] = -(MATERIALS.road.bendMax / 2 - world.gmass[mid] * GRAVITY);
    world.advance(4);
    const loads = new Float64Array(world.nMembers);
    const most = world.memberLoads(loads);
    expect(most).toBeGreaterThan(0.48);
    expect(most).toBeLessThanOrEqual(0.5001);
    expect(loads[0]).toBe(most);
    expect(loads[1]).toBe(most);
    // The pull along the deck is tiny beside it: what loads these pieces is bending.
    expect(world.mUtil[0]).toBeLessThan(0.05);
  });

  it('is nothing for what has broken', () => {
    const world = new World(
      emptyLevel([
        { x: 0, y: 0 },
        { x: 3, y: 0 },
      ]),
      design([member(0, 0, 0, -2, 'cable'), member(3, 0, 3, -2, 'wood')]),
    );
    world.extFy[world.nodeAt(0, -2)] = -MATERIALS.cable.tensionMax * 1.05;
    world.extFy[world.nodeAt(3, -2)] = -MATERIALS.wood.tensionMax * 0.25;
    world.advance(3);
    expect(world.breaks.length).toBe(1);
    const loads = new Float64Array(world.nMembers);
    const most = world.memberLoads(loads);
    // The cable and its two dangling halves count for nothing; the tie that holds is the most loaded piece.
    expect(loads[0]).toBe(0);
    expect(loads[2]).toBe(0);
    expect(loads[3]).toBe(0);
    expect(loads[1]).toBeCloseTo(0.25, 2);
    expect(most).toBe(loads[1]);
  });
});
