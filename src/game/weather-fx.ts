import type { LevelDef } from '../data/level-types';
import { waterSurface } from '../sim/world';
import type { Camera } from './camera';
import type { Scenery } from './scenery';
import type { Theme } from './themes';
import type { WeatherLook } from './weather-look';

type Ctx = CanvasRenderingContext2D;

/** Something falling or flying: x, y in metres; depth sets its size and speed; phase and tone vary its motion and colour. */
interface Mote {
  x: number;
  y: number;
  depth: number;
  phase: number;
  tone: number;
}

interface Ripple {
  x: number;
  age: number;
}

interface Splash {
  x: number;
  y: number;
  age: number;
}

const RAIN_FALL = 11;
const SNOW_FALL = 1.5;
const RIPPLE_LIFE = 0.7;
/** How far a ring spreads from where the drop fell, m. */
const RIPPLE_REACH = 0.5;
const SPLASH_LIFE = 0.18;

/**
 * Everything the weather puts in the air and on surfaces: rain, snow, what the
 * wind carries, lightning, and the light that goes with them. All of it is
 * driven by the same wind as the physics, so the picture and the forces agree.
 */
export class WeatherFx {
  /** Brightness of the lightning flash right now, 0 to 1. */
  flash = 0;
  /** Called when lightning strikes: how loud the thunder is, and after how long it is heard. */
  onThunder: ((strength: number, delay: number) => void) | null = null;
  /** Segments that rain splashes on (x1, y1, x2, y2 in metres): roads and deck. */
  surfaces: number[] = [];

  private readonly level: LevelDef;
  private readonly theme: Theme;
  private readonly look: WeatherLook;
  private drops: Mote[] = [];
  private flakes: Mote[] = [];
  private debris: Mote[] = [];
  private streaks: Mote[] = [];
  private ripples: Ripple[] = [];
  private splashes: Splash[] = [];
  private rippleDue = 0;
  private splashDue = 0;
  private seed = 987654321;
  private nextStrike = 0;
  private strikeAge = Infinity;
  private bolt: number[] = [];
  private branch: number[] = [];
  private clock = 0;

  constructor(level: LevelDef, theme: Theme, look: WeatherLook) {
    this.level = level;
    this.theme = theme;
    this.look = look;
    this.nextStrike = 2.5 + this.random() * 3;
  }

  private random(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Whether a point lies inside the ground. */
  private inGround(x: number, y: number): boolean {
    for (const poly of this.level.terrain) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if (a.y > y !== b.y > y && x < a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }

  /** Keeps `count` motes scattered over the visible part of the world. */
  private fill(list: Mote[], count: number, cam: Camera): void {
    if (list.length > count) list.length = count;
    const left = cam.wx(0) - 3;
    const wide = cam.wx(cam.width) + 3 - left;
    const bottom = cam.wy(cam.height) - 2;
    const tall = cam.wy(0) + 3 - bottom;
    while (list.length < count) {
      list.push({ x: left + this.random() * wide, y: bottom + this.random() * tall, depth: 0.6 + this.random() * 0.9, phase: this.random() * 6.283, tone: this.random() });
    }
  }

  /** Moves a mote and wraps it around the edges of the view, so the fall never runs dry. */
  private drift(m: Mote, vx: number, vy: number, dt: number, cam: Camera): void {
    m.x += vx * dt;
    m.y += vy * dt;
    const left = cam.wx(0) - 3;
    const right = cam.wx(cam.width) + 3;
    const bottom = cam.wy(cam.height) - 2;
    const top = cam.wy(0) + 3;
    const wide = right - left;
    const tall = top - bottom;
    if (m.x > right) m.x -= wide * Math.ceil((m.x - right) / wide);
    else if (m.x < left) m.x += wide * Math.ceil((left - m.x) / wide);
    if (m.y < bottom) m.y += tall * Math.ceil((bottom - m.y) / tall);
    else if (m.y > top) m.y -= tall * Math.ceil((m.y - top) / tall);
  }

  update(dt: number, simTime: number, wind: number, cam: Camera): void {
    const { look } = this;
    this.clock += dt;

    // Lightning: a strike, its flash, and the thunder that follows.
    if (look.lightning) {
      this.strikeAge += dt;
      if (this.clock >= this.nextStrike) {
        this.strike();
        this.nextStrike = this.clock + 6 + this.random() * 9;
      }
      const a = this.strikeAge;
      this.flash = a < 0.06 ? 1 : a < 0.13 ? 0.2 : a < 0.2 ? 0.7 : Math.max(0, 0.7 * (1 - (a - 0.2) / 0.4));
    }

    const area = (cam.width * cam.height) / 1e6;
    if (look.rain > 0) {
      // Ripples where drops hit the water, splashes where they hit the road and the deck.
      const water = this.level.water;
      if (water) {
        this.rippleDue += dt * look.rain * Math.min(60, (cam.width / cam.scale) * 1.4);
        while (this.rippleDue >= 1) {
          this.rippleDue -= 1;
          const x = cam.wx(this.random() * cam.width);
          // Rings form on open water only, with room to spread: where the bank stands, the drop lands on earth.
          const dry = this.inGround(x - RIPPLE_REACH, water.level) || this.inGround(x, water.level) || this.inGround(x + RIPPLE_REACH, water.level);
          if (this.ripples.length < 90 && !dry) this.ripples.push({ x, age: 0 });
        }
      }
      const s = this.surfaces;
      if (s.length) {
        let total = 0;
        for (let i = 0; i < s.length; i += 4) total += Math.abs(s[i + 2] - s[i]);
        this.splashDue += dt * look.rain * Math.min(70, total * 2.4);
        while (this.splashDue >= 1) {
          this.splashDue -= 1;
          let at = this.random() * total;
          for (let i = 0; i < s.length; i += 4) {
            const len = Math.abs(s[i + 2] - s[i]);
            if (at <= len && len > 0) {
              const t = at / len;
              if (this.splashes.length < 120) this.splashes.push({ x: s[i] + (s[i + 2] - s[i]) * t, y: s[i + 1] + (s[i + 3] - s[i + 1]) * t, age: 0 });
              break;
            }
            at -= len;
          }
        }
      }
    }
    let alive = 0;
    for (const r of this.ripples) {
      r.age += dt;
      if (r.age < RIPPLE_LIFE) this.ripples[alive++] = r;
    }
    this.ripples.length = alive;
    alive = 0;
    for (const p of this.splashes) {
      p.age += dt;
      if (p.age < SPLASH_LIFE) this.splashes[alive++] = p;
    }
    this.splashes.length = alive;

    // What falls, and what the wind carries.
    this.fill(this.drops, Math.round(area * 400 * look.rain), cam);
    this.fill(this.flakes, Math.round(area * 210 * look.snow), cam);
    const speed = Math.abs(wind);
    const dry = look.rain === 0;
    // Leaves fly in any gale; dust and powder snow only where it is not raining.
    const carried = this.theme.debris && speed >= 9 && (dry || this.theme.flora === 'round');
    const grains = this.theme.flora === 'round' ? 1 : 2.2;
    this.fill(this.debris, carried ? Math.round(Math.min(28, speed * 0.9) * grains * Math.sqrt(area)) : 0, cam);
    this.fill(this.streaks, dry && speed >= 7 ? Math.round(Math.min(46, 8 + speed * 1.3) * Math.sqrt(area)) : 0, cam);
    for (const d of this.drops) this.drift(d, wind * (0.75 + 0.25 * d.depth), -RAIN_FALL * (0.55 + 0.45 * d.depth), dt, cam);
    for (const f of this.flakes) this.drift(f, wind * 0.85 + Math.sin(f.phase + this.clock * 1.4) * 0.55, -SNOW_FALL * (0.5 + 0.5 * f.depth), dt, cam);
    for (const l of this.debris) {
      l.phase += dt * (5 + speed * 0.35);
      this.drift(l, wind * (0.5 + 0.45 * l.tone), Math.sin(l.phase * 0.7) * (0.8 + speed * 0.06) - 0.3, dt, cam);
    }
    for (const k of this.streaks) this.drift(k, wind * (0.7 + 0.6 * k.tone), Math.sin(k.x * 0.6 + k.phase) * 0.5, dt, cam);
    void simTime;
  }

  private strike(): void {
    this.strikeAge = 0;
    // The bolt belongs to the sky, not to the world: abscissas are fractions of the width, and
    // heights run from 0, above the screen, to 1, on the horizon where the hills hide its foot.
    const bolt: number[] = [];
    let x = 0.12 + this.random() * 0.76;
    const steps = 11 + Math.floor(this.random() * 4);
    for (let i = 0; i <= steps; i++) {
      bolt.push(x, i / steps);
      x += (this.random() - 0.5) * 0.07;
    }
    this.bolt = bolt;
    const fork = 2 * (2 + Math.floor(this.random() * 4));
    const branch: number[] = [bolt[fork], bolt[fork + 1]];
    let bx = bolt[fork];
    let by = bolt[fork + 1];
    const side = this.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      bx += side * (0.015 + this.random() * 0.03);
      by += 0.05 + this.random() * 0.06;
      branch.push(bx, by);
    }
    this.branch = branch;
    this.onThunder?.(0.6 + this.random() * 0.4, 0.35 + this.random() * 1.3);
  }

  /** The lightning bolt, drawn in the sky before the hills that hide its foot. */
  drawBolt(ctx: Ctx, cam: Camera): void {
    if (!this.look.lightning || this.strikeAge > 0.24) return;
    const w = cam.width;
    const h = cam.height;
    const alpha = Math.min(1, this.flash + 0.25);
    // It comes down to the level of the road, which the hills and the banks always cover.
    const top = -0.02 * h;
    const foot = Math.max(0.3 * h, Math.min(h, cam.sy(0))) - top;
    const trace = (pts: number[]) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (i === 0) ctx.moveTo(pts[i] * w, top + pts[i + 1] * foot);
        else ctx.lineTo(pts[i] * w, top + pts[i + 1] * foot);
      }
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [width, color] of [
      [14, `rgba(190, 205, 255, ${0.22 * alpha})`],
      [6, `rgba(220, 230, 255, ${0.5 * alpha})`],
      [2.4, `rgba(255, 255, 255, ${alpha})`],
    ] as [number, string][]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      trace(this.bolt);
      ctx.lineWidth = width * 0.55;
      trace(this.branch);
    }
  }

  /** Rings on the water and tiny crowns on the road where raindrops land. */
  drawSplashes(ctx: Ctx, cam: Camera, simTime: number): void {
    const water = this.level.water;
    const s = cam.scale;
    if (water && this.ripples.length) {
      ctx.lineWidth = Math.max(1, s * 0.03);
      for (const r of this.ripples) {
        const t = r.age / RIPPLE_LIFE;
        const radius = (0.06 + (RIPPLE_REACH - 0.08) * t) * s;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * (1 - t)})`;
        ctx.beginPath();
        ctx.ellipse(cam.sx(r.x), cam.sy(waterSurface(water, r.x, simTime)), radius, radius * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (this.splashes.length) {
      ctx.strokeStyle = 'rgba(235, 244, 255, 0.75)';
      ctx.lineWidth = Math.max(1, s * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const p of this.splashes) {
        const t = p.age / SPLASH_LIFE;
        const x = cam.sx(p.x);
        const y = cam.sy(p.y);
        const reach = (0.05 + 0.13 * t) * s;
        ctx.moveTo(x - reach * 0.35, y - reach * 0.3);
        ctx.lineTo(x - reach, y - reach * 0.9);
        ctx.moveTo(x + reach * 0.35, y - reach * 0.3);
        ctx.lineTo(x + reach, y - reach * 0.9);
      }
      ctx.stroke();
    }
  }

  /**
   * The light of the weather: the whole picture is dimmed and cooled, except
   * during a lightning flash, which lights everything up for an instant.
   */
  drawLight(ctx: Ctx, cam: Camera): void {
    const grade = this.look.grade;
    if (grade) {
      const lift = this.flash * 0.85;
      const r = Math.round(grade[0] + (255 - grade[0]) * lift);
      const g = Math.round(grade[1] + (255 - grade[1]) * lift);
      const b = Math.round(grade[2] + (255 - grade[2]) * lift);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, cam.width, cam.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.flash > 0.02) {
      ctx.fillStyle = `rgba(226, 236, 255, ${0.3 * this.flash})`;
      ctx.fillRect(0, 0, cam.width, cam.height);
    }
  }

  /** Rain, snow, leaves and wind streaks, in the open air only. */
  drawAir(ctx: Ctx, cam: Camera, scenery: Scenery, wind: number): void {
    const s = cam.scale;
    const { look } = this;
    if (!this.drops.length && !this.flakes.length && !this.debris.length && !this.streaks.length) return;
    ctx.save();
    scenery.clipToAir(ctx, cam);
    ctx.lineCap = 'round';

    if (this.drops.length) {
      // A streak is the path of a drop during a short exposure.
      const exposure = 0.026 + 0.012 * look.rain;
      for (let band = 0; band < 3; band++) {
        const lo = 0.6 + band * 0.3;
        ctx.strokeStyle = `rgba(214, 228, 246, ${0.2 + band * 0.14})`;
        ctx.lineWidth = Math.max(1, (0.8 + band * 0.45) * Math.min(1.6, s / 30));
        ctx.beginPath();
        for (const d of this.drops) {
          if (d.depth < lo || d.depth >= lo + 0.3) continue;
          const vx = wind * (0.75 + 0.25 * d.depth);
          const vy = RAIN_FALL * (0.55 + 0.45 * d.depth);
          const x = cam.sx(d.x);
          const y = cam.sy(d.y);
          ctx.moveTo(x, y);
          ctx.lineTo(x - vx * exposure * s, y - vy * exposure * s);
        }
        ctx.stroke();
      }
    }

    if (this.flakes.length) {
      // A flake is white on a dark cliff but grey against a bright sky: the soft rim
      // drawn first keeps it visible on both.
      for (const [grow, color] of [
        [Math.max(1, s * 0.022), 'rgba(96, 116, 150, 0.3)'],
        [0, 'rgba(255, 255, 255, 0.95)'],
      ] as [number, string][]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const f of this.flakes) {
          const r = Math.max(1, (0.035 + 0.03 * f.depth) * s) + grow;
          const x = cam.sx(f.x);
          const y = cam.sy(f.y);
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    if (this.streaks.length) {
      const speed = Math.abs(wind);
      const dir = wind >= 0 ? 1 : -1;
      ctx.lineWidth = Math.max(1, s * 0.04);
      for (const k of this.streaks) {
        const len = Math.min(2.8, 0.2 + 0.055 * speed * (0.7 + 0.6 * k.tone)) * s;
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.5, 0.1 + speed * 0.012) * (0.45 + 0.55 * k.tone)})`;
        const x = cam.sx(k.x);
        const y = cam.sy(k.y);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - dir * len * 0.5, y + Math.sin(k.phase) * len * 0.06, x - dir * len, y);
        ctx.stroke();
      }
    }

    const colors = this.theme.debris;
    if (this.debris.length && colors) {
      if (this.theme.flora === 'round') {
        // Leaves, tumbling as they fly.
        for (const l of this.debris) {
          const size = Math.max(2, (0.06 + 0.05 * l.depth) * s);
          ctx.fillStyle = colors[Math.floor(l.tone * colors.length) % colors.length];
          ctx.save();
          ctx.translate(cam.sx(l.x), cam.sy(l.y));
          ctx.rotate(l.phase);
          ctx.beginPath();
          ctx.ellipse(0, 0, size, size * 0.45 * Math.abs(Math.cos(l.phase * 0.6)) + size * 0.12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Dust or powder snow: fine grains, each stretched a little by its speed.
        ctx.strokeStyle = colors[0];
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = Math.max(1.5, s * 0.05);
        const dir = wind >= 0 ? 1 : -1;
        ctx.beginPath();
        for (const l of this.debris) {
          const x = cam.sx(l.x);
          const y = cam.sy(l.y);
          ctx.moveTo(x, y);
          ctx.lineTo(x - dir * (0.05 + 0.08 * l.tone) * s, y + Math.sin(l.phase) * 0.02 * s);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
}
