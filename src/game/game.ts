import { signal } from '@preact/signals';
import { sfx } from '../audio/sfx';
import { haptic } from '../native';
import type { LevelDef } from '../data/level-types';
import { memberCost } from '../sim/design';
import { MATERIALS, MATERIAL_LIST, compressionCapacity, type MaterialId } from '../sim/materials';
import type { BreakMode, Design, DesignMember, FailReason, SimEvent, Vec2 } from '../sim/types';
import { vehicleMass } from '../sim/vehicles';
import { F_DEBRIS, PHYSICS_HZ, World, waterSurface, windAt } from '../sim/world';
import { Camera, type Insets } from './camera';
import { Scenery } from './draw-scene';
import { drawAnchors, drawDesign, drawFloat, drawMember, drawNode, drawWorld, pickWorldMember } from './draw-structure';
import { drawVehicle } from './draw-vehicles';
import { EditorModel, type Plan, type PlanIssue } from './editor';
import { Effects } from './effects';
import { THEMES } from './themes';

export type Tool = 'build' | 'erase' | 'move';
export type Pick = MaterialId | 'float';

export interface Outcome {
  success: boolean;
  reason: FailReason | null;
  cost: number;
  overBudget: boolean;
  broken: number;
  /** Highest utilisation reached by a member, 1 = at the limit. */
  peak: number;
  time: number;
  stars: { crossed: boolean; intact: boolean; thrifty: boolean };
  firstBreak: { mode: BreakMode; mat: MaterialId; length: number; force: number; capacity: number } | null;
}

/** What the HUD shows about a member the player tapped. */
export interface Probe {
  mat: MaterialId;
  length: number;
  cost: number;
  tensionMax: number;
  compressionMax: number;
  /** Live values during a test. */
  force?: number;
  util?: number;
  bending?: number;
  /** Index in the player's design while building. */
  index?: number;
}

const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MAX_STEPS_PER_FRAME = 220;

type Gesture =
  | { kind: 'pan'; x: number; y: number; moved: number; startX: number; startY: number }
  | { kind: 'pinch'; dist: number; midX: number; midY: number }
  | { kind: 'draw'; from: Vec2; plan: Plan | null; mirror: Plan | null; x: number; y: number; moved: boolean; leashed: boolean }
  | { kind: 'erase'; changed: boolean }
  | { kind: 'move'; from: Vec2; to: Vec2; issue: PlanIssue | null }
  | { kind: 'float'; x: number; y: number };

export class Game {
  readonly level: LevelDef;
  readonly editor: EditorModel;
  readonly camera = new Camera();

  readonly mode = signal<'build' | 'sim'>('build');
  readonly tool = signal<Tool>('build');
  readonly pick = signal<Pick>('road');
  readonly cost = signal(0);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  readonly isEmpty = signal(true);
  readonly stress = signal(true);
  readonly forces = signal(false);
  readonly speed = signal(1);
  readonly paused = signal(false);
  readonly symmetry = signal(false);
  readonly ghost = signal(false);
  readonly outcome = signal<Outcome | null>(null);
  readonly probe = signal<Probe | null>(null);
  readonly toast = signal<{ text: string; id: number } | null>(null);
  readonly simClock = signal(0);

  /** Called after every change to the bridge. */
  onChange: ((design: Design) => void) | null = null;
  /** Called when a test ends, before the result is shown. */
  onOutcome: ((outcome: Outcome) => void) | null = null;
  slowMotion = true;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scenery: Scenery;
  private readonly effects = new Effects();
  private readonly preview: World;
  private world: World | null = null;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private acc = 0;
  private slowLeft = 0;
  private decided = false;
  private outcomeDelay = 0;
  private pendingOutcome: Outcome | null = null;
  private insets: Insets = { top: 64, right: 12, bottom: 96, left: 12 };
  private dpr = 1;
  private readonly pointers = new Map<number, { x: number; y: number; type: string }>();
  private gesture: Gesture | null = null;
  private selected = -1;
  private selectedSim = -1;
  private weakest = -1;
  private seenVersion = -1;
  private gridPoints: number[] = [];
  private under: Uint8Array = new Uint8Array(0);
  private wetVehicles: boolean[] = [];
  private toastId = 0;
  private readonly wind = new Float64Array(2);
  private probeTick = 0;
  private fitted = false;
  /** While set, the camera tracks a vehicle that starts off-screen, until it reaches its usual framing. */
  private follow: { home: number; lead: number } | null = null;
  /** Shows a moving fingertip that demonstrates the building gesture. */
  guide = false;
  private readonly resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, level: LevelDef, saved: Design | null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.level = level;
    this.editor = new EditorModel(level, saved);
    this.scenery = new Scenery(level, THEMES[level.theme]);
    this.preview = new World(level, { members: [], floats: [] });
    this.pick.value = level.materials[0];
    this.symmetry.value = false;

    const v = level.view;
    for (let x = Math.ceil(v.minX); x <= v.maxX; x++) {
      for (let y = Math.ceil(v.minY); y <= v.maxY; y++) {
        if (this.editor.canPlace(x, y) === null && !this.editor.hasNode(x, y)) this.gridPoints.push(x, y);
      }
    }

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.sync();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
    c.removeEventListener('wheel', this.onWheel);
    sfx.stopEngine();
    sfx.setWind(0);
  }

  // ───────────────────────────── Commands from the HUD ─────────────────────────────

  setInsets(insets: Insets): void {
    this.insets = insets;
    this.recenter();
  }

  recenter(): void {
    const view = this.level.view;
    this.camera.fit(view, this.insets);
    if (this.camera.height > this.camera.width && this.camera.scale < 24) {
      // Upright phone: frame the gap itself rather than the whole site.
      let minX = Infinity;
      let maxX = -Infinity;
      for (const a of this.level.anchors) {
        minX = Math.min(minX, a.x);
        maxX = Math.max(maxX, a.x);
      }
      this.camera.fit({ minX: Math.max(view.minX, minX - 2), maxX: Math.min(view.maxX, maxX + 2), minY: view.minY, maxY: view.maxY }, this.insets);
      this.camera.minScale = Math.min(this.camera.minScale, this.camera.scale * 0.4);
    }
    this.fitted = true;
  }

  zoom(factor: number): void {
    this.camera.zoomAt(this.camera.width / 2, this.camera.height / 2, factor);
  }

  startTest(): void {
    if (this.editor.members.length === 0 && !(this.level.preset?.length ?? 0)) {
      this.say('Construis d’abord un pont !');
      return;
    }
    sfx.unlock();
    sfx.start();
    this.gesture = null;
    this.world = new World(this.level, this.editor.design);
    this.under = new Uint8Array(this.world.x.length);
    this.wetVehicles = this.world.vehicles.map(() => false);
    this.effects.clear();
    this.acc = 0;
    this.slowLeft = 0;
    this.decided = false;
    this.pendingOutcome = null;
    this.outcome.value = null;
    this.paused.value = false;
    this.selectedSim = -1;
    this.probe.value = null;
    this.weakest = -1;
    this.mode.value = 'sim';

    this.follow = null;
    let lead = 0;
    this.world.vehicles.forEach((v, i) => {
      if (v.startTime < this.world!.vehicles[lead].startTime) lead = i;
    });
    const first = this.world.vehicles[lead];
    if (first && this.camera.sx(first.x) < 40 && first.dir === 1) {
      this.follow = { home: this.camera.cx, lead };
      this.camera.cx = Math.min(this.camera.cx, first.x + (0.3 * this.camera.width) / this.camera.scale);
    }
  }

  /** Back to the drawing board. */
  stopTest(): void {
    if (this.follow) this.camera.cx = this.follow.home;
    this.follow = null;
    this.world = null;
    this.mode.value = 'build';
    this.outcome.value = null;
    this.pendingOutcome = null;
    this.probe.value = null;
    this.selected = -1;
    sfx.stopEngine();
  }

  undo(): void {
    if (this.editor.undo()) sfx.tap();
    this.afterEdit();
  }

  redo(): void {
    if (this.editor.redo()) sfx.tap();
    this.afterEdit();
  }

  clearAll(): void {
    this.editor.clear();
    this.afterEdit();
  }

  loadDesign(design: Design): void {
    this.editor.load(design);
    this.afterEdit();
  }

  deleteSelected(): void {
    if (this.selected < 0) return;
    this.editor.beginStroke();
    this.editor.eraseMember(this.selected);
    sfx.erase();
    this.afterEdit();
  }

  setTool(tool: Tool): void {
    this.tool.value = tool;
    this.selected = -1;
    this.probe.value = null;
  }

  setPick(pick: Pick): void {
    this.pick.value = pick;
    this.tool.value = 'build';
    this.selected = -1;
    this.probe.value = null;
  }

  say(text: string): void {
    this.toast.value = { text, id: ++this.toastId };
  }

  /** Runs the test ahead by `seconds` at once (used by automated checks). */
  fastForward(seconds: number): void {
    if (!this.world) return;
    this.world.advance(seconds);
    this.world.events.length = 0;
  }

  private afterEdit(): void {
    this.selected = -1;
    this.probe.value = null;
    this.weakest = -1;
    this.sync();
  }

  private sync(): void {
    if (this.seenVersion === this.editor.version) return;
    const first = this.seenVersion === -1;
    this.seenVersion = this.editor.version;
    this.cost.value = this.editor.cost;
    this.canUndo.value = this.editor.canUndo;
    this.canRedo.value = this.editor.canRedo;
    this.isEmpty.value = this.editor.members.length === 0 && this.editor.floats.length === 0;
    if (!first) this.onChange?.(this.editor.design);
  }

  // ───────────────────────────── Input ─────────────────────────────

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * this.dpr);
    const h = Math.round(rect.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const changed = this.camera.width !== rect.width || this.camera.height !== rect.height;
    this.camera.width = rect.width;
    this.camera.height = rect.height;
    if (changed || !this.fitted) this.recenter();
  }

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private reach(type: string): number {
    const px = type === 'mouse' ? 16 : 30;
    return Math.min(1.4, Math.max(0.42, px / this.camera.scale));
  }

  private onDown = (e: PointerEvent): void => {
    sfx.unlock();
    const p = this.local(e);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events have no capturable pointer.
    }
    this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
    this.follow = null;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.gesture = { kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    const wx = this.camera.wx(p.x);
    const wy = this.camera.wy(p.y);
    const reach = this.reach(e.pointerType);
    const pan: Gesture = { kind: 'pan', x: p.x, y: p.y, moved: 0, startX: p.x, startY: p.y };
    if (this.mode.value === 'sim' || e.button === 1 || e.button === 2) {
      this.gesture = pan;
      return;
    }
    const tool = this.tool.value;
    if (tool === 'erase') {
      this.editor.beginStroke();
      this.gesture = { kind: 'erase', changed: false };
      this.eraseAt(wx, wy, reach);
      return;
    }
    const node = this.editor.nodeNear(wx, wy, reach);
    if (tool === 'move') {
      this.gesture = node && this.editor.isMovable(node.x, node.y) ? { kind: 'move', from: node, to: node, issue: null } : pan;
      return;
    }
    if (this.pick.value === 'float') {
      this.gesture = node ? { kind: 'float', x: node.x, y: node.y } : pan;
      return;
    }
    this.gesture = node ? { kind: 'draw', from: node, plan: null, mirror: null, x: p.x, y: p.y, moved: false, leashed: false } : pan;
    if (node) {
      this.selected = -1;
      this.probe.value = null;
    }
  };

  private onMove = (e: PointerEvent): void => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.local(e);
    const g = this.gesture;
    if (g?.kind === 'pinch' && this.pointers.size >= 2) {
      prev.x = p.x;
      prev.y = p.y;
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (g.dist > 0) this.camera.zoomAt(midX, midY, dist / g.dist);
      this.camera.pan(midX - g.midX, midY - g.midY);
      g.dist = dist;
      g.midX = midX;
      g.midY = midY;
      this.clampCamera();
      return;
    }
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    prev.x = p.x;
    prev.y = p.y;
    if (!g) return;
    const wx = this.camera.wx(p.x);
    const wy = this.camera.wy(p.y);
    if (g.kind === 'pan') {
      g.moved += Math.abs(dx) + Math.abs(dy);
      if (g.moved > 6) {
        this.camera.pan(dx, dy);
        this.clampCamera();
      }
    } else if (g.kind === 'draw') {
      if (Math.hypot(p.x - g.x, p.y - g.y) > 8) g.moved = true;
      if (g.moved) this.updateDraw(g, wx, wy, this.reach(e.pointerType));
    } else if (g.kind === 'erase') {
      this.eraseAt(wx, wy, this.reach(e.pointerType) * 0.8);
    } else if (g.kind === 'move') {
      const tx = Math.round(wx);
      const ty = Math.round(wy);
      if (tx !== g.to.x || ty !== g.to.y) {
        g.to = { x: tx, y: ty };
        g.issue = this.editor.canMove(g.from.x, g.from.y, tx, ty);
      }
    }
  };

  private onUp = (e: PointerEvent): void => {
    const info = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    const g = this.gesture;
    if (!g || !info) return;
    if (g.kind === 'pinch') {
      // Keep panning with the remaining finger.
      const rest = [...this.pointers.values()][0];
      this.gesture = rest ? { kind: 'pan', x: rest.x, y: rest.y, moved: 99, startX: rest.x, startY: rest.y } : null;
      return;
    }
    this.gesture = null;
    if (e.type === 'pointercancel') {
      if (g.kind === 'erase' && !g.changed) this.editor.cancelStroke();
      return;
    }
    if (g.kind === 'pan') {
      if (g.moved <= 6) this.tapAt(info.x, info.y, this.reach(info.type));
    } else if (g.kind === 'draw') {
      if (g.plan?.ok) {
        const plans = [g.plan];
        if (g.mirror?.ok) plans.push(g.mirror);
        this.editor.commit(plans);
        sfx.place(g.plan.parts[0].mat);
        haptic.light();
        if (this.editor.cost > this.level.budget) this.say('Budget dépassé : allège ton pont pour le valider.');
        this.afterEdit();
      } else if (g.plan && g.plan.issue && g.plan.issue !== 'exists') {
        sfx.invalid();
        haptic.warning();
        this.say(ISSUE_TEXT[g.plan.issue]);
      }
    } else if (g.kind === 'erase') {
      if (!g.changed) this.editor.cancelStroke();
      this.afterEdit();
    } else if (g.kind === 'move') {
      if (g.from.x !== g.to.x || g.from.y !== g.to.y) {
        if (this.editor.moveNode(g.from.x, g.from.y, g.to.x, g.to.y)) {
          sfx.place('wood');
          haptic.light();
        }
        else {
          sfx.invalid();
          haptic.warning();
          if (g.issue) this.say(ISSUE_TEXT[g.issue]);
        }
        this.afterEdit();
      }
    } else if (g.kind === 'float') {
      if (this.editor.toggleFloat(g.x, g.y)) {
        sfx.place('road');
        this.afterEdit();
      } else {
        sfx.invalid();
        haptic.warning();
        this.say('Un flotteur s’accroche à un joint du pont, pas à un ancrage.');
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.follow = null;
    const p = this.local(e);
    this.camera.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0016));
    this.clampCamera();
  };

  private clampCamera(): void {
    const v = this.level.view;
    this.camera.clamp({ minX: v.minX - 4, maxX: v.maxX + 4, minY: v.minY - 4, maxY: v.maxY + 4 });
  }

  private eraseAt(wx: number, wy: number, reach: number): void {
    const g = this.gesture;
    const node = this.editor.nodeNear(wx, wy, reach * 0.7);
    if (node && this.editor.eraseFloat(node.x, node.y)) {
      if (g?.kind === 'erase') g.changed = true;
      sfx.erase();
      return;
    }
    const i = this.editor.memberNear(wx, wy, reach * 0.6);
    if (i < 0) return;
    this.editor.eraseMember(i);
    if (g?.kind === 'erase') g.changed = true;
    sfx.erase();
    this.sync();
  }

  private updateDraw(g: Extract<Gesture, { kind: 'draw' }>, wx: number, wy: number, reach: number): void {
    const mat = this.pick.value as MaterialId;
    const snap = this.editor.nodeNear(wx, wy, Math.min(0.7, reach));
    const tx = snap ? snap.x : Math.round(wx);
    const ty = snap ? snap.y : Math.round(wy);
    if (g.plan && g.plan.x2 === tx && g.plan.y2 === ty) return;
    let plan = this.editor.plan(mat, g.from.x, g.from.y, tx, ty);
    g.leashed = false;
    if (!plan.ok && plan.issue === 'length') {
      // Out of reach: keep the far end on the closest point that can be built.
      const max = Math.floor(MATERIALS[mat].maxLength);
      let best = Infinity;
      for (let i = -max; i <= max; i++) {
        for (let j = -max; j <= max; j++) {
          if ((i === 0 && j === 0) || i * i + j * j > MATERIALS[mat].maxLength ** 2) continue;
          const d = (g.from.x + i - wx) ** 2 + (g.from.y + j - wy) ** 2;
          if (d >= best) continue;
          const candidate = this.editor.plan(mat, g.from.x, g.from.y, g.from.x + i, g.from.y + j);
          if (candidate.ok) {
            best = d;
            plan = candidate;
            g.leashed = true;
          }
        }
      }
    }
    g.plan = plan;
    g.mirror = null;
    const axis = this.level.axis;
    if (this.symmetry.value && axis !== undefined && plan.ok) {
      const mirrored = this.editor.plan(mat, 2 * axis - g.from.x, g.from.y, 2 * axis - plan.x2, plan.y2);
      if (mirrored.ok) g.mirror = mirrored;
    }
  }

  private tapAt(sx: number, sy: number, reach: number): void {
    const wx = this.camera.wx(sx);
    const wy = this.camera.wy(sy);
    if (this.mode.value === 'sim' && this.world) {
      this.selectedSim = pickWorldMember(this.world, wx, wy, reach * 0.7);
      this.probeTick = 0;
      if (this.selectedSim < 0) this.probe.value = null;
      else sfx.tap();
      return;
    }
    const i = this.editor.memberNear(wx, wy, reach * 0.6);
    this.selected = i;
    if (i < 0) {
      this.probe.value = null;
      return;
    }
    sfx.tap();
    const m = this.editor.members[i];
    const mat = MATERIALS[m.mat];
    const length = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    this.probe.value = { mat: m.mat, length, cost: memberCost(m), tensionMax: mat.tensionMax, compressionMax: compressionCapacity(mat, length), index: i };
  }

  // ───────────────────────────── Simulation ─────────────────────────────

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.clock += dt;
    this.sync();
    let fxDt = dt;
    if (this.mode.value === 'sim' && this.world) fxDt = this.stepSim(dt);
    this.effects.update(fxDt);
    this.render(fxDt);
  };

  /** Advances the physics; returns the simulated time that elapsed. */
  private stepSim(dt: number): number {
    const world = this.world!;
    let rate = this.paused.value ? 0 : this.speed.value;
    if (this.slowLeft > 0) {
      this.slowLeft -= dt;
      rate = Math.min(rate, 0.12);
    }
    this.acc += dt * rate * PHYSICS_HZ;
    let steps = Math.floor(this.acc);
    this.acc -= steps;
    if (steps > MAX_STEPS_PER_FRAME) steps = MAX_STEPS_PER_FRAME;
    for (let i = 0; i < steps; i++) world.step();

    if (world.events.length) {
      for (const e of world.events) this.onSimEvent(e, world);
      world.events.length = 0;
    }
    if (this.follow) {
      const v = world.vehicles[this.follow.lead];
      const target = v.x + (0.3 * this.camera.width) / this.camera.scale;
      if (target >= this.follow.home) {
        this.camera.cx = this.follow.home;
        this.follow = null;
      } else if (target > this.camera.cx) this.camera.cx = target;
    }
    this.detectSplashes(world);

    let fastest = 0;
    for (const v of world.vehicles) if (v.state === 'driving') fastest = Math.max(fastest, Math.abs(v.vx) / v.spec.speed);
    sfx.setEngine(rate > 0 ? Math.min(1.2, fastest) * (rate < 0.5 ? 0.6 : 1) : 0);
    sfx.setWind(this.level.wind ? Math.hypot(world.wind[0], world.wind[1]) : 0);

    if (!this.decided && world.status !== 'running') {
      this.decided = true;
      this.pendingOutcome = this.summarise(world);
      this.outcomeDelay = world.status === 'success' ? 1.1 : 1.5;
      if (world.status === 'success') {
        sfx.success();
        haptic.success();
        const last = world.vehicles[world.vehicles.length - 1];
        for (const v of world.vehicles) this.effects.confetti(v.x, v.y + 1);
        this.effects.confetti(last.goalX, world.terrain.groundY(last.goalX) + 1);
      } else {
        sfx.fail();
        haptic.failure();
      }
    }
    if (this.pendingOutcome) {
      this.outcomeDelay -= dt;
      if (this.outcomeDelay <= 0) {
        const result = this.pendingOutcome;
        this.pendingOutcome = null;
        this.onOutcome?.(result);
        this.outcome.value = result;
        sfx.stopEngine();
      }
    }
    if (steps > 0 && (world.steps & 0xff) < steps) this.simClock.value = Math.floor(world.time * 10) / 10;
    this.updateProbe(world, dt);
    return (steps / PHYSICS_HZ) || (rate > 0 ? dt * rate : 0);
  }

  private onSimEvent(e: SimEvent, world: World): void {
    if (e.type === 'break') {
      this.effects.breakAt(e.x, e.y, e.mat);
      sfx.snap(e.mat);
      if (world.breaks.length <= 2) haptic.heavy();
      if (world.breaks.length === 1) {
        this.weakest = world.breaks[0].source - (this.level.preset?.length ?? 0);
        if (this.slowMotion && world.status === 'running') this.slowLeft = 0.9;
      }
    } else if (e.type === 'fail') {
      if (e.reason === 'fall' || e.reason === 'flipped') {
        const v = world.vehicles[e.vehicle];
        this.effects.dust(v.x, v.y - 0.5, 10);
      }
    }
  }

  private detectSplashes(world: World): void {
    const water = this.level.water;
    if (!water) return;
    const t = world.time;
    if (this.under.length < world.x.length) this.under = new Uint8Array(world.x.length);
    for (let i = 0; i < world.nNodes; i++) {
      const below = world.y[i] < waterSurface(water, world.x[i], t) ? 1 : 0;
      if (below && !this.under[i]) {
        const speed = Math.hypot(world.vx[i], world.vy[i]);
        if (speed > 2.2 && world.time > 0.5) {
          this.effects.splash(world.x[i], waterSurface(water, world.x[i], t), speed * 0.25);
          sfx.splash(speed * 0.3);
        }
      }
      this.under[i] = below;
    }
    world.vehicles.forEach((v, i) => {
      const wet = v.submerged > 0.02;
      if (wet && !this.wetVehicles[i]) {
        const speed = Math.hypot(v.vx, v.vy);
        this.effects.splash(v.x, waterSurface(water, v.x, t), 2 + speed * 0.5);
        this.effects.splash(v.x + v.spec.length * 0.3, waterSurface(water, v.x, t), 1.5 + speed * 0.3);
        sfx.splash(3 + speed);
      }
      this.wetVehicles[i] = wet;
    });
  }

  private summarise(world: World): Outcome {
    const success = world.status === 'success';
    const cost = this.editor.cost;
    const overBudget = cost > this.level.budget;
    let peak = 0;
    for (let m = 0; m < world.nMembers; m++) {
      if (!(world.mFlags[m] & F_DEBRIS) && world.mPeak[m] > peak) peak = world.mPeak[m];
    }
    const crossed = success && !overBudget;
    const first = world.breaks[0];
    let firstBreak: Outcome['firstBreak'] = null;
    if (first) {
      const all: DesignMember[] = [...(this.level.preset ?? []), ...this.editor.members];
      const m = all[first.source];
      if (m) firstBreak = { mode: first.mode, mat: m.mat, length: Math.hypot(m.x2 - m.x1, m.y2 - m.y1), force: first.force, capacity: first.capacity };
    }
    return {
      success,
      reason: world.failReason,
      cost,
      overBudget,
      broken: world.breaks.length,
      peak,
      time: world.endTime,
      stars: { crossed, intact: crossed && world.breaks.length === 0, thrifty: crossed && cost <= this.level.expertBudget },
      firstBreak,
    };
  }

  private updateProbe(world: World, dt: number): void {
    const m = this.selectedSim;
    if (m < 0) return;
    this.probeTick -= dt;
    if (this.probeTick > 0) return;
    this.probeTick = 0.1;
    if (world.mBroken[m]) {
      this.selectedSim = -1;
      this.probe.value = null;
      return;
    }
    const mat = MATERIAL_LIST[world.mMat[m]];
    const length = world.mL0[m];
    let bending = 0;
    for (let b = 0; b < world.nBends; b++) {
      if (world.bActive[b] && (world.bm1[b] === m || world.bm2[b] === m)) bending = Math.max(bending, world.bUtil[b]);
    }
    this.probe.value = {
      mat: mat.id,
      length,
      cost: Math.round(length * mat.cost),
      tensionMax: mat.tensionMax,
      compressionMax: compressionCapacity(mat, length),
      force: world.mForce[m],
      util: world.mUtil[m],
      bending: mat.deck ? bending : undefined,
    };
  }

  // ───────────────────────────── Rendering ─────────────────────────────

  private render(dt: number): void {
    const ctx = this.ctx;
    const cam = this.camera;
    const level = this.level;
    const world = this.mode.value === 'sim' ? this.world : null;
    const simTime = world ? world.time : 0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (level.wind) {
      if (world) {
        this.wind[0] = world.wind[0];
        this.wind[1] = world.wind[1];
      } else windAt(level.wind, this.clock, this.wind);
    }
    const q = level.quake;
    cam.shake = 0;
    if (world && q && simTime > q.start && simTime < q.start + q.duration) {
      const u = (simTime - q.start) / q.duration;
      const om = 2 * Math.PI * q.freq;
      cam.shake = ((q.accel * Math.sin(Math.PI * u) ** 2) / (om * om)) * Math.sin(om * (simTime - q.start)) * 6;
    }

    this.scenery.drawSky(ctx, cam, this.clock, level.wind ? this.wind[0] : 0);
    this.scenery.drawGorge(ctx, cam);
    this.scenery.drawBackdrop(ctx, cam);
    this.scenery.drawTerrain(ctx, cam);
    this.drawZones(ctx);
    this.drawFlags(ctx, world);

    if (world) {
      drawWorld(ctx, cam, world, this.stress.value, this.selectedSim);
      for (const v of world.vehicles) drawVehicle(ctx, cam, v);
    } else {
      this.drawGrid(ctx);
      if (this.ghost.value) drawDesign(ctx, cam, level.solution.members, [], level.anchors, { ghost: true });
      if (level.preset?.length) drawDesign(ctx, cam, level.preset, level.presetFloats ?? [], level.anchors);
      drawDesign(ctx, cam, this.editor.members, this.editor.floats, level.anchors, { selected: this.selected });
      drawAnchors(ctx, cam, level.anchors);
      this.drawWeakest(ctx);
      for (const v of this.preview.vehicles) drawVehicle(ctx, cam, v);
      this.drawVehicleTags(ctx);
      this.drawGuide(ctx);
      this.drawGesture(ctx);
    }

    this.scenery.drawWater(ctx, cam, this.clock, simTime);
    this.effects.draw(ctx, cam);
    if (level.wind) this.effects.drawWind(ctx, cam, dt, this.wind[0], this.wind[1]);
    if (world && this.forces.value) this.drawForces(ctx, world);
  }

  private pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string, size = 13): void {
    ctx.font = `600 ${size}px ${FONT}`;
    const w = ctx.measureText(text).width + size * 1.2;
    const h = size * 1.75;
    const left = Math.min(this.camera.width - w - 6, Math.max(6, x - w / 2));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(left + h / 2, y, h / 2, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.arc(left + w - h / 2, y, h / 2, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, left + w / 2, y + 0.5);
  }

  private drawGrid(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    const g = this.gesture;
    const pts = this.gridPoints;
    const r = Math.max(1.1, Math.min(2.4, cam.scale * 0.055));
    ctx.fillStyle = this.scenery.theme.stars ? 'rgba(255, 255, 255, 0.34)' : 'rgba(20, 40, 70, 0.3)';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = cam.sx(pts[i]);
      const y = cam.sy(pts[i + 1]);
      if (x < -4 || y < -4 || x > cam.width + 4 || y > cam.height + 4) continue;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    if (g?.kind === 'draw') {
      // Points the current material can reach from the starting joint.
      const max = MATERIALS[this.pick.value as MaterialId].maxLength;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const d = Math.hypot(pts[i] - g.from.x, pts[i + 1] - g.from.y);
        if (d > max) continue;
        const x = cam.sx(pts[i]);
        const y = cam.sy(pts[i + 1]);
        ctx.moveTo(x + r * 1.7, y);
        ctx.arc(x, y, r * 1.7, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(cam.sx(g.from.x), cam.sy(g.from.y), max * cam.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawZones(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    for (const z of this.level.noBuild ?? []) {
      const x = cam.sx(z.x1);
      const y = cam.sy(z.y2);
      const w = (z.x2 - z.x1) * cam.scale;
      const h = (z.y2 - z.y1) * cam.scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 107, 74, 0.1)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255, 107, 74, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let d = -h; d < w; d += 16) {
        ctx.moveTo(x + d, y + h);
        ctx.lineTo(x + d + h, y);
      }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 107, 74, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
      this.pill(ctx, z.label, x + w / 2, y + 16, 'rgba(255, 107, 74, 0.92)', '#fff', 12);
    }
  }

  private drawFlags(ctx: CanvasRenderingContext2D, world: World | null): void {
    const cam = this.camera;
    const s = cam.scale;
    const done = new Set<number>();
    const terrain = this.preview.terrain;
    this.level.vehicles.forEach((v, i) => {
      if (done.has(v.goalX)) return;
      done.add(v.goalX);
      const x = cam.sx(v.goalX);
      const y = cam.sy(terrain.groundY(v.goalX));
      const h = 2.4 * s;
      ctx.strokeStyle = '#2b303b';
      ctx.lineWidth = Math.max(2, s * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - h);
      ctx.stroke();
      const wave = Math.sin(this.clock * 3 + i) * 0.08 * s;
      const fw = 1.15 * s;
      const fh = 0.75 * s;
      const reached = world?.vehicles[i]?.state === 'arrived';
      const dir = v.dir ?? 1;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.quadraticCurveTo(x + (dir * fw) / 2, y - h - wave, x + dir * fw, y - h + wave);
      ctx.lineTo(x + dir * fw, y - h + fh + wave);
      ctx.quadraticCurveTo(x + (dir * fw) / 2, y - h + fh - wave, x, y - h + fh);
      ctx.closePath();
      ctx.fillStyle = reached ? '#22c55e' : '#ffffff';
      ctx.fill();
      ctx.clip();
      if (!reached) {
        ctx.fillStyle = '#2b303b';
        const cell = fh / 3;
        for (let cx = 0; cx < 5; cx++) {
          for (let cy = 0; cy < 3; cy++) {
            if ((cx + cy) % 2 === 0) ctx.fillRect(x + (dir > 0 ? cx * cell : -(cx + 1) * cell), y - h + cy * cell - 2, cell, cell + 2);
          }
        }
      }
      ctx.restore();
    });
  }

  private drawVehicleTags(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    if (cam.scale < 12) return;
    let lastX = -Infinity;
    let lift = 0;
    for (const v of [...this.preview.vehicles].sort((a, b) => a.x - b.x)) {
      const sx = cam.sx(v.x);
      if (sx < 30 || sx > cam.width - 30) continue;
      const tonnes = vehicleMass(v.spec) / 1000;
      const label = `${VEHICLE_NAMES[v.spec.id]} · ${tonnes < 1 ? Math.round(tonnes * 1000) + ' kg' : tonnes.toFixed(1).replace('.', ',') + ' t'}`;
      // Labels of vehicles parked close together are stacked rather than overlapped.
      lift = sx - lastX < 130 ? lift + 24 : 0;
      lastX = sx;
      this.pill(ctx, label, sx, cam.sy(v.y + v.spec.bodyTop) - 18 - lift, 'rgba(22, 28, 40, 0.78)', '#fff', 12);
    }
  }

  /** A fingertip sliding from the first anchor to the last, to show how a bar is drawn. */
  private drawGuide(ctx: CanvasRenderingContext2D): void {
    if (!this.guide || this.gesture || this.editor.members.length > 0) return;
    const road = this.level.solution.members.filter((m) => m.mat === 'road');
    if (road.length === 0) return;
    const a = road[0];
    const b = road[road.length - 1];
    const cam = this.camera;
    const cycle = (this.clock % 2.6) / 2.6;
    const press = Math.min(1, cycle / 0.12);
    const u = Math.min(1, Math.max(0, (cycle - 0.15) / 0.55));
    const ease = u * u * (3 - 2 * u);
    const fade = cycle > 0.85 ? 1 - (cycle - 0.85) / 0.15 : 1;
    const x1 = cam.sx(a.x1);
    const y1 = cam.sy(a.y1);
    const x = x1 + (cam.sx(b.x2) - x1) * ease;
    const y = y1 + (cam.sy(b.y2) - y1) * ease;
    ctx.globalAlpha = fade;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash([2, 12]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
    const r = 22 - 5 * press;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r + 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = 'rgba(20, 33, 61, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawWeakest(ctx: CanvasRenderingContext2D): void {
    const m = this.editor.members[this.weakest];
    if (!m) return;
    const cam = this.camera;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    ctx.strokeStyle = `rgba(255, 60, 60, ${0.35 + 0.45 * pulse})`;
    ctx.lineWidth = Math.max(8, cam.scale * 0.5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cam.sx(m.x1), cam.sy(m.y1));
    ctx.lineTo(cam.sx(m.x2), cam.sy(m.y2));
    ctx.stroke();
  }

  private drawGesture(ctx: CanvasRenderingContext2D): void {
    const g = this.gesture;
    const cam = this.camera;
    const s = cam.scale;
    if (!g) return;
    if (g.kind === 'draw') {
      const fx = cam.sx(g.from.x);
      const fy = cam.sy(g.from.y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(11, s * 0.42), 0, Math.PI * 2);
      ctx.stroke();
      const plan = g.plan;
      if (!plan) return;
      const drawPlan = (p: Plan) => {
        for (const part of p.parts) {
          drawMember(ctx, s, part.mat, cam.sx(part.x1), cam.sy(part.y1), cam.sx(part.x2), cam.sy(part.y2), { alpha: p.ok ? 0.8 : 0.45, stress: p.ok ? undefined : '#ff5a4f' });
        }
        for (const part of p.parts) {
          if (!this.editor.hasNode(part.x2, part.y2)) drawNode(ctx, s, cam.sx(part.x2), cam.sy(part.y2), false, 0.9);
          if (!this.editor.hasNode(part.x1, part.y1)) drawNode(ctx, s, cam.sx(part.x1), cam.sy(part.y1), false, 0.9);
        }
      };
      if (plan.parts.length === 0 && !plan.ok) {
        ctx.strokeStyle = 'rgba(255, 90, 79, 0.85)';
        ctx.lineWidth = Math.max(3, s * 0.12);
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(cam.sx(plan.x2), cam.sy(plan.y2));
        ctx.stroke();
        ctx.setLineDash([]);
      } else drawPlan(plan);
      if (g.mirror) drawPlan(g.mirror);
      const tx = cam.sx(plan.x2);
      const ty = cam.sy(plan.y2);
      ctx.strokeStyle = plan.ok ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 90, 79, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tx, ty, Math.max(15, s * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      if (plan.ok) {
        const total = plan.cost + (g.mirror?.cost ?? 0);
        const len = plan.length;
        const text = `${len.toFixed(1).replace('.', ',')} m${g.leashed ? ' (maximum)' : ''} · ${total >= 0 ? '+' : '−'}${Math.abs(total)} €`;
        const over = this.editor.cost + total > this.level.budget;
        this.pill(ctx, text, tx, ty - Math.max(46, s * 0.9), over ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.9)', '#fff', 14);
      } else if (plan.issue) {
        this.pill(ctx, ISSUE_SHORT[plan.issue], tx, ty - Math.max(46, s * 0.9), 'rgba(220, 50, 40, 0.95)', '#fff', 14);
      }
    } else if (g.kind === 'move') {
      const ok = !g.issue;
      for (const m of this.editor.membersAt(g.from.x, g.from.y)) {
        const fromFirst = m.x1 === g.from.x && m.y1 === g.from.y;
        const ox = fromFirst ? m.x2 : m.x1;
        const oy = fromFirst ? m.y2 : m.y1;
        drawMember(ctx, s, m.mat, cam.sx(ox), cam.sy(oy), cam.sx(g.to.x), cam.sy(g.to.y), { alpha: 0.7, stress: ok ? undefined : '#ff5a4f' });
      }
      if (this.editor.hasFloat(g.from.x, g.from.y)) drawFloat(ctx, s, cam.sx(g.to.x), cam.sy(g.to.y), 0.6);
      drawNode(ctx, s, cam.sx(g.to.x), cam.sy(g.to.y), false);
      ctx.strokeStyle = ok ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 90, 79, 0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cam.sx(g.to.x), cam.sy(g.to.y), Math.max(15, s * 0.5), 0, Math.PI * 2);
      ctx.stroke();
      if (g.issue) this.pill(ctx, ISSUE_SHORT[g.issue], cam.sx(g.to.x), cam.sy(g.to.y) - Math.max(46, s * 0.9), 'rgba(220, 50, 40, 0.95)', '#fff', 14);
    } else if (g.kind === 'float') {
      drawFloat(ctx, s, cam.sx(g.x), cam.sy(g.y), 0.5);
    }
  }

  private arrow(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, color: string): void {
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    const ux = dx / len;
    const uy = dy / len;
    const head = Math.min(12, len * 0.45);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx - ux * head * 0.8, y + dy - uy * head * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dx, y + dy);
    ctx.lineTo(x + dx - ux * head - uy * head * 0.55, y + dy - uy * head + ux * head * 0.55);
    ctx.lineTo(x + dx - ux * head + uy * head * 0.55, y + dy - uy * head - ux * head * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  /** Arrows for the forces that enter and leave the bridge: wheel loads and support reactions. */
  private drawForces(ctx: CanvasRenderingContext2D, world: World): void {
    const cam = this.camera;
    const pxPerN = (cam.scale * 2.6) / 40e3;
    const kn = (n: number) => `${(n / 1000).toFixed(n < 9500 ? 1 : 0).replace('.', ',')} kN`;
    for (let i = 0; i < world.nNodes; i++) {
      if (!world.fixed[i]) continue;
      const rx = world.rx[i];
      const ry = world.ry[i];
      const mag = Math.hypot(rx, ry);
      if (mag < 400) continue;
      const len = Math.min(cam.scale * 4.5, Math.max(18, mag * pxPerN));
      const x = cam.sx(world.x[i]);
      const y = cam.sy(world.y[i]);
      const dx = (rx / mag) * len;
      const dy = (-ry / mag) * len;
      // Drawn pushing into the joint, so the arrow tip sits on the anchor.
      this.arrow(ctx, x - dx, y - dy, dx, dy, '#16a34a');
      this.pill(ctx, kn(mag), x - dx * 1.08, y - dy * 1.08 + (dy < 0 ? 12 : -12), 'rgba(22, 163, 74, 0.95)', '#fff', 12);
    }
    for (const v of world.vehicles) {
      for (let i = 0; i < v.n; i++) {
        const load = v.wLoad[i];
        if (load < 300) continue;
        const len = Math.min(cam.scale * 4.5, Math.max(18, load * pxPerN));
        const x = cam.sx(v.wx[i]);
        const y = cam.sy(v.wy[i] - v.spec.wheelRadius);
        this.arrow(ctx, x, y - len - 4, 0, len, '#d946ef');
        this.pill(ctx, kn(load), x, y - len - 18, 'rgba(192, 38, 211, 0.95)', '#fff', 12);
      }
    }
  }
}

export const VEHICLE_NAMES = {
  scooter: 'Scooter',
  car: 'Voiture',
  van: 'Camionnette',
  truck: 'Camion',
  bus: 'Autobus',
} as const;

const ISSUE_TEXT: Record<PlanIssue, string> = {
  length: 'Trop long pour ce matériau.',
  terrain: 'Impossible de construire dans la roche.',
  zone: 'Cette zone doit rester libre.',
  bounds: 'Trop loin du chantier.',
  exists: 'Il y a déjà une barre ici.',
};

const ISSUE_SHORT: Record<PlanIssue, string> = {
  length: 'Trop long',
  terrain: 'Roche',
  zone: 'Zone interdite',
  bounds: 'Hors chantier',
  exists: 'Déjà construit',
};
