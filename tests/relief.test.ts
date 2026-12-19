import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelDef } from '../src/data/level-types';
import { Blueprint } from '../src/sim/design';
import { runDesign } from '../src/sim/run';
import type { MaterialId } from '../src/sim/materials';
import type { Design, DesignMember } from '../src/sim/types';
import { F_DEBRIS, World } from '../src/sim/world';

const pass = LEVELS.find((l) => l.id === 'le-col')!;

/** The bridge of the pass with other materials: what each V is made of, from the bank (0) to the rock (6). */
function ramps(web: (k: number) => MaterialId): Design {
  const heights = [-2, -2, -1, -1, -1, -1, 0];
  const deck = (k: number): [number, number] => [2 * k, 0.25 * k];
  const point = (j: number): [number, number] => [2 * j + 1, heights[j]];
  const b = new Blueprint(pass.anchors).road(0, 0, 16, 2);
  for (let k = 0; k < 7; k++) b.add(web(k), ...deck(k), ...point(k)).add(web(k), ...point(k), ...deck(k + 1));
  for (let j = 0; j < 6; j++) b.steel(point(j), point(j + 1));
  return b.steel([0, -3], point(0)).steel(point(6), [15, -1]).steel(deck(7), [15, -1]).mirror(17).build();
}

/** The highest load each piece of a design has seen, by its place: left end of the piece, in metres from the bank. */
function peaksOf(level: LevelDef, design: Design, keep: (m: DesignMember) => boolean): Map<number, number> {
  const run = runDesign(level, design, 80);
  expect(run.status).toBe('success');
  const peaks = new Map<number, number>();
  design.members.forEach((m, i) => {
    if (!keep(m)) return;
    const x = Math.min(m.x1, m.x2);
    peaks.set(x, Math.max(peaks.get(x) ?? 0, run.peaks[i]));
  });
  return peaks;
}

describe('the pass: up, then down', () => {
  it('is two ramps of sixteen metres, one up to the rock and one down from it, at one in eight', () => {
    const deck = pass.solution.members.filter((m) => m.mat === 'road');
    expect(deck.length).toBe(16);
    const slopes = deck.map((m) => (m.y2 - m.y1) / (m.x2 - m.x1));
    expect(slopes.filter((s) => Math.abs(s - 1 / 8) < 1e-9).length).toBe(8);
    expect(slopes.filter((s) => Math.abs(s + 1 / 8) < 1e-9).length).toBe(8);
    // Nothing is built over the rock: the road runs on it.
    expect(deck.every((m) => Math.max(m.x1, m.x2) <= 16 || Math.min(m.x1, m.x2) >= 18)).toBe(true);
    expect(pass.solution.members.length).toBe(pass.solution.members.filter((m) => Math.max(m.x1, m.x2) <= 16).length * 2);
  });

  it('takes the lorry two metres above the banks and brings it back down', () => {
    const world = new World(pass, pass.solution);
    const lorry = world.vehicles[0];
    const start = lorry.y;
    const wheel = lorry.wy[0];
    let top = -Infinity;
    let topAt = 0;
    let highestWheel = -Infinity;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.05);
      if (lorry.y > top) {
        top = lorry.y;
        topAt = lorry.x;
      }
      highestWheel = Math.max(highestWheel, lorry.wy[0]);
    }
    expect(world.status).toBe('success');
    expect(world.breaks.length).toBe(0);
    // Each wheel climbs the two metres of the rock…
    expect(highestWheel - wheel).toBeGreaterThan(1.9);
    expect(highestWheel - wheel).toBeLessThan(2.1);
    // … but the lorry, longer than the top of the rock, never has all its wheels up there at once:
    // its body rises a little less, astride the crest.
    expect(top - start).toBeGreaterThan(1.5);
    expect(top - start).toBeLessThan(1.95);
    expect(topAt).toBeGreaterThan(15);
    expect(topAt).toBeLessThan(19);
    // Back at the height it started from, to within what its springs have settled since.
    expect(Math.abs(lorry.y - start)).toBeLessThan(0.2);
  });

  it('breaks near a support when only the very first V of each ramp is in steel: a wooden diagonal buckles there', () => {
    const thrifty = ramps((k) => (k === 0 || k === 6 ? 'steel' : 'wood'));
    const run = runDesign(pass, thrifty, 80);
    expect(run.status).toBe('failed');
    const first = thrifty.members[run.breaks[0].source];
    expect(first.mat).toBe('wood');
    expect(run.breaks[0].mode).toBe('buckling');
    // Within five metres of the bank or of the rock.
    const x = Math.min(first.x1, first.x2);
    expect(x <= 4 || (x >= 11 && x <= 22) || x >= 29).toBe(true);
    // Its web all in wood fares no better; the reference bridge, with two V's of steel at each end, holds.
    expect(runDesign(pass, ramps(() => 'wood'), 80).status).toBe('failed');
    const reference = runDesign(pass, pass.solution, 80);
    expect(reference.status).toBe('success');
    expect(reference.breaks.length).toBe(0);
  });

  it('works where the lesson says: the diagonals near the supports, the chord in the middle', () => {
    // All in steel, so that every piece can be compared with every other; one lorry.
    const steel = ramps(() => 'steel');
    const alone: LevelDef = { ...pass, vehicles: [pass.vehicles[0]] };
    const left = (m: DesignMember) => Math.max(m.x1, m.x2) <= 14;
    const web = peaksOf(alone, steel, (m) => m.mat === 'steel' && left(m) && Math.abs(m.x1 - m.x2) === 1);
    const chord = peaksOf(alone, steel, (m) => m.mat === 'steel' && left(m) && Math.abs(m.x1 - m.x2) === 2);
    const most = (peaks: Map<number, number>, from: number, to: number) => Math.max(...[...peaks].filter(([x]) => x >= from && x <= to).map(([, p]) => p));
    // Diagonals: those within four metres of the bank, and of the rock, against those of the middle.
    const middle = most(web, 6, 9);
    expect(most(web, 1, 3)).toBeGreaterThan(2 * middle);
    expect(most(web, 10, 12)).toBeGreaterThan(1.5 * middle);
    // The chord: its middle against the piece next to the rock.
    expect(most(chord, 5, 7)).toBeGreaterThan(2 * most(chord, 11, 11));
    expect(most(chord, 5, 7)).toBeGreaterThan(1.5 * most(chord, 3, 3));
  });

  it('carries each ramp on its own: the bank and the rock share the weight of what is on it', () => {
    const world = new World({ ...pass, vehicles: [pass.vehicles[0]] }, pass.solution);
    world.advance(1.2);
    const lorry = world.vehicles[0];
    // Reactions of the supports of each ramp, the bridge empty.
    const carried = (from: number, to: number) => {
      let up = 0;
      for (let i = 0; i < world.nNodes; i++) if (world.fixed[i] && world.x[i] >= from && world.x[i] <= to) up += world.ry[i];
      return up;
    };
    const emptyLeft = carried(0, 16);
    const emptyRight = carried(18, 34);
    let seen = false;
    while (world.status === 'running' && world.time < 60) {
      world.advance(0.05);
      // The lorry wholly on the climbing ramp.
      if (lorry.x < 5 || lorry.x > 11) continue;
      seen = true;
      // The other ramp does not feel it.
      expect(Math.abs(carried(18, 34) - emptyRight)).toBeLessThan(0.02 * (carried(0, 16) - emptyLeft));
    }
    expect(seen).toBe(true);
    for (let m = 0; m < world.nMembers; m++) expect(world.mFlags[m] & F_DEBRIS).toBe(0);
  });
});
