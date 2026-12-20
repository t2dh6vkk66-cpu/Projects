/**
 * The Série tool: a stroke that runs along a deck repeats itself at every joint of the stretch it
 * covers, so that a long bridge is not laid bar by bar.
 *
 *   - Beside the deck, under it or over it: a V for each piece of deck and a chord from point to
 *     point (a truss). The chord's joints stay on the grid, and keep the depth of the finger.
 *   - From a joint of the deck, along the deck itself: a straight piece from every joint of the
 *     stretch to the joint that stands right over or under it (hangers up to a cable, posts
 *     between two decks). Where the joint the stroke starts from already hangs by a cable that
 *     leans, every joint is hung the same way: the player shows one tie, and the row repeats it
 *     (the net of an arch).
 *   - From a joint that is not on the deck, to the deck and along it: a piece from that joint to
 *     every joint of the stretch (the stays of a mast, the struts of a pier); or, where that joint
 *     already holds a stay further back, to the joints at the spacing between that stay and the
 *     place where the stroke reaches the deck.
 *
 * Every piece is planned by the editor as if it had been drawn alone: what a stroke of the tool
 * lays is exactly what as many strokes of the finger would have laid. Any other stroke is left to
 * the ordinary tool.
 */
import { memberCost, sameSlot, splitLine } from '../sim/design';
import { MATERIALS, type MaterialId } from '../sim/materials';
import type { DesignMember, Vec2 } from '../sim/types';
import type { EditorModel, Plan } from './editor';

export type SeriesKind = 'truss' | 'posts' | 'fan';

/** Which repetitions the tool may lay: a site offers those whose lesson the player has passed. */
export interface SeriesAllow {
  truss: boolean;
  posts: boolean;
  fan: boolean;
}

export const EVERY_SERIES: SeriesAllow = { truss: true, posts: true, fan: true };

/**
 * How the finger is read. `reach`: how far it catches a joint, m. `waver`: how far it strays from
 * the line it follows without meaning to, m (a dozen points of the screen): seen from far, the
 * lines the tool tells apart must be further apart than that.
 */
export interface Touch {
  reach: number;
  waver: number;
}

export const STEADY: Touch = { reach: 0.7, waver: 0 };

/** What a stroke of the tool would build. It is a plan like any other, and is committed like one. */
export interface SeriesPlan extends Plan {
  series: SeriesKind;
  /** How many times the stroke repeats: V's, posts or stays. */
  count: number;
  /** The pieces that stopped the series short of the finger: shown, but not built. */
  blocked?: DesignMember[];
  /** The series stops short of the finger: a piece further on cannot be built, or the truss is as deep as its material allows. */
  leashed: boolean;
}

/** What the tool remembers of a stroke from one move of the finger to the next. */
export interface SeriesMemory {
  /** The joint where a stroke that began away from the deck came onto it. */
  entry: Vec2 | null;
  /** The finger has left the line of the deck for one of its sides: a truss, until it comes back. */
  beside: boolean;
  /** The depth the truss was last given, m: it changes when the finger has clearly moved, not when it wavers. */
  depth: number;
  /** The depths that give the chord as it was last laid, m, and the side of the deck it was on: while the finger keeps to them, or nearly, the chord stays. */
  band: [number, number] | null;
  side: number;
  /** What was last planned, and from what: the same shape is not planned twice. */
  signature: string;
  plan: SeriesPlan | null;
  mirror: Plan | null;
}

export function seriesMemory(): SeriesMemory {
  return { entry: null, beside: false, depth: NaN, band: null, side: 0, signature: '', plan: null, mirror: null };
}

/** The finger is on a deck when it is closer to it than the first, and beside it when it is further than the second, m. */
const ON_DECK = 0.5;
const OFF_DECK = 0.75;
/** A stroke that came onto a deck stays on it while the finger is no further from it than this, m. */
const STAY_ON = 1;
/** A chord that starts beside a deck is drawn by a finger that keeps this close to its line, m. */
const ON_CHORD = 1;
/** A truss is never shallower than this, m. */
const MIN_DEPTH = 1;
/**
 * A chord keeps its place while the finger is no further than this beyond the depths that give
 * it, m; less where those depths are close together (a sloping deck has several chords to the metre).
 */
const DEPTH_SLACK = 0.3;
const DEPTH_SLACK_SHARE = 0.4;
/** A chord reaches a joint that is no further than this from its last point, across and up or down, m. */
const END_ACROSS = 2.5;
const END_UP = 1.5;

type Line = [number, number, number, number];

/** One repetition of a series: the lines it is made of, and where the series stands once it is laid. */
interface Unit {
  lines: Line[];
  end: Vec2;
}

interface Shape {
  kind: SeriesKind;
  units: Unit[];
  /** The truss is shallower than the finger asks: its bars reach no further. */
  shallow?: boolean;
  /** The chord of the truss goes on to the image of its last point in the mirror: it counts on that image being laid. */
  acrossAxis?: boolean;
  /** The depths of the finger that would all give this chord, m. */
  band?: [number, number];
}

const key = (x: number, y: number): string => x + ',' + y;
const same = (a: Vec2, b: Vec2): boolean => a.x === b.x && a.y === b.y;

/**
 * Can a stroke of a material be laid from one point to another? The tool has no idea of its own
 * of how far a material goes: it asks the rule by which the game cuts a stroke into pieces. A bar
 * goes as far as its longest piece, or further from grid point to grid point, in several; a
 * material that is cut wherever it is drawn (a course of stone, a cable of any length) goes as far
 * as it is asked.
 */
function reaches(editor: EditorModel, mat: MaterialId, x1: number, y1: number, x2: number, y2: number): boolean {
  return splitLine(mat, x1, y1, x2, y2, (x, y) => editor.hasNode(x, y)) !== null;
}

/** The decks of a bridge: the joints they run through, and each run from left to right. */
class Decks {
  private readonly at = new Map<string, DesignMember[]>();
  private readonly pieces: DesignMember[];

  constructor(members: DesignMember[]) {
    this.pieces = members.filter((m) => MATERIALS[m.mat].deck);
    for (const m of this.pieces) {
      for (const k of [key(m.x1, m.y1), key(m.x2, m.y2)]) {
        const list = this.at.get(k);
        if (list) list.push(m);
        else this.at.set(k, [m]);
      }
    }
  }

  has(x: number, y: number): boolean {
    return this.at.has(key(x, y));
  }

  /** The joint a deck goes on to from `cur`, to the right (1) or to the left (-1): the straightest way where it forks. */
  private next(cur: Vec2, dir: 1 | -1, prev: Vec2 | null): Vec2 | null {
    const slope = prev ? (cur.y - prev.y) / (cur.x - prev.x) : 0;
    let best: Vec2 | null = null;
    let bend = Infinity;
    for (const m of this.at.get(key(cur.x, cur.y)) ?? []) {
      const other = m.x1 === cur.x && m.y1 === cur.y ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 };
      if ((other.x - cur.x) * dir < 1e-6) continue;
      const b = Math.abs((other.y - cur.y) / (other.x - cur.x) - slope);
      if (b < bend) {
        bend = b;
        best = other;
      }
    }
    return best;
  }

  /** The joints of the deck that runs through a joint, from left to right. */
  chain(through: Vec2): Vec2[] {
    const out: Vec2[] = [through];
    for (const dir of [1, -1] as const) {
      let prev: Vec2 | null = null;
      let cur = through;
      for (;;) {
        const next = this.next(cur, dir, prev);
        if (!next) break;
        if (dir > 0) out.push(next);
        else out.unshift(next);
        prev = cur;
        cur = next;
      }
    }
    return out;
  }

  /** How far a point is from the nearest piece of deck, m. */
  distance(x: number, y: number): number {
    let best = Infinity;
    for (const m of this.pieces) {
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      let t = ((x - m.x1) * dx + (y - m.y1) * dy) / (dx * dx + dy * dy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      best = Math.min(best, Math.hypot(x - m.x1 - t * dx, y - m.y1 - t * dy));
    }
    return best;
  }

  /** The deck that passes right over or under a point, the nearest in height: a joint of it, and its height there. */
  over(x: number, y: number): { joint: Vec2; y: number } | null {
    let found: { joint: Vec2; y: number } | null = null;
    for (const m of this.pieces) {
      if (x < Math.min(m.x1, m.x2) - 1e-9 || x > Math.max(m.x1, m.x2) + 1e-9 || m.x1 === m.x2) continue;
      const h = m.y1 + ((m.y2 - m.y1) * (x - m.x1)) / (m.x2 - m.x1);
      if (!found || Math.abs(h - y) < Math.abs(found.y - y)) found = { joint: { x: m.x1, y: m.y1 }, y: h };
    }
    return found;
  }
}

/** Height of a deck at an abscissa; beyond its ends, the height of its last joint. */
function heightAt(chain: Vec2[], x: number): number {
  if (x <= chain[0].x) return chain[0].y;
  for (let i = 0; i + 1 < chain.length; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  }
  return chain[chain.length - 1].y;
}

/** The joint of a deck nearest to an abscissa. */
function nearestJoint(chain: Vec2[], x: number): number {
  let best = 0;
  for (let i = 1; i < chain.length; i++) if (Math.abs(chain[i].x - x) < Math.abs(chain[best].x - x)) best = i;
  return best;
}

/** The joints of a deck from one of them to another, in that order. */
function stretch(chain: Vec2[], from: number, to: number): Vec2[] {
  const out: Vec2[] = [];
  const step = to >= from ? 1 : -1;
  for (let i = from; i !== to + step; i += step) out.push(chain[i]);
  return out;
}

/**
 * The grid height of the point of a V, `depth` under the road (side -1) or over it (side 1).
 * Half-way cases go away from the road, a deeper truss rather than a shallower one: the rule of
 * `trussPoint`, which the reference bridges are built with. Heights read off a sloping deck are
 * only good to the millimetre; a half-way case is one to within two.
 */
function pointHeight(road: number, depth: number, side: 1 | -1): number {
  const q = side < 0 ? road - depth - 0.5 : road + depth + 0.5;
  const whole = Math.round(q);
  if (Math.abs(q - whole) < 2e-3) return whole;
  return side < 0 ? Math.ceil(q) : Math.floor(q);
}

/**
 * A truss along a deck: for each piece of deck ahead of the start, as far as the finger, a point
 * on the grid beside the middle of the piece, a bar from each end of the piece to the point, and a
 * chord from the point before. A start that is not on the deck is the first joint of the chord;
 * a joint under the finger at the end, its last. Where the truss stops one piece short of a joint
 * that stands where its next point would, a truss laid earlier ends there: the chord goes on to
 * it, unless something joins them already. So it does to the image of its own last point about
 * `axis`, when the mirror is on and the two halves of a truss meet there.
 */
function trussShape(editor: EditorModel, decks: Decks, chain: Vec2[], from: Vec2, side: 1 | -1, depth: number, fx: number, snap: Vec2 | null, mat: MaterialId, axis?: number): Shape | null {
  const dir = fx >= from.x ? 1 : -1;
  const onDeck = decks.has(from.x, from.y);
  const order = dir > 0 ? chain : chain.slice().reverse();
  const start = onDeck ? order.findIndex((j) => same(j, from)) : 0;
  if (start < 0) return null;
  /** The point of the V of the piece of deck from the i-th joint to the next, at a given depth. */
  const pointOf = (i: number, deep: number): Vec2 => {
    const a = order[i];
    const b = order[i + 1];
    const px = Math.round((a.x + b.x) / 2);
    return { x: px, y: pointHeight(a.y + ((b.y - a.y) * (px - a.x)) / (b.x - a.x), deep, side) };
  };
  let acrossAxis = false;
  /**
   * The point of a truss next to the one this stroke lays at `p`, and not yet joined to it: one
   * that is already there, or the image of `p` itself in the mirror.
   */
  const neighbour = (i: number, deep: number, p: Vec2): Vec2 | null => {
    if (i < 0 || i + 1 >= order.length) return null;
    const q = pointOf(i, deep);
    if (same(q, p) || decks.has(q.x, q.y)) return null;
    const image = axis !== undefined && q.x === 2 * axis - p.x && q.y === p.y;
    if (!image && !editor.hasNode(q.x, q.y)) return null;
    const link: DesignMember = { x1: q.x, y1: q.y, x2: p.x, y2: p.y, mat };
    if ([...(editor.level.preset ?? []), ...editor.members].some((m) => sameSlot(m, link))) return null;
    if (image && !editor.hasNode(q.x, q.y)) acrossAxis = true;
    return q;
  };
  const build = (deep: number): Unit[] | null => {
    const units: Unit[] = [];
    let last: Vec2 | null = onDeck ? null : from;
    let reached = start - 1;
    for (let i = start; i + 1 < order.length; i++) {
      const a = order[i];
      const b = order[i + 1];
      const p = pointOf(i, deep);
      const px = p.x;
      // Behind a start that is beside the deck: not this stroke's.
      if (!onDeck && (px - from.x) * dir < 0) continue;
      if ((fx - px) * dir < -0.5) break;
      reached = i;
      const lines: Line[] = [];
      if (units.length === 0 && onDeck) {
        const before = neighbour(i - 1, deep, p);
        if (before) lines.push([before.x, before.y, p.x, p.y]);
      }
      if (last && !same(last, p)) {
        // The chord leaves a joint that is at its height, or nearly: anything else is not a chord.
        if (units.length === 0 && (Math.abs(p.y - last.y) > 1 || Math.abs(p.x - last.x) > 2)) return null;
        lines.push([last.x, last.y, p.x, p.y]);
      }
      lines.push([a.x, a.y, p.x, p.y], [p.x, p.y, b.x, b.y]);
      units.push({ lines, end: p });
      last = p;
    }
    if (last && units.length) {
      const after = neighbour(reached + 1, deep, last);
      if (after) units.push({ lines: [[last.x, last.y, after.x, after.y]], end: last });
    }
    return units;
  };
  let units = build(depth);
  if (!units || units.length === 0) return null;
  const fits = (list: Unit[]): boolean => list[0].lines.every(([x1, y1, x2, y2]) => reaches(editor, mat, x1, y1, x2, y2));
  let shallow = false;
  if (!fits(units)) {
    // A chord that starts where it does has the depth it has: if its bars cannot reach the deck, it is not a truss.
    if (!onDeck) return null;
    // Deeper than the bars of the first V can reach: as deep as they do.
    for (let deep = depth - 0.5; deep >= MIN_DEPTH; deep -= 0.5) {
      acrossAxis = false;
      const again = build(deep);
      if (!again || again.length === 0) break;
      units = again;
      shallow = true;
      if (fits(units)) break;
    }
  }
  const end = units[units.length - 1].end;
  if (snap && !decks.has(snap.x, snap.y) && !same(snap, end) && !same(snap, from)) {
    const across = (snap.x - end.x) * dir;
    const joined = units[units.length - 1].lines.some(([, , x2, y2]) => x2 === snap.x && y2 === snap.y);
    if (!joined && across > -1e-9 && across <= END_ACROSS && Math.abs(snap.y - end.y) <= END_UP) units.push({ lines: [[end.x, end.y, snap.x, snap.y]], end: snap });
  }
  // The depths that give these very points: each is within half a metre of the depth asked (see `pointHeight`).
  let low = -Infinity;
  let high = Infinity;
  for (let i = start; i + 1 < order.length && !shallow; i++) {
    const p = pointOf(i, depth);
    if (!onDeck && (p.x - from.x) * dir < 0) continue;
    if ((fx - p.x) * dir < -0.5) break;
    const [a, b] = [order[i], order[i + 1]];
    const deep = Math.abs(a.y + ((b.y - a.y) * (p.x - a.x)) / (b.x - a.x) - p.y);
    low = Math.max(low, deep - 0.5);
    high = Math.min(high, deep + 0.5);
  }
  return { kind: 'truss', units, shallow, acrossAxis, band: low < high ? [low, high] : undefined };
}

/**
 * How far apart the stays of a fan are, in joints of the deck. A fan goes on at the spacing the
 * player has shown: that between the joint where the stroke reaches the deck and the nearest joint
 * behind it, away from where the finger goes, that the same point already holds. A stay laid by
 * hand to every third joint, and the fan that lands three joints further on lays every third.
 * With no stay behind it, or one on the very next joint, every joint. A stay ahead says nothing:
 * the finger is on its way to it.
 */
function fanStep(editor: EditorModel, chain: Vec2[], from: Vec2, joints: Vec2[], mat: MaterialId): number {
  if (joints.length < 2) return 1;
  const entry = chain.findIndex((j) => same(j, joints[0]));
  const back = chain.findIndex((j) => same(j, joints[1])) > entry ? -1 : 1;
  for (let k = 1; chain[entry + back * k]; k++) {
    if (joinedStraight(editor, from, chain[entry + back * k], mat)) return k;
  }
  return 1;
}

/**
 * A piece from one joint to the joints of a stretch of deck: every one of them, or those at the
 * spacing the player has shown (see `fanStep`). Nothing between two anchors, which would hold
 * nothing; nothing down the mast the fan starts from, whose foot is a joint of the deck like the
 * others.
 */
function fanShape(editor: EditorModel, chain: Vec2[], from: Vec2, joints: Vec2[], mat: MaterialId): Shape | null {
  const fixed = editor.isAnchor(from.x, from.y);
  const step = fanStep(editor, chain, from, joints, mat);
  const units: Unit[] = [];
  joints.forEach((j, n) => {
    if (n % step !== 0) return;
    if (same(j, from) || (fixed && editor.isAnchor(j.x, j.y))) return;
    if (j.x === from.x && joinedUpright(editor, from, j)) return;
    units.push({ lines: [[from.x, from.y, j.x, j.y]], end: j });
  });
  return units.length ? { kind: 'fan', units } : null;
}

/**
 * A straight piece from every joint of a stretch of deck to the joint right over it or right under
 * it, where the material can be laid that far (see `reaches`). `side` says which when the stroke
 * has shown it (it came down from a cable); otherwise the side where more joints have one, and the
 * finger's on a tie.
 */
function postsShape(editor: EditorModel, joints: Vec2[], mat: MaterialId, side: 1 | -1 | 0, lean: number): Shape | null {
  const columns = new Map<number, number[]>();
  for (const n of editor.nodes()) {
    const ys = columns.get(n.x);
    if (ys) ys.push(n.y);
    else columns.set(n.x, [n.y]);
  }
  const partner = (j: Vec2, way: 1 | -1): Vec2 | null => {
    let best: number | null = null;
    for (const y of columns.get(j.x) ?? []) {
      const rise = (y - j.y) * way;
      if (rise < 1e-6) continue;
      if (best === null || rise < (best - j.y) * way) best = y;
    }
    // Two anchors hold each other already; and a joint the material cannot be laid to is out of reach.
    if (best === null || (editor.isAnchor(j.x, j.y) && editor.isAnchor(j.x, best)) || !reaches(editor, mat, j.x, j.y, j.x, best)) return null;
    return { x: j.x, y: best };
  };
  const up = joints.map((j) => partner(j, 1));
  const down = joints.map((j) => partner(j, -1));
  const count = (list: (Vec2 | null)[]): number => list.filter(Boolean).length;
  const way = side !== 0 ? side : count(up) !== count(down) ? (count(up) > count(down) ? 1 : -1) : lean < 0 ? -1 : 1;
  const chosen = way > 0 ? up : down;
  const units: Unit[] = [];
  joints.forEach((j, i) => {
    const p = chosen[i];
    if (p) units.push({ lines: [[j.x, j.y, p.x, p.y]], end: j });
  });
  return units.length ? { kind: 'posts', units } : null;
}

/**
 * The ties a joint of a deck already hangs by: pieces of the material in hand, which can only pull,
 * from that joint to a joint that is not of its deck. How each one leans: so far across, so far up.
 */
function tiesAt(editor: EditorModel, chain: Vec2[], at: Vec2, mat: MaterialId): { dx: number; dy: number }[] {
  if (!MATERIALS[mat].tensionOnly) return [];
  const own = new Set(chain.map((j) => key(j.x, j.y)));
  const out: { dx: number; dy: number }[] = [];
  for (const m of editor.membersAt(at.x, at.y)) {
    if (m.mat !== mat) continue;
    const far = m.x1 === at.x && m.y1 === at.y ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 };
    if (!own.has(key(far.x, far.y))) out.push({ dx: far.x - at.x, dy: far.y - at.y });
  }
  return out;
}

/**
 * The same ties from every joint of a stretch of deck as the first of them already has: each
 * joint to the joint that stands as far across, on the same side of the deck; of several, the one
 * nearest the height the first tie reaches. A joint with none gets nothing, nor does one whose tie
 * the material cannot be laid along (see `reaches`). Null unless the ties are repeated somewhere:
 * a joint that hangs from the top of a mast shows nothing to follow.
 */
function tiesShape(editor: EditorModel, chain: Vec2[], joints: Vec2[], mat: MaterialId, ties: { dx: number; dy: number }[]): Shape | null {
  const own = new Set(chain.map((j) => key(j.x, j.y)));
  const columns = new Map<number, number[]>();
  for (const n of editor.nodes()) {
    if (own.has(key(n.x, n.y))) continue;
    const ys = columns.get(n.x);
    if (ys) ys.push(n.y);
    else columns.set(n.x, [n.y]);
  }
  const units: Unit[] = [];
  let repeated = false;
  joints.forEach((j, i) => {
    const lines: Line[] = [];
    for (const tie of ties) {
      const x = j.x + tie.dx;
      const road = heightAt(chain, x);
      const side = tie.dy >= 0 ? 1 : -1;
      let best: number | null = null;
      for (const y of columns.get(x) ?? []) {
        if ((y - road) * side < 1e-6 || !reaches(editor, mat, j.x, j.y, x, y)) continue;
        if (best === null || Math.abs(y - j.y - tie.dy) < Math.abs(best - j.y - tie.dy)) best = y;
      }
      if (best === null || (editor.isAnchor(j.x, j.y) && editor.isAnchor(x, best))) continue;
      lines.push([j.x, j.y, x, best]);
    }
    if (lines.length === 0) return;
    if (i > 0) repeated = true;
    units.push({ lines, end: j });
  });
  return repeated ? { kind: 'posts', units } : null;
}

/**
 * Are two joints already joined by pieces of a material that run straight from one to the other:
 * a stay of it, in one piece or in several? To two millimetres, as a long cable is cut. A mast
 * of steel is no stay of cable.
 */
function joinedStraight(editor: EditorModel, a: Vec2, b: Vec2, mat: MaterialId): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const far = Math.hypot(dx, dy);
  if (far === 0) return false;
  /** How far along the line from a to b a point is, if it is on it. */
  const along = (x: number, y: number): number | null => {
    if (Math.abs((x - a.x) * dy - (y - a.y) * dx) / far > 2e-3) return null;
    const t = ((x - a.x) * dx + (y - a.y) * dy) / far;
    return t < -1e-6 || t > far + 1e-6 ? null : t;
  };
  let covered = 0;
  for (const m of [...(editor.level.preset ?? []), ...editor.members]) {
    if (m.mat !== mat) continue;
    const t1 = along(m.x1, m.y1);
    const t2 = along(m.x2, m.y2);
    if (t1 !== null && t2 !== null) covered += Math.abs(t2 - t1);
  }
  return covered >= far - 1e-3;
}

/** Are two joints one above the other already joined by pieces that run straight from one to the other? */
function joinedUpright(editor: EditorModel, a: Vec2, b: Vec2): boolean {
  const low = Math.min(a.y, b.y);
  const high = Math.max(a.y, b.y);
  let covered = 0;
  for (const m of [...(editor.level.preset ?? []), ...editor.members]) {
    if (m.x1 !== a.x || m.x2 !== a.x) continue;
    if (Math.min(m.y1, m.y2) < low - 1e-9 || Math.max(m.y1, m.y2) > high + 1e-9) continue;
    covered += Math.abs(m.y2 - m.y1);
  }
  return covered >= high - low - 1e-6;
}

const slotOf = (m: DesignMember): string => {
  const forward = m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2);
  return (forward ? `${m.x1},${m.y1},${m.x2},${m.y2}` : `${m.x2},${m.y2},${m.x1},${m.y1}`) + (MATERIALS[m.mat].deck ? 'd' : 's');
};

/**
 * What a set of new pieces adds to the cost of the bridge, and their length: a piece that takes
 * the place of another is paid less what the other cost.
 */
function priceOf(editor: EditorModel, parts: DesignMember[]): { cost: number; length: number } {
  let cost = 0;
  let length = 0;
  for (const p of parts) {
    const old = editor.members.find((q) => sameSlot(q, p));
    cost += memberCost(p) - (old ? memberCost(old) : 0);
    length += Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
  }
  return { cost, length };
}

/**
 * Do the pieces the editor lays for a stroke lie along the straight line from one end of the
 * stroke to the other? To two millimetres: a long cable cut off the grid has its joints on the
 * line to the millimetre, no closer; what a material bends is off it by decimetres.
 */
function straight(parts: DesignMember[], [x1, y1, x2, y2]: Line): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const off = (x: number, y: number): number => Math.abs((x - x1) * dy - (y - y1) * dx) / Math.hypot(dx, dy);
  return parts.every((p) => off(p.x1, p.y1) < 2e-3 && off(p.x2, p.y2) < 2e-3);
}

/**
 * What a whole stroke asks of a site that rations its material, from the line the site refused
 * onwards: every piece the editor would cut, and the site's words for the lot. Each line is judged
 * along with all that comes before it, so that the refusal of the last one says how much the
 * whole stroke needs, not how much the first piece too many would have needed. `laid` is what
 * the stroke lays before that line; `spare` says which lines the series leaves out anyway.
 */
function askAll(editor: EditorModel, mat: MaterialId, lines: Line[], laid: DesignMember[], first: Plan, spare: (parts: DesignMember[]) => boolean): { asked: DesignMember[]; said: Plan } {
  const asked = [...laid];
  const slots = new Set(asked.map(slotOf));
  let said = first;
  for (const [x1, y1, x2, y2] of lines) {
    const one = editor.plan(mat, x1, y1, x2, y2, asked);
    if ((!one.ok && one.issue !== 'limit') || spare(one.parts)) continue;
    if (!one.ok) said = one;
    for (const p of one.parts) {
      const slot = slotOf(p);
      // What is already there in this material is no part of what is asked.
      if (slots.has(slot) || editor.members.some((q) => q.mat === p.mat && sameSlot(q, p))) continue;
      slots.add(slot);
      asked.push(p);
    }
  }
  return { asked, said };
}

/**
 * Plans the units of a series one after the other, each line as a stroke of its own. The series
 * goes as far as it can: a unit that cannot be built (too long, in the rock, in a zone to keep
 * clear) stops it there, and is kept aside to be shown.
 *
 * A material the site rations is another matter: if the whole stroke does not fit in what is left,
 * none of it is laid. Which joints go without is the puzzle of such a site, and the player's to
 * solve: the tool does not choose them by laying what fits. The answer is the site's refusal, with
 * its words for what the whole stroke asks, and the whole stroke to show; a finger that comes back
 * along the deck finds the stretch that fits.
 *
 * Null for a material that gives its strokes a shape of its own (a cable that hangs, an arch that
 * takes its curve), or that takes away what it is pulled from to lay it anew: a series is made of
 * straight pieces that add to the bridge, and such a material is drawn by hand.
 *
 * A row of cables never takes the place of a bar: hangers swept along a deck leave the mast that
 * stands on it alone. (A truss laid over another of a different material does replace it: that is
 * how a truss is strengthened.) Null too when that was all the stroke had to lay.
 */
function lay(editor: EditorModel, mat: MaterialId, shape: Shape, from: Vec2): SeriesPlan | null {
  // Only a site that rations the material in hand needs each line judged along with the rest of the stroke:
  // elsewhere a line is planned alone, which keeps a stroke of a hundred metres quick to plan.
  const counted = !!editor.level.limits?.[mat];
  const parts: DesignMember[] = [];
  const taken = new Set<string>();
  let end = from;
  let count = 0;
  let spared = 0;
  let refused: { plan: Plan; line: Line } | null = null;
  const pulls = MATERIALS[mat].tensionOnly && shape.kind !== 'truss';
  const isBar = (p: DesignMember): boolean => editor.members.some((q) => sameSlot(q, p) && !MATERIALS[q.mat].tensionOnly);
  const spare = (list: DesignMember[]): boolean => pulls && list.some(isBar);
  for (let u = 0; u < shape.units.length; u++) {
    const unit = shape.units[u];
    const fresh: DesignMember[] = [];
    const slots: string[] = [];
    for (let l = 0; l < unit.lines.length; l++) {
      const line = unit.lines[l];
      const one = editor.plan(mat, line[0], line[1], line[2], line[3], counted ? [...parts, ...fresh] : []);
      if (!straight(one.parts, line) || one.drops?.length) return null;
      if ((one.ok || one.issue === 'limit') && spare(one.parts)) {
        spared++;
        continue;
      }
      if (!one.ok) {
        // Already there: nothing to lay, and nothing in the way.
        if (one.issue === 'exists' || one.issue === undefined) continue;
        if (one.issue === 'limit') {
          const rest = [...unit.lines.slice(l), ...shape.units.slice(u + 1).flatMap((next) => next.lines)];
          const { asked, said } = askAll(editor, mat, rest, [...parts, ...fresh], one, spare);
          const last = shape.units[shape.units.length - 1].end;
          return { ...said, series: shape.kind, count: 0, leashed: false, parts: asked, ok: false, cost: 0, length: 0, x2: last.x, y2: last.y };
        }
        refused = { plan: one, line };
        break;
      }
      for (const p of one.parts) {
        const slot = slotOf(p);
        if (taken.has(slot) || slots.includes(slot)) continue;
        slots.push(slot);
        fresh.push(p);
      }
    }
    if (refused) break;
    for (const slot of slots) taken.add(slot);
    parts.push(...fresh);
    end = unit.end;
    if (fresh.length) count++;
  }
  const base = { series: shape.kind, count, x2: end.x, y2: end.y, cost: 0, length: 0, leashed: false };
  let blocked: DesignMember[] | undefined;
  if (refused) {
    const [x1, y1, x2, y2] = refused.line;
    blocked = refused.plan.parts.length ? refused.plan.parts : [{ x1, y1, x2, y2, mat }];
    if (parts.length === 0) return { ...base, parts: blocked, ok: false, issue: refused.plan.issue, x2, y2 };
  }
  if (parts.length === 0) return spared ? null : { ...base, parts: [], ok: false, issue: 'exists' };
  return { ...base, parts, ok: true, ...priceOf(editor, parts), blocked, leashed: !!blocked || !!shape.shallow };
}

/**
 * The mirror image of a series about the vertical line x = axis, as one plan: every piece of it
 * that is not already part of the stroke itself. All of it or none: half a truss in the rock of
 * the other bank is of no use. Where it is the site's rations that refuse the image, the answer
 * is that refusal, with the site's words for what the two sides ask together and the whole image
 * to show: the player asked for both sides, and is told why not.
 */
export function mirrorSeries(editor: EditorModel, mat: MaterialId, series: SeriesPlan, axis: number): Plan | null {
  if (!series.ok) return null;
  const counted = !!editor.level.limits?.[mat];
  const taken = new Set(series.parts.map(slotOf));
  const parts: DesignMember[] = [];
  for (let i = 0; i < series.parts.length; i++) {
    const p = series.parts[i];
    const one = editor.plan(mat, 2 * axis - p.x1, p.y1, 2 * axis - p.x2, p.y2, counted ? [...series.parts, ...parts] : []);
    if (!one.ok) {
      if (one.issue === 'exists' || one.issue === undefined) continue;
      if (one.issue !== 'limit') return null;
      const rest = series.parts.slice(i).map((q): Line => [2 * axis - q.x1, q.y1, 2 * axis - q.x2, q.y2]);
      const { asked, said } = askAll(editor, mat, rest, [...series.parts, ...parts], one, () => false);
      return { ...said, parts: asked.slice(series.parts.length), ok: false, cost: 0, length: 0, x2: 2 * axis - series.x2, y2: series.y2 };
    }
    for (const q of one.parts) {
      const slot = slotOf(q);
      if (taken.has(slot)) continue;
      taken.add(slot);
      parts.push(q);
    }
  }
  if (parts.length === 0) return null;
  return { parts, ok: true, ...priceOf(editor, parts), x2: 2 * axis - series.x2, y2: series.y2 };
}

let cached: { editor: EditorModel; version: number; decks: Decks } | null = null;

function decksOf(editor: EditorModel): Decks {
  if (!cached || cached.editor !== editor || cached.version !== editor.version) {
    cached = { editor, version: editor.version, decks: new Decks([...(editor.level.preset ?? []), ...editor.members]) };
  }
  return cached.decks;
}

/** Every deck of the bridge as the tool sees it: its joints from left to right. */
export function deckRuns(editor: EditorModel): Vec2[][] {
  const decks = decksOf(editor);
  const seen = new Set<string>();
  const runs: Vec2[][] = [];
  for (const m of [...(editor.level.preset ?? []), ...editor.members]) {
    if (!MATERIALS[m.mat].deck || seen.has(key(m.x1, m.y1))) continue;
    const run = decks.chain({ x: m.x1, y: m.y1 });
    for (const j of run) seen.add(key(j.x, j.y));
    runs.push(run);
  }
  return runs;
}

/** Which series, if any, a stroke from a joint to where the finger is describes; `axis` when the mirror is on. */
function shapeOf(editor: EditorModel, mat: MaterialId, from: Vec2, finger: Vec2, touch: Touch, memory: SeriesMemory, allow: SeriesAllow, axis?: number): Shape | null {
  const spec = MATERIALS[mat];
  // A deck is already laid piece after piece by a single stroke; and a part of a mechanism (a piston,
  // a damper) is put where the player wants each one: the material says so, and the tool never repeats it.
  if (spec.deck || spec.solo) return null;
  const decks = decksOf(editor);
  const snap = editor.nodeNear(finger.x, finger.y, Math.min(0.7, touch.reach));
  const snapOnDeck = !!snap && decks.has(snap.x, snap.y);
  // A stroke the material would bend is the material's own: a cable that hangs, a girder that
  // vaults, a course of stone that arches are drawn as they always are, with the tool on or off.
  const to = snap ?? { x: Math.round(finger.x), y: Math.round(finger.y) };
  if (!same(to, from) && !straight(editor.plan(mat, from.x, from.y, to.x, to.y).parts, [from.x, from.y, to.x, to.y])) return null;
  // A truss is made of bars, which push as well as pull: a cable cannot be one.
  const bars = !spec.tensionOnly;

  if (decks.has(from.x, from.y)) {
    const chain = decks.chain(from);
    const away = snapOnDeck ? 0 : decks.distance(finger.x, finger.y);
    if (away < Math.max(ON_DECK, 0.8 * touch.waver)) memory.beside = false;
    else if (away >= Math.max(OFF_DECK, touch.waver)) memory.beside = true;
    const offset = finger.y - heightAt(chain, finger.x);
    if (!memory.beside) {
      if (!allow.posts) return null;
      const joints = stretch(chain, chain.findIndex((j) => same(j, from)), nearestJoint(chain, finger.x));
      // A joint that already hangs by a cable shows how the others are to hang; otherwise, straight up or down.
      const shown = tiesAt(editor, chain, from, mat);
      return (shown.length ? tiesShape(editor, chain, joints, mat, shown) : null) ?? postsShape(editor, joints, mat, 0, offset);
    }
    if (!allow.truss || !bars) return null;
    const deep = Math.max(MIN_DEPTH, Math.abs(offset));
    const side = offset < 0 ? -1 : 1;
    // The chord follows the finger, but not its wavering: it stays while the finger keeps to the depths that give it, or nearly.
    const band = memory.side === side ? memory.band : null;
    const slack = band ? Math.min(DEPTH_SLACK, DEPTH_SLACK_SHARE * (band[1] - band[0])) : 0;
    if (!band || deep < band[0] - slack || deep >= band[1] + slack) memory.depth = deep;
    const shape = trussShape(editor, decks, chain, from, side, memory.depth, finger.x, snap, mat, axis);
    memory.band = shape?.band ?? null;
    memory.side = side;
    return shape;
  }

  // The stroke began away from the deck. Is it on one now?
  if (memory.entry) {
    const stay = Math.max(STAY_ON, 2 * touch.waver);
    const chain = decks.has(memory.entry.x, memory.entry.y) ? decks.chain(memory.entry) : null;
    if (!chain) memory.entry = null;
    else if (!snapOnDeck && (Math.abs(finger.y - heightAt(chain, finger.x)) > stay || finger.x < chain[0].x - stay || finger.x > chain[chain.length - 1].x + stay)) memory.entry = null;
  }
  if (!memory.entry && snapOnDeck) memory.entry = snap;
  if (memory.entry) {
    const entry = memory.entry;
    const chain = decks.chain(entry);
    const joints = stretch(chain, chain.findIndex((j) => same(j, entry)), nearestJoint(chain, finger.x));
    // Straight down from a joint of a cable, or straight up from a joint of another structure: not a fan, but hangers or posts.
    if (from.x === entry.x && !editor.isAnchor(from.x, from.y) && !joinedUpright(editor, from, entry)) {
      return allow.posts ? postsShape(editor, joints, mat, from.y > entry.y ? 1 : -1, 0) : null;
    }
    return allow.fan ? fanShape(editor, chain, from, joints, mat) : null;
  }

  // Beside a deck, at the height of a chord: the chord starts here, and keeps this depth.
  if (allow.truss && bars && Number.isInteger(from.x) && Number.isInteger(from.y)) {
    const deck = decks.over(from.x, from.y);
    if (deck) {
      const depth = Math.abs(deck.y - from.y);
      const side = from.y < deck.y ? -1 : 1;
      const chain = decks.chain(deck.joint);
      // The finger keeps to the line of the chord: one that makes for the deck is drawing something else.
      const stray = (finger.y - heightAt(chain, finger.x)) * side - depth;
      if (depth >= OFF_DECK && Math.abs(stray) <= Math.max(ON_CHORD, 1.5 * touch.waver)) return trussShape(editor, decks, chain, from, side, Math.max(MIN_DEPTH, depth), finger.x, snap, mat, axis);
    }
  }
  return null;
}

/**
 * What a stroke of the Série tool, from a joint to where the finger is, would build; null when
 * the stroke is an ordinary one. `axis` is the line the stroke is mirrored about when the mirror
 * is on. The plan is kept in `memory`, with its mirror image, until the stroke describes another
 * shape.
 */
export function planSeries(editor: EditorModel, mat: MaterialId, from: Vec2, finger: Vec2, memory: SeriesMemory, allow: SeriesAllow = EVERY_SERIES, touch: Touch = STEADY, axis?: number): SeriesPlan | null {
  const shape = shapeOf(editor, mat, from, finger, touch, memory, allow, axis);
  if (!shape) {
    memory.signature = '';
    memory.plan = null;
    memory.mirror = null;
    return null;
  }
  const signature = `${editor.version}|${mat}|${axis}|${shape.kind}|${shape.shallow ? 1 : 0}|${shape.units.map((u) => u.lines.map((l) => l.join(',')).join(';')).join('/')}`;
  if (signature !== memory.signature) {
    memory.signature = signature;
    memory.plan = lay(editor, mat, shape, from);
    memory.mirror = axis === undefined || !memory.plan ? null : mirrorSeries(editor, mat, memory.plan, axis);
    if (memory.plan && memory.mirror && !memory.mirror.ok) {
      // The site has not enough left for both sides: neither is laid, and the stroke says why.
      memory.plan = { ...memory.mirror, series: memory.plan.series, count: 0, leashed: false, parts: [...memory.plan.parts, ...memory.mirror.parts], x2: memory.plan.x2, y2: memory.plan.y2 };
      memory.mirror = null;
    } else if (shape.acrossAxis && !memory.mirror) {
      // The image cannot be laid: the chord has nothing to go on to across the axis.
      const alone = shapeOf(editor, mat, from, finger, touch, memory, allow);
      memory.plan = alone ? lay(editor, mat, alone, from) : null;
    }
  }
  return memory.plan;
}

/**
 * The joints a stroke of floats along a deck gives one to, from the joint where it began to the
 * joint nearest the finger. How far apart is for the player to say, not for the tool: the row
 * keeps the spacing between the joint it starts from and the nearest float already on that deck
 * (two floats laid by hand show it); with none to go by, every joint of the stretch gets one.
 * Only joints that can carry a float and have none; empty for a stroke that has not left its
 * first joint, which is a touch.
 */
export function floatRow(editor: EditorModel, from: Vec2, fx: number): Vec2[] {
  const decks = decksOf(editor);
  if (!decks.has(from.x, from.y)) return [];
  const chain = decks.chain(from);
  const start = chain.findIndex((j) => same(j, from));
  const end = nearestJoint(chain, fx);
  if (end === start) return [];
  let step = 1;
  for (let away = 1; away < chain.length; away++) {
    const near = [chain[start - away], chain[start + away]].some((j) => j && editor.hasFloat(j.x, j.y));
    if (near) {
      step = away;
      break;
    }
  }
  const dir = end > start ? 1 : -1;
  const row: Vec2[] = [];
  for (let i = start; (end - i) * dir >= 0; i += dir * step) {
    const j = chain[i];
    if (canFloat(editor, j) && !editor.hasFloat(j.x, j.y)) row.push(j);
  }
  return row;
}

/** Can a joint carry a float? One of the player's own pieces must end there, and it must not be an anchor. */
export function canFloat(editor: EditorModel, j: Vec2): boolean {
  return !editor.isAnchor(j.x, j.y) && editor.membersAt(j.x, j.y).length > 0;
}
