
import { archLine } from './arch';
import { clampStroke, clampWeight, fittingsCost } from './fittings';
import { FLOAT_COST, MATERIALS, reachesAnywhere, type MaterialId } from './materials';
import type { Counterweight, Design, DesignMember, Vec2 } from './types';

export function memberLength(m: DesignMember): number {
  return Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
}

export function memberCost(m: DesignMember): number {
  return Math.round(memberLength(m) * MATERIALS[m.mat].cost);
}

export function designCost(d: Design): number {
  let sum = d.floats.length * FLOAT_COST + fittingsCost(d);
  for (const m of d.members) sum += memberCost(m);
  return sum;
}

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Joints that are not on the grid are placed to the millimetre, so that the same joint always has the same name. */
const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** Along a hanging cable, a joint stands above every fourth metre: over every other joint of a deck, where its hangers go. */
const HANG_STEP = 4;
/** Along the rib of an arch, a joint stands above every second metre: over every joint of a deck. */
const VAULT_STEP = 2;
/** A joint of a vaulting rib that would fall this close to an existing joint is that joint, m. */
const TOUCH = 0.3;

/**
 * Half a parabola between two joints at different heights, level at one of them: at the lower one
 * for a cable that hangs (steepest where it leaves its support, level at its lowest point: the
 * shape a cable takes under a load spread evenly along the span), at the higher one for a rib that
 * vaults (the same curve upside down: the shape in which an arch carries such a load by
 * compression alone, from its foot to its crown). It is cut above every abscissa that is a
 * multiple of `step`, and its joints lie on the curve to the millimetre, off the grid. Flatter than
 * one in one from end to end, it is never steeper than two in one anywhere.
 */
function curveLine(
  mat: MaterialId,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  step: number,
  levelAt: 'low' | 'high',
  hasNode?: (x: number, y: number) => boolean,
): DesignMember[] {
  const firstIsLevel = levelAt === 'low' ? y1 < y2 : y1 > y2;
  const levelX = firstIsLevel ? x1 : x2;
  const levelY = firstIsLevel ? y1 : y2;
  const run = (firstIsLevel ? x2 : x1) - levelX;
  const rise = (levelAt === 'low' ? 1 : -1) * Math.abs(y2 - y1);
  const dir = x2 > x1 ? 1 : -1;
  const xs = [x1];
  for (let x = (dir > 0 ? Math.floor(x1 / step) + 1 : Math.ceil(x1 / step) - 1) * step; (x2 - x) * dir > 0.5; x += dir * step) {
    if ((x - x1) * dir > 0.5) xs.push(x);
  }
  xs.push(x2);
  const ys = xs.map((x, i) => {
    if (i === 0) return y1;
    if (i === xs.length - 1) return y2;
    const y = mm(levelY + rise * ((x - levelX) / run) ** 2);
    // Where the curve passes a hand's breadth from a joint that is already there, it goes through it:
    // a rib that comes up under a deck touches it before its end, and runs along it.
    const near = Math.round(y) + 0;
    return hasNode && Math.abs(y - near) <= TOUCH && hasNode(x, near) ? near : y;
  });
  const out: DesignMember[] = [];
  for (let i = 0; i + 1 < xs.length; i++) out.push({ x1: xs[i], y1: ys[i], x2: xs[i + 1], y2: ys[i + 1], mat });
  return out;
}

/**
 * The joints that already stand on the straight line between two joints, every two metres along the
 * ground, as those of a deck that runs there do; null unless every one of them is there.
 */
function jointsAlong(x1: number, y1: number, x2: number, y2: number, hasNode?: (x: number, y: number) => boolean): [number, number][] | null {
  const n = Math.abs(x2 - x1) / 2;
  if (!hasNode || !Number.isInteger(n) || n < 2) return null;
  const found: [number, number][] = [];
  for (let k = 1; k < n; k++) {
    const x = x1 + ((x2 - x1) * k) / n;
    const y = mm(y1 + ((y2 - y1) * k) / n);
    // To the millimetre, give or take the one that two roundings of the same height may differ by.
    const at = [y, mm(y + 0.001), mm(y - 0.001)].find((c) => hasNode(x, c));
    if (at === undefined) return null;
    found.push([x, at]);
  }
  return found;
}

/**
 * Splits the straight line between two joints into members no longer than the material allows.
 *
 * Between two grid points, every joint is on a grid point where the direction has grid points
 * close enough together, and the line is also cut wherever it crosses an existing joint, so that
 * it connects to it.
 *
 * A deck goes further: it runs straight from joint to joint whatever its slope. Where the grid
 * has no step for its direction, it is cut into equal pieces, whose joints are then off the grid:
 * a bridge may climb from one bank to a higher one in a single line. So does a cable, which only
 * pulls and needs no joint in particular on its way: a stay reaches any joint from any other,
 * however far and whatever the direction, a deck that slopes included. And so does a girder, which
 * is one piece from end to end.
 *
 * A material that hangs (the main cable) is not pulled straight between two joints at different
 * heights: it hangs from the higher to the lower, where it arrives level (see `curveLine`). A
 * material that vaults (the rib of an arch) rises from the lower to the higher, where it arrives
 * level. Between two joints at the same height, or steeper than one in one, either is a straight
 * line like any other. And a girder laid along a deck that slopes follows it: where the joints of
 * a deck already stand on the straight line from end to end, it goes straight through them.
 *
 * Returns null when the line cannot be built.
 */
export function splitLine(
  mat: MaterialId,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hasNode?: (x: number, y: number) => boolean,
): DesignMember[] | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  const max = MATERIALS[mat].maxLength;
  // Stone laid along a slope, for longer than one block, is half an arch: see `archLine`.
  if (MATERIALS[mat].pressOnly && dx !== 0 && dy !== 0 && length > max) return archLine(mat, x1, y1, x2, y2);
  if (dy !== 0 && Math.abs(dx) >= Math.abs(dy)) {
    if (MATERIALS[mat].hangs) return curveLine(mat, x1, y1, x2, y2, HANG_STEP, 'low');
    if (MATERIALS[mat].vaults) {
      const along = jointsAlong(x1, y1, x2, y2, hasNode);
      if (!along) return curveLine(mat, x1, y1, x2, y2, VAULT_STEP, 'high', hasNode);
      const stops: [number, number][] = [[x1, y1], ...along, [x2, y2]];
      return stops.slice(1).map(([x, y], i) => ({ x1: stops[i][0], y1: stops[i][1], x2: x, y2: y, mat }));
    }
  }
  if (Number.isInteger(x1) && Number.isInteger(y1) && Number.isInteger(x2) && Number.isInteger(y2)) {
    const g = gcd(dx, dy);
    const sx = dx / g;
    const sy = dy / g;
    const per = Math.floor(max / Math.hypot(sx, sy));
    if (per >= 1) {
      const out: DesignMember[] = [];
      let start = 0;
      for (let i = 1; i <= g; i++) {
        if (i === g || i - start === per || hasNode?.(x1 + sx * i, y1 + sy * i)) {
          out.push({ x1: x1 + sx * start, y1: y1 + sy * start, x2: x1 + sx * i, y2: y1 + sy * i, mat });
          start = i;
        }
      }
      return out;
    }
  }
  // One end is off the grid, or the grid has no step short enough in this direction.
  if (length <= max) return [{ x1, y1, x2, y2, mat }];
  // (Stone is among those that reach anywhere: a post stands on a joint of an arch, which is off the grid, and is cut into equal blocks.)
  if (!MATERIALS[mat].deck && !reachesAnywhere(MATERIALS[mat])) return null;
  let pieces = Math.ceil(length / max - 1e-9);
  // Two metres of ground per piece, as on the flat, wherever the slope leaves them short enough.
  const flat = Math.abs(dx) / 2;
  if (MATERIALS[mat].deck && Number.isInteger(flat) && flat >= pieces && length / flat <= max) pieces = flat;
  const out: DesignMember[] = [];
  for (let i = 0; i < pieces; i++) {
    const a = i / pieces;
    const b = (i + 1) / pieces;
    out.push({
      x1: i === 0 ? x1 : mm(x1 + dx * a),
      y1: i === 0 ? y1 : mm(y1 + dy * a),
      x2: i === pieces - 1 ? x2 : mm(x1 + dx * b),
      y2: i === pieces - 1 ? y2 : mm(y1 + dy * b),
      mat,
    });
  }
  return out;
}

/** Two members occupy the same slot when they join the same nodes and are both deck or both structure. */
export function sameSlot(a: DesignMember, b: DesignMember): boolean {
  if (MATERIALS[a.mat].deck !== MATERIALS[b.mat].deck) return false;
  return (
    (a.x1 === b.x1 && a.y1 === b.y1 && a.x2 === b.x2 && a.y2 === b.y2) ||
    (a.x1 === b.x2 && a.y1 === b.y2 && a.x2 === b.x1 && a.y2 === b.y1)
  );
}

/** Fluent helper to describe a bridge in code (reference solutions, tests). */
export class Blueprint {
  readonly members: DesignMember[] = [];
  readonly floats: Vec2[] = [];
  readonly weights: Counterweight[] = [];
  readonly hinges: Vec2[] = [];
  readonly locks: Vec2[] = [];
  private readonly nodes = new Set<string>();

  /** Declares joints that exist before anything is built (the level's anchors). */
  constructor(anchors: Vec2[] = []) {
    for (const a of anchors) this.nodes.add(a.x + ',' + a.y);
  }

  add(mat: MaterialId, x1: number, y1: number, x2: number, y2: number): this {
    const parts = splitLine(mat, x1, y1, x2, y2, (x, y) => this.nodes.has(x + ',' + y));
    if (!parts) throw new Error(`cannot build ${mat} from ${x1},${y1} to ${x2},${y2}`);
    for (const p of parts) {
      if (this.members.some((m) => sameSlot(m, p))) continue;
      this.members.push(p);
      this.nodes.add(p.x1 + ',' + p.y1);
      this.nodes.add(p.x2 + ',' + p.y2);
    }
    return this;
  }

  /** A chain of members through the given points. */
  path(mat: MaterialId, ...pts: [number, number][]): this {
    for (let i = 0; i + 1 < pts.length; i++) this.add(mat, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    return this;
  }

  road(x1: number, y1: number, x2: number, y2: number): this {
    return this.add('road', x1, y1, x2, y2);
  }

  wood(...pts: [number, number][]): this {
    return this.path('wood', ...pts);
  }

  steel(...pts: [number, number][]): this {
    return this.path('steel', ...pts);
  }

  cable(...pts: [number, number][]): this {
    return this.path('cable', ...pts);
  }

  float(x: number, y: number): this {
    this.floats.push({ x, y });
    return this;
  }

  /** A piston from one joint to another, which changes length by `stroke` metres when the bridge opens (negative: it shortens). */
  piston(x1: number, y1: number, x2: number, y2: number, stroke: number): this {
    const before = this.members.length;
    this.add('piston', x1, y1, x2, y2);
    if (this.members.length !== before + 1) throw new Error(`a piston runs from one joint to the next, with none on its way: ${x1},${y1} to ${x2},${y2}`);
    const piston = this.members[before];
    piston.stroke = clampStroke(memberLength(piston), stroke);
    return this;
  }

  /** A counterweight of `mass` kg hung on a joint. */
  weight(x: number, y: number, mass: number): this {
    this.weights.push({ x, y, mass: clampWeight(mass) });
    return this;
  }

  /** The deck folds freely at this joint. */
  hinge(x: number, y: number): this {
    this.hinges.push({ x, y });
    return this;
  }

  /** The bridge parts at this joint when it opens. */
  lock(x: number, y: number): this {
    this.locks.push({ x, y });
    return this;
  }

  /** Adds the mirror image of everything built so far about the vertical line x = axis. */
  mirror(axis: number): this {
    for (const m of this.members.slice()) {
      const p: DesignMember = { x1: 2 * axis - m.x1, y1: m.y1, x2: 2 * axis - m.x2, y2: m.y2, mat: m.mat };
      if (m.stroke !== undefined) p.stroke = m.stroke;
      if (this.members.some((q) => sameSlot(q, p))) continue;
      this.members.push(p);
      this.nodes.add(p.x1 + ',' + p.y1);
      this.nodes.add(p.x2 + ',' + p.y2);
    }
    for (const f of this.floats.slice()) {
      const x = 2 * axis - f.x;
      if (!this.floats.some((q) => q.x === x && q.y === f.y)) this.floats.push({ x, y: f.y });
    }
    for (const list of [this.weights, this.hinges, this.locks] as Vec2[][]) {
      for (const f of list.slice()) {
        const x = 2 * axis - f.x;
        if (!list.some((q) => q.x === x && q.y === f.y)) list.push({ ...f, x });
      }
    }
    return this;
  }

  build(): Design {
    const design: Design = { members: this.members.slice(), floats: this.floats.slice() };
    // A bridge that does not move says nothing of what it is not fitted with.
    if (this.weights.length) design.weights = this.weights.slice();
    if (this.hinges.length) design.hinges = this.hinges.slice();
    if (this.locks.length) design.locks = this.locks.slice();
    return design;
  }
}
