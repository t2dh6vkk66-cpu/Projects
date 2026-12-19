import { MATERIAL_LIST } from './materials';
import { F_DEBRIS, F_PRESS_ONLY, type World } from './world';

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
 * In the engine: where two stones carry on through a joint, and where a stone stands on an
 * anchor, a spring resists the change of angle as in a solid beam of that depth, and its moment
 * is capped at thrust × half depth, less what the stone gives way by crushing at the edge when
 * the thrust nears its strength. Within the cap the joint is elastic and closed; at the cap it
 * turns freely while still holding the cap, and closes again the way it opened.
 */

/** Damping of the rocking of a joint, as a share of critical. */
const ROCKING = 0.2;
/** A joint counts as open once it has turned this far beyond what the thrust holds, rad: a gap the eye can see. */
export const OPEN_ANGLE = 0.012;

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
  /** The first joint to open for good, and when: what a fall began with. -1 while none has. */
  first = -1;
  firstTime = 0;

  private constructor(
    private readonly world: World,
    joints: number[],
  ) {
    const n = joints.length / 5;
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
    const w = world;
    for (let b = 0; b < n; b++) {
      const m1 = joints[b * 5];
      const m2 = joints[b * 5 + 1];
      const i = joints[b * 5 + 2];
      const j = joints[b * 5 + 3];
      const k = joints[b * 5 + 4];
      this.m1[b] = m1;
      this.m2[b] = m2;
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
    for (let j = 0; j < w.nNodes; j++) {
      const list = at[j];
      // Each stone carries on into the one that lies most nearly in line with it, if any does.
      const taken = new Set<number>();
      for (let p = 0; p < list.length; p++) {
        if (taken.has(p)) continue;
        let best = -1;
        let bestCos = -0.5;
        const i = far(list[p], j);
        const ax = w.x[i] - w.x[j];
        const ay = w.y[i] - w.y[j];
        for (let q = p + 1; q < list.length; q++) {
          if (taken.has(q)) continue;
          const k = far(list[q], j);
          const bx = w.x[k] - w.x[j];
          const by = w.y[k] - w.y[j];
          const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
          if (cos < bestCos) {
            bestCos = cos;
            best = q;
          }
        }
        if (best >= 0) {
          taken.add(p).add(best);
          joints.push(list[p], list[best], i, j, far(list[best], j));
        } else if (w.fixed[j]) {
          // A stone that ends on an anchor bears on it over its whole depth, as on its neighbour.
          taken.add(p);
          joints.push(-1, list[p], -1, j, i);
        }
      }
    }
    return joints.length ? new Masonry(world, joints) : null;
  }

  /** Adds to the forces of the step what each joint holds. To call once the forces of the members are known. */
  forces(): void {
    const w = this.world;
    const { x, y, vx, vy, fx, fy, mForce } = w;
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
      if (this.first < 0 && wide > OPEN_ANGLE && w.time > 0) {
        this.first = b;
        this.firstTime = w.time;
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
  }

  /** A stone has been crushed: the joints it made with its neighbours are no more. */
  released(m: number): void {
    for (let b = 0; b < this.n; b++) if (this.m1[b] === m || this.m2[b] === m) this.active[b] = 0;
  }

  /** How many joints stand open at this instant. */
  get openNow(): number {
    let count = 0;
    for (let b = 0; b < this.n; b++) if (this.active[b] && Math.abs(this.open[b]) > OPEN_ANGLE) count++;
    return count;
  }
}
