import { Boats } from './boats';
import { Hydraulics, lockParts } from './hydraulics';
import { coast, coastingVerdict, standOnSlope } from './coasting';
import { FLOAT_DROP, FLOAT_MASS, FLOAT_RADIUS, FLOAT_WIDTH, MATERIALS, MATERIAL_LIST, bucklingGoverns, compressionCapacity } from './materials';
import { Masonry } from './masonry';
import { Projectiles } from './projectiles';
import { Terrain } from './terrain';
import type { BreakMode, Design, DesignMember, FailReason, LevelSim, SimEvent, WaterDef, WindDef } from './types';
import { nodeKey } from './types';
import { COUPLER_GAP, VEHICLE_SPECS, Vehicle, vehicleMass } from './vehicles';

/** Physics steps per simulated second. */
export const PHYSICS_HZ = 2400;
export const DT = 1 / PHYSICS_HZ;
/** Gravity is eased in over this time so that the bridge takes its own weight without a shock. */
export const RAMP_TIME = 0.8;
/** Vehicles set off once the structure has come to rest. */
export const SETTLE_TIME = 1.4;
export const GRAVITY = 9.81;
export const RHO_AIR = 1.2;
export const RHO_WATER = 1000;

const NODE_BASE_MASS = 6;
const SETTLE_DAMPING = 9;
const AIR_DAMPING = 0.08;
/** Time constant of the low-pass filter applied to member forces before they are judged. */
const FORCE_TAU = 0.025;
const TIRE_FRICTION = 0.9;
const HULL_FRICTION = 0.5;
const HULL_RADIUS = 0.05;
/** Closing speed above which a body hitting something counts as a knock, m/s. */
const KNOCK_SPEED = 2.5;
/** Heave damping of a float (wave radiation), N·s/m when half submerged. */
const FLOAT_DAMPING = 8000;
/** A piece that gives way within this long of a boulder's blow gave way to it, s. */
const BLOW_WINDOW = 0.25;

export const F_DECK = 1;
export const F_TENSION_ONLY = 2;
export const F_DEBRIS = 4;
export const F_LOCKED = 8;
/** A damper: its push comes from the speed of its ends, and that is what it is judged on. */
export const F_VISCOUS = 16;
/** Carries compression only (stone): pulled, it holds nothing until it is pressed again. */
export const F_PRESS_ONLY = 32;

export type WorldStatus = 'running' | 'success' | 'failed';

export interface WorldOptions {
  /** Members never fail (used for analysis). */
  unbreakable?: boolean;
  /**
   * No artificial damping and no gravity ramp: the system then conserves
   * energy, which is how the integrator is validated.
   */
  conservative?: boolean;
  /**
   * Physics steps per simulated second, PHYSICS_HZ unless given. The game always runs at
   * PHYSICS_HZ; a finer step is how the tests check that results do not hang on the step.
   */
  hz?: number;
}

export interface BreakInfo {
  /** Index in the combined list of preset then design members. */
  source: number;
  mode: BreakMode;
  /** Axial force (N), or bending moment (N·m) for a bending failure. */
  force: number;
  capacity: number;
  t: number;
  /** It gave way under the blow of a boulder, or within an instant of it. */
  blow: boolean;
}

function smooth(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u * u * (3 - 2 * u);
}

/** Wind velocity at time t: a mean flow modulated by deterministic gusts. */
export function windAt(w: WindDef, t: number, out: Float64Array): void {
  const period = w.period ?? 6;
  const k = (2 * Math.PI) / period;
  const s = 0.6 * Math.sin(k * t) + 0.3 * Math.sin((k * t) / 0.37 + 1.3) + 0.1 * Math.sin((k * t) / 0.11 + 4.1);
  const f = Math.max(0, 1 + (w.gust ?? 0) * s);
  out[0] = w.speed * f;
  out[1] = (w.vertical ?? 0) * f * (0.7 * Math.sin((k * t) / 0.53 + 0.7) + 0.3 * Math.sin((k * t) / 0.19 + 2.9));
}

/** Height of a course at an abscissa: the line through its points, level beyond its ends. */
export function courseHeight(course: readonly (readonly [number, number])[], x: number): number {
  const n = course.length;
  if (x <= course[0][0]) return course[0][1];
  if (x >= course[n - 1][0]) return course[n - 1][1];
  let i = 1;
  while (course[i][0] < x) i++;
  const [x1, y1] = course[i - 1];
  const [x2, y2] = course[i];
  return x2 === x1 ? Math.max(y1, y2) : y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
}

export function waterSurface(w: WaterDef, x: number, t: number): number {
  const amp = w.waveAmp ?? 0;
  if (amp === 0) return w.level;
  const k = (2 * Math.PI) / (w.waveLength ?? 12);
  const om = (2 * Math.PI) / (w.wavePeriod ?? 4);
  return w.level + amp * Math.sin(k * x - om * t);
}

export class World {
  readonly level: LevelSim;
  readonly terrain: Terrain;
  readonly dt: number;
  readonly gravity: number;
  readonly unbreakable: boolean;
  readonly conservative: boolean;
  time = 0;
  steps = 0;

  // Nodes.
  nNodes = 0;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly fx: Float64Array;
  readonly fy: Float64Array;
  /** Inertial mass. */
  readonly mass: Float64Array;
  /** Gravitational mass (differs from `mass` only where mass scaling was needed for stability). */
  readonly gmass: Float64Array;
  readonly fixed: Uint8Array;
  readonly floatR: Float64Array;
  /** External loads applied to nodes, N (eased in with gravity). */
  readonly extFx: Float64Array;
  readonly extFy: Float64Array;
  /** Smoothed support reaction on fixed nodes, N. */
  readonly rx: Float64Array;
  readonly ry: Float64Array;

  // Members.
  nMembers = 0;
  readonly ma: Int32Array;
  readonly mb: Int32Array;
  readonly mL0: Float64Array;
  readonly mK: Float64Array;
  readonly mC: Float64Array;
  readonly mInvCapT: Float64Array;
  readonly mInvCapC: Float64Array;
  /** Smoothed axial force, N (positive = tension). */
  readonly mForce: Float64Array;
  /** Smoothed force divided by the capacity in that direction. */
  readonly mUtil: Float64Array;
  readonly mPeak: Float64Array;
  readonly mLen: Float64Array;
  readonly mUx: Float64Array;
  readonly mUy: Float64Array;
  readonly mMat: Uint8Array;
  readonly mFlags: Uint8Array;
  /** 0 = intact, 1 = broken (replaced by two debris halves). */
  readonly mBroken: Uint8Array;
  /** Index of the design member this member came from. */
  readonly mSource: Int32Array;
  /** Mass per metre, including the snow a deck member carries, kg/m. */
  readonly mRho: Float64Array;

  // Bending joints: where two deck members meet, the deck is continuous and
  // resists a change of angle between them.
  nBends = 0;
  readonly bi: Int32Array;
  readonly bj: Int32Array;
  readonly bk: Int32Array;
  readonly bm1: Int32Array;
  readonly bm2: Int32Array;
  readonly bK: Float64Array;
  readonly bC: Float64Array;
  readonly bPhi0: Float64Array;
  readonly bInvCap: Float64Array;
  /** Smoothed bending moment at the joint, N·m. */
  readonly bMoment: Float64Array;
  readonly bUtil: Float64Array;
  readonly bActive: Uint8Array;

  readonly vehicles: Vehicle[] = [];
  readonly events: SimEvent[] = [];
  status: WorldStatus = 'running';
  failReason: FailReason | null = null;
  /** Time at which the outcome was decided. */
  endTime = 0;
  breaks: BreakInfo[] = [];
  /** Highest utilisation reached by any member. */
  peakUtil = 0;
  /** How many times one vehicle has pushed against another. */
  bumps = 0;
  /** The boulders thrown at the bridge, where the level has any. */
  readonly projectiles: Projectiles | null;
  /** The moving parts of the bridge, where it has any: pistons, locks, hinges, counterweights. */
  readonly hydraulics: Hydraulics | null;
  /** The boats that cross the line of the bridge, where the level has any. */
  readonly boats: Boats | null;
  /** The joints between stones, where the bridge has any: what they hold, and which stand open. */
  readonly masonry: Masonry | null;
  /** When a boulder last pressed hard on the bridge or on a vehicle, s. */
  blowTime = -Infinity;
  private hasTrains = false;

  readonly wind = new Float64Array(2);
  quakeAccel = 0;
  readonly failY: number;
  /** Below this height a vehicle that has stopped getting anywhere will not come back up. */
  readonly downY: number;

  private readonly nodeIndex = new Map<string, number>();
  private deckList: number[] = [];
  private nearDeck: number[] = [];
  private breakQueue: number[] = [];
  private bendQueue: number[] = [];
  private readonly forceAlpha: number;
  private readonly hasWind: boolean;
  private readonly water: WaterDef | null;
  private readonly tireMu: number;
  private readonly hullMu: number;

  private cN = 0;
  private readonly cPen = new Float64Array(6);
  private readonly cNx = new Float64Array(6);
  private readonly cNy = new Float64Array(6);
  private readonly cT = new Float64Array(6);
  private readonly cMem = new Int32Array(6);
  private readonly clip = new Float64Array(24);

  constructor(level: LevelSim, design: Design, options: WorldOptions = {}) {
    this.level = level;
    this.terrain = new Terrain(level.terrain);
    this.gravity = level.gravity ?? GRAVITY;
    this.unbreakable = options.unbreakable ?? false;
    this.conservative = options.conservative ?? false;
    this.dt = options.hz ? 1 / options.hz : DT;
    this.forceAlpha = 1 - Math.exp(-this.dt / FORCE_TAU);
    this.hasWind = !!level.wind;
    this.water = level.water ?? null;
    this.tireMu = TIRE_FRICTION * (level.grip ?? 1);
    this.hullMu = HULL_FRICTION * (level.grip ?? 1);

    const all: DesignMember[] = [...(level.preset ?? []), ...design.members];
    const presetCount = level.preset?.length ?? 0;
    const maxNodes = level.anchors.length + all.length * 6 + 8;
    const maxMembers = all.length * 3 + 8;

    this.x = new Float64Array(maxNodes);
    this.y = new Float64Array(maxNodes);
    this.vx = new Float64Array(maxNodes);
    this.vy = new Float64Array(maxNodes);
    this.fx = new Float64Array(maxNodes);
    this.fy = new Float64Array(maxNodes);
    this.mass = new Float64Array(maxNodes);
    this.gmass = new Float64Array(maxNodes);
    this.fixed = new Uint8Array(maxNodes);
    this.floatR = new Float64Array(maxNodes);
    this.extFx = new Float64Array(maxNodes);
    this.extFy = new Float64Array(maxNodes);
    this.rx = new Float64Array(maxNodes);
    this.ry = new Float64Array(maxNodes);

    this.ma = new Int32Array(maxMembers);
    this.mb = new Int32Array(maxMembers);
    this.mL0 = new Float64Array(maxMembers);
    this.mK = new Float64Array(maxMembers);
    this.mC = new Float64Array(maxMembers);
    this.mInvCapT = new Float64Array(maxMembers);
    this.mInvCapC = new Float64Array(maxMembers);
    this.mForce = new Float64Array(maxMembers);
    this.mUtil = new Float64Array(maxMembers);
    this.mPeak = new Float64Array(maxMembers);
    this.mLen = new Float64Array(maxMembers);
    this.mUx = new Float64Array(maxMembers);
    this.mUy = new Float64Array(maxMembers);
    this.mMat = new Uint8Array(maxMembers);
    this.mFlags = new Uint8Array(maxMembers);
    this.mBroken = new Uint8Array(maxMembers);
    this.mSource = new Int32Array(maxMembers);
    this.mRho = new Float64Array(maxMembers);

    // A lock cuts its joint into as many nodes as it has sides: each member is told which side it is on.
    const sides = design.locks?.length ? lockParts(level.anchors, all, design.locks) : null;
    const index = this.nodeIndex;
    const nodeAt = (px: number, py: number, half = 0): number => {
      const key = half ? nodeKey(px, py) + '#' + half : nodeKey(px, py);
      let i = index.get(key);
      if (i === undefined) {
        i = this.nNodes++;
        index.set(key, i);
        this.x[i] = px;
        this.y[i] = py;
        this.gmass[i] = NODE_BASE_MASS;
      }
      return i;
    };
    for (const a of level.anchors) this.fixed[nodeAt(a.x, a.y)] = 1;

    const seen = new Set<string>();
    const snow = level.deckLoad ?? 0;
    all.forEach((d, source) => {
      if (d.x1 === d.x2 && d.y1 === d.y2) return;
      const a = nodeAt(d.x1, d.y1, sides ? sides.halves[2 * source] : 0);
      const b = nodeAt(d.x2, d.y2, sides ? sides.halves[2 * source + 1] : 0);
      const mat = MATERIALS[d.mat];
      // Two nodes may be joined by one deck member and one structural member.
      const pair = (a < b ? a + ':' + b : b + ':' + a) + (mat.deck ? 'd' : 's');
      if (seen.has(pair)) return;
      seen.add(pair);
      const m = this.nMembers++;
      const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
      this.ma[m] = a;
      this.mb[m] = b;
      this.mL0[m] = len;
      this.mLen[m] = len;
      this.mUx[m] = (d.x2 - d.x1) / len;
      this.mUy[m] = (d.y2 - d.y1) / len;
      this.mK[m] = mat.EA / len;
      this.mInvCapT[m] = mat.tensionMax > 0 ? 1 / mat.tensionMax : 0;
      const capC = compressionCapacity(mat, len);
      this.mInvCapC[m] = capC > 0 ? 1 / capC : 0;
      this.mMat[m] = mat.index;
      this.mFlags[m] = (mat.deck ? F_DECK : 0) | (mat.tensionOnly ? F_TENSION_ONLY : 0) | (mat.pressOnly ? F_PRESS_ONLY : 0) | (source < presetCount ? F_LOCKED : 0);
      if (mat.viscous) this.mFlags[m] |= F_VISCOUS;
      this.mSource[m] = source;
      this.mRho[m] = mat.density + (mat.deck ? snow : 0);
      const half = (this.mRho[m] * len) / 2;
      this.gmass[a] += half;
      this.gmass[b] += half;
    });

    for (const f of [...(level.presetFloats ?? []), ...design.floats]) {
      const i = index.get(nodeKey(f.x, f.y));
      if (i === undefined || this.fixed[i] || this.floatR[i] > 0) continue;
      this.floatR[i] = FLOAT_RADIUS;
      this.gmass[i] += FLOAT_MASS;
    }

    // Mass scaling: explicit integration needs every node heavy enough for
    // the stiffness attached to it. Weight is left untouched, so statics are exact.
    const sumK = new Float64Array(this.nNodes);
    for (let m = 0; m < this.nMembers; m++) {
      sumK[this.ma[m]] += this.mK[m];
      sumK[this.mb[m]] += this.mK[m];
    }
    this.hydraulics = Hydraulics.attach(this, design, all, sides, sumK);
    for (let i = 0; i < this.nNodes; i++) {
      this.mass[i] = Math.max(this.gmass[i], sumK[i] * this.dt * this.dt);
    }
    for (let m = 0; m < this.nMembers; m++) this.setDamping(m);
    this.rebuildDeckList();

    // Continuity: pair up the members that resist bending (the deck, a steel girder) and carry
    // on through a joint in the same material.
    const pairs: number[] = [];
    const stiffAt: number[][] = Array.from({ length: this.nNodes }, () => []);
    for (let m = 0; m < this.nMembers; m++) {
      if (MATERIAL_LIST[this.mMat[m]].bendEI <= 0) continue;
      stiffAt[this.ma[m]].push(m);
      stiffAt[this.mb[m]].push(m);
    }
    for (let j = 0; j < this.nNodes; j++) {
      // At a hinge the deck folds freely.
      if (this.hydraulics?.hinged[j]) continue;
      const list = stiffAt[j];
      for (let p = 0; p < list.length; p++) {
        for (let q = p + 1; q < list.length; q++) {
          if (this.mMat[list[p]] !== this.mMat[list[q]]) continue;
          const i = this.ma[list[p]] === j ? this.mb[list[p]] : this.ma[list[p]];
          const k = this.ma[list[q]] === j ? this.mb[list[q]] : this.ma[list[q]];
          const ax = this.x[i] - this.x[j];
          const ay = this.y[i] - this.y[j];
          const bx = this.x[k] - this.x[j];
          const by = this.y[k] - this.y[j];
          const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
          if (cos < -0.5) pairs.push(list[p], list[q], i, j, k);
        }
      }
    }
    const nb = pairs.length / 5;
    this.nBends = nb;
    this.bi = new Int32Array(nb);
    this.bj = new Int32Array(nb);
    this.bk = new Int32Array(nb);
    this.bm1 = new Int32Array(nb);
    this.bm2 = new Int32Array(nb);
    this.bK = new Float64Array(nb);
    this.bC = new Float64Array(nb);
    this.bPhi0 = new Float64Array(nb);
    this.bInvCap = new Float64Array(nb);
    this.bMoment = new Float64Array(nb);
    this.bUtil = new Float64Array(nb);
    this.bActive = new Uint8Array(nb);
    for (let b = 0; b < nb; b++) {
      const m1 = pairs[b * 5];
      const m2 = pairs[b * 5 + 1];
      const i = pairs[b * 5 + 2];
      const j = pairs[b * 5 + 3];
      const k = pairs[b * 5 + 4];
      const mat = MATERIAL_LIST[this.mMat[m1]];
      const l1 = this.mL0[m1];
      const l2 = this.mL0[m2];
      this.bm1[b] = m1;
      this.bm2[b] = m2;
      this.bi[b] = i;
      this.bj[b] = j;
      this.bk[b] = k;
      this.bK[b] = (2 * mat.bendEI) / (l1 + l2);
      const ax = this.x[i] - this.x[j];
      const ay = this.y[i] - this.y[j];
      const bx = this.x[k] - this.x[j];
      const by = this.y[k] - this.y[j];
      this.bPhi0[b] = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      this.bInvCap[b] = 1 / mat.bendMax;
      const inertia = this.fixed[j] ? Math.min(this.mass[i], this.mass[k]) : this.mass[j];
      this.bC[b] = this.conservative ? 0 : (2 * 0.15 * Math.sqrt(this.bK[b] * inertia)) / (1 / l1 + 1 / l2);
      this.bActive[b] = 1;
    }

    let spawnGround = Infinity;
    level.vehicles.forEach((s, train) => {
      const spec = VEHICLE_SPECS[s.type];
      const dir = s.dir ?? 1;
      const cars = Math.max(1, s.cars ?? 1);
      let ahead: Vehicle | null = null;
      // A train is so many cars, each one a vehicle in its own right, coupled to the one ahead.
      for (let k = 0; k < cars; k++) {
        const x = s.x - dir * k * (spec.length + COUPLER_GAP);
        const ground = s.y === undefined ? this.terrain.groundY(x) : this.terrain.groundNear(x, s.y);
        // Each vehicle falls from its own road: the lower of where it sets off and where it is bound for.
        const road = Math.min(ground, this.terrain.groundNear(s.goalX, ground));
        spawnGround = Math.min(spawnGround, road);
        const v = new Vehicle(spec, this.vehicles.length, x, ground, dir, s.goalX, SETTLE_TIME + (s.delay ?? 0), s.speed ?? spec.speed, this.dt);
        if (spec.coasts !== undefined) standOnSlope(v, this.terrain, ground);
        v.failY = level.failY ?? (isFinite(road) ? road - 4.5 : level.bounds.minY - 5);
        v.downY = level.failY ?? (isFinite(road) ? road - 1.5 : v.failY);
        // On a site that declares its course, a vehicle that sets off from it is judged against it all the way.
        const course = s.course ?? level.course;
        if (course && level.failY === undefined && Math.abs(ground - courseHeight(course, x)) < 1.5) {
          v.onCourse = true;
          v.course = course;
          this.followCourse(v);
        }
        if (cars > 1) {
          v.train = train;
          v.ahead = ahead;
          ahead = v;
          this.hasTrains = true;
        }
        this.vehicles.push(v);
      }
    });
    this.failY = level.failY ?? (isFinite(spawnGround) ? spawnGround - 4.5 : level.bounds.minY - 5);
    this.downY = level.failY ?? (isFinite(spawnGround) ? spawnGround - 1.5 : this.failY);

    // Once across, vehicles drive on and pull over one behind the other, the
    // last of the convoy just past the finish line: the bridgehead stays clear.
    for (const dir of [1, -1] as const) {
      const convoy = this.vehicles.filter((v) => v.dir === dir).sort((a, b) => (a.x - b.x) * dir);
      if (!convoy.length) continue;
      let line = Infinity;
      for (const v of convoy) line = Math.min(line, v.goalX * dir);
      let at = line + 6;
      convoy.forEach((v, k) => {
        at += v.spec.length / 2;
        v.parkX = Math.max(at, v.goalX * dir + 2) * dir;
        // The cars of a train stop as they run: coupled.
        const coupled = convoy[k + 1]?.ahead === v || (v.ahead !== null && v.ahead === convoy[k + 1]);
        at = v.parkX * dir + v.spec.length / 2 + (coupled ? COUPLER_GAP : 3.5);
      });
    }

    this.projectiles = level.attacks?.length ? new Projectiles(this, level.attacks) : null;
    this.boats = level.boats?.length ? new Boats(this, level.boats) : null;
    this.masonry = Masonry.of(this);
  }

  private setDamping(m: number): void {
    const a = this.ma[m];
    const b = this.mb[m];
    const mA = this.fixed[a] ? Infinity : this.mass[a];
    const mB = this.fixed[b] ? Infinity : this.mass[b];
    let reduced: number;
    if (mA === Infinity && mB === Infinity) reduced = 0;
    else if (mA === Infinity) reduced = mB;
    else if (mB === Infinity) reduced = mA;
    else reduced = (mA * mB) / (mA + mB);
    this.mC[m] = this.conservative ? 0 : 2 * MATERIAL_LIST[this.mMat[m]].damping * Math.sqrt(this.mK[m] * reduced);
    // A damper's coefficient is its own; never so much that it would turn the speed of a light joint round within a step.
    const viscous = MATERIAL_LIST[this.mMat[m]].viscous;
    if (viscous && !this.conservative) this.mC[m] = Math.min(viscous, (0.5 * reduced) / this.dt);
  }

  /** Index of the node at a grid point of the original design, or -1. At a lock, `half` says which of its sides: the first by default. */
  nodeAt(px: number, py: number, half = 0): number {
    return this.nodeIndex.get(half ? nodeKey(px, py) + '#' + half : nodeKey(px, py)) ?? -1;
  }

  /** Re-applies mass scaling to a node after the members attached to it changed. */
  private rescaleNode(i: number): void {
    if (this.fixed[i]) return;
    let sumK = 0;
    for (let m = 0; m < this.nMembers; m++) {
      if (!this.mBroken[m] && (this.ma[m] === i || this.mb[m] === i)) sumK += this.mK[m];
    }
    this.mass[i] = Math.max(this.gmass[i], sumK * this.dt * this.dt);
  }

  private rebuildDeckList(): void {
    this.deckList = [];
    for (let m = 0; m < this.nMembers; m++) {
      if (!this.mBroken[m] && this.mFlags[m] & F_DECK) this.deckList.push(m);
    }
  }

  /** Advances the simulation by `seconds`, in whole physics steps. */
  advance(seconds: number): void {
    const n = Math.round(seconds / this.dt);
    for (let i = 0; i < n; i++) this.step();
  }

  step(): void {
    const dt = this.dt;
    const t = this.time;
    const ramp = this.conservative || t >= RAMP_TIME ? 1 : smooth(t / RAMP_TIME);

    // An earthquake is simulated in the frame of the shaking ground: every
    // mass feels an inertial force opposite to the ground's acceleration.
    let ax = 0;
    let g = this.gravity * ramp;
    const q = this.level.quake;
    if (q && t >= q.start && t <= q.start + q.duration) {
      const u = (t - q.start) / q.duration;
      const envelope = Math.sin(Math.PI * u) ** 2;
      ax = q.accel * envelope * Math.sin(2 * Math.PI * q.freq * (t - q.start));
      g += (q.vertical ?? 0) * envelope * Math.sin(2 * Math.PI * q.freq * 1.37 * (t - q.start) + 1.1);
    }
    this.quakeAccel = ax;
    if (this.hasWind) windAt(this.level.wind!, t, this.wind);

    const n = this.nNodes;
    const fx = this.fx;
    const fy = this.fy;
    const gm = this.gmass;
    const ex = this.extFx;
    const ey = this.extFy;
    for (let i = 0; i < n; i++) {
      fx[i] = ex[i] * ramp - gm[i] * ax;
      fy[i] = ey[i] * ramp - gm[i] * g;
    }

    const shots = this.projectiles;
    if (shots) shots.reach(g);
    const moving = this.hydraulics;
    if (moving) moving.drive();
    this.memberForces();
    if (moving) moving.forces(g);
    if (this.nBends > 0) this.bendingForces();
    if (this.masonry) this.masonry.forces();
    if (this.hasWind) this.windForces();
    if (this.water) this.waterForces(this.water, g, t);
    for (const v of this.vehicles) this.vehicleForces(v, g, ax);
    if (this.hasTrains) this.couplings();
    if (this.vehicles.length > 1) this.vehicleContacts();
    if (shots) shots.forces(g, ax);

    // Integrate (semi-implicit Euler: velocities first, then positions).
    const settle = t < SETTLE_TIME ? SETTLE_DAMPING * (1 - smooth((t - 0.5 * SETTLE_TIME) / (0.5 * SETTLE_TIME))) : 0;
    const keep = this.conservative ? 1 : 1 - (settle + AIR_DAMPING) * dt;
    const x = this.x;
    const y = this.y;
    const vx = this.vx;
    const vy = this.vy;
    const mass = this.mass;
    const fixed = this.fixed;
    const ra = this.forceAlpha;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) {
        this.rx[i] += (-fx[i] - this.rx[i]) * ra;
        this.ry[i] += (-fy[i] - this.ry[i]) * ra;
        continue;
      }
      const im = dt / mass[i];
      const nvx = (vx[i] + fx[i] * im) * keep;
      const nvy = (vy[i] + fy[i] * im) * keep;
      vx[i] = nvx;
      vy[i] = nvy;
      x[i] += nvx * dt;
      y[i] += nvy * dt;
    }
    for (const v of this.vehicles) this.integrateVehicle(v, dt);
    if (shots) shots.integrate(dt);

    if ((this.steps & 3) === 0) this.collideNodes();
    if (this.breakQueue.length || this.bendQueue.length) this.processBreaks();
    if (this.boats) this.boats.sail();
    if ((this.steps & 15) === 0) this.updateVehicleStates();

    this.time = t + dt;
    this.steps++;
  }

  private memberForces(): void {
    const { x, y, vx, vy, fx, fy, ma, mb, mL0, mK, mC, mForce, mUtil, mPeak, mFlags, mBroken, mInvCapT, mInvCapC, mLen, mUx, mUy } = this;
    const alpha = this.forceAlpha;
    const canBreak = !this.unbreakable;
    const count = this.nMembers;
    // A cable bent around a boulder is longer than the line between its joints: its force is worked out there.
    const shots = this.projectiles;
    const bent = shots ? shots.wrapped : null;
    // And the chain of cables that holds a boulder gives back less than it took.
    const held = shots ? shots.held : null;
    for (let m = 0; m < count; m++) {
      if (mBroken[m]) continue;
      if (bent !== null && bent[m] !== 0 && shots!.pull(m)) continue;
      const a = ma[m];
      const b = mb[m];
      const dx = x[b] - x[a];
      const dy = y[b] - y[a];
      const len = Math.sqrt(dx * dx + dy * dy) || 1e-9;
      const ux = dx / len;
      const uy = dy / len;
      mLen[m] = len;
      mUx[m] = ux;
      mUy[m] = uy;
      const ext = len - mL0[m];
      const flags = mFlags[m];
      let elastic = mK[m] * ext;
      let f: number;
      if (flags & F_TENSION_ONLY) {
        if (ext <= 0) {
          elastic = 0;
          f = 0;
        } else {
          const rate = (vx[b] - vx[a]) * ux + (vy[b] - vy[a]) * uy;
          f = elastic + mC[m] * rate;
          if (held !== null && held[m] !== 0) f -= shots!.give(m, elastic, rate);
          if (f < 0) f = 0;
        }
      } else if (flags & F_PRESS_ONLY) {
        // Stone: the mirror image of a cable. Pulled apart, two blocks hold nothing between them.
        if (ext >= 0) {
          elastic = 0;
          f = 0;
        } else {
          f = elastic + mC[m] * ((vx[b] - vx[a]) * ux + (vy[b] - vy[a]) * uy);
          if (f > 0) f = 0;
        }
      } else {
        f = elastic + mC[m] * ((vx[b] - vx[a]) * ux + (vy[b] - vy[a]) * uy);
      }
      const px = f * ux;
      const py = f * uy;
      fx[a] += px;
      fy[a] += py;
      fx[b] -= px;
      fy[b] -= py;

      const fs = mForce[m] + ((flags & F_VISCOUS ? f : elastic) - mForce[m]) * alpha;
      mForce[m] = fs;
      const util = fs >= 0 ? fs * mInvCapT[m] : -fs * mInvCapC[m];
      mUtil[m] = util;
      if (util > mPeak[m]) mPeak[m] = util;
      if (util > 1 && canBreak && !(flags & F_DEBRIS)) this.breakQueue.push(m);
    }
  }

  /**
   * Smooths the force of a member and judges it, as `memberForces` does for every member: its
   * load is that force over its strength in that direction, and past 1 it breaks.
   */
  judge(m: number, elastic: number): void {
    const fs = this.mForce[m] + (elastic - this.mForce[m]) * this.forceAlpha;
    this.mForce[m] = fs;
    const util = fs >= 0 ? fs * this.mInvCapT[m] : -fs * this.mInvCapC[m];
    this.mUtil[m] = util;
    if (util > this.mPeak[m]) this.mPeak[m] = util;
    if (util > 1 && !this.unbreakable && !(this.mFlags[m] & F_DEBRIS)) this.breakQueue.push(m);
  }

  /**
   * Bending of the deck. The joint between two deck members acts as an
   * angular spring: a moment M = (E·I / L)·Δφ opposes any change of the
   * angle φ between them, and the deck snaps there when M exceeds its strength.
   */
  private bendingForces(): void {
    const { x, y, vx, vy, fx, fy, bi, bj, bk, bK, bC, bPhi0, bMoment, bUtil, bInvCap, bActive, mPeak, bm1, bm2 } = this;
    const alpha = this.forceAlpha;
    const canBreak = !this.unbreakable;
    for (let b = 0; b < this.nBends; b++) {
      if (!bActive[b]) continue;
      const i = bi[b];
      const j = bj[b];
      const k = bk[b];
      const ax = x[i] - x[j];
      const ay = y[i] - y[j];
      const bx = x[k] - x[j];
      const by = y[k] - y[j];
      const a2 = ax * ax + ay * ay;
      const b2 = bx * bx + by * by;
      if (a2 < 1e-12 || b2 < 1e-12) continue;
      let dphi = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) - bPhi0[b];
      if (dphi > Math.PI) dphi -= 2 * Math.PI;
      else if (dphi < -Math.PI) dphi += 2 * Math.PI;
      // Gradient of φ with respect to the two arms.
      const gax = ay / a2;
      const gay = -ax / a2;
      const gbx = -by / b2;
      const gby = bx / b2;
      const rate = gax * (vx[i] - vx[j]) + gay * (vy[i] - vy[j]) + gbx * (vx[k] - vx[j]) + gby * (vy[k] - vy[j]);
      const elastic = bK[b] * dphi;
      const moment = elastic + bC[b] * rate;
      const fix = -moment * gax;
      const fiy = -moment * gay;
      const fkx = -moment * gbx;
      const fky = -moment * gby;
      fx[i] += fix;
      fy[i] += fiy;
      fx[k] += fkx;
      fy[k] += fky;
      fx[j] -= fix + fkx;
      fy[j] -= fiy + fky;

      const ms = bMoment[b] + (elastic - bMoment[b]) * alpha;
      bMoment[b] = ms;
      const util = (ms < 0 ? -ms : ms) * bInvCap[b];
      bUtil[b] = util;
      if (util > mPeak[bm1[b]]) mPeak[bm1[b]] = util;
      if (util > mPeak[bm2[b]]) mPeak[bm2[b]] = util;
      if (util > 1 && canBreak) this.bendQueue.push(b);
    }
  }

  /** Aerodynamic force on every member: normal pressure of the relative wind. */
  private windForces(): void {
    const { vx, vy, fx, fy, ma, mb, mBroken, mLen, mUx, mUy, mMat, mass, fixed } = this;
    const wx = this.wind[0];
    const wy = this.wind[1];
    const count = this.nMembers;
    const maxGain = 0.4 / this.dt;
    for (let m = 0; m < count; m++) {
      if (mBroken[m]) continue;
      const a = ma[m];
      const b = mb[m];
      const rx = wx - 0.5 * (vx[a] + vx[b]);
      const ry = wy - 0.5 * (vy[a] + vy[b]);
      const nx = -mUy[m];
      const ny = mUx[m];
      const un = rx * nx + ry * ny;
      const speed = Math.sqrt(rx * rx + ry * ry);
      let gain = 0.5 * RHO_AIR * 1.2 * MATERIAL_LIST[mMat[m]].windWidth * mLen[m] * speed;
      // A drag force must never reverse the relative velocity within one step.
      const lightest = Math.min(fixed[a] ? Infinity : mass[a], fixed[b] ? Infinity : mass[b]);
      if (gain > maxGain * lightest) gain = maxGain * lightest;
      const half = 0.5 * gain * un;
      fx[a] += half * nx;
      fy[a] += half * ny;
      fx[b] += half * nx;
      fy[b] += half * ny;
    }
  }

  /** Sets the heights below which a vehicle has fallen from the road of the course, where it is now. */
  private followCourse(v: Vehicle): void {
    const road = courseHeight(v.course!, v.x);
    v.failY = road - 4.5;
    v.downY = road - 1.5;
  }

  /** Buoyancy and drag on floats and on submerged members. */
  private waterForces(w: WaterDef, g: number, t: number): void {
    const { x, y, vx, vy, fx, fy, floatR, mass, fixed } = this;
    const amp = w.waveAmp ?? 0;
    const top = w.level + amp;
    const current = w.current ?? 0;
    const maxGain = 0.4 / this.dt;
    const n = this.nNodes;
    const waveOm = (2 * Math.PI) / (w.wavePeriod ?? 4);
    const waveK = (2 * Math.PI) / (w.waveLength ?? 12);

    for (let i = 0; i < n; i++) {
      const r = floatR[i];
      if (r === 0) continue;
      const bottom = y[i] - FLOAT_DROP - r;
      if (bottom >= top) continue;
      const eta = amp === 0 ? w.level : w.level + amp * Math.sin(waveK * x[i] - waveOm * t);
      let h = eta - bottom;
      if (h <= 0) continue;
      if (h > 2 * r) h = 2 * r;
      const d = r - h;
      // Area of the immersed circular segment (guarded against rounding at the tangent point).
      const area = Math.max(0, r * r * Math.acos(Math.max(-1, Math.min(1, d / r))) - d * Math.sqrt(Math.max(0, r * r - d * d)));
      const frac = area / (Math.PI * r * r);
      fy[i] += RHO_WATER * g * area * FLOAT_WIDTH;
      const ux = current - vx[i];
      const uy = (amp === 0 ? 0 : -amp * waveOm * Math.cos(waveK * x[i] - waveOm * t)) - vy[i];
      const speed = Math.sqrt(ux * ux + uy * uy);
      let gain = 0.5 * RHO_WATER * 0.9 * 2 * r * FLOAT_WIDTH * speed * frac + FLOAT_DAMPING * Math.sqrt(frac * 0.5);
      if (gain > maxGain * mass[i]) gain = maxGain * mass[i];
      fx[i] += gain * ux;
      fy[i] += gain * uy;
    }

    const { ma, mb, mBroken, mLen, mL0, mFlags, mUx, mUy, mMat } = this;
    const count = this.nMembers;
    for (let m = 0; m < count; m++) {
      if (mBroken[m]) continue;
      const a = ma[m];
      const b = mb[m];
      if (y[a] >= top && y[b] >= top) continue;
      const da = (amp === 0 ? w.level : w.level + amp * Math.sin(waveK * x[a] - waveOm * t)) - y[a];
      const db = (amp === 0 ? w.level : w.level + amp * Math.sin(waveK * x[b] - waveOm * t)) - y[b];
      if (da <= 0 && db <= 0) continue;
      let wet: number;
      let shareA: number;
      if (da > 0 && db > 0) {
        wet = 1;
        shareA = 0.5;
      } else if (da > 0) {
        wet = da / (da - db);
        shareA = 1 - wet / 2;
      } else {
        wet = db / (db - da);
        shareA = wet / 2;
      }
      const mat = MATERIAL_LIST[mMat[m]];
      // A stone that has been pulled apart is no longer than it was: the way its two joints have parted displaces no water.
      const wetLen = (mFlags[m] & F_PRESS_ONLY && mLen[m] > mL0[m] ? mL0[m] : mLen[m]) * wet;
      const buoy = RHO_WATER * g * (mat.density / mat.bulkDensity) * wetLen;
      fy[a] += buoy * shareA;
      fy[b] += buoy * (1 - shareA);

      const ux = current - (shareA * vx[a] + (1 - shareA) * vx[b]);
      const uy = -(shareA * vy[a] + (1 - shareA) * vy[b]);
      const tx = mUx[m];
      const ty = mUy[m];
      const un = -ux * ty + uy * tx;
      const ut = ux * tx + uy * ty;
      const speed = Math.sqrt(ux * ux + uy * uy);
      let gain = 0.5 * RHO_WATER * mat.windWidth * wetLen * speed;
      const lightest = Math.min(fixed[a] ? Infinity : mass[a], fixed[b] ? Infinity : mass[b]);
      if (gain * 1.1 > maxGain * lightest) gain = (maxGain * lightest) / 1.1;
      const dragX = gain * (1.1 * un * -ty + 0.06 * ut * tx);
      const dragY = gain * (1.1 * un * tx + 0.06 * ut * ty);
      fx[a] += dragX * shareA;
      fy[a] += dragY * shareA;
      fx[b] += dragX * (1 - shareA);
      fy[b] += dragY * (1 - shareA);
    }
  }

  private addContact(pen: number, nx: number, ny: number, member: number, t: number): void {
    const { cPen, cNx, cNy, cT, cMem } = this;
    for (let i = 0; i < this.cN; i++) {
      // Contacts facing the same way describe the same surface: keep the deepest.
      if (nx * cNx[i] + ny * cNy[i] > 0.9) {
        if (pen > cPen[i]) {
          cPen[i] = pen;
          cNx[i] = nx;
          cNy[i] = ny;
          cT[i] = t;
          cMem[i] = member;
        }
        return;
      }
    }
    if (this.cN < 6) {
      const i = this.cN++;
      cPen[i] = pen;
      cNx[i] = nx;
      cNy[i] = ny;
      cT[i] = t;
      cMem[i] = member;
    }
  }

  /** Finds what a disc of radius r centred on (px, py) touches: ground and nearby deck. */
  private collect(px: number, py: number, r: number): void {
    this.cN = 0;
    const T = this.terrain;
    if (T.edgeCount > 0) {
      if (T.inside(px, py)) {
        if (T.nearest(px, py, 4)) {
          const d = T.nDist;
          if (d > 1e-7) this.addContact(r + d, (T.nX - px) / d, (T.nY - py) / d, -1, 0);
          else this.addContact(r, T.enx[T.nEdge], T.eny[T.nEdge], -1, 0);
        }
      } else {
        const c0 = T.cellOf(px - r);
        const c1 = T.cellOf(px + r);
        const r2 = r * r;
        for (let c = c0; c <= c1; c++) {
          const end = T.cellStart[c + 1];
          for (let k = T.cellStart[c]; k < end; k++) {
            const e = T.cellItems[k];
            const ax = T.ex1[e];
            const ay = T.ey1[e];
            const dx = T.ex2[e] - ax;
            const dy = T.ey2[e] - ay;
            let u = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const qx = px - (ax + u * dx);
            const qy = py - (ay + u * dy);
            const d2 = qx * qx + qy * qy;
            if (d2 >= r2) continue;
            const d = Math.sqrt(d2);
            if (d > 1e-7) this.addContact(r - d, qx / d, qy / d, -1, 0);
            else this.addContact(r, T.enx[e], T.eny[e], -1, 0);
          }
        }
      }
    }
    const near = this.nearDeck;
    const { x, y, ma, mb } = this;
    const r2 = r * r;
    for (let k = 0; k < near.length; k++) {
      const m = near[k];
      const ax = x[ma[m]];
      const ay = y[ma[m]];
      const bx = x[mb[m]];
      const by = y[mb[m]];
      if (px < (ax < bx ? ax : bx) - r || px > (ax > bx ? ax : bx) + r) continue;
      if (py < (ay < by ? ay : by) - r || py > (ay > by ? ay : by) + r) continue;
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-12) continue;
      let u = ((px - ax) * dx + (py - ay) * dy) / l2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = px - (ax + u * dx);
      const qy = py - (ay + u * dy);
      const d2 = qx * qx + qy * qy;
      if (d2 >= r2) continue;
      const d = Math.sqrt(d2);
      if (d > 1e-7) {
        this.addContact(r - d, qx / d, qy / d, m, u);
      } else {
        const l = Math.sqrt(l2);
        const s = dx >= 0 ? 1 : -1;
        this.addContact(r, (-dy / l) * s, (dx / l) * s, m, u);
      }
    }
  }

  private vehicleForces(v: Vehicle, g: number, ax: number): void {
    const spec = v.spec;
    const dt = this.dt;
    const { x, y, vx, vy, fx, fy, ma, mb } = this;
    const cosA = Math.cos(v.angle);
    const sinA = Math.sin(v.angle);
    const R = spec.wheelRadius;

    // Deck members close enough to matter for this vehicle.
    const reach = spec.length / 2 + 1.5;
    const near = this.nearDeck;
    near.length = 0;
    const deck = this.deckList;
    for (let k = 0; k < deck.length; k++) {
      const m = deck[k];
      const xa = x[ma[m]];
      const xb = x[mb[m]];
      if ((xa < xb ? xa : xb) > v.x + reach || (xa > xb ? xa : xb) < v.x - reach) continue;
      const ya = y[ma[m]];
      const yb = y[mb[m]];
      if ((ya < yb ? ya : yb) > v.y + reach || (ya > yb ? ya : yb) < v.y - reach) continue;
      near.push(m);
    }

    v.fx = -spec.mass * ax;
    v.fy = -spec.mass * g;
    v.tq = 0;

    const rolling = v.state === 'driving' || (v.state === 'arrived' && (v.parkX - v.x) * v.dir > 0);
    const target = rolling ? Math.min(v.cruise, v.speedLimit) : 0;
    const omegaTarget = (-v.dir * target) / R;
    const travel = 0.22;
    const loadAlpha = this.forceAlpha;

    for (let i = 0; i < v.n; i++) {
      let wfx = -spec.wheelMass * ax;
      let wfy = -spec.wheelMass * g;
      let wtq = 0;
      const wx = v.wx[i];
      const wy = v.wy[i];
      const wvx = v.wvx[i];
      const wvy = v.wvy[i];

      // Suspension: a soft spring along the body's vertical, a stiff link along its length.
      const mx = v.axleX[i];
      const my = spec.axleY;
      const armX = cosA * mx - sinA * my;
      const armY = sinA * mx + cosA * my;
      const dx = wx - (v.x + armX);
      const dy = wy - (v.y + armY);
      const dvx = wvx - (v.vx - v.w * armY);
      const dvy = wvy - (v.vy + v.w * armX);
      const du = -sinA * dx + cosA * dy;
      const dr = cosA * dx + sinA * dy;
      const dvu = -sinA * dvx + cosA * dvy;
      const dvr = cosA * dvx + sinA * dvy;
      let fu = -v.suspK * du - v.suspC * dvu;
      if (du < 0) fu -= 4 * v.suspK * du;
      else if (du > travel) fu -= 10 * v.suspK * (du - travel);
      const fr = -v.lateralK * dr - v.lateralC * dvr;
      const sx = -sinA * fu + cosA * fr;
      const sy = cosA * fu + sinA * fr;
      wfx += sx;
      wfy += sy;
      v.fx -= sx;
      v.fy -= sy;
      v.tq -= (wx - v.x) * sy - (wy - v.y) * sx;

      // Engine and brakes act on the wheel; the body takes the reaction.
      let motor = v.motorGain * (omegaTarget - v.wOmega[i]);
      if (motor > v.motorMax) motor = v.motorMax;
      else if (motor < -v.motorMax) motor = -v.motorMax;
      wtq += motor;
      v.tq -= motor;

      // Tyre contacts.
      let load = 0;
      this.collect(wx, wy, R);
      for (let c = 0; c < this.cN; c++) {
        const nx = this.cNx[c];
        const ny = this.cNy[c];
        const pen = this.cPen[c];
        const m = this.cMem[c];
        const u = this.cT[c];
        let svx = 0;
        let svy = 0;
        let a = 0;
        let b = 0;
        if (m >= 0) {
          a = ma[m];
          b = mb[m];
          svx = (1 - u) * vx[a] + u * vx[b];
          svy = (1 - u) * vy[a] + u * vy[b];
        }
        const rvx = wvx - svx;
        const rvy = wvy - svy;
        const squash = pen / (0.35 * R);
        let N = v.tireK * pen * (1 + squash * squash) - v.tireC * (rvx * nx + rvy * ny);
        if (N <= 0) continue;
        const tx = ny;
        const ty = -nx;
        const slip = rvx * tx + rvy * ty + R * v.wOmega[i];
        let ft = -v.slipC * slip;
        const limit = this.tireMu * N;
        if (ft > limit) ft = limit;
        else if (ft < -limit) ft = -limit;
        const cx = N * nx + ft * tx;
        const cy = N * ny + ft * ty;
        wfx += cx;
        wfy += cy;
        wtq += R * ft;
        load += N;
        if (m >= 0) {
          fx[a] -= cx * (1 - u);
          fy[a] -= cy * (1 - u);
          fx[b] -= cx * u;
          fy[b] -= cy * u;
        }
      }
      v.wLoad[i] += (load - v.wLoad[i]) * loadAlpha;
      v.wfx[i] = wfx;
      v.wfy[i] = wfy;
      v.wTq[i] = wtq;
    }

    // Body against ground and deck (only matters once something has gone wrong).
    const hull = v.hull;
    const hullK = (spec.mass * 9.81) / 0.012;
    const hullMass = spec.mass / 4;
    const hullC = Math.sqrt(hullK * hullMass);
    const hullSlip = (0.25 * hullMass) / dt;
    for (let h = 0; h < hull.length; h += 2) {
      const lx = cosA * hull[h] - sinA * hull[h + 1];
      const ly = sinA * hull[h] + cosA * hull[h + 1];
      const px = v.x + lx;
      const py = v.y + ly;
      this.collect(px, py, HULL_RADIUS);
      if (this.cN === 0) continue;
      const pvx = v.vx - v.w * ly;
      const pvy = v.vy + v.w * lx;
      for (let c = 0; c < this.cN; c++) {
        const nx = this.cNx[c];
        const ny = this.cNy[c];
        const pen = this.cPen[c];
        const m = this.cMem[c];
        const u = this.cT[c];
        let svx = 0;
        let svy = 0;
        let a = 0;
        let b = 0;
        if (m >= 0) {
          a = ma[m];
          b = mb[m];
          svx = (1 - u) * vx[a] + u * vx[b];
          svy = (1 - u) * vy[a] + u * vy[b];
        }
        const rvx = pvx - svx;
        const rvy = pvy - svy;
        const closing = -(rvx * nx + rvy * ny);
        const crush = pen / 0.15;
        const N = hullK * pen * (1 + crush * crush) + hullC * closing;
        if (N <= 0) continue;
        if (closing > KNOCK_SPEED) this.knock(v, px, py, closing, m < 0);
        const tx = ny;
        const ty = -nx;
        let ft = -hullSlip * (rvx * tx + rvy * ty);
        const limit = this.hullMu * N;
        if (ft > limit) ft = limit;
        else if (ft < -limit) ft = -limit;
        const cx = N * nx + ft * tx;
        const cy = N * ny + ft * ty;
        v.fx += cx;
        v.fy += cy;
        v.tq += lx * cy - ly * cx;
        if (m >= 0) {
          fx[a] -= cx * (1 - u);
          fy[a] -= cy * (1 - u);
          fx[b] -= cx * u;
          fy[b] -= cy * u;
        }
      }
    }

    if (spec.coasts !== undefined) coast(this, v);
    if (this.hasWind) {
      const rx = this.wind[0] - v.vx;
      const ry = this.wind[1] - v.vy;
      const speed = Math.sqrt(rx * rx + ry * ry);
      const gain = 0.5 * RHO_AIR * 0.9 * spec.frontalArea * speed;
      v.fx += gain * rx;
      v.fy += gain * ry * 0.5;
    }
    if (this.water) this.vehicleWater(v, this.water, g, cosA, sinA);
  }

  /**
   * The cars of a train hold one another by their couplers: a short, stiff, well damped bar between
   * the rear of one body and the front of the next, pinned at both ends. It pulls and it pushes,
   * and lets the cars follow the line of the track one after the other.
   */
  private couplings(): void {
    for (const b of this.vehicles) {
      const a = b.ahead;
      if (!a) continue;
      const half = a.spec.length / 2;
      const height = a.spec.bodyBottom + 0.35;
      // Rear end of the car ahead, front end of this one, from their centres of mass.
      const ax = -a.dir * half;
      const bx = b.dir * half;
      const cosA = Math.cos(a.angle);
      const sinA = Math.sin(a.angle);
      const cosB = Math.cos(b.angle);
      const sinB = Math.sin(b.angle);
      const rax = cosA * ax - sinA * height;
      const ray = sinA * ax + cosA * height;
      const rbx = cosB * bx - sinB * height;
      const rby = sinB * bx + cosB * height;
      const dx = a.x + rax - (b.x + rbx);
      const dy = a.y + ray - (b.y + rby);
      const dist = Math.sqrt(dx * dx + dy * dy) || 1e-9;
      const ux = dx / dist;
      const uy = dy / dist;
      const rvx = a.vx - a.w * ray - (b.vx - b.w * rby);
      const rvy = a.vy + a.w * rax - (b.vy + b.w * rbx);
      // Stiff enough to stretch by a centimetre under a third of a car's weight.
      const k = (a.spec.mass * 9.81) / 0.03;
      const c = 2 * 0.6 * Math.sqrt((k * a.spec.mass) / 2);
      const f = k * (dist - COUPLER_GAP) + c * (rvx * ux + rvy * uy);
      const fx = f * ux;
      const fy = f * uy;
      b.fx += fx;
      b.fy += fy;
      b.tq += rbx * fy - rby * fx;
      a.fx -= fx;
      a.fy -= fy;
      a.tq -= rax * fy - ray * fx;
    }
  }

  /**
   * Vehicles are solid to one another. On the road they keep their distance, so this only
   * matters once something has gone wrong and they end up in a heap.
   *
   * Those that travel in opposite directions each have their own lane, side by side across
   * the width of the bridge: they pass one another without touching, and what the bridge
   * feels is the sum of their weights.
   */
  private vehicleContacts(): void {
    const vs = this.vehicles;
    for (let i = 1; i < vs.length; i++) {
      const a = vs[i];
      for (let j = 0; j < i; j++) {
        const b = vs[j];
        if (a.dir !== b.dir) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const reach = a.reach + b.reach;
        if (dx * dx + dy * dy > reach * reach) continue;
        this.pushOut(a, b);
        this.pushOut(b, a);
      }
    }
  }

  /** A body hits something hard: reported once per knock, not at every step of the contact. */
  private knock(v: Vehicle, x: number, y: number, speed: number, ground: boolean): void {
    if (this.time - v.knockTime > 0.3) this.events.push({ type: 'impact', t: this.time, vehicle: v.index, x, y, strength: speed, ground });
    v.knockTime = this.time;
  }

  /** Pushes the corners and the wheels of `p` out of the body of `q`, and `q` back with the same force. */
  private pushOut(p: Vehicle, q: Vehicle): void {
    const cosP = Math.cos(p.angle);
    const sinP = Math.sin(p.angle);
    const cosQ = Math.cos(q.angle);
    const sinQ = Math.sin(q.angle);
    const half = q.spec.length / 2;
    const bottom = q.spec.bodyBottom;
    const top = q.spec.bodyTop;
    // The lighter of the two sets the stiffness: it sinks 6 mm into the other under its own weight.
    const light = Math.min(p.spec.mass, q.spec.mass);
    const k = (light * 9.81) / 0.006;
    const c = Math.sqrt((k * light) / 4);
    const slip = (0.25 * (light / 4)) / this.dt;
    const most = 80 * light * 9.81;
    const hull = p.hull;
    const points = hull.length / 2;
    for (let h = 0; h < points + p.n; h++) {
      // First the points of the body outline, then the wheels.
      const wheel = h - points;
      let px: number;
      let py: number;
      let pvx: number;
      let pvy: number;
      let lx = 0;
      let ly = 0;
      let r = 0;
      if (wheel < 0) {
        lx = cosP * hull[2 * h] - sinP * hull[2 * h + 1];
        ly = sinP * hull[2 * h] + cosP * hull[2 * h + 1];
        px = p.x + lx;
        py = p.y + ly;
        pvx = p.vx - p.w * ly;
        pvy = p.vy + p.w * lx;
      } else {
        px = p.wx[wheel];
        py = p.wy[wheel];
        pvx = p.wvx[wheel];
        pvy = p.wvy[wheel];
        r = p.spec.wheelRadius;
      }
      // Where the point is in the frame of the other body.
      const rx = px - q.x;
      const ry = py - q.y;
      const qx = cosQ * rx + sinQ * ry;
      const qy = cosQ * ry - sinQ * rx;
      const left = qx + half + r;
      const right = half + r - qx;
      const down = qy - bottom + r;
      const up = top + r - qy;
      if (left <= 0 || right <= 0 || down <= 0 || up <= 0) continue;
      // It leaves through the nearest face.
      let pen = left;
      let nqx = -1;
      let nqy = 0;
      if (right < pen) {
        pen = right;
        nqx = 1;
      }
      if (down < pen) {
        pen = down;
        nqx = 0;
        nqy = -1;
      }
      if (up < pen) {
        pen = up;
        nqx = 0;
        nqy = 1;
      }
      const nx = cosQ * nqx - sinQ * nqy;
      const ny = sinQ * nqx + cosQ * nqy;
      const rvx = pvx - (q.vx - q.w * ry);
      const rvy = pvy - (q.vy + q.w * rx);
      const closing = -(rvx * nx + rvy * ny);
      let N = k * Math.min(pen, 0.4) + c * closing;
      if (N <= 0) continue;
      if (N > most) N = most;
      if (closing > KNOCK_SPEED) this.knock(p, px, py, closing, false);
      const tx = ny;
      const ty = -nx;
      let ft = -slip * (rvx * tx + rvy * ty);
      const limit = this.hullMu * N;
      if (ft > limit) ft = limit;
      else if (ft < -limit) ft = -limit;
      const cx = N * nx + ft * tx;
      const cy = N * ny + ft * ty;
      if (wheel < 0) {
        p.fx += cx;
        p.fy += cy;
        p.tq += lx * cy - ly * cx;
      } else {
        p.wfx[wheel] += cx;
        p.wfy[wheel] += cy;
      }
      q.fx -= cx;
      q.fy -= cy;
      q.tq -= rx * cy - ry * cx;
      this.bumps++;
    }
  }

  /** Buoyancy of the body: the part of the hull below the waterline displaces water. */
  private vehicleWater(v: Vehicle, w: WaterDef, g: number, cosA: number, sinA: number): void {
    const spec = v.spec;
    const eta = waterSurface(w, v.x, this.time);
    const diag = spec.length / 2 + spec.bodyTop - spec.bodyBottom;
    v.submerged = 0;
    if (v.y - diag > eta) return;

    // Clip the body rectangle against the half-plane y < eta.
    const half = spec.length / 2;
    const lx = [-half, half, half, -half];
    const ly = [spec.bodyBottom, spec.bodyBottom, spec.bodyTop, spec.bodyTop];
    const clip = this.clip;
    let count = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      const x1 = v.x + cosA * lx[i] - sinA * ly[i];
      const y1 = v.y + sinA * lx[i] + cosA * ly[i];
      const x2 = v.x + cosA * lx[j] - sinA * ly[j];
      const y2 = v.y + sinA * lx[j] + cosA * ly[j];
      const in1 = y1 < eta;
      const in2 = y2 < eta;
      if (in1) {
        clip[count++] = x1;
        clip[count++] = y1;
      }
      if (in1 !== in2) {
        const u = (eta - y1) / (y2 - y1);
        clip[count++] = x1 + u * (x2 - x1);
        clip[count++] = eta;
      }
    }
    if (count < 6) return;
    let area = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < count; i += 2) {
      const j = (i + 2) % count;
      const cross = clip[i] * clip[j + 1] - clip[j] * clip[i + 1];
      area += cross;
      cx += (clip[i] + clip[j]) * cross;
      cy += (clip[i + 1] + clip[j + 1]) * cross;
    }
    area /= 2;
    if (Math.abs(area) < 1e-9) return;
    cx /= 6 * area;
    cy /= 6 * area;
    area = Math.abs(area);
    const frac = area / (spec.length * (spec.bodyTop - spec.bodyBottom));
    v.submerged = frac;

    const lift = RHO_WATER * g * area * spec.width * 0.6 * v.buoyancy;
    v.fy += lift;
    v.tq += (cx - v.x) * lift;
    const drag = spec.mass * 3 * frac;
    v.fx += drag * ((w.current ?? 0) - v.vx);
    v.fy -= drag * v.vy;
    v.tq -= v.inertia * 3 * frac * v.w;
    if (frac > 0.25) v.buoyancy = Math.max(0, v.buoyancy - this.dt / 3.5);
  }

  private integrateVehicle(v: Vehicle, dt: number): void {
    const spec = v.spec;
    v.vx += (v.fx / spec.mass) * dt;
    v.vy += (v.fy / spec.mass) * dt;
    v.w += (v.tq / v.inertia) * dt;
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.angle += v.w * dt;
    const im = dt / spec.wheelMass;
    const wet = this.water && v.submerged > 0 ? 1 - 2 * dt : 1;
    for (let i = 0; i < v.n; i++) {
      v.wvx[i] = (v.wvx[i] + v.wfx[i] * im) * wet;
      v.wvy[i] = (v.wvy[i] + v.wfy[i] * im) * wet;
      v.wx[i] += v.wvx[i] * dt;
      v.wy[i] += v.wvy[i] * dt;
      v.wOmega[i] += (v.wTq[i] / v.wInertia) * dt;
      v.wSpin[i] += v.wOmega[i] * dt;
    }
  }

  /** Keeps free nodes out of the ground, with Coulomb friction against it. */
  private collideNodes(): void {
    const T = this.terrain;
    if (T.edgeCount === 0) return;
    const { x, y, vx, vy, fixed } = this;
    const n = this.nNodes;
    const moving = this.hydraulics;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue;
      if (!T.inside(x[i], y[i])) continue;
      // The end of a moving bridge in the socket of its lock does not touch the ground there.
      if (moving !== null && moving.seated(i)) continue;
      if (!T.nearest(x[i], y[i], 3)) continue;
      const e = T.nEdge;
      const nx = T.enx[e];
      const ny = T.eny[e];
      x[i] = T.nX + nx * 1e-4;
      y[i] = T.nY + ny * 1e-4;
      const vn = vx[i] * nx + vy[i] * ny;
      if (vn < 0) {
        const tx = -ny;
        const ty = nx;
        let vt = vx[i] * tx + vy[i] * ty;
        const grip = -0.7 * vn;
        vt = vt > grip ? vt - grip : vt < -grip ? vt + grip : 0;
        vx[i] = vt * tx;
        vy[i] = vt * ty;
      }
    }
  }

  private processBreaks(): void {
    for (const m of this.breakQueue) {
      if (this.mBroken[m]) continue;
      this.breakMember(m);
    }
    this.breakQueue.length = 0;
    for (const b of this.bendQueue) {
      if (this.bActive[b]) this.breakJoint(b);
    }
    this.bendQueue.length = 0;
    this.rebuildDeckList();
  }

  /** The deck no longer transmits bending through joints that involve member m at node j (or anywhere if j < 0). */
  private releaseBends(m: number, j: number): void {
    for (let b = 0; b < this.nBends; b++) {
      if ((this.bm1[b] === m || this.bm2[b] === m) && (j < 0 || this.bj[b] === j)) {
        this.bActive[b] = 0;
        this.bUtil[b] = 0;
        this.bMoment[b] = 0;
      }
    }
  }

  /** Bending failure: the deck tears apart at the joint, one side coming loose. */
  private breakJoint(b: number): void {
    const j = this.bj[b];
    const m = this.bm2[b];
    const mat = MATERIAL_LIST[this.mMat[m]];
    const moment = this.bMoment[b];
    this.events.push({ type: 'break', t: this.time, member: m, mat: mat.id, mode: 'bending', x: this.x[j], y: this.y[j], force: moment });
    this.breaks.push({ source: this.mSource[m], mode: 'bending', force: moment, capacity: mat.bendMax, t: this.time, blow: this.time - this.blowTime < BLOW_WINDOW });
    this.releaseBends(m, j);

    const half = (this.mRho[m] * this.mL0[m]) / 2;
    const loose = this.nNodes++;
    this.x[loose] = this.x[j];
    this.y[loose] = this.y[j];
    this.vx[loose] = this.vx[j];
    this.vy[loose] = this.vy[j];
    this.gmass[loose] = half + 1;
    this.fixed[loose] = 0;
    this.floatR[loose] = 0;
    if (!this.fixed[j]) this.gmass[j] = Math.max(1, this.gmass[j] - half);
    if (this.ma[m] === j) this.ma[m] = loose;
    else this.mb[m] = loose;
    // Other bending joints of this member now see the loose end as their far node.
    for (let q = 0; q < this.nBends; q++) {
      if (!this.bActive[q]) continue;
      if (this.bm1[q] === m && this.bi[q] === j) this.bi[q] = loose;
      if (this.bm2[q] === m && this.bk[q] === j) this.bk[q] = loose;
    }
    this.rescaleNode(j);
    this.rescaleNode(loose);
    this.setDamping(m);
  }

  /** A failed member is replaced by two free-swinging halves. */
  private breakMember(m: number): void {
    const a = this.ma[m];
    const b = this.mb[m];
    const mat = MATERIAL_LIST[this.mMat[m]];
    const force = this.mForce[m];
    const len0 = this.mL0[m];
    this.mBroken[m] = 1;
    this.releaseBends(m, -1);

    const mode: BreakMode = force >= 0 ? 'tension' : bucklingGoverns(mat, len0) ? 'buckling' : 'compression';
    const capacity = force >= 0 ? mat.tensionMax : compressionCapacity(mat, len0);
    const midX = 0.5 * (this.x[a] + this.x[b]);
    const midY = 0.5 * (this.y[a] + this.y[b]);
    this.events.push({ type: 'break', t: this.time, member: m, mat: mat.id, mode, x: midX, y: midY, force });
    this.breaks.push({ source: this.mSource[m], mode, force, capacity, t: this.time, blow: this.time - this.blowTime < BLOW_WINDOW });
    this.projectiles?.released(m);
    this.masonry?.released(m);

    const quarter = (this.mRho[m] * len0) / 4;
    const flags = (this.mFlags[m] & (F_DECK | F_TENSION_ONLY | F_PRESS_ONLY)) | F_DEBRIS;
    const ends = [a, b];
    for (let side = 0; side < 2; side++) {
      const end = ends[side];
      const other = ends[1 - side];
      const tip = this.nNodes++;
      const u = 0.47;
      this.x[tip] = this.x[end] + u * (this.x[other] - this.x[end]);
      this.y[tip] = this.y[end] + u * (this.y[other] - this.y[end]);
      this.vx[tip] = this.vx[end] + u * (this.vx[other] - this.vx[end]);
      this.vy[tip] = this.vy[end] + u * (this.vy[other] - this.vy[end]);
      this.gmass[tip] = quarter;
      this.mass[tip] = quarter;
      this.fixed[tip] = 0;
      this.floatR[tip] = 0;
      if (!this.fixed[end]) this.gmass[end] = Math.max(1, this.gmass[end] - quarter);

      const piece = this.nMembers++;
      const len = Math.hypot(this.x[tip] - this.x[end], this.y[tip] - this.y[end]) || 1e-6;
      this.ma[piece] = end;
      this.mb[piece] = tip;
      this.mL0[piece] = len;
      this.mLen[piece] = len;
      this.mUx[piece] = (this.x[tip] - this.x[end]) / len;
      this.mUy[piece] = (this.y[tip] - this.y[end]) / len;
      // A dangling piece carries almost nothing: soften it enough to stay stable on its light tip.
      this.mK[piece] = Math.min(mat.EA / len, (0.25 * quarter) / (this.dt * this.dt));
      this.mInvCapT[piece] = 0;
      this.mInvCapC[piece] = 0;
      this.mForce[piece] = 0;
      this.mUtil[piece] = 0;
      this.mPeak[piece] = 0;
      this.mMat[piece] = mat.index;
      this.mFlags[piece] = flags;
      this.mBroken[piece] = 0;
      this.mSource[piece] = this.mSource[m];
      this.mRho[piece] = this.mRho[m];
    }
    this.rescaleNode(a);
    this.rescaleNode(b);
    this.setDamping(this.nMembers - 2);
    this.setDamping(this.nMembers - 1);
  }

  private updateVehicleStates(): void {
    const t = this.time;
    const interval = 16 * this.dt;
    let arrived = 0;
    for (const v of this.vehicles) {
      if (v.state === 'failed') continue;
      // Drivers keep their distance: nobody rams the vehicle in front.
      let limit = Infinity;
      for (const o of this.vehicles) {
        if (o === v || o.dir !== v.dir || o.state === 'failed') continue;
        // The cars of one train are held apart by their couplers, not by their drivers.
        if (v.train >= 0 && o.train === v.train) continue;
        // What runs on another floor of the bridge is not in the way.
        if (Math.abs(o.y - v.y) > 3) continue;
        const gap = (o.x - v.x) * v.dir - (o.spec.length + v.spec.length) / 2;
        if (gap < -1 || gap > 14) continue;
        limit = Math.min(limit, Math.max(0, o.vx * v.dir + (gap - 2.5) * 1.5));
      }
      // A train has one driver: every car keeps to the speed of the one ahead of it.
      if (v.ahead) limit = Math.min(limit, v.ahead.speedLimit);
      // And once one of them has come to grief, the others brake: nobody follows it into the gap.
      v.speedLimit = this.status === 'failed' ? 0 : limit;
      if (v.state === 'arrived') {
        arrived++;
        continue;
      }
      if (v.state === 'waiting') {
        if (t >= v.startTime) {
          v.state = 'driving';
          v.progressTime = t;
          this.events.push({ type: 'depart', t, vehicle: v.index });
        }
        continue;
      }
      const along = v.x * v.dir;
      if (along > v.progress + 0.25) {
        v.progress = along;
        v.progressTime = t;
      }
      // Across means past the line and on its wheels: not flying over it, nor tumbling past it.
      if ((v.x - v.goalX) * v.dir >= 0 && this.onItsWheels(v)) {
        v.state = 'arrived';
        arrived++;
        this.events.push({ type: 'arrive', t, vehicle: v.index });
        continue;
      }
      let reason: FailReason | null = null;
      const tilt = Math.abs(Math.atan2(Math.sin(v.angle), Math.cos(v.angle)));
      v.flippedTime = tilt > 1.9 ? v.flippedTime + interval : 0;
      const stalled = t - v.progressTime;
      const soaked = v.submerged > 0.15;
      if (this.water) {
        // In the water: its centre is under the surface, or part of its body is and it has
        // stopped getting anywhere (a long vehicle, nose down against a bank).
        const eta = waterSurface(this.water, v.x, t);
        v.wetTime = v.y < eta || (soaked && stalled > 1) ? v.wetTime + interval : 0;
        if (v.wetTime > 0.4) reason = 'water';
      }
      if (v.onCourse) this.followCourse(v);
      // Fallen: far below the road, or down in the gap and no longer getting anywhere, or down there
      // nose first. The last is the car of a train that has gone over the edge of the platform: the cars
      // behind still hold it and push it on, so it neither drops out of sight nor stops.
      v.tippedTime = v.y < v.downY && tilt > 0.9 ? v.tippedTime + interval : 0;
      if (!reason && (v.y < v.failY || (v.y < v.downY && stalled > 1.2) || v.tippedTime > 0.4)) reason = soaked ? 'water' : 'fall';
      if (!reason && v.flippedTime > 1.5) reason = 'flipped';
      if (!reason && v.spec.coasts !== undefined) reason = coastingVerdict(this, v, interval, stalled, tilt);
      if (!reason && stalled > 5) reason = 'stuck';
      if (reason) this.failVehicle(v, reason);
    }
    // Where boats sail, the test is won once the last of them is through as well.
    if (this.status === 'running' && this.vehicles.length > 0 && arrived === this.vehicles.length && (!this.boats || this.boats.through)) {
      this.status = 'success';
      this.endTime = t;
    }
    let peak = this.peakUtil;
    for (let m = 0; m < this.nMembers; m++) {
      if (!(this.mFlags[m] & F_DEBRIS) && this.mPeak[m] > peak) peak = this.mPeak[m];
    }
    this.peakUtil = peak;
  }

  /** A vehicle is out of the crossing; the first to be so decides the test. */
  failVehicle(v: Vehicle, reason: FailReason): void {
    if (v.state === 'failed') return;
    v.state = 'failed';
    this.events.push({ type: 'fail', t: this.time, vehicle: v.index, reason });
    if (this.status === 'running') {
      this.status = 'failed';
      this.failReason = reason;
      this.endTime = this.time;
    }
  }

  /** Upright and carried by its wheels: neither in the air, nor on its side, nor resting on its belly. */
  private onItsWheels(v: Vehicle): boolean {
    if (Math.abs(Math.atan2(Math.sin(v.angle), Math.cos(v.angle))) > 0.7) return false;
    let load = 0;
    for (let i = 0; i < v.n; i++) load += v.wLoad[i];
    return load > 0.5 * vehicleMass(v.spec) * this.gravity;
  }

  /**
   * How loaded each member is right now, as a share of what it can take: 1 is the breaking point.
   * A member counts for the effort that brings it closest to breaking: pulled, pushed or, for a
   * piece of deck or of girder, bent at one of its joints. Broken members and debris carry nothing.
   * Fills `out` (one entry per member) and returns the highest load.
   */
  memberLoads(out: Float64Array): number {
    const { mUtil, mBroken, mFlags, bUtil, bActive, bm1, bm2 } = this;
    let most = 0;
    for (let m = 0; m < this.nMembers; m++) {
      const load = mBroken[m] || mFlags[m] & F_DEBRIS ? 0 : mUtil[m];
      out[m] = load;
      if (load > most) most = load;
    }
    for (let b = 0; b < this.nBends; b++) {
      if (!bActive[b]) continue;
      const u = bUtil[b];
      if (u > out[bm1[b]]) out[bm1[b]] = u;
      if (u > out[bm2[b]]) out[bm2[b]] = u;
      if (u > most) most = u;
    }
    if (this.masonry) most = Math.max(most, this.masonry.loads(out));
    return this.hydraulics ? this.hydraulics.loads(out, most) : most;
  }

  /** Total mass of the structure (members, joints and floats), kg. */
  structureMass(): number {
    let sum = 0;
    for (let i = 0; i < this.nNodes; i++) if (!this.fixed[i]) sum += this.gmass[i];
    return sum;
  }
}
