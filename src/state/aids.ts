import type { LevelDef } from '../data/level-types';
import { levelKey } from '../data/level-types';
import { LEVELS } from '../data/levels';
import type { Aids } from '../game/tools-touch';
import { MATERIALS } from '../sim/materials';
import { levelProgress, settings } from './progress';

/**
 * When the Série tool and each of the things it repeats become available.
 *
 * The tool lays in one stroke what the player has first learned to lay by hand: it must never do
 * the work of a lesson. The first world teaches triangles and trusses bar by bar, and stays that
 * way: the tool arrives with the second, for trusses and for the straight pieces between a deck
 * and what runs over or under it (hangers, posts), which are never what a level teaches. Its fan
 * waits until the level that teaches stays has been crossed, and its rows of floats until the one
 * that teaches floats has.
 */
export const SERIES_FROM_WORLD = 2;
/** The notebook pages of the levels that teach stays, and floats: a series of them is offered once one such level is crossed. */
export const FAN_AFTER_LESSON = 'cables';
export const FLOATS_AFTER_LESSON = 'archimede';

const crossed = (level: LevelDef): boolean => levelProgress(levelKey(level)).stars.crossed;

const passed = (lesson: string): boolean => LEVELS.some((l) => l.lesson === lesson && crossed(l));

/** Has the player reached the world where the tool arrives? Read off the campaign: the level before that world is crossed. */
function arrived(): boolean {
  const first = LEVELS.findIndex((l) => l.world >= SERIES_FROM_WORLD);
  return first <= 0 || crossed(LEVELS[first - 1]);
}

/** What the tool offers on a site, given what the player has learned. Nothing at all: the tool is not shown. */
export function aidsFor(level: LevelDef): Aids {
  const all = settings.value.unlockAll;
  // The free-play workshop is no world of the campaign: it offers what the campaign has handed over.
  const here = all || (level.sandbox ? arrived() : level.world >= SERIES_FROM_WORLD);
  // Something to lay beside a deck: any material that is not one.
  const bars = level.materials.some((m) => !MATERIALS[m].deck);
  return {
    truss: here && bars,
    posts: here && bars,
    fan: here && bars && (all || passed(FAN_AFTER_LESSON)),
    floats: here && !!level.floats && (all || passed(FLOATS_AFTER_LESSON)),
  };
}

/** Is there anything for the tool to do on this site? */
export function hasSeries(aids: Aids): boolean {
  return aids.truss || aids.posts || aids.fan || aids.floats;
}
