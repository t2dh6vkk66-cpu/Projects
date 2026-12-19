/**
 * What the finger needs to build a bridge of a hundred metres without tedium: the Série tool under
 * the finger (see `tools-series.ts`), a view that follows a stroke to the edge of the screen, an
 * eraser that sweeps, and rows of floats. `Game` keeps one of these and calls it from its gestures.
 */
import { signal } from '@preact/signals';
import type { Refusal } from '../data/limits';
import type { MaterialId } from '../sim/materials';
import type { Vec2 } from '../sim/types';
import type { Camera, Insets } from './camera';
import type { EditorModel, Plan } from './editor';
import { canFloat, floatRow, planSeries, seriesMemory, type SeriesAllow, type SeriesMemory, type SeriesPlan } from './tools-series';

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
/** Two fingers that pinch come down within this time of each other, ms: the eraser does nothing before. */
const SWEEP_DELAY = 150;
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
  // A screen's width in a second and a half, at most: fast enough for a hundred metres, slow enough to stop where one means to.
  const speed = Math.min(1000, Math.max(420, 0.7 * width));
  return { dx: ax * speed * dt, dy: ay * 0.7 * speed * dt };
}

/**
 * The stroke of an eraser. A touch takes the piece under the finger as the finger lifts; a sweep
 * takes everything on its way. A finger that has just come down may be the first of two that
 * pinch, and may already be sliding: the eraser waits a moment before it believes in a sweep, then
 * goes over the whole way the finger has come. Positions are points of the screen.
 */
export class EraserStroke {
  private path: Vec2[] = [];
  /** How much of the path has been erased along. */
  private done = 0;
  private began = 0;
  private armed = false;
  private live = false;

  begin(x: number, y: number, now = performance.now()): void {
    this.path = [{ x, y }];
    this.done = 0;
    this.began = now;
    this.armed = false;
    this.live = true;
  }

  /** The finger is sweeping: it has been moving for long enough not to be one of two. */
  get sweeping(): boolean {
    return this.live && this.armed;
  }

  private get moved(): boolean {
    const a = this.path[0];
    return this.path.some((p) => Math.hypot(p.x - a.x, p.y - a.y) > SWEEP_START);
  }

  /** The points to erase at along the part of the path not yet gone over, close enough together for nothing to slip between them. */
  private flush(): Vec2[] {
    const out: Vec2[] = [];
    if (this.done === 0) out.push(this.path[0]);
    for (let i = Math.max(1, this.done); i < this.path.length; i++) {
      const a = this.path[i - 1];
      const b = this.path[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SWEEP_STEP));
      for (let k = 1; k <= steps; k++) out.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
    }
    this.done = this.path.length;
    return out;
  }

  /** The finger is now at (x, y): the points to erase at, none until the eraser believes in the sweep. */
  sweep(x: number, y: number, now = performance.now()): Vec2[] {
    if (!this.live) return [];
    this.path.push({ x, y });
    if (!this.armed && (now - this.began < SWEEP_DELAY || !this.moved)) return [];
    this.armed = true;
    return this.flush();
  }

  /** The finger lifts: where it touched if it never moved (`tap`), or what is left of its way to go over. */
  end(): { points: Vec2[]; tap: boolean } {
    const live = this.live;
    this.live = false;
    if (!live) return { points: [], tap: false };
    if (!this.armed && !this.moved) return { points: [this.path[0]], tap: true };
    return { points: this.flush(), tap: false };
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
  private readonly rows = new WeakMap<object, { joints: Vec2[]; end: Vec2 | null; refused: Refusal | null }>();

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

  /** The images of some joints about the line x = axis that can be given a float as well, when the mirror is on. */
  private static images(editor: EditorModel, joints: Vec2[], axis: number | undefined): Vec2[] {
    const out: Vec2[] = [];
    if (axis === undefined) return out;
    for (const j of joints) {
      const image = { x: 2 * axis - j.x, y: j.y };
      if ([...joints, ...out].some((q) => q.x === image.x && q.y === image.y)) continue;
      if (canFloat(editor, image)) out.push(image);
    }
    return out;
  }

  /**
   * A finger that holds a float slides along the deck: the joints that would each be given one,
   * with their mirror images about `axis` when the mirror is on.
   */
  floats(gesture: object, editor: EditorModel, from: Vec2, wx: number, axis: number | undefined): void {
    const row = this.series.value && this.allow.floats ? floatRow(editor, from, wx) : [];
    const images = BuildAids.images(editor, row, axis).filter((j) => !editor.hasFloat(j.x, j.y));
    const joints = [...row, ...images];
    // A site that counts its floats judges the row as a whole.
    this.rows.set(gesture, { joints, end: row.length ? row[row.length - 1] : null, refused: joints.length ? editor.floatsRefused(joints) : null });
  }

  /** The floats a gesture would lay, as it stands. */
  row(gesture: object): Vec2[] {
    return this.rows.get(gesture)?.joints ?? [];
  }

  /** Why the site refuses the row as it stands, in its own words; null when it does not. */
  rowRefused(gesture: object): Refusal | null {
    return this.rows.get(gesture)?.refused ?? null;
  }

  /** The joint the row has reached under the finger. */
  rowEnd(gesture: object): Vec2 | null {
    return this.rows.get(gesture)?.end ?? null;
  }

  /**
   * The finger lifts from a joint it touched with a float in hand. A row of floats is laid as one
   * step; a touch with the mirror on gives the joint and its image a float, or takes both away,
   * as one step too. True if it was done, false if the site refused it; undefined for a plain
   * touch, which the caller deals with as it always has.
   */
  dropFloats(gesture: object, editor: EditorModel, from: Vec2, axis: number | undefined): boolean | undefined {
    const joints = this.row(gesture);
    if (joints.length) return editor.setFloats(joints);
    const at = { x: from.x, y: from.y };
    const images = canFloat(editor, at) ? BuildAids.images(editor, [at], axis) : [];
    return images.length ? editor.setFloats([at, ...images], !editor.hasFloat(at.x, at.y)) : undefined;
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
