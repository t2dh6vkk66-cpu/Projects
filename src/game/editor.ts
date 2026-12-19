import type { LevelDef } from '../data/level-types';
import { designCost, memberCost, sameSlot, splitLine } from '../sim/design';
import { FLOAT_COST, MATERIALS, type MaterialId } from '../sim/materials';
import { Terrain } from '../sim/terrain';
import type { Design, DesignMember, Vec2 } from '../sim/types';
import { Fittings } from './editor-port';

export type PlanIssue = 'length' | 'terrain' | 'zone' | 'bounds' | 'exists' | 'joint';

export interface Plan {
  parts: DesignMember[];
  ok: boolean;
  issue?: PlanIssue;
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

  /** Works out what dragging from one grid point to another would build. */
  plan(mat: MaterialId, x1: number, y1: number, x2: number, y2: number): Plan {
    const base: Plan = { parts: [], ok: false, cost: 0, length: 0, x2, y2 };
    if (x1 === x2 && y1 === y2) return base;
    const parts = splitLine(mat, x1, y1, x2, y2, (x, y) => this.hasNode(x, y));
    if (!parts) return { ...base, issue: 'length' };
    // A piston is one piece from its first joint to its last: it is not cut where it is too long, nor where it meets a joint on its way.
    if (mat === 'piston' && parts.length > 1) return { ...base, issue: Math.hypot(x2 - x1, y2 - y1) > MATERIALS.piston.maxLength ? 'length' : 'joint' };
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
    return { parts: fresh, ok: true, cost, length, x2, y2 };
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
    const out: DesignMember[] = [];
    let changed = false;
    for (const m of this.members) {
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      // A piece with a joint off the grid (a sloping deck) crosses no grid point that matters: it stays whole.
      if (!Number.isInteger(m.x1) || !Number.isInteger(m.y1) || !Number.isInteger(m.x2) || !Number.isInteger(m.y2)) {
        out.push(m);
        continue;
      }
      const g = gcd(dx, dy);
      let start = 0;
      for (let i = 1; i <= g; i++) {
        const x = m.x1 + (dx / g) * i;
        const y = m.y1 + (dy / g) * i;
        if (i === g || this.hasNode(x, y)) {
          const piece: DesignMember = { x1: m.x1 + (dx / g) * start, y1: m.y1 + (dy / g) * start, x2: x, y2: y, mat: m.mat };
          if (i < g || start > 0) changed = true;
          if (!out.some((q) => sameSlot(q, piece))) out.push(piece);
          start = i;
        }
      }
    }
    if (changed) {
      this.members = out;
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

  /** Attaches a float to a joint, or removes it. Returns false if there is no free joint there. */
  toggleFloat(x: number, y: number): boolean {
    if (this.isAnchor(x, y) || !this.nodeUse.has(key(x, y))) return false;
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
    this.members = design.members.map((m) => ({ ...m }));
    this.floats = design.floats.map((f) => ({ ...f }));
    this.fittings.take(design);
    this.refresh();
  }

  floatCost(): number {
    return FLOAT_COST;
  }
}
