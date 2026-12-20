import { signal } from '@preact/signals';
import { sfx } from '../audio/sfx';
import { haptic, sceneDrawn } from '../native';
import { finishBackX, finishX, openingView, type LevelDef } from '../data/level-types';
import { memberCost } from '../sim/design';
import type { Fitting } from '../sim/fittings';
import { heightLacking } from '../sim/coasting';
import { SwingMeter, type Swing } from './swing';
import { MATERIALS, MATERIAL_LIST, compressionCapacity, reachesAnywhere, type MaterialId } from '../sim/materials';
import type { BreakMode, Design, DesignMember, FailReason, SimEvent, Vec2 } from '../sim/types';
import { vehicleMass, type Vehicle } from '../sim/vehicles';
import { F_DEBRIS, F_DECK, PHYSICS_HZ, World, waterSurface, windAt } from '../sim/world';
import { Camera, type Framing, type Insets } from './camera';
import { drawAnchors, drawDesign, drawFloat, drawMember, drawNode, drawWorld, pickWorldMember, snowDepth } from './draw-structure';
import { drawBirds, drawWaterLife } from './ambient';
import { Blockers, Outline, drawBeam, drawDropShadow, drawLitBars, drawReflections, sunDirection, vehicleLights, type Light, type Mirror } from './lighting';
import { DECOR, type Scene } from './decor';
import { releaseCanvas } from './release';
import { drawHeadlights, drawFarVehicle, drawVehicle } from './draw-vehicles';
import { drawFittings, drawWeights, drawWorldFittings, drawWorldWeights } from './draw-port';
import type { Refusal } from '../data/limits';
import { EditorModel, type Plan, type PlanIssue } from './editor';
import { Effects } from './effects';
import { governor } from './governor';
import { meetingFraming } from './meeting';
import { Port, type PortVerdict } from './port';
import { PortView } from './port-view';
import { Scenery } from './scenery';
import { Siege } from './siege';
import { drawOpenedMark, openedJoint, type OpenedJoint } from './stone-report';
import { THEMES, type LoadView } from './themes';
import { WeatherFx } from './weather-fx';
import { weatherLook, type WeatherLook } from './weather-look';
import { BuildAids } from './tools-touch';
import type { SeriesPlan } from './tools-series';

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
  /**
   * The first piece to give way; `old` when it belongs to the bridge that was there before the
   * player, `blow` when it gave way to a boulder.
   */
  firstBreak: { mode: BreakMode; mat: MaterialId; length: number; force: number; capacity: number; old: boolean; blow: boolean; x: number } | null;
  /** The joint of stone that folded like a hinge before anything broke: what the fall began with. */
  opened: OpenedJoint | null;
  /** A joint of the masonry opened on the way, props apart: the work held, but it is not intact. */
  gaped: boolean;
  /** On a bridge that moves: what went wrong with the manoeuvre, if that is what lost the test. */
  port?: PortVerdict | null;
  /** For a vehicle with no engine that ran out of speed: how much higher its road still climbed ahead of it, m. */
  lacking?: number;
  /** In an earthquake, when the deck swung in time with the ground before anything gave way: how far. */
  swing?: Swing;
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
  /** For a stone: how near the joint of its that is nearest to opening is to it, 1 = at the edge. */
  joint?: number;
  /** Index in the player's design while building. */
  index?: number;
  /** A piece of the bridge that was there before the player. */
  old?: boolean;
  /** A piston on the drawing board: what it changes by when the bridge opens, and the least and the most it can, m. */
  stroke?: { value: number; min: number; max: number };
  /** A piston under test: how far it has gone (0 to 1), what it strains with (a share of what its pump can give), and whether it has stalled. */
  piston?: { u: number; effort: number; stalled: boolean; moving: boolean };
}

const FONT = 'Nunito, ui-rounded, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MAX_STEPS_PER_FRAME = 220;

/**
 * The share of the way to its goal that the view covers in a frame lasting `dt`, for a view that
 * covers `share` of it in a sixtieth of a second. A glide then lasts as long on a screen that draws
 * a hundred and twenty times a second, or thirty, as on one that draws sixty.
 */
const eased = (share: number, dt: number): number => 1 - Math.pow(1 - share, dt * 60);

type Gesture =
  | { kind: 'pan'; x: number; y: number; moved: number; startX: number; startY: number }
  | { kind: 'pinch'; dist: number; midX: number; midY: number }
  | { kind: 'draw'; from: Vec2; plan: Plan | null; mirror: Plan | null; x: number; y: number; moved: boolean; leashed: boolean }
  | { kind: 'erase'; changed: boolean; told?: boolean }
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
  /** Bumped on every change to the bridge: what is left of what the site rations is read again. */
  readonly edits = signal(0);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  readonly isEmpty = signal(true);
  /** What the colours of the bridge show during a test. */
  readonly view = signal<LoadView>('load');
  readonly forces = signal(false);
  /** The load of the most loaded piece, as a share of its strength: right now, and the highest reached in this test. */
  readonly load = signal<{ now: number; peak: number }>({ now: 0, peak: 0 });
  readonly speed = signal(1);
  readonly paused = signal(false);
  readonly symmetry = signal(false);
  /** The aids to building a long bridge: the Série tool, rows of floats, the sweep of the eraser (see `tools-touch.ts`). */
  readonly aids = new BuildAids();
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
  /** Set while a sheet covers the scene: the test waits for the player to come back to it. */
  frozen = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scenery: Scenery;
  private readonly look: WeatherLook;
  private readonly fx: WeatherFx;
  private readonly effects = new Effects();
  private readonly preview: World;
  /** The bombardment, where the level has one: what is shown of it on the plan and during a test. */
  private readonly siege: Siege | null;
  /** The harbour, where the bridge has to move for boats: the plan of the manoeuvre, and the boats as they are drawn. */
  readonly port: Port | null;
  private readonly portView: PortView | null;
  /** What the light needs of the frame being drawn: the bars, what stops a beam, what shines. */
  private readonly outline = new Outline();
  private readonly blockers = new Blockers();
  private readonly shining: Light[] = [];
  /** The way sunlight travels across this site, and how dark the shadows it throws are, 0 to 1. */
  private readonly sunWay: Vec2;
  private readonly shade: number;
  /** Shadows, reflections and cast beams. Off, the picture is the plain one: what the tools compare it with. */
  lighting = true;
  /** Brightens the load colours to make up for the weather's dim light. */
  private readonly gain: [number, number, number] | null;
  private readonly snow: number;
  private readonly lights: boolean;
  private world: World | null = null;
  private raf = 0;
  private last = 0;
  /** Real time since the level opened, s: drives the interface's own animations. */
  private clock = 0;
  /** Time as the scene lives it: it stops when the test is paused and slows down with it. */
  private worldTime = 0;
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
  /** A piece of the bridge that was there before the player, picked to be read: index in the level's own members. */
  private selectedOld = -1;
  private selectedSim = -1;
  private weakest = -1;
  /** The joint of stone the last fall began with, on the plan. */
  private weakJoint: OpenedJoint | null = null;
  /** Whether the test under way has shown its work of stone beginning to fold. */
  private foldSeen = false;
  private seenVersion = -1;
  private gridPoints: number[] = [];
  private under: Uint8Array = new Uint8Array(0);
  private wetVehicles: boolean[] = [];
  private toastId = 0;
  private readonly wind = new Float64Array(2);
  private probeTick = 0;
  private loadTick = 0;
  private loads = new Float64Array(0);
  private fitted = false;
  private zoomFloor = Infinity;
  /** While set, the camera tracks a vehicle that starts off-screen, until it reaches its usual framing. */
  private follow: { home: number; lead: number; scale?: number } | null = null;
  /** A sheet (brief, hints, result) is shown over the picture. */
  private covered = false;
  /** A long road driven both ways: during a test the view holds both convoys, and draws in on their meeting. */
  private readonly meeting: boolean;
  /** Set once the camera has left its framing to go with the last vehicle: where to come back to. */
  private chase: { home: number; homeY: number; homeScale: number } | null = null;
  /** The player has moved the view during this test: the camera no longer moves by itself. */
  private handsOn = false;
  /** How much more of the screen is kept ahead of a convoy that runs fast, as a share of its width: eased over time. */
  private lookAhead = 0;
  /** The scale at which the test under way is watched (0: not yet known), and the share of it that speed takes off. */
  private watchScale = 0;
  private drawBack = 0;
  /** In an earthquake: what the deck does about the place where it rested. */
  private swing: SwingMeter | null = null;
  /** Shows a moving fingertip that demonstrates the building gesture. */
  guide = false;
  /** Size of the text drawn on the canvas, relative to 16 px type. */
  private ui = 1;
  private pills: { text: string; x: number; y: number; bg: string; fg: string; size: number }[] = [];
  private known = new Map<string, DesignMember>();
  /** Members that have just been placed or removed, and when: they flash in, or fade out. */
  private fresh: { m: DesignMember; t: number }[] = [];
  private gone: { m: DesignMember; t: number }[] = [];
  private tick = 0;
  private sprayDue = 0;
  private landed: number[] = [];
  private readonly resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, level: LevelDef, saved: Design | null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.level = level;
    this.editor = new EditorModel(level, saved);
    const theme = THEMES[level.theme];
    this.look = weatherLook(level.weather);
    this.scenery = new Scenery(level, theme, this.look);
    this.fx = new WeatherFx(level, theme, this.look);
    this.fx.onThunder = (strength, delay) => sfx.thunder(strength, delay);
    const grade = this.look.grade;
    this.gain = grade ? [255 / grade[0], 255 / grade[1], 255 / grade[2]] : null;
    this.snow = snowDepth(level.deckLoad);
    this.lights = this.look.lights || theme.stars;
    this.sunWay = sunDirection(theme.sunX, theme.sunY);
    // Under the black sky of the Moon, shadows are as dark as they get; by moonlight on Earth, faint.
    this.shade = this.look.sun * (level.theme === 'moon' ? 1 : theme.stars ? 0.45 : 1);
    sfx.setAmbience({ birds: (level.weather === 'clear' || level.weather === 'cloudy') && (level.theme === 'meadow' || level.theme === 'river' || level.theme === 'castle' || level.theme === 'quarry'), water: !!level.water });
    this.preview = new World(level, { members: [], floats: [] });
    this.siege = level.attacks?.length ? new Siege(level, this.preview.terrain, this.effects) : null;
    this.port = level.boats?.length || level.stages?.length || level.fittings?.length || level.materials.includes('piston') ? new Port(level) : null;
    this.portView = this.port ? new PortView(this.port, this.effects) : null;
    // A long road driven both ways: the picture is where the vehicles meet. Not in a harbour nor under
    // a bombardment: there the thing to watch is the bridge that opens, the boat, the boulder, and only
    // the whole site shows them.
    this.meeting = !!level.course && level.vehicles.some((v) => v.dir === -1) && !this.port && !level.attacks?.length;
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
    // The pixels of this site are handed back now, not when the collector comes round (see release.ts).
    this.scenery.dispose();
    DECOR[this.level.theme]?.release?.();
    releaseCanvas(this.canvas);
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
    c.removeEventListener('wheel', this.onWheel);
    sfx.stopEngine();
    sfx.setWind(0);
    sfx.setRain(0);
    sfx.setQuake(0);
    sfx.setAmbience(null);
    this.portView?.end();
  }

  // ───────────────────────────── Commands from the HUD ─────────────────────────────

  setInsets(insets: Insets): void {
    const was = this.insets;
    if (Math.abs(was.top - insets.top) < 1 && Math.abs(was.bottom - insets.bottom) < 1 && Math.abs(was.left - insets.left) < 1 && Math.abs(was.right - insets.right) < 1) return;
    this.insets = insets;
    if (this.fitted) this.frameHome(true);
  }

  /** Goes to the view of the site: gliding, or at once (after the screen has turned). */
  private frameHome(glide: boolean): void {
    const home = this.homeFraming();
    if (glide) this.camera.glideTo(home);
    else this.camera.apply(home);
    // Whatever the framing, the player can zoom out far enough to see the whole site.
    this.camera.minScale = Math.min(this.camera.minScale, this.zoomFloor);
  }

  /** The framing that shows the whole site between the bars of the interface. */
  private homeFraming(): Framing {
    // The site, with room for the cloth of its flags and for the whole of the vehicle that waits at its edge.
    const view = openingView(this.level);
    const back = finishBackX(this.level);
    const cam = this.camera;
    const full = cam.framing(view, this.insets);
    this.zoomFloor = full.scale * 0.9;
    // A long course is as wide as the screen and a fraction of its height: what is left over goes
    // to the sky rather than to the ground under the road, two thirds to one.
    if (this.level.course) {
      const free = cam.height - this.insets.top - this.insets.bottom;
      const spare = free / full.scale - (view.maxY - view.minY);
      if (spare > 0) full.cy += spare / 6;
    }
    if (cam.height <= cam.width || full.scale >= 24) return full;
    // Held upright, the whole site would be tiny: frame the bridge and the
    // finish flag if they fit comfortably, the bridge alone on a phone.
    // Three metres on the far bank: the windsock stands there, and must not be cut in half.
    const left = Math.max(view.minX, this.scenery.gapMin - 2);
    const right = Math.min(view.maxX, this.scenery.gapMax + 3);
    const flag = Math.min(view.maxX, Math.max(right, finishX(this.level) + 1.9));
    if (back !== null) {
      // Vehicles cross both ways: each bank has its flag, close to the bridge, and both are worth seeing.
      return cam.framing({ minX: Math.max(view.minX, Math.min(left, back - 1.9)), maxX: flag, minY: view.minY, maxY: view.maxY }, this.insets);
    }
    const wide = cam.framing({ minX: left, maxX: flag, minY: view.minY, maxY: view.maxY }, this.insets);
    if (wide.scale >= 20) return wide;
    const alone = cam.framing({ minX: left, maxX: right, minY: view.minY, maxY: view.maxY }, this.insets);
    // On a site so long that two metres of bank are a few points, the anchors at its two ends would be
    // cut by the edges of the screen: they get eighteen points of room.
    const room = 18 / alone.scale;
    if (room <= 2) return alone;
    return cam.framing({ minX: Math.max(view.minX, this.scenery.gapMin - room), maxX: Math.min(view.maxX, this.scenery.gapMax + Math.max(3, room)), minY: view.minY, maxY: view.maxY }, this.insets);
  }

  /** Glides back to the view of the whole site. */
  recenter(): void {
    this.follow = null;
    this.tookOver();
    this.frameHome(true);
  }

  /** The player has moved the view: it stays where they put it, and the camera stops going with the vehicles. */
  private tookOver(): void {
    this.chase = null;
    this.handsOn = true;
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
    this.load.value = { now: 0, peak: 0 };
    this.loadTick = 0;
    this.weakest = -1;
    this.weakJoint = null;
    this.foldSeen = false;
    this.mode.value = 'sim';
    this.siege?.begin(this.world);
    this.port?.setLook('closed', false);
    this.portView?.begin();
    if (this.port) this.port.joint.value = null;
    this.landed = [];
    this.fresh.length = 0;
    this.gone.length = 0;

    // A view still gliding to the site (the level has just opened) is there at once: the test is
    // watched from the site's own framing, and the view comes back to it afterwards.
    this.camera.settle();
    this.follow = null;
    // A test started again from its result: back to where the last one was watched from.
    if (this.chase) {
      this.camera.cx = this.chase.home;
      this.camera.cy = this.chase.homeY;
      this.camera.scale = this.chase.homeScale;
    }
    this.chase = null;
    this.handsOn = false;
    this.lookAhead = 0;
    this.watchScale = 0;
    this.drawBack = 0;
    this.swing = this.level.quake ? new SwingMeter(this.world, this.editor.members, this.level.quake) : null;
    let lead = 0;
    this.world.vehicles.forEach((v, i) => {
      if (v.startTime < this.world!.vehicles[lead].startTime) lead = i;
    });
    const first = this.world.vehicles[lead];
    const closer = first && first.dir === 1 ? this.closeUpScale() : 0;
    // (Not on a long road driven both ways: there the view holds both convoys, see `chaseLast`.)
    if (first && !this.meeting && first.dir === 1 && (closer > 0 || this.camera.sx(first.x) < 40)) {
      // The convoy waits out of the picture, or is too small to read on a long course seen whole:
      // the view goes to it (in a glide, in height too, and closing in: see `stepSim`), goes with
      // it, and is put back where it was when the test stops.
      this.follow = { home: closer > 0 ? Infinity : this.camera.cx, lead, scale: closer || undefined };
      this.chase = { home: this.camera.cx, homeY: this.camera.cy, homeScale: this.camera.scale };
    }
  }

  /**
   * The scale at which a test is watched when the whole of a long course is on the screen: close
   * enough to read the vehicles and the colours of the pieces under them (on a phone, a car on a
   * hundred metres of road is a dozen points long). 0 when the view is to stay as it is: a site
   * that is not a long course, a view the player has already brought closer, or a level where
   * things happen away from the convoy (boulders, boats), which only the whole site shows.
   */
  private closeUpScale(): number {
    const { level, camera: cam } = this;
    if (!level.course || level.sandbox || level.attacks?.length || 'boats' in level) return 0;
    // Nor where vehicles come from both ends: no one convoy is the one to go with.
    if (level.vehicles.some((v) => v.dir === -1)) return 0;
    const whole = this.zoomFloor / 0.9;
    if (!isFinite(whole) || cam.scale > whole * 1.05) return 0;
    // Thirty metres of road across the free width, and never closer than 22 px per metre.
    const want = Math.min(22, (cam.width - this.insets.left - this.insets.right) / 30);
    return whole < want * 0.8 ? want : 0;
  }

  /** Back to the drawing board. */
  stopTest(): void {
    if (this.chase) {
      this.camera.cx = this.chase.home;
      this.camera.cy = this.chase.homeY;
      this.camera.scale = this.chase.homeScale;
    } else if (this.follow) this.camera.cx = this.follow.home;
    this.follow = null;
    this.chase = null;
    this.world = null;
    this.mode.value = 'build';
    this.outcome.value = null;
    this.pendingOutcome = null;
    this.probe.value = null;
    this.selected = -1;
    this.selectedOld = -1;
    sfx.stopEngine();
    this.portView?.end();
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
    this.selectedOld = -1;
    this.probe.value = null;
    if (this.port) this.port.joint.value = null;
  }

  setPick(pick: Pick): void {
    this.pick.value = pick;
    this.tool.value = 'build';
    this.selected = -1;
    this.selectedOld = -1;
    this.probe.value = null;
    if (this.port) this.port.joint.value = null;
  }

  /** Puts a fitting on the joint the player has touched, or takes it off if it is there. */
  toggleFitting(kind: Fitting): void {
    const at = this.port?.joint.value;
    if (!at) return;
    const issue = this.editor.fittings.toggle(kind, at.x, at.y);
    if (issue) {
      sfx.invalid();
      haptic.warning();
      this.say(FITTING_ISSUE[issue]);
      return;
    }
    if (this.editor.fittings.has(kind, at.x, at.y)) sfx.place(kind === 'weight' ? 'road' : 'steel');
    else sfx.erase();
    haptic.light();
    this.sync();
  }

  /** Sets the mass of the counterweight on the joint the player has touched, kg. */
  setWeight(mass: number): void {
    const at = this.port?.joint.value;
    if (!at || !this.editor.fittings.setWeight(at.x, at.y, mass)) return;
    sfx.tap();
    this.sync();
  }

  /** Sets what the piston the player has touched changes by when the bridge opens, m. */
  setStroke(stroke: number): void {
    const probe = this.probe.value;
    if (this.selected < 0 || !probe?.stroke || !this.editor.fittings.setStroke(this.selected, stroke)) return;
    const m = this.editor.members[this.selected];
    this.probe.value = { ...probe, stroke: { ...probe.stroke, value: m.stroke ?? 0 } };
    this.sync();
  }

  say(text: string): void {
    this.toast.value = { text, id: ++this.toastId };
  }

  /** The words for a refusal: the site's own where it rations what was asked, the general ones otherwise. */
  private refused(issue: PlanIssue, short: boolean, own: Refusal | null | undefined = this.editor.refusal): string {
    if (issue === 'limit' && own) return short ? own.short : own.text;
    return (short ? ISSUE_SHORT : ISSUE_TEXT)[issue];
  }

  /** Runs the test ahead by `seconds` at once (used by automated checks). */
  fastForward(seconds: number): void {
    if (!this.world) return;
    this.world.advance(seconds);
    this.world.events.length = 0;
    // The events are skipped, not what they recorded: the first piece to give way still shows on the plan.
    if (this.weakest < 0 && this.world.breaks.length) this.weakest = this.world.breaks[0].source;
  }

  private afterEdit(): void {
    this.selected = -1;
    this.selectedOld = -1;
    this.probe.value = null;
    this.weakest = -1;
    this.weakJoint = null;
    if (this.port) this.port.joint.value = null;
    this.sync();
  }

  private sync(): void {
    if (this.seenVersion === this.editor.version) return;
    const first = this.seenVersion === -1;
    this.seenVersion = this.editor.version;
    this.siege?.plan(this.editor.members);
    if (this.port) {
      this.port.setDesign(this.editor.design);
      // A joint that has lost its last bar has nothing left to be fitted with.
      const at = this.port.joint.value;
      if (at && this.editor.membersAt(at.x, at.y).length === 0) this.port.joint.value = null;
    }
    this.cost.value = this.editor.cost;
    this.edits.value = this.editor.version;
    this.canUndo.value = this.editor.canUndo;
    this.canRedo.value = this.editor.canRedo;
    this.isEmpty.value = this.editor.members.length === 0 && this.editor.floats.length === 0 && this.editor.fittings.empty;

    // Work out what has just appeared and disappeared, to animate it.
    const now = new Map<string, DesignMember>();
    for (const m of this.editor.members) now.set(`${m.x1},${m.y1},${m.x2},${m.y2},${m.mat}`, m);
    if (!first) {
      let pops = 0;
      for (const [key, m] of now) {
        if (this.known.has(key)) continue;
        this.fresh.push({ m: { ...m }, t: this.clock });
        if (pops++ < 10) {
          this.effects.pop(m.x1, m.y1);
          this.effects.pop(m.x2, m.y2);
        }
      }
      for (const [key, m] of this.known) {
        if (!now.has(key) && this.gone.length < 40) this.gone.push({ m, t: this.clock });
      }
      this.onChange?.(this.editor.design);
    }
    this.known = now;
  }

  // ───────────────────────────── Input ─────────────────────────────

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.dpr = Math.min(3, window.devicePixelRatio || 1) * governor.scale;
    const w = Math.round(rect.width * this.dpr);
    const h = Math.round(rect.height * this.dpr);
    const wiped = this.canvas.width !== w || this.canvas.height !== h;
    if (wiped) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const changed = this.camera.width !== rect.width || this.camera.height !== rect.height;
    this.camera.width = rect.width;
    this.camera.height = rect.height;
    this.ui = Math.max(0.9, Math.min(1.3, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
    if (!this.fitted) {
      // Open slightly close, then ease back: the site settles into view.
      this.frameHome(false);
      this.camera.scale *= 1.1;
      this.frameHome(true);
      this.fitted = true;
    } else if (changed) {
      this.follow = null;
      this.chase = null;
      this.frameHome(false);
    }
    // Resizing wipes the canvas: it is redrawn at once, so that no empty frame is ever shown.
    if (wiped && this.raf) this.render(0);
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
    this.camera.hold();
    if (this.pointers.size === 2) {
      // A second finger: the first was not erasing after all, and its stroke leaves nothing to undo.
      if (this.gesture?.kind === 'erase' && !this.gesture.changed) this.editor.cancelStroke();
      this.aids.eraser.cancel();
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
    if (this.port?.showing) {
      // The plan shows the bridge open: it is there to be looked at, not drawn on.
      if (tool !== 'build') this.say(OPEN_LOOK);
      this.gesture = pan;
      return;
    }
    if (tool === 'erase') {
      this.editor.beginStroke();
      this.gesture = { kind: 'erase', changed: false };
      this.aids.eraser.begin(p.x, p.y);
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
      this.selectedOld = -1;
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
      this.tookOver();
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
        this.tookOver();
      }
    } else if (g.kind === 'draw') {
      if (Math.hypot(p.x - g.x, p.y - g.y) > 8) g.moved = true;
      if (g.moved) this.updateDraw(g, wx, wy, this.reach(e.pointerType));
    } else if (g.kind === 'erase') {
      for (const q of this.aids.eraser.sweep(p.x, p.y)) this.eraseAt(this.camera.wx(q.x), this.camera.wy(q.y), this.reach(e.pointerType) * 0.8);
    } else if (g.kind === 'move') {
      const tx = Math.round(wx);
      const ty = Math.round(wy);
      if (tx !== g.to.x || ty !== g.to.y) {
        g.to = { x: tx, y: ty };
        g.issue = this.editor.canMove(g.from.x, g.from.y, tx, ty);
      }
    } else if (g.kind === 'float') {
      this.aids.floats(g, this.editor, g, wx, this.symmetry.value ? this.level.axis : undefined);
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
      this.aids.eraser.cancel();
      return;
    }
    if (g.kind === 'pan') {
      if (g.moved <= 6) this.tapAt(info.x, info.y, this.reach(info.type));
    } else if (g.kind === 'draw') {
      // A touch that went nowhere is a tap. Where the level has fittings to offer, it is the joint that is touched. Elsewhere it picks
      // the piece under the finger, even next to a joint: a stone is never far from one, and could not be picked otherwise.
      if (!g.moved) {
        if (this.port && this.level.fittings?.length) this.touchJoint(g.from.x, g.from.y);
        else this.tapAt(info.x, info.y, this.reach(info.type));
      } else if (g.plan?.ok) {
        const plans = [g.plan];
        if (g.mirror?.ok) plans.push(g.mirror);
        this.editor.commit(plans);
        sfx.place(g.plan.parts[0].mat);
        haptic.light();
        if (!this.level.sandbox && this.editor.cost > this.level.budget) this.say('Budget dépassé : allège ton pont pour le valider.');
        this.afterEdit();
      } else if (g.plan && g.plan.issue && g.plan.issue !== 'exists') {
        sfx.invalid();
        haptic.warning();
        this.say(this.refused(g.plan.issue, false, g.plan.refusal));
      }
    } else if (g.kind === 'erase') {
      // A touch takes the piece under the finger as it lifts; a sweep too quick to have been believed is gone over now.
      const last = this.aids.eraser.end();
      this.gesture = g;
      for (const q of last.points) this.eraseAt(this.camera.wx(q.x), this.camera.wy(q.y), this.reach(info.type) * (last.tap ? 1 : 0.8));
      this.gesture = null;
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
          if (g.issue) this.say(this.refused(g.issue, false));
        }
        this.afterEdit();
      }
    } else if (g.kind === 'float') {
      if (this.aids.dropFloats(g, this.editor, g, this.symmetry.value ? this.level.axis : undefined) ?? this.editor.toggleFloat(g.x, g.y)) {
        sfx.place('road');
        this.afterEdit();
      } else {
        sfx.invalid();
        haptic.warning();
        this.say(this.editor.refusal?.text ?? 'Un flotteur s’accroche à un joint du pont, pas à un ancrage.');
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.follow = null;
    this.tookOver();
    this.camera.hold();
    const p = this.local(e);
    this.camera.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0016));
    this.clampCamera();
  };

  private clampCamera(): void {
    const v = this.level.view;
    this.camera.clamp({ minX: v.minX - 4, maxX: v.maxX + 4, minY: v.minY - 4, maxY: v.maxY + 4 });
  }

  /** A stroke that reaches the edge of the screen takes the view with it: a long deck is drawn in one go (see `BuildAids.drift`). */
  private driftWithStroke(dt: number): void {
    const g = this.gesture;
    const drawing = this.mode.value === 'build' && !!g && ((g.kind === 'draw' && g.moved) || g.kind === 'move' || (g.kind === 'erase' && this.aids.eraser.sweeping) || (g.kind === 'float' && this.aids.row(g).length > 0));
    const moved = this.aids.drift(dt, drawing, this.pointers, this.camera, this.insets, this.canvas);
    if (!moved) return;
    this.clampCamera();
    this.onMove(moved);
  }

  private eraseAt(wx: number, wy: number, reach: number): void {
    const g = this.gesture;
    const node = this.editor.nodeNear(wx, wy, reach * 0.7);
    if (node && (this.editor.eraseFloat(node.x, node.y) || this.editor.eraseFitting(node.x, node.y))) {
      if (g?.kind === 'erase') g.changed = true;
      sfx.erase();
      this.sync();
      return;
    }
    const i = this.editor.memberNear(wx, wy, reach * 0.6);
    if (i < 0) {
      // Said once per stroke of the eraser, not at every point of it.
      const told = g?.kind === 'erase' && g.told;
      if (!told && this.oldNear(wx, wy, reach * 0.6) >= 0) {
        this.say(this.level.presetWords?.refusal ?? 'Cette pièce fait partie du vieux pont : on n’y touche pas.');
        if (g?.kind === 'erase') g.told = true;
      }
      return;
    }
    this.editor.eraseMember(i);
    if (g?.kind === 'erase') g.changed = true;
    sfx.erase();
    this.sync();
  }

  /** Index of the piece of the level's own bridge nearest to a point, or -1. */
  private oldNear(wx: number, wy: number, reach: number): number {
    let best = reach;
    let found = -1;
    (this.level.preset ?? []).forEach((m, i) => {
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      let t = ((wx - m.x1) * dx + (wy - m.y1) * dy) / (dx * dx + dy * dy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(wx - m.x1 - t * dx, wy - m.y1 - t * dy);
      if (d < best) {
        best = d;
        found = i;
      }
    });
    return found;
  }

  private updateDraw(g: Extract<Gesture, { kind: 'draw' }>, wx: number, wy: number, reach: number): void {
    const mat = this.pick.value as MaterialId;
    // With the Série tool on, a stroke that runs along a deck is a series; any other is drawn as usual.
    const series = this.aids.stroke(g, this.editor, mat, g.from, wx, wy, reach, this.camera.scale, this.symmetry.value ? this.level.axis : undefined);
    if (series) {
      g.plan = series.plan;
      g.mirror = series.mirror;
      g.leashed = series.plan.leashed;
      return;
    }
    if (g.plan && 'series' in g.plan) g.plan = null;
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
      const mirrored = this.editor.plan(mat, 2 * axis - g.from.x, g.from.y, 2 * axis - plan.x2, plan.y2, plan.parts);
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
      else {
        sfx.tap();
        // The tip that says bars can be touched has done its job.
        this.toast.value = null;
      }
      return;
    }
    if (this.port) this.port.joint.value = null;
    // On a plan that shows the bridge open, a piece is touched where it is shown.
    const open = this.port?.showing;
    const shown = open ? pickWorldMember(open, wx, wy, reach * 0.7) : -1;
    const i = open ? (shown < 0 ? -1 : open.mSource[shown] - (this.level.preset?.length ?? 0)) : this.editor.memberNear(wx, wy, reach * 0.6);
    this.selected = i;
    this.selectedOld = i < 0 && !open ? this.oldNear(wx, wy, reach * 0.6) : -1;
    if (i < 0 && this.selectedOld < 0) {
      this.probe.value = null;
      if (open) this.say(OPEN_LOOK);
      return;
    }
    sfx.tap();
    if (i < 0) {
      // A piece of the bridge that was there already: it can be read, not removed.
      const old = this.level.preset![this.selectedOld];
      const spec = MATERIALS[old.mat];
      const span = Math.hypot(old.x2 - old.x1, old.y2 - old.y1);
      this.probe.value = { mat: old.mat, length: span, cost: 0, tensionMax: spec.tensionMax, compressionMax: compressionCapacity(spec, span), old: true };
      return;
    }
    const m = this.editor.members[i];
    const mat = MATERIALS[m.mat];
    const length = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
    this.probe.value = { mat: m.mat, length, cost: memberCost(m), tensionMax: mat.tensionMax, compressionMax: compressionCapacity(mat, length), index: i };
    if (m.mat === 'piston') this.probe.value.stroke = { value: m.stroke ?? 0, ...this.editor.fittings.strokeRange(i) };
  }

  /** A joint of the bridge touched without drawing from it: where the level has fittings to offer, it can be given one. */
  private touchJoint(x: number, y: number): void {
    if (!this.port || !this.level.fittings?.length || this.editor.membersAt(x, y).length === 0) return;
    sfx.tap();
    this.selected = -1;
    this.selectedOld = -1;
    this.probe.value = null;
    const at = this.port.joint.value;
    this.port.joint.value = at && at.x === x && at.y === y ? null : { x, y };
  }

  // ───────────────────────────── Simulation ─────────────────────────────

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const elapsed = (now - this.last) / 1000;
    const dt = Math.min(0.05, Math.max(0, elapsed));
    this.last = now;
    // Is a sheet up over the picture? Looked up in the page itself, so that every sheet counts,
    // whoever shows it; a few times a second is enough.
    if (this.tick % 8 === 0) this.covered = !!this.canvas.ownerDocument?.querySelector('.sheet');
    if (governor.frame(elapsed, this.covered)) this.resize();
    this.clock += dt;
    this.tick++;
    this.sync();
    this.camera.update(dt);
    this.driftWithStroke(dt);
    let lived = dt;
    if (this.mode.value === 'sim' && this.world) {
      lived = this.stepSim(dt);
      this.siege?.follow(this.world, lived, dt);
      this.portView?.follow(this.world, lived);
    } else if (!this.gesture) {
      this.siege?.think(4);
      this.port?.think(4, dt);
    }
    this.worldTime += lived;
    this.effects.update(lived);
    this.render(lived);
    sceneDrawn();
  };

  /** Advances the physics; returns the simulated time that elapsed. */
  private stepSim(dt: number): number {
    const world = this.world!;
    let rate = this.paused.value || this.frozen ? 0 : this.speed.value;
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
    this.swing?.sample(world);
    // A work of stone that begins to fold at a joint makes no noise of breaking: the instant is worth seeing all the same.
    const joints = world.masonry;
    if (joints && joints.cause >= 0 && !this.foldSeen) {
      this.foldSeen = true;
      const at = joints.j[joints.cause];
      this.effects.dust(world.x[at], world.y[at], 9, 'rgba(232, 222, 198, 0.75)');
      sfx.thud(2.5);
      haptic.heavy();
      if (this.slowMotion && world.status === 'running') this.slowLeft = Math.max(this.slowLeft, 0.9);
    }
    if (this.follow) {
      // Fetching the convoy: the view glides to its leader, goes with it, and lets go once back
      // where the player was looking. A fifth of the way each sixtieth of a second: there in a third of a second.
      const cam = this.camera;
      const v = world.vehicles[this.follow.lead];
      // Closing in on a long course seen whole: an eighth of the way each sixtieth of a second.
      const closer = this.follow.scale;
      // There once it is within a twentieth of a pixel per metre: a scale that crept towards it for ever
      // would have every picture kept at the scale of the view painted again at each frame.
      if (closer) cam.scale = Math.abs(closer - cam.scale) < 0.05 ? closer : cam.scale + (closer - cam.scale) * eased(0.12, dt);
      const target = Math.min(this.follow.home, v.x + (0.3 * cam.width) / cam.scale);
      cam.cx += (target - cam.cx) * eased(0.2, dt);
      // In height, the leader is kept in the middle of the free part of the screen.
      const height = cam.height - this.insets.top - this.insets.bottom;
      const at = cam.sy(v.y);
      const high = this.insets.top + 0.3 * height;
      const low = this.insets.top + 0.7 * height;
      const off = at < high ? at - high : at > low ? at - low : 0;
      if (off !== 0) cam.cy -= (off / cam.scale) * eased(0.2, dt);
      if (closer) {
        // Close enough, and on the leader: from here the view keeps the whole convoy, as on any course.
        // Or close enough and the leader already where `chaseLast` keeps a convoy: at a low frame rate
        // the glide never catches up with a leader that is under way, and to wait for it would be to
        // watch the leader alone for the whole test, with the rest of the convoy out of the picture.
        const free = cam.width - this.insets.left - this.insets.right;
        const at = cam.sx(v.x) - this.insets.left;
        if (cam.scale === closer && (Math.abs(cam.cx - target) * cam.scale < 0.5 || (at > 0.14 * free && at < 0.7 * free))) this.follow = null;
      } else if (target === this.follow.home && Math.abs(cam.cx - target) * cam.scale < 0.5) {
        cam.cx = target;
        this.follow = null;
      }
    } else if (!this.handsOn && world.status === 'running') this.chaseLast(world, dt);
    this.detectSplashes(world);

    let fastest = 0;
    for (const v of world.vehicles) if (v.state === 'driving') fastest = Math.max(fastest, Math.abs(v.vx) / v.spec.speed);
    sfx.setEngine(rate > 0 ? Math.min(1.2, fastest) * (rate < 0.5 ? 0.6 : 1) : 0);
    if (steps > 0) this.wheelEffects(world, steps / PHYSICS_HZ);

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
    this.updateLoad(world, dt);
    return (steps / PHYSICS_HZ) || (rate > 0 ? dt * rate : 0);
  }

  /**
   * Where vehicles cross both ways, what the view heads for at this instant of the test; null on any
   * other site, or out of a test. On a small screen two convoys on two storeys fill the picture: the
   * framing is then that of the whole site, and the view has nowhere closer to go.
   */
  meetingTarget(): Framing | null {
    return this.meeting && this.world ? meetingFraming(this.camera, this.insets, this.world.vehicles, this.homeFraming()) : null;
  }

  /**
   * On a site wider than the screen, the camera goes with the last vehicle once it nears the right-hand
   * edge: the end of its journey is worth seeing too. It never shows more than the site has.
   */
  private chaseLast(world: World, dt: number): void {
    const cam = this.camera;
    // Where vehicles cross both ways, the picture is their meeting: the view draws in on it, then opens again.
    if (this.meeting) {
      const to = this.meetingTarget()!;
      if (!this.chase) this.chase = { home: cam.cx, homeY: cam.cy, homeScale: cam.scale };
      // Eased: a fourteenth of the way each sixtieth of a second.
      const share = eased(0.07, dt);
      cam.scale *= Math.pow(to.scale / cam.scale, share);
      cam.cx += (to.cx - cam.cx) * share;
      cam.cy += (to.cy - cam.cy) * share;
      return;
    }
    let last: Vehicle | null = null;
    let lead: Vehicle | null = null;
    let highest = -Infinity;
    let lowest = Infinity;
    for (const v of world.vehicles) {
      if (v.state === 'arrived') continue;
      // One that has yet to set off does not hold the view back: the view goes with those that are
      // under way, and takes it in when it starts (see below).
      if (v.state === 'waiting' && v.dir === 1) continue;
      // One that drives the other way, or has come to grief: the view stays where it is.
      if (v.state !== 'driving' || v.dir !== 1) return;
      if (!last || v.x < last.x) last = v;
      if (!lead || v.x > lead.x) lead = v;
      highest = Math.max(highest, v.y);
      lowest = Math.min(lowest, v.y);
    }
    if (!last || !lead) return;
    const begin = () => {
      if (!this.chase) this.chase = { home: cam.cx, homeY: cam.cy, homeScale: cam.scale };
    };
    const free = cam.width - this.insets.left - this.insets.right;
    // The convoy, from the tail of its last vehicle to the nose of its first, is kept between these
    // two lines of the screen: the view only moves when the nose reaches the second.
    const leftLine = this.insets.left + 0.12 * free;
    // What runs fast is shown with more road ahead of it: at 30 km/h the nose is let go as far as three
    // quarters of the way across the screen, at 70 no further than two fifths. A tub that comes down
    // a slope, or a car in the air, is then seen together with what it is about to meet.
    const speed = Math.hypot(lead.vx, lead.vy);
    // In an earthquake too, whatever the speed: what the ground is doing to the bridge ahead is the thing to watch.
    const ahead = Math.max(this.level.quake ? 0.3 : 0, Math.min(0.36, (speed - 8) * 0.03));
    this.lookAhead += (ahead - this.lookAhead) * eased(0.04, dt);
    const farLine = this.insets.left + 0.78 * free;
    const rightLine = farLine - this.lookAhead * free;
    const tail = last.x - last.spec.length / 2;
    const nose = lead.x + lead.spec.length / 2;
    // The scale. The test is watched as closely as the view was when it began to go with the convoy,
    // less what speed takes off: from 45 km/h the view draws back as well, by up to a quarter at
    // 75 km/h (on a phone held on its side, a tub at that speed would otherwise cross what lies ahead
    // of it in a second). A convoy too stretched to fit between the two lines draws it back further,
    // never further than the whole site; and the view closes in again once the convoy is short again
    // (its leader has arrived, or it has slowed down).
    const whole = this.zoomFloor / 0.9;
    if (!this.watchScale) this.watchScale = cam.scale;
    this.drawBack += (Math.max(0, Math.min(0.25, (speed - 12.5) * 0.03)) - this.drawBack) * eased(0.04, dt);
    if (this.drawBack < 0.001) this.drawBack = 0;
    const fit = (farLine - leftLine) / Math.max(1, nose - tail);
    const want = Math.max(whole, Math.min(this.watchScale * (1 - this.drawBack), fit));
    const more = want - cam.scale;
    if (more < 0 ? cam.scale > whole && cam.sx(nose) > rightLine - 1 : more > 0 && this.chase !== null) {
      begin();
      // Eased, and there when it is within a five-hundredth: a scale that crept for ever would have
      // every picture kept at the scale of the view painted again at each frame.
      cam.scale = Math.abs(more) < 0.002 * cam.scale ? want : cam.scale + more * eased(0.06, dt);
    }
    // Far enough for the nose; never so far that the tail is lost.
    const forNose = nose - (rightLine - cam.width / 2) / cam.scale;
    const forTail = tail - (leftLine - cam.width / 2) / cam.scale;
    // Where the right-hand end of the site, flag included, reaches the edge of the screen. Seen from
    // closer than the whole site, the view goes on to where the leader pulls over: it has not
    // arrived until it is wholly past its goal.
    let siteEnd = Math.max(this.level.view.maxX, finishX(this.level) + 1.9);
    if (cam.scale > whole * 1.05) siteEnd = Math.max(siteEnd, lead.goalX + lead.spec.length / 2 + 1);
    const end = siteEnd - (cam.width / 2 - this.insets.right) / cam.scale;
    const cx = Math.min(forNose, forTail, end);
    if (cx > cam.cx + 1e-6) {
      begin();
      cam.cx = cx;
    } else if (this.chase && forTail < cam.cx - 1e-6) {
      // One that has just set off behind the others: the view goes back for it, in a glide, and no
      // further than it can without losing the leader off the right of the screen (the scale draws
      // back meanwhile), nor beyond the left-hand end of the site.
      const hold = nose - (this.insets.left + 0.94 * free - cam.width / 2) / cam.scale;
      const start = this.level.view.minX - 4 + (cam.width / 2 - this.insets.left) / cam.scale;
      const to = Math.max(forTail, hold, start);
      if (to < cam.cx) cam.cx += (to - cam.cx) * eased(0.1, dt);
    }
    // On a road that climbs and comes down, the view goes up and down with the convoy. While it
    // follows it along the road, it keeps it in the middle of the free height; while the whole
    // site is in view, it only moves if a vehicle is about to leave the screen.
    const height = cam.height - this.insets.top - this.insets.bottom;
    const margin = this.chase ? 0.3 : 0.1;
    const high = this.insets.top + margin * height;
    const low = this.insets.top + (1 - margin) * height;
    const up = cam.sy(highest);
    const down = cam.sy(lowest);
    // Taller than the band allows: its middle in the middle.
    const off = down - up > low - high ? (up + down) / 2 - (high + low) / 2 : up < high ? up - high : down > low ? down - low : 0;
    if (off !== 0) {
      begin();
      // Eased: a tenth of the way each sixtieth of a second, so that a bump in the road does not shake the picture.
      cam.cy -= (off / cam.scale) * eased(0.1, dt);
    }
  }

  /** Spray behind the wheels on a wet road, and a puff where a wheel lands after leaving the ground. */
  private wheelEffects(world: World, elapsed: number): void {
    const g = world.gravity;
    this.sprayDue += elapsed * 24;
    const spray = this.look.wet && this.sprayDue >= 1;
    if (this.sprayDue >= 1) this.sprayDue = 0;
    let k = 0;
    for (const v of world.vehicles) {
      const rest = (v.spec.mass / v.n + v.spec.wheelMass) * g;
      for (let i = 0; i < v.n; i++, k++) {
        const load = v.wLoad[i];
        const was = this.landed[k] ?? 1;
        if (load < 0.15 * rest) this.landed[k] = 0;
        else if (was === 0 && load > 1.6 * rest) {
          this.landed[k] = 1;
          const x = v.wx[i];
          const y = v.wy[i] - v.spec.wheelRadius;
          if (this.look.wet) for (let n = 0; n < 4; n++) this.effects.spray(x, y, n % 2 ? 1 : -1, 9);
          else this.effects.dust(x, y, 6, this.dustColor());
          sfx.thud(Math.min(4, load / rest));
        } else if (load > 0.6 * rest) this.landed[k] = 1;
        if (spray && v.state === 'driving' && load > 0.3 * rest && Math.abs(v.vx) > 2) {
          this.effects.spray(v.wx[i] - v.dir * v.spec.wheelRadius * 0.7, v.wy[i] - v.spec.wheelRadius, -v.dir, Math.abs(v.vx));
        }
      }
    }
  }

  private onSimEvent(e: SimEvent, world: World): void {
    if (e.type === 'break') {
      this.effects.breakAt(e.x, e.y, e.mat);
      sfx.snap(e.mat);
      if (world.breaks.length <= 2) haptic.heavy();
      if (world.breaks.length === 1) {
        this.weakest = world.breaks[0].source;
        if (this.slowMotion && world.status === 'running') this.slowLeft = 0.9;
      }
    } else if (e.type === 'impact') {
      // Muffled under water: no dust, no thud.
      const water = this.level.water;
      if (water && e.y < waterSurface(water, e.x, world.time)) return;
      const hard = Math.min(1, e.strength / 12);
      if (e.ground) this.effects.dust(e.x, e.y, 5 + Math.round(9 * hard), this.dustColor());
      sfx.thud(1 + 5 * hard);
      if (hard > 0.3) haptic.heavy();
    } else if (this.siege && (e.type === 'launch' || e.type === 'strike')) {
      // The first thing a boulder strikes is worth seeing, as the first piece to give way is.
      if (this.siege.event(e, world, this.dustColor()) && this.slowMotion && world.status === 'running') this.slowLeft = Math.max(this.slowLeft, 0.9);
    } else if (this.portView && (e.type === 'stage' || e.type === 'lock' || e.type === 'stall' || e.type === 'crash')) {
      // A boat that runs into the bridge is worth seeing, even though the test is over by then.
      if (this.portView.event(e, world) && this.slowMotion) this.slowLeft = Math.max(this.slowLeft, 0.9);
    }
  }

  /** What a knock raises from the ground: snow where it has settled, grey dust on the Moon, earth elsewhere. */
  private dustColor(): string | undefined {
    if (this.look.snowCover) return 'rgba(247, 250, 253, 0.8)';
    return this.look.kind === 'space' ? 'rgba(206, 210, 220, 0.5)' : undefined;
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
        // A second sheet of spray beside the first, unless the bank stands there.
        const beside = v.x + v.spec.length * 0.3;
        if (world.terrain.groundY(beside) < water.level) this.effects.splash(beside, waterSurface(water, beside, t), 1.5 + speed * 0.3);
        sfx.splash(3 + speed);
      }
      this.wetVehicles[i] = wet;
    });
  }

  private summarise(world: World): Outcome {
    const success = world.status === 'success';
    const cost = this.editor.cost;
    const sandbox = !!this.level.sandbox;
    const overBudget = !sandbox && cost > this.level.budget;
    let peak = 0;
    for (let m = 0; m < world.nMembers; m++) {
      if (!(world.mFlags[m] & F_DEBRIS) && world.mPeak[m] > peak) peak = world.mPeak[m];
    }
    const crossed = success && !overBudget;
    // Masonry that has opened a joint under the convoy has held, and has suffered.
    const gaped = !!world.masonry && world.masonry.gaped;
    const first = world.breaks[0];
    let firstBreak: Outcome['firstBreak'] = null;
    const all: DesignMember[] = [...(this.level.preset ?? []), ...this.editor.members];
    // A work of stone that came down by folding at a joint: that joint is what to show, not what broke after.
    const opened = success ? null : openedJoint(world, all);
    if (opened) {
      this.weakest = -1;
      this.weakJoint = opened;
    }
    if (first) {
      const m = all[first.source];
      const old = first.source < (this.level.preset?.length ?? 0);
      if (m) firstBreak = { mode: first.mode, mat: m.mat, length: Math.hypot(m.x2 - m.x1, m.y2 - m.y1), force: first.force, capacity: first.capacity, old, blow: first.blow, x: (m.x1 + m.x2) / 2 };
    }
    return {
      success,
      reason: world.failReason,
      cost,
      overBudget,
      broken: world.breaks.length,
      peak,
      time: world.endTime,
      stars: { crossed, intact: crossed && world.breaks.length === 0 && !gaped, thrifty: crossed && !sandbox && cost <= this.level.expertBudget },
      firstBreak,
      opened,
      gaped,
      port: this.port?.verdict(world, this.editor.members),
      lacking: world.failReason === 'spent' ? heightLacking(world) : undefined,
      swing: first && firstBreak ? this.swing?.result(firstBreak.x, first.t) : undefined,
    };
  }

  /** Follows the most loaded piece of the bridge, for the gauge of the legend. */
  private updateLoad(world: World, dt: number): void {
    this.loadTick -= dt;
    if (this.loadTick > 0) return;
    this.loadTick = 0.1;
    if (this.loads.length < world.nMembers) this.loads = new Float64Array(world.nMembers + 64);
    const now = world.memberLoads(this.loads);
    // A piece that has broken went all the way.
    const peak = world.breaks.length ? 1 : Math.max(this.load.value.peak, now);
    const round = (u: number) => Math.round(Math.min(1, u) * 100) / 100;
    const was = this.load.value;
    if (round(now) !== was.now || round(peak) !== was.peak) this.load.value = { now: round(now), peak: round(peak) };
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
      // The deck bends, and so does a girder: what the probe says must be what the colours show.
      bending: mat.bendMax > 0 ? bending : undefined,
      joint: mat.pressOnly ? world.masonry?.loadOf(m) : undefined,
    };
    const piston = world.hydraulics?.pistons[world.hydraulics.pistonOf[m] - 1];
    // A piston on its way is as near its limit as its pump is to what it can give.
    if (piston) {
      this.probe.value.piston = { u: piston.u, effort: piston.effort, stalled: piston.stalled, moving: piston.moving };
      this.probe.value.util = Math.max(world.mUtil[m], piston.effort);
    }
  }

  // ───────────────────────────── Rendering ─────────────────────────────

  private render(lived: number): void {
    const ctx = this.ctx;
    const cam = this.camera;
    const level = this.level;
    const scenery = this.scenery;
    const fx = this.fx;
    const world = this.mode.value === 'sim' ? this.world : null;
    const simTime = world ? world.time : 0;
    const now = this.worldTime;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // The air moves as the physics says it does; where the level has no wind, a light breeze.
    let wind: number;
    if (level.wind) {
      if (world) {
        this.wind[0] = world.wind[0];
        this.wind[1] = world.wind[1];
      } else windAt(level.wind, now, this.wind);
      wind = this.wind[0];
    } else wind = this.look.breeze * (0.75 + 0.25 * Math.sin(now * 0.4));

    const q = level.quake;
    cam.shake = 0;
    cam.shakeY = 0;
    let shaking = 0;
    if (world && q && simTime > q.start && simTime < q.start + q.duration) {
      const u = (simTime - q.start) / q.duration;
      const om = 2 * Math.PI * q.freq;
      shaking = Math.sin(Math.PI * u) ** 2;
      cam.shake = ((q.accel * shaking) / (om * om)) * Math.sin(om * (simTime - q.start)) * 6;
    }
    if (q && this.tick % 4 === 0) sfx.setQuake(this.paused.value ? 0 : shaking);
    if (world && this.siege) {
      cam.shake += this.siege.shakeX;
      cam.shakeY = this.siege.shakeY;
    }

    if (this.tick % 8 === 1) {
      this.rainSurfaces(world);
      sfx.setWind(level.wind ? Math.abs(wind) : 0);
      sfx.setRain(this.look.rain);
    }
    fx.update(lived, simTime, wind, cam);

    // What the place itself adds to the picture, at four moments of the frame.
    const decor = DECOR[level.theme];
    const scene: Scene = { level, scenery, time: now, simTime, wind, world, lite: false };

    // The bridge and the vehicles as the light sees them, and everything that shines.
    const outline = this.outline.clear();
    // On the plan, the bridge shown open in place of the bridge as drawn.
    const open = world ? null : (this.port?.showing ?? null);
    if (world) outline.addWorld(world);
    else if (open) outline.addWorld(open);
    else {
      if (level.preset) outline.addDesign(level.preset);
      outline.addDesign(this.editor.members);
    }
    const vehicles = world ? world.vehicles : this.preview.vehicles;
    const shining = this.shining;
    shining.length = 0;
    if (this.lights) {
      const lamps = decor?.lamps?.(scene);
      if (lamps) for (const l of lamps) shining.push(l);
      for (const v of vehicles) if (v.state !== 'failed' || v.submerged < 0.3) vehicleLights(v, shining);
      this.portView?.lights(shining);
    }

    scenery.drawSky(ctx, cam, now, wind);
    fx.drawBolt(ctx, cam);
    scenery.drawHills(ctx, cam);
    decor?.far?.(ctx, cam, scene);
    this.portView?.drawFar(ctx, cam, world, now, wind);
    drawBirds(ctx, cam, scene);
    drawWaterLife(ctx, cam, scene);
    scenery.drawGorge(ctx, cam, now, simTime);
    scenery.drawBackdrop(ctx, cam);
    if (this.lighting && this.shade > 0.03) {
      ctx.save();
      if (scenery.clipToFarWall(ctx, cam)) drawDropShadow(ctx, cam, outline, vehicles, this.sunWay, this.shade);
      ctx.restore();
    }
    scenery.drawTerrain(ctx, cam);
    scenery.drawProps(ctx, cam, now, wind);
    scenery.drawRoads(ctx, cam);
    decor?.behind?.(ctx, cam, scene);
    if (!world) this.drawZones(ctx);
    this.drawFlags(ctx, world, wind);

    if (world) {
      drawWorldWeights(ctx, cam, world);
      this.swing?.draw(ctx, cam, world);
      drawWorld(ctx, cam, world, this.view.value, this.selectedSim, this.gain, this.snow, 0.5 + 0.5 * Math.sin(this.clock * 15));
      drawWorldFittings(ctx, cam, world, this.clock);
      this.siege?.drawTest(ctx, cam, world, this.clock, false);
      // Those that drive from right to left are on the far lane: drawn first, the others pass in front.
      for (const v of world.vehicles) if (v.dir === -1) drawFarVehicle(ctx, cam, v);
      for (const v of world.vehicles) if (v.dir !== -1) drawVehicle(ctx, cam, v);
      this.siege?.drawTest(ctx, cam, world, this.clock, true);
    } else {
      this.drawGrid(ctx);
      if (this.ghost.value) drawDesign(ctx, cam, level.solution.members, [], level.anchors, { ghost: true });
      if (level.preset?.length) drawDesign(ctx, cam, level.preset, level.presetFloats ?? [], level.anchors, { snow: this.snow, old: true, selected: this.selectedOld });
      if (open) {
        // The mechanism as it stands once every piston has made its stroke.
        const own = level.preset?.length ?? 0;
        let picked = -1;
        if (this.selected >= 0) for (let m = 0; m < open.nMembers && picked < 0; m++) if (open.mSource[m] === this.selected + own && !open.mBroken[m]) picked = m;
        drawWorldWeights(ctx, cam, open);
        drawWorld(ctx, cam, open, 'off', picked, null, this.snow, 0);
        drawWorldFittings(ctx, cam, open, this.clock);
      } else {
        this.drawGone(ctx);
        drawWeights(ctx, cam, this.editor.fittings.weights, this.port?.joint.value);
        drawDesign(ctx, cam, this.editor.members, this.editor.floats, level.anchors, { selected: this.selected, snow: this.snow });
        drawFittings(ctx, cam, this.editor.fittings.hinges, this.editor.fittings.locks);
        this.drawFresh(ctx);
        this.drawJoint(ctx);
      }
      drawAnchors(ctx, cam, level.anchors);
      this.drawWeakest(ctx);
      for (const v of this.preview.vehicles) if (v.dir === -1) drawFarVehicle(ctx, cam, v);
      for (const v of this.preview.vehicles) if (v.dir !== -1) drawVehicle(ctx, cam, v);
      this.drawVehicleTags(ctx);
      this.siege?.drawPlan(ctx, cam, this.clock, (text, x, y, bg, fg, size) => this.pill(ctx, text, x, y, bg, fg, size), this.ui, this.insets, decor?.keepClear?.(scene));
      this.drawGesture(ctx);
    }
    this.portView?.drawPlane(ctx, cam, world, now, this.clock, wind, (text, x, y, bg, fg, size) => this.pill(ctx, text, x, y, bg, fg, size), this.ui);

    decor?.front?.(ctx, cam, scene);
    scenery.drawWater(ctx, cam, now, simTime);
    if (this.lighting && level.water) {
      ctx.save();
      if (scenery.clipToWater(ctx, cam, now, simTime)) {
        const sun = scenery.sunOnScreen(cam);
        const mirror: Mirror = {
          level: level.water.level,
          time: now,
          sun: sun.strength > 0.05 ? { x: sun.x, color: THEMES[level.theme].sun, strength: sun.strength * (THEMES[level.theme].stars ? 0.7 : 1) } : null,
          ink: this.lights ? [8, 10, 26] : [18, 32, 52],
        };
        drawReflections(ctx, cam, outline, vehicles, shining, mirror);
        this.portView?.drawReflections(ctx, cam, mirror);
      }
      ctx.restore();
    }
    fx.drawSplashes(ctx, cam, simTime);
    this.effects.draw(ctx, cam);
    this.portView?.drawFront(ctx, cam, world, now, this.clock, wind);

    // From here on, everything is drawn over the weather's light: lamps, rain, and the interface.
    fx.drawLight(ctx, cam);
    decor?.lights?.(ctx, cam, scene);
    if (this.lights) {
      // No air, no beam to see: on the Moon a headlight shows only where it lands.
      const air = this.look.kind !== 'space';
      if (this.lighting) drawLitBars(ctx, cam, outline, shining);
      for (const v of vehicles) {
        if (v.state === 'failed' && v.submerged >= 0.3) continue;
        // In a train, the leading car has the headlights and the last one the tail lights.
        const leads = !v.ahead;
        const last = !vehicles.some((o) => o.ahead === v);
        if (this.lighting && leads) drawBeam(ctx, cam, v, this.blockers.gather(v.x, v.y, 12 + v.spec.length, outline, level.terrain, vehicles, v), air);
        drawHeadlights(ctx, cam, v, air && !this.lighting, leads, last);
      }
    }
    fx.drawAir(ctx, cam, scenery, wind);
    if (world && this.forces.value) this.drawForces(ctx, world);
    if (!world) this.drawGuide(ctx);
    this.flushPills(ctx);
  }

  /** Tells the weather where raindrops can land: the roads and the deck as they are right now. */
  private rainSurfaces(world: World | null): void {
    const s = this.fx.surfaces;
    s.length = 0;
    if (this.look.rain === 0) return;
    for (const v of this.scenery.roads) s.push(v);
    if (world) {
      for (let m = 0; m < world.nMembers; m++) {
        if (world.mBroken[m] || !(world.mFlags[m] & F_DECK)) continue;
        s.push(world.x[world.ma[m]], world.y[world.ma[m]], world.x[world.mb[m]], world.y[world.mb[m]]);
      }
    } else {
      for (const m of this.editor.members) if (m.mat === 'road') s.push(m.x1, m.y1, m.x2, m.y2);
    }
  }

  /** A label on the canvas. Labels are drawn last, over everything else, whatever the weather. */
  private pill(_ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string, size = 13): void {
    this.pills.push({ text, x, y, bg, fg, size });
  }

  private flushPills(ctx: CanvasRenderingContext2D): void {
    for (const p of this.pills) {
      const size = p.size * this.ui;
      ctx.font = `600 ${size}px ${FONT}`;
      const w = ctx.measureText(p.text).width + size * 1.2;
      const h = size * 1.75;
      const left = Math.min(this.camera.width - w - 6, Math.max(6, p.x - w / 2));
      ctx.fillStyle = p.bg;
      ctx.beginPath();
      ctx.arc(left + h / 2, p.y, h / 2, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.arc(left + w - h / 2, p.y, h / 2, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, left + w / 2, p.y + 0.5);
    }
    this.pills.length = 0;
  }

  /** A white flash along a member that has just snapped into place. */
  private drawFresh(ctx: CanvasRenderingContext2D): void {
    if (!this.fresh.length) return;
    const cam = this.camera;
    const life = 0.32;
    let alive = 0;
    ctx.lineCap = 'round';
    for (const f of this.fresh) {
      const u = (this.clock - f.t) / life;
      if (u >= 1) continue;
      this.fresh[alive++] = f;
      const out = 1 - u;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * out * out})`;
      ctx.lineWidth = Math.max(5, cam.scale * 0.3) * (1 + 0.9 * out);
      ctx.beginPath();
      ctx.moveTo(cam.sx(f.m.x1), cam.sy(f.m.y1));
      ctx.lineTo(cam.sx(f.m.x2), cam.sy(f.m.y2));
      ctx.stroke();
    }
    this.fresh.length = alive;
  }

  /** Members that have just been removed fade away instead of vanishing. */
  private drawGone(ctx: CanvasRenderingContext2D): void {
    if (!this.gone.length) return;
    const cam = this.camera;
    const life = 0.22;
    let alive = 0;
    for (const f of this.gone) {
      const u = (this.clock - f.t) / life;
      if (u >= 1) continue;
      this.gone[alive++] = f;
      const drop = u * u * 0.35 * cam.scale;
      drawMember(ctx, cam.scale, f.m.mat, cam.sx(f.m.x1), cam.sy(f.m.y1) + drop, cam.sx(f.m.x2), cam.sy(f.m.y2) + drop, { alpha: 0.6 * (1 - u) });
    }
    this.gone.length = alive;
  }

  private drawGrid(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    // A series goes as far as the deck does: the circle of what one piece reaches says nothing of it.
    const g = this.gesture?.kind === 'draw' && this.gesture.plan && 'series' in this.gesture.plan ? null : this.gesture;
    const pts = this.gridPoints;
    const r = Math.max(1.1, Math.min(2.4, cam.scale * 0.055));
    ctx.fillStyle = this.scenery.theme.stars ? 'rgba(255, 255, 255, 0.34)' : 'rgba(20, 40, 70, 0.3)';
    ctx.beginPath();
    // Seen from far, a long site shows thousands of points a pixel or two across: squares then,
    // which cost a fraction of what as many circles do and cannot be told from them.
    const square = r < 1.6;
    for (let i = 0; i < pts.length; i += 2) {
      const x = cam.sx(pts[i]);
      const y = cam.sy(pts[i + 1]);
      if (x < -4 || y < -4 || x > cam.width + 4 || y > cam.height + 4) continue;
      if (square) ctx.rect(x - r, y - r, 2 * r, 2 * r);
      else {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    // A cable goes as far as one pulls it, and so does a girder: they have no circle of reach.
    if (g?.kind === 'draw' && !reachesAnywhere(MATERIALS[this.pick.value as MaterialId])) {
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

  /**
   * The finish flag, just past the bridge. It flies with the wind, and turns green once every vehicle
   * bound for it is across. Where vehicles cross both ways, each bank has its own; where they cross
   * on several floors, so does each floor.
   */
  private drawFlags(ctx: CanvasRenderingContext2D, world: World | null, wind: number): void {
    const waiting = this.preview.vehicles;
    if (!waiting.length) return;
    const back = finishBackX(this.level);
    const terrain = this.preview.terrain;
    const seen: { travel: 1 | -1; floor: number }[] = [];
    for (const v of waiting) {
      // With a single flag, every vehicle is bound for it, whichever way it faces.
      const travel = back === null ? (waiting[0].dir as 1 | -1) : v.dir;
      const goal = travel === -1 && back !== null ? back : finishX(this.level);
      // The floor a vehicle waits on, and the ground it will find at the flag.
      const floor = terrain.groundNear(goal, terrain.groundNear(v.x, v.y - v.spec.wheelRadius + v.spec.axleY));
      if (seen.some((f) => f.travel === travel && Math.abs(f.floor - floor) < 1)) continue;
      seen.push({ travel, floor });
      const bound = waiting.map((o, i) => ({ o, i })).filter(({ o }) => (back === null || o.dir === travel) && Math.abs(terrain.groundNear(goal, terrain.groundNear(o.x, o.y - o.spec.wheelRadius + o.spec.axleY)) - floor) < 1);
      const reached = !!world && bound.every(({ i }) => world.vehicles[i].state === 'arrived');
      this.drawFlag(ctx, wind, goal, floor, travel, reached);
    }
  }

  private drawFlag(ctx: CanvasRenderingContext2D, wind: number, goal: number, floor: number, travel: 1 | -1, reached: boolean): void {
    const cam = this.camera;
    const s = cam.scale;
    const x = cam.sx(goal);
    const y = cam.sy(floor);
    const h = 2.4 * s;
    ctx.strokeStyle = '#2b303b';
    ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h);
    ctx.stroke();
    const blow = Math.abs(wind);
    const wave = Math.sin(this.worldTime * (3 + blow * 0.45)) * (0.06 + Math.min(0.12, blow * 0.006)) * s;
    const fw = 1.15 * s;
    const fh = 0.75 * s;
    const dir = blow > 3 ? (wind > 0 ? 1 : -1) : travel;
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
  }

  private drawVehicleTags(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    // A long course opens at 7 px per metre on a phone: its vehicles keep their labels.
    if (cam.scale < 5) return;
    let lastX = -Infinity;
    let lift = 0;
    for (const v of [...this.preview.vehicles].sort((a, b) => a.x - b.x)) {
      // A train has one label, on its leading car, for the whole of it.
      if (v.ahead) continue;
      const cars = v.train < 0 ? 1 : this.preview.vehicles.filter((o) => o.train === v.train).length;
      const tonnes = (cars * vehicleMass(v.spec)) / 1000;
      // The label of a train stays in sight as long as its nose is.
      const sx = cars > 1 ? Math.max(70 * this.ui, Math.min(cam.width - 70 * this.ui, cam.sx(v.x))) : cam.sx(v.x);
      if (cars > 1 ? cam.sx(v.x + (v.dir * v.spec.length) / 2) < 8 || cam.sx(v.x - (v.dir * v.spec.length) / 2) > cam.width - 8 : sx < 30 || sx > cam.width - 30) continue;
      const weight = tonnes < 1 ? Math.round(tonnes * 1000) + ' kg' : tonnes.toFixed(1).replace('.', ',') + ' t';
      const label = cars > 1 ? `${VEHICLE_NAMES[v.spec.id]} · ${cars} voitures · ${weight}` : `${VEHICLE_NAMES[v.spec.id]} · ${weight}`;
      // Labels of vehicles parked close together are stacked rather than overlapped.
      lift = sx - lastX < 130 * this.ui ? lift + 24 * this.ui : 0;
      lastX = sx;
      // A scooter's rider sits well above its bodywork.
      const top = v.spec.bodyTop + (v.spec.id === 'scooter' ? 0.5 : 0.1);
      this.pill(ctx, label, sx, cam.sy(v.y + top) - 16 * this.ui - lift, 'rgba(22, 28, 40, 0.78)', '#fff', 12);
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

  /** A ring round the joint the player has touched to fit it with something. */
  private drawJoint(ctx: CanvasRenderingContext2D): void {
    const at = this.port?.joint.value;
    if (!at) return;
    const cam = this.camera;
    const r = Math.max(13, cam.scale * 0.55) + 1.5 * Math.sin(this.clock * 5);
    ctx.strokeStyle = 'rgba(20, 33, 61, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cam.sx(at.x), cam.sy(at.y), r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  private drawWeakest(ctx: CanvasRenderingContext2D): void {
    if (this.weakJoint) drawOpenedMark(ctx, this.camera.sx(this.weakJoint.x), this.camera.sy(this.weakJoint.y), this.camera.scale, this.clock);
    // The first piece to give way: one of the level's own, or one of the player's.
    const own = this.level.preset ?? [];
    const m = this.weakest < own.length ? own[this.weakest] : this.editor.members[this.weakest - own.length];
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
      // What stops a series short of the finger is shown with it, in the colour of what cannot be built.
      const blocked = plan.ok ? (plan as SeriesPlan).blocked : undefined;
      if (blocked) drawPlan({ ...plan, parts: blocked, ok: false });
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
        const over = !this.level.sandbox && this.editor.cost + total > this.level.budget;
        this.pill(ctx, text, tx, ty - Math.max(46, s * 0.9), over ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.9)', '#fff', 14);
      } else if (plan.issue) {
        this.pill(ctx, this.refused(plan.issue, true, plan.refusal), tx, ty - Math.max(46, s * 0.9), 'rgba(220, 50, 40, 0.95)', '#fff', 14);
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
      if (g.issue) this.pill(ctx, this.refused(g.issue, true), cam.sx(g.to.x), cam.sy(g.to.y) - Math.max(46, s * 0.9), 'rgba(220, 50, 40, 0.95)', '#fff', 14);
    } else if (g.kind === 'float') {
      drawFloat(ctx, s, cam.sx(g.x), cam.sy(g.y), 0.5);
      const row = this.aids.row(g);
      for (const f of row) drawFloat(ctx, s, cam.sx(f.x), cam.sy(f.y), 0.5);
      if (row.length) {
        const cost = row.length * this.editor.floatCost();
        const last = this.aids.rowEnd(g) ?? g;
        const refused = this.aids.rowRefused(g);
        const over = !!refused || (!this.level.sandbox && this.editor.cost + cost > this.level.budget);
        this.pill(ctx, refused ? refused.short : `${row.length} flotteur${row.length > 1 ? 's' : ''} · +${cost} €`, cam.sx(last.x), cam.sy(last.y) - Math.max(46, s * 0.9), over ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.9)', '#fff', 14);
      }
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
  metro: 'Métro',
  rider: 'Cavalier',
  cart: 'Charrette',
  wagon: 'Chariot',
  oxcart: 'Char à bœufs',
  tub: 'Wagonnet vide',
  orecar: 'Wagonnet de minerai',
} as const;

const ISSUE_TEXT: Record<PlanIssue, string> = {
  length: 'Trop long pour ce matériau.',
  terrain: 'Impossible de construire dans la roche.',
  zone: 'Cette zone doit rester libre.',
  bounds: 'Trop loin du chantier.',
  exists: 'Il y a déjà une barre ici.',
  joint: 'Un vérin va droit d’un joint à un autre : il ne peut pas en traverser un troisième.',
  limit: 'Le chantier n’en a plus à donner.',
};

const OPEN_LOOK = 'Le pont est montré ouvert : touche « Fermé » pour le modifier.';

const FITTING_ISSUE = {
  nothing: 'Il n’y a pas de joint ici.',
  anchor: 'Un contrepoids se suspend à un joint du pont, pas à un ancrage.',
  deck: 'Une charnière se pose sur un joint du tablier.',
} as const;

const ISSUE_SHORT: Record<PlanIssue, string> = {
  length: 'Trop long',
  terrain: 'Roche',
  zone: 'Zone interdite',
  bounds: 'Hors chantier',
  exists: 'Déjà construit',
  joint: 'Joint sur le trajet',
  limit: 'Rationné',
};
