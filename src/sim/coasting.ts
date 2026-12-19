import type { Terrain } from './terrain';
import type { FailReason } from './types';
import type { Vehicle } from './vehicles';
import { RHO_AIR, courseHeight, type World } from './world';

/**
 * Vehicles with no engine: a tub let go at the top of a slope.
 *
 * Nothing turns its wheels and, on its way, nothing holds them: its speed is what the height it
 * has lost gives it, less what three things take. Its wheels have to be spun up, and the energy
 * of their turning is not energy of going forward (that much is in the engine for every vehicle:
 * a wheel is a rigid body that the road turns by friction). They resist rolling, by a force that
 * is a fixed share of the load they carry. And the air resists the body, as the square of its
 * speed. The last two are what this file adds; an engine-driven vehicle has no need of them,
 * since its engine holds its speed against whatever resists.
 *
 * It does have a brake, for two things only: to stop once past the finish line, and to slow down
 * rather than run into the vehicle ahead. Before the start, chocks hold it on its slope.
 *
 * And a test with such a vehicle has one more way to end: out of speed. It has stopped short of a
 * climb and rolls back, or has come to rest on the level; nothing will set it going again, and
 * the test says so within a second instead of waiting for it to be called stuck.
 */

/** Drag coefficient of a vehicle's body: the one the wind pushes every vehicle with. */
const DRAG = 0.9;
/** Rolling speed under which rolling resistance fades to nothing, m/s: a wheel at rest is not pushed backwards. */
const ROLL_FADE = 0.05;
/** A chock gives by this much under the whole weight of what it holds, m. */
const CHOCK_GIVE = 0.004;
/** How far ahead it looks for a vehicle to stay clear of, m; the room it keeps behind it, m; and the braking it counts on, m/s². */
const LOOK_AHEAD = 60;
const KEEP_CLEAR = 2.5;
const GENTLE_BRAKE = 2.5;
/** Backwards faster than this, m/s, for this long, s: the vehicle is on its way back down. */
const BACK_SPEED = 0.3;
const BACK_TIME = 0.6;
/** No progress for this long, s: it has stopped, and nothing will set it going again. */
const STOP_TIME = 1.5;

/**
 * Stands a vehicle on the ground where it waits, each wheel on the slope and the body along it:
 * what has no engine sets off from a slope, and has to wait on one.
 */
export function standOnSlope(v: Vehicle, terrain: Terrain, near: number): void {
  const spec = v.spec;
  const R = spec.wheelRadius;
  const first = v.axleX[0] < v.axleX[v.n - 1] ? 0 : v.n - 1;
  const last = v.n - 1 - first;
  const ground = (x: number) => terrain.groundNear(x, near);
  const x0 = v.x;
  const rise = ground(x0 + v.axleX[last]) - ground(x0 + v.axleX[first]);
  const angle = Math.atan2(rise, v.axleX[last] - v.axleX[first]);
  if (isFinite(angle) && Math.abs(angle) > 1e-9) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let bx = 0;
    let by = 0;
    for (let i = 0; i < v.n; i++) {
      // The wheel stands on the slope: its centre is a radius away from it, across it.
      const wx = x0 + v.axleX[i] * cos;
      const wy = ground(wx) + R / cos;
      v.wx[i] = wx;
      v.wy[i] = wy;
      // Where that puts the centre of mass, from where this axle is in the frame of the body.
      bx += wx - (cos * v.axleX[i] - sin * spec.axleY);
      by += wy - (sin * v.axleX[i] + cos * spec.axleY);
    }
    v.x = bx / v.n;
    v.y = by / v.n;
    v.angle = angle;
    v.progress = v.x * v.dir;
  }
  // Chocked where it stands: the abscissa of each wheel, then the direction of the slope they stand on.
  v.chocks = Float64Array.of(...v.wx, Math.cos(v.angle), Math.sin(v.angle));
}

/**
 * The fastest a vehicle with no engine may go without running into the one ahead: the speed from
 * which its brake, used gently, brings it down to the speed of that vehicle in the room there is.
 * A driver's rule of thumb (`speedLimit`) is made for what rolls at 20 km/h; a tub comes down a
 * slope at 60, and has to look further ahead.
 */
function clearSpeed(world: World, v: Vehicle): number {
  let limit = Infinity;
  for (const o of world.vehicles) {
    if (o === v || o.dir !== v.dir || o.state === 'failed' || Math.abs(o.y - v.y) > 3) continue;
    const gap = (o.x - v.x) * v.dir - (o.spec.length + v.spec.length) / 2;
    if (gap < -1 || gap > LOOK_AHEAD) continue;
    const ahead = Math.max(0, o.vx * v.dir);
    const room = Math.max(0, gap - KEEP_CLEAR);
    limit = Math.min(limit, Math.sqrt(ahead * ahead + 2 * GENTLE_BRAKE * room));
  }
  return limit;
}

/** The forces on a vehicle with no engine that the engine of the game does not already apply to every vehicle. */
export function coast(world: World, v: Vehicle): void {
  const spec = v.spec;
  const R = spec.wheelRadius;
  const resistance = spec.coasts ?? 0;

  // The air, still unless the level has wind (the wind then pushes it as it pushes every vehicle).
  if (!world.level.wind) {
    const rho = world.level.air ?? RHO_AIR;
    if (rho > 0) {
      const speed = Math.sqrt(v.vx * v.vx + v.vy * v.vy);
      const gain = 0.5 * rho * DRAG * spec.frontalArea * speed;
      v.fx -= gain * v.vx;
      v.fy -= gain * v.vy * 0.5;
    }
  }

  // Its brake: on before the start and past the line; on its way, only to stay clear of the vehicle ahead.
  const running = v.state === 'driving';
  const limit = running ? Math.min(v.speedLimit, clearSpeed(world, v)) : 0;
  const braking = limit < Infinity && (!running || (v.vx * Math.cos(v.angle) + v.vy * Math.sin(v.angle)) * v.dir > limit);
  const axleWeight = (spec.mass / v.n + spec.wheelMass) * 9.81;
  const brakeMax = 0.55 * axleWeight * R;
  const brakeGain = brakeMax / (0.4 / R);
  const omegaLimit = (-v.dir * limit) / R;

  for (let i = 0; i < v.n; i++) {
    const omega = v.wOmega[i];
    // Rolling resistance: the road pushes back on a turning wheel with a moment of so much of its load times its radius.
    let fade = (omega * R) / ROLL_FADE;
    if (fade > 1) fade = 1;
    else if (fade < -1) fade = -1;
    v.wTq[i] -= resistance * v.wLoad[i] * R * fade;
    if (!braking) continue;
    let brake = brakeGain * (omegaLimit - omega);
    if (brake > brakeMax) brake = brakeMax;
    else if (brake < -brakeMax) brake = -brakeMax;
    // A brake slows a wheel down; it never drives it.
    if (running && brake * v.dir < 0) continue;
    v.wTq[i] += brake;
    v.tq -= brake;
  }

  // The chocks that hold it on its slope until the start: one under each wheel, pushing back along the slope.
  if (v.state === 'waiting' && v.chocks) {
    const cos = v.chocks[v.n];
    const sin = v.chocks[v.n + 1];
    const k = axleWeight / CHOCK_GIVE;
    // Damped as hard as the wheel it acts on allows at this time step.
    const c = Math.min(2 * Math.sqrt(k * (spec.mass / v.n + spec.wheelMass)), (0.4 * spec.wheelMass) / world.dt);
    for (let i = 0; i < v.n; i++) {
      // How far along the slope this wheel has moved from where it was put down.
      const hold = -k * ((v.wx[i] - v.chocks[i]) / cos) - c * (v.wvx[i] * cos + v.wvy[i] * sin);
      v.wfx[i] += hold * cos;
      v.wfy[i] += hold * sin;
    }
  }
}

/**
 * How a vehicle with no engine is lost while still on its road: `spent` when it rolls back down a
 * climb or has come to rest on its wheels; `flipped` when it has come to rest on its side; `stuck`
 * when it rests on something else than its wheels (its belly on the edge of a broken deck).
 */
export function coastingVerdict(world: World, v: Vehicle, interval: number, stalled: number, tilt: number): FailReason | null {
  // Down in a gap, it has fallen, and that verdict comes from the road it fell from.
  if (v.y < v.downY) {
    v.backTime = 0;
    return null;
  }
  // Rolling: upright, and carried by its wheels. Thrown back by a wall it has hit, it is not rolling back.
  let load = 0;
  for (let i = 0; i < v.n; i++) load += v.wLoad[i];
  const rolling = tilt < 0.9 && load > 0.3 * (v.spec.mass + v.spec.wheelMass * v.n) * world.gravity;
  v.backTime = rolling && v.vx * v.dir < -BACK_SPEED ? v.backTime + interval : 0;
  if (v.backTime >= BACK_TIME) return 'spent';
  if (stalled < STOP_TIME) return null;
  return rolling ? 'spent' : tilt > 0.9 ? 'flipped' : 'stuck';
}

/**
 * How much higher the road still climbs ahead of the vehicle that ran out of speed, m: from the
 * furthest point it reached to the highest point of its course before its goal. 0 where the road
 * no longer climbs; undefined when no vehicle is out of speed, or on a site that declares no course.
 */
export function heightLacking(world: World): number | undefined {
  const v = world.vehicles.find((o) => o.state === 'failed' && o.spec.coasts !== undefined);
  if (!v || !v.course) return undefined;
  const reached = v.progress * v.dir;
  const from = Math.min(reached, v.goalX);
  const to = Math.max(reached, v.goalX);
  let top = courseHeight(v.course, v.goalX);
  for (const [x, y] of v.course) if (x > from && x < to && y > top) top = y;
  return Math.max(0, top - courseHeight(v.course, reached));
}
