import { designCost } from './design';
import type { Design, FailReason, LevelSim } from './types';
import { F_DEBRIS, World, type BreakInfo, type WorldStatus } from './world';

export interface RunResult {
  status: WorldStatus;
  failReason: FailReason | null;
  /** Simulated time at which the outcome was decided, s. */
  time: number;
  cost: number;
  breaks: BreakInfo[];
  /** Highest utilisation reached by each original member (preset first, then design). */
  peaks: number[];
  peakUtil: number;
  world: World;
}

/** Simulates a bridge from start to outcome, without rendering. */
export function runDesign(level: LevelSim, design: Design, maxTime = 90, linger = 0): RunResult {
  const world = new World(level, design);
  while (world.status === 'running' && world.time < maxTime) world.step();
  if (world.status === 'running') {
    world.status = 'failed';
    world.failReason = 'timeout';
    world.endTime = world.time;
  }
  if (linger > 0) world.advance(linger);
  const count = (level.preset?.length ?? 0) + design.members.length;
  const peaks = new Array<number>(count).fill(0);
  for (let m = 0; m < world.nMembers; m++) {
    if (world.mFlags[m] & F_DEBRIS) continue;
    const s = world.mSource[m];
    if (world.mPeak[m] > peaks[s]) peaks[s] = world.mPeak[m];
  }
  return {
    status: world.status,
    failReason: world.failReason,
    time: world.endTime,
    cost: designCost(design),
    breaks: world.breaks,
    peaks,
    peakUtil: Math.max(0, ...peaks),
    world,
  };
}
