import type { LevelDef, WorldDef } from './level-types';
import { CANYON_LEVELS } from './levels-canyon';
import { CHALLENGE_LEVELS } from './levels-challenges';
import { CITY_LEVELS } from './levels-city';
import { FORTRESS, FORTRESS_LEVELS } from './levels-fortress';
import { PEAKS_LEVELS } from './levels-peaks';
import { RIVER_LEVELS } from './levels-river';
import { STONE, STONE_LEVELS } from './levels-stone';
import { VALLEY_LEVELS } from './levels-valley';

export const WORLDS: WorldDef[] = [
  { id: 1, name: 'La vallée', subtitle: 'Les bases : appuis, flexion, triangles', theme: 'meadow' },
  { id: 2, name: 'Le canyon', subtitle: 'Acier, câbles et grandes portées', theme: 'canyon' },
  { id: 3, name: 'Le fleuve', subtitle: 'Flotter, enjamber, laisser passer', theme: 'river' },
  { id: 4, name: 'Les sommets', subtitle: 'Tenir face au vent', theme: 'peaks' },
  { id: 5, name: 'La ville', subtitle: 'Grands ouvrages : quais, viaducs, métro', theme: 'city' },
  FORTRESS,
  { id: 7, name: 'Défis d’ingénieur', subtitle: 'Tout ce que tu sais, et un peu plus', theme: 'dusk' },
  STONE,
];

/**
 * Every level, in the order the player meets them. Each world has its own file,
 * `levels-<world>.ts`, which exports the list of its levels.
 */
export const LEVELS: LevelDef[] = [
  ...VALLEY_LEVELS.map((level) => level()),
  ...CANYON_LEVELS.map((level) => level()),
  ...RIVER_LEVELS.map((level) => level()),
  ...PEAKS_LEVELS.map((level) => level()),
  ...CITY_LEVELS.map((level) => level()),
  ...FORTRESS_LEVELS,
  ...CHALLENGE_LEVELS.map((level) => level()),
  ...STONE_LEVELS,
];

export function levelById(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}
