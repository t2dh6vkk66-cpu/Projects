import type { LevelDef, WorldDef } from '../data/level-types';

/**
 * Which levels a player may open.
 *
 * Progress is not a single file of levels. Half the levels of a world open the next world,
 * and inside a world one level may be stepped over: of two levels in a row, crossing either
 * opens the one after. A player stopped by one bridge always has another to build.
 */

/** Tells whether the player has got every vehicle of a level across. */
export type Crossed = (level: LevelDef) => boolean;

export interface WorldGate {
  open: boolean;
  /** The world whose levels open this one; none for the first. */
  before: WorldDef | null;
  /** How many more levels of that world must be crossed; 0 once the world is open. */
  missing: number;
}

/** How many levels of a world must be crossed before the next one opens. */
export function gateOf(count: number): number {
  return Math.ceil(count / 2);
}

export function worldGate(world: WorldDef, worlds: WorldDef[], levels: LevelDef[], crossed: Crossed): WorldGate {
  const played = worlds.filter((w) => levels.some((l) => l.world === w.id));
  const i = played.findIndex((w) => w.id === world.id);
  if (i <= 0) return { open: true, before: null, missing: 0 };
  const before = played[i - 1];
  const theirs = levels.filter((l) => l.world === before.id);
  const missing = Math.max(0, gateOf(theirs.length) - theirs.filter(crossed).length);
  // A world in which a level has been crossed stays open, whatever has been rebuilt before it since.
  const open = missing === 0 || levels.some((l) => l.world === world.id && crossed(l));
  return { open, before, missing: open ? 0 : missing };
}

export function levelOpen(level: LevelDef, worlds: WorldDef[], levels: LevelDef[], crossed: Crossed): boolean {
  if (crossed(level)) return true;
  const world = worlds.find((w) => w.id === level.world);
  if (!world || !worldGate(world, worlds, levels, crossed).open) return false;
  const mine = levels.filter((l) => l.world === level.world);
  const k = mine.indexOf(level);
  return k < 2 || crossed(mine[k - 1]) || crossed(mine[k - 2]);
}
