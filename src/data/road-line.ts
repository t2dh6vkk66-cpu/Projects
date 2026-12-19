/**
 * The line of a road for what runs fast on it.
 *
 * A road drawn from corner to corner is fine at 20 km/h. At 60, every corner is a blow: where the
 * slope changes at once, a vehicle is thrown up or squashed down, and the engine shows it (a tub
 * loses part of its speed in its springs, and leaves the ground over a crest). So the line is
 * given by its corners, as the course of any level is, and each corner is rounded: over so many
 * metres, centred on it, the slope goes evenly from that of one side to that of the other (an arc
 * of parabola, which is how roads are drawn). Away from its corners the road is exactly on the
 * straight lines between them: an anchor placed there is on the road.
 */

/** A corner of the line: where it is, and over how many metres the road turns there (0: a sharp corner). */
export type Corner = [x: number, y: number, round?: number];

const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** Height of the rounded line at an abscissa. */
export function lineHeight(corners: readonly Corner[], x: number): number {
  const n = corners.length;
  if (x <= corners[0][0]) return corners[0][1];
  if (x >= corners[n - 1][0]) return corners[n - 1][1];
  let i = 1;
  while (corners[i][0] < x) i++;
  // Between corner i - 1 and corner i; the rounding of either may reach here.
  const [x1, y1] = corners[i - 1];
  const [x2, y2] = corners[i];
  const slope = (y2 - y1) / (x2 - x1);
  const straight = y1 + slope * (x - x1);
  // What the arc of a corner adds to the straight lines it joins: nothing half its length away, the most at the corner itself.
  const near = (k: number): number => {
    const round = corners[k][2] ?? 0;
    if (round <= 0 || k === 0 || k === n - 1) return 0;
    const [xc, yc] = corners[k];
    const left = round / 2 - Math.abs(x - xc);
    if (left <= 0) return 0;
    const before = (yc - corners[k - 1][1]) / (xc - corners[k - 1][0]);
    const after = (corners[k + 1][1] - yc) / (corners[k + 1][0] - xc);
    return ((after - before) * left * left) / (2 * round);
  };
  return straight + near(i - 1) + near(i);
}

/**
 * The line through its corners, rounded, as points from left to right: one at every `step` metres
 * counted from the first corner, and one at each sharp corner. Heights are given to the millimetre.
 */
export function roadLine(corners: readonly Corner[], step = 1): [number, number][] {
  const n = corners.length;
  for (let k = 1; k < n; k++) {
    const room = corners[k][0] - corners[k - 1][0];
    if (room <= 0) throw new Error(`corners of a road go from left to right: ${corners[k - 1][0]} then ${corners[k][0]}`);
    const taken = ((k > 1 ? corners[k - 1][2] ?? 0 : 0) + (k < n - 1 ? corners[k][2] ?? 0 : 0)) / 2;
    if (taken > room + 1e-9) throw new Error(`no room to round the corners at ${corners[k - 1][0]} and ${corners[k][0]}`);
  }
  const first = corners[0][0];
  const last = corners[n - 1][0];
  const xs = new Set<number>();
  for (let x = first; x < last + 1e-9; x += step) xs.add(mm(x));
  xs.add(last);
  for (const [x, , round] of corners) if (!round) xs.add(x);
  return [...xs].sort((a, b) => a - b).map((x) => [x, mm(lineHeight(corners, x))]);
}

/**
 * One corner of a road drawn by hand, rounded: the points of its arc, from where the road leaves the
 * straight line that comes from `before` to where it joins the one that goes to `after`, `round`
 * metres further. They take the place of the corner in the list of points of a course or of a
 * ground; the rest of the list stays as it is written. `before` and `after` are the corners on
 * either side, and must lie at least half of `round` away.
 */
export function roundedCorner(before: readonly [number, number], corner: readonly [number, number], after: readonly [number, number], round: number, step = 1): [number, number][] {
  const [x] = corner;
  if (x - before[0] < round / 2 - 1e-9 || after[0] - x < round / 2 - 1e-9) throw new Error(`no room to round the corner at ${x} over ${round} m`);
  const corners: Corner[] = [
    [before[0], before[1]],
    [x, corner[1], round],
    [after[0], after[1]],
  ];
  const out: [number, number][] = [];
  for (let at = x - round / 2; at < x + round / 2 + 1e-9; at += step) out.push([mm(at), mm(lineHeight(corners, at))]);
  return out;
}

/** A gap in the ground under the road: between two abscissas of the line, the bed from the foot of one wall to the foot of the other. */
export interface Gap {
  from: number;
  to: number;
  /** The bed, from left to right, between the two edges (which stay where the line puts them). */
  bed: [number, number][];
}

/**
 * The ground under a line: the line itself, with each gap cut out of it. The points of the line
 * that lie inside a gap are replaced by its bed.
 */
export function groundUnder(line: readonly (readonly [number, number])[], gaps: readonly Gap[]): [number, number][] {
  const out: [number, number][] = [];
  let g = 0;
  const sorted = [...gaps].sort((a, b) => a.from - b.from);
  for (const [x, y] of line) {
    while (g < sorted.length && x > sorted[g].to + 1e-9) g++;
    const gap = sorted[g];
    if (!gap || x < gap.from - 1e-9) {
      out.push([x, y]);
      continue;
    }
    if (Math.abs(x - gap.from) < 1e-9) {
      out.push([x, y], ...gap.bed);
    } else if (Math.abs(x - gap.to) < 1e-9) out.push([x, y]);
  }
  return out;
}
