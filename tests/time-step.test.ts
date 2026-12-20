import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { F_DEBRIS, PHYSICS_HZ, World } from '../src/sim/world';

/** Runs a level's reference bridge at a given rate, and reports the highest load each of its pieces has seen. */
function cross(level: (typeof LEVELS)[number], hz: number) {
  const world = new World(level, level.solution, { hz });
  while (world.status === 'running' && world.time < 90) world.step();
  const peaks = new Array<number>((level.preset?.length ?? 0) + level.solution.members.length).fill(0);
  for (let m = 0; m < world.nMembers; m++) {
    if (world.mFlags[m] & F_DEBRIS) continue;
    const source = world.mSource[m];
    if (world.mPeak[m] > peaks[source]) peaks[source] = world.mPeak[m];
  }
  return { status: world.status, time: world.endTime, breaks: world.breaks.length, peaks };
}

describe('the time step', () => {
  // What the player is shown is physics, not arithmetic: computed twice as finely, every level tells the same story.
  for (const level of LEVELS) {
    it(`does not decide anything in ${level.id}`, () => {
      const game = cross(level, PHYSICS_HZ);
      const fine = cross(level, 2 * PHYSICS_HZ);
      expect(game.status).toBe('success');
      expect(fine.status).toBe('success');
      expect(game.breaks).toBe(0);
      expect(fine.breaks).toBe(0);
      expect(Math.abs(fine.time - game.time)).toBeLessThan(0.1);
      // The load of every single piece, to within two points of its strength.
      game.peaks.forEach((peak, i) => expect(Math.abs(fine.peaks[i] - peak), `piece ${i}`).toBeLessThan(0.02));
      // A course of a hundred metres simulated three times over: seconds of computing, more on a busy machine.
      // A viaduct of stone is several hundred blocks: 16 s of computing for the longest, over two minutes at a load of 30.
    }, 240000);
  }
});
