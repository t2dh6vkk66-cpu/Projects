import type { MaterialId } from './materials';
import { MATERIAL_LIST } from './materials';
import type { Attack } from './types';
import type { Vehicle, VehicleSpec } from './vehicles';
import { F_DEBRIS, F_TENSION_ONLY, RHO_WATER, SETTLE_TIME, waterSurface, type World } from './world';

/** Standard gravity: what a contact stiffness is measured against, on the Moon as on Earth. */
const G0 = 9.81;
const TWO_PI = 2 * Math.PI;

/**
 * Pressed by its own weight on something hard, a boulder dents the contact by this much, m. A blow
 * on what does not move therefore lasts π·√(dent / g) = 20 ms whatever the boulder, and the force
 * of the blow is set by what is struck: its mass, and how much it gives.
 */
export const BOULDER_DENT = 0.0004;
/** Damping ratio of that contact with a piece of bridge: a boulder thrown back by timber keeps about a third of its speed. */
const BOUNCE_DAMPING = 0.4;
/** On the ground it digs in: a thud, a hop, no more. */
const GROUND_DAMPING = 0.7;
/**
 * A boulder caught by a taut cable swings on it like a mass on a spring, of stiffness T·(1/a + 1/b)
 * for a cable under tension T met at distances a and b from its joints. A real cable rubs on the
 * stone and shivers along its whole length, which this model, where a cable has no mass between
 * its joints, cannot show: that swing is damped at this ratio instead.
 */
const WRAP_DAMPING = 0.3;
/**
 * A rope that has caught a boulder does not throw it back as a spring would: stretched hard and
 * bent around rough stone, its strands rub on each other and on the stone, and while it recovers
 * its length part of its pull is spent in that rubbing. It gives back this much less than it
 * took, all along the chain of cables that holds the boulder. The loss comes on as a cable starts
 * to recover and goes as it stops, over the time the engine smooths every force; at rest it does
 * nothing, and the tension is then exactly that of a cable of that length. What a cable can bear
 * is not touched: it is judged on its elastic force, at its longest.
 */
const WRAP_GRIP = 0.75;
/** How fast a cable recovers, m/s, for the grip to act in full. */
const GRIP_SPEED = 0.3;
const GRIP_TAU = 0.025;
/** Stone on timber, on earth, on stone. */
const FRICTION = 0.6;
/** A rough block does not roll like a wheel: it stops on any slope gentler than this. On earth it sinks in, and rolls worse still. */
const ROLLING = 0.15;
const ROLLING_GROUND = 0.25;
/** Granite, kg/m³: what a boulder displaces once it is under water. */
export const ROCK_DENSITY = 2600;
const WATER_DRAG = 0.5;
/** Closing speed from which a blow is reported, m/s. */
const STRIKE_MIN = 1;
/** Closing speed from which a boulder that hits a vehicle puts it out of action, m/s: a fall of 80 cm. */
export const STRIKE_FATAL = 4;
/** A contact pressing harder than this many times the boulder's weight is a blow, not a load. */
const BLOW_WEIGHTS = 5;
/** Half the thickness of a piece seen from the side, by material, m: a boulder rests on a bar, not in it. The deck is met on its running surface. */
const THICKNESS: Record<MaterialId, number> = { road: 0, wood: 0.1, steel: 0.085, cable: 0.035, maincable: 0.07, girder: 0.17, piston: 0.12, damper: 0.05, stone: 0.4, ashlar: 0.8 };
/** The same by the number a material has in the engine, whatever that number is. */
export const HALF_WIDTH = MATERIAL_LIST.map((m) => THICKNESS[m.id]);

/**
 * A boulder that lies or rolls on the road more slowly than this is no longer in anyone's way:
 * a road has a width, and a driver goes round it. Slower than the blow that would put a vehicle
 * out of action, so that nothing that could still do so is ever let through.
 */
const SPENT_SPEED = 3;

/** What a boulder can strike. */
export type StrikeTarget = 'bridge' | 'ground' | 'vehicle' | 'boulder';

/** Where a boulder is `seconds` after it was let go, as long as nothing has stopped it: a parabola. */
export function flightAt(attack: Attack, gravity: number, seconds: number, out: { x: number; y: number }): void {
  out.x = attack.x + attack.vx * seconds;
  out.y = attack.y + attack.vy * seconds - 0.5 * gravity * seconds * seconds;
}

/**
 * The throw that takes a boulder from one point to another in a given time under a given gravity:
 * a longer flight is a higher lob, and a steeper fall.
 */
export function aim(from: { x: number; y: number }, to: { x: number; y: number }, seconds: number, gravity: number): { vx: number; vy: number } {
  return { vx: (to.x - from.x) / seconds, vy: (to.y - from.y) / seconds + 0.5 * gravity * seconds };
}

/** The mass of a rough block of stone that fits in a ball of the given radius: about two thirds of the ball is rock. */
export function boulderMass(radius: number): number {
  return Math.round((0.65 * ROCK_DENSITY * 4 * Math.PI * radius ** 3) / 3);
}

/** A boulder: a ball of stone, seen as a disc. */
export class Projectile {
  readonly index: number;
  readonly attack: Attack;
  readonly mass: number;
  readonly radius: number;
  /** A solid ball: 2/5·m·r². */
  readonly inertia: number;
  /** When it leaves the sling, in seconds of the test. */
  readonly releaseTime: number;
  /** Stiffness of its contact with something hard, and damping of that contact: with a piece of bridge, with the ground. */
  readonly k: number;
  readonly c: number;
  readonly cGround: number;

  x: number;
  y: number;
  vx = 0;
  vy = 0;
  angle = 0;
  /** Spin, rad/s, counter-clockwise. */
  w = 0;
  fx = 0;
  fy = 0;
  tq = 0;

  /** It has left the sling. */
  thrown = false;
  /** Still a danger to the convoy: it has not yet come to rest, nor sunk. */
  live = true;
  /** It has fallen out of the site. */
  gone = false;
  /** Share of it under water, 0 to 1. */
  submerged = 0;
  /** What presses on it, N: the sum of its contacts at the last step. */
  load = 0;
  /** What the cables it is caught in hold it back with at this step, N. */
  hold = 0;
  /** What it was touching at the last step. */
  onBridge = false;
  onGround = false;
  /** The cables it is caught in. */
  wraps = 0;
  /** Index of the vehicle it was pressing on at the last step, or -1. */
  onVehicle = -1;

  /**
   * For each member, the side of it the boulder came from (±1), or 0 while they do not touch: a
   * piece is a line, and what has been pushed beyond it must still be pushed back the way it came.
   */
  readonly side: Int8Array;

  constructor(index: number, attack: Attack, members: number, conservative: boolean) {
    this.index = index;
    this.attack = attack;
    this.mass = attack.mass;
    this.radius = attack.radius;
    this.inertia = 0.4 * attack.mass * attack.radius * attack.radius;
    this.releaseTime = SETTLE_TIME + Math.max(0, attack.time);
    this.k = (attack.mass * G0) / BOULDER_DENT;
    this.c = conservative ? 0 : 2 * BOUNCE_DAMPING * Math.sqrt(this.k * attack.mass);
    this.cGround = conservative ? 0 : 2 * GROUND_DAMPING * Math.sqrt(this.k * attack.mass);
    this.x = attack.x;
    this.y = attack.y;
    this.side = new Int8Array(members);
  }

  /**
   * Notes whether it is spent: slow, and lying or rolling on the ground or on the bridge, or under
   * water. A spent boulder is by the side of the road and threatens no one. One that lies on a
   * vehicle stays on it, and one in the air is never spent: it will come down on something.
   */
  settle(): void {
    if (!this.live) return;
    const slow = this.vx * this.vx + this.vy * this.vy < SPENT_SPEED * SPENT_SPEED;
    if ((slow && (this.onBridge || this.onGround) && this.onVehicle < 0) || this.submerged > 0.5) this.live = false;
  }
}

/** The outline of a vehicle that a boulder can hit, in its own frame: its box, unless its kind says better. */
const outlines = new Map<VehicleSpec, number[][]>();
function outlineOf(spec: VehicleSpec): number[][] {
  let shape = outlines.get(spec);
  if (!shape) {
    const half = spec.length / 2;
    shape = spec.shape ?? [[-half, spec.bodyBottom, half, spec.bodyBottom, half, spec.bodyTop, -half, spec.bodyTop]];
    outlines.set(spec, shape);
  }
  return shape;
}

/** Would a ball of radius r centred on (px, py) touch this vehicle: its body, or one of its wheels? */
export function touchesVehicle(px: number, py: number, r: number, v: Vehicle): boolean {
  const reach = v.reach + r;
  const rx = px - v.x;
  const ry = py - v.y;
  if (rx * rx + ry * ry > reach * reach) return false;
  const wheels = r + v.spec.wheelRadius;
  for (let i = 0; i < v.n; i++) {
    if ((px - v.wx[i]) * (px - v.wx[i]) + (py - v.wy[i]) * (py - v.wy[i]) < wheels * wheels) return true;
  }
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const lx = (cos * rx + sin * ry) * v.dir;
  const ly = cos * ry - sin * rx;
  for (const poly of outlineOf(v.spec)) {
    let inside = false;
    let best = Infinity;
    const count = poly.length;
    for (let i = 0, j = count - 2; i < count; j = i, i += 2) {
      const x1 = poly[j];
      const y1 = poly[j + 1];
      const x2 = poly[i];
      const y2 = poly[i + 1];
      if (y1 > ly !== y2 > ly && lx < x1 + ((ly - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
      const dx = x2 - x1;
      const dy = y2 - y1;
      let u = ((lx - x1) * dx + (ly - y1) * dy) / (dx * dx + dy * dy || 1);
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const d2 = (lx - x1 - u * dx) * (lx - x1 - u * dx) + (ly - y1 - u * dy) * (ly - y1 - u * dy);
      if (d2 < best) best = d2;
    }
    if (inside || best < r * r) return true;
  }
  return false;
}

/**
 * The boulders of a level, and everything they touch.
 *
 * A boulder flies under gravity alone: it is too dense for the air to matter (at 15 m/s its drag
 * is under a hundredth of its weight), so the arc drawn for the player is the flight itself.
 *
 * What it meets pushes it back through a spring and a damper, as a tyre is pushed back by the deck:
 * - a piece of deck, a bar: the force goes to the two joints of the piece by the lever rule;
 * - a cable: it cannot push, so it bends around the boulder and is stretched by the detour. Its
 *   tension pulls its two joints towards the boulder and holds the boulder back;
 * - the ground: it bounces a little, rolls, and comes to rest;
 * - a vehicle: both are pushed, each as hard as the other;
 * - water: it is slowed, lightened by what it displaces, and sinks.
 *
 * Nothing here decides what breaks. The joints are loaded; the members answer as they do to any load.
 */
export class Projectiles {
  readonly list: Projectile[];
  /** For each member, the boulder a cable is bent around (its index + 1), or 0. */
  readonly wrapped: Uint8Array;
  /** For each member, 1 if it is a cable of a chain that holds a boulder: see `give`. */
  readonly held: Uint8Array;
  /** Set when a cable has caught or let go of a boulder: `held` is then worked out again. */
  private stale = false;
  /** For each held cable, how far the rubbing that eats its recoil is engaged, 0 to 1. */
  private readonly grip: Float64Array;
  private readonly gripAlpha: number;
  private readonly world: World;

  private readonly bend = { x1: 0, y1: 0, x2: 0, y2: 0, cx: 0, cy: 0, r: 0, from: 0, to: 0, ccw: true };
  private n = 0;
  private readonly cPen = new Float64Array(8);
  private readonly cNx = new Float64Array(8);
  private readonly cNy = new Float64Array(8);
  private readonly cU = new Float64Array(8);
  private readonly cMem = new Int32Array(8);

  constructor(world: World, attacks: Attack[]) {
    this.world = world;
    const members = world.ma.length;
    this.wrapped = new Uint8Array(members);
    this.held = new Uint8Array(members);
    this.grip = new Float64Array(members);
    this.gripAlpha = 1 - Math.exp(-world.dt / GRIP_TAU);
    this.list = attacks.map((a, i) => new Projectile(i, a, members, world.conservative));
  }

  /** How many boulders are in the air or on the site. */
  get thrown(): number {
    let count = 0;
    for (const p of this.list) if (p.thrown) count++;
    return count;
  }

  /**
   * Start of a step: lets go of the boulders whose time has come, and finds the cables they have
   * run into. Their pull is worked out with the other members' forces, in `pull`.
   */
  reach(g: number): void {
    const w = this.world;
    const t = w.time;
    const { x, y, ma, mb, mFlags, mBroken } = w;
    const count = w.nMembers;
    const wrapped = this.wrapped;
    for (const p of this.list) {
      if (p.gone) continue;
      if (!p.thrown) {
        if (t < p.releaseTime) continue;
        this.release(p, t - p.releaseTime, g);
      }
      p.fx = 0;
      p.fy = 0;
      p.tq = 0;
      p.wraps = 0;
      p.hold = 0;
      const R = p.radius + HALF_WIDTH[3];
      const px = p.x;
      const py = p.y;
      for (let m = 0; m < count; m++) {
        const flags = mFlags[m];
        if (!(flags & F_TENSION_ONLY) || flags & F_DEBRIS || mBroken[m] || wrapped[m]) continue;
        const a = ma[m];
        const b = mb[m];
        const x1 = x[a];
        const y1 = y[a];
        const x2 = x[b];
        const y2 = y[b];
        if (px < (x1 < x2 ? x1 : x2) - R || px > (x1 > x2 ? x1 : x2) + R || py < (y1 < y2 ? y1 : y2) - R || py > (y1 > y2 ? y1 : y2) + R) continue;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const l2 = dx * dx + dy * dy;
        if (l2 < 1e-12) continue;
        const u = ((px - x1) * dx + (py - y1) * dy) / l2;
        // Beyond its ends there is only a joint to meet, and that is a matter of pressing, not of bending.
        if (u <= 0 || u >= 1) continue;
        const len = Math.sqrt(l2);
        const h = (dx * (py - y1) - dy * (px - x1)) / len;
        if (h >= R || h <= -R) continue;
        const s = h >= 0 ? 1 : -1;
        wrapped[m] = p.index + 1;
        this.stale = true;
        p.side[m] = s;
        // How fast it runs into the cable, across it.
        const rvx = p.vx - ((1 - u) * w.vx[a] + u * w.vx[b]);
        const rvy = p.vy - ((1 - u) * w.vy[a] + u * w.vy[b]);
        const closing = (-s * (-dy * rvx + dx * rvy)) / len;
        if (closing > STRIKE_MIN && !p.onBridge) {
          w.events.push({ type: 'strike', t, shot: p.index, x: x1 + u * dx, y: y1 + u * dy, speed: closing, on: 'bridge', mat: 'cable' });
        }
      }
    }
    if (this.stale) this.hold();
  }

  /**
   * Places a boulder on its parabola at the instant it is let go, which falls between two steps.
   * Its velocity is kept half a step behind its position, which is how this integrator holds a
   * velocity: the flight is then the parabola to the last digit, at any number of steps a second.
   */
  private release(p: Projectile, since: number, g: number): void {
    const a = p.attack;
    p.thrown = true;
    p.x = a.x + a.vx * since;
    p.y = a.y + a.vy * since - 0.5 * g * since * since;
    p.vx = a.vx;
    p.vy = a.vy - g * (since - 0.5 * this.world.dt);
    // It leaves the sling tumbling forwards, the faster the flatter it is thrown.
    p.w = Math.max(-6, Math.min(6, -0.6 * a.vx));
    this.world.events.push({ type: 'launch', t: this.world.time, shot: p.index, x: p.x, y: p.y });
  }

  /**
   * The force of a cable that a boulder has bent. The cable runs straight from each joint to where
   * it meets the boulder, and around it in between: its length is that of this detour, its tension
   * that of any cable of that length, the same from end to end. Each joint is pulled along its
   * straight run, and the boulder is held back by the two pulls together.
   * Returns false once the cable runs straight again.
   */
  pull(m: number): boolean {
    const w = this.world;
    const p = this.list[this.wrapped[m] - 1];
    const a = w.ma[m];
    const b = w.mb[m];
    const R = p.radius + HALF_WIDTH[3];
    const ax = w.x[a] - p.x;
    const ay = w.y[a] - p.y;
    const bx = w.x[b] - p.x;
    const by = w.y[b] - p.y;
    const da = Math.sqrt(ax * ax + ay * ay);
    const db = Math.sqrt(bx * bx + by * by);
    const s = p.side[m];
    // Seen from the centre of the boulder: the angle between the two joints, going round by the
    // side the cable lies on, less what each straight run takes of it.
    const alphaA = da > R ? Math.acos(R / da) : 0;
    const alphaB = db > R ? Math.acos(R / db) : 0;
    const thA = Math.atan2(ay, ax);
    const thB = Math.atan2(by, bx);
    let span = s * (thB - thA);
    span -= Math.floor(span / TWO_PI) * TWO_PI;
    const turn = span - alphaA - alphaB;
    if (!(turn > 0) || p.gone) {
      this.wrapped[m] = 0;
      this.stale = true;
      p.side[m] = 0;
      return false;
    }
    const la = da > R ? Math.sqrt(da * da - R * R) : 0;
    const lb = db > R ? Math.sqrt(db * db - R * R) : 0;
    const len = la + lb + R * turn;
    // Unit vectors along the two straight runs, from each joint towards the boulder.
    const ta = thA + s * alphaA;
    const tb = thB - s * alphaB;
    const uax = -s * Math.sin(ta);
    const uay = s * Math.cos(ta);
    const ubx = s * Math.sin(tb);
    const uby = -s * Math.cos(tb);
    const ext = len - w.mL0[m];
    let elastic = 0;
    let f = 0;
    if (ext > 0) {
      elastic = w.mK[m] * ext;
      // The detour grows as the boulder advances and as the joints give way.
      const rate = -((w.vx[a] - p.vx) * uax + (w.vy[a] - p.vy) * uay) - ((w.vx[b] - p.vx) * ubx + (w.vy[b] - p.vy) * uby);
      f = elastic + w.mC[m] * rate;
      if (this.held[m] !== 0) f -= this.give(m, elastic, rate);
      if (f < 0) f = 0;
    } else this.grip[m] = 0;
    w.fx[a] += f * uax;
    w.fy[a] += f * uay;
    w.fx[b] += f * ubx;
    w.fy[b] += f * uby;
    p.fx -= f * (uax + ubx);
    p.fy -= f * (uay + uby);
    p.wraps++;
    // The two pulls together push the boulder back along the line that halves the bend, through its centre.
    const sx = uax + ubx;
    const sy = uay + uby;
    const push = Math.sqrt(sx * sx + sy * sy);
    p.hold += f * push;
    if (f > 0 && push > 1e-6 && !w.conservative) {
      const nx = -sx / push;
      const ny = -sy / push;
      // That line meets the straight run between the joints at a point, which stands for the cable:
      // what follows acts between the boulder and that point, whose share goes to each joint by the lever rule.
      const across = (bx - ax) * ny - (by - ay) * nx;
      let u = Math.abs(across) > 1e-9 ? -(ax * ny - ay * nx) / across : 0.5;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const rvx = p.vx - ((1 - u) * w.vx[a] + u * w.vx[b]);
      const rvy = p.vy - ((1 - u) * w.vy[a] + u * w.vy[b]);
      let inv = 1 / p.mass;
      if (!w.fixed[a]) inv += ((1 - u) * (1 - u)) / w.mass[a];
      if (!w.fixed[b]) inv += (u * u) / w.mass[b];
      // The swing across the cable is damped.
      const swing = 2 * WRAP_DAMPING * Math.sqrt(elastic * (1 / (la > 0.05 ? la : 0.05) + 1 / (lb > 0.05 ? lb : 0.05)) * p.mass);
      let brake = -Math.min(swing, 0.5 / (inv * w.dt)) * (rvx * nx + rvy * ny);
      // A cable holds a boulder back; it never draws it in.
      if (brake < -f * push) brake = -f * push;
      // Along the cable, the stone grips it as it grips a bar: it rolls rather than slides, and rolls badly.
      const N = f * push + brake;
      let ft = -((0.5 / (inv + (R * R) / p.inertia)) / w.dt) * (rvx * ny - rvy * nx + R * p.w);
      const limit = FRICTION * N;
      if (ft > limit) ft = limit;
      else if (ft < -limit) ft = -limit;
      let drag = ((0.5 * p.inertia) / w.dt) * p.w;
      const most = ROLLING * N * R;
      if (drag > most) drag = most;
      else if (drag < -most) drag = -most;
      p.tq += R * ft - drag;
      const cx = brake * nx + ft * ny;
      const cy = brake * ny - ft * nx;
      p.fx += cx;
      p.fy += cy;
      w.fx[a] -= cx * (1 - u);
      w.fy[a] -= cy * (1 - u);
      w.fx[b] -= cx * u;
      w.fy[b] -= cy * u;
      // What turns the boulder turns the cable the other way: a couple on its two joints.
      if (across > 0.05 || across < -0.05) {
        const far = -((ax + u * (bx - ax)) * nx + (ay + u * (by - ay)) * ny);
        const couple = (drag + (far - R) * ft) / across;
        w.fx[a] -= couple * nx;
        w.fy[a] -= couple * ny;
        w.fx[b] += couple * nx;
        w.fy[b] += couple * ny;
      }
    }
    const cx = bx - ax;
    const cy = by - ay;
    const chord = Math.sqrt(cx * cx + cy * cy) || 1e-9;
    w.mLen[m] = len;
    w.mUx[m] = cx / chord;
    w.mUy[m] = cy / chord;
    w.judge(m, elastic);
    if (f > BLOW_WEIGHTS * p.mass * G0) w.blowTime = w.time;
    return true;
  }

  /**
   * Where a bent cable runs: the two points where it meets the boulder, and the angles they are
   * seen at from its centre (from the first to the second by the side the cable lies on).
   * Returns false for a cable that runs straight.
   */
  path(m: number, out: { x1: number; y1: number; x2: number; y2: number; cx: number; cy: number; r: number; from: number; to: number; ccw: boolean }): boolean {
    if (!this.wrapped[m]) return false;
    const w = this.world;
    const p = this.list[this.wrapped[m] - 1];
    const R = p.radius + HALF_WIDTH[3];
    const ax = w.x[w.ma[m]] - p.x;
    const ay = w.y[w.ma[m]] - p.y;
    const bx = w.x[w.mb[m]] - p.x;
    const by = w.y[w.mb[m]] - p.y;
    const da = Math.hypot(ax, ay);
    const db = Math.hypot(bx, by);
    const s = p.side[m];
    const ta = Math.atan2(ay, ax) + s * (da > R ? Math.acos(R / da) : 0);
    const tb = Math.atan2(by, bx) - s * (db > R ? Math.acos(R / db) : 0);
    out.cx = p.x;
    out.cy = p.y;
    out.r = R;
    out.from = ta;
    out.to = tb;
    out.ccw = s > 0;
    out.x1 = p.x + R * Math.cos(ta);
    out.y1 = p.y + R * Math.sin(ta);
    out.x2 = p.x + R * Math.cos(tb);
    out.y2 = p.y + R * Math.sin(tb);
    return true;
  }

  /**
   * A second boulder against a cable that a first one already holds bent. The cable then runs
   * taut from each joint to the first boulder: the second one is pushed back by whichever run it
   * leans on, and pushes back on the two ends of that run, a joint and the first boulder, by the
   * lever rule. (A cable bends around one boulder at a time: two on the same one is a rare meeting,
   * and this keeps the second from going through.)
   */
  private lean(p: Projectile, m: number, dt: number): void {
    const w = this.world;
    const bend = this.bend;
    if (!this.path(m, bend)) return;
    const first = this.list[this.wrapped[m] - 1];
    const R = p.radius + HALF_WIDTH[3];
    for (let side = 0; side < 2; side++) {
      const joint = side === 0 ? w.ma[m] : w.mb[m];
      const jx = w.x[joint];
      const jy = w.y[joint];
      const tx = side === 0 ? bend.x1 : bend.x2;
      const ty = side === 0 ? bend.y1 : bend.y2;
      const dx = tx - jx;
      const dy = ty - jy;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) continue;
      let u = ((p.x - jx) * dx + (p.y - jy) * dy) / l2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = p.x - (jx + u * dx);
      const qy = p.y - (jy + u * dy);
      const d2 = qx * qx + qy * qy;
      if (d2 >= R * R || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const nx = qx / d;
      const ny = qy / d;
      const closing = -((p.vx - ((1 - u) * w.vx[joint] + u * first.vx)) * nx + (p.vy - ((1 - u) * w.vy[joint] + u * first.vy)) * ny);
      let inv = 1 / p.mass + (u * u) / first.mass;
      if (!w.fixed[joint]) inv += ((1 - u) * (1 - u)) / w.mass[joint];
      const N = Math.min(p.k, 0.25 / (inv * dt * dt)) * (R - d) + Math.min(p.c, 0.5 / (inv * dt)) * closing;
      if (N <= 0) continue;
      p.fx += N * nx;
      p.fy += N * ny;
      w.fx[joint] -= N * nx * (1 - u);
      w.fy[joint] -= N * ny * (1 - u);
      first.fx -= N * nx * u;
      first.fy -= N * ny * u;
      p.onBridge = true;
    }
  }

  /** A member has broken: nothing holds a boulder against it any more. */
  released(m: number): void {
    this.wrapped[m] = 0;
    this.stale = true;
    for (const p of this.list) p.side[m] = 0;
  }

  /**
   * What a held cable keeps of its pull while it recovers its length: `elastic` is its elastic
   * force, `rate` how fast it lengthens, m/s.
   */
  give(m: number, elastic: number, rate: number): number {
    const recovering = rate >= 0 ? 0 : rate < -GRIP_SPEED ? 1 : -rate / GRIP_SPEED;
    const grip = this.grip[m] + (recovering - this.grip[m]) * this.gripAlpha;
    this.grip[m] = grip;
    return WRAP_GRIP * elastic * grip;
  }

  /**
   * Marks the cables that hold a boulder: each cable bent around one, and from there every cable
   * tied to it end to end through joints where nothing but cable meets, as the links of a net are.
   */
  private hold(): void {
    const w = this.world;
    const { held, wrapped, grip } = this;
    const count = Math.min(w.nMembers, held.length);
    held.fill(0);
    this.stale = false;
    if (w.conservative) return;
    const stack: number[] = [];
    for (let m = 0; m < count; m++) {
      if (wrapped[m] !== 0) {
        held[m] = 1;
        stack.push(m);
      }
    }
    if (stack.length > 0) {
      // Joints where a chain ends: an anchor, or one that something other than a cable is tied to.
      const ends = new Uint8Array(w.x.length);
      for (let m = 0; m < count; m++) {
        if (w.mBroken[m] || (w.mFlags[m] & F_TENSION_ONLY && !(w.mFlags[m] & F_DEBRIS))) continue;
        ends[w.ma[m]] = 1;
        ends[w.mb[m]] = 1;
      }
      while (stack.length > 0) {
        const m = stack.pop()!;
        for (const joint of [w.ma[m], w.mb[m]]) {
          if (ends[joint] || w.fixed[joint]) continue;
          for (let o = 0; o < count; o++) {
            if (held[o] || w.mBroken[o] || !(w.mFlags[o] & F_TENSION_ONLY) || w.mFlags[o] & F_DEBRIS) continue;
            if (w.ma[o] !== joint && w.mb[o] !== joint) continue;
            held[o] = 1;
            stack.push(o);
          }
        }
      }
    }
    for (let m = 0; m < count; m++) if (!held[m]) grip[m] = 0;
  }

  private add(pen: number, nx: number, ny: number, member: number, u: number): void {
    const { cPen, cNx, cNy, cU, cMem } = this;
    for (let i = 0; i < this.n; i++) {
      // Contacts facing the same way describe the same surface: keep the deepest.
      if (nx * cNx[i] + ny * cNy[i] > 0.9) {
        if (pen > cPen[i]) {
          cPen[i] = pen;
          cNx[i] = nx;
          cNy[i] = ny;
          cU[i] = u;
          cMem[i] = member;
        }
        return;
      }
    }
    if (this.n < 8) {
      const i = this.n++;
      cPen[i] = pen;
      cNx[i] = nx;
      cNy[i] = ny;
      cU[i] = u;
      cMem[i] = member;
    }
  }

  /** Everything that pushes on the boulders at this step, and what they push on in return. */
  forces(g: number, quake: number): void {
    const w = this.world;
    const dt = w.dt;
    const t = w.time;
    const { x, y, vx, vy, fx, fy, ma, mb, mFlags, mBroken, mMat, mass, fixed } = w;
    const count = w.nMembers;
    const T = w.terrain;
    const smooth = !w.conservative;
    const water = w.level.water;
    const list = this.list;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.thrown || p.gone) continue;
      const r = p.radius;
      const px = p.x;
      const py = p.y;
      p.fx -= p.mass * quake;
      p.fy -= p.mass * g;
      this.n = 0;

      // Pieces of deck and bars: the nearest point of each, from the side the boulder came from.
      for (let m = 0; m < count; m++) {
        if (mBroken[m]) continue;
        const a = ma[m];
        const b = mb[m];
        const x1 = x[a];
        const y1 = y[a];
        const x2 = x[b];
        const y2 = y[b];
        const flags = mFlags[m];
        const cable = (flags & F_TENSION_ONLY) !== 0;
        const R = r + HALF_WIDTH[mMat[m]];
        if (px < (x1 < x2 ? x1 : x2) - R || px > (x1 > x2 ? x1 : x2) + R || py < (y1 < y2 ? y1 : y2) - R || py > (y1 > y2 ? y1 : y2) + R) {
          if (!cable) p.side[m] = 0;
          continue;
        }
        if (cable) {
          // A cable only pulls; what a boulder can press on is the joints it is tied to.
          if (flags & F_DEBRIS) continue;
          // And, where another boulder already holds it bent, its two taut runs on either side of that one.
          if (this.wrapped[m] !== 0 && this.wrapped[m] !== p.index + 1) this.lean(p, m, dt);
          const d1 = (px - x1) * (px - x1) + (py - y1) * (py - y1);
          if (d1 < r * r && d1 > 1e-12) {
            const d = Math.sqrt(d1);
            this.add(r - d, (px - x1) / d, (py - y1) / d, m, 0);
          }
          const d2 = (px - x2) * (px - x2) + (py - y2) * (py - y2);
          if (d2 < r * r && d2 > 1e-12) {
            const d = Math.sqrt(d2);
            this.add(r - d, (px - x2) / d, (py - y2) / d, m, 1);
          }
          continue;
        }
        const dx = x2 - x1;
        const dy = y2 - y1;
        const l2 = dx * dx + dy * dy;
        if (l2 < 1e-12) continue;
        const u = ((px - x1) * dx + (py - y1) * dy) / l2;
        if (u >= 0 && u <= 1) {
          const len = Math.sqrt(l2);
          const h = (dx * (py - y1) - dy * (px - x1)) / len;
          let s = p.side[m];
          if (s === 0) {
            if (h >= R || h <= -R) continue;
            s = h >= 0 ? 1 : -1;
            p.side[m] = s;
          }
          const pen = R - s * h;
          if (pen <= 0) {
            p.side[m] = 0;
            continue;
          }
          this.add(pen, (-s * dy) / len, (s * dx) / len, m, u);
        } else {
          // Past the end of the piece: its joint is all there is to touch, and a joint is a point,
          // whatever the thickness of the pieces that meet there (the deck lies over them).
          const ex = u < 0 ? x1 : x2;
          const ey = u < 0 ? y1 : y2;
          const d2 = (px - ex) * (px - ex) + (py - ey) * (py - ey);
          if (d2 >= r * r) {
            p.side[m] = 0;
            continue;
          }
          if (d2 < 1e-12) continue;
          const d = Math.sqrt(d2);
          this.add(r - d, (px - ex) / d, (py - ey) / d, m, u < 0 ? 0 : 1);
        }
      }

      // The ground.
      if (T.edgeCount > 0) {
        if (T.inside(px, py)) {
          if (T.nearest(px, py, 4)) {
            const d = T.nDist;
            if (d > 1e-7) this.add(r + d, (T.nX - px) / d, (T.nY - py) / d, -1, 0);
            else this.add(r, T.enx[T.nEdge], T.eny[T.nEdge], -1, 0);
          }
        } else {
          const c0 = T.cellOf(px - r);
          const c1 = T.cellOf(px + r);
          const r2 = r * r;
          for (let c = c0; c <= c1; c++) {
            const end = T.cellStart[c + 1];
            for (let k = T.cellStart[c]; k < end; k++) {
              const e = T.cellItems[k];
              const ex = T.ex1[e];
              const ey = T.ey1[e];
              const dx = T.ex2[e] - ex;
              const dy = T.ey2[e] - ey;
              let u = ((px - ex) * dx + (py - ey) * dy) / (dx * dx + dy * dy);
              u = u < 0 ? 0 : u > 1 ? 1 : u;
              const qx = px - (ex + u * dx);
              const qy = py - (ey + u * dy);
              const d2 = qx * qx + qy * qy;
              if (d2 >= r2) continue;
              const d = Math.sqrt(d2);
              if (d > 1e-7) this.add(r - d, qx / d, qy / d, -1, 0);
              else this.add(r, T.enx[e], T.eny[e], -1, 0);
            }
          }
        }
      }

      let load = p.hold;
      let onBridge = p.wraps > 0;
      let onGround = false;
      for (let c = 0; c < this.n; c++) {
        const m = this.cMem[c];
        const u = this.cU[c];
        const nx = this.cNx[c];
        const ny = this.cNy[c];
        const pen = this.cPen[c];
        let svx = 0;
        let svy = 0;
        let a = 0;
        let b = 0;
        // What the contact has to move, on both sides of it: that is what limits how stiff it can be computed.
        let inv = 1 / p.mass;
        if (m >= 0) {
          a = ma[m];
          b = mb[m];
          svx = (1 - u) * vx[a] + u * vx[b];
          svy = (1 - u) * vy[a] + u * vy[b];
          if (!fixed[a]) inv += ((1 - u) * (1 - u)) / mass[a];
          if (!fixed[b]) inv += (u * u) / mass[b];
        }
        const reduced = 1 / inv;
        const k = Math.min(p.k, (0.25 * reduced) / (dt * dt));
        const damp = Math.min(m >= 0 ? p.c : p.cGround, (0.5 * reduced) / dt);
        const rvx = p.vx - svx;
        const rvy = p.vy - svy;
        const closing = -(rvx * nx + rvy * ny);
        const N = k * pen + damp * closing;
        if (N <= 0) continue;
        if (m >= 0) {
          if (!p.onBridge && !onBridge && closing > STRIKE_MIN) {
            w.events.push({ type: 'strike', t, shot: p.index, x: px - nx * r, y: py - ny * r, speed: closing, on: 'bridge', mat: MATERIAL_LIST[mMat[m]].id as MaterialId });
          }
          onBridge = true;
          if (N > BLOW_WEIGHTS * p.mass * G0) w.blowTime = t;
        } else {
          if (!p.onGround && !onGround && closing > STRIKE_MIN) {
            w.events.push({ type: 'strike', t, shot: p.index, x: px - nx * r, y: py - ny * r, speed: closing, on: 'ground' });
          }
          onGround = true;
        }
        let ft = 0;
        let brake = 0;
        if (smooth) {
          // Friction, as for a tyre: a viscous law saturated at µ·N, on the slip of the surface of the boulder.
          const tx = ny;
          const ty = -nx;
          const slip = rvx * tx + rvy * ty + r * p.w;
          const grip = (0.5 / (inv + (r * r) / p.inertia)) / dt;
          ft = -grip * slip;
          const limit = FRICTION * N;
          if (ft > limit) ft = limit;
          else if (ft < -limit) ft = -limit;
          p.tq += r * ft;
          // And it rolls badly.
          brake = ((0.5 * p.inertia) / dt) * p.w;
          const most = (m >= 0 ? ROLLING : ROLLING_GROUND) * N * r;
          if (brake > most) brake = most;
          else if (brake < -most) brake = -most;
          p.tq -= brake;
        }
        const cx = N * nx + ft * ny;
        const cy = N * ny - ft * nx;
        p.fx += cx;
        p.fy += cy;
        load += N;
        if (m >= 0) {
          fx[a] -= cx * (1 - u);
          fy[a] -= cy * (1 - u);
          fx[b] -= cx * u;
          fy[b] -= cy * u;
          // What turns the boulder turns the piece the other way: the hold that keeps it from
          // rolling, and the friction, which acts on the face of the piece and not on its axis.
          // That is a couple on its two joints, without which the two together would gain spin.
          const along = (x[b] - x[a]) * ny - (y[b] - y[a]) * nx;
          if (along > 0.05 || along < -0.05) {
            const couple = (brake + ((u > 0 && u < 1 ? HALF_WIDTH[mMat[m]] : 0) - pen) * ft) / along;
            fx[a] -= couple * nx;
            fy[a] -= couple * ny;
            fx[b] += couple * nx;
            fy[b] += couple * ny;
          }
        }
      }
      p.onBridge = onBridge;
      p.onGround = onGround;

      let pressing = -1;
      if (p.live) {
        for (const v of w.vehicles) {
          const dx = px - v.x;
          const dy = py - v.y;
          const reach = v.reach + r;
          if (dx * dx + dy * dy > reach * reach) continue;
          const pushed = this.hit(p, v, t, dt);
          if (pushed > 0) {
            load += pushed;
            pressing = v.index;
          }
        }
      }
      p.onVehicle = pressing;

      // The other boulders.
      for (let j = i + 1; j < list.length; j++) {
        const q = list[j];
        if (!q.thrown || q.gone) continue;
        const dx = px - q.x;
        const dy = py - q.y;
        const reach = r + q.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach || d2 < 1e-12) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const closing = -((p.vx - q.vx) * nx + (p.vy - q.vy) * ny);
        const N = ((p.k * q.k) / (p.k + q.k)) * (reach - d) + Math.min(p.c, q.c) * closing;
        if (N <= 0) continue;
        if (closing > STRIKE_MIN) w.events.push({ type: 'strike', t, shot: p.index, x: px - nx * r, y: py - ny * r, speed: closing, on: 'boulder' });
        p.fx += N * nx;
        p.fy += N * ny;
        q.fx -= N * nx;
        q.fy -= N * ny;
        load += N;
      }

      if (water) {
        const depth = waterSurface(water, px, t) - (py - r);
        if (depth > 0) {
          const h = depth < 2 * r ? depth : 2 * r;
          // The share of a ball below a plane: h²·(3r − h) / 4r³.
          const wet = (h * h * (3 * r - h)) / (4 * r * r * r);
          p.fy += RHO_WATER * g * (p.mass / ROCK_DENSITY) * wet;
          const ux = (water.current ?? 0) - p.vx;
          const uy = -p.vy;
          let gain = 0.5 * RHO_WATER * WATER_DRAG * Math.PI * r * r * wet * Math.sqrt(ux * ux + uy * uy);
          // A drag force must never reverse the relative velocity within one step.
          if (gain > (0.4 * p.mass) / dt) gain = (0.4 * p.mass) / dt;
          p.fx += gain * ux;
          p.fy += gain * uy;
          p.tq -= 3 * p.inertia * wet * p.w;
          p.submerged = wet;
        } else p.submerged = 0;
      }

      p.load = load;
      p.settle();
      if (py < w.level.bounds.minY - 30) p.gone = true;
    }
  }

  /**
   * A boulder against a vehicle: its body, then its wheels. The contact is the one two vehicles
   * have with one another, set by the lighter of the two. Returns how hard they press, N.
   */
  private hit(p: Projectile, v: Vehicle, t: number, dt: number): number {
    const w = this.world;
    const spec = v.spec;
    const r = p.radius;
    const light = Math.min(p.mass, spec.mass);
    const k = (light * G0) / 0.006;
    const c = w.conservative ? 0 : Math.sqrt((k * light) / 4);
    const most = 80 * light * G0;
    const slipGain = (0.25 * (light / 4)) / dt;
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    const dir = v.dir;
    // The centre of the boulder in the frame of the vehicle, which faces +x there.
    const rx = p.x - v.x;
    const ry = p.y - v.y;
    const lx = (cos * rx + sin * ry) * dir;
    const ly = cos * ry - sin * rx;
    let total = 0;
    let first = true;

    for (const poly of outlineOf(spec)) {
      // Nearest point of the outline, and whether the centre is inside it.
      let best = Infinity;
      let qx = 0;
      let qy = 0;
      let ex = 0;
      let ey = 0;
      let inside = false;
      const count = poly.length;
      for (let i = 0, j = count - 2; i < count; j = i, i += 2) {
        const x1 = poly[j];
        const y1 = poly[j + 1];
        const x2 = poly[i];
        const y2 = poly[i + 1];
        if (y1 > ly !== y2 > ly && lx < x1 + ((ly - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
        const dx = x2 - x1;
        const dy = y2 - y1;
        let u = ((lx - x1) * dx + (ly - y1) * dy) / (dx * dx + dy * dy || 1);
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const cx = x1 + u * dx;
        const cy = y1 + u * dy;
        const d2 = (lx - cx) * (lx - cx) + (ly - cy) * (ly - cy);
        if (d2 < best) {
          best = d2;
          qx = cx;
          qy = cy;
          ex = dx;
          ey = dy;
        }
      }
      const d = Math.sqrt(best);
      if (!inside && d >= r) continue;
      let nlx: number;
      let nly: number;
      let pen: number;
      if (inside || d < 1e-9) {
        // It leaves through the nearest face (the outline runs counter-clockwise).
        const el = Math.hypot(ex, ey) || 1;
        nlx = ey / el;
        nly = -ex / el;
        pen = r + (inside ? d : 0);
      } else {
        nlx = (lx - qx) / d;
        nly = (ly - qy) / d;
        pen = r - d;
      }
      // Back to the site: the normal, and where the two touch, from the centre of the vehicle.
      const nx = cos * nlx * dir - sin * nly;
      const ny = sin * nlx * dir + cos * nly;
      const ax = cos * qx * dir - sin * qy;
      const ay = sin * qx * dir + cos * qy;
      const rvx = p.vx - (v.vx - v.w * ay);
      const rvy = p.vy - (v.vy + v.w * ax);
      const closing = -(rvx * nx + rvy * ny);
      let N = k * Math.min(pen, 0.4) + c * closing;
      if (N <= 0) continue;
      if (N > most) N = most;
      if (first) this.struck(p, v, t, v.x + ax, v.y + ay, closing);
      first = false;
      let ft = 0;
      if (c > 0) {
        const tx = ny;
        const ty = -nx;
        ft = -slipGain * (rvx * tx + rvy * ty + r * p.w);
        const limit = 0.5 * N;
        if (ft > limit) ft = limit;
        else if (ft < -limit) ft = -limit;
        p.tq += r * ft;
      }
      const cx = N * nx + ft * ny;
      const cy = N * ny - ft * nx;
      p.fx += cx;
      p.fy += cy;
      v.fx -= cx;
      v.fy -= cy;
      v.tq -= ax * cy - ay * cx;
      total += N;
    }

    for (let i = 0; i < v.n; i++) {
      const dx = p.x - v.wx[i];
      const dy = p.y - v.wy[i];
      const reach = r + spec.wheelRadius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach || d2 < 1e-12) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const closing = -((p.vx - v.wvx[i]) * nx + (p.vy - v.wvy[i]) * ny);
      let N = k * Math.min(reach - d, 0.4) + c * closing;
      if (N <= 0) continue;
      if (N > most) N = most;
      if (first) this.struck(p, v, t, v.wx[i] + nx * spec.wheelRadius, v.wy[i] + ny * spec.wheelRadius, closing);
      first = false;
      p.fx += N * nx;
      p.fy += N * ny;
      v.wfx[i] -= N * nx;
      v.wfy[i] -= N * ny;
      total += N;
    }
    if (total > BLOW_WEIGHTS * p.mass * G0) w.blowTime = t;
    return total;
  }

  /** A boulder has just touched a vehicle: a knock is reported, and a hard one puts the vehicle out of action. */
  private struck(p: Projectile, v: Vehicle, t: number, x: number, y: number, closing: number): void {
    if (p.onVehicle === v.index) return;
    const w = this.world;
    if (closing > STRIKE_MIN) w.events.push({ type: 'strike', t, shot: p.index, x, y, speed: closing, on: 'vehicle', vehicle: v.index });
    if (closing > STRIKE_FATAL && (v.state === 'driving' || v.state === 'waiting')) w.failVehicle(v, 'struck');
  }

  /** Moves the boulders on by one step. */
  integrate(dt: number): void {
    for (const p of this.list) {
      if (!p.thrown || p.gone) continue;
      p.vx += (p.fx / p.mass) * dt;
      p.vy += (p.fy / p.mass) * dt;
      p.w += (p.tq / p.inertia) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.w * dt;
    }
  }
}
