import { sfx } from '../audio/sfx';
import { finishX, type LevelDef } from '../data/level-types';
import { haptic } from '../native';
import { firstHit, type Landing } from '../sim/forecast';
import { flightAt, touchesVehicle } from '../sim/projectiles';
import type { Terrain } from '../sim/terrain';
import type { Attack, DesignMember, SimEvent } from '../sim/types';
import type { VehicleSpec } from '../sim/vehicles';
import { PHYSICS_HZ, SETTLE_TIME, World, waterSurface } from '../sim/world';
import type { Camera } from './camera';
import type { Effects } from './effects';
import { seeded } from './scenery';
import { MATERIAL_STYLE } from './themes';

type Ctx = CanvasRenderingContext2D;
type Pill = (text: string, x: number, y: number, bg: string, fg: string, size?: number) => void;

/** Where a vehicle will be when a boulder comes down: what is needed to draw its outline there. */
interface Ghost {
  index: number;
  spec: VehicleSpec;
  x: number;
  y: number;
  angle: number;
  dir: 1 | -1;
  wx: number[];
  wy: number[];
}

/** What the plan shows of one boulder: its flight, where it ends, when, and where the convoy is then. */
interface Shot {
  attack: Attack;
  /** Seconds of the test at which it leaves the sling. */
  release: number;
  landing: Landing;
  /** The vehicle it would strike, or -1. */
  victim: number;
  /** The convoy at the instant it lands; null until that has been worked out. */
  ghosts: Ghost[] | null;
  /** Until then, the convoy as it was worked out before the last change to the bridge. */
  was: Ghost[] | null;
  /** Where it lands if the convoy is not in its way after all; set while `victim` is only carried over from before the change. */
  fresh: Landing | null;
  /** Its flight, as points of the site (x, y pairs). */
  arc: number[];
}

/** How near a boulder's landing a vehicle has to be for the plan to show where it will be then, m. */
const NEAR = 10;
const DANGER = '#ff6b4a';
const INK = 'rgba(20, 24, 36, 0.6)';
const STONE = ['#b8b2a8', '#8d877e', '#6a655e'] as const;
const STONE_EDGE = '#3a3733';
/** How many places of a boulder's wake are remembered. */
const WAKE = 14;

const decimal = (n: number) => n.toFixed(1).replace('.', ',');

/**
 * The bombardment of a level, as the player sees it.
 *
 * On the plan: the flight of every boulder, dotted from the sling to the first thing it will meet on
 * the bridge as it is drawn, the instant it lands, and the outline of the convoy at that instant.
 * The flight is worked out at once; the place of the convoy comes from a run of the bridge without
 * the boulders, carried out a few milliseconds at a time behind the plan.
 *
 * During a test: the boulders, their wake, and what a blow throws up.
 */
export class Siege {
  private readonly level: LevelDef;
  private readonly terrain: Terrain;
  private readonly effects: Effects;
  private readonly gravity: number;
  private shots: Shot[] = [];
  /** The run that tells where the convoy will be, and how far it has to go on. */
  private ahead: World | null = null;
  private horizon = 0;
  private readonly at = { x: 0, y: 0 };

  private readonly shapes: number[][];
  private wakes: number[][] = [];
  private under: boolean[] = [];
  private landed: boolean[] = [];
  private wispDue = 0;
  /** The jolt of the last blow: how strong, which way, how long ago. */
  private jolt = 0;
  private joltX = 0;
  private joltY = 1;
  private joltAge = 1;

  constructor(level: LevelDef, terrain: Terrain, effects: Effects) {
    this.level = level;
    this.terrain = terrain;
    this.effects = effects;
    this.gravity = level.gravity ?? 9.81;
    // Each boulder has its own rough outline, always the same.
    this.shapes = (level.attacks ?? []).map((_, i) => {
      const rnd = seeded(977 + i * 131);
      return Array.from({ length: 11 }, () => 0.82 + 0.18 * rnd());
    });
  }

  // ───────────────────────────── On the plan ─────────────────────────────

  /** The bridge has changed: every flight is followed again to the first thing it meets. */
  plan(members: DesignMember[]): void {
    const level = this.level;
    const all = [...(level.preset ?? []), ...members];
    let horizon = 0;
    const before = this.shots;
    this.shots = (level.attacks ?? []).map((attack, i) => {
      const landing = firstHit(attack, this.gravity, this.terrain, all, level.water);
      const release = SETTLE_TIME + Math.max(0, attack.time);
      horizon = Math.max(horizon, release + landing.flight);
      // Working out where the convoy will be takes a few seconds on a long level. Until it is
      // done, what was known before the change stays on the plan: the convoy hardly moves for
      // a bar more or less, and a boulder that met it still does unless the new bridge stops it first.
      const old = before[i];
      const was = old ? (old.ghosts ?? old.was) : null;
      if (old && old.victim >= 0 && landing.flight > old.landing.flight - 0.02) return { attack, release, landing: old.landing, victim: old.victim, ghosts: null, was, fresh: landing, arc: old.arc };
      return { attack, release, landing, victim: -1, ghosts: null, was, fresh: null, arc: this.trace(attack, landing.flight) };
    });
    this.horizon = horizon;
    // The convoy is run over the new bridge, boulders aside and nothing breaking: where it would
    // be if all went well. At half the rate of a test: to the centimetre is enough here.
    this.ahead = level.vehicles.length ? new World({ ...level, attacks: undefined }, { members, floats: [] }, { unbreakable: true, hz: PHYSICS_HZ / 2 }) : null;
  }

  private trace(attack: Attack, flight: number): number[] {
    const arc: number[] = [];
    const steps = Math.max(2, Math.ceil(flight / 0.04));
    for (let i = 0; i <= steps; i++) {
      flightAt(attack, this.gravity, (flight * i) / steps, this.at);
      arc.push(this.at.x, this.at.y);
    }
    return arc;
  }

  /** Carries the run of the convoy on for a few milliseconds; called at every frame while the player builds. */
  think(budget: number): void {
    const world = this.ahead;
    if (!world) return;
    const deadline = performance.now() + budget;
    const at = this.at;
    while (world.time < this.horizon + world.dt) {
      for (let k = 0; k < 8; k++) world.step();
      world.events.length = 0;
      const t = world.time;
      let waiting = false;
      for (const shot of this.shots) {
        if (shot.ghosts) continue;
        const since = t - shot.release;
        // A boulder that met the convoy before the change is followed again from scratch, to what it meets on the new bridge.
        const fresh = shot.fresh;
        const flight = fresh ? fresh.flight : shot.landing.flight;
        if (since < flight) {
          waiting = true;
          if (since <= 0) continue;
          // Is a vehicle in the way before the boulder reaches the bridge?
          flightAt(shot.attack, this.gravity, since, at);
          const victim = world.vehicles.find((v) => v.state !== 'failed' && touchesVehicle(at.x, at.y, shot.attack.radius, v));
          if (!victim) continue;
          shot.victim = victim.index;
          shot.landing = { flight: since, x: at.x, y: at.y, px: at.x, py: at.y - shot.attack.radius, on: 'bridge', member: -1 };
          shot.arc = this.trace(shot.attack, since);
        } else if (fresh) {
          shot.victim = -1;
          shot.landing = fresh;
          shot.arc = this.trace(shot.attack, fresh.flight);
        }
        shot.fresh = null;
        // Those that are near where it lands then: the others are of no concern to this boulder,
        // and a plan with every vehicle drawn once for every boulder could not be read.
        const where = shot.landing.x;
        shot.ghosts = world.vehicles
          .filter((v) => v.index === shot.victim || (v.state === 'driving' && Math.abs(v.x - where) < v.spec.length / 2 + NEAR))
          .map((v) => ({ index: v.index, spec: v.spec, x: v.x, y: v.y, angle: v.angle, dir: v.dir, wx: Array.from(v.wx), wy: Array.from(v.wy) }));
      }
      if (!waiting) {
        this.ahead = null;
        return;
      }
      if (performance.now() > deadline) return;
    }
    for (const shot of this.shots) shot.ghosts ??= [];
    this.ahead = null;
  }

  /** Has the place of the convoy been worked out for every boulder? */
  get ready(): boolean {
    return this.ahead === null;
  }

  /** What the plan says of each boulder, for the tests and the checks. */
  get forecast(): { on: Landing['on']; time: number; x: number; y: number; victim: number; ghosts: number }[] {
    return this.shots.map((s) => ({ on: s.landing.on, time: s.release + s.landing.flight, x: s.landing.px, y: s.landing.py, victim: s.victim, ghosts: s.ghosts?.length ?? -1 }));
  }

  private dots(ctx: Ctx, cam: Camera, arc: number[], from: number, clock: number, alpha: number): void {
    const gap = Math.max(10, cam.scale * 0.5);
    const size = Math.max(3.2, Math.min(6, cam.scale * 0.13));
    ctx.beginPath();
    for (let i = from * 2; i < arc.length; i += 2) {
      if (i === from * 2) ctx.moveTo(cam.sx(arc[i]), cam.sy(arc[i + 1]));
      else ctx.lineTo(cam.sx(arc[i]), cam.sy(arc[i + 1]));
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The dots run along the flight, towards where it ends.
    ctx.setLineDash([0.01, gap]);
    ctx.lineDashOffset = -((clock * gap * 2.2) % gap);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = INK;
    ctx.lineWidth = size + 3;
    ctx.stroke();
    ctx.strokeStyle = DANGER;
    ctx.lineWidth = size;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.globalAlpha = 1;
  }

  /** The outline of a vehicle where it will be: its body and its wheels, dashed. */
  private outline(ctx: Ctx, cam: Camera, g: Ghost, hit: boolean): void {
    const s = cam.scale;
    const spec = g.spec;
    const half = spec.length / 2;
    const shapes = spec.shape ?? [[-half, spec.bodyBottom, half, spec.bodyBottom, half, spec.bodyTop, -half, spec.bodyTop]];
    ctx.save();
    ctx.translate(cam.sx(g.x), cam.sy(g.y));
    ctx.rotate(-g.angle);
    ctx.scale(s * g.dir, -s);
    ctx.beginPath();
    for (const poly of shapes) {
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
    }
    ctx.restore();
    for (let i = 0; i < g.wx.length; i++) {
      if (spec.hidden?.includes(i)) continue;
      const r = spec.wheelRadius * s;
      ctx.moveTo(cam.sx(g.wx[i]) + r, cam.sy(g.wy[i]));
      ctx.arc(cam.sx(g.wx[i]), cam.sy(g.wy[i]), r, 0, Math.PI * 2);
    }
    ctx.fillStyle = hit ? 'rgba(255, 107, 74, 0.28)' : 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.setLineDash([Math.max(4, s * 0.16), Math.max(3, s * 0.12)]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, s * 0.09);
    ctx.stroke();
    ctx.strokeStyle = hit ? DANGER : 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = Math.max(1.5, s * 0.045);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The mark where a flight ends: the boulder as it will be there, and a ring on what it strikes. */
  private mark(ctx: Ctx, cam: Camera, shot: Shot, clock: number): void {
    const s = cam.scale;
    const { landing, attack } = shot;
    const x = cam.sx(landing.x);
    const y = cam.sy(landing.y);
    const r = attack.radius * s;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 107, 74, 0.22)';
    ctx.fill();
    ctx.setLineDash([Math.max(3, r * 0.5), Math.max(2.5, r * 0.4)]);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(3, s * 0.09);
    ctx.stroke();
    ctx.strokeStyle = DANGER;
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!landing.on) return;
    // A ring that beats on the point struck.
    const beat = (clock * 0.9) % 1;
    const px = cam.sx(landing.px);
    const py = cam.sy(landing.py);
    ctx.strokeStyle = `rgba(255, 107, 74, ${0.9 * (1 - beat)})`;
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath();
    ctx.ellipse(px, py, (0.25 + 0.9 * beat) * s, (0.25 + 0.9 * beat) * s * (landing.on === 'water' ? 0.35 : 1), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** The plan of the bombardment, over the bridge being drawn. */
  drawPlan(ctx: Ctx, cam: Camera, clock: number, pill: Pill, ui: number, free: { top: number; bottom: number }, clear: readonly { x1: number; x2: number; y1: number; y2: number }[] = []): void {
    for (const shot of this.shots) {
      for (const g of shot.ghosts ?? shot.was ?? []) this.outline(ctx, cam, g, g.index === shot.victim);
    }
    // What a label must not lie on: the anchors of the site and the finish flag, then the labels
    // already placed. Each is a box on the screen, by its centre and its half sizes.
    const taken: { x: number; y: number; half: number; tall: number }[] = this.level.anchors.map((a) => ({ x: cam.sx(a.x), y: cam.sy(a.y), half: 10 * ui, tall: 10 * ui }));
    const flag = finishX(this.level);
    taken.push({ x: cam.sx(flag) + 0.4 * cam.scale, y: cam.sy(this.terrain.groundY(flag) + 1.6), half: 0.9 * cam.scale, tall: 1.1 * cam.scale });
    // And what the place asks to be left in sight: a torch, the archway of a gate.
    for (const box of clear) {
      taken.push({ x: cam.sx((box.x1 + box.x2) / 2), y: cam.sy((box.y1 + box.y2) / 2), half: ((box.x2 - box.x1) / 2) * cam.scale, tall: ((box.y2 - box.y1) / 2) * cam.scale });
    }
    const high = 12 * ui;
    this.shots.forEach((shot, i) => {
      this.dots(ctx, cam, shot.arc, 0, clock, 1);
      this.mark(ctx, cam, shot, clock);
      const { landing } = shot;
      const x = cam.sx(landing.x);
      const top = cam.sy(landing.y + shot.attack.radius);
      // A label says where and when: with its landing place out of the view, it would say it of nowhere.
      if (x < -8 || x > cam.width + 8 || top < 0 || top > cam.height + 8) return;
      const what = shot.victim >= 0 ? ' · touche le convoi' : '';
      const label = `${this.shots.length > 1 ? `Tir ${i + 1}` : 'Tir'} · ${decimal(shot.release + landing.flight)} s${what}`;
      const half = (label.length * 3.6 + 10) * ui;
      // Above the mark, and never under the bars of the interface: a boulder that ends in a pit
      // behind the tools is then told on its way down, at the edge of what can be seen.
      let y = Math.max(free.top + high + 4, Math.min(cam.height - free.bottom - high - 4, top - 17 * ui));
      for (let pass = 0; pass < taken.length; pass++) {
        const under = taken.find((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < o.tall + high);
        if (!under) break;
        y = under.y - under.tall - high - 1;
      }
      taken.push({ x, y, half, tall: high });
      pill(label, x, y, shot.victim >= 0 ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.85)', '#fff', 12);
    });
  }

  // ───────────────────────────── During a test ─────────────────────────────

  begin(world: World): void {
    const count = world.projectiles?.list.length ?? 0;
    this.wakes = Array.from({ length: count }, () => []);
    this.under = new Array(count).fill(false);
    this.landed = new Array(count).fill(false);
    this.jolt = 0;
    this.joltAge = 1;
  }

  /**
   * Something has happened to a boulder: it is heard and seen. Returns true for a blow worth
   * slowing the test down for: the first thing a boulder strikes, when that is the bridge or the convoy.
   */
  event(e: SimEvent, world: World, dust: string | undefined): boolean {
    if (e.type === 'launch') {
      sfx.catapult();
      const shot = this.shots[e.shot];
      // The air is heard parting as it comes down.
      if (shot && shot.landing.flight > 0.9) sfx.whistle(0.8, shot.landing.flight - 0.8);
      return false;
    }
    if (e.type !== 'strike') return false;
    const p = world.projectiles!.list[e.shot];
    const first = !this.landed[e.shot];
    this.landed[e.shot] = true;
    // A knock at walking pace is nothing; at 15 m/s it is all a boulder can do.
    const power = Math.max(0, Math.min(1, (e.speed - 1) / 13));
    const water = this.level.water;
    if (water && e.y < waterSurface(water, e.x, world.time)) return false;
    // The surface it struck faces the centre of the boulder.
    const nx = (p.x - e.x) / p.radius;
    const ny = (p.y - e.y) / p.radius;
    const earth = dust ?? 'rgba(214, 200, 180, 0.55)';
    if (e.on === 'bridge') {
      const style = MATERIAL_STYLE[e.mat ?? 'wood'];
      this.effects.impact(e.x, e.y, nx, ny, power, [style.fill, style.edge, style.accent, STONE[1]], 'rgba(226, 216, 200, 0.5)');
      sfx.boulder(power, e.mat ?? 'wood');
    } else if (e.on === 'ground') {
      this.effects.impact(e.x, e.y, nx, ny, power, [STONE[1], STONE[2], '#7a6650'], earth);
      sfx.boulder(power, 'ground');
    } else if (e.on === 'vehicle') {
      this.effects.impact(e.x, e.y, nx, ny, power, ['#c58a52', '#7c4f2a', '#e3b07a', STONE[1]], 'rgba(226, 216, 200, 0.5)');
      sfx.boulder(power, 'vehicle');
    } else {
      this.effects.impact(e.x, e.y, nx, ny, power * 0.6, STONE, 'rgba(226, 216, 200, 0.5)');
      sfx.boulder(power, 'boulder');
    }
    // The picture jolts with the blow, the harder the heavier the boulder.
    const jolt = Math.min(0.16, (p.mass * e.speed) / 22000) * (e.on === 'ground' ? 0.6 : 1);
    if (jolt > this.jolt * Math.exp(-this.joltAge / 0.09)) {
      this.jolt = jolt;
      this.joltX = -nx;
      this.joltY = -ny;
      this.joltAge = 0;
    }
    if (power > 0.25) haptic.heavy();
    return first && e.on !== 'ground' && e.on !== 'boulder' && power > 0.2;
  }

  /** Keeps up with the boulders: their wake, the water they fall into, the jolt that dies down. */
  follow(world: World, lived: number, real: number): void {
    this.joltAge += real;
    const shots = world.projectiles;
    if (!shots) return;
    const water = this.level.water;
    this.wispDue += lived;
    const wisp = this.wispDue > 0.03;
    if (wisp) this.wispDue = 0;
    shots.list.forEach((p, i) => {
      if (!p.thrown || p.gone) return;
      const speed = Math.hypot(p.vx, p.vy);
      const wake = this.wakes[i];
      if (lived > 0) {
        if (speed > 3 && p.submerged === 0) {
          wake.push(p.x, p.y);
          if (wake.length > WAKE * 2) wake.splice(0, 2);
          if (wisp && !this.landed[i]) this.effects.wisp(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
        } else if (wake.length) wake.splice(0, 2);
      }
      if (water) {
        const below = p.y < waterSurface(water, p.x, world.time);
        if (below && !this.under[i] && speed > 1) {
          this.effects.splash(p.x, waterSurface(water, p.x, world.time), 2 + speed * 0.6);
          sfx.splash(3 + speed * 0.7);
          this.landed[i] = true;
        }
        this.under[i] = below;
      }
    });
  }

  /** How far the picture is thrown off by the last blow, m. */
  get shakeX(): number {
    return this.wave() * this.joltX;
  }

  get shakeY(): number {
    return this.wave() * this.joltY;
  }

  private wave(): number {
    if (this.joltAge > 0.5) return 0;
    return this.jolt * Math.exp(-this.joltAge / 0.09) * Math.cos(this.joltAge * 2 * Math.PI * 16);
  }

  /**
   * The boulders of a test, with their wake; before each lands, what is left of its flight.
   * In two passes: a boulder that can still hurt flies in front of the convoy, one that is spent
   * lies at the far edge of the road, and the convoy passes in front of it.
   */
  drawTest(ctx: Ctx, cam: Camera, world: World, clock: number, front: boolean): void {
    const shots = world.projectiles;
    if (!shots) return;
    const s = cam.scale;
    shots.list.forEach((p, i) => {
      if (p.live !== front) return;
      const shot = this.shots[i];
      if (shot && !this.landed[i]) {
        // From where the boulder is to where it is expected.
        const done = p.thrown ? Math.min(shot.arc.length / 2 - 1, Math.floor(((world.time - shot.release) / Math.max(1e-6, shot.landing.flight)) * (shot.arc.length / 2 - 1)) + 1) : 0;
        this.dots(ctx, cam, shot.arc, Math.max(0, done), clock, 0.55);
      }
      if (!p.thrown || p.gone) return;
      const wake = this.wakes[i];
      const count = wake.length / 2;
      if (count > 1) {
        ctx.lineCap = 'round';
        for (let k = 1; k < count; k++) {
          const u = k / count;
          ctx.strokeStyle = `rgba(244, 238, 228, ${0.34 * u * u})`;
          ctx.lineWidth = Math.max(1.5, p.radius * 1.7 * s * u);
          ctx.beginPath();
          ctx.moveTo(cam.sx(wake[2 * k - 2]), cam.sy(wake[2 * k - 1]));
          ctx.lineTo(cam.sx(wake[2 * k]), cam.sy(wake[2 * k + 1]));
          ctx.stroke();
        }
      }
      drawBoulder(ctx, cam.sx(p.x), cam.sy(p.y), p.radius * s, p.angle, this.shapes[i]);
    });
  }

  /** The outline of boulder `i`, for whoever else draws it (the catapult that holds it before the throw). */
  shape(i: number): number[] {
    return this.shapes[i] ?? this.shapes[0];
  }
}

/** A block of stone: a rough outline that turns with it, lit from the upper left whichever way it lies. */
export function drawBoulder(ctx: Ctx, x: number, y: number, r: number, angle: number, shape: number[]): void {
  const n = shape.length;
  const trace = () => {
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a = -angle + (k * 2 * Math.PI) / n;
      const d = r * shape[k];
      if (k === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
  };
  trace();
  const fill = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.15);
  fill.addColorStop(0, STONE[0]);
  fill.addColorStop(0.55, STONE[1]);
  fill.addColorStop(1, STONE[2]);
  ctx.fillStyle = fill;
  ctx.fill();
  // Facets: the edges between the faces of the block, which turn with it.
  ctx.save();
  ctx.clip();
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k += 3) {
    const a = -angle + (k * 2 * Math.PI) / n;
    const b = a + 2.1 + shape[k];
    ctx.strokeStyle = k % 2 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(30, 26, 22, 0.22)';
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * shape[k], y + Math.sin(a) * r * shape[k]);
    ctx.lineTo(x + Math.cos(b) * r * 0.28, y + Math.sin(b) * r * 0.28);
    ctx.stroke();
  }
  ctx.restore();
  trace();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = STONE_EDGE;
  ctx.lineWidth = Math.max(1.2, r * 0.11);
  ctx.stroke();
}
