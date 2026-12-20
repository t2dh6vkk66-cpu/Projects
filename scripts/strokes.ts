/**
 * Counts the gestures a bridge takes to build, with the tools of the building site and without
 * the Série tool: the measure of how tedious a long bridge is to lay.
 *
 *   npx tsx scripts/strokes.ts                     the long levels the tools were made for
 *   npx tsx scripts/strokes.ts <id> [<id>…] [-v]   these levels; -v lists the gestures
 *
 * A gesture is what a finger does between coming down on the site and lifting: a stroke of one
 * material, a touch that hangs a float, a joint moved, a piece erased. Picking a material or
 * turning a tool on is not counted. The count is not a guess: every gesture is made on the
 * editor's model with the rules of the game (a stroke starts from a joint that exists, the mirror
 * lays the image of a stroke where it can), and the bridge that results is compared with the
 * reference bridge piece for piece.
 *
 * The gestures are chosen greedily: at each step, the one that brings the bridge closest to the
 * reference. A player might find fewer; these are the counts of a sensible way of building.
 */
import { pathToFileURL } from 'node:url';
import type { LevelDef } from '../src/data/level-types';
import { LEVELS } from '../src/data/levels';
import { EditorModel, type Plan } from '../src/game/editor';
import { EVERY_SERIES, canFloat, deckRuns, floatRow, planSeries, seriesMemory, type SeriesPlan } from '../src/game/tools-series';
import { MATERIALS, type MaterialId } from '../src/sim/materials';
import type { DesignMember, Vec2 } from '../src/sim/types';

export interface Tools {
  /** The Série tool, and the mirror for floats that came with it. */
  series: boolean;
  /** The mirror, on sites that have an axis. */
  mirror: boolean;
}

/** What the finger does for a gesture: what it holds, how the tools stand, and where it goes. */
export interface Finger {
  /** A material, the float, the tool that moves joints, or the eraser. */
  pick: MaterialId | 'float' | 'move' | 'erase';
  /** The Série tool: on for a series, off for a stroke it would read as one, either for any other. */
  series: 'on' | 'off' | 'any';
  mirror: boolean;
  /** Where the finger comes down and the points it goes through, m. A touch goes nowhere. */
  from: [number, number];
  path: [number, number][];
}

/** A gesture that was made: what it was, how the finger made it, and how many pieces and floats the bridge has after it. */
export interface Step {
  label: string;
  finger: Finger;
  pieces: number;
  floats: number;
}

export interface Count {
  /** What each gesture was, in order. */
  gestures: string[];
  /** The same, with what the finger did for each. */
  steps: Step[];
  /** The bridge built is the reference bridge, piece for piece and float for float. */
  exact: boolean;
  /** What is left to do, or to undo, when it is not. */
  left: number;
}

const key = (x: number, y: number): string => x + ',' + y;
const slotOf = (m: DesignMember): string => {
  const forward = m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2);
  return (forward ? `${m.x1},${m.y1},${m.x2},${m.y2}` : `${m.x2},${m.y2},${m.x1},${m.y1}`) + (MATERIALS[m.mat].deck ? 'd' : 's');
};
const at = (x: number, y: number): string => `${x},${y}`;

/** A gesture to try: what to call it, and how to make it. `make` returns false if the site refuses it. */
interface Gesture {
  label: string;
  finger: Finger;
  make: () => boolean;
  /** How much closer to the reference it is thought to bring the bridge, before it is tried. */
  hope: number;
  /** Part of a straight run that one stroke will lay whole once the joints along it exist: it can wait. */
  partial?: boolean;
}

/** Straight runs of pieces of one material in a bridge: what a single stroke of the finger can lay. */
function straightRuns(members: DesignMember[]): { mat: MaterialId; joints: Vec2[] }[] {
  const byEnd = new Map<string, DesignMember[]>();
  for (const m of members) {
    for (const k of [key(m.x1, m.y1), key(m.x2, m.y2)]) {
      const list = byEnd.get(k);
      if (list) list.push(m);
      else byEnd.set(k, [m]);
    }
  }
  const used = new Set<DesignMember>();
  const runs: { mat: MaterialId; joints: Vec2[] }[] = [];
  for (const first of members) {
    if (used.has(first)) continue;
    used.add(first);
    const joints: Vec2[] = [
      { x: first.x1, y: first.y1 },
      { x: first.x2, y: first.y2 },
    ];
    const dx = first.x2 - first.x1;
    const dy = first.y2 - first.y1;
    const len = Math.hypot(dx, dy);
    for (const forward of [true, false]) {
      for (;;) {
        const tip = forward ? joints[joints.length - 1] : joints[0];
        const next = (byEnd.get(key(tip.x, tip.y)) ?? []).find((m) => {
          if (used.has(m) || m.mat !== first.mat) return false;
          const ox = m.x1 === tip.x && m.y1 === tip.y ? m.x2 : m.x1;
          const oy = m.x1 === tip.x && m.y1 === tip.y ? m.y2 : m.y1;
          const ex = ox - tip.x;
          const ey = oy - tip.y;
          // On the same line, and going on the same way. The joints of a sloping deck are only on their line to the millimetre.
          return Math.abs(ex * dy - ey * dx) < 2e-3 * len && (ex * dx + ey * dy) * (forward ? 1 : -1) > 0;
        });
        if (!next) break;
        used.add(next);
        const other = next.x1 === tip.x && next.y1 === tip.y ? { x: next.x2, y: next.y2 } : { x: next.x1, y: next.y1 };
        if (forward) joints.push(other);
        else joints.unshift(other);
      }
    }
    runs.push({ mat: first.mat, joints });
  }
  return runs;
}

/**
 * Chains of pieces of one material that run from joint to joint without branching, straight or
 * not: a cable that hangs or a rib that vaults is laid by one stroke from one end to where it
 * levels off. For each chain, the joints such a stroke may start from (`turns`: its ends, and the
 * joints where it stops going down or up, or levels off) and those it may end on (`joints`: any
 * joint of the chain, and the few that follow on the level past either end, for a rib that comes
 * up under a girder touches it before its end and runs along it).
 */
function curvedChains(members: DesignMember[]): { mat: MaterialId; turns: Vec2[]; joints: Vec2[] }[] {
  const out: { mat: MaterialId; turns: Vec2[]; joints: Vec2[] }[] = [];
  for (const mat of new Set(members.map((m) => m.mat))) {
    const of = members.filter((m) => m.mat === mat);
    const next = new Map<string, Vec2[]>();
    const link = (a: Vec2, b: Vec2): void => {
      const list = next.get(key(a.x, a.y));
      if (list) list.push(b);
      else next.set(key(a.x, a.y), [b]);
    };
    for (const m of of) {
      link({ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
      link({ x: m.x2, y: m.y2 }, { x: m.x1, y: m.y1 });
    }
    const seen = new Set<string>();
    for (const [start, neighbours] of next) {
      if (neighbours.length === 2) continue;
      for (const first of neighbours) {
        const [sx, sy] = start.split(',').map(Number);
        const path: Vec2[] = [{ x: sx, y: sy }, first];
        while ((next.get(key(path[path.length - 1].x, path[path.length - 1].y)) ?? []).length === 2) {
          const tip = path[path.length - 1];
          const before = path[path.length - 2];
          const onward = next.get(key(tip.x, tip.y))!.find((n) => n.x !== before.x || n.y !== before.y);
          if (!onward) break;
          path.push(onward);
        }
        // The same chain is met from both of its ends; another chain between the same two joints is another chain.
        const way = path.map((n) => key(n.x, n.y));
        const name = [way.join('>'), [...way].reverse().join('>')].sort()[0];
        if (path.length < 3 || seen.has(name)) continue;
        seen.add(name);
        const turns = path.filter((n, i) => i === 0 || i === path.length - 1 || Math.sign(n.y - path[i - 1].y) !== Math.sign(path[i + 1].y - n.y));
        // A straight run has no turn: a single stroke lays it already.
        if (turns.length <= 2 && Math.abs((path[1].x - path[0].x) * (path[path.length - 1].y - path[0].y) - (path[1].y - path[0].y) * (path[path.length - 1].x - path[0].x)) <= 1e-6) continue;
        const joints = [...path];
        for (const [end, inner] of [
          [path[0], path[1]],
          [path[path.length - 1], path[path.length - 2]],
        ]) {
          for (const side of next.get(key(end.x, end.y)) ?? []) {
            if (side.y !== end.y || (side.x === inner.x && side.y === inner.y)) continue;
            let [before, tip] = [end, side];
            for (let k = 0; k < 3; k++) {
              joints.push(tip);
              const onward: Vec2 | undefined = (next.get(key(tip.x, tip.y)) ?? []).find((n) => n.y === tip.y && (n.x - tip.x) * (tip.x - before.x) > 0);
              if (!onward) break;
              [before, tip] = [tip, onward];
            }
          }
        }
        out.push({ mat, turns, joints });
      }
    }
  }
  return out;
}

/**
 * Builds the reference bridge of a level gesture by gesture, and counts them. `decksFirst`: the
 * decks are laid before anything else, as every site's first hint has it; a truss is then one
 * stroke along a road that was laid in several.
 */
function build(level: LevelDef, tools: Tools, decksFirst: boolean): Count {
  const editor = new EditorModel(level);
  const goal = new Map<string, MaterialId>();
  for (const m of level.solution.members) goal.set(slotOf(m), m.mat);
  const goalFloats = new Set(level.solution.floats.map((f) => key(f.x, f.y)));
  const goalNodes = new Set<string>();
  for (const m of level.solution.members) goalNodes.add(key(m.x1, m.y1)).add(key(m.x2, m.y2));
  const axis = tools.mirror ? level.axis : undefined;
  const runs = straightRuns(level.solution.members);
  const chains = curvedChains(level.solution.members);
  /** Pieces of the reference that are not decks, by the joints they join: `to.get(a)?.get(b)` is the material from a to b. */
  const to = new Map<string, Map<string, MaterialId>>();
  for (const m of level.solution.members) {
    if (MATERIALS[m.mat].deck) continue;
    for (const [a, b] of [
      [key(m.x1, m.y1), key(m.x2, m.y2)],
      [key(m.x2, m.y2), key(m.x1, m.y1)],
    ]) {
      if (!to.has(a)) to.set(a, new Map());
      to.get(a)!.set(b, m.mat);
    }
  }
  const wanted = (a: Vec2, b: Vec2): MaterialId | undefined => to.get(key(a.x, a.y))?.get(key(b.x, b.y));
  /** The stays of the reference, by the joints they join: a straight run of one material from one joint to another, in one piece or in several. */
  const stays = new Map<string, Map<string, MaterialId>>();
  for (const run of runs) {
    if (MATERIALS[run.mat].deck) continue;
    const [a, b] = [run.joints[0], run.joints[run.joints.length - 1]];
    for (const [p, q] of [
      [key(a.x, a.y), key(b.x, b.y)],
      [key(b.x, b.y), key(a.x, a.y)],
    ]) {
      if (!stays.has(p)) stays.set(p, new Map());
      stays.get(p)!.set(q, run.mat);
    }
  }
  const materials = [...new Set(level.solution.members.map((m) => m.mat))].filter((m) => !MATERIALS[m].deck);

  /** The bridge as it stands, piece by piece: looked up thousands of times between two changes. */
  let standing = { version: -1, pieces: new Map<string, MaterialId>() };
  const built = (): Map<string, MaterialId> => {
    if (standing.version !== editor.version) standing = { version: editor.version, pieces: new Map(editor.members.map((m) => [slotOf(m), m.mat])) };
    return standing.pieces;
  };
  /** How far the bridge is from the reference: pieces missing or of the wrong material, pieces that should not be there, floats either way. */
  const distance = (): number => {
    let d = 0;
    const pieces = built();
    for (const [slot, mat] of goal) if (pieces.get(slot) !== mat) d++;
    for (const slot of pieces.keys()) if (!goal.has(slot)) d++;
    const floats = new Set(editor.floats.map((f) => key(f.x, f.y)));
    for (const f of goalFloats) if (!floats.has(f)) d++;
    for (const f of floats) if (!goalFloats.has(f)) d++;
    return d;
  };
  const correct = (slot: string): boolean => {
    const mat = goal.get(slot);
    return mat !== undefined && built().get(slot) === mat;
  };
  /** The most a set of pieces about to be laid can bring: one for each that the reference wants there and that is not there yet. */
  const worth = (parts: DesignMember[]): number => parts.filter((p) => goal.get(slotOf(p)) === p.mat && !correct(slotOf(p))).length;
  /** Is every one of these pieces a piece of the reference? */
  const planned = (parts: DesignMember[]): boolean => parts.every((p) => goal.get(slotOf(p)) === p.mat);

  const gestures: Gesture[] = [];
  /** What the gestures offered so far would lay: the same pieces are not tried twice. */
  const offered = new Set<string>();
  const offer = (label: string, finger: Finger, hope: number, make: () => boolean, parts?: DesignMember[], partial = false): void => {
    if (hope <= 0) return;
    if (parts) {
      const same = parts.map((p) => slotOf(p) + p.mat).sort().join('|');
      if (offered.has(same)) return;
      offered.add(same);
    }
    gestures.push({ label, finger, hope, make, partial });
  };
  const xy = (p: Vec2): [number, number] => [p.x, p.y];
  /**
   * How the Série tool must stand for an ordinary stroke: off if the tool would read the stroke
   * as a series and lay something else, either way otherwise. Without the tool, it is never on.
   */
  const toolFor = (mat: MaterialId, a: Vec2, b: Vec2, parts: DesignMember[], mirrored: boolean): 'off' | 'any' => {
    if (!tools.series) return 'off';
    const read = planSeries(editor, mat, a, b, seriesMemory(), EVERY_SERIES, undefined, mirrored ? axis : undefined);
    if (!read) return 'any';
    const same = (list: DesignMember[]): string => list.map((p) => slotOf(p) + p.mat).sort().join('|');
    return read.ok && same(read.parts) === same(parts) ? 'any' : 'off';
  };
  const commit = (plans: (Plan | null)[]): boolean => {
    const ok = plans.filter((p): p is Plan => !!p && p.ok);
    if (ok.length === 0) return false;
    editor.commit(ok);
    return true;
  };

  /**
   * A stroke of one material from a joint that exists to another point, and its image when the
   * mirror is on. A player who builds from a plan draws the pieces of the plan: a stroke that
   * would lay anything else (a chord drawn before the joints that cut it exist) is not made.
   */
  const plain = (mat: MaterialId, a: Vec2, b: Vec2, partial = false, curved = false): void => {
    if (!editor.hasNode(a.x, a.y)) return;
    const plan = editor.plan(mat, a.x, a.y, b.x, b.y);
    if (!plan.ok || !planned(plan.parts)) return;
    // Asked for what a material bends only: what comes out straight is a straight run, and is laid as one.
    const off = (x: number, y: number): number => Math.abs((x - a.x) * (b.y - a.y) - (y - a.y) * (b.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
    if (curved && plan.parts.every((p) => off(p.x1, p.y1) < 1e-6 && off(p.x2, p.y2) < 1e-6)) return;
    const label = `${mat} ${at(a.x, a.y)} → ${at(b.x, b.y)}`;
    offer(label, { pick: mat, series: toolFor(mat, a, b, plan.parts, false), mirror: false, from: xy(a), path: [xy(b)] }, worth(plan.parts), () => commit([editor.plan(mat, a.x, a.y, b.x, b.y)]), plan.parts, partial);
    if (axis === undefined) return;
    const image = editor.plan(mat, 2 * axis - a.x, a.y, 2 * axis - b.x, b.y);
    if (!image.ok || !planned(image.parts)) return;
    const both = [...plan.parts, ...image.parts.filter((q) => !plan.parts.some((p) => slotOf(p) === slotOf(q)))];
    offer(
      label + ' (and its image)',
      { pick: mat, series: toolFor(mat, a, b, plan.parts, true), mirror: true, from: xy(a), path: [xy(b)] },
      worth(both),
      () => {
        const one = editor.plan(mat, a.x, a.y, b.x, b.y);
        return commit([one, editor.plan(mat, 2 * axis - a.x, a.y, 2 * axis - b.x, b.y)]);
      },
      both,
      partial,
    );
  };

  /** The joints of the decks of the reference. */
  const roadJoints = new Set<string>();
  for (const m of level.solution.members) if (MATERIALS[m.mat].deck) roadJoints.add(key(m.x1, m.y1)).add(key(m.x2, m.y2));
  /**
   * With the Série tool, is a stay from a point to a joint of the deck better left for a fan? It is
   * when the same point holds other stays of the reference on that side: a player draws the one
   * nearest the point by hand, and lets the fan go on from it at its spacing. The others are drawn
   * by hand only if no fan lays them.
   */
  const waits = (mat: MaterialId, from: Vec2, to: Vec2): boolean => {
    if (!tools.series || roadJoints.has(key(from.x, from.y)) || !roadJoints.has(key(to.x, to.y))) return false;
    const side = Math.sign(to.x - from.x);
    const row = [...(stays.get(key(from.x, from.y)) ?? [])]
      .filter(([k, m]) => m === mat && roadJoints.has(k))
      .map(([k]) => ({ x: Number(k.split(',')[0]), y: Number(k.split(',')[1]) }))
      .filter((j) => Math.sign(j.x - from.x) === side);
    if (row.length < 2) return false;
    const built = (j: Vec2): boolean => !editor.plan(mat, from.x, from.y, j.x, j.y).ok;
    // Once one of the row is there, the fan has something to go by; until then, the nearest comes first.
    if (row.some(built)) return true;
    return row.some((j) => Math.abs(j.x - from.x) < Math.abs(to.x - from.x));
  };

  /**
   * A stroke of the Série tool: the finger comes down on a joint and goes through the points given.
   * `approach` is a point the finger of a player goes through first, which says nothing more to the
   * tool: down beside the deck before it runs along it.
   */
  const series = (what: string, mat: MaterialId, from: Vec2, path: Vec2[], approach?: Vec2, exact = false): void => {
    const way = [...(approach ? [approach] : []), ...path].map(xy);
    const run = (mirrored: boolean): { plan: SeriesPlan | null; mirror: Plan | null } => {
      const memory = seriesMemory();
      let plan: SeriesPlan | null = null;
      for (const finger of path) plan = planSeries(editor, mat, from, finger, memory, EVERY_SERIES, undefined, mirrored ? axis : undefined);
      return { plan, mirror: memory.mirror };
    };
    const first = run(false);
    if (!first.plan?.ok) return;
    // Asked for what the reference has and nothing else: a stay that is not of the plan is not drawn to be erased.
    if (exact && !planned(first.plan.parts)) return;
    const label = `Série, ${what} of ${mat} from ${at(from.x, from.y)} to ${at(path[path.length - 1].x, path[path.length - 1].y)}: ${first.plan.parts.length} pieces`;
    offer(label, { pick: mat, series: 'on', mirror: false, from: xy(from), path: way }, worth(first.plan.parts), () => commit([run(false).plan]), first.plan.parts);
    if (axis === undefined) return;
    const both = run(true);
    if (!both.mirror) return;
    const all = [...both.plan!.parts, ...both.mirror.parts];
    if (exact && !planned(all)) return;
    offer(
      label + ` (and its image: ${both.mirror.parts.length})`,
      { pick: mat, series: 'on', mirror: true, from: xy(from), path: way },
      worth(all),
      () => {
        const again = run(true);
        return commit([again.plan, again.mirror]);
      },
      all,
    );
  };

  const propose = (): void => {
    gestures.length = 0;
    offered.clear();
    // Straight runs of the reference, each stretch of them that is not yet built, from whichever end exists.
    for (const run of runs) {
      let start = -1;
      for (let i = 0; i <= run.joints.length - 1; i++) {
        const a = run.joints[i];
        const b = run.joints[i + 1];
        const todo = !!b && !correct(slotOf({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, mat: run.mat }));
        if (todo && start < 0) start = i;
        if (!todo && start >= 0) {
          const [p, q] = [run.joints[start], run.joints[i]];
          // A stay of a row of them waits its turn: the one nearest its mast is drawn first, and the fan lays the others.
          const later = start === 0 && i === run.joints.length - 1 && (waits(run.mat, p, q) || waits(run.mat, q, p));
          plain(run.mat, p, q, later);
          plain(run.mat, q, p, later);
          // And piece by piece, for a stretch that no single stroke can lay yet: a chord whose joints
          // the V's have still to make. A player waits for them; piece by piece is the last resort.
          if (i - start > 1) {
            for (let k = start; k < i; k++) {
              plain(run.mat, run.joints[k], run.joints[k + 1], true);
              plain(run.mat, run.joints[k + 1], run.joints[k], true);
            }
          }
          start = -1;
        }
      }
    }
    // A cable that hangs, a rib that vaults: from one end of it to where it levels off, or to its other end, either way.
    for (const chain of chains) {
      for (const a of chain.turns) {
        for (const b of chain.joints) {
          if (a.x === b.x && a.y === b.y) continue;
          plain(chain.mat, a, b, false, true);
          plain(chain.mat, b, a, false, true);
        }
      }
    }
    // Floats, one touch each; with the tool came the mirror for touches.
    for (const f of level.solution.floats) {
      if (editor.hasFloat(f.x, f.y) || !canFloat(editor, f)) continue;
      offer(`float at ${at(f.x, f.y)}`, { pick: 'float', series: 'any', mirror: false, from: xy(f), path: [] }, 1, () => editor.toggleFloat(f.x, f.y));
      if (!tools.series || axis === undefined) continue;
      const image = { x: 2 * axis - f.x, y: f.y };
      if (image.x !== f.x && goalFloats.has(key(image.x, image.y)) && canFloat(editor, image) && !editor.hasFloat(image.x, image.y)) {
        offer(`float at ${at(f.x, f.y)} (and its image)`, { pick: 'float', series: 'any', mirror: true, from: xy(f), path: [] }, 2, () => editor.setFloats([f, image]));
      }
    }
    if (!tools.series) return;

    for (const chain of deckRuns(editor)) {
      const height = (x: number): number => {
        for (let i = 0; i + 1 < chain.length; i++) if (x <= chain[i + 1].x) return chain[i].y + ((chain[i + 1].y - chain[i].y) * (x - chain[i].x)) / (chain[i + 1].x - chain[i].x);
        return chain[chain.length - 1].y;
      };
      const onChain = new Set(chain.map((j) => key(j.x, j.y)));

      // Trusses: under or over each piece of deck, the point the reference gives its V.
      for (const side of [-1, 1]) {
        const points: (Vec2 | null)[] = [];
        for (let i = 0; i + 1 < chain.length; i++) {
          const [a, b] = [chain[i], chain[i + 1]];
          const px = Math.round((a.x + b.x) / 2);
          let found: Vec2 | null = null;
          for (const k of to.get(key(a.x, a.y))?.keys() ?? []) {
            const [x, y] = k.split(',').map(Number);
            if (x !== px || (y - height(px)) * side <= 0 || !to.get(k)?.has(key(b.x, b.y))) continue;
            if (!found || Math.abs(y - height(px)) < Math.abs(found.y - height(px))) found = { x, y };
          }
          points.push(found);
        }
        for (let i = 0; i < points.length; i++) {
          if (!points[i]) continue;
          let j = i;
          while (j + 1 < points.length && points[j + 1]) j++;
          // The depths of the finger that give these very points, if there are any: see `pointHeight`.
          const depths = points.slice(i, j + 1).map((p) => Math.abs(height(p!.x) - p!.y));
          const low = Math.max(...depths) - 0.5;
          const high = Math.min(...depths) + 0.5;
          // The middle of those depths first: a finger does not hold a depth to the centimetre, and what lies on the edge of two chords is not for it.
          const tries = new Set<number>(low < high ? [Math.max(1, (low + high) / 2)] : []);
          for (const depth of [1, 1.5, 2, 2.5, 3, 4]) tries.add(depth);
          const stretch = (from: number, until: number, mat: MaterialId): void => {
            for (const depth of tries) {
              for (const [start, end] of [
                [chain[from], chain[until + 1]],
                [chain[until + 1], chain[from]],
              ]) {
                // The finger goes down beside the first joint, then along the deck at that depth.
                const near = start.x + 0.8 * Math.sign(end.x - start.x);
                series('a truss', mat, start, [{ x: end.x, y: height(end.x) + side * depth }], { x: near, y: height(near) + side * depth });
              }
            }
          };
          for (const mat of materials) {
            if (MATERIALS[mat].tensionOnly) continue;
            stretch(i, j, mat);
            // The stretches whose V's the reference makes of this material, and each V alone.
            for (let a = i; a <= j; a++) {
              const made = (k: number): boolean => wanted(chain[k], points[k]!) === mat && wanted(points[k]!, chain[k + 1]) === mat;
              if (!made(a)) continue;
              let b = a;
              while (b < j && made(b + 1)) b++;
              if (a !== i || b !== j) stretch(a, b, mat);
              for (let k = a; k <= b && b > a; k++) stretch(k, k, mat);
              a = b;
            }
            // From a joint beside the deck that the chord of the reference starts from, to the one it ends on.
            const ends = (p: Vec2): Vec2[] =>
              [...(to.get(key(p.x, p.y))?.keys() ?? [])]
                .map((k) => ({ x: Number(k.split(',')[0]), y: Number(k.split(',')[1]) }))
                .filter((n) => !onChain.has(key(n.x, n.y)) && editor.hasNode(n.x, n.y) && Math.abs(n.y - p.y) <= 1.5 && Math.abs(n.x - p.x) <= 2.5);
            const first = points[i]!;
            const last = points[j]!;
            for (const from of [chain[i], ...ends(first)]) {
              for (const until of [last, ...ends(last)]) {
                if (from === chain[i] && until === last) continue;
                series('a truss', mat, from, [{ x: until.x, y: until.y }]);
              }
            }
            for (const from of [chain[j + 1], ...ends(last)]) {
              for (const until of [first, ...ends(first)]) {
                if (from === chain[j + 1] && until === first) continue;
                series('a truss', mat, from, [{ x: until.x, y: until.y }]);
              }
            }
          }
          i = j;
        }
      }

      // Fans: from a joint that is not on this deck, the stretches of joints the reference ties it to. They come before
      // the posts and the ties: a piece that could be either is laid with the fan it belongs to, as a player would lay it.
      // From any joint it ties to another: the fan lays every joint between the two, or those at the spacing of a stay
      // already there, and is kept only if all it lays is of the plan.
      for (const [from, targets] of stays) {
        if (onChain.has(from)) continue;
        const [fx, fy] = from.split(',').map(Number);
        if (!editor.hasNode(fx, fy)) continue;
        for (const mat of materials) {
          const tied = chain.filter((j) => targets.get(key(j.x, j.y)) === mat);
          for (const a of tied) for (const b of tied) if (a !== b) series('a fan', mat, { x: fx, y: fy }, [a, b], undefined, true);
        }
      }

      // Posts and hangers: the stretches of joints that the reference ties to the joint right over or under them.
      // A joint that has a joint over it which the reference leaves alone ends a stretch: the tool would tie it.
      const columns = new Map<number, number[]>();
      for (const n of editor.nodes()) columns.set(n.x, [...(columns.get(n.x) ?? []), n.y]);
      for (const mat of materials) {
        for (const side of [1, -1]) {
          const reach = MATERIALS[mat].maxLength;
          const over = (j: Vec2): number[] => (columns.get(j.x) ?? []).filter((y) => (y - j.y) * side > 1e-6 && (y - j.y) * side <= reach);
          const tied = chain.map((j) => over(j).some((y) => wanted(j, { x: j.x, y }) === mat));
          const spare = chain.map((j, i) => !tied[i] && over(j).length > 0 && !(editor.isAnchor(j.x, j.y) && over(j).every((y) => editor.isAnchor(j.x, y))));
          const lean = (j: Vec2): Vec2 => ({ x: j.x, y: j.y + 0.2 * side });
          for (let i = 0; i < chain.length; i++) {
            if (!tied[i]) continue;
            let j = i;
            let last = i;
            while (j + 1 < chain.length && !spare[j + 1]) {
              j++;
              if (tied[j]) last = j;
            }
            series('posts', mat, chain[i], [lean(chain[last])]);
            series('posts', mat, chain[last], [lean(chain[i])]);
            i = j;
          }
        }
      }

      // Rows of ties: where a joint of the deck already hangs by a cable, the stretches of joints the reference hangs the same way.
      for (const mat of materials) {
        if (!MATERIALS[mat].tensionOnly) continue;
        for (let i = 0; i < chain.length; i++) {
          const shown = editor.membersAt(chain[i].x, chain[i].y).filter((m) => m.mat === mat && !(onChain.has(key(m.x1, m.y1)) && onChain.has(key(m.x2, m.y2))));
          if (shown.length === 0) continue;
          for (const end of [0, chain.length - 1]) if (end !== i) series('ties', mat, chain[i], [chain[end]]);
          // Short of the ends, where the reference stops hanging joints that way.
          for (const step of [1, -1]) {
            for (let j = i + step; j >= 0 && j < chain.length; j += step) {
              const tied = [...(to.get(key(chain[j].x, chain[j].y)) ?? [])].some(([k, m]) => m === mat && !onChain.has(k));
              if (!tied) {
                if (j - step !== i) series('ties', mat, chain[i], [chain[j - step]]);
                break;
              }
            }
          }
        }
      }

      // Rows of floats, from a joint that shows the spacing.
      for (const start of chain) {
        if (!canFloat(editor, start)) continue;
        for (const end of [chain[0], chain[chain.length - 1]]) {
          for (let reach = chain.indexOf(end); reach !== chain.indexOf(start); reach += reach > chain.indexOf(start) ? -1 : 1) {
            const row = floatRow(editor, start, chain[reach].x);
            if (row.length < 2 || !row.every((j) => goalFloats.has(key(j.x, j.y)))) continue;
            const images = axis === undefined ? [] : row.map((j) => ({ x: 2 * axis - j.x, y: j.y })).filter((q) => !row.some((j) => j.x === q.x && j.y === q.y) && canFloat(editor, q) && !editor.hasFloat(q.x, q.y));
            if (!images.every((j) => goalFloats.has(key(j.x, j.y)))) continue;
            offer(
              `Série, a row of ${row.length + images.length} floats from ${at(start.x, start.y)} to ${at(chain[reach].x, chain[reach].y)}`,
              { pick: 'float', series: 'on', mirror: images.length > 0, from: xy(start), path: [xy(chain[reach])] },
              row.length + images.length,
              () => editor.setFloats([...row, ...images]),
            );
            break;
          }
        }
      }
    }

    // What the tool laid a little off the reference is put right by hand: a joint moved to where the reference has it.
    for (const n of editor.nodes()) {
      if (goalNodes.has(key(n.x, n.y)) || !editor.isMovable(n.x, n.y)) continue;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const [x, y] = [n.x + dx, n.y + dy];
          if ((dx === 0 && dy === 0) || !goalNodes.has(key(x, y)) || editor.hasNode(x, y) || editor.canMove(n.x, n.y, x, y)) continue;
          const moved = editor.membersAt(n.x, n.y).map((m) => (m.x1 === n.x && m.y1 === n.y ? { ...m, x1: x, y1: y } : { ...m, x2: x, y2: y }));
          offer(`joint ${at(n.x, n.y)} moved to ${at(x, y)}`, { pick: 'move', series: 'any', mirror: false, from: xy(n), path: [[x, y]] }, moved.length + worth(moved), () => editor.moveNode(n.x, n.y, x, y));
        }
      }
    }
  };

  const done: Step[] = [];
  const made = (label: string, finger: Finger): void => void done.push({ label, finger, pieces: editor.members.length, floats: editor.floats.length });
  for (let step = 0; step < 2000 && distance() > 0; step++) {
    propose();
    // The road first, where that is the order: while a piece of deck is missing, only decks are laid.
    if (decksFirst) {
      const roads = gestures.filter((g) => g.finger.pick !== 'float' && g.finger.pick !== 'move' && g.finger.pick !== 'erase' && MATERIALS[g.finger.pick].deck);
      if (roads.length) gestures.splice(0, gestures.length, ...roads);
    }
    // The most promising are tried for good, and the best of them is kept.
    gestures.sort((a, b) => b.hope - a.hope);
    const before = distance();
    let best: { gesture: Gesture; gain: number } | null = null;
    for (const last of [false, true]) {
      for (const gesture of gestures) {
        if (!!gesture.partial !== last) continue;
        // What is hoped of a gesture is the most it can bring: the rest cannot do better than the best so far.
        if (best && gesture.hope <= best.gain) break;
        const version = editor.version;
        if (!gesture.make()) continue;
        const gain = before - distance();
        if (editor.version !== version) editor.undo();
        if (!best || gain > best.gain) best = { gesture, gain };
      }
      if (best && best.gain > 0) break;
    }
    if (!best || best.gain <= 0) {
      // Nothing brings the bridge closer: what should not be there is erased, one piece at a time.
      const extra = editor.members.findIndex((m) => !goal.has(slotOf(m)));
      if (extra < 0) break;
      const m = editor.members[extra];
      editor.beginStroke();
      editor.eraseMember(extra);
      made(`erased ${m.mat} ${at(m.x1, m.y1)} – ${at(m.x2, m.y2)}`, { pick: 'erase', series: 'any', mirror: false, from: [(m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2], path: [] });
      continue;
    }
    best.gesture.make();
    made(best.gesture.label, best.gesture.finger);
  }
  return { gestures: done.map((d) => d.label), steps: done, exact: distance() === 0, left: distance() };
}

/** The fewer gestures of two sensible orders: the most useful gesture first, or the road first. */
export function countStrokes(level: LevelDef, tools: Tools): Count {
  const greedy = build(level, tools, false);
  const road = build(level, tools, true);
  return road.exact && (!greedy.exact || road.gestures.length < greedy.gestures.length) ? road : greedy;
}

/** The long levels the tools were made for. */
export const LONG_LEVELS = ['la-route-des-cretes', 'la-traversee-du-canyon', 'la-descente-au-lac', 'la-ligne-aerienne', 'deux-etages', 'le-siege'];

/** The fewest gestures found for a level with these tools, with the mirror where it helps and without where it does not. */
export function fewest(level: LevelDef, series: boolean, mirror: boolean): Count {
  const plain = countStrokes(level, { series, mirror: false });
  if (!mirror || level.axis === undefined) return plain;
  const mirrored = countStrokes(level, { series, mirror: true });
  return mirrored.exact && (!plain.exact || mirrored.gestures.length <= plain.gestures.length) ? mirrored : plain;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const verbose = args.includes('-v');
  const with_ = args.indexOf('--tools');
  const how = with_ >= 0 ? args[with_ + 1] : '';
  const ids = args.filter((a, i) => !a.startsWith('-') && (with_ < 0 || i !== with_ + 1));
  if (args.includes('--json')) {
    // One level, built one way, for a finger to follow: by hand, with the mirror, or with Série and the mirror.
    const level = LEVELS.find((l) => l.id === ids[0]);
    if (!level) throw new Error(`no level called ${ids[0]}`);
    const count = countStrokes(level, { series: how === 'serie', mirror: how !== 'hand' && level.axis !== undefined });
    console.log(JSON.stringify({ id: level.id, tools: how, exact: count.exact, left: count.left, steps: count.steps }));
    process.exit(0);
  }
  const rows: string[] = [];
  for (const id of ids.length ? ids : LONG_LEVELS) {
    const level = LEVELS.find((l) => l.id === id);
    if (!level) {
      console.log(`no level called ${id}`);
      continue;
    }
    const counts = [fewest(level, false, false), fewest(level, false, true), fewest(level, true, true)];
    const cell = (c: Count): string => (c.exact ? String(c.gestures.length) : `${c.gestures.length} (and ${c.left} left)`).padStart(11);
    rows.push(`${id.padEnd(26)} ${String(level.solution.members.length).padStart(6)} ${String(level.solution.floats.length).padStart(6)} ${cell(counts[0])} ${cell(counts[1])} ${cell(counts[2])}   ${level.axis === undefined ? 'no axis' : 'axis at ' + level.axis}`);
    if (verbose) {
      console.log(`\n${id}, with Série and the mirror:`);
      counts[2].gestures.forEach((g, i) => console.log(`  ${String(i + 1).padStart(3)}. ${g}`));
    }
  }
  console.log(`\n${'level'.padEnd(26)} pieces floats     by hand with mirror  with Série`);
  for (const row of rows) console.log(row);
}
