import type { Fitting } from '../sim/fittings';
import type { MaterialId } from '../sim/materials';
import type { Bounds, BreakMode, Design, LevelSim, Vec2 } from '../sim/types';
import { VEHICLE_SPECS } from '../sim/vehicles';
import type { Limits } from './limits';
import type { WeatherKind } from './weather';

export type ThemeId = 'meadow' | 'canyon' | 'canyonnoon' | 'canyondusk' | 'river' | 'peaks' | 'dusk' | 'moon' | 'city' | 'citynight' | 'citydusk' | 'castle' | 'castledusk' | 'port' | 'portdusk' | 'mine' | 'minedusk' | 'quarry';

/** How a piece of ground is drawn: bare earth under its turf, or the dressed stone of a quay, a wall, a pier. */
export type GroundStyle = 'earth' | 'masonry';

/** A siege engine standing on the site: where its frame stands, and which way it throws. */
export interface Catapult {
  x: number;
  y: number;
  dir: 1 | -1;
}

/** Where the sling of a catapult lets go of its boulder, from the foot of its frame: ahead of it, and well above. */
export const SLING = { x: 2.2, y: 6.4 };

export interface Zone {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}

export interface LevelDef extends LevelSim {
  id: string;
  /**
   * Which making of the level this is: 2 and up for a level rebuilt under the id it already had.
   * The player's stars and saved bridge are kept under the id and this number together (see
   * `levelKey`), so that a bridge drawn for the old site never appears on the new one, and the new
   * level starts with no stars.
   */
  rev?: number;
  world: number;
  name: string;
  /** The idea the level teaches, in two or three words. */
  concept: string;
  /** Mission briefing shown before building. */
  brief: string;
  materials: MaterialId[];
  /** Floats can be attached to joints. */
  floats?: boolean;
  /** What a bridge that moves can be fitted with here, besides pistons: counterweights, locks, hinges. */
  fittings?: Fitting[];
  budget: number;
  /** Spending no more than this earns the "économe" star. */
  expertBudget: number;
  /** Progressive hints, from a nudge to a near-solution. */
  hints: string[];
  /** A bridge known to work, shown as a ghost by the last hint. */
  solution: Design;
  /** Page of the engineer's notebook unlocked by this level. */
  lesson?: string;
  /** Scenery standing behind the road (cliffs carrying high anchors); nothing collides with it. */
  backdrop?: Vec2[][];
  /** How each polygon of `terrain` is drawn, in the same order; earth where nothing is said. */
  groundStyles?: GroundStyle[];
  /** Between the banks the view is open: no far wall of a ravine behind the gap (a street under a viaduct). */
  openGap?: boolean;
  /**
   * How the game names the pieces the site came with (`preset`): on the label of one of them, and
   * where it refuses to erase one. By default they are an old bridge's.
   */
  presetWords?: { label: string; refusal: string };
  /**
   * Stretches of the course that are crossed in the air, as pairs of abscissas: from the lip a vehicle
   * leaves to where the road takes it back. No ground lies under the course there, and no bridge is
   * meant to: the line of the course is that of the flight at its lowest.
   */
  flights?: [number, number][];
  /** Where the finish flag stands; by default, at the nearest vehicle goal. */
  finish?: number;
  /** Where the flag of the vehicles that cross from right to left stands; by default, at the nearest of their goals. */
  finishBack?: number;
  /**
   * Advice shown after a failure, when the level calls for something more specific than the general
   * rule: by the way the first piece gave way, or `blow` when it gave way to a boulder, or `struck`
   * when a boulder hit the convoy itself, `spent` when a vehicle with no engine ran out of speed
   * with nothing broken, or `opened` when a work of stone folded at a joint with nothing broken.
   */
  failTips?: Partial<Record<BreakMode | 'blow' | 'struck' | 'spent' | 'swing' | 'opened', string>>;
  /** The siege engines whose throws are the level's `attacks`: each boulder leaves from the sling of one of them. */
  catapults?: Catapult[];
  /** Abscissa of the level's axis of symmetry, when it has one: enables mirrored building. */
  axis?: number;
  /** Areas that must stay clear (shipping channels…). */
  noBuild?: Zone[];
  /** What the site rations beyond its budget: so many metres of a material, so many pieces, so many floats. */
  limits?: Limits;
  theme: ThemeId;
  /** The sky over the level; its physical effects are in `wind`, `grip` and `deckLoad`. */
  weather: WeatherKind;
  /** Free-play level: no budget to respect, no stars, no hints. */
  sandbox?: boolean;
  /** Region framed by the camera; joints can be placed anywhere inside it. */
  view: Bounds;
}

export interface WorldDef {
  id: number;
  name: string;
  subtitle: string;
  theme: ThemeId;
}

/**
 * Ground surface from left to right, closed far below and far to the sides.
 * The flat floor of a deep gorge is roughened into rubble, so that it does not
 * look ruled when the camera shows it.
 */
export function ground(...pts: [number, number][]): Vec2[] {
  const first = pts[0];
  const last = pts[pts.length - 1];
  const surface: Vec2[] = [];
  pts.forEach(([x, y], i) => {
    surface.push({ x, y });
    const next = pts[i + 1];
    if (!next || next[1] !== y || y > -9 || next[0] - x < 4) return;
    const steps = Math.round((next[0] - x) / 2.2);
    for (let k = 1; k < steps; k++) {
      const px = x + ((next[0] - x) * k) / steps;
      surface.push({ x: Math.round(px * 10) / 10, y: Math.round((y - 0.5 + 0.9 * Math.sin(px * 1.7 + y) + 0.5 * Math.sin(px * 3.1)) * 10) / 10 });
    }
  });
  return [
    { x: first[0] - 120, y: first[1] },
    ...surface,
    { x: last[0] + 120, y: last[1] },
    { x: last[0] + 120, y: -80 },
    { x: first[0] - 120, y: -80 },
  ];
}

const MESA: [number, number][] = [
  [-11, 0],
  [-10.3, 2.3],
  [-9.5, 2.9],
  [-8.9, 5.1],
  [-7.3, 5.9],
  [-6.5, 7.5],
  [-3.3, 8],
  [-1.7, 7.3],
  [-0.5, 6.7],
  [0.3, 4.5],
  [0.9, 3.9],
  [1.3, 1.3],
  [1.6, 0],
];

/**
 * A cliff standing behind the road at one end of the bridge, with ledges
 * like a real rock face. `edge` is the abscissa where the gap begins on that side.
 */
export function mesa(side: 'left' | 'right', edge: number): Vec2[] {
  return MESA.map(([x, y]) => ({ x: side === 'left' ? edge + x : edge - x, y }));
}

/** Abscissa of the finish flag: the one of the vehicles that cross from left to right, as nearly all do. */
export function finishX(level: LevelDef): number {
  if (level.finish !== undefined) return level.finish;
  let x = Infinity;
  for (const v of level.vehicles) if (v.dir !== -1) x = Math.min(x, v.goalX);
  if (x === Infinity) for (const v of level.vehicles) x = Math.min(x, v.goalX);
  return x;
}

/** Abscissa of the flag of the vehicles that cross the other way, on the left bank; null when nobody does. */
export function finishBackX(level: LevelDef): number | null {
  if (!level.vehicles.some((v) => v.dir === -1)) return null;
  if (level.finishBack !== undefined) return level.finishBack;
  let x = -Infinity;
  for (const v of level.vehicles) if (v.dir === -1) x = Math.max(x, v.goalX);
  return x;
}

/** Room a finish flag needs beyond its pole for its cloth, m. */
const FLAG_ROOM = 1.9;
/** Room left behind a vehicle that waits at the edge of the view, m. */
const VEHICLE_ROOM = 0.4;

/**
 * What the view of a level holds when it opens, from left to right: the site, the cloth of its flags,
 * and the whole of any vehicle that waits at its edge, so that none is shown with its rear cut by
 * the screen. Vehicles that wait further back come into view when their turn comes.
 */
export function openingView(level: LevelDef): Bounds {
  const site = level.view;
  const back = finishBackX(level);
  let minX = back === null ? site.minX : Math.min(site.minX, back - FLAG_ROOM);
  let maxX = Math.max(site.maxX, finishX(level) + FLAG_ROOM);
  for (const v of level.vehicles) {
    const half = VEHICLE_SPECS[v.type].length / 2;
    if (v.dir === -1) {
      if (v.x - half < site.maxX) maxX = Math.max(maxX, v.x + half + VEHICLE_ROOM);
    } else if (v.x + half > site.minX) minX = Math.min(minX, v.x - half - VEHICLE_ROOM);
  }
  return { ...site, minX, maxX };
}

export function points(...pts: [number, number][]): Vec2[] {
  return pts.map(([x, y]) => ({ x, y }));
}

export function viewBox(minX: number, maxX: number, minY: number, maxY: number): Bounds {
  return { minX, maxX, minY, maxY };
}

/** The name under which a level's stars and saved bridge are kept: its id, and which making of it this is. */
export function levelKey(level: { id: string; rev?: number }): string {
  return level.rev && level.rev > 1 ? `${level.id}@${level.rev}` : level.id;
}
