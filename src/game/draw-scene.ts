import type { LevelDef } from '../data/level-types';
import { signedArea } from '../sim/terrain';
import { waterSurface } from '../sim/world';
import type { Camera } from './camera';
import type { Theme } from './themes';

/** Small deterministic generator, so that every level always gets the same scenery. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Blend of two #rrggbb colours. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface Cloud {
  x: number;
  y: number;
  size: number;
  speed: number;
  puffs: number[];
}

/** Everything about a level's scenery that is computed once. */
export class Scenery {
  readonly theme: Theme;
  private readonly level: LevelDef;
  private readonly hillPhase: number[][] = [];
  private readonly clouds: Cloud[] = [];
  private readonly stars: number[] = [];
  /** Edges of the terrain that vehicles drive on, drawn as tarmac. */
  private readonly roadEdges: number[] = [];
  private readonly topEdges: number[][] = [];
  /** Height of the lower bank: below it, the far side of the gorge closes the view. */
  private readonly rim: number;

  constructor(level: LevelDef, theme: Theme) {
    this.level = level;
    this.theme = theme;
    const rnd = seeded(hashString(level.id));
    for (let layer = 0; layer < theme.hills.length; layer++) {
      this.hillPhase.push([rnd() * 10, rnd() * 10, rnd() * 10, rnd() * 10]);
    }
    for (let i = 0; i < 6; i++) {
      const puffs: number[] = [];
      const count = 3 + Math.floor(rnd() * 3);
      for (let p = 0; p < count; p++) puffs.push((p - (count - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.16, 0.34 + rnd() * 0.26);
      this.clouds.push({ x: rnd(), y: 0.05 + rnd() * 0.3, size: 26 + rnd() * 34, speed: 0.5 + rnd() * 0.8, puffs });
    }
    if (theme.stars) for (let i = 0; i < 90; i++) this.stars.push(rnd(), rnd() * 0.7, 0.4 + rnd() * 1.2);

    const drive: number[] = [];
    for (const v of level.vehicles) drive.push(v.x, v.goalX);
    const heights: number[] = [];
    for (const x of [level.view.minX - 1, level.view.maxX + 1]) {
      let best = -Infinity;
      for (const poly of level.terrain) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
          best = Math.max(best, a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y));
        }
      }
      if (isFinite(best)) heights.push(best);
    }
    this.rim = heights.length ? Math.min(...heights) : 0;
    level.terrain.forEach((source, pi) => {
      // Walk every polygon clockwise, so that upward-facing edges run left to right.
      const poly = signedArea(source) > 0 ? source.slice().reverse() : source;
      const tops: number[] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (b.x - a.x <= 0.01) continue;
        if (Math.abs(b.y - a.y) > (b.x - a.x) * 1.2) continue;
        // Nothing grows on a river bed.
        if (level.water && Math.max(a.y, b.y) < level.water.level + 0.3) continue;
        const road = drive.some((x) => x >= a.x && x <= b.x) && Math.abs(b.y - a.y) < 0.6 * (b.x - a.x);
        if (road) this.roadEdges.push(a.x, a.y, b.x, b.y);
        // …nor at the bottom of a gorge.
        if (Math.max(a.y, b.y) < this.rim - 4.5) continue;
        tops.push(a.x, a.y, b.x, b.y);
      }
      this.topEdges[pi] = tops;
    });
  }

  drawSky(ctx: CanvasRenderingContext2D, cam: Camera, time: number, windSpeed: number): void {
    const { theme } = this;
    const w = cam.width;
    const h = cam.height;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.75, theme.skyBottom);
    sky.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    if (theme.stars) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < this.stars.length; i += 3) {
        const twinkle = 0.6 + 0.4 * Math.sin(time * 1.3 + i);
        ctx.globalAlpha = twinkle * (1 - this.stars[i + 1]);
        ctx.fillRect(this.stars[i] * w, this.stars[i + 1] * h, this.stars[i + 2], this.stars[i + 2]);
      }
      ctx.globalAlpha = 1;
    }

    const sunX = theme.sunX * w - cam.cx * cam.scale * 0.02;
    const sunY = theme.sunY * h + cam.cy * cam.scale * 0.02;
    const sunR = Math.max(20, Math.min(w, h) * 0.045);
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.6, sunX, sunY, sunR * 4.5);
    glow.addColorStop(0, theme.sunGlow);
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - sunR * 5, sunY - sunR * 5, sunR * 10, sunR * 10);
    ctx.fillStyle = theme.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Clouds drift with the wind.
    const drift = windSpeed === 0 ? 4 : windSpeed * 2.2;
    ctx.fillStyle = theme.cloud;
    for (const c of this.clouds) {
      const span = w + 400;
      let x = (c.x * span + time * drift * c.speed - cam.cx * cam.scale * 0.06) % span;
      if (x < 0) x += span;
      x -= 200;
      const y = c.y * h + cam.cy * cam.scale * 0.05;
      ctx.beginPath();
      for (let p = 0; p < c.puffs.length; p += 3) {
        const r = c.puffs[p + 2] * c.size;
        ctx.moveTo(x + c.puffs[p] * c.size + r, y + c.puffs[p + 1] * c.size);
        ctx.arc(x + c.puffs[p] * c.size, y + c.puffs[p + 1] * c.size, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Layered silhouettes with parallax.
    const horizon = cam.sy(-1.5);
    const layers = theme.hills.length;
    for (let layer = 0; layer < layers; layer++) {
      const depth = (layer + 1) / layers;
      const parallax = 0.05 + 0.13 * depth;
      const base = h * (0.5 + 0.1 * depth) + (horizon - h * 0.55) * (0.25 + 0.3 * depth);
      const amp = h * (0.17 - 0.035 * layer) * (0.6 + theme.hillPeaks);
      const ph = this.hillPhase[layer];
      const shift = cam.cx * cam.scale * parallax;
      const freq = (1.3 + layer * 0.9) / Math.max(600, w);
      ctx.fillStyle = theme.hills[layer];
      ctx.beginPath();
      ctx.moveTo(0, h);
      const step = 14;
      let peakX = 0;
      let peakY = h;
      const peaks: number[] = [];
      let rising = false;
      let prevY = h;
      for (let x = 0; x <= w + step; x += step) {
        const u = (x + shift) * freq;
        let n = Math.sin(u * 6.1 + ph[0]) * 0.5 + Math.sin(u * 13.7 + ph[1]) * 0.28 + Math.sin(u * 29.3 + ph[2]) * 0.13;
        if (theme.hillPeaks > 0.4) n = 1 - Math.abs(n) * 1.9 + Math.sin(u * 57 + ph[3]) * 0.05;
        const y = base - amp * (0.5 + 0.5 * n);
        ctx.lineTo(x, y);
        if (theme.snow) {
          if (y < prevY) {
            rising = true;
            peakX = x;
            peakY = y;
          } else if (rising) {
            rising = false;
            peaks.push(peakX, peakY);
          }
          prevY = y;
        }
      }
      ctx.lineTo(w + step, h);
      ctx.closePath();
      ctx.fill();
      if (theme.snow && layer < 2) {
        ctx.fillStyle = theme.snow;
        ctx.globalAlpha = 0.85 - layer * 0.25;
        for (let p = 0; p < peaks.length; p += 2) {
          if (peaks[p + 1] > base - amp * 0.62) continue;
          const s = amp * 0.16;
          ctx.beginPath();
          ctx.moveTo(peaks[p], peaks[p + 1] - 1);
          ctx.lineTo(peaks[p] + s * 0.9, peaks[p + 1] + s);
          ctx.lineTo(peaks[p] + s * 0.3, peaks[p + 1] + s * 0.7);
          ctx.lineTo(peaks[p] - s * 0.1, peaks[p + 1] + s * 1.1);
          ctx.lineTo(peaks[p] - s * 0.8, peaks[p + 1] + s * 0.9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    // Haze between the far scenery and the playing field.
    const haze = ctx.createLinearGradient(0, h * 0.45, 0, h);
    haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
    haze.addColorStop(1, theme.stars ? 'rgba(20, 16, 50, 0.35)' : 'rgba(255, 255, 255, 0.28)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);
  }

  /** The far side of the gorge, seen through the gap the bridge has to cross. */
  drawGorge(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const { theme } = this;
    const top = cam.sy(this.rim - 0.15);
    if (top > cam.height) return;
    const fill = ctx.createLinearGradient(0, top, 0, top + cam.scale * 14);
    fill.addColorStop(0, mixHex(theme.soilBottom, theme.skyBottom, 0.42));
    fill.addColorStop(0.5, mixHex(theme.soilBottom, theme.skyBottom, 0.16));
    fill.addColorStop(1, mixHex(theme.soilBottom, '#000000', 0.25));
    ctx.fillStyle = fill;
    ctx.fillRect(0, top, cam.width, cam.height - top);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.07)';
    ctx.lineWidth = Math.max(1, cam.scale * 0.08);
    ctx.beginPath();
    const left = Math.floor(cam.wx(0) / 4) * 4 - 4;
    const right = cam.wx(cam.width) + 4;
    const bottom = cam.wy(cam.height);
    for (let y = this.rim - 2.2; y > bottom; y -= 2.6) {
      for (let x = left; x <= right; x += 4) {
        const yy = y + Math.sin(x * 0.21 + y) * 0.5;
        if (x === left) ctx.moveTo(cam.sx(x), cam.sy(yy));
        else ctx.lineTo(cam.sx(x), cam.sy(yy));
      }
    }
    ctx.stroke();
  }

  /** Decorative cliffs standing behind the road: they carry anchors but vehicles pass in front. */
  drawBackdrop(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const polys = this.level.backdrop;
    if (!polys) return;
    const { theme } = this;
    for (const poly of polys) {
      ctx.beginPath();
      poly.forEach((p, i) => (i === 0 ? ctx.moveTo(cam.sx(p.x), cam.sy(p.y)) : ctx.lineTo(cam.sx(p.x), cam.sy(p.y))));
      ctx.closePath();
      ctx.fillStyle = theme.backdrop;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, cam.scale * 0.08);
      ctx.strokeStyle = theme.backdropEdge;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  drawTerrain(ctx: CanvasRenderingContext2D, cam: Camera): void {
    const { theme, level } = this;
    const s = cam.scale;
    level.terrain.forEach((poly, pi) => {
      let top = -Infinity;
      for (const p of poly) top = Math.max(top, p.y);
      ctx.save();
      ctx.beginPath();
      poly.forEach((p, i) => (i === 0 ? ctx.moveTo(cam.sx(p.x), cam.sy(p.y)) : ctx.lineTo(cam.sx(p.x), cam.sy(p.y))));
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, cam.sy(top), 0, cam.sy(top - 16));
      fill.addColorStop(0, theme.soilTop);
      fill.addColorStop(1, theme.soilBottom);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.clip();

      // Rock strata.
      ctx.strokeStyle = theme.strata;
      ctx.lineWidth = Math.max(1, s * 0.07);
      ctx.beginPath();
      const left = cam.wx(0) - 2;
      const right = cam.wx(cam.width) + 2;
      const bottom = cam.wy(cam.height) - 2;
      for (let y = top - 1.3; y > bottom; y -= 1.7) {
        let started = false;
        for (let x = Math.floor(left / 3) * 3; x <= right + 3; x += 3) {
          const yy = y + Math.sin(x * 0.37 + y * 1.7) * 0.22;
          if (!started) {
            ctx.moveTo(cam.sx(x), cam.sy(yy));
            started = true;
          } else ctx.lineTo(cam.sx(x), cam.sy(yy));
        }
      }
      ctx.stroke();

      // Turf: a band hugging every upward-facing edge.
      const tops = this.topEdges[pi];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.turfDark;
      ctx.lineWidth = s * 0.95;
      ctx.beginPath();
      for (let i = 0; i < tops.length; i += 4) {
        ctx.moveTo(cam.sx(tops[i]), cam.sy(tops[i + 1]));
        ctx.lineTo(cam.sx(tops[i + 2]), cam.sy(tops[i + 3]));
      }
      ctx.stroke();
      ctx.strokeStyle = theme.turf;
      ctx.lineWidth = s * 0.62;
      ctx.stroke();
      ctx.restore();
    });

    // Tarmac where the vehicles drive.
    const road = this.roadEdges;
    ctx.lineCap = 'butt';
    for (let i = 0; i < road.length; i += 4) {
      const x1 = cam.sx(road[i]);
      const x2 = cam.sx(road[i + 2]);
      const y1 = cam.sy(road[i + 1]);
      const y2 = cam.sy(road[i + 3]);
      ctx.strokeStyle = '#3b4252';
      ctx.lineWidth = s * 0.3;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + s * 0.15);
      ctx.lineTo(x2, y2 + s * 0.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.beginPath();
      ctx.moveTo(x1, y1 + s * 0.02);
      ctx.lineTo(x2, y2 + s * 0.02);
      ctx.stroke();
    }
  }

  /** Translucent water drawn over whatever lies below the surface. */
  drawWater(ctx: CanvasRenderingContext2D, cam: Camera, time: number, simTime: number): void {
    const water = this.level.water;
    if (!water) return;
    const { theme } = this;
    const w = cam.width;
    const h = cam.height;
    const step = Math.max(6, Math.min(16, cam.scale * 0.5));
    const surface = (sx: number): number => {
      const x = cam.wx(sx);
      const ripple = 0.035 * Math.sin(x * 1.9 + time * 1.7) + 0.02 * Math.sin(x * 4.3 - time * 2.6);
      return cam.sy(waterSurface(water, x, simTime) + ripple);
    };
    const top = cam.sy(water.level + (water.waveAmp ?? 0) + 0.1);
    if (top > h) return;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, surface(x));
    ctx.lineTo(w + step, h);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, top, 0, top + cam.scale * 9);
    fill.addColorStop(0, theme.waterTop);
    fill.addColorStop(1, theme.waterBottom);
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.strokeStyle = theme.waterLine;
    ctx.lineWidth = Math.max(1.5, cam.scale * 0.07);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = 0; x <= w + step; x += step) (x === 0 ? ctx.moveTo(x, surface(x)) : ctx.lineTo(x, surface(x)));
    ctx.stroke();

    // Glints sliding under the surface.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(1, cam.scale * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const wx = ((i * 7.3 + time * (0.5 + (i % 3) * 0.2)) % 70) - 20 + Math.floor(cam.cx / 70) * 70;
      const depth = 0.5 + ((i * 37) % 10) * 0.45;
      const y = cam.sy(water.level - depth);
      const x = cam.sx(wx);
      const len = cam.scale * (0.8 + (i % 4) * 0.5);
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
    }
    ctx.stroke();
  }
}
