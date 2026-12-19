import { sfx } from '../audio/sfx';
import { haptic } from '../native';
import { clearance, ride, standOutline, type BoatState } from '../sim/boats';
import type { SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import type { Camera } from './camera';
import { BOAT_NAMES, FUNNEL, paintBoat, type BoatLook } from './draw-boats';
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
 * horizon a little above the water, and a boat on it is smaller and higher the further off it is,
 * straight behind its lane. It is drawn behind the banks and the bridge while it is beyond them,
 * full size in the plane of the bridge while it goes through (that is the outline the engine
 * tests), and, once through, larger and fainter in front of everything as it passes the viewer.
 * A boat that sails away does the same backwards.
 */

/** Height of the viewer's eye above the water, m: the sea beyond the bridge rises that much on the picture, up to the horizon. */
export const EYE = 2.8;
/** Distance from the viewer's eye to the line of the bridge, m. */
export const FOCAL = 20;
/** Seconds a boat takes to leave the picture once its stern has passed the bridge, or to come into it. */
const FADE = 1.6;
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

/** Where a boat is drawn, and how. */
interface Sight {
  /** 0: beyond the bridge; 1: in its plane; 2: on the viewer's side of it; -1: out of the picture. */
  layer: -1 | 0 | 1 | 2;
  /** Metres beyond the bridge (layer 0). */
  d: number;
  scale: number;
  alpha: number;
  x: number;
  y: number;
  roll: number;
  /** How much of the horizon's colour lies over it, 0 to 1. */
  haze: number;
}

let layer: HTMLCanvasElement | null = null;

export class PortView {
  private readonly port: Port;
  private readonly effects: Effects;
  private readonly night: boolean;
  private readonly haze: string;
  private readonly sights: Sight[];
  private readonly rest = { y: 0, roll: 0 };
  /** Where a boat has run into the bridge in the test under way. */
  private crash: { x: number; y: number; boat: number; at: number } | null = null;
  /** How far the boat that has struck has heeled over, radians. */
  private heel = 0;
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
    this.sights = port.passages.map(() => ({ layer: -1, d: 0, scale: 1, alpha: 1, x: 0, y: 0, roll: 0, haze: 0 }));
    this.live = port.passages.map(() => ({ gap: 1, x: 0, y: 0, frame: -99 }));
  }

  // ───────────────────────────── During a test ─────────────────────────────

  begin(): void {
    this.crash = null;
    this.heel = 0;
    this.horned = this.port.passages.map(() => false);
  }

  /** Something has happened to the moving parts or to a boat: it is heard and seen. True for what is worth a moment of slow motion. */
  event(e: SimEvent, world: World, clock: number): boolean {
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
      this.crash = { x: e.x, y: e.y, boat: e.boat, at: clock };
      this.effects.breakAt(e.x, e.y, e.member >= 0 ? 'wood' : 'steel');
      const water = this.port.water;
      const boat = world.boats?.list[e.boat];
      if (water && boat) this.effects.splash(boat.x, boat.y, 2.5);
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
    if (this.crash) this.heel += (0.1 - this.heel) * Math.min(1, lived * 3);
  }

  end(): void {
    sfx.setPump(0);
    this.crash = null;
  }

  // ───────────────────────────── Where each boat is ─────────────────────────────

  /** Where every boat is drawn at an instant of the test (0 on the plan). */
  private place(world: World | null, time: number): void {
    const { port } = this;
    const t = world ? world.time : 0;
    const water = port.water;
    const still = water?.level ?? 0;
    port.passages.forEach((p, i) => {
      const s = this.sights[i];
      const state: BoatState | null = world?.boats?.list[i]?.state ?? null;
      if (water) ride(water, p.pass.x, p.spec.beam, t, this.rest);
      else {
        this.rest.y = still;
        this.rest.roll = 0;
      }
      s.x = p.pass.x;
      s.d = 0;
      s.haze = 0;
      const run = state === 'wrecked' ? world!.boats!.list[i].run : p.speed * (t - p.enter);
      const ahead = run < 0 ? -run : 0;
      const past = run > p.spec.length ? run - p.spec.length : 0;
      if (state === 'wrecked' || (ahead === 0 && past === 0)) {
        s.layer = 1;
        s.scale = 1;
        s.alpha = 1;
        s.y = this.rest.y;
        s.roll = this.rest.roll + (state === 'wrecked' ? this.heel * (this.crash && this.crash.x < p.pass.x ? 1 : -1) : 0);
        return;
      }
      // Beyond the bridge: before it for a boat that comes towards the viewer, after it for one that sails away.
      const beyond = p.dir === 1 ? ahead : past;
      if (beyond > 0) {
        const k = farScale(beyond);
        s.layer = 0;
        s.d = beyond;
        s.scale = k;
        s.alpha = 1;
        // Far off it rides a swell of its own; as it nears the bridge, the water of the site.
        s.y = still + seaRise(beyond) + k * (this.rest.y - still) + (1 - k) * 0.07 * Math.sin(time * 1.1 + i * 2.3);
        s.roll = k * this.rest.roll + (1 - k) * 0.025 * Math.sin(time * 0.8 + i * 1.7);
        s.haze = 0.5 * (1 - k);
        return;
      }
      const u = (p.dir === 1 ? past : ahead) / p.speed / FADE;
      if (u >= 1) {
        s.layer = -1;
        return;
      }
      s.layer = 2;
      s.scale = 1 + 0.5 * u * (0.4 + 0.6 * u);
      s.alpha = 1 - u * u;
      s.y = this.rest.y - EYE * (s.scale - 1) * 0.7;
      s.roll = this.rest.roll;
    });
  }

  private lookOf(p: Passage, time: number, wind: number): BoatLook {
    return { stern: p.dir === -1, time, night: this.night, wind };
  }

  /** Paints a boat through a layer of its own: cut at its waterline, veiled by the distance, and as faint as it has to be. */
  private blit(ctx: Ctx, cam: Camera, p: Passage, s: Sight, look: BoatLook): void {
    const k = cam.scale * s.scale;
    const half = this.port.lanes[p.lane].half + 2.2;
    const top = p.spec.height + 1.4;
    const w = 2 * half * k;
    const h = top * k;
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
    // Metres, y upwards, from where the waterline crosses the centreline: the foot of the layer is the water.
    lc.setTransform(density * k, 0, 0, -density * k, (pw / 2) | 0, ph);
    lc.rotate(s.roll);
    paintBoat(lc, p.spec.id, look);
    lc.setTransform(1, 0, 0, 1, 0, 0);
    if (s.haze > 0.01) {
      lc.globalCompositeOperation = 'source-atop';
      lc.globalAlpha = s.haze;
      lc.fillStyle = this.haze;
      lc.fillRect(0, 0, pw, ph);
      lc.globalAlpha = 1;
      lc.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = s.alpha;
    ctx.drawImage(canvas, 0, 0, pw, ph, cam.sx(s.x) - w / 2, cam.sy(s.y) - h, w, h);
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
            const base = cam.sy(s.y);
            if (p.dir === 1) this.wake(ctx, cam, p, s.d, still, time, 1);
            else this.trail(ctx, cam, p, s.d, still, time, 1);
            this.shimmer(ctx, cam, p, s, base);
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
    fade.addColorStop(0, `rgba(255, 255, 255, ${0.34 * alpha})`);
    fade.addColorStop(0.55, `rgba(255, 255, 255, ${0.13 * alpha})`);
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
    ctx.strokeStyle = fade;
    ctx.lineWidth = Math.max(1, 0.1 * near * cam.scale);
    ctx.beginPath();
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x - w1, y1);
    ctx.moveTo(x + w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * alpha})`;
    ctx.lineCap = 'round';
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
    fade.addColorStop(0, `rgba(255, 255, 255, ${0.34 * alpha})`);
    fade.addColorStop(1, `rgba(255, 255, 255, ${0.08 * alpha})`);
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x + w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.lineTo(x - w1, y1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * alpha})`;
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
  private shimmer(ctx: Ctx, cam: Camera, p: Passage, s: Sight, base: number): void {
    const k = cam.scale * s.scale;
    const x = cam.sx(s.x);
    ctx.fillStyle = this.night ? `rgba(8, 10, 30, ${0.22 * (1 - s.haze)})` : `rgba(14, 50, 74, ${0.2 * (1 - s.haze)})`;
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
    const k = cam.scale * s.scale;
    if (k < 2.2) return;
    const x = cam.sx(s.x);
    const y = cam.sy(s.y);
    const half = p.spec.shape[0][4] ?? p.spec.beam / 2;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * s.alpha})`;
    if (p.dir === 1) {
      // Two curls thrown aside by the stem, each beating in its own time.
      for (const side of [-1, 1]) {
        const beat = 0.75 + 0.25 * Math.sin(time * 7 + side * 1.3);
        const reach = half * (0.95 + 0.22 * beat) * k;
        const rise = Math.min(0.55, p.speed * 0.1) * beat * k;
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
    if (!funnel) return;
    const k = cam.scale * s.scale;
    if (k < 1.5) return;
    const cos = Math.cos(s.roll);
    const sin = Math.sin(s.roll);
    const fx = s.x + (cos * funnel[0] * (p.dir === -1 ? -1 : 1) - sin * funnel[1]) * s.scale;
    const fy = s.y + (sin * funnel[0] + cos * funnel[1]) * s.scale;
    const drift = Math.max(-2.5, Math.min(2.5, wind * 0.25 + 0.4));
    const tone = this.night ? '190, 180, 210' : '236, 240, 244';
    for (let i = 0; i < 6; i++) {
      const u = (time * 0.42 + i / 6) % 1;
      const r = (0.22 + 0.85 * u) * s.scale * (p.spec.id === 'coaster' ? 1.5 : 1);
      ctx.fillStyle = `rgba(${tone}, ${(0.5 * (1 - u) * s.alpha * (1 - s.haze * 0.6)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(cam.sx(fx + drift * u * u * 3 * s.scale + Math.sin(i * 1.9 + time) * 0.12 * s.scale), cam.sy(fy + (0.3 + 3.4 * u) * s.scale), r * cam.scale, 0, Math.PI * 2);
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
   * standing in its lane, with its name and its time; and each boat that is going through, full
   * size, ringed with light for as long as its passage lasts.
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
        const sight = this.sights[p.index];
        const state: BoatState | null = world?.boats?.list[p.index]?.state ?? null;
        // Once a boat is at the bridge it is its own outline; once through, it has no more to say.
        const waiting = world ? state === 'coming' : true;
        if (!waiting) continue;
        const gap = world ? this.liveGap(world, p) : port.gapFor(p);
        const hit = !!gap && gap.gap < 0;
        if (!seen.has(p.pass.type)) {
          seen.add(p.pass.type);
          this.trace(ctx, cam, p.outline);
          ctx.fillStyle = hit ? 'rgba(255, 90, 79, 0.2)' : 'rgba(255, 255, 255, 0.11)';
          ctx.fill();
          ctx.lineJoin = 'round';
          ctx.setLineDash([Math.max(4, s * 0.42), Math.max(3, s * 0.3)]);
          ctx.strokeStyle = INK;
          ctx.lineWidth = Math.max(3, s * 0.11);
          ctx.stroke();
          ctx.strokeStyle = hit ? DANGER : '#ffffff';
          ctx.lineWidth = Math.max(1.5, s * 0.055);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (hit) this.ring(ctx, cam, gap!.x, gap!.y, clock);
        const left = p.enter - t;
        const when = world ? (left > 0.05 ? `dans ${decimal(left)} s` : 'arrive') : `${decimal(p.enter)} s`;
        const label = `${BOAT_NAMES[p.pass.type]} · ${when}${hit && !world ? ' · touche' : ''}`;
        pill(label, cam.sx(lane.x), cam.sy(top) - (17 + 25 * labels) * ui, hit ? 'rgba(220, 50, 40, 0.95)' : 'rgba(22, 28, 40, 0.85)', '#fff', 12);
        labels++;
        void sight;
      }
    });
    // The boats that are at the bridge.
    port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer !== 1) return;
      const wrecked = world?.boats?.list[i]?.state === 'wrecked';
      const pieces = p.spec.shape.map((piece) => new Float64Array(piece.length));
      standOutline(p.spec, sight.x, sight.y, sight.roll, pieces, this.box);
      // A rim of light round what is being tested: white while all is well, red once it has struck.
      const beat = 0.5 + 0.5 * Math.sin(clock * 6);
      this.trace(ctx, cam, pieces);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = wrecked ? `rgba(255, 90, 79, ${0.55 + 0.3 * beat})` : `rgba(255, 255, 255, ${0.5 + 0.3 * beat})`;
      ctx.lineWidth = Math.max(5, s * 0.5) + beat * Math.max(2, s * 0.12);
      ctx.stroke();
      ctx.save();
      ctx.translate(cam.sx(sight.x), cam.sy(sight.y));
      ctx.rotate(-sight.roll);
      ctx.scale(s, -s);
      paintBoat(ctx, p.spec.id, this.lookOf(p, time, wind));
      ctx.restore();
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

  /** The image in the water of the boats that are at the bridge. The caller clips the drawing to the water. */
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
      const cos = Math.cos(sight.roll);
      const sin = Math.sin(sight.roll);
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
            const depth = Math.max(0, sight.y + sin * px + cos * py - mirror.level);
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

  /** The lamps of the boats that are at the bridge, once night has fallen: they fall on the bars near them, and shine in the water. */
  lights(out: Light[]): void {
    if (!this.night) return;
    this.port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer !== 1) return;
      const cos = Math.cos(sight.roll);
      const sin = Math.sin(sight.roll);
      const at = (x: number, y: number, power: number) => out.push({ x: sight.x + cos * x - sin * y, y: sight.y + sin * x + cos * y, reach: 5, power });
      const half = (p.spec.shape[1]?.[2] ?? p.spec.beam / 2) * 0.9;
      const deck = p.spec.shape[0][5] ?? 1;
      at(-half, deck + 0.6, 0.5);
      at(half, deck + 0.6, 0.5);
      at(0, Math.min(p.spec.height - 0.4, deck + 4.5), 0.7);
    });
  }

  /**
   * In front of everything: the boats that have come through and are passing the viewer (or those
   * that are about to sail away from him), the gauge of a passage under way, and the mark where a
   * boat has struck.
   */
  drawFront(ctx: Ctx, cam: Camera, world: World | null, time: number, clock: number, wind: number, ui: number): void {
    const { port } = this;
    port.passages.forEach((p, i) => {
      const sight = this.sights[i];
      if (sight.layer === 2) {
        this.blit(ctx, cam, p, sight, this.lookOf(p, time, wind));
        this.foam(ctx, cam, p, sight, time);
      }
      if (sight.layer !== 1 || !world) return;
      const boat = world.boats?.list[i];
      if (!boat || boat.state === 'wrecked') return;
      this.gauge(ctx, cam.sx(sight.x), cam.sy(sight.y + p.spec.height) - 20 * ui, Math.max(0, Math.min(1, boat.run / p.spec.length)), ui, p.dir);
    });
    if (this.crash) {
      this.ring(ctx, cam, this.crash.x, this.crash.y, clock);
      this.ring(ctx, cam, this.crash.x, this.crash.y, clock + 0.55);
    }
  }

  /**
   * How far a boat has got through the line of the bridge: a hull seen from above that slides
   * across a bar, bow first. The part that is through is lit.
   */
  private gauge(ctx: Ctx, x: number, y: number, done: number, ui: number, dir: 1 | -1): void {
    const w = 78 * ui;
    const h = 22 * ui;
    const left = Math.min(ctx.canvas.clientWidth - w - 6, Math.max(6, x - w / 2));
    ctx.fillStyle = 'rgba(22, 28, 40, 0.88)';
    ctx.beginPath();
    ctx.arc(left + h / 2, y, h / 2, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.arc(left + w - h / 2, y, h / 2, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    // The hull, its bow to the right: it starts with its bow on the bar and ends with its stern on it.
    const long = 30 * ui;
    const mid = left + w / 2;
    const bow = mid + done * long;
    const beam = 4.2 * ui;
    const hull = () => {
      ctx.beginPath();
      ctx.moveTo(bow, y);
      ctx.quadraticCurveTo(bow - long * 0.3, y - beam, bow - long * 0.62, y - beam);
      ctx.lineTo(bow - long, y - beam * 0.8);
      ctx.lineTo(bow - long, y + beam * 0.8);
      ctx.lineTo(bow - long * 0.62, y + beam);
      ctx.quadraticCurveTo(bow - long * 0.3, y + beam, bow, y);
      ctx.closePath();
    };
    hull();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(mid, y - h, w, 2 * h);
    ctx.clip();
    hull();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    ctx.restore();
    // The bar: the line of the bridge.
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5 * ui;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mid, y - h * 0.34);
    ctx.lineTo(mid, y + h * 0.34);
    ctx.stroke();
    void dir;
  }
}
