import { GAPE_ANGLE } from '../sim/masonry';
import { MATERIALS, MATERIAL_LIST } from '../sim/materials';
import type { DesignMember } from '../sim/types';
import { F_DEBRIS, F_PRESS_ONLY, type World } from '../sim/world';
import type { Camera } from './camera';
import { LOAD_CRITICAL, MATERIAL_STYLE, loadColor, stressColor, type LoadView } from './themes';

type Ctx = CanvasRenderingContext2D;

/**
 * Stone is drawn as what it is: blocks as deep as the material, cut where each meets the next
 * so that an arch is a ring of voussoirs and a pier a stack of drums. A joint that has opened
 * shows its gap, and in the view of the efforts the line of thrust is drawn through the
 * stones: in the middle of a well-shaped arch, near the edge where a joint is about to open.
 */

const GAP = 'rgba(24, 18, 14, 0.9)';
/** A stone does not stretch: one whose two joints are further apart than this share of its length has been pulled apart. */
const PARTED = 1.03;
/** A joint that has turned further than this, rad, no longer gapes: the work has come apart there. Its wedge fades from the first angle to the second. */
const APART_FROM = 0.35;
const APART = 0.6;
/** How near its edge the thrust must be in a joint, from 0 in the middle to 1 at the edge, for the joint to be drawn open. */
const AT_REST = 0.5;
/** How wide the wedge of an open joint is drawn at most, for half its base, as a share of half the depth of the stone. */
const WEDGE_SHARE = 0.5;
/** For the picture being drawn: 1 for each stone that has been pulled apart. */
let parted = new Uint8Array(0);

/** Is this material laid as blocks? */
export const isStone = (mat: DesignMember['mat']): boolean => MATERIALS[mat].pressOnly === true;

/**
 * One block between two points of the screen. Each end is cut along a direction given as the
 * vector from the middle of the joint to its left-hand corner (left of the way from 1 to 2).
 */
function block(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, c1x: number, c1y: number, c2x: number, c2y: number): void {
  corners[0] = x1 + c1x;
  corners[1] = y1 + c1y;
  corners[2] = x2 + c2x;
  corners[3] = y2 + c2y;
  corners[4] = x2 - c2x;
  corners[5] = y2 - c2y;
  corners[6] = x1 - c1x;
  corners[7] = y1 - c1y;
  ctx.beginPath();
  ctx.moveTo(corners[0], corners[1]);
  ctx.lineTo(corners[2], corners[3]);
  ctx.lineTo(corners[4], corners[5]);
  ctx.lineTo(corners[6], corners[7]);
  ctx.closePath();
}
/** The corners of the block last traced, on the screen: its left-hand side from end to end, then its right-hand side back. */
const corners = new Float64Array(8);

/**
 * The cut of a block at one of its ends, in metres (y up): square to the block where it ends
 * alone, along the bisector where it carries on into another. `ux, uy` is the way along the
 * block from its first end to its second, `wx, wy` the way along the neighbour, away from the
 * joint (or towards it, at the first end), and `half` half the depth.
 */
function cut(ux: number, uy: number, wx: number | null, wy: number, half: number): [number, number] {
  if (wx === null) return [-uy * half, ux * half];
  let tx = ux + wx;
  let ty = uy + wy;
  const t = Math.hypot(tx, ty);
  if (t < 1e-6) return [-uy * half, ux * half];
  tx /= t;
  ty /= t;
  // The joint is longer than the block is deep by what the bend asks, up to a point.
  const along = Math.max(0.6, tx * ux + ty * uy);
  return [(-ty * half) / along, (tx * half) / along];
}

interface Look {
  fill: string;
  edge: string;
  /** The light that catches the upper edge of a block. */
  accent?: string;
  alpha?: number;
  highlight?: boolean;
  /** The glow of a stone whose joint is about to open, 0 to 1. */
  alert?: number;
}

function paint(ctx: Ctx, s: number, look: Look): void {
  if (look.alpha !== undefined) ctx.globalAlpha = look.alpha;
  if (look.alert) {
    ctx.strokeStyle = `rgba(255, 70, 60, ${0.6 * look.alert})`;
    ctx.lineWidth = Math.max(6, s * 0.22);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  if (look.highlight) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(4, s * 0.16);
    ctx.stroke();
  }
  ctx.fillStyle = look.fill;
  ctx.fill();
  ctx.strokeStyle = look.edge;
  ctx.lineWidth = Math.max(1, s * 0.045);
  ctx.lineJoin = 'round';
  ctx.stroke();
  if (look.accent && s > 7) {
    // The side of the block that faces the sky catches the light; an upright block, its left side.
    const top = corners[1] + corners[3] < corners[5] + corners[7] - 1 || (Math.abs(corners[1] + corners[3] - corners[5] - corners[7]) <= 1 && corners[0] + corners[2] < corners[4] + corners[6]) ? 0 : 4;
    const inset = Math.max(1.2, s * 0.07);
    const ax = corners[top];
    const ay = corners[top + 1];
    const bx = corners[top + 2];
    const by = corners[top + 3];
    // Towards the middle of the block.
    const mx = (corners[0] + corners[2] + corners[4] + corners[6]) / 4 - (ax + bx) / 2;
    const my = (corners[1] + corners[3] + corners[5] + corners[7]) / 4 - (ay + by) / 2;
    const ml = Math.hypot(mx, my) || 1;
    const ox = (mx / ml) * inset;
    const oy = (my / ml) * inset;
    const dx = bx - ax;
    const dy = by - ay;
    ctx.strokeStyle = look.accent;
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(ax + ox + dx * 0.12, ay + oy + dy * 0.12);
    ctx.lineTo(ax + ox + dx * 0.88, ay + oy + dy * 0.88);
    ctx.stroke();
  }
  if (look.alpha !== undefined) ctx.globalAlpha = 1;
}

/** The stones of a bridge being drawn, before any test. */
export function drawStoneDesign(ctx: Ctx, cam: Camera, members: DesignMember[], options: { alpha?: number; selected?: number; old?: boolean } = {}): void {
  // Which stone carries on into which: at each point, the two that lie most nearly in line.
  const ends = new Map<string, { m: number; fx: number; fy: number }[]>();
  let any = false;
  members.forEach((m, i) => {
    if (!isStone(m.mat)) return;
    any = true;
    const l = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) || 1;
    const ux = (m.x2 - m.x1) / l;
    const uy = (m.y2 - m.y1) / l;
    for (const [key, fx, fy] of [
      [m.x1 + ',' + m.y1, ux, uy],
      [m.x2 + ',' + m.y2, -ux, -uy],
    ] as [string, number, number][]) {
      const list = ends.get(key);
      if (list) list.push({ m: i, fx, fy });
      else ends.set(key, [{ m: i, fx, fy }]);
    }
  });
  if (!any) return;
  /** The way along the neighbour of stone `i` at a point, pointing away from the point; null if it has none. */
  const next = (key: string, i: number, fx: number, fy: number): [number, number] | null => {
    let best: [number, number] | null = null;
    let bestCos = -0.5;
    for (const e of ends.get(key) ?? []) {
      if (e.m === i) continue;
      const cos = e.fx * fx + e.fy * fy;
      if (cos < bestCos) {
        bestCos = cos;
        best = [e.fx, e.fy];
      }
    }
    return best;
  };
  const s = cam.scale;
  // What stands upright first: a post is seen to stand on the ring that carries it, not to run through it.
  for (const standing of [true, false]) {
    members.forEach((m, i) => {
      if (!isStone(m.mat) || upright(m.x2 - m.x1, m.y2 - m.y1) !== standing) return;
      const style = MATERIAL_STYLE[m.mat];
      const half = (MATERIALS[m.mat].depth ?? 0.5) / 2;
      const l = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) || 1;
      const ux = (m.x2 - m.x1) / l;
      const uy = (m.y2 - m.y1) / l;
      const before = next(m.x1 + ',' + m.y1, i, ux, uy);
      const after = next(m.x2 + ',' + m.y2, i, -ux, -uy);
      // At the first end the neighbour's way points back from the joint: turned round, it is the way into the block.
      const [c1x, c1y] = cut(ux, uy, before ? -before[0] : null, before ? -before[1] : 0, half);
      const [c2x, c2y] = cut(ux, uy, after ? after[0] : null, after ? after[1] : 0, half);
      block(ctx, cam.sx(m.x1), cam.sy(m.y1), cam.sx(m.x2), cam.sy(m.y2), c1x * s, -c1y * s, c2x * s, -c2y * s);
      paint(ctx, s, { fill: options.old ? '#b9ad98' : tint(style.fill, i), edge: style.edge, accent: style.accent, alpha: options.alpha, highlight: options.selected === i });
    });
  }
}

/** Is a stone laid upright, as in a post or a pier, rather than along a ring or a course? */
const upright = (dx: number, dy: number): boolean => Math.abs(dx) < 0.3 * Math.abs(dy);

/** No two blocks come out of the quarry quite the same colour: a shade lighter or darker, by the place in the work. */
function tint(fill: string, i: number): string {
  const shade = SHADES[(i * 7 + (i >> 2)) % SHADES.length];
  if (shade === 0) return fill;
  const key = fill + shade;
  let made = tints.get(key);
  if (!made) {
    const n = parseInt(fill.slice(1), 16);
    const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + shade)));
    made = `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
    tints.set(key, made);
  }
  return made;
}
const SHADES = [0, -7, 5, -3, 8, 0, -10, 3];
const tints = new Map<string, string>();

/** The joints of a design where only stones meet: a small mark is enough, the cut of the blocks shows them. */
export function stoneJoints(members: readonly DesignMember[]): Set<string> {
  const stone = new Set<string>();
  const other = new Set<string>();
  for (const m of members) {
    const set = isStone(m.mat) ? stone : other;
    set.add(m.x1 + ',' + m.y1).add(m.x2 + ',' + m.y2);
  }
  for (const key of other) stone.delete(key);
  return stone;
}

/** The mark of a joint between stones on the plan: where a post or another stone can be set. */
export function drawStoneJoint(ctx: Ctx, scale: number, x: number, y: number, alpha = 1): void {
  ctx.globalAlpha = alpha;
  const r = Math.max(1.6, scale * 0.075);
  ctx.fillStyle = 'rgba(70, 54, 34, 0.9)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 248, 232, 0.95)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

const nodeKinds = new WeakMap<World, { nodes: number; members: number; only: Uint8Array; shared: Uint8Array }>();
/** What meets at each joint of a bridge under test: `only`, 1 where only stones do and the joint is free; `shared`, 1 where something that is not stone does too. */
function kindsOf(world: World): { only: Uint8Array; shared: Uint8Array } {
  let kept = nodeKinds.get(world);
  if (!kept || kept.nodes !== world.nNodes || kept.members !== world.nMembers) {
    const only = new Uint8Array(world.nNodes);
    const shared = new Uint8Array(world.nNodes);
    for (let m = 0; m < world.nMembers; m++) {
      const mark = world.mFlags[m] & F_PRESS_ONLY ? only : shared;
      mark[world.ma[m]] = 1;
      mark[world.mb[m]] = 1;
    }
    for (let i = 0; i < only.length; i++) only[i] = only[i] && !shared[i] && !world.fixed[i] ? 1 : 0;
    kept = { nodes: world.nNodes, members: world.nMembers, only, shared };
    nodeKinds.set(world, kept);
  }
  return kept;
}

/** For each joint of a bridge under test: 1 where only stones meet, and nothing else needs showing. */
export function stoneOnlyNodes(world: World): Uint8Array {
  return kindsOf(world).only;
}

/** The stones of a bridge under test: their load or their effort, the joints that have opened, the line of thrust. */
export function drawStoneWorld(ctx: Ctx, cam: Camera, world: World, view: LoadView, loads: Float64Array, selected: number, gain: readonly [number, number, number] | null, beat = 1): void {
  const joints = world.masonry;
  const { x, y, ma, mb, mMat, mFlags, mBroken, mL0 } = world;
  const s = cam.scale;
  // In the engine a stone that is pulled holds nothing, and its two joints go their own ways. It is then no longer
  // one block between them: it has come apart, and what is left of it goes with each joint.
  if (parted.length < world.nMembers) parted = new Uint8Array(world.nMembers + 64);
  const { shared } = kindsOf(world);
  for (let m = 0; m < world.nMembers; m++) {
    parted[m] = !mBroken[m] && mFlags[m] & F_PRESS_ONLY && Math.hypot(x[mb[m]] - x[ma[m]], y[mb[m]] - y[ma[m]]) > mL0[m] * PARTED ? 1 : 0;
  }
  let any = false;
  for (const standing of [true, false]) {
    for (let m = 0; m < world.nMembers; m++) {
      if (mBroken[m] || !(mFlags[m] & F_PRESS_ONLY)) continue;
      any = true;
      const a = ma[m];
      const b = mb[m];
      // Out of the work: a piece of a stone that broke, or a stone that has come apart.
      const loose = (mFlags[m] & F_DEBRIS) !== 0 || parted[m] === 1;
      // What stands upright first, what has fallen last.
      if ((!loose && upright(x[b] - x[a], y[b] - y[a])) !== standing) continue;
      const mat = MATERIAL_LIST[mMat[m]];
      const style = MATERIAL_STYLE[mat.id];
      const half = (mat.depth ?? 0.5) / 2;
      const l = Math.hypot(x[b] - x[a], y[b] - y[a]) || 1;
      const ux = (x[b] - x[a]) / l;
      const uy = (y[b] - y[a]) / l;
      const plain = view === 'off' || loose;
      const fill = plain ? tint(loose && view !== 'off' ? '#9a958c' : style.fill, world.mSource[m]) : view === 'load' ? loadColor(loads[m], gain) : stressColor(loads[m], -1, gain);
      // As for any piece about to give way: a stone whose joint is at the point of opening glows.
      const alert = !plain && loads[m] >= LOAD_CRITICAL ? (0.45 + 0.55 * beat) * Math.min(1, (loads[m] - LOAD_CRITICAL) / (1 - LOAD_CRITICAL) + 0.4) : undefined;
      const look: Look = { fill, edge: plain ? style.edge : 'rgba(30, 30, 40, 0.55)', accent: plain ? style.accent : undefined, highlight: selected === m, alert };
      const nx = -uy * half * s;
      const ny = -ux * half * s;
      if (parted[m]) {
        // Half a block on each joint, square at both ends. Not on a joint of the road, though: what is left of a post
        // that has come away from the road fell with the arch, it does not float down the river with the deck.
        const h = mL0[m] / 2;
        if (!shared[a]) {
          block(ctx, cam.sx(x[a]), cam.sy(y[a]), cam.sx(x[a] + ux * h), cam.sy(y[a] + uy * h), nx, ny, nx, ny);
          paint(ctx, s, look);
        }
        if (!shared[b]) {
          block(ctx, cam.sx(x[b] - ux * h), cam.sy(y[b] - uy * h), cam.sx(x[b]), cam.sy(y[b]), nx, ny, nx, ny);
          paint(ctx, s, look);
        }
        continue;
      }
      let c1: [number, number] = [-uy * half, ux * half];
      let c2 = c1;
      if (joints && !loose && 2 * m + 1 < joints.jointAt.length) {
        for (let side = 0; side < 2; side++) {
          const j = joints.jointAt[2 * m + side];
          if (j < 0 || joints.i[j] < 0) continue;
          // A neighbour that has come apart is cut square, and so is this end.
          if (parted[joints.m1[j] === m ? joints.m2[j] : joints.m1[j]]) continue;
          // The far end of the neighbour, and the way along it away from the joint.
          const node = joints.j[j];
          const far = joints.m1[j] === m ? joints.k[j] : joints.i[j];
          const fl = Math.hypot(x[far] - x[node], y[far] - y[node]) || 1;
          const wx = (x[far] - x[node]) / fl;
          const wy = (y[far] - y[node]) / fl;
          if (side === 0) c1 = cut(ux, uy, -wx, -wy, half);
          else c2 = cut(ux, uy, wx, wy, half);
        }
      }
      block(ctx, cam.sx(x[a]), cam.sy(y[a]), cam.sx(x[b]), cam.sy(y[b]), c1[0] * s, -c1[1] * s, c2[0] * s, -c2[1] * s);
      paint(ctx, s, look);
    }
  }
  if (!any || !joints) return;

  // Joints that have opened: a wedge of shadow on the side where the stones have parted.
  ctx.fillStyle = GAP;
  for (let j = 0; j < joints.n; j++) {
    const open = Math.abs(joints.open[j]);
    // A joint gapes while the two stones still lean on each other; once they have come apart there is no joint to show.
    if (open < GAPE_ANGLE || open >= APART || parted[joints.m2[j]] || (joints.m1[j] >= 0 && parted[joints.m1[j]])) continue;
    // And it gapes because the thrust has gone to its edge: stones that lie where they fell push nothing through theirs.
    const pushed = Math.abs(joints.lean[j]);
    if (pushed <= AT_REST) continue;
    ctx.globalAlpha = Math.min(1, (pushed - AT_REST) / (1 - AT_REST) / 0.6) * (open > APART_FROM ? (APART - open) / (APART - APART_FROM) : 1);
    const node = joints.j[j];
    const k = joints.k[j];
    const i = joints.i[j];
    // The left-hand normal of the way through the joint, and the way itself.
    let tx = x[k] - (i >= 0 ? x[i] : x[node]);
    let ty = y[k] - (i >= 0 ? y[i] : y[node]);
    const t = Math.hypot(tx, ty) || 1;
    tx /= t;
    ty /= t;
    const half = joints.half[j];
    // The thrust has gone to one edge: the joint gapes at the other.
    const side = joints.lean[j] >= 0 ? -1 : 1;
    const hx = x[node] + side * -ty * half;
    const hy = y[node] + side * tx * half;
    const px = x[node] - side * -ty * half;
    const py = y[node] - side * tx * half;
    // Wider than it is while it is narrow, so that it can be seen: a finger's width at the edge of a stone would be a
    // hairline on the screen. Never more than half the depth of the stone, unless the gap itself is.
    const wide = Math.max(Math.min(half * WEDGE_SHARE, Math.max(0.09, open * 2 * half * 6)), open * half);
    ctx.beginPath();
    ctx.moveTo(cam.sx(px), cam.sy(py));
    ctx.lineTo(cam.sx(hx - tx * wide), cam.sy(hy - ty * wide));
    ctx.lineTo(cam.sx(hx + tx * wide), cam.sy(hy + ty * wide));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (view !== 'kind') return;
  // The line of thrust: through each stone from where it passes one joint to where it passes the next.
  const at = (m: number, side: number): [number, number] => {
    const node = side === 0 ? ma[m] : mb[m];
    const j = 2 * m + 1 < joints.jointAt.length ? joints.jointAt[2 * m + side] : -1;
    if (j < 0) return [x[node], y[node]];
    const k = joints.k[j];
    const i = joints.i[j];
    let tx = x[k] - (i >= 0 ? x[i] : x[node]);
    let ty = y[k] - (i >= 0 ? y[i] : y[node]);
    const t = Math.hypot(tx, ty) || 1;
    tx /= t;
    ty /= t;
    const off = joints.lean[j] * joints.half[j];
    return [x[node] - ty * off, y[node] + tx * off];
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, width] of [
    ['rgba(20, 24, 36, 0.75)', Math.max(4, s * 0.16)],
    ['rgba(255, 255, 255, 0.96)', Math.max(2, s * 0.08)],
  ] as [string, number][]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let m = 0; m < world.nMembers; m++) {
      if (mBroken[m] || !(mFlags[m] & F_PRESS_ONLY) || mFlags[m] & F_DEBRIS || parted[m]) continue;
      const [x1, y1] = at(m, 0);
      const [x2, y2] = at(m, 1);
      ctx.moveTo(cam.sx(x1), cam.sy(y1));
      ctx.lineTo(cam.sx(x2), cam.sy(y2));
    }
    ctx.stroke();
  }
}
