import type { Blueprint } from '../sim/design';
import type { MaterialId } from '../sim/materials';

/** What a truss under a deck is made of: each V by its rank from the near end, and the chord that joins their points. */
export interface TrussMaterials {
  /** Material of the k-th V of n, counted from the start of the deck. */
  web: (k: number, n: number) => MaterialId;
  chord: MaterialId;
  /** How far under the road the points of the V's hang, m. 2 by default. */
  depth?: number;
}

/** The point of the k-th V under a deck that runs from (x1, y1) to (x2, y2): on the grid, about `depth` under the road. */
export function trussPoint(x1: number, y1: number, x2: number, y2: number, k: number, depth = 2): [number, number] {
  const x = x1 + 2 * k + 1;
  const road = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  // Half-way cases go down: a deeper truss rather than a shallower one.
  return [x, Math.ceil(road - depth - 0.5)];
}

/**
 * A deck from one anchor to another, level or sloping, and a truss under it: a V under each piece
 * of deck, and a chord from point to point. The deck is cut every two metres along; the points of
 * the V's stay on the grid, so the chord follows a sloping road in steps and the truss keeps
 * about the same depth all the way. What holds the truss up at its ends and in between (struts
 * from the anchors of the site) is for the caller to add.
 */
export function deckOnTruss(b: Blueprint, x1: number, y1: number, x2: number, y2: number, mat: TrussMaterials): void {
  const n = (x2 - x1) / 2;
  if (!Number.isInteger(n) || n < 1) throw new Error(`a deck on a truss runs left to right over an even number of metres, not from ${x1} to ${x2}`);
  b.road(x1, y1, x2, y2);
  const deck = (k: number): [number, number] => [x1 + 2 * k, Math.round((y1 + ((y2 - y1) * k) / n) * 1000) / 1000];
  const point = (k: number) => trussPoint(x1, y1, x2, y2, k, mat.depth);
  for (let k = 0; k < n; k++) {
    const web = mat.web(k, n);
    b.add(web, ...deck(k), ...point(k)).add(web, ...point(k), ...deck(k + 1));
  }
  for (let k = 0; k + 1 < n; k++) b.add(mat.chord, ...point(k), ...point(k + 1));
}
