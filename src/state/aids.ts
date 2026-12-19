import type { LevelDef } from '../data/level-types';
import { levelKey } from '../data/level-types';
import { LEVELS, WORLDS } from '../data/levels';
import type { Aids } from '../game/tools-touch';
import { MATERIALS } from '../sim/materials';
import { levelProgress, settings } from './progress';
import { levelOpen } from './unlock';

/**
 * When the Série tool and each of the things it repeats become available.
 *
 * The tool lays in one stroke what the player has first learned to lay by hand: it must never do
 * the work of a lesson. The first world teaches triangles and trusses bar by bar, and stays that
 * way: the tool arrives with the second, for trusses and for the straight pieces between a deck
 * and what runs over or under it (hangers, posts), which are never what a level teaches.
 *
 * Its fan comes with the level that teaches stays, and stays from there on. That level hangs a
 * road from twenty-nine of them: what it teaches is which ring each joint is to hang from, not
 * the drawing of a line twenty-nine times, and a fan lays nothing the player has not pointed at.
 * The first stays are drawn by hand all the same: the tool is off when a site opens, and says
 * what it can do when a second stay leaves the same ring (see `ToolsHud.tsx`).
 *
 * So do its rows of floats, from the level that teaches floats: a row keeps the spacing the
 * player has shown with two floats laid by hand, and where the site counts its floats, how many
 * a deck needs is still the player's to find.
 *
 * Levels may be stepped over, and a world opens before the one before it is finished: what is
 * offered on a site goes by the place of the site in the campaign, not by what was crossed on
 * the way to it.
 */
export const SERIES_FROM_WORLD = 2;
/** The notebook page of the level that teaches stays: the fan is offered from that level on. */
export const FAN_FROM_LESSON = 'cables';
/** The notebook page of the level that teaches floats: a row of them is offered from that level on. */
export const FLOATS_FROM_LESSON = 'archimede';

const crossed = (level: LevelDef): boolean => levelProgress(levelKey(level)).stars.crossed;

/** Has the player got as far as a level? It is open to them in the list of levels. */
const reached = (level: LevelDef): boolean => crossed(level) || levelOpen(level, WORLDS, LEVELS, crossed);

/**
 * Is a site at the level that first teaches a lesson, or after it, in the order of the campaign?
 * A site that is no level of the campaign (the free-play workshop) goes by how far the player
 * has got: it offers what the campaign has handed over.
 */
function from(level: LevelDef, first: number): boolean {
  if (first < 0) return true;
  const at = level.sandbox ? -1 : LEVELS.findIndex((l) => l.id === level.id);
  return at >= 0 ? at >= first : reached(LEVELS[first]);
}

/** What the tool offers on a site, given what the player has learned. Nothing at all: the tool is not shown. */
export function aidsFor(level: LevelDef): Aids {
  const all = settings.value.unlockAll;
  const here = all || (level.sandbox ? from(level, LEVELS.findIndex((l) => l.world >= SERIES_FROM_WORLD)) : level.world >= SERIES_FROM_WORLD);
  // Something to lay beside a deck: any material that is not one.
  const bars = level.materials.some((m) => !MATERIALS[m].deck);
  return {
    truss: here && bars,
    posts: here && bars,
    fan: here && bars && (all || from(level, LEVELS.findIndex((l) => l.lesson === FAN_FROM_LESSON))),
    floats: here && !!level.floats && (all || from(level, LEVELS.findIndex((l) => l.lesson === FLOATS_FROM_LESSON))),
  };
}

/** Is there anything for the tool to do on this site? */
export function hasSeries(aids: Aids): boolean {
  return aids.truss || aids.posts || aids.fan || aids.floats;
}
