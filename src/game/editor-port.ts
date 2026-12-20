import { WEIGHT_DEFAULT, actuatorOf, clampStroke, clampWeight, defaultStroke, strokeLimits, type Fitting } from '../sim/fittings';
import type { Counterweight, Design, DesignMember, Vec2 } from '../sim/types';

/** Why a fitting cannot go where the player wants it. */
export type FittingIssue = 'nothing' | 'anchor' | 'deck';

/** What the drawing board has to tell the fittings about the bridge being drawn. */
export interface Board {
  readonly members: DesignMember[];
  isAnchor(x: number, y: number): boolean;
  membersAt(x: number, y: number): DesignMember[];
  /** Makes one undoable change of whatever `edit` does. */
  change(edit: () => void): void;
}

const at = (list: readonly Vec2[], x: number, y: number): number => list.findIndex((f) => f.x === x && f.y === y);
const length = (m: DesignMember): number => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);

/** A piston, or a winch, as it is when it has just been drawn: the same piece, with the stroke it starts with. */
export function freshPiston(m: DesignMember): DesignMember {
  const kind = actuatorOf(m.mat);
  return kind ? { ...m, stroke: defaultStroke(length(m), kind) } : { ...m };
}

/**
 * The fittings of the bridge on the drawing board, and what the player may do with them. They
 * live on joints, as floats do: a fitting whose joint is erased goes with it, and one whose joint
 * is moved moves with it.
 */
export class Fittings {
  weights: Counterweight[] = [];
  hinges: Vec2[] = [];
  locks: Vec2[] = [];
  private readonly board: Board;
  private readonly offered: readonly Fitting[];

  constructor(board: Board, offered: readonly Fitting[] = []) {
    this.board = board;
    this.offered = offered;
  }

  /** Takes the fittings of a saved bridge, as far as the level offers them. */
  take(design: Design | null | undefined): void {
    this.weights = this.offered.includes('weight') ? (design?.weights ?? []).map((w) => ({ x: w.x, y: w.y, mass: clampWeight(w.mass) })) : [];
    this.hinges = this.offered.includes('hinge') ? (design?.hinges ?? []).map((h) => ({ x: h.x, y: h.y })) : [];
    this.locks = this.offered.includes('lock') ? (design?.locks ?? []).map((l) => ({ x: l.x, y: l.y })) : [];
  }

  /** The fittings as a design carries them: nothing at all is said of a kind the bridge has none of. */
  design(): Pick<Design, 'weights' | 'hinges' | 'locks'> {
    const out: Pick<Design, 'weights' | 'hinges' | 'locks'> = {};
    if (this.weights.length) out.weights = this.weights.map((w) => ({ ...w }));
    if (this.hinges.length) out.hinges = this.hinges.map((h) => ({ ...h }));
    if (this.locks.length) out.locks = this.locks.map((l) => ({ ...l }));
    return out;
  }

  get empty(): boolean {
    return this.weights.length + this.hinges.length + this.locks.length === 0;
  }

  /** For the board's undo: everything there is to know, and back. */
  snapshot(): unknown {
    return { w: this.weights, h: this.hinges, l: this.locks };
  }

  restore(data: unknown): void {
    const saved = (data ?? {}) as { w?: Counterweight[]; h?: Vec2[]; l?: Vec2[] };
    this.weights = saved.w ?? [];
    this.hinges = saved.h ?? [];
    this.locks = saved.l ?? [];
  }

  clear(): void {
    this.weights = [];
    this.hinges = [];
    this.locks = [];
  }

  /**
   * After any change to the bridge: a fitting needs a joint to sit on, a counterweight a joint
   * that is not an anchor, and a piston keeps a stroke it can make at the length it now has.
   */
  settle(): void {
    const b = this.board;
    const used = (f: Vec2) => b.membersAt(f.x, f.y).length > 0;
    this.weights = this.weights.filter((w) => used(w) && !b.isAnchor(w.x, w.y));
    this.hinges = this.hinges.filter(used);
    this.locks = this.locks.filter(used);
    for (const m of b.members) {
      const kind = actuatorOf(m.mat);
      if (kind) m.stroke = clampStroke(length(m), m.stroke ?? defaultStroke(length(m), kind), kind);
      else if (m.stroke !== undefined) delete m.stroke;
    }
  }

  /** A joint has been dragged somewhere else: what sat on it goes with it. */
  moved(x1: number, y1: number, x2: number, y2: number): void {
    for (const f of [...this.weights, ...this.hinges, ...this.locks]) {
      if (f.x === x1 && f.y === y1) {
        f.x = x2;
        f.y = y2;
      }
    }
  }

  weightAt(x: number, y: number): Counterweight | null {
    return this.weights[at(this.weights, x, y)] ?? null;
  }

  has(kind: Fitting, x: number, y: number): boolean {
    return at(kind === 'weight' ? this.weights : kind === 'lock' ? this.locks : this.hinges, x, y) >= 0;
  }

  /** May a fitting of this kind sit on this joint? Null if it may. */
  issue(kind: Fitting, x: number, y: number): FittingIssue | null {
    const b = this.board;
    const here = b.membersAt(x, y);
    if (here.length === 0) return 'nothing';
    if (kind === 'weight') return b.isAnchor(x, y) ? 'anchor' : null;
    // A hinge is a joint of the deck: it folds there.
    if (kind === 'hinge') return here.some((m) => m.mat === 'road') ? null : 'deck';
    return null;
  }

  /**
   * Puts a fitting on a joint, or takes it off if it is there. A joint is a lock or a hinge, not
   * both: the one replaces the other. Returns why not, or null once done.
   */
  toggle(kind: Fitting, x: number, y: number): FittingIssue | null {
    const issue = this.issue(kind, x, y);
    if (issue) return issue;
    this.board.change(() => {
      if (kind === 'weight') {
        const i = at(this.weights, x, y);
        if (i >= 0) this.weights.splice(i, 1);
        else this.weights.push({ x, y, mass: WEIGHT_DEFAULT });
        return;
      }
      const [mine, other] = kind === 'lock' ? [this.locks, this.hinges] : [this.hinges, this.locks];
      const i = at(mine, x, y);
      if (i >= 0) mine.splice(i, 1);
      else {
        mine.push({ x, y });
        const o = at(other, x, y);
        if (o >= 0) other.splice(o, 1);
      }
    });
    return null;
  }

  /** Takes off whatever sits on a joint; false if nothing did. The caller has opened the undo step (a stroke of the eraser). */
  erase(x: number, y: number): boolean {
    let found = false;
    for (const list of [this.weights, this.hinges, this.locks] as Vec2[][]) {
      const i = at(list, x, y);
      if (i < 0) continue;
      list.splice(i, 1);
      found = true;
    }
    return found;
  }

  /** Sets the mass of the counterweight on a joint: by the half tonne, within what can be cast. False if there is none, or if that changes nothing. */
  setWeight(x: number, y: number, mass: number): boolean {
    const w = this.weightAt(x, y);
    const next = clampWeight(mass);
    if (!w || w.mass === next) return false;
    this.board.change(() => (w.mass = next));
    return true;
  }

  /** Sets what a piston, or a winch, does when the bridge opens: by the decimetre, within what its rod or its cable can do. False if that changes nothing. */
  setStroke(index: number, stroke: number): boolean {
    const m = this.board.members[index];
    const kind = m ? actuatorOf(m.mat) : null;
    if (!m || !kind) return false;
    const next = clampStroke(length(m), stroke, kind);
    if (m.stroke === next) return false;
    this.board.change(() => (m.stroke = next));
    return true;
  }

  /** The least and the most the piston, or the winch, at `index` can change by, m. */
  strokeRange(index: number): { min: number; max: number } {
    const m = this.board.members[index];
    const kind = m ? actuatorOf(m.mat) : null;
    return m && kind ? strokeLimits(length(m), kind) : { min: 0, max: 0 };
  }
}
