import { sfx } from '../audio/sfx';
import { haptic } from '../native';
import { clearance, ride, standOutline, type BoatState } from '../sim/boats';
import type { SimEvent } from '../sim/types';
import { waterSurface, type World } from '../sim/world';
import type { Camera } from './camera';
import { BOAT_NAMES, FUNNEL, boatParts, type BoatLook } from './draw-boats';
import type { Effects } from './effects';
import type { Light, Mirror } from './lighting';
import { decimal, type Lane, type Passage, type Port } from './port';
import { mixHex } from './scenery';
import { THEMES } from './themes';

type Ctx = CanvasRenderingContext2D;
type Pill = (text: string, x: number, y: number, bg: string, fg: string, size?: number) => void;

/**
 * The boats of a harbour site, as the player sees them.
 *
 * The site is drawn in section, and the boats sail through the picture, not along it. What shows
 * that is a cheap perspective of their own: beyond the line of the bridge the sea rises towards a
 * horizon a little above the water, and what floats on it is smaller and higher the further off
 * it is, straight behind its lane. A boat is drawn slice by slice along its length, each at its
 * own distance: while it comes on, its stern is further than its bow, and still growing when the
 * bow has arrived. Nothing on the viewer's side of the bridge is drawn larger than life: the
 * slices that have come through stand full size in the plane of the bridge, inside the outline
 * the engine tests, until the last of them is through. Then the boat swells, fades, and is gone
 * past the viewer. A boat that sails away does the same backwards.
 *
 * It is drawn behind the banks and the bridge while the whole of it is beyond them, and in front
 * of them from the instant its nearest end reaches them.
 */

/** Height of the viewer's eye above the water, m: the sea beyond the bridge rises that much on the picture, up to the horizon. */
export const EYE = 2.8;
/** Distance from the viewer's eye to the line of the bridge, m. */
export const FOCAL = 24;
/** Seconds a boat takes to leave the picture once it is wholly past the bridge, or to come into it. */
const FADE = 1.1;
/** Seconds the water of the site stays ruffled where a boat has just gone through. */
const RIPPLES = 3.2;
/** How far beyond the bridge the channel is buoyed, m. */
const BUOYS = [5, 18];
/** How far outside the widest hull the buoys stand, m, and how big a buoy is next to the one drawn. */
const CHANNEL = 3;
const BUOY_SIZE = 0.72;
/** A boat's wake trails this far behind it, m, and widens by this much for every metre. */
const WAKE = 70;
const SPREAD = 0.2;
const LAYER_MAX = 1400;
const INK = 'rgba(20, 24, 36, 0.6)';
const DANGER = '#ff5a4f';

/** How big something `d` metres beyond the line of the bridge looks: 1 on the line. */
export const farScale = (d: number): number => FOCAL / (FOCAL + Math.max(0, d));
/** How far above the water of the site the sea `d` metres beyond the bridge is drawn, m. */
export const seaRise = (d: number): number => EYE * (1 - farScale(d));

/** Where a boat is, and how it is to be drawn. */
interface Sight {
  /** 0: the whole of it beyond the bridge; 1: across its line; 2: the whole of it on the viewer's side; -1: out of the picture. */
  layer: -1 | 0 | 1 | 2;
  /** How far beyond the bridge its nearest end is, m: negative once that end has come through. */
  d: number;
  /** How big its nearest end looks (layer 0), 1 otherwise. */
  scale: number;
  /** On the viewer's side: how much larger than life it has grown, and how much of it is left to see. */
  zoom: number;
  alpha: number;
  x: number;
  /** The water of the site in its lane, and how it would ride it there. */
  still: number;
  restY: number;
  restRoll: number;
  /** The swell it rides far off: a height and a lean of its own. */
  bob: number;
  lean: number;
  /** How much of the horizon's colour lies over it, 0 to 1. */
  haze: number;
}

/** Where a slice of a boat is drawn. */
interface Slice {
  k: number;
  y: number;
  roll: number;
}

let layer: HTMLCanvasElement | null = null;
const IDENTITY = typeof DOMMatrix === 'undefined' ? null : new DOMMatrix();

export class PortView {
  private readonly port: Port;
  private readonly effects: Effects;
  private readonly night: boolean;
  private readonly haze: string;
  private readonly sights: Sight[];
  private readonly rest = { y: 0, roll: 0 };
  private readonly slice: Slice = { k: 1, y: 0, roll: 0 };
  /** Where a boat has run into the bridge in the test under way. */
  private crash: { x: number; y: number; boat: number } | null = null;
  /** How far the boat that has struck has heeled over, radians, and how much of its way to the bridge it has made up, 0 to 1. */
  private heel = 0;
  private surge = 0;
  private horned: boolean[] = [];
  private readonly live: { gap: number; x: number; y: number; frame: number }[];
  private frame = 0;
  private readonly box = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

  constructor(port: Port, effects: Effects) {
    this.port = port;
    this.effects = effects;
    const theme = THEMES[port.level.theme];
    this.night = theme.stars;
    this.haze = mixHex(theme.skyBottom, theme.stars ? '#6f6aa6' : '#8fc3d2', 0.45);
    this.sights = port.passages.map(() => ({ layer: -1, d: 0, scale: 1, zoom: 1, alpha: 1, x: 0, still: 0, restY: 0, restRoll: 0, bob: 0, lean: 0, haze: 0 }));
    this.live = port.passages.map(() => ({ gap: 1, x: 0, y: 0, frame: -99 }));
  }

  // ───────────────────────────── During a test ─────────────────────────────

  begin(): void {
    this.crash = null;
    this.heel = 0;
    this.surge = 0;
    this.horned = this.port.passages.map(() => false);
  }

  /** Something has happened to the moving parts or to a boat: it is heard and seen. True for what is worth a moment of slow motion. */
  event(e: SimEvent, world: World): boolean {
    if (e.type === 'stage') {
      sfx.bell(e.open);
      return false;
    }
    if (e.type === 'lock') {
      sfx.latch(e.locked);
      if (e.locked) this.effects.pop(e.x, e.y);
      return false;
    }
    if (e.type === 'stall') {
      sfx.invalid();
      haptic.warning();
      return false;
    }
    if (e.type === 'crash') {
      this.crash = { x: e.x, y: e.y, boat: e.boat };
      this.effects.breakAt(e.x, e.y, e.member >= 0 ? 'wood' : 'steel');
      const boat = world.boats?.list[e.boat];
      if (this.port.water && boat) this.effects.splash(boat.x, boat.y, 2.5);
      sfx.crunch();
      haptic.heavy();
      return true;
    }
    return false;
  }

  /** Between two frames of a test: the horn of a boat that is about to come through, the pump of the pistons. */
  follow(world: World, lived: number): void {
    const t = world.time;
    this.port.passages.forEach((p, i) => {
      if (this.horned[i] || t < p.enter - 3.2 || t > p.enter) return;
      this.horned[i] = true;
      sfx.horn(p.spec.length > 30 ? 0 : p.spec.length > 15 ? 1 : 2);
    });
    let pace = 0;
    for (const p of world.hydraulics?.pistons ?? []) if (p.moving && !p.stalled) pace = Math.max(pace, Math.abs(p.speed));
    sfx.setPump(lived > 0 && world.status === 'running' ? Math.min(1, pace / 0.5) : 0);
    if (this.crash) {
      // The boat that has struck carries on for what is left of its way to the bridge, and heels over.
      this.heel += (0.1 - this.heel) * Math.min(1, lived * 3);
      this.surge = Math.min(1, this.surge + lived * 4);
    }
  }

  end(): void {
    sfx.setPump(0);
    this.crash = null;
  }

  // ───────────────────────────── Where each boat is ─────────────────────────────

  /** Where every boat is at an instant of the test (0 on the plan). */
  private place(world: World | null, time: number): void {
    const { port } = this;
    const t = world ? world.time : 0;
    const water = port.water;
    const still = water?.level ?? 0;
    port.passages.forEach((p, i) => {
      const s = this.sights[i];
      const boat = world?.boats?.list[i];
      const wrecked = boat?.state === 'wrecked';
      if (water) ride(water, p.pass.x, p.spec.beam, t, this.rest);
      else {
        this.rest.y = still;
        this.rest.roll = 0;
      }
      const run = wrecked ? boat!.run : p.speed * (t - p.enter);
      s.x = p.pass.x;
      s.still = still;
      s.restY = this.rest.y;
      s.restRoll = this.rest.roll + (wrecked ? this.heel * (this.crash && this.crash.x < p.pass.x ? 1 : -1) : 0);
      s.bob = 0.07 * Math.sin(time * 1.1 + i * 2.3);
      s.lean = 0.025 * Math.sin(time * 0.8 + i * 1.7);
      s.zoom = 1;
      s.alpha = 1;
      // Its nearest end is its bow if it comes, its stern if it goes.
      s.d = p.dir === 1 ? -run : run - p.spec.length;
      s.scale = farScale(s.d);
      s.haze = 0.34 * (1 - s.scale);
      if (wrecked || (s.d <= 0 && s.d + p.spec.length >= 0)) {
        s.layer = 1;
        return;
      }
      if (s.d > 0) {
        s.layer = 0;
        return;
      }
      // The whole of it on the viewer's side: it swells as it comes on, sinks a little on the picture, and is gone past him.
      const u = -(s.d + p.spec.length) / p.speed / FADE;
      if (u >= 1) {
        s.layer = -1;
        return;
      }
      s.layer = 2;
      s.zoom = 1 + 0.25 * u + 0.75 * u * u;
      s.alpha = u < 0.3 ? 1 : 1 - ((u - 0.3) / 0.7) ** 2;
    });
  }

  /** Where the slice of a boat that stands `at` metres from its nearest end is drawn: how big, how high, how it leans. */
  private sliceAt(p: Passage, s: Sight, at: number, out: Slice): Slice {
    // How far beyond the bridge it is. On the viewer's side nothing is drawn larger than life; a boat that has struck closes up on the bridge.
    let d = Math.max(0, s.d + at);
    if (this.crash && this.crash.boat === p.index) d *= 1 - this.surge;
    const k = farScale(d);
    out.k = k;
    out.y = s.still + seaRise(d) + k * (s.restY - s.still) + (1 - k) * s.bob;
    out.roll = k * s.restRoll + (1 - k) * s.lean;
    return out;
  }

  private lookOf(p: Passage, time: number, wind: number): BoatLook {
    return { stern: p.dir === -1, time, night: this.night, wind };
  }

  /**
   * Paints a boat, slice by slice, the furthest first. `fx`, `fy` and `unit` say where the point
   * (x, y) of the site is on the canvas and how many of its pixels a metre is; `base` is the
   * transform to start each slice from, or null to keep the one the canvas has.
   */
  private paint(ctx: Ctx, p: Passage, s: Sight, look: BoatLook, base: DOMMatrix | null, fx: (x: number) => number, fy: (y: number) => number, unit: number): void {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const part of boatParts(p.spec.id, look.stern)) {
      const at = look.stern ? part.stern : part.bow;
      const { k, y, roll } = this.sliceAt(p, s, at, this.slice);
      ctx.save();
      if (base) ctx.setTransform(base);
      ctx.translate(fx(s.x), fy(y));
      // Beyond the bridge a hull sits in the sea: what is under its waterline is not seen. In the plane of the bridge the water of the site is drawn over it.
      if (at === 0 && s.d > 0) {
        ctx.beginPath();
        ctx.rect(-60 * unit, -80 * unit, 120 * unit, 80 * unit);
        ctx.clip();
      }
      ctx.rotate(-roll);
      ctx.scale(unit * k, -unit * k);
      part.paint(ctx, look);
      ctx.restore();
    }
  }

  /** Paints a boat through a layer of its own, so that it can be veiled by the distance, or swell and fade as it passes the viewer. */
  private blit(ctx: Ctx, cam: Camera, p: Passage, s: Sight, look: BoatLook): void {
    const unit = cam.scale * s.scale;
    const half = this.port.lanes[p.lane].half + 2.2;
    // Room above its waterline for its height, and for its stern, further off and so higher on the picture.
    const top = p.spec.height + 1.6 + EYE;
    const w = 2 * half * unit;
    const h = top * unit;
    if (w < 1 || h < 1) return;
    const density = Math.min(ctx.getTransform().a, LAYER_MAX / Math.max(w, h));
    const pw = Math.ceil(w * density);
    const ph = Math.ceil(h * density);
    const canvas = (layer ??= document.createElement('canvas'));
    if (canvas.width < pw || canvas.height < ph) {
      canvas.width = Math.max(canvas.width, pw);
      canvas.height = Math.max(canvas.height, ph);
    }
    const lc = canvas.getContext('2d')!;
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, pw, ph);
    // The foot of the layer is the water under its nearest end.
    const foot = this.sliceAt(p, s, 0, this.slice).y;
    const px = cam.scale * density;
    this.paint(
      lc,
      p,
      s,
      look,
      IDENTITY,
      () => pw / 2,
      (y) => ph - (y - foot) * px,
      px,
    );
    lc.setTransform(1, 0, 0, 1, 0, 0);
    if (s.haze > 0.01 && s.layer === 0) {
      lc.globalCompositeOperation = 'source-atop';
      lc.globalAlpha = s.haze;
      lc.fillStyle = this.haze;
      lc.fillRect(0, 0, pw, ph);
      lc.globalAlpha = 1;
      lc.globalCompositeOperation = 'source-over';
    }
    // On the viewer's side it swells about the point where its waterline crosses its centreline, and sinks as it swells.
    const z = s.zoom;
    const sink = EYE * (z - 1) * cam.scale;
    ctx.globalAlpha = s.alpha;
    ctx.drawImage(canvas, 0, 0, pw, ph, cam.sx(s.x) - (w * z) / 2, cam.sy(foot) + sink - h * z, w * z, h * z);
    ctx.globalAlpha = 1;
  }

  // ───────────────────────────── Beyond the bridge ─────────────────────────────

  /**
   * What lies beyond the line of the bridge, from the furthest to the nearest: the buoys of each
   * channel, the boats on their way, their wakes. Drawn before the banks, which stand in front.
   */
  drawFar(ctx: Ctx, cam: Camera, world: World | null, time: number, wind: number): void {
    const { port } = this;
    if (!port.water || !port.lanes.length) return;
    this.frame++;
    this.place(world, time);
    const still = port.water.level;
    const items: { d: number; draw: () => void }[] = [];
    port.lanes.forEach((lane, li) => {
      for (const d of BUOYS) items.push({ d, draw: () => this.buoys(ctx, cam, lane, d, still, time, li) });
    });
    port.passages.forEach((p, i) => {
      const s = this.sights[i];
      if (s.layer === 0) {
        items.push({
          d: s.d,
          draw: () => {
            if (p.dir === 1) this.wake(ctx, cam, p, s.d, still, time, 1);
            else this.trail(ctx, cam, p, s.d, still, time, 1);
            this.shimmer(ctx, cam, p, s);
            this.blit(ctx, cam, p, s, this.lookOf(p, time, wind));
            this.smoke(ctx, cam, p, s, time, wind);
            this.foam(ctx, cam, p, s, time);
          },
        });
      } else if (p.dir === 1 && (s.layer === 1 || s.layer === 2)) {
        // It has reached the bridge: its wake still lies on the water behind it, and goes as it leaves.
        items.push({ d: 0.01, draw: () => this.wake(ctx, cam, p, 0, still, time, s.layer === 1 ? 1 : s.alpha) });
      }
    });
    items.sort((a, b) => b.d - a.d);
    for (const item of items) item.draw();
  }

  /** A pair of channel buoys `d` metres beyond the bridge: green cone to the left, red can to the right, as a boat coming in keeps them. */
  private buoys(ctx: Ctx, cam: Camera, lane: Lane, d: number, still: number, time: number, seed: number): void {
    const k = farScale(d);
    const s = cam.scale * k * BUOY_SIZE;
    const reach = (lane.half + CHANNEL) * k;
    for (const side of [-1, 1]) {
      const bob = 0.05 * Math.sin(time * 1.5 + d + side + seed);
      const x = cam.sx(lane.x + side * reach);
      const y = cam.sy(still + seaRise(d) + bob * k);
      const lean = 0.09 * Math.sin(time * 1.2 + d * 0.7 + side * 2 + seed);
      const green = side < 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lean);
      ctx.scale(s, -s);
      // Its own shadow on the water, its float, its body, its topmark.
      ctx.fillStyle = 'rgba(10, 40, 60, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, -0.05, 0.75, 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.night ? '#2a2c44' : '#3a4150';
      ctx.fillRect(-0.55, -0.1, 1.1, 0.34);
      ctx.fillStyle = green ? (this.night ? '#2c8a5c' : '#2fa866') : this.night ? '#b8403c' : '#e0453c';
      ctx.beginPath();
      if (green) {
        ctx.moveTo(-0.46, 0.24);
        ctx.lineTo(0.46, 0.24);
        ctx.lineTo(0.08, 1.7);
        ctx.lineTo(-0.08, 1.7);
      } else {
        ctx.moveTo(-0.4, 0.24);
        ctx.lineTo(0.4, 0.24);
        ctx.lineTo(0.4, 1.45);
        ctx.lineTo(-0.4, 1.45);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(green ? -0.3 : -0.4, 0.62, green ? 0.46 : 0.3, 0.2);
      ctx.fillStyle = green ? '#2fa866' : '#e0453c';
      if (green) {
        ctx.beginPath();
        ctx.moveTo(-0.24, 1.82);
        ctx.lineTo(0.24, 1.82);
        ctx.lineTo(0, 2.3);
        ctx.closePath();
        ctx.fill();
      } else ctx.fillRect(-0.2, 1.6, 0.4, 0.42);
      if (this.night) {
        // Its light: a flash every few seconds, each buoy in its own time.
        const flash = (time * 0.45 + d * 0.13 + (green ? 0.5 : 0)) % 1 < 0.18;
        if (flash) {
          ctx.fillStyle = green ? 'rgba(120, 255, 170, 0.95)' : 'rgba(255, 120, 110, 0.95)';
          ctx.beginPath();
          ctx.arc(0, 2.1, 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  /**
   * The wake of a boat that comes towards the viewer, its bow `d` metres beyond the bridge: it
   * lies behind it, and so runs up the picture towards the horizon, widening on the water and
   * narrowing to the eye.
   */
  private wake(ctx: Ctx, cam: Camera, p: Passage, d: number, still: number, time: number, alpha: number): void {
    const near = farScale(d);
    const far = farScale(d + WAKE);
    const x = cam.sx(p.pass.x);
    const y0 = cam.sy(still + seaRise(d));
    const y1 = cam.sy(still + seaRise(d + WAKE));
    const w0 = p.spec.beam * 0.46 * near * cam.scale;
    const w1 = (p.spec.beam * 0.5 + WAKE * SPREAD) * far * cam.scale;
    if (y0 - y1 < 1) return;
    const fade = ctx.createLinearGradient(0, y0, 0, y1);
    fade.addColorStop(0, `rgba(255, 255, 255, ${0.5 * alpha})`);
    fade.addColorStop(0.5, `rgba(255, 255, 255, ${0.24 * alpha})`);
    fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x + w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.lineTo(x - w1, y1);
    ctx.closePath();
    ctx.fill();
    // The two arms of the wake, and the foam that slides back between them.
    const arms = ctx.createLinearGradient(0, y0, 0, y1);
    arms.addColorStop(0, `rgba(255, 255, 255, ${0.95 * alpha})`);
    arms.addColorStop(0.6, `rgba(255, 255, 255, ${0.45 * alpha})`);
    arms.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = arms;
    ctx.lineWidth = Math.max(1.2, 0.16 * near * cam.scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x - w1, y1);
    ctx.moveTo(x + w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * alpha})`;
    for (let i = 0; i < 7; i++) {
      const u = (time * 0.11 * (p.speed / 4) + i / 7) % 1;
      const back = d + u * u * WAKE;
      const k = farScale(back);
      const y = cam.sy(still + seaRise(back));
      const half = (p.spec.beam * 0.46 + (back - d) * SPREAD) * k * cam.scale;
      const at = x + Math.sin(i * 5.3) * half * 0.7;
      const len = Math.max(1.5, (0.5 + 0.4 * Math.sin(i * 3.1)) * k * cam.scale);
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.lineWidth = Math.max(1, 0.07 * k * cam.scale);
      ctx.beginPath();
      ctx.moveTo(at - len, y);
      ctx.lineTo(at + len, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The wake of a boat that sails away, its stern `d` metres beyond the bridge: it lies between the boat and the bridge. */
  private trail(ctx: Ctx, cam: Camera, p: Passage, d: number, still: number, time: number, alpha: number): void {
    const far = farScale(d);
    const x = cam.sx(p.pass.x);
    const y0 = cam.sy(still + seaRise(d));
    const y1 = cam.sy(still);
    const w0 = p.spec.beam * 0.46 * far * cam.scale;
    const w1 = (p.spec.beam * 0.5 + Math.min(d, WAKE) * SPREAD) * cam.scale;
    if (y1 - y0 < 1) return;
    const fade = ctx.createLinearGradient(0, y0, 0, y1);
    fade.addColorStop(0, `rgba(255, 255, 255, ${0.5 * alpha})`);
    fade.addColorStop(1, `rgba(255, 255, 255, ${0.12 * alpha})`);
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x + w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.lineTo(x - w1, y1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * alpha})`;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const u = (time * 0.13 * (p.speed / 4) + i / 6) % 1;
      const back = d * (1 - u);
      const k = farScale(back);
      const y = cam.sy(still + seaRise(back));
      const half = (p.spec.beam * 0.46 + (d - back) * SPREAD) * k * cam.scale;
      const at = x + Math.sin(i * 5.3) * half * 0.7;
      const len = Math.max(1.5, 0.6 * k * cam.scale);
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.lineWidth = Math.max(1, 0.07 * k * cam.scale);
      ctx.beginPath();
      ctx.moveTo(at - len, y);
      ctx.lineTo(at + len, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The image of a distant boat on the sea under it: a dark smear, squashed by the low angle it is seen at. */
  private shimmer(ctx: Ctx, cam: Camera, p: Passage, s: Sight): void {
    const k = cam.scale * s.scale;
    const x = cam.sx(s.x);
    const base = cam.sy(this.sliceAt(p, s, 0, this.slice).y);
    ctx.fillStyle = this.night ? `rgba(8, 10, 30, ${0.4 * (1 - s.haze)})` : `rgba(10, 44, 70, ${0.34 * (1 - s.haze)})`;
    ctx.beginPath();
    for (const piece of p.spec.shape) {
      let first = true;
      for (let i = 0; i < piece.length; i += 2) {
        const py = Math.max(0, piece[i + 1]);
        const px = x + piece[i] * k;
        const y = base + py * k * 0.32;
        if (first) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
        first = false;
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  /** The white water a hull throws up where it meets the sea: at the bow of a boat that comes, under the stern of one that goes. */
  private foam(ctx: Ctx, cam: Camera, p: Passage, s: Sight, time: number): void {
    const near = this.sliceAt(p, s, 0, this.slice);
    const k = cam.scale * near.k * s.zoom;
    if (k < 2.2) return;
    const x = cam.sx(s.x);
    const y = cam.sy(near.y) + EYE * (s.zoom - 1) * cam.scale;
    const half = p.spec.shape[0][4] ?? p.spec.beam / 2;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * s.alpha})`;
    if (p.dir === 1) {
      // Two curls thrown aside by the stem, each beating in its own time.
      for (const side of [-1, 1]) {
        const beat = 0.75 + 0.25 * Math.sin(time * 7 + side * 1.3);
        const reach = half * (1.05 + 0.25 * beat) * k;
        const rise = Math.min(0.7, p.speed * 0.13) * beat * k;
        ctx.beginPath();
        ctx.moveTo(x, y + 0.08 * k);
        ctx.quadraticCurveTo(x + side * reach * 0.35, y - rise * 1.7, x + side * reach * 0.62, y - rise * 0.5);
        ctx.quadraticCurveTo(x + side * reach * 0.9, y - rise * 0.9, x + side * reach, y + 0.06 * k);
        ctx.quadraticCurveTo(x + side * reach * 0.5, y + 0.2 * k, x, y + 0.08 * k);
        ctx.fill();
      }
    } else {
      // The wash of its screw, boiling up under the stern.
      for (let i = 0; i < 5; i++) {
        const u = (time * 1.7 + i * 0.2) % 1;
        const r = (0.18 + 0.3 * u) * Math.min(1.6, half * 0.5) * k;
        ctx.globalAlpha = (1 - u) * 0.8 * s.alpha;
        ctx.beginPath();
        ctx.ellipse(x + Math.sin(i * 2.4 + time) * half * 0.35 * k, y + 0.02 * k, r * 1.5, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** What a funnel lets out, carried off by the wind. */
  private smoke(ctx: Ctx, cam: Camera, p: Passage, s: Sight, time: number, wind: number): void {
    const funnel = FUNNEL[p.spec.id];
    if (!funnel || s.layer === 2) return;
    const stern = p.dir === -1;
    const at = this.sliceAt(p, s, stern ? funnel.stern : funnel.bow, this.slice);
    if (cam.scale * at.k < 1.5) return;
    const cos = Math.cos(at.roll);
    const sin = Math.sin(at.roll);
    const fx = s.x + (cos * funnel.x * (stern ? -1 : 1) - sin * funnel.y) * at.k;
    const fy = at.y + (sin * funnel.x + cos * funnel.y) * at.k;
    const drift = Math.max(-2.5, Math.min(2.5, wind * 0.25 + 0.4));
    const tone = this.night ? '190, 180, 210' : '236, 240, 244';
    const size = at.k * (p.spec.id === 'coaster' ? 1.5 : 1);
    for (let i = 0; i < 6; i++) {
      const u = (time * 0.42 + i / 6) % 1;
      ctx.fillStyle = `rgba(${tone}, ${(0.5 * (1 - u) * (1 - s.haze * 0.6)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cam.sx(fx + drift * u * u * 3 * at.k + Math.sin(i * 1.9 + time) * 0.12 * at.k), cam.sy(fy + (0.3 + 3.4 * u) * at.k), (0.22 + 0.85 * u) * size * cam.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ───────────────────────────── In the plane of the bridge ─────────────────────────────

  private trace(ctx: Ctx, cam: Camera, pieces: readonly ArrayLike<number>[]): void {
    ctx.beginPath();
    for (const piece of pieces) {
      for (let i = 0; i < piece.length; i += 2) {
        if (i === 0) ctx.moveTo(cam.sx(piece[i]), cam.sy(piece[i + 1]));
        else ctx.lineTo(cam.sx(piece[i]), cam.sy(piece[i + 1]));
      }
      ctx.closePath();
    }
  }

  /**
   * What the bridge has to let through, drawn over it: for each boat still to come, its outline
   * standing in its lane, with its name and its time; and each boat that is across the line of
   * the bridge, ringed with light for as long as its passage lasts.
   */
  drawPlane(ctx: Ctx, cam: Camera, world: World | null, time: number, clock: number, wind: number, pill: Pill, ui: number): void {
    const { port } = this;
    if (!port.passages.length) return;
    const s = cam.scale;
    const t = world ? world.time : 0;
    // The outlines, lane by lane: one for each kind of boat that uses it.
    port.lanes.forEach((lane) => {
      const seen = new Set<string>();
      let labels = 0;
      let top = -Infinity;
      for (const p of lane.passages) top = Math.max(top, p.bounds.maxY);
      for (const p of lane.passages) {
        const state: BoatState | null = world?.boats?.list[p.index]?.state ?? null;
        // Once a boat is at the bridge it is its own outline; once through, it has no more to say.
        if (world && state !== 'coming') continue;
        const gap = world ? this.liveGap(world, p) : port.gapFor(p);
        const hit = !!gap && gap.gap < 0;
        const left = p.enter - t;
        if (!seen.has(p.pass.type)) {
          seen.add(p.pass.type);
          this.trace(ctx, cam, p.outline);
          ctx.lineJoin = 'round';
          ctx.setLineDash([Math.max(4, s * 0.42), Math.max(3, s * 0.3)]);
          if (!world) {
            // On the plan the outline is a shape of its own: what the bridge must leave free.
            ctx.fillStyle = hit ? 'rgba(255, 90, 79, 0.2)' : 'rgba(255, 255, 255, 0.11)';
            ctx.fill();
            ctx.strokeStyle = INK;
            ctx.lineWidth = Math.max(3, s * 0.11);
            ctx.stroke();
            ctx.strokeStyle = hit ? DANGER : '#ffffff';
            ctx.lineWidth = Math.max(1.5, s * 0.055);
            ctx.stroke();
          } else {
            // In a test it is a mark on the boat's way, and the boat is coming up behind it: a thin line, that goes as the boat grows into it.
            ctx.globalAlpha = (hit ? 0.85 : 0.5) * Math.max(0, Math.min(1, (left - 0.4) / 2.5));
            ctx.strokeStyle = hit ? DANGER : '#ffffff';
            ctx.lineWidth = Math.max(1.2, s * 0.045);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          ctx.setLineDash([]);
        }
        if (hit) this.ring(ctx, cam, gap!.x, gap!.y, clock);
        const when = world ? (left > 0.05 ? `dans ${decimal(left)} s` : 'arrive') : `${decimal(p.enter)} s`;
        const label = `${BOAT_NAMES[p.pass.type]} · ${when}${hit && !world ? ' · touche' : ''}`;
        pill(label, cam.sx(lane.x), cam.sy(top) - (17 + 25 * labels) * ui, hit ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.85)', '#fff', 12);
        labels++;
      }
    });
    // The boats that are across the line of the bridge.
    port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer !== 1) return;
      const wrecked = world?.boats?.list[i]?.state === 'wrecked';
      const pieces = p.spec.shape.map((piece) => new Float64Array(piece.length));
      standOutline(p.spec, sight.x, sight.restY, sight.restRoll, pieces, this.box);
      // A rim of light round what is being tested: white while all is well, red once it has struck.
      // It comes up as the bow arrives and goes down as the stern leaves: nothing appears all at once.
      const beat = 0.5 + 0.5 * Math.sin(clock * 6);
      const edge = wrecked ? 1 : Math.max(0, Math.min(1, (t - p.enter) / 0.3, (p.leave - t) / 0.3));
      this.trace(ctx, cam, pieces);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = wrecked ? `rgba(255, 90, 79, ${0.55 + 0.3 * beat})` : `rgba(255, 255, 255, ${(0.5 + 0.3 * beat) * edge})`;
      ctx.lineWidth = Math.max(4, s * 0.42) + beat * Math.max(2, s * 0.1);
      ctx.stroke();
      this.paint(
        ctx,
        p,
        sight,
        this.lookOf(p, time, wind),
        null,
        (x) => cam.sx(x),
        (y) => cam.sy(y),
        s,
      );
      this.smoke(ctx, cam, p, sight, time, wind);
      if (!wrecked) this.foam(ctx, cam, p, sight, time);
    });
  }

  /** How near the bridge is, right now, to the outline of a boat that is on its way: looked at a few times a second, and only once the boat is near. */
  private liveGap(world: World, p: Passage): { gap: number; x: number; y: number } | null {
    if (p.enter - world.time > 9) return null;
    const known = this.live[p.index];
    if (this.frame - known.frame >= 4) {
      const found = clearance(world, p.outline, p.bounds, 1);
      known.gap = found.gap;
      known.x = found.x;
      known.y = found.y;
      known.frame = this.frame;
    }
    return known;
  }

  /** A ring that beats on a point. */
  private ring(ctx: Ctx, cam: Camera, x: number, y: number, clock: number): void {
    const s = cam.scale;
    const beat = (clock * 0.9) % 1;
    ctx.strokeStyle = `rgba(255, 90, 79, ${0.95 * (1 - beat)})`;
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    ctx.arc(cam.sx(x), cam.sy(y), Math.max(6, (0.3 + 1.1 * beat) * s), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = DANGER;
    ctx.beginPath();
    ctx.arc(cam.sx(x), cam.sy(y), Math.max(2.5, s * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  // ───────────────────────────── On the water, and in front of everything ─────────────────────────────

  /** The image in the water of the boats that are across the line of the bridge. The caller clips the drawing to the water. */
  drawReflections(ctx: Ctx, cam: Camera, mirror: Mirror): void {
    const { port } = this;
    const s = cam.scale;
    const surface = cam.sy(mirror.level);
    const t = mirror.time;
    const wobble = (x: number, depth: number): number => (0.03 + 0.05 * Math.min(depth, 5)) * Math.sin(depth * 2.9 + t * 2.1 + x * 0.6);
    const [r, g, b] = mirror.ink;
    let fade: CanvasGradient | null = null;
    port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer !== 1) return;
      fade ??= (() => {
        const made = ctx.createLinearGradient(0, surface, 0, surface + 9 * s);
        made.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.36)`);
        made.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.15)`);
        made.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        return made;
      })();
      const cos = Math.cos(sight.restRoll);
      const sin = Math.sin(sight.restRoll);
      ctx.beginPath();
      for (const piece of p.spec.shape) {
        // Each piece, edge by edge, in steps short enough to sway with the ripples.
        let first = true;
        const n = piece.length;
        for (let k = 0; k < n; k += 2) {
          const j = (k + 2) % n;
          const steps = Math.max(1, Math.ceil(Math.hypot(piece[j] - piece[k], piece[j + 1] - piece[k + 1]) / 0.9));
          for (let q = 0; q < steps; q++) {
            const px = piece[k] + ((piece[j] - piece[k]) * q) / steps;
            const py = piece[k + 1] + ((piece[j + 1] - piece[k + 1]) * q) / steps;
            const wx = sight.x + cos * px - sin * py;
            const depth = Math.max(0, sight.restY + sin * px + cos * py - mirror.level);
            const x = cam.sx(wx + wobble(wx, depth));
            const y = cam.sy(mirror.level - depth);
            if (first) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            first = false;
          }
        }
        ctx.closePath();
      }
      ctx.fillStyle = fade;
      ctx.fill('nonzero');
    });
  }

  /** The lamps of the boats that are across the line of the bridge, once night has fallen: they fall on the bars near them, and shine in the water. */
  lights(out: Light[]): void {
    if (!this.night) return;
    this.port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer !== 1) return;
      const cos = Math.cos(sight.restRoll);
      const sin = Math.sin(sight.restRoll);
      const at = (x: number, y: number, power: number) => out.push({ x: sight.x + cos * x - sin * y, y: sight.restY + sin * x + cos * y, reach: 5, power });
      const half = (p.spec.shape[1]?.[2] ?? p.spec.beam / 2) * 0.9;
      const deck = p.spec.shape[0][5] ?? 1;
      at(-half, deck + 0.6, 0.5);
      at(half, deck + 0.6, 0.5);
      at(0, Math.min(p.spec.height - 0.4, deck + 4.5), 0.7);
    });
  }

  /**
   * In front of everything: the water ruffled by a boat that is going through, the boats that
   * have come through and are passing the viewer (or those that are about to sail away from him),
   * and the mark where a boat has struck.
   */
  drawFront(ctx: Ctx, cam: Camera, world: World | null, time: number, clock: number, wind: number): void {
    const { port } = this;
    port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (world) this.ripples(ctx, cam, p, world.time);
      if (sight.layer !== 2) return;
      this.blit(ctx, cam, p, sight, this.lookOf(p, time, wind));
      this.foam(ctx, cam, p, sight, time);
    });
    if (this.crash) {
      this.ring(ctx, cam, this.crash.x, this.crash.y, clock);
      this.ring(ctx, cam, this.crash.x, this.crash.y, clock + 0.55);
    }
  }

  /** The water of the site where a boat is going through, and for a moment after: ruffled, in rings that run off to either side. */
  private ripples(ctx: Ctx, cam: Camera, p: Passage, t: number): void {
    const water = this.port.water;
    if (!water || t < p.enter || t > p.leave + RIPPLES) return;
    const s = cam.scale;
    const half = p.spec.beam / 2;
    const fading = t > p.leave ? 1 - (t - p.leave) / RIPPLES : Math.min(1, (t - p.enter) / 0.4);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const u = (t * 0.45 + i / 5) % 1;
      const reach = half + 0.4 + u * (2.2 + half);
      ctx.globalAlpha = 0.75 * (1 - u) * fading;
      ctx.lineWidth = Math.max(1.2, s * (0.11 - 0.05 * u));
      for (const side of [-1, 1]) {
        const x = p.pass.x + side * reach;
        const y = waterSurface(water, x, t) + 0.05;
        const len = 0.35 + 0.5 * u;
        ctx.beginPath();
        ctx.moveTo(cam.sx(x - len), cam.sy(y));
        ctx.quadraticCurveTo(cam.sx(x), cam.sy(y + 0.16 * (1 - u)), cam.sx(x + len), cam.sy(y));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}
