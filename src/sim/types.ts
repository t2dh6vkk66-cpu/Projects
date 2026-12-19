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
}

/** A bridge: members between grid points, plus floats attached to some nodes. */
export interface Design {
  members: DesignMember[];
  floats: Vec2[];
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
}

export type BreakMode = 'tension' | 'compression' | 'buckling' | 'bending';
/** How a test is lost; `struck`: a boulder has hit a vehicle; `spent`: a vehicle with no engine has run out of speed. */
export type FailReason = 'water' | 'fall' | 'flipped' | 'stuck' | 'timeout' | 'struck' | 'spent';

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
  | { type: 'strike'; t: number; shot: number; x: number; y: number; speed: number; on: 'bridge' | 'ground' | 'vehicle' | 'boulder'; mat?: MaterialId; vehicle?: number };

export function nodeKey(x: number, y: number): string {
  return x + ',' + y;
}
