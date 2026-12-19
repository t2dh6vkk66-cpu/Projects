import type { VehicleId } from './types';
import { MEDIEVAL_SPECS } from './vehicles-medieval';
import { COASTING_SPECS } from './vehicles-coasting';

/** The step of the game, s: the tyre model is tuned for it (see `slipC`). */
const SLIP_STEP = 1 / 2400;

export interface VehicleSpec {
  id: VehicleId;
  /** Sprung mass (body, load, passengers), kg. */
  mass: number;
  /** Body box, in the body frame whose origin is the centre of mass. */
  length: number;
  bodyBottom: number;
  bodyTop: number;
  /** Abscissa of each axle in the body frame. */
  axles: number[];
  /** Height of the axles in the body frame when the suspension is unloaded. */
  axleY: number;
  wheelRadius: number;
  /** Unsprung mass per axle, kg. */
  wheelMass: number;
  /** Cruise speed, m/s. */
  speed: number;
  /** Frontal area exposed to the wind, m². */
  frontalArea: number;
  /** Width of the hull used for buoyancy, m. */
  width: number;
  /**
   * What a boulder can hit, where the body box says it badly: closed outlines in the body frame
   * (x, y pairs, counter-clockwise, for a vehicle facing +x). By default, the body box.
   */
  shape?: number[][];
  /** Axles that are not wheels and are not drawn as such: the feet of a horse, which follow the ground as a wheel would. */
  hidden?: number[];
  /**
   * With no engine, as the share of their load that its wheels lose to rolling: the vehicle coasts.
   * Only the slope, the air and that resistance act on its speed (see `coasting.ts`).
   */
  coasts?: number;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  scooter: {
    id: 'scooter',
    mass: 170,
    length: 1.7,
    bodyBottom: -0.3,
    bodyTop: 0.75,
    axles: [-0.62, 0.62],
    axleY: -0.42,
    wheelRadius: 0.26,
    wheelMass: 8,
    speed: 6,
    frontalArea: 0.7,
    width: 0.6,
  },
  car: {
    id: 'car',
    mass: 1100,
    length: 3.9,
    bodyBottom: -0.32,
    bodyTop: 0.8,
    axles: [-1.22, 1.25],
    axleY: -0.44,
    wheelRadius: 0.34,
    wheelMass: 34,
    speed: 7,
    frontalArea: 2.2,
    width: 1.7,
  },
  van: {
    id: 'van',
    mass: 2700,
    length: 5.3,
    bodyBottom: -0.55,
    bodyTop: 1.25,
    axles: [-1.65, 1.75],
    axleY: -0.7,
    wheelRadius: 0.4,
    wheelMass: 60,
    speed: 6.5,
    frontalArea: 4.5,
    width: 2,
  },
  truck: {
    id: 'truck',
    mass: 9200,
    length: 7.8,
    bodyBottom: -0.75,
    bodyTop: 1.9,
    axles: [-2.9, -1.7, 2.6],
    axleY: -0.95,
    wheelRadius: 0.5,
    wheelMass: 130,
    speed: 5.5,
    frontalArea: 8,
    width: 2.5,
  },
  bus: {
    id: 'bus',
    mass: 12500,
    length: 10.8,
    bodyBottom: -0.8,
    bodyTop: 1.9,
    axles: [-3.4, 3.2],
    axleY: -1.0,
    wheelRadius: 0.5,
    wheelMass: 180,
    speed: 5.5,
    frontalArea: 8.5,
    width: 2.5,
  },
  // One car of a metro train, on two bogies of two axles: lighter on each axle than the bus,
  // but a train is several of them end to end, and loads a whole bridge at once.
  metro: {
    id: 'metro',
    mass: 14200,
    length: 11.6,
    bodyBottom: -0.9,
    bodyTop: 1.95,
    axles: [-4.5, -3.1, 3.1, 4.5],
    axleY: -1.08,
    wheelRadius: 0.42,
    wheelMass: 150,
    speed: 5.5,
    frontalArea: 8.5,
    width: 2.5,
  },
  ...MEDIEVAL_SPECS,
  ...COASTING_SPECS,
};

/** Gap between the ends of two coupled cars, m. */
export const COUPLER_GAP = 0.7;

/** Total mass including wheels, kg. */
export function vehicleMass(spec: VehicleSpec): number {
  return spec.mass + spec.wheelMass * spec.axles.length;
}

export type VehicleState = 'waiting' | 'driving' | 'arrived' | 'failed';

/** A vehicle: a rigid body carried by sprung, spinning wheels. */
export class Vehicle {
  readonly spec: VehicleSpec;
  readonly index: number;
  readonly dir: 1 | -1;
  readonly goalX: number;
  readonly startTime: number;
  readonly cruise: number;
  readonly n: number;
  /** Axle abscissas in the body frame, mirrored for vehicles facing -x. */
  readonly axleX: Float64Array;

  // Body state.
  x = 0;
  y = 0;
  angle = 0;
  vx = 0;
  vy = 0;
  w = 0;
  fx = 0;
  fy = 0;
  tq = 0;
  readonly inertia: number;

  // Wheel state (one entry per axle).
  readonly wx: Float64Array;
  readonly wy: Float64Array;
  readonly wvx: Float64Array;
  readonly wvy: Float64Array;
  readonly wfx: Float64Array;
  readonly wfy: Float64Array;
  readonly wSpin: Float64Array;
  readonly wOmega: Float64Array;
  readonly wTq: Float64Array;
  /** Smoothed ground reaction on each axle, N (for display and sound). */
  readonly wLoad: Float64Array;
  readonly wInertia: number;

  // Derived constants.
  readonly suspK: number;
  readonly suspC: number;
  readonly lateralK: number;
  readonly lateralC: number;
  readonly tireK: number;
  readonly tireC: number;
  readonly slipC: number;
  readonly motorMax: number;
  readonly motorGain: number;
  /** Sample points on the body outline (pairs of x, y in the body frame). */
  readonly hull: Float64Array;
  /** Radius of the circle around the centre of mass that holds the whole vehicle, m. */
  readonly reach: number;

  state: VehicleState = 'waiting';
  /** Furthest progress along the direction of travel, m. */
  progress = -Infinity;
  progressTime = 0;
  flippedTime = 0;
  /** How long it has been both below its road and pitched over, s: gone over an edge, whatever still holds it. */
  tippedTime = 0;
  wetTime = 0;
  /** When its body last hit something hard, s. */
  knockTime = -1;
  /** How long a vehicle with no engine has been rolling back the way it came, s. */
  backTime = 0;
  /** Where each wheel of a vehicle with no engine is chocked until it is let go: their abscissas, then the cosine and sine of the slope. */
  chocks: Float64Array | null = null;
  /** Speed the driver allows himself, m/s: lower than the cruise speed when close behind another vehicle. */
  speedLimit = Infinity;
  /** Where the vehicle pulls over once it has arrived. */
  parkX = 0;
  /** The train this car belongs to, or -1; and the car it is coupled to, ahead of it. */
  train = -1;
  ahead: Vehicle | null = null;
  /** Below this height the vehicle has fallen; below `downY` it has if it no longer gets anywhere. */
  failY = -Infinity;
  downY = -Infinity;
  /** It drives along the course its site declares: those two heights then follow the road under it. */
  onCourse = false;
  /** That course: the level's, or the one given to this vehicle alone. */
  course: readonly (readonly [number, number])[] | null = null;
  /** 1 while dry, falls to 0 as the hull floods. */
  buoyancy = 1;
  submerged = 0;

  constructor(spec: VehicleSpec, index: number, x: number, groundY: number, dir: 1 | -1, goalX: number, startTime: number, cruise: number, dt: number) {
    this.spec = spec;
    this.index = index;
    this.dir = dir;
    this.goalX = goalX;
    this.startTime = startTime;
    this.cruise = cruise;
    const n = spec.axles.length;
    this.n = n;
    this.wx = new Float64Array(n);
    this.wy = new Float64Array(n);
    this.wvx = new Float64Array(n);
    this.wvy = new Float64Array(n);
    this.wfx = new Float64Array(n);
    this.wfy = new Float64Array(n);
    this.wSpin = new Float64Array(n);
    this.wOmega = new Float64Array(n);
    this.wTq = new Float64Array(n);
    this.wLoad = new Float64Array(n);

    const height = spec.bodyTop - spec.bodyBottom;
    this.inertia = (spec.mass * (spec.length * spec.length + height * height)) / 12;
    this.wInertia = 0.8 * spec.wheelMass * spec.wheelRadius * spec.wheelRadius;

    const share = spec.mass / n;
    const rideFreq = 1.7;
    this.suspK = share * (2 * Math.PI * rideFreq) ** 2;
    this.suspC = 2 * 0.5 * Math.sqrt(this.suspK * share);
    this.lateralK = 30 * this.suspK;
    this.lateralC = 2 * Math.sqrt(this.lateralK * spec.wheelMass);
    const axleWeight = (share + spec.wheelMass) * 9.81;
    this.tireK = axleWeight / (0.055 * spec.wheelRadius);
    this.tireC = 2 * 0.3 * Math.sqrt(this.tireK * spec.wheelMass);
    // Friction is regularised as a viscous law saturated at µN. The gain is
    // the largest that explicit integration keeps well damped at the step of the game; a finer
    // step keeps that gain rather than a larger one, so that it refines the same tyre: the slip a
    // wheel needs to pull, hence the speed of a heavy vehicle on a climb, does not hang on the step.
    const slipMass = 1 / (1 / spec.wheelMass + (spec.wheelRadius * spec.wheelRadius) / this.wInertia);
    this.slipC = (0.5 * slipMass) / Math.max(dt, SLIP_STEP);
    // What has no engine has no drive torque either: its wheels turn as the road turns them.
    this.motorMax = spec.coasts === undefined ? 0.55 * axleWeight * spec.wheelRadius : 0;
    this.motorGain = this.motorMax / (0.4 / spec.wheelRadius);

    const pts: number[] = [];
    const half = spec.length / 2;
    const count = Math.max(2, Math.ceil(spec.length / 0.7)) + 1;
    for (let i = 0; i < count; i++) pts.push(-half + (spec.length * i) / (count - 1), spec.bodyBottom);
    pts.push(-half, spec.bodyTop, half, spec.bodyTop, -half, (spec.bodyTop + spec.bodyBottom) / 2, half, (spec.bodyTop + spec.bodyBottom) / 2);
    this.hull = new Float64Array(pts);
    this.reach = Math.hypot(half, Math.max(spec.bodyTop, spec.wheelRadius - spec.axleY)) + spec.wheelRadius;

    this.axleX = new Float64Array(n);
    this.x = x;
    this.y = groundY + spec.wheelRadius - spec.axleY;
    for (let i = 0; i < n; i++) {
      this.axleX[i] = spec.axles[i] * dir;
      this.wx[i] = x + this.axleX[i];
      this.wy[i] = groundY + spec.wheelRadius;
    }
    this.progress = x * dir;
  }
}
