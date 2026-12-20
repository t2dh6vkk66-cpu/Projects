import { MATERIAL_LIST } from './materials';
import { F_DEBRIS, F_DECK, F_PRESS_ONLY, type World } from './world';

/**
 * Stone on stone.
 *
 * A block of stone is not a line: it has a depth, and it bears on its neighbour over the whole
 * of it. The thrust that passes from one block to the next may therefore pass off centre, as
 * far as the edge of the joint and no further: the joint then holds a moment, the thrust times
 * how far off centre it passes, at most the thrust times half the depth. Asked for more, the
 * joint opens on one side and turns about its other edge: a hinge. Nothing breaks; but an
 * arch with four hinges, or a pier with one at its foot, is a mechanism, and falls.
 *
 * That is all there is to the strength of masonry in bending, and all of it comes from the
 * thrust: a joint that is not pressed holds no moment at all. Weight is the friend of stone.
 *
 * In the engine: where two stones carry on through a joint, where a stone stands on an anchor,
 * and where a stone that carries on into nothing leans on the one behind it (a ring on the head
 * of a pier), a spring resists the change of angle as in a solid beam of that depth, and its
 * moment is capped at thrust × half depth, less what the stone gives way by crushing at the
 * edge when the thrust nears its strength. Within the cap the joint is elastic and closed; at
 * the cap it turns freely while still holding the cap, and closes again the way it opened.
 *
 * What stands upright under the road and carries nothing but the road (a post on a ring, a
 * column on the head of a pier) is a prop: it stands on what is under it without being one
 * piece with it, so that its rocking says nothing of the work it stands on.
 */

/** Two stones carry on through a joint when the cosine of the angle between them is below this: within 60° of a straight line. */
const IN_LINE = -0.5;
/** How many numbers describe a joint while the joints of a world are being found. */
const JOINT = 6;
/** A stone that carries on into nothing bears on the stone behind it when the cosine of the angle between them is below this. */
const BEARING = -0.45;
/** Two stones are one line, rather than one leaning on the other at an angle, when the cosine of the angle between them is below this: within 25° of straight. */
const STRAIGHT = -0.9;
/** What a joint is, besides a joint: one stone leaning on another at an angle (a ring on the head of a pier); a joint of a prop. */
const ANGLE = 1;
const PROP = 2;
/** A stone stands upright, as in a pier or a post, when it leans less than this from the vertical (as a slope). */
const UPRIGHT = 0.3;
/** Damping of the rocking of a joint, as a share of critical. */
const ROCKING = 0.2;
/** A joint counts as open once it has turned this far beyond what the thrust holds, rad: a gap the eye can see. */
export const OPEN_ANGLE = 0.012;
/**
 * And it has gaped once it has turned this far, rad: a hairline, a sixth of a degree. The thrust
 * has been to the edge of the stone and the joint has parted there. The work may well stand; it
 * is no longer intact.
 */
export const GAPE_ANGLE = 0.003;
/**
 * And as a hinge once it has turned this far, rad. A joint may gape a little and close again as
 * a cart goes by; one that has folded by several degrees belongs to a work that is coming down.
 */
export const HINGE_ANGLE = 0.08;
/**
 * When a work comes down, the joints that stand at least this wide open, rad, are part of the
 * fall and not bystanders: a joint may rock open a degree under a cart and close again behind it.
 */
const CAUSE_ANGLE = 0.035;
/** How long the joint a fall began with is looked for after a springing has folded, s, before the springing itself is named. */
const PATIENCE = 1;
/**
 * A joint that is hardly pressed holds hardly any moment, and the least sway takes its line of
 * thrust to the edge: the top of a post, the head of a pier under the road. It may gape, and is
 * drawn gaping, but that says little of how near the work is to falling. Its load is therefore
 * counted as if it were pressed with at least this share of what crushes the stone.
 */
const IDLE_SHARE = 0.02;
/** The load of a joint is smoothed over this long, as the force of every piece is, s. */
const LOAD_TAU = 0.025;

export class Masonry {
  /** Number of joints: stone to stone, and stone to anchor. */
  readonly n: number;
  /** The joint's node, and the far ends of the stone or two stones that meet there (`i` is -1 against an anchor). */
  readonly i: Int32Array;
  readonly j: Int32Array;
  readonly k: Int32Array;
  /** The stones (`m1` is -1 against an anchor). */
  readonly m1: Int32Array;
  readonly m2: Int32Array;
  /** Half the depth of the joint, m: how far off centre the thrust can pass. */
  readonly half: Float64Array;
  private readonly stiff: Float64Array;
  private readonly damp: Float64Array;
  private readonly rest: Float64Array;
  private readonly invCrush: Float64Array;
  private readonly active: Uint8Array;
  /** The moment the joint holds, N·m, and how far it has turned beyond what the thrust holds, rad: 0 while closed. */
  readonly moment: Float64Array;
  readonly open: Float64Array;
  /** The widest it has been open, rad. */
  readonly widest: Float64Array;
  /**
   * Where the line of thrust passes through the joint, from -1 to 1: 0 in the middle of the
   * stone, 1 or -1 at one edge or the other (the side is that of the left-hand normal of the
   * line from the stone before to the stone after). Its size is the load of the joint: at 1
   * the joint holds all the moment its thrust allows, and is about to open.
   */
  readonly lean: Float64Array;
  /**
   * For each end of each member the world was built with (2·m for its first joint, 2·m + 1 for
   * its second): the joint through which it carries on into another stone, or bears on one or
   * on the rock; -1 where it ends free, or only carries what bears on it.
   */
  readonly jointAt: Int32Array;
  private readonly alpha: number;
  /** Whether a joint of the work, props apart, has gaped at any time. */
  gaped = false;
  /** The first joint to open, props apart, and when. -1 while none has. */
  first = -1;
  firstTime = 0;
  /**
   * The joint a fall began with, -1 if none. It is named once a joint has folded like a hinge or
   * a piece of the bridge has broken, whichever comes first: of the joints that stand wide open
   * then, the one that has stood open the longest. A ring that folds under a cart takes the
   * road down with it, and the road snaps: the ring is the cause, and is named. A bar that
   * breaks over masonry at rest has no joint to blame: none is named.
   *
   * A ring that folds turns at its springings too, and often there first, where it is held the
   * most firmly; but that is not where the eye should go: a joint between two stones of a ring
   * is named in preference. And a pier whose joints have opened at all is on its way over: the
   * rings that lean on it fold because it goes, and it is the pier that is named.
   */
  cause = -1;
  causeTime = 0;
  /** Whether that instant was a break rather than a fold. */
  causeAtBreak = false;
  private decided = false;
  /** When a joint first folded like a hinge, s; 0 while none has. */
  private foldTime = 0;
  /** Since when each joint has stood open, s; 0 while it is closed. */
  private readonly since: Float64Array;
  /**
   * What each joint is in the work: 0 in a pier (between two upright stones, or under one on
   * the rock), 1 in a ring or a course (between two stones that carry on into each other),
   * 2 where a ring springs (a sloping stone on the rock, or leaning on the head of a pier).
   */
  private readonly rank: Uint8Array;
  /**
   * The joints of props: between two stones of a post, or where a column stands on the rock.
   * They open and close as any joint does, and are drawn; but a prop that rocks says nothing of
   * the work it stands on: they are left out of its load, and are never what a fall began with.
   */
  readonly minor: Uint8Array;

  private constructor(
    private readonly world: World,
    joints: number[],
  ) {
    const n = joints.length / JOINT;
    this.n = n;
    this.i = new Int32Array(n);
    this.j = new Int32Array(n);
    this.k = new Int32Array(n);
    this.m1 = new Int32Array(n);
    this.m2 = new Int32Array(n);
    this.half = new Float64Array(n);
    this.stiff = new Float64Array(n);
    this.damp = new Float64Array(n);
    this.rest = new Float64Array(n);
    this.invCrush = new Float64Array(n);
    this.active = new Uint8Array(n).fill(1);
    this.moment = new Float64Array(n);
    this.open = new Float64Array(n);
    this.widest = new Float64Array(n);
    this.lean = new Float64Array(n);
    this.since = new Float64Array(n);
    this.rank = new Uint8Array(n);
    this.minor = new Uint8Array(n);
    this.alpha = 1 - Math.exp(-world.dt / LOAD_TAU);
    this.jointAt = new Int32Array(2 * world.nMembers).fill(-1);
    const w = world;
    for (let b = 0; b < n; b++) {
      const m1 = joints[b * JOINT];
      const m2 = joints[b * JOINT + 1];
      const i = joints[b * JOINT + 2];
      const j = joints[b * JOINT + 3];
      const k = joints[b * JOINT + 4];
      const kind = joints[b * JOINT + 5];
      this.m1[b] = m1;
      this.m2[b] = m2;
      // Where one stone leans on another at an angle, each keeps its own end: neither is cut to the other.
      if (!(kind & ANGLE)) {
        if (m1 >= 0) this.jointAt[2 * m1 + (w.ma[m1] === j ? 0 : 1)] = b;
        this.jointAt[2 * m2 + (w.ma[m2] === j ? 0 : 1)] = b;
      }
      if (kind & PROP) this.minor[b] = 1;
      this.i[b] = i;
      this.j[b] = j;
      this.k[b] = k;
      // Between a great block and a lesser stone, the joint is as deep as the lesser.
      const other = m1 >= 0 ? MATERIAL_LIST[w.mMat[m1]] : null;
      const mat = other && (other.depth ?? 0) < (MATERIAL_LIST[w.mMat[m2]].depth ?? 0) ? other : MATERIAL_LIST[w.mMat[m2]];
      const depth = mat.depth ?? 0;
      this.half[b] = depth / 2;
      this.invCrush[b] = mat.crushMax > 0 ? 1 / mat.crushMax : 0;
      // A solid beam of that depth: E·I = E·A·depth²/12, over the length between the middles of the two stones.
      const ei = (mat.EA * depth * depth) / 12;
      const l2 = w.mL0[m2];
      const l1 = m1 >= 0 ? w.mL0[m1] : l2;
      this.stiff[b] = (2 * ei) / (l1 + l2);
      const bx = w.x[k] - w.x[j];
      const by = w.y[k] - w.y[j];
      if (i >= 0) {
        const ax = w.x[i] - w.x[j];
        const ay = w.y[i] - w.y[j];
        this.rest[b] = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      } else this.rest[b] = Math.atan2(by, bx);
      const stands = Math.abs(bx) < UPRIGHT * Math.abs(by) && (i < 0 || Math.abs(w.x[i] - w.x[j]) < UPRIGHT * Math.abs(w.y[i] - w.y[j]));
      this.rank[b] = stands ? 0 : i < 0 || kind & ANGLE ? 2 : 1;
      const inertia = i < 0 ? w.mass[k] : w.fixed[j] ? Math.min(w.mass[i], w.mass[k]) : w.mass[j];
      this.damp[b] = w.conservative ? 0 : (2 * ROCKING * Math.sqrt(this.stiff[b] * inertia)) / (1 / l1 + 1 / l2);
    }
  }

  /** The joints of a world's stones, or null when it has no stone. */
  static of(world: World): Masonry | null {
    const w = world;
    const at: number[][] = Array.from({ length: w.nNodes }, () => []);
    let any = false;
    for (let m = 0; m < w.nMembers; m++) {
      if (!(w.mFlags[m] & F_PRESS_ONLY) || w.mFlags[m] & F_DEBRIS) continue;
      if (!(MATERIAL_LIST[w.mMat[m]].depth ?? 0)) continue;
      at[w.ma[m]].push(m);
      at[w.mb[m]].push(m);
      any = true;
    }
    if (!any) return null;
    const joints: number[] = [];
    const far = (m: number, j: number) => (w.ma[m] === j ? w.mb[m] : w.ma[m]);
    const upright = (m: number) => Math.abs(w.x[w.mb[m]] - w.x[w.ma[m]]) < UPRIGHT * Math.abs(w.y[w.mb[m]] - w.y[w.ma[m]]);

    // The props: what stands upright under a joint of the road, stone on stone, down to the
    // first joint on which a ring leans, or to the rock. A post on a ring, a column on a pier.
    // A prop carries the road and nothing else; it stands on what is under it, and is not one
    // piece with it.
    const road = new Uint8Array(w.nNodes);
    for (let m = 0; m < w.nMembers; m++) {
      if (!(w.mFlags[m] & F_DECK) || w.mFlags[m] & F_DEBRIS) continue;
      road[w.ma[m]] = 1;
      road[w.mb[m]] = 1;
    }
    const prop = new Uint8Array(w.nMembers);
    for (let top = 0; top < w.nNodes; top++) {
      if (!road[top]) continue;
      let node = top;
      for (;;) {
        let next = -1;
        for (const m of at[node]) {
          if (!prop[m] && upright(m) && w.y[far(m, node)] < w.y[node]) {
            next = m;
            break;
          }
        }
        if (next < 0) break;
        prop[next] = 1;
        node = far(next, node);
        if (w.fixed[node] || at[node].some((m) => !upright(m))) break;
      }
    }

    const cosine = (j: number, a: number, b: number): number => {
      const i = far(a, j);
      const k = far(b, j);
      const ax = w.x[i] - w.x[j];
      const ay = w.y[i] - w.y[j];
      const bx = w.x[k] - w.x[j];
      const by = w.y[k] - w.y[j];
      return (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
    };
    const pairs: { cos: number; p: number; q: number }[] = [];
    for (let j = 0; j < w.nNodes; j++) {
      const list = at[j];
      if (!list.length) continue;
      if (w.fixed[j]) {
        // On an anchor every stone bears on the rock over its whole depth, each for itself.
        for (const m of list) joints.push(-1, m, -1, j, far(m, j), prop[m] ? PROP : 0);
        continue;
      }
      // Elsewhere each stone carries on into the one that lies most nearly in line with it, if
      // any does: the pairs that are most nearly in line are made first.
      pairs.length = 0;
      for (let p = 0; p < list.length; p++) {
        for (let q = p + 1; q < list.length; q++) {
          if (prop[list[p]] !== prop[list[q]]) continue;
          const cos = cosine(j, list[p], list[q]);
          if (cos < IN_LINE) pairs.push({ cos, p, q });
        }
      }
      pairs.sort((a, b) => a.cos - b.cos || a.p - b.p || a.q - b.q);
      const taken = new Set<number>();
      for (const { cos, p, q } of pairs) {
        if (taken.has(p) || taken.has(q)) continue;
        taken.add(p).add(q);
        joints.push(list[p], list[q], far(list[p], j), j, far(list[q], j), (cos < STRAIGHT ? 0 : ANGLE) | (prop[list[p]] ? PROP : 0));
      }
      // A stone that carries on into nothing bears on the stone behind it, whatever else that
      // one carries: the ring that springs from the head of a pier leans on the pier, as it
      // would on the rock.
      const made = new Set<number>();
      for (let p = 0; p < list.length; p++) {
        if (taken.has(p) || prop[list[p]]) continue;
        let best = -1;
        let bestCos = BEARING;
        for (let q = 0; q < list.length; q++) {
          if (q === p || prop[list[q]]) continue;
          const cos = cosine(j, list[p], list[q]);
          if (cos < bestCos) {
            bestCos = cos;
            best = q;
          }
        }
        if (best < 0) continue;
        // Two stones that bear on each other make one joint.
        const key = p < best ? p * list.length + best : best * list.length + p;
        if (made.has(key)) continue;
        made.add(key);
        joints.push(list[p], list[best], far(list[p], j), j, far(list[best], j), bestCos < STRAIGHT ? 0 : ANGLE);
      }
    }
    return joints.length ? new Masonry(world, joints) : null;
  }

  /** Adds to the forces of the step what each joint holds. To call once the forces of the members are known. */
  forces(): void {
    const w = this.world;
    const { x, y, vx, vy, fx, fy, mForce } = w;
    let folded = false;
    for (let b = 0; b < this.n; b++) {
      if (!this.active[b]) continue;
      const j = this.j[b];
      const k = this.k[b];
      const i = this.i[b];
      const bx = x[k] - x[j];
      const by = y[k] - y[j];
      const b2 = bx * bx + by * by;
      if (b2 < 1e-12) continue;
      const gbx = -by / b2;
      const gby = bx / b2;
      let turn: number;
      let rate: number;
      let gax = 0;
      let gay = 0;
      if (i >= 0) {
        const ax = x[i] - x[j];
        const ay = y[i] - y[j];
        const a2 = ax * ax + ay * ay;
        if (a2 < 1e-12) continue;
        turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) - this.rest[b];
        gax = ay / a2;
        gay = -ax / a2;
        rate = gax * (vx[i] - vx[j]) + gay * (vy[i] - vy[j]) + gbx * (vx[k] - vx[j]) + gby * (vy[k] - vy[j]);
      } else {
        turn = Math.atan2(by, bx) - this.rest[b];
        rate = gbx * (vx[k] - vx[j]) + gby * (vy[k] - vy[j]);
      }
      if (turn > Math.PI) turn -= 2 * Math.PI;
      else if (turn < -Math.PI) turn += 2 * Math.PI;
      // The thrust through the joint: the lesser of what its two stones are pressed with.
      const m1 = this.m1[b];
      let thrust = -mForce[this.m2[b]];
      if (m1 >= 0 && -mForce[m1] < thrust) thrust = -mForce[m1];
      if (thrust < 0) thrust = 0;
      const squeeze = thrust * this.invCrush[b];
      const cap = this.half[b] * thrust * (squeeze < 1 ? 1 - squeeze : 0);
      const elastic = this.stiff[b] * turn;
      let moment = elastic + this.damp[b] * rate;
      if (moment > cap) moment = cap;
      else if (moment < -cap) moment = -cap;
      this.moment[b] = moment;
      // What the thrust does not hold of the turn is the opening of the joint.
      const held = elastic > cap ? cap : elastic < -cap ? -cap : elastic;
      const open = turn - held / this.stiff[b];
      this.open[b] = open;
      const wide = open < 0 ? -open : open;
      if (wide > this.widest[b]) this.widest[b] = wide;
      // Its load: how far towards the edge the line of thrust has gone.
      const most = this.half[b] * (squeeze > IDLE_SHARE ? thrust : IDLE_SHARE / this.invCrush[b]) * (squeeze < 1 ? 1 - squeeze : 0);
      const lean = this.lean[b] + ((most > 0 ? held / most : 0) - this.lean[b]) * this.alpha;
      this.lean[b] = lean;
      if (!this.minor[b]) {
        const load = lean < 0 ? -lean : lean;
        if (load > w.mPeak[this.m2[b]]) w.mPeak[this.m2[b]] = load;
        if (m1 >= 0 && load > w.mPeak[m1]) w.mPeak[m1] = load;
        if (wide > GAPE_ANGLE) this.gaped = true;
        if (wide > OPEN_ANGLE) {
          if (this.since[b] === 0) this.since[b] = w.time > 0 ? w.time : 1e-9;
          if (this.first < 0) {
            this.first = b;
            this.firstTime = w.time;
          }
          if (wide > HINGE_ANGLE) folded = true;
        } else if (wide < 0.5 * OPEN_ANGLE) this.since[b] = 0;
      }
      const fkx = -moment * gbx;
      const fky = -moment * gby;
      fx[k] += fkx;
      fy[k] += fky;
      if (i >= 0) {
        const fix = -moment * gax;
        const fiy = -moment * gay;
        fx[i] += fix;
        fy[i] += fiy;
        fx[j] -= fix + fkx;
        fy[j] -= fiy + fky;
      } else {
        fx[j] -= fkx;
        fy[j] -= fky;
      }
    }
    if (!this.decided && (folded || this.foldTime > 0 || w.breaks.length)) {
      if (folded && this.foldTime === 0) this.foldTime = w.time;
      // Where only a springing has folded so far, the rest of the mechanism is given a moment to show itself.
      const last = w.breaks.length > 0 || (this.foldTime > 0 && w.time - this.foldTime > PATIENCE);
      // A pier that has opened at all is on its way over, and is named first; then the joints of
      // the rings, wide open, then merely open; and the springings last.
      for (let pass = 0; pass < (last ? 5 : 3) && this.cause < 0; pass++) {
        const rank = pass === 0 ? 0 : pass < 3 ? 1 : 2;
        const least = pass === 1 || pass === 3 ? CAUSE_ANGLE : OPEN_ANGLE;
        let earliest = Infinity;
        for (let b = 0; b < this.n; b++) {
          if (this.rank[b] !== rank) continue;
          const wide = this.open[b] < 0 ? -this.open[b] : this.open[b];
          if (this.active[b] && wide > least && this.since[b] > 0 && this.since[b] < earliest) {
            earliest = this.since[b];
            this.cause = b;
          }
        }
      }
      if (this.cause >= 0 || last) {
        this.decided = true;
        this.causeAtBreak = this.foldTime === 0;
        this.causeTime = w.time;
      }
    }
  }

  /** A stone has been crushed: the joints it made with its neighbours are no more. */
  released(m: number): void {
    for (let b = 0; b < this.n; b++) if (this.m1[b] === m || this.m2[b] === m) this.active[b] = 0;
  }

  /**
   * Raises the load of each stone to that of its joints, where that is the greater: a stone is
   * as near to giving way as the joint of its that is nearest to opening. Returns the greatest.
   */
  loads(out: Float64Array): number {
    let most = 0;
    for (let b = 0; b < this.n; b++) {
      if (!this.active[b] || this.minor[b]) continue;
      const load = this.lean[b] < 0 ? -this.lean[b] : this.lean[b];
      if (load > out[this.m2[b]]) out[this.m2[b]] = load;
      const m1 = this.m1[b];
      if (m1 >= 0 && load > out[m1]) out[m1] = load;
      if (load > most) most = load;
    }
    return most;
  }

  /** The load of a stone: that of the joint of its that is nearest to opening. */
  loadOf(m: number): number {
    let most = 0;
    for (let b = 0; b < this.n; b++) {
      if (!this.active[b] || this.minor[b] || (this.m1[b] !== m && this.m2[b] !== m)) continue;
      const load = this.lean[b] < 0 ? -this.lean[b] : this.lean[b];
      if (load > most) most = load;
    }
    return most;
  }

  /** How many joints stand open at this instant. */
  get openNow(): number {
    let count = 0;
    for (let b = 0; b < this.n; b++) if (this.active[b] && Math.abs(this.open[b]) > OPEN_ANGLE) count++;
    return count;
  }
}
