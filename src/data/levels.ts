import type { LevelDef, WorldDef } from './level-types';
import { CANYON_LEVELS } from './levels-canyon';
import { CHALLENGE_LEVELS } from './levels-challenges';
import { CITY_LEVELS } from './levels-city';
import { FORTRESS, FORTRESS_LEVELS } from './levels-fortress';
import { PEAKS_LEVELS } from './levels-peaks';
import { PORT, PORT_LEVELS } from './levels-port';
import { RIVER_LEVELS } from './levels-river';
import { MINE, MINE_LEVELS } from './levels-speed';
import { STONE, STONE_LEVELS } from './levels-stone';
import { VALLEY_LEVELS } from './levels-valley';

/**
 * The campaign: the worlds in the order the player meets them, each with its levels in their order.
 * Each world has its own file, `levels-<world>.ts`, which exports the list of its levels.
 *
 * A world takes its number from its place here, and its levels take it with them: whatever number
 * a file writes for its world is only where it stood when it was written.
 */
const CAMPAIGN: [WorldDef, LevelDef[]][] = [
  [{ id: 1, name: 'La vallée', subtitle: 'Les bases : appuis, flexion, triangles', theme: 'meadow' }, VALLEY_LEVELS.map((level) => level())],
  [{ id: 2, name: 'Le canyon', subtitle: 'Acier, câbles et grandes portées', theme: 'canyon' }, CANYON_LEVELS.map((level) => level())],
  [{ id: 3, name: 'Le fleuve', subtitle: 'Flotter, enjamber, laisser passer', theme: 'river' }, RIVER_LEVELS.map((level) => level())],
  [MINE, MINE_LEVELS],
  [{ id: 5, name: 'Les sommets', subtitle: 'Tenir face au vent', theme: 'peaks' }, PEAKS_LEVELS.map((level) => level())],
  [STONE, STONE_LEVELS],
  [{ id: 6, name: 'La ville', subtitle: 'Grands ouvrages : quais, viaducs, métro', theme: 'city' }, CITY_LEVELS.map((level) => level())],
  [PORT, PORT_LEVELS],
  [FORTRESS, FORTRESS_LEVELS],
  [{ id: 9, name: 'Défis d’ingénieur', subtitle: 'Tout ce que tu sais, et un peu plus', theme: 'dusk' }, CHALLENGE_LEVELS.map((level) => level())],
];

CAMPAIGN.forEach(([world, levels], place) => {
  world.id = place + 1;
  for (const level of levels) level.world = world.id;
});

export const WORLDS: WorldDef[] = CAMPAIGN.map(([world]) => world);

/** Every level, in the order the player meets them. */
export const LEVELS: LevelDef[] = CAMPAIGN.flatMap(([, levels]) => levels);

export function levelById(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}
