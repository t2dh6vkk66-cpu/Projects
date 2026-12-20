import type { LevelDef, ThemeId } from '../data/level-types';
import type { World } from '../sim/world';
import type { Camera } from './camera';
import { canyonDecor } from './decor-canyon';
import { castleDecor } from './decor-castle';
import { cityDecor } from './decor-city';
import { peaksDecor } from './decor-peaks';
import { riverDecor } from './decor-river';
import { portDecor } from './decor-port';
import { mineDecor } from './decor-mine';
import { quarryDecor } from './decor-quarry';
import type { Light } from './lighting';
import type { Scenery } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** What a theme's decor is told about the frame it is drawn in. */
export interface Scene {
  level: LevelDef;
  scenery: Scenery;
  /** Seconds on the wall clock: what moves by itself (flags, smoke, blinking lights). */
  time: number;
  /** Seconds into the test under way, 0 while building. */
  simTime: number;
  /** Wind along x at this instant, m/s. */
  wind: number;
  /** The test under way, if any: decor may look at it (a gate that opens, a lamp that a train lights). */
  world: World | null;
  /** A still, small picture (a level card): no animation, fewer details. */
  lite: boolean;
}

/**
 * What a place adds to the picture beyond its relief and its plants: a skyline, walls, lamp posts.
 * Each function is called at one moment of a frame, by the game and by the level cards alike:
 *
 * - `far`: after the hills, before the banks. The horizon: a city, a castle on its hill.
 * - `behind`: after the banks and their roads, before the bridge and the vehicles. What stands on
 *   the banks: buildings, lamp posts, a catapult.
 * - `front`: after the vehicles, before the water. What stands between the road and the viewer.
 * - `lights`: after the weather has dimmed the picture. What shines by itself: windows, lamps.
 */
export interface ThemeDecor {
  far?(ctx: Ctx, cam: Camera, scene: Scene): void;
  behind?(ctx: Ctx, cam: Camera, scene: Scene): void;
  front?(ctx: Ctx, cam: Camera, scene: Scene): void;
  lights?(ctx: Ctx, cam: Camera, scene: Scene): void;
  /** The lamps of the place, when they are lit: they fall on the bars of the bridge and shine in the water. */
  lamps?(scene: Scene): readonly Light[];
  /** Gives back the pictures the decor keeps from one frame to the next: the site is being left. */
  release?(): void;
  /** Parts of the decor that a label laid over the site should leave in sight, as boxes in metres. */
  keepClear?(scene: Scene): readonly Box[];
}

/** A box of the site, in metres. */
export interface Box {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

/** The decor of each theme that has one. A theme's decor lives in its own file, `decor-<theme>.ts`. */
export const DECOR: Partial<Record<ThemeId, ThemeDecor>> = {
  canyon: canyonDecor,
  canyonnoon: canyonDecor,
  canyondusk: canyonDecor,
  city: cityDecor,
  citynight: cityDecor,
  citydusk: cityDecor,
  castle: castleDecor,
  castledusk: castleDecor,
  river: riverDecor,
  peaks: peaksDecor,
  port: portDecor,
  portdusk: portDecor,
  mine: mineDecor,
  minedusk: mineDecor,
  quarry: quarryDecor,
};
