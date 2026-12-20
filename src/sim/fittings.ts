import type { MaterialId } from './materials';
import type { Counterweight, Design, DesignMember } from './types';

/**
 * What a bridge that moves is fitted with, beyond its bars: the figures of a piston, of a winch,
 * of a counterweight, of a lock and of a hinge. Plain data and arithmetic, with no dependency on
 * the engine: the engine, the editor and the screens all read them here.
 */

/** What a bridge that moves is fitted with on its joints: a counterweight, a lock, a hinge. */
export type Fitting = 'weight' | 'lock' | 'hinge';

/** How fast the rod of a piston travels at full flow, m/s. The pistons of one bridge arrive together: the longest stroke goes at this speed. */
export const PISTON_SPEED = 0.5;
/**
 * Time a piston takes to reach that speed, and to lose it again before its open mark, s: a valve
 * is opened and closed gently. A leaf of a few tonnes swings on its piston like a diving board,
 * twice a second; a bascule of twelve tonnes and twenty metres, less than once. Started or
 * stopped faster than it swings, a bridge is left swinging hard; over two of its swings, it is
 * left nearly still.
 */
export const PISTON_RAMP = 2.4;
export const PISTON_STOP = 2.4;
/**
 * What a piston can push or pull with while it moves, N: the pressure its pump can hold. Asked
 * for more, it stops where it is. At rest its valves are shut, and it is a bar with the strength
 * its material declares.
 */
export const PISTON_PUSH = 90e3;
/** A rod cannot be longer than its barrel: a piston lengthens by 60 % of its drawn length at most, and shortens by 40 % at most. */
export const PISTON_EXTEND = 0.6;
export const PISTON_RETRACT = 0.4;
/** Strokes are set by the decimetre. */
export const STROKE_STEP = 0.1;

/**
 * How fast the cable of a winch is reeled in and paid out at full speed, m/s. Three times the
 * speed of a piston's rod: a drum turns for as long as it has cable, and a span that has ten
 * metres to rise cannot take a minute over it.
 */
export const WINCH_SPEED = 1.5;
/**
 * What a winch can haul with while it turns, N: the torque of its motor on its drum. Asked for
 * more, it stops where it is. At rest its brake is on, and it is a cable with the strength its
 * material declares. Paying out, it holds back whatever hangs on it: a cable does nothing else.
 */
export const WINCH_PULL = 36e3;
/** What is left of its cable when a winch has reeled in all it can, m: its block and its hook. */
export const WINCH_LEAST = 1.5;

/** What moves a bridge: a piston pushes and pulls, a winch hauls. Both are bars whose length at rest changes when the bridge is told to open or to close. */
export type Actuator = 'piston' | 'winch';

export function actuatorOf(mat: MaterialId): Actuator | null {
  return mat === 'piston' || mat === 'winch' ? mat : null;
}

/** How fast it changes length at full speed, m/s. */
export function actuatorSpeed(kind: Actuator): number {
  return kind === 'winch' ? WINCH_SPEED : PISTON_SPEED;
}

/** What it can push or pull with while it moves, N. */
export function actuatorForce(kind: Actuator): number {
  return kind === 'winch' ? WINCH_PULL : PISTON_PUSH;
}

/**
 * The least and the most a piston of a given drawn length can change by, m: whole decimetres.
 * A winch only shortens: by all of its cable but what its block and hook take up.
 */
export function strokeLimits(length: number, kind: Actuator = 'piston'): { min: number; max: number } {
  // In decimetres, then written as metres: 1.8, not 1.8000000000000003.
  if (kind === 'winch') return { min: -Math.max(0, Math.floor((length - WINCH_LEAST) * 10 + 1e-9)) / 10 || 0, max: 0 };
  return { min: -Math.floor(length * PISTON_RETRACT * 10 + 1e-9) / 10, max: Math.floor(length * PISTON_EXTEND * 10 + 1e-9) / 10 };
}

/** A stroke the piston, or the winch, can make: by the decimetre, within its limits. */
export function clampStroke(length: number, stroke: number, kind: Actuator = 'piston'): number {
  const { min, max } = strokeLimits(length, kind);
  // `|| 0`: a stroke of nothing is 0, never the -0 that rounding a small negative leaves.
  return Math.max(min, Math.min(max, Math.round(stroke * 10) / 10)) || 0;
}

/**
 * What a piston does when it has just been drawn: it lengthens by a quarter of its length. A
 * modest stroke on purpose: it moves what it pushes far enough to be seen, and stays well short
 * of the dead point that a long stroke can drive a linkage to. A winch reels in half of its cable.
 */
export function defaultStroke(length: number, kind: Actuator = 'piston'): number {
  return kind === 'winch' ? clampStroke(length, -length / 2, kind) : clampStroke(length, length * 0.25);
}

/** The stroke of a piston or of a winch as the design gives it, made sound: one with none does not move. */
export function strokeOf(m: DesignMember): number {
  const kind = actuatorOf(m.mat);
  if (!kind || !m.stroke) return 0;
  return clampStroke(Math.hypot(m.x2 - m.x1, m.y2 - m.y1), m.stroke, kind);
}

/**
 * The full pace of a bridge, in shares of a stroke per second. Everything that moves it sets off
 * and arrives together, each covering its own stroke: the pace is that of the one that would take
 * longest at its own full speed, so that none goes faster than it can. Zero if nothing moves it.
 */
export function fullPace(members: Iterable<DesignMember>): number {
  let pace = Infinity;
  for (const m of members) {
    const kind = actuatorOf(m.mat);
    if (!kind) continue;
    const stroke = Math.abs(strokeOf(m));
    if (stroke > 0) pace = Math.min(pace, actuatorSpeed(kind) / stroke);
  }
  return Number.isFinite(pace) ? pace : 0;
}

/** Counterweights are cast by the half tonne, from half a tonne to eight. */
export const WEIGHT_STEP = 500;
export const WEIGHT_MIN = 500;
export const WEIGHT_MAX = 8000;
export const WEIGHT_DEFAULT = 1000;
/** € per tonne of counterweight. */
export const WEIGHT_COST = 300;
/** Concrete, kg/m³: what a counterweight displaces once it is under water. */
export const WEIGHT_DENSITY = 2400;
/** A counterweight hangs this far under its joint, m: the top of the block. */
export const WEIGHT_DROP = 0.3;

/** The side of the block, seen from the bridge's side, m: a tonne is 55 cm square, four tonnes twice that. */
export function weightSide(mass: number): number {
  return 0.55 * Math.sqrt(mass / 1000);
}

export function clampWeight(mass: number): number {
  return Math.max(WEIGHT_MIN, Math.min(WEIGHT_MAX, Math.round(mass / WEIGHT_STEP) * WEIGHT_STEP));
}

export function weightCost(w: Counterweight): number {
  return Math.round((w.mass / 1000) * WEIGHT_COST);
}

/** A lock: its bar, its socket, the jack that drives it. */
export const LOCK_COST = 400;
/** A hinge in the deck: two plates and a pin. */
export const HINGE_COST = 200;

/**
 * How near the two sides of a lock must come for its bar to find its socket, m: the thickness of
 * the deck. A leaf that holds itself up sags at its tip once nothing carries it there, by a few
 * centimetres if it is short and stiff, by twenty if it is twenty metres long; one that comes
 * back further off than this has not come back.
 */
export const LOCK_REACH = 0.3;
/** How fast a lock that has caught draws the two sides level, m/s. */
export const LOCK_DRAW = 0.1;
/**
 * Time a lock takes to let go, s: what it carried passes to the rest of the bridge over that
 * time, and the pistons of that bridge wait for it. Drawn at once, it would drop the leaf on its
 * piston; drawn while the piston pushes, it would have the piston push against it.
 */
export const LOCK_TIME = 1;

/** What the fittings of a bridge cost: its counterweights, its locks, its hinges. Its pistons are priced by the metre, as bars are. */
export function fittingsCost(d: Design): number {
  let sum = (d.locks?.length ?? 0) * LOCK_COST + (d.hinges?.length ?? 0) * HINGE_COST;
  for (const w of d.weights ?? []) sum += weightCost(w);
  return sum;
}

/** Does this bridge have anything that moves or lets it move? */
export function hasFittings(d: Design): boolean {
  return !!(d.weights?.length || d.locks?.length || d.hinges?.length) || d.members.some((m) => actuatorOf(m.mat) !== null);
}

/** The longest stroke among the pistons of a bridge, m: it sets how long the bridge takes to move. */
export function longestStroke(members: readonly DesignMember[]): number {
  let longest = 0;
  for (const m of members) longest = Math.max(longest, Math.abs(strokeOf(m)));
  return longest;
}

/**
 * Coming home, a piston covers what is left of its way in this time and again, s: ever slower,
 * down to a crawl of this share of its full speed for the last millimetres. The operator of a
 * real bridge sets a leaf down on its seat; he does not drop it there.
 */
export const SEAT_TIME = 0.5;
export const SEAT_CRAWL = 0.04;

/**
 * The speed of something that gets going or stops gently, as a share of its full speed, when it
 * is a share `s` of the way through the distance that takes: the valve is opened and closed like
 * a tap, so that the speed follows half a cosine in time, with no jerk at either end.
 */
function eased(s: number): number {
  if (s <= 0) return 0;
  if (s >= 1) return 1;
  // Along the ramp the distance covered is (θ − sin θ)/π and the speed (1 − cos θ)/2, for θ from 0 to π.
  let theta = Math.min(Math.PI, Math.cbrt(6 * Math.PI * s));
  for (let i = 0; i < 4; i++) theta -= (theta - Math.sin(theta) - Math.PI * s) / Math.max(1e-9, 1 - Math.cos(theta));
  return (1 - Math.cos(Math.max(0, Math.min(Math.PI, theta)))) / 2;
}

/**
 * The speed a piston aims for, in strokes per second: `full` is its full speed, `clock` the time
 * it has been on its way (s), `left` what is left of its way (as a share of its stroke).
 *
 * It gets going over `PISTON_RAMP`, gently. Opening, it stops as gently over `PISTON_STOP`, so as
 * to be at rest on its mark. Closing, it comes home more and more slowly (see `SEAT_TIME`).
 */
export function pistonPace(full: number, clock: number, left: number, opening: boolean): number {
  // Never quite nothing at the start: a piston at rest has to be told to move.
  const start = clock >= PISTON_RAMP ? 1 : Math.max(0.02, (1 - Math.cos((Math.PI * clock) / PISTON_RAMP)) / 2);
  const stop = opening ? eased(left / (0.5 * full * PISTON_STOP)) : Math.min(1, Math.max(SEAT_CRAWL, left / (full * SEAT_TIME)));
  return full * Math.min(start, stop);
}

/**
 * How long the pistons of a bridge take over their stroke if nothing holds them back, s, `stroke`
 * being the longest among them: the time to get going, the run at full speed, the time to stop.
 * A bridge that has locks takes `LOCK_TIME` more to open: they let go first.
 */
export function travelTime(stroke: number, opening: boolean): number {
  const d = Math.abs(stroke);
  return d === 0 ? 0 : travelTimeAt(PISTON_SPEED / d, opening);
}

/** The same for a bridge whose full pace is `full` shares of a stroke per second (see `fullPace`). */
export function travelTimeAt(full: number, opening: boolean): number {
  if (!(full > 0)) return 0;
  const dt = 1 / 240;
  let left = 1;
  let t = 0;
  while (left > 0 && t < 120) {
    left -= pistonPace(full, t, left, opening) * dt;
    t += dt;
  }
  return t;
}
