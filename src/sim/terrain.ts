import type { Vec2 } from './types';

/**
 * Static ground made of closed polygons. Edges are bucketed along x so that
 * queries only look at the few edges near the point of interest.
 */
export class Terrain {
  readonly polys: Vec2[][];
  readonly edgeCount: number;
  readonly ex1: Float64Array;
  readonly ey1: Float64Array;
  readonly ex2: Float64Array;
  readonly ey2: Float64Array;
  /** Outward unit normal of each edge. */
  readonly enx: Float64Array;
  readonly eny: Float64Array;
  readonly ePoly: Int32Array;

  /** Edge buckets: cell c lists cellItems[cellStart[c] .. cellStart[c + 1]). */
  readonly cellStart: Int32Array;
  readonly cellItems: Int32Array;
  private readonly cell = 1;
  private readonly x0: number;
  private readonly nCells: number;
  private readonly parity: Uint8Array;

  /** Result of the last `nearest` query. */
  nDist = 0;
  nX = 0;
  nY = 0;
  nEdge = -1;

  constructor(polys: Vec2[][]) {
    this.polys = polys.map((p) => (signedArea(p) < 0 ? p.slice().reverse() : p.slice()));
    let n = 0;
    for (const p of this.polys) n += p.length;
    this.edgeCount = n;
    this.ex1 = new Float64Array(n);
    this.ey1 = new Float64Array(n);
    this.ex2 = new Float64Array(n);
    this.ey2 = new Float64Array(n);
    this.enx = new Float64Array(n);
    this.eny = new Float64Array(n);
    this.ePoly = new Int32Array(n);
    this.parity = new Uint8Array(Math.max(1, this.polys.length));

    let e = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    this.polys.forEach((p, pi) => {
      for (let i = 0; i < p.length; i++) {
        const a = p[i];
        const b = p[(i + 1) % p.length];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        this.ex1[e] = a.x;
        this.ey1[e] = a.y;
        this.ex2[e] = b.x;
        this.ey2[e] = b.y;
        this.enx[e] = dy / len;
        this.eny[e] = -dx / len;
        this.ePoly[e] = pi;
        minX = Math.min(minX, a.x, b.x);
        maxX = Math.max(maxX, a.x, b.x);
        e++;
      }
    });
    if (!isFinite(minX)) {
      minX = 0;
      maxX = 1;
    }
    this.x0 = Math.floor(minX) - 1;
    this.nCells = Math.ceil(maxX) + 1 - this.x0;
    const counts = new Int32Array(this.nCells + 1);
    const span = (i: number): [number, number] => {
      const lo = Math.min(this.ex1[i], this.ex2[i]);
      const hi = Math.max(this.ex1[i], this.ex2[i]);
      return [this.cellOf(lo), this.cellOf(hi)];
    };
    for (let i = 0; i < n; i++) {
      const [c0, c1] = span(i);
      for (let c = c0; c <= c1; c++) counts[c + 1]++;
    }
    for (let c = 0; c < this.nCells; c++) counts[c + 1] += counts[c];
    this.cellStart = counts;
    this.cellItems = new Int32Array(counts[this.nCells]);
    const fill = new Int32Array(this.nCells);
    for (let i = 0; i < n; i++) {
      const [c0, c1] = span(i);
      for (let c = c0; c <= c1; c++) this.cellItems[counts[c] + fill[c]++] = i;
    }
  }

  /** Bucket index for abscissa x, clamped to the valid range. */
  cellOf(x: number): number {
    const c = Math.floor((x - this.x0) / this.cell);
    return c < 0 ? 0 : c >= this.nCells ? this.nCells - 1 : c;
  }

  /** Is the point strictly inside the ground? */
  inside(px: number, py: number): boolean {
    if (this.edgeCount === 0) return false;
    const c = Math.floor((px - this.x0) / this.cell);
    if (c < 0 || c >= this.nCells) return false;
    const parity = this.parity;
    parity.fill(0);
    const start = this.cellStart[c];
    const end = this.cellStart[c + 1];
    const items = this.cellItems;
    for (let k = start; k < end; k++) {
      const i = items[k];
      const x1 = this.ex1[i];
      const x2 = this.ex2[i];
      // Half-open rule so that a vertex shared by two edges counts once.
      if (x1 <= px === x2 <= px) continue;
      const y = this.ey1[i] + ((px - x1) / (x2 - x1)) * (this.ey2[i] - this.ey1[i]);
      if (y > py) parity[this.ePoly[i]] ^= 1;
    }
    for (let p = 0; p < parity.length; p++) if (parity[p]) return true;
    return false;
  }

  /**
   * Closest boundary point within `reach` of (px, py). Stores the result in
   * nDist / nX / nY / nEdge and returns false when nothing is in reach.
   */
  nearest(px: number, py: number, reach: number): boolean {
    let best = reach * reach;
    let found = -1;
    let bx = 0;
    let by = 0;
    const c0 = this.cellOf(px - reach);
    const c1 = this.cellOf(px + reach);
    const items = this.cellItems;
    for (let c = c0; c <= c1; c++) {
      const end = this.cellStart[c + 1];
      for (let k = this.cellStart[c]; k < end; k++) {
        const i = items[k];
        const ax = this.ex1[i];
        const ay = this.ey1[i];
        const dx = this.ex2[i] - ax;
        const dy = this.ey2[i] - ay;
        let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + t * dx;
        const cy = ay + t * dy;
        const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (d2 < best) {
          best = d2;
          found = i;
          bx = cx;
          by = cy;
        }
      }
    }
    if (found < 0) return false;
    this.nDist = Math.sqrt(best);
    this.nX = bx;
    this.nY = by;
    this.nEdge = found;
    return true;
  }

  /**
   * Height of the ground surface at abscissa x that is closest to the height y, or -Infinity:
   * which floor a vehicle stands on, where a road passes under a platform.
   */
  groundNear(x: number, y: number): number {
    let best = -Infinity;
    let gap = Infinity;
    for (let i = 0; i < this.edgeCount; i++) {
      const x1 = this.ex1[i];
      const x2 = this.ex2[i];
      // Only surfaces that face upwards: the underside of a platform is nobody's floor.
      if (x1 === x2 || this.eny[i] <= 0 || x < Math.min(x1, x2) || x > Math.max(x1, x2)) continue;
      const at = this.ey1[i] + ((x - x1) / (x2 - x1)) * (this.ey2[i] - this.ey1[i]);
      if (Math.abs(at - y) < gap) {
        gap = Math.abs(at - y);
        best = at;
      }
    }
    return best;
  }

  /** Height of the highest ground surface at abscissa x, or -Infinity. */
  groundY(x: number): number {
    let best = -Infinity;
    for (let i = 0; i < this.edgeCount; i++) {
      const x1 = this.ex1[i];
      const x2 = this.ex2[i];
      if (x1 === x2) {
        if (x1 === x) best = Math.max(best, this.ey1[i], this.ey2[i]);
        continue;
      }
      if (x < Math.min(x1, x2) || x > Math.max(x1, x2)) continue;
      const y = this.ey1[i] + ((x - x1) / (x2 - x1)) * (this.ey2[i] - this.ey1[i]);
      if (y > best) best = y;
    }
    return best;
  }
}

export function signedArea(p: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return a / 2;
}
