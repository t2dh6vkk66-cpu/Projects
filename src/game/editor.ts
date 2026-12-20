import type { LevelDef } from '../data/level-types';
import { countsPieces, refusal, within, type Refusal } from '../data/limits';
import { designCost, memberCost, sameSlot, splitLine } from '../sim/design';
import { FLOAT_COST, MATERIALS, type MaterialId } from '../sim/materials';
import { Terrain } from '../sim/terrain';
import type { Design, DesignMember, Vec2 } from '../sim/types';
import { Fittings } from './editor-port';

export type PlanIssue = 'length' | 'terrain' | 'zone' | 'bounds' | 'exists' | 'joint' | 'limit';

export interface Plan {
  parts: DesignMember[];
  ok: boolean;
  issue?: PlanIssue;
  /** Under the issue `limit`: what the site rations and how much is left, in words for the player. */
  refusal?: Refusal;
  /** Pieces the plan takes away: those of a hanging cable that is pulled further and hangs anew. */
  drops?: DesignMember[];
  /** Cost the plan would add to the bridge, €. */
  cost: number;
  /** Total length of the new members, m. */
  length: number;
  x2: number;
  y2: number;
}

const key = (x: number, y: number): string => x + ',' + y;

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/**
 * Members cut wherever they pass over a joint, so that they connect to it; null when there was
 * nothing to cut. A piece with a joint off the grid (a sloping deck) crosses no grid point that
 * matters: it stays whole.
 */
function cutAtJoints(members: DesignMember[], hasNode: (x: number, y: number) => boolean): DesignMember[] | null {
  const out: DesignMember[] = [];
  // The slots taken so far: two pieces never share one (see `sameSlot`).
  const taken = new Set<string>();
  const slot = (m: DesignMember): string => {
    const forward = m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 <= m.y2);
    return (forward ? `${m.x1},${m.y1},${m.x2},${m.y2}` : `${m.x2},${m.y2},${m.x1},${m.y1}`) + (MATERIALS[m.mat].deck ? 'd' : 's');
  };
  let changed = false;
  for (const m of members) {
    const dx = m.x2 - m.x1;
    const dy = m.y2 - m.y1;
    if (!Number.isInteger(m.x1) || !Number.isInteger(m.y1) || !Number.isInteger(m.x2) || !Number.isInteger(m.y2)) {
      out.push(m);
      taken.add(slot(m));
      continue;
    }
    const g = gcd(dx, dy);
    let start = 0;
    for (let i = 1; i <= g; i++) {
      const x = m.x1 + (dx / g) * i;
      const y = m.y1 + (dy / g) * i;
      if (i === g || hasNode(x, y)) {
        const piece: DesignMember = { x1: m.x1 + (dx / g) * start, y1: m.y1 + (dy / g) * start, x2: x, y2: y, mat: m.mat };
        if (i < g || start > 0) changed = true;
        const at = slot(piece);
        if (!taken.has(at)) {
          taken.add(at);
          out.push(piece);
        }
        start = i;
      }
    }
  }
  return changed ? out : null;
}

/** The bridge being drawn, with the rules of what may be built where. */
export class EditorModel {
  readonly level: LevelDef;
  readonly terrain: Terrain;
  members: DesignMember[] = [];
  floats: Vec2[] = [];
  /** What makes the bridge move, on its joints: counterweights, locks, hinges (see `editor-port.ts`). */
  readonly fittings: Fittings;
  cost = 0;
  /** Bumped on every change, so that views know when to refresh. */
  version = 0;
  /** The site's words for the last change it refused because it rations what was asked; null when the last change asked was not refused for that. */
  refusal: Refusal | null = null;

  private readonly anchors = new Set<string>();
  private readonly presetNodes = new Set<string>();
  private nodeUse = new Map<string, number>();
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  constructor(level: LevelDef, saved?: Design | null) {
    this.level = level;
    this.terrain = new Terrain(level.terrain);
    for (const a of level.anchors) this.anchors.add(key(a.x, a.y));
    for (const m of level.preset ?? []) {
      this.presetNodes.add(key(m.x1, m.y1));
      this.presetNodes.add(key(m.x2, m.y2));
    }
    this.fittings = new Fittings(this, level.fittings);
    if (saved) {
      this.members = saved.members.filter((m) => MATERIALS[m.mat] && level.materials.includes(m.mat)).map((m) => ({ ...m }));
      this.floats = level.floats ? saved.floats.map((f) => ({ ...f })) : [];
      // A bridge saved under other rules never comes back larger than the site allows.
      ({ members: this.members, floats: this.floats } = within(level.limits, this));
      this.fittings.take(saved);
    }
    this.refresh();
  }

  get design(): Design {
    return { members: this.members.map((m) => ({ ...m })), floats: this.floats.map((f) => ({ ...f })), ...this.fittings.design() };
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  private refresh(): void {
    this.nodeUse = new Map();
    for (const m of this.members) {
      this.nodeUse.set(key(m.x1, m.y1), (this.nodeUse.get(key(m.x1, m.y1)) ?? 0) + 1);
      this.nodeUse.set(key(m.x2, m.y2), (this.nodeUse.get(key(m.x2, m.y2)) ?? 0) + 1);
    }
    // A float needs a joint to hang from.
    this.floats = this.floats.filter((f) => this.nodeUse.has(key(f.x, f.y)) && !this.anchors.has(key(f.x, f.y)));
    this.fittings.settle();
    this.cost = designCost({ members: this.members, floats: this.floats, ...this.fittings.design() });
    this.version++;
  }

  isAnchor(x: number, y: number): boolean {
    return this.anchors.has(key(x, y));
  }

  /** Is there a joint (anchor, level structure or player-built) at this grid point? */
  hasNode(x: number, y: number): boolean {
    const k = key(x, y);
    return this.anchors.has(k) || this.nodeUse.has(k) || this.presetNodes.has(k);
  }

  hasFloat(x: number, y: number): boolean {
    return this.floats.some((f) => f.x === x && f.y === y);
  }

  /** Every joint of the bridge, anchors included. */
  nodes(): Vec2[] {
    const out: Vec2[] = this.level.anchors.map((a) => ({ x: a.x, y: a.y }));
    const seen = new Set(this.anchors);
    const add = (x: number, y: number) => {
      const k = key(x, y);
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ x, y });
    };
    for (const m of this.level.preset ?? []) {
      add(m.x1, m.y1);
      add(m.x2, m.y2);
    }
    for (const m of this.members) {
      add(m.x1, m.y1);
      add(m.x2, m.y2);
    }
    return out;
  }

  private inZone(x: number, y: number): boolean {
    for (const z of this.level.noBuild ?? []) {
      if (x > z.x1 && x < z.x2 && y > z.y1 && y < z.y2) return true;
    }
    return false;
  }

  /** May a new joint be created at this grid point? */
  canPlace(x: number, y: number): PlanIssue | null {
    if (this.hasNode(x, y)) return null;
    const v = this.level.view;
    if (x < v.minX || x > v.maxX || y < v.minY || y > v.maxY) return 'bounds';
    if (this.terrain.inside(x, y) || this.terrain.nearest(x, y, 0.02)) return 'terrain';
    if (this.inZone(x, y)) return 'zone';
    return null;
  }

  private segmentIssue(m: DesignMember): PlanIssue | null {
    const len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    const steps = Math.max(2, Math.ceil(len / 0.2));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = m.x1 + (m.x2 - m.x1) * t;
      const y = m.y1 + (m.y2 - m.y1) * t;
      if (this.terrain.inside(x, y) && !this.terrain.nearest(x, y, 0.02)) return 'terrain';
      if (this.inZone(x, y)) return 'zone';
    }
    return null;
  }

  private slotIndex(m: DesignMember): number {
    return this.members.findIndex((q) => sameSlot(q, m));
  }

  /**
   * Works out what dragging from one grid point to another would build. `along` is what the same
   * gesture builds besides (the mirror image of a plan is planned along with it): the site's
   * rations are judged on the two together.
   */
  plan(mat: MaterialId, x1: number, y1: number, x2: number, y2: number, along: DesignMember[] = []): Plan {
    const base: Plan = { parts: [], ok: false, cost: 0, length: 0, x2, y2 };
    if (x1 === x2 && y1 === y2) return base;
    // A cable that hangs, taken by its free lower end and pulled lower still, hangs anew as a whole
    // from the joint that holds it: drawn in one stroke or in several, it is the same curve. And a
    // girder that vaults, taken by its free upper end and pushed higher still, vaults anew as a
    // whole from the joint it stands on.
    const hung = MATERIALS[mat].hangs && y2 < y1 ? this.curveTo(mat, x1, y1, 1) : MATERIALS[mat].vaults && y2 > y1 ? this.curveTo(mat, x1, y1, -1) : null;
    const parts = hung ? splitLine(mat, hung.x, hung.y, x2, y2, (x, y) => this.hasNode(x, y)) : splitLine(mat, x1, y1, x2, y2, (x, y) => this.hasNode(x, y));
    if (!parts) return { ...base, issue: 'length' };
    // A piston is one piece from its first joint to its last: it is not cut where it is too long, nor where it meets a joint on its way.
    if (mat === 'piston' && parts.length > 1) return { ...base, issue: Math.hypot(x2 - x1, y2 - y1) > MATERIALS.piston.maxLength ? 'length' : 'joint' };
    const drops = hung ? hung.pieces.filter((d) => !parts.some((p) => p.mat === d.mat && sameSlot(p, d))) : [];
    let cost = 0;
    let length = 0;
    const fresh: DesignMember[] = [];
    for (const p of parts) {
      const issue = this.canPlace(p.x1, p.y1) ?? this.canPlace(p.x2, p.y2) ?? this.segmentIssue(p);
      if (issue) return { ...base, parts, issue };
      if ((this.level.preset ?? []).some((q) => sameSlot(q, p))) continue;
      const existing = this.slotIndex(p);
      if (existing >= 0) {
        if (this.members[existing].mat === p.mat) continue;
        cost -= memberCost(this.members[existing]);
      }
      cost += memberCost(p);
      length += Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
      fresh.push(p);
    }
    if (fresh.length === 0) return { ...base, parts, issue: 'exists' };
    for (const d of drops) cost -= memberCost(d);
    const said = this.rationed([...along, ...fresh], drops);
    if (said) return { ...base, parts, issue: 'limit', refusal: said };
    return drops.length ? { parts: fresh, ok: true, cost, length, x2, y2, drops } : { parts: fresh, ok: true, cost, length, x2, y2 };
  }

  /**
   * The curve of a hanging or a vaulting material that ends freely at (x, y): its pieces, from that
   * end to the joint that holds it (an anchor, another structure, the place where it stops climbing
   * or coming down). `towards` is 1 for a cable that comes down to its free end (its pieces are
   * followed upwards), -1 for a girder that climbs to it (followed downwards). Null when no such
   * curve ends freely there, or when it is a straight line that would not curve if drawn anew
   * (a column, a beam).
   */
  private curveTo(mat: MaterialId, x: number, y: number, towards: 1 | -1): { x: number; y: number; pieces: DesignMember[] } | null {
    if (this.isAnchor(x, y) || this.nodeUse.get(key(x, y)) !== 1) return null;
    const endX = x;
    const endY = y;
    const pieces: DesignMember[] = [];
    let from: DesignMember | null = null;
    for (;;) {
      if (from && this.isAnchor(x, y)) break;
      const onward = this.members.filter((m) => m !== from && m.mat === mat && ((m.x1 === x && m.y1 === y) || (m.x2 === x && m.y2 === y)));
      if (onward.length !== 1) break;
      const piece = onward[0];
      const next = piece.x1 === x && piece.y1 === y ? { x: piece.x2, y: piece.y2 } : { x: piece.x1, y: piece.y1 };
      if ((next.y - y) * towards <= 0) break;
      pieces.push(piece);
      from = piece;
      ({ x, y } = next);
    }
    if (!pieces.length || Math.abs(x - endX) < Math.abs(y - endY)) return null;
    return { x, y, pieces };
  }

  /**
   * Why the site's rations refuse the bridge as it would be with these pieces laid, or null. The
   * pieces take the place of those in the same slots and of those the plan takes away, and
   * everything is cut at the joints as a commit would cut it: a ration counted in pieces counts
   * them as they will be.
   */
  private rationed(fresh: DesignMember[], drops: DesignMember[] = []): Refusal | null {
    if (!this.level.limits) return (this.refusal = null);
    const members = [...this.members.filter((m) => !drops.includes(m) && !fresh.some((p) => sameSlot(m, p))), ...fresh];
    const joints = new Set<string>();
    for (const p of fresh) joints.add(key(p.x1, p.y1)).add(key(p.x2, p.y2));
    return this.judge(members, this.floats, (x, y) => this.hasNode(x, y) || joints.has(key(x, y)));
  }

  /**
   * Why the site's rations refuse to turn the bridge into these pieces and floats, or null; the
   * answer is kept in `refusal`. `hasNode` says where the joints would be: the pieces are cut there first.
   */
  private judge(members: DesignMember[], floats: Vec2[], hasNode: (x: number, y: number) => boolean): Refusal | null {
    const limits = this.level.limits;
    if (!limits) return (this.refusal = null);
    // Cutting leaves every length as it was: only a count of pieces needs it.
    if (countsPieces(limits)) members = cutAtJoints(members, hasNode) ?? members;
    return (this.refusal = refusal(limits, this, { members, floats }));
  }

  private snapshot(): string {
    return JSON.stringify({ m: this.members, f: this.floats, x: this.fittings.snapshot() });
  }

  private remember(): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 120) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  private restore(data: string): void {
    const parsed = JSON.parse(data) as { m: DesignMember[]; f: Vec2[]; x?: unknown };
    this.members = parsed.m;
    this.floats = parsed.f;
    this.fittings.restore(parsed.x);
    this.refresh();
  }

  /** Starts an undoable edit made of several small changes (an eraser stroke). */
  beginStroke(): void {
    this.remember();
  }

  /** Drops the undo step of a stroke that changed nothing. */
  cancelStroke(): void {
    this.undoStack.pop();
  }

  /** Makes one undoable change of whatever `edit` does to the bridge or to its fittings. */
  change(edit: () => void): void {
    this.remember();
    edit();
    this.refresh();
  }

  /** Takes off what sits on a joint (a counterweight, a lock, a hinge); false if nothing did. Part of a stroke of the eraser. */
  eraseFitting(x: number, y: number): boolean {
    if (!this.fittings.erase(x, y)) return false;
    this.refresh();
    return true;
  }

  commit(plans: Plan[]): void {
    this.remember();
    for (const plan of plans) {
      if (plan.drops) this.members = this.members.filter((m) => !plan.drops!.some((d) => d.mat === m.mat && d.x1 === m.x1 && d.y1 === m.y1 && d.x2 === m.x2 && d.y2 === m.y2));
      for (const p of plan.parts) {
        const existing = this.slotIndex(p);
        if (existing >= 0) this.members[existing] = { ...p };
        else this.members.push({ ...p });
      }
    }
    this.refresh();
    this.connectThroughJoints();
  }

  /**
   * A member passing over a joint is cut there, so that it connects to it:
   * no member ever runs through a joint without being attached.
   */
  private connectThroughJoints(): void {
    const cut = cutAtJoints(this.members, (x, y) => this.hasNode(x, y));
    if (cut) {
      this.members = cut;
      this.refresh();
    }
  }

  eraseMember(index: number): void {
    this.members.splice(index, 1);
    this.refresh();
  }

  eraseFloat(x: number, y: number): boolean {
    const i = this.floats.findIndex((f) => f.x === x && f.y === y);
    if (i < 0) return false;
    this.floats.splice(i, 1);
    this.refresh();
    return true;
  }

  /**
   * Attaches a float to a joint, or removes it. Returns false if there is no free joint there, or
   * if the site has no float left to give: `refusal` then says so.
   */
  toggleFloat(x: number, y: number): boolean {
    this.refusal = null;
    if (this.isAnchor(x, y) || !this.nodeUse.has(key(x, y))) return false;
    if (!this.hasFloat(x, y) && this.judge(this.members, [...this.floats, { x, y }], (px, py) => this.hasNode(px, py))) return false;
    this.remember();
    const i = this.floats.findIndex((f) => f.x === x && f.y === y);
    if (i >= 0) this.floats.splice(i, 1);
    else this.floats.push({ x, y });
    this.refresh();
    return true;
  }

  /** Index of the player's member nearest to a point, within `reach` metres; -1 if none. */
  memberNear(wx: number, wy: number, reach: number): number {
    let best = reach;
    let found = -1;
    this.members.forEach((m, i) => {
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      let t = ((wx - m.x1) * dx + (wy - m.y1) * dy) / (dx * dx + dy * dy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(wx - m.x1 - t * dx, wy - m.y1 - t * dy);
      // Where a girder doubles the deck, the girder is picked first.
      if (d < best - 1e-6 || (d < best + 1e-6 && found >= 0 && MATERIALS[this.members[found].mat].deck && !MATERIALS[m.mat].deck)) {
        best = d;
        found = i;
      }
    });
    return found;
  }

  /** Joint nearest to a point, within `reach` metres. */
  nodeNear(wx: number, wy: number, reach: number): Vec2 | null {
    let best = reach;
    let found: Vec2 | null = null;
    for (const n of this.nodes()) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < best) {
        best = d;
        found = n;
      }
    }
    return found;
  }

  /** Can the joint at (x1, y1) be dragged to (x2, y2) with everything attached to it? */
  canMove(x1: number, y1: number, x2: number, y2: number): PlanIssue | null {
    if (x1 === x2 && y1 === y2) return null;
    if (this.hasNode(x2, y2)) return 'exists';
    const place = this.canPlace(x2, y2);
    if (place) return place;
    for (const m of this.members) {
      const at1 = m.x1 === x1 && m.y1 === y1;
      const at2 = m.x2 === x1 && m.y2 === y1;
      if (!at1 && !at2) continue;
      const moved: DesignMember = at1 ? { ...m, x1: x2, y1: y2 } : { ...m, x2, y2 };
      if (Math.hypot(moved.x2 - moved.x1, moved.y2 - moved.y1) > MATERIALS[m.mat].maxLength) return 'length';
      const issue = this.segmentIssue(moved);
      if (issue) return issue;
    }
    // A joint that moves lengthens some of its pieces: the site may not have that much to give.
    if (this.level.limits) {
      const moved = this.members.map((m) => (m.x1 === x1 && m.y1 === y1 ? { ...m, x1: x2, y1: y2 } : m.x2 === x1 && m.y2 === y1 ? { ...m, x2, y2 } : m));
      if (this.judge(moved, this.floats, (x, y) => (x === x2 && y === y2) || (this.hasNode(x, y) && !(x === x1 && y === y1)))) return 'limit';
    }
    return null;
  }

  /** True if the joint can be moved at all (it is not an anchor nor part of the level's own structure). */
  isMovable(x: number, y: number): boolean {
    const k = key(x, y);
    return this.nodeUse.has(k) && !this.anchors.has(k) && !this.presetNodes.has(k);
  }

  moveNode(x1: number, y1: number, x2: number, y2: number): boolean {
    if ((x1 === x2 && y1 === y2) || !this.isMovable(x1, y1) || this.canMove(x1, y1, x2, y2)) return false;
    this.remember();
    for (const m of this.members) {
      if (m.x1 === x1 && m.y1 === y1) {
        m.x1 = x2;
        m.y1 = y2;
      }
      if (m.x2 === x1 && m.y2 === y1) {
        m.x2 = x2;
        m.y2 = y2;
      }
    }
    for (const f of this.floats) {
      if (f.x === x1 && f.y === y1) {
        f.x = x2;
        f.y = y2;
      }
    }
    this.fittings.moved(x1, y1, x2, y2);
    this.refresh();
    this.connectThroughJoints();
    return true;
  }

  /** Members attached to a joint, as they would be if the joint moved to (x2, y2). */
  membersAt(x: number, y: number): DesignMember[] {
    return this.members.filter((m) => (m.x1 === x && m.y1 === y) || (m.x2 === x && m.y2 === y));
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (prev === undefined) return false;
    this.redoStack.push(this.snapshot());
    this.restore(prev);
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (next === undefined) return false;
    this.undoStack.push(this.snapshot());
    this.restore(next);
    return true;
  }

  clear(): void {
    if (this.members.length === 0 && this.floats.length === 0) return;
    this.remember();
    this.members = [];
    this.floats = [];
    this.fittings.clear();
    this.refresh();
  }

  load(design: Design): void {
    this.remember();
    const fit = within(this.level.limits, design);
    this.members = fit.members.map((m) => ({ ...m }));
    this.floats = fit.floats.map((f) => ({ ...f }));
    this.fittings.take(design);
    this.refresh();
  }

  floatCost(): number {
    return FLOAT_COST;
  }

  /** Why the site's rations refuse a float on each of these joints, all together, or null; the answer is kept in `refusal`. */
  floatsRefused(joints: Vec2[]): Refusal | null {
    const fresh = joints.filter((j) => !this.hasFloat(j.x, j.y));
    return this.judge(this.members, [...this.floats, ...fresh], (x, y) => this.hasNode(x, y));
  }

  /**
   * Attaches a float to each of these joints, or takes theirs away, as one undoable step: a row
   * of floats laid in one stroke. All of them or none: returns false, with the bridge as it was,
   * if one of the joints cannot carry a float or the site refuses one.
   */
  setFloats(joints: Vec2[], on = true): boolean {
    // What the site rations is all or nothing: the row is judged whole, and refused with the site's words for the whole of it.
    if (on && this.floatsRefused(joints)) return false;
    const was = this.snapshot();
    const undo = this.undoStack.slice();
    const redo = this.redoStack.slice();
    let changed = false;
    for (const j of joints) {
      if (this.hasFloat(j.x, j.y) === on) continue;
      if (!this.toggleFloat(j.x, j.y)) {
        // Back to the bridge as it was before the first of them, and to what could be undone and redone then.
        if (changed) this.restore(was);
        this.undoStack = undo;
        this.redoStack = redo;
        return false;
      }
      changed = true;
    }
    if (changed) {
      // Each float was remembered as a step of its own: the row is one step.
      this.undoStack = undo;
      this.undoStack.push(was);
      if (this.undoStack.length > 120) this.undoStack.shift();
    }
    return true;
  }
}
