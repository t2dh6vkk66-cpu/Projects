/**
 * What the finger needs to build a bridge of a hundred metres without tedium: the Série tool under
 * the finger (see `tools-series.ts`), a view that follows a stroke to the edge of the screen, an
 * eraser that sweeps, and rows of floats. `Game` keeps one of these and calls it from its gestures.
 */
import { signal } from '@preact/signals';
import type { MaterialId } from '../sim/materials';
import type { Vec2 } from '../sim/types';
import type { Camera, Insets } from './camera';
import type { EditorModel, Plan } from './editor';
import { floatRow, planSeries, seriesMemory, type SeriesAllow, type SeriesMemory, type SeriesPlan } from './tools-series';

/** What the site offers of the tool: nothing until the screen says what the player has learned. */
export interface Aids extends SeriesAllow {
  floats: boolean;
}

/** How far the finger strays from a line it follows without meaning to, in points of the screen. */
const WAVER = 12;
/** The finger has begun to sweep once it is this far from where it came down, in points. */
const SWEEP_START = 8;
/** A sweep is followed in steps no longer than this, in points: nothing between two of them escapes the eraser. */
const SWEEP_STEP = 9;
/** From the edge of the free part of the screen, the view reaches its full speed this far further out, in points. */
const DRIFT_RAMP = 40;

/**
 * How far the view should move during `dt` seconds, in points, for a finger that is drawing at
 * (x, y): nothing while it is well inside the part of the screen the bars leave free, faster and
 * faster as it goes towards the edge of the glass or under a bar. Null when the view stays put.
 */
export function edgeDrift(x: number, y: number, width: number, height: number, insets: Insets, dt: number): { dx: number; dy: number } | null {
  // To the left and right the finger sees what it draws up to the edge of the glass: the band is
  // narrow, and wider only where the device keeps a margin of its own (a camera housing).
  const band = (inset: number): number => Math.max(44, inset + 12);
  const push = (depth: number): number => Math.min(1, Math.max(0, depth / DRIFT_RAMP));
  const ax = push(x - (width - band(insets.right))) - push(band(insets.left) - x);
  // Above and below, the bars cover the picture: the view moves once the finger is under one.
  const ay = push(y - (height - insets.bottom)) - push(insets.top - y);
  if (ax === 0 && ay === 0) return null;
  // A screen's width in a little over a second, at most.
  const speed = Math.min(1100, Math.max(480, 0.85 * width));
  return { dx: ax * speed * dt, dy: ay * 0.7 * speed * dt };
}

/** The stroke of an eraser: a touch takes the piece under the finger as it lifts, a sweep takes everything on its way. */
export class EraserStroke {
  private x = 0;
  private y = 0;
  private lastX = 0;
  private lastY = 0;
  private swept = false;
  private live = false;

  begin(x: number, y: number): void {
    this.x = this.lastX = x;
    this.y = this.lastY = y;
    this.swept = false;
    this.live = true;
  }

  /** The finger is sweeping: it has moved since it came down. */
  get sweeping(): boolean {
    return this.live && this.swept;
  }

  /**
   * The finger is now at (x, y): the points of the screen to erase at. None until the finger has
   * clearly moved: a finger that has just come down may be the first of two that pinch.
   */
  sweep(x: number, y: number): Vec2[] {
    if (!this.live) return [];
    const out: Vec2[] = [];
    if (!this.swept) {
      if (Math.hypot(x - this.x, y - this.y) <= SWEEP_START) return out;
      this.swept = true;
      out.push({ x: this.x, y: this.y });
    }
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    const steps = Math.max(1, Math.ceil(dist / SWEEP_STEP));
    for (let i = 1; i <= steps; i++) out.push({ x: this.lastX + ((x - this.lastX) * i) / steps, y: this.lastY + ((y - this.lastY) * i) / steps });
    this.lastX = x;
    this.lastY = y;
    return out;
  }

  /** The finger lifts: where it touched, if it never swept. */
  end(): Vec2 | null {
    const tap = this.live && !this.swept ? { x: this.x, y: this.y } : null;
    this.live = false;
    return tap;
  }

  /** The stroke is given up: a second finger has come down. */
  cancel(): void {
    this.live = false;
  }
}

export class BuildAids {
  /** The Série tool is on. */
  readonly series = signal(false);
  /** The sheet that says what the tool does is open. */
  readonly guide = signal(false);
  /** What the tool may repeat on this site. */
  allow: Aids = { truss: false, posts: false, fan: false, floats: false };
  readonly eraser = new EraserStroke();

  private readonly memories = new WeakMap<object, SeriesMemory>();
  private readonly rows = new WeakMap<object, { joints: Vec2[]; end: Vec2 | null }>();

  /**
   * What the stroke `gesture`, from a joint to where the finger is, builds with the Série tool on:
   * the plan, its mirror image about `axis` when the mirror is on, and whether it stops short of
   * the finger. Null when the tool is off or the stroke is an ordinary one.
   */
  stroke(gesture: object, editor: EditorModel, mat: MaterialId, from: Vec2, wx: number, wy: number, reach: number, scale: number, axis: number | undefined): { plan: SeriesPlan; mirror: Plan | null } | null {
    if (!this.series.value) return null;
    let memory = this.memories.get(gesture);
    if (!memory) this.memories.set(gesture, (memory = seriesMemory()));
    const plan = planSeries(editor, mat, from, { x: wx, y: wy }, memory, this.allow, { reach, waver: WAVER / scale }, axis);
    return plan ? { plan, mirror: memory.mirror } : null;
  }

  /**
   * A finger that holds a float slides along the deck: the joints that would each be given one,
   * with their mirror images about `axis` when the mirror is on.
   */
  floats(gesture: object, editor: EditorModel, from: Vec2, wx: number, axis: number | undefined): void {
    const row = this.series.value && this.allow.floats ? floatRow(editor, from, wx) : [];
    const joints = row.slice();
    if (axis !== undefined) {
      for (const j of row) {
        const x = 2 * axis - j.x;
        if (joints.some((q) => q.x === x && q.y === j.y)) continue;
        if (editor.isAnchor(x, j.y) || editor.membersAt(x, j.y).length === 0 || editor.hasFloat(x, j.y)) continue;
        joints.push({ x, y: j.y });
      }
    }
    this.rows.set(gesture, { joints, end: row.length ? row[row.length - 1] : null });
  }

  /** The floats a gesture would lay, as it stands. */
  row(gesture: object): Vec2[] {
    return this.rows.get(gesture)?.joints ?? [];
  }

  /** The joint the row has reached under the finger. */
  rowEnd(gesture: object): Vec2 | null {
    return this.rows.get(gesture)?.end ?? null;
  }

  /**
   * The finger lifts. A row of floats is laid as one step: true if it was, false if the site
   * refused it. Undefined when the gesture swept no row: it was a touch, which the caller deals with.
   */
  dropFloats(gesture: object, editor: EditorModel): boolean | undefined {
    const joints = this.row(gesture);
    return joints.length === 0 ? undefined : editor.setFloats(joints);
  }

  /**
   * A stroke that reaches the edge of the screen takes the view with it, so that a deck of a
   * hundred metres is drawn in one go. Moves the camera for a frame of `dt` seconds if the one
   * finger that is drawing is near an edge; returns that finger as a move of the pointer that
   * has not moved, for the gesture to be brought up to date with what is now under it.
   */
  drift(dt: number, drawing: boolean, pointers: Map<number, { x: number; y: number; type: string }>, camera: Camera, insets: Insets, canvas: HTMLElement): PointerEvent | null {
    if (!drawing || pointers.size !== 1) return null;
    const [id, p] = pointers.entries().next().value!;
    const move = edgeDrift(p.x, p.y, camera.width, camera.height, insets, dt);
    if (!move) return null;
    const cx = camera.cx;
    const cy = camera.cy;
    camera.pan(-move.dx, -move.dy);
    if (camera.cx === cx && camera.cy === cy) return null;
    const rect = canvas.getBoundingClientRect();
    return { pointerId: id, clientX: rect.left + p.x, clientY: rect.top + p.y, pointerType: p.type } as PointerEvent;
  }
}
