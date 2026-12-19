import type { MaterialId } from './materials';

export interface Vec2 {
  x: number;
  y: number;
}

export interface DesignMember {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mat: MaterialId;
  /** A piston's change of length when the bridge opens, m: positive, it lengthens; negative, it shortens. */
  stroke?: number;
}

/** A counterweight hung on a joint: a mass, kg. */
export interface Counterweight {
  x: number;
  y: number;
  mass: number;
}

/** A bridge: members between grid points, plus floats attached to some nodes. */
export interface Design {
  members: DesignMember[];
  floats: Vec2[];
  /** Counterweights hung on joints. */
  weights?: Counterweight[];
  /** Joints where the deck folds freely: the hinge a leaf turns on. */
  hinges?: Vec2[];
  /** Joints that part when the bridge opens, and lock again once it has closed. */
  locks?: Vec2[];
}

/** An order given to the moving parts of a bridge during a test: open, or close. */
export interface Stage {
  /** Seconds after the bridge has settled. */
  time: number;
  open: boolean;
  /** Which of the site's moving bridges obeys, where it has several (see `LevelSim.movers`); all of them when not given. */
  bridge?: number;
}

export type BoatId = 'barge' | 'yacht' | 'trawler' | 'tallship' | 'coaster';

/**
 * A boat that crosses the line of the bridge. The site is seen in section, so a boat sails
 * across the picture: it comes from the far side towards the viewer, or away from them, and what
 * the bridge must let through is its outline seen from the bow.
 */
export interface BoatPass {
  type: BoatId;
  /** Abscissa of the middle of its lane: where its keel crosses the line of the bridge. */
  x: number;
  /** Seconds after the bridge has settled at which its bow reaches the bridge. */
  time: number;
  /** +1 comes from the far side towards the viewer, -1 sails away from them; +1 by default. */
  dir?: 1 | -1;
  /** m/s; the speed of its kind by default. */
  speed?: number;
}

export type VehicleId = 'scooter' | 'car' | 'van' | 'truck' | 'bus' | 'metro' | 'rider' | 'cart' | 'wagon' | 'oxcart' | 'tub' | 'orecar';

export interface VehicleSpawn {
  type: VehicleId;
  /** Position of the vehicle's centre at the start. */
  x: number;
  /**
   * Height near which the vehicle stands, for sites with several levels one above the other: it
   * starts on the ground surface closest to that height. By default, on the highest ground at `x`.
   */
  y?: number;
  /** +1 drives towards +x, -1 towards -x. */
  dir?: 1 | -1;
  /** Seconds after the bridge has settled before this vehicle sets off. */
  delay?: number;
  /** The vehicle has arrived once its centre passes this abscissa. */
  goalX: number;
  /** Cruise speed override, m/s. */
  speed?: number;
  /** A train: this many cars coupled one behind the other, the first one at `x`. */
  cars?: number;
  /** The road this vehicle follows, where it is not the level's `course`: a second route, on another floor or another way round. */
  course?: [number, number][];
}

/** A boulder thrown at the bridge: when, from where, how fast, how heavy. */
export interface Attack {
  /** Seconds after the bridge has settled at which the boulder leaves the sling. */
  time: number;
  /** Where it is let go. */
  x: number;
  y: number;
  /** Its velocity at that instant, m/s. */
  vx: number;
  vy: number;
  /** kg. */
  mass: number;
  /** The boulder is a ball of this radius, m. */
  radius: number;
}

export interface WaterDef {
  level: number;
  /** Horizontal current, m/s. */
  current?: number;
  waveAmp?: number;
  waveLength?: number;
  wavePeriod?: number;
}

export interface WindDef {
  /** Mean horizontal speed, m/s (signed along x). */
  speed: number;
  /** Relative gust amplitude, 0..1. */
  gust?: number;
  /** Main gust period, s. */
  period?: number;
  /** Amplitude of the vertical turbulence, m/s. */
  vertical?: number;
}

export interface QuakeDef {
  start: number;
  duration: number;
  /** Peak horizontal ground acceleration, m/s². */
  accel: number;
  freq: number;
  /** Peak vertical ground acceleration, m/s². */
  vertical?: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Everything the physics needs to know about a level. */
export interface LevelSim {
  terrain: Vec2[][];
  anchors: Vec2[];
  vehicles: VehicleSpawn[];
  bounds: Bounds;
  water?: WaterDef;
  wind?: WindDef;
  quake?: QuakeDef;
  gravity?: number;
  /** Density of the air that slows what rolls with no engine, kg/m³: that of the Earth at sea level by default, 0 where there is none. */
  air?: number;
  /** Tyre grip relative to a dry road: 1 by default, less on a wet or snowy one. */
  grip?: number;
  /** Mass of snow lying on every metre of deck, kg/m. */
  deckLoad?: number;
  /** Members that belong to the level and cannot be edited. */
  preset?: DesignMember[];
  /** Floats that belong to the level. */
  presetFloats?: Vec2[];
  /** A vehicle whose centre drops below this height has fallen. */
  failY?: number;
  /** Boulders thrown at the bridge during the test, each at its own time. */
  attacks?: Attack[];
  /**
   * The line of the road from one end of the site to the other, across the gaps it has to bridge,
   * as points from left to right. A site whose road climbs and comes down declares it: a vehicle
   * has fallen there when it is far below this line where it stands, not when it is lower than
   * where it set off from.
   */
  course?: [number, number][];
  /** The orders given to the moving parts of the bridge during the test, in order of time. */
  stages?: Stage[];
  /** The boats that cross the line of the bridge during the test, each at its own time. */
  boats?: BoatPass[];
  /**
   * The moving bridges of the site, where it has several that open at different times: each is the
   * stretch of the site between two abscissas, and the pistons and locks that stand there obey its
   * orders. A site that declares none has a single one.
   */
  movers?: { x1: number; x2: number }[];
}

export type BreakMode = 'tension' | 'compression' | 'buckling' | 'bending';
/** How a test is lost; `struck`: a boulder has hit a vehicle; `boat`: a boat has run into the bridge; `spent`: a vehicle with no engine has run out of speed. */
export type FailReason = 'water' | 'fall' | 'flipped' | 'stuck' | 'timeout' | 'struck' | 'boat' | 'spent';

export type SimEvent =
  | {
      type: 'break';
      t: number;
      member: number;
      mat: MaterialId;
      mode: BreakMode;
      x: number;
      y: number;
      /** Force in the member when it failed, N (positive = tension); bending moment in N·m for a bending failure. */
      force: number;
    }
  | { type: 'depart'; t: number; vehicle: number }
  | { type: 'arrive'; t: number; vehicle: number }
  | { type: 'fail'; t: number; vehicle: number; reason: FailReason }
  /** The body of a vehicle hits the ground (`ground`), the bridge or another vehicle; `strength` is the closing speed, m/s. */
  | { type: 'impact'; t: number; vehicle: number; x: number; y: number; strength: number; ground: boolean }
  /** A boulder leaves its sling; `shot` is its index among the level's attacks. */
  | { type: 'launch'; t: number; shot: number; x: number; y: number }
  /** A boulder runs into something, at `speed` m/s across the surface it meets; `mat` is the piece of bridge it met, `vehicle` the vehicle. */
  | { type: 'strike'; t: number; shot: number; x: number; y: number; speed: number; on: 'bridge' | 'ground' | 'vehicle' | 'boulder'; mat?: MaterialId; vehicle?: number }
  /** An order is given to the moving parts of the bridge: `stage` is its index among the level's stages. */
  | { type: 'stage'; t: number; stage: number; open: boolean }
  /** A lock lets go of the two sides it held, or takes hold of them again; `lock` is its index among the bridge's locks. */
  | { type: 'lock'; t: number; lock: number; x: number; y: number; locked: boolean }
  /** A piston is asked for more than it can push or pull with: it has stopped short of its mark. */
  | { type: 'stall'; t: number; member: number; x: number; y: number }
  /** A boat runs into the bridge, at (x, y); `boat` is its index among the level's boats, `member` the piece it met, or -1. */
  | { type: 'crash'; t: number; boat: number; x: number; y: number; member: number };

export function nodeKey(x: number, y: number): string {
  return x + ',' + y;
}
