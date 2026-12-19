import { MATERIALS, type MaterialId } from '../sim/materials';
import type { DesignMember } from '../sim/types';
import type { World } from '../sim/world';

/** Where in a work of stone a joint lies, in words a builder would use. */
export type JointPlace =
  /** In the ring of an arch: near its top, on its slope, where it springs from the rock, or from the head of a pier. */
  | 'crown'
  | 'haunch'
  | 'springing'
  | 'impost'
  /** In a pier or a post: between two of its stones, or where it stands on the rock. */
  | 'column'
  | 'foot';

export interface OpenedJoint {
  /** Where the joint is on the plan. */
  x: number;
  y: number;
  place: JointPlace;
  /** The stone of the joint: the lesser of the two, as the joint is no deeper than it. */
  mat: MaterialId;
}

const upright = (m: DesignMember): boolean => Math.abs(m.x2 - m.x1) < 0.3 * Math.abs(m.y2 - m.y1);

/**
 * The joint a fall began with, when it began with a joint (see `Masonry.cause`). Where the first
 * thing to happen was a break, the joint is only to blame if what broke was the road or a stone:
 * the ring had sagged, the road followed it down and snapped. `members` are the pieces the world
 * was built from, in order.
 */
export function openedJoint(world: World, members: readonly DesignMember[]): OpenedJoint | null {
  const joints = world.masonry;
  if (!joints || joints.cause < 0) return null;
  if (joints.causeAtBreak) {
    const broken = members[world.breaks[0]?.source ?? -1];
    if (!broken || !(broken.mat === 'road' || MATERIALS[broken.mat].pressOnly)) return null;
  }
  const b = joints.cause;
  const m2 = joints.m2[b];
  const m1 = joints.m1[b];
  const two = members[world.mSource[m2]];
  if (!two) return null;
  const one = m1 >= 0 ? members[world.mSource[m1]] : undefined;
  const j = joints.j[b];
  const at = world.ma[m2] === j ? { x: two.x1, y: two.y1 } : { x: two.x2, y: two.y2 };
  const mat = one && (one.mat === 'stone' || two.mat !== 'stone') ? one.mat : two.mat;
  let place: JointPlace;
  if (!one) place = upright(two) ? 'foot' : 'springing';
  else if (upright(one) && upright(two)) place = 'column';
  else if (upright(one) !== upright(two)) place = 'impost';
  else {
    // The slope of the ring there, from the far end of one stone to the far end of the other.
    const far = (m: DesignMember) => (Math.hypot(m.x1 - at.x, m.y1 - at.y) < 1e-6 ? { x: m.x2, y: m.y2 } : { x: m.x1, y: m.y1 });
    const p = far(one);
    const q = far(two);
    const slope = Math.abs(q.y - p.y) / Math.max(1e-6, Math.abs(q.x - p.x));
    place = slope < 0.12 ? 'crown' : 'haunch';
  }
  return { ...at, place, mat };
}

/** A ring that beats around the joint a fall began with, on the plan. */
export function drawOpenedMark(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number, clock: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
  const r = Math.max(14, scale * 0.9);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(255, 60, 60, ${0.35 + 0.45 * pulse})`;
  ctx.lineWidth = Math.max(5, scale * 0.28);
  ctx.beginPath();
  ctx.arc(sx, sy, r * (0.9 + 0.2 * pulse), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 60, 60, ${0.5 + 0.4 * pulse})`;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(4, scale * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
