import { FLOAT_DROP, FLOAT_RADIUS, MATERIALS, MATERIAL_LIST, type MaterialId } from '../sim/materials';
import type { DesignMember, Vec2 } from '../sim/types';
import { F_DEBRIS, F_DECK, F_LOCKED, F_TENSION_ONLY, type World } from '../sim/world';
import type { Camera } from './camera';
import { drawPiston } from './draw-port';
import { drawStoneDesign, drawStoneJoint, drawStoneWorld, stoneJoints, stoneOnlyNodes } from './draw-stone';
import { LOAD_CRITICAL, MATERIAL_STYLE, loadColor, stressColor, type LoadView } from './themes';

/** The order the materials are drawn in, back to front: cables behind the bars, the deck over everything. */
const DRAW_ORDER: MaterialId[] = ['cable', 'maincable', 'wood', 'steel', 'girder', 'piston', 'damper', 'road'];
const NODE_FILL = '#f5f7fb';
const NODE_EDGE = '#232834';
const ANCHOR = '#ff6b4a';

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Offset (in pixels) that moves a deck band below its node line, or a girder below the deck. */
function below(x1: number, y1: number, x2: number, y2: number, dist: number): [number, number] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx * dist, ny * dist];
}

/**
 * The body of a damper: what has been drawn so far is its rod, from joint to joint; a cylinder three
 * times as thick covers the first three fifths of it, closed by a collar where the rod comes out.
 */
function cylinder(ctx: CanvasRenderingContext2D, scale: number, x1: number, y1: number, x2: number, y2: number, fill: string, edge: string, accent: string | null): void {
  const width = Math.max(5, scale * 0.3);
  const rim = Math.max(1.2, scale * 0.03);
  const ax = x1 + (x2 - x1) * 0.08;
  const ay = y1 + (y2 - y1) * 0.08;
  const bx = x1 + (x2 - x1) * 0.62;
  const by = y1 + (y2 - y1) * 0.62;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = edge;
  ctx.lineWidth = width + rim * 2;
  line(ctx, ax, ay, bx, by);
  ctx.strokeStyle = fill;
  ctx.lineWidth = width;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  line(ctx, ax + ux * rim, ay + uy * rim, bx - ux * rim, by - uy * rim);
  if (accent && scale > 10) {
    // A glint along the barrel, and the collar.
    const [hx, hy] = below(ax, ay, bx, by, -width * 0.22);
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1, width * 0.18);
    line(ctx, ax + ux * rim * 2 + hx, ay + uy * rim * 2 + hy, bx - ux * rim * 3 + hx, by - uy * rim * 3 + hy);
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, rim);
    const cx = bx - ux * width * 0.35;
    const cy = by - uy * width * 0.35;
    line(ctx, cx - uy * width * 0.5, cy + ux * width * 0.5, cx + uy * width * 0.5, cy - ux * width * 0.5);
  }
  ctx.lineCap = 'round';
}

export interface MemberLook {
  /** Draw in load colours instead of material colours. */
  stress?: string;
  /** From 0 to 1: a glow around a piece that is about to give way. */
  alert?: number;
  alpha?: number;
  /** Girder sharing its joints with a deck member: drawn just under it. */
  under?: boolean;
  /** Rest length divided by current length, for cables hanging slack. */
  slack?: number;
  highlight?: boolean;
  /** Thickness of the snow lying on a deck member, m. */
  snow?: number;
  /** A piece of a bridge that was there before the player: weathered, to tell it from what is added. */
  old?: boolean;
  /** A cable bent around a boulder: it runs to (x1, y1), round the circle to (x2, y2), and on. All in screen points. */
  around?: { x1: number; y1: number; x2: number; y2: number; cx: number; cy: number; r: number; from: number; to: number; ccw: boolean };
  /** A piston: the length of its barrel on the screen, and whether it has stalled. */
  barrel?: number;
  stalled?: boolean;
}

/** Wood that has stood a hundred years in the weather. */
const OLD_WOOD = { fill: '#a89682', edge: '#63564a', accent: '#c4b6a4' };

/** Thickness of the layer drawn for a snow load of `load` kg per metre of deck. */
export function snowDepth(load: number | undefined): number {
  return load ? 0.07 + (load / 150) * 0.1 : 0;
}

/** Draws one member between two screen points. */
export function drawMember(ctx: CanvasRenderingContext2D, scale: number, mat: MaterialId, x1: number, y1: number, x2: number, y2: number, look: MemberLook = {}): void {
  // A piston is a barrel and a rod, not a bar: it has a drawing of its own.
  if (mat === 'piston') return drawPiston(ctx, scale, x1, y1, x2, y2, look);
  const style = look.old && mat === 'wood' ? { ...MATERIAL_STYLE.wood, ...OLD_WOOD } : MATERIAL_STYLE[mat];
  const rope = MATERIALS[mat].tensionOnly;
  const width = Math.max(mat === 'cable' ? 1.6 : 3, style.width * scale);
  const edge = Math.max(1.2, scale * 0.03);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (look.alpha !== undefined) ctx.globalAlpha = look.alpha;

  if (mat === 'road') {
    const [ox, oy] = below(x1, y1, x2, y2, width / 2);
    if (look.highlight) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = width + edge * 2 + 6;
      line(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy);
    }
    if (look.alert) {
      ctx.strokeStyle = `rgba(255, 70, 60, ${0.6 * look.alert})`;
      ctx.lineWidth = width + edge * 2 + Math.max(6, scale * 0.22);
      line(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy);
    }
    ctx.strokeStyle = style.edge;
    ctx.lineWidth = width + edge * 2;
    line(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy);
    ctx.strokeStyle = look.stress ?? style.fill;
    ctx.lineWidth = width;
    line(ctx, x1 + ox, y1 + oy, x2 + ox, y2 + oy);
    if (!look.stress) {
      // Lane marking on the running surface.
      const [tx, ty] = below(x1, y1, x2, y2, Math.max(1, width * 0.12));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = Math.max(1, scale * 0.045);
      ctx.lineCap = 'butt';
      line(ctx, x1 + tx, y1 + ty, x2 + tx, y2 + ty);
      ctx.lineCap = 'round';
    }
    if (look.snow) {
      // Snow lies on the running surface, which is the line between the joints.
      const depth = look.snow * scale;
      const [sx, sy] = below(x1, y1, x2, y2, -depth * 0.5);
      ctx.strokeStyle = '#c9d6e4';
      ctx.lineWidth = depth + Math.max(1, scale * 0.03);
      line(ctx, x1 + sx, y1 + sy, x2 + sx, y2 + sy);
      ctx.strokeStyle = '#f7fafd';
      ctx.lineWidth = depth;
      line(ctx, x1 + sx, y1 + sy - Math.max(0.5, scale * 0.012), x2 + sx, y2 + sy - Math.max(0.5, scale * 0.012));
    }
  } else {
    let ox = 0;
    let oy = 0;
    if (look.under) [ox, oy] = below(x1, y1, x2, y2, MATERIAL_STYLE.road.width * scale + width * 0.7);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(x1 + ox, y1 + oy);
      if (look.around) {
        const a = look.around;
        ctx.lineTo(a.x1, a.y1);
        ctx.arc(a.cx, a.cy, a.r, a.from, a.to, a.ccw);
        ctx.lineTo(x2, y2);
      } else if (look.slack && look.slack > 1.0005) {
        // A slack cable hangs in a shallow parabola of the right length.
        const d = Math.hypot(x2 - x1, y2 - y1);
        const sag = Math.sqrt((3 * d * d * (look.slack - 1)) / 8);
        ctx.quadraticCurveTo((x1 + x2) / 2 + ox, (y1 + y2) / 2 + oy + 2 * sag, x2 + ox, y2 + oy);
      } else {
        ctx.lineTo(x2 + ox, y2 + oy);
      }
      ctx.stroke();
    };
    if (look.highlight) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = width + edge * 2 + 6;
      path();
    }
    if (look.alert) {
      ctx.strokeStyle = `rgba(255, 70, 60, ${0.6 * look.alert})`;
      ctx.lineWidth = width + edge * 2 + Math.max(6, scale * 0.22);
      path();
    }
    ctx.strokeStyle = style.edge;
    ctx.lineWidth = width + edge * 2;
    path();
    ctx.strokeStyle = look.stress ?? style.fill;
    ctx.lineWidth = width;
    path();
    if (mat === 'damper') cylinder(ctx, scale, x1 + ox, y1 + oy, x2 + ox, y2 + oy, look.stress ?? style.fill, style.edge, look.stress ? null : style.accent);
    else if (!look.stress && !rope && scale > 14) {
      ctx.strokeStyle = style.accent;
      ctx.lineWidth = Math.max(1, width * 0.22);
      ctx.globalAlpha = (look.alpha ?? 1) * 0.7;
      const [hx, hy] = below(x1, y1, x2, y2, -width * 0.18);
      ctx.beginPath();
      ctx.moveTo(x1 + ox + hx, y1 + oy + hy);
      ctx.lineTo(x2 + ox + hx, y2 + oy + hy);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawNode(ctx: CanvasRenderingContext2D, scale: number, x: number, y: number, anchor: boolean, alpha = 1): void {
  ctx.globalAlpha = alpha;
  if (anchor) {
    const r = Math.max(6, scale * 0.27);
    ctx.fillStyle = NODE_EDGE;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ANCHOR;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3ee';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Never smaller than a dot one can see; but on a long bridge seen whole, where joints stand a
    // few points apart, small enough not to run into one another like beads on a string.
    const r = Math.max(Math.min(3.2, scale * 0.36), scale * 0.15);
    ctx.fillStyle = NODE_EDGE;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NODE_FILL;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Draws a float hanging under the joint at screen point (x, jointY). */
export function drawFloat(ctx: CanvasRenderingContext2D, scale: number, x: number, jointY: number, alpha = 1): void {
  const r = FLOAT_RADIUS * scale;
  const y = jointY + FLOAT_DROP * scale;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = Math.max(2, scale * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, jointY);
  ctx.lineTo(x, y - r * 0.9);
  ctx.moveTo(x - r * 0.45, y - r * 0.8);
  ctx.lineTo(x + r * 0.45, y - r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, '#ffc15e');
  g.addColorStop(1, '#e8833a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r - Math.max(1.5, scale * 0.05), 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r - Math.max(1.5, scale * 0.05), 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(x - r, y - r * 0.16, r * 2, r * 0.32);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function slotKey(a: number, b: number): number {
  return a < b ? a * 100000 + b : b * 100000 + a;
}

/** Draws a bridge at rest, straight from its design. */
export function drawDesign(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  members: DesignMember[],
  floats: Vec2[],
  anchors: Vec2[],
  options: { alpha?: number; selected?: number; ghost?: boolean; snow?: number; old?: boolean } = {},
): void {
  const s = cam.scale;
  if (options.ghost) {
    ctx.setLineDash([Math.max(4, s * 0.22), Math.max(4, s * 0.18)]);
    ctx.lineCap = 'round';
    for (const m of members) {
      ctx.strokeStyle = MATERIALS[m.mat].tensionOnly ? 'rgba(20, 30, 50, 0.75)' : m.mat === 'road' ? 'rgba(255, 255, 255, 0.95)' : m.mat === 'steel' ? 'rgba(190, 215, 245, 0.95)' : m.mat === 'girder' ? 'rgba(150, 226, 236, 0.95)' : 'rgba(255, 214, 160, 0.95)';
      if (m.mat === 'damper') ctx.strokeStyle = 'rgba(255, 226, 130, 0.95)';
      // A great block is told from a plain stone by the weight of its line.
      ctx.lineWidth = Math.max(2, s * (m.mat === 'road' || m.mat === 'maincable' || m.mat === 'girder' ? 0.16 : m.mat === 'ashlar' ? 0.3 : 0.1));
      line(ctx, cam.sx(m.x1), cam.sy(m.y1), cam.sx(m.x2), cam.sy(m.y2));
    }
    ctx.setLineDash([]);
    return;
  }
  const decks = new Set<string>();
  for (const m of members) if (m.mat === 'road') decks.add(m.x1 + ',' + m.y1 + ',' + m.x2 + ',' + m.y2).add(m.x2 + ',' + m.y2 + ',' + m.x1 + ',' + m.y1);
  for (const f of floats) drawFloat(ctx, s, cam.sx(f.x), cam.sy(f.y), options.alpha);
  drawStoneDesign(ctx, cam, members, options);
  for (const mat of DRAW_ORDER) {
    members.forEach((m, i) => {
      if (m.mat !== mat) return;
      drawMember(ctx, s, mat, cam.sx(m.x1), cam.sy(m.y1), cam.sx(m.x2), cam.sy(m.y2), {
        alpha: options.alpha,
        under: mat !== 'road' && decks.has(m.x1 + ',' + m.y1 + ',' + m.x2 + ',' + m.y2),
        highlight: options.selected === i,
        snow: mat === 'road' ? options.snow : undefined,
        old: options.old,
        // The barrel of a piston is as long as the piston at its shortest.
        barrel: mat === 'piston' ? 0.9 * (Math.hypot(m.x2 - m.x1, m.y2 - m.y1) + Math.min(0, m.stroke ?? 0)) * s : undefined,
      });
    });
  }
  const seen = new Set<string>();
  const isAnchor = new Set(anchors.map((a) => a.x + ',' + a.y));
  const masonry = stoneJoints(members);
  for (const m of members) {
    for (const [x, y] of [
      [m.x1, m.y1],
      [m.x2, m.y2],
    ]) {
      const key = x + ',' + y;
      if (seen.has(key) || isAnchor.has(key)) continue;
      seen.add(key);
      if (masonry.has(key)) drawStoneJoint(ctx, s, cam.sx(x), cam.sy(y), options.alpha);
      else drawNode(ctx, s, cam.sx(x), cam.sy(y), false, options.alpha);
    }
  }
}

export function drawAnchors(ctx: CanvasRenderingContext2D, cam: Camera, anchors: Vec2[]): void {
  for (const a of anchors) drawNode(ctx, cam.scale, cam.sx(a.x), cam.sy(a.y), true);
}

const loadScratch = { values: new Float64Array(0) };
/** Where a cable bent around a boulder runs, in metres. */
const bend = { x1: 0, y1: 0, x2: 0, y2: 0, cx: 0, cy: 0, r: 0, from: 0, to: 0, ccw: true };

/**
 * Draws the bridge as it currently is in the simulation. `view` says what its colours show;
 * `beat` (0 to 1) is where the glow of the pieces about to give way is in its pulse.
 */
export function drawWorld(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  world: World,
  view: LoadView,
  selected: number,
  gain: readonly [number, number, number] | null = null,
  snow = 0,
  beat = 1,
): void {
  const s = cam.scale;
  const { x, y, ma, mb, mMat, mFlags, mBroken, mUtil, mForce, mLen, mL0 } = world;

  for (let i = 0; i < world.nNodes; i++) {
    if (world.floatR[i] > 0) drawFloat(ctx, s, cam.sx(x[i]), cam.sy(y[i]));
  }

  // The load of each piece; bending shows on the deck members either side of each joint.
  if (loadScratch.values.length < world.nMembers) loadScratch.values = new Float64Array(world.nMembers + 64);
  const loads = loadScratch.values;
  if (view !== 'off') world.memberLoads(loads);
  const decks = new Set<number>();
  for (let m = 0; m < world.nMembers; m++) {
    if (!mBroken[m] && mFlags[m] & F_DECK && !(mFlags[m] & F_DEBRIS)) decks.add(slotKey(ma[m], mb[m]));
  }

  drawStoneWorld(ctx, cam, world, view, loads, selected, gain, beat);
  const pistons = world.hydraulics;
  for (const mat of DRAW_ORDER) {
    const matIndex = MATERIALS[mat].index;
    for (let m = 0; m < world.nMembers; m++) {
      if (mBroken[m] || mMat[m] !== matIndex) continue;
      const a = ma[m];
      const b = mb[m];
      const flags = mFlags[m];
      const look: MemberLook = { highlight: selected === m, old: (flags & F_LOCKED) !== 0 };
      const piston = pistons && pistons.pistonOf[m] ? pistons.pistons[pistons.pistonOf[m] - 1] : null;
      if (piston) {
        look.barrel = 0.9 * (piston.closed + Math.min(0, piston.stroke)) * s;
        look.stalled = piston.stalled;
      }
      if (flags & F_TENSION_ONLY) {
        look.slack = mL0[m] / mLen[m];
        // On the screen y grows downwards: the angles change sign, and the way round with them.
        if (world.projectiles?.path(m, bend)) {
          look.around = { x1: cam.sx(bend.x1), y1: cam.sy(bend.y1), x2: cam.sx(bend.x2), y2: cam.sy(bend.y2), cx: cam.sx(bend.cx), cy: cam.sy(bend.cy), r: bend.r * s, from: -bend.from, to: -bend.to, ccw: bend.ccw };
        }
      }
      if (!(flags & F_DECK) && decks.has(slotKey(a, b))) look.under = true;
      if (view !== 'off') {
        const load = loads[m];
        // More than the pull or the push in it: the piece is bent, and that is what loads it most.
        const bent = load > mUtil[m];
        if (flags & F_DEBRIS) look.stress = '#8a8f99';
        else if (view === 'load') look.stress = loadColor(load, gain);
        else look.stress = stressColor(load, bent ? 0 : mForce[m] >= 0 ? 1 : -1, gain);
        if (load >= LOAD_CRITICAL && !(flags & F_DEBRIS)) look.alert = (0.45 + 0.55 * beat) * Math.min(1, (load - LOAD_CRITICAL) / (1 - LOAD_CRITICAL) + 0.4);
      }
      // Snow stays on the deck until the deck gives way.
      if (snow && flags & F_DECK && !(flags & F_DEBRIS)) look.snow = snow;
      drawMember(ctx, s, mat, cam.sx(x[a]), cam.sy(y[a]), cam.sx(x[b]), cam.sy(y[b]), look);
    }
  }
  const masonry = world.masonry ? stoneOnlyNodes(world) : null;
  for (let i = 0; i < world.nNodes; i++) {
    if (masonry?.[i]) continue;
    drawNode(ctx, s, cam.sx(x[i]), cam.sy(y[i]), world.fixed[i] === 1);
  }
}

/** Index of the member of the simulation nearest to a world point, or -1. */
export function pickWorldMember(world: World, wx: number, wy: number, reach: number): number {
  let best = reach;
  let found = -1;
  for (let m = 0; m < world.nMembers; m++) {
    if (world.mBroken[m] || world.mFlags[m] & F_DEBRIS) continue;
    const ax = world.x[world.ma[m]];
    const ay = world.y[world.ma[m]];
    const dx = world.x[world.mb[m]] - ax;
    const dy = world.y[world.mb[m]] - ay;
    let t = ((wx - ax) * dx + (wy - ay) * dy) / (dx * dx + dy * dy || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(wx - ax - t * dx, wy - ay - t * dy);
    if (d < best) {
      best = d;
      found = m;
    }
  }
  return found;
}

export function materialName(index: number): MaterialId {
  return MATERIAL_LIST[index].id;
}
