import { releaseCanvas } from './release';
import { finishBackX, finishX, type LevelDef } from '../data/level-types';
import { signedArea } from '../sim/terrain';
import type { Vec2 } from '../sim/types';
import { courseHeight, waterSurface } from '../sim/world';
import type { Camera } from './camera';
import { MASONRY, type Theme } from './themes';
import type { WeatherLook } from './weather-look';

type RGB = [number, number, number];
type Ctx = CanvasRenderingContext2D;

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

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function css(c: RGB, alpha = 1): string {
  const r = Math.round(Math.min(255, c[0]));
  const g = Math.round(Math.min(255, c[1]));
  const b = Math.round(Math.min(255, c[2]));
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Blend of two #rrggbb colours. */
export function mixHex(a: string, b: string, t: number): string {
  return css(mix(rgb(a), rgb(b), t));
}

interface Cloud {
  /** Position along the sky, 0 to 1. */
  u: number;
  /** Height, as a fraction of the viewport. */
  v: number;
  width: number;
  sprite: number;
  speed: number;
  alpha: number;
}

interface Plant {
  x: number;
  y: number;
  height: number;
  /** 0 = tree, 1 = bush. */
  kind: number;
  phase: number;
  tone: number;
}

const SPRITE_W = 640;
const SPRITE_H = 280;
const SNOW = '#f7fafd';

/** A cumulus drawn once: puffs on a flat base, lit from above. */
function cloudSprite(rnd: () => number, top: string, bottom: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const g = canvas.getContext('2d')!;
  const base = SPRITE_H * 0.76;
  const puffs = 5 + Math.floor(rnd() * 3);
  g.beginPath();
  for (let i = 0; i < puffs; i++) {
    const t = i / (puffs - 1);
    const r = SPRITE_H * (0.17 + 0.2 * Math.sin(Math.PI * (0.12 + 0.76 * t))) * (0.82 + rnd() * 0.36);
    const cx = SPRITE_W * (0.16 + 0.68 * t) + (rnd() - 0.5) * 22;
    const cy = base - r * 0.72;
    g.moveTo(cx + r, cy);
    g.arc(cx, cy, r, 0, Math.PI * 2);
  }
  const x0 = SPRITE_W * 0.08;
  const x1 = SPRITE_W * 0.92;
  const half = SPRITE_H * 0.11;
  g.moveTo(x0 + half, base - half * 1.4);
  g.lineTo(x1 - half, base - half * 1.4);
  g.arc(x1 - half, base - half * 0.2, half * 1.2, -Math.PI / 2, Math.PI / 2);
  g.lineTo(x0 + half, base + half);
  g.arc(x0 + half, base - half * 0.2, half * 1.2, Math.PI / 2, (Math.PI * 3) / 2);
  g.closePath();
  const fill = g.createLinearGradient(0, SPRITE_H * 0.12, 0, base + half);
  fill.addColorStop(0, top);
  fill.addColorStop(0.55, top);
  fill.addColorStop(1, bottom);
  g.fillStyle = fill;
  g.fill();
  return canvas;
}

/** Everything about a level's scenery that is computed once. */
/** Side of the stone tile, px, and what it shows: two courses of blocks, the second shifted by half a block. */
const STONE_TILE = 256;
const STONE_BLOCK = 1.4;
const STONE_COURSE = 0.7;

/** A tile of dressed stone: joints and slight differences between blocks, over whatever colour lies below. */
function stoneTile(joint: string): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = STONE_TILE;
  tile.height = STONE_TILE;
  const ctx = tile.getContext('2d')!;
  const rnd = seeded(7);
  const half = STONE_TILE / 2;
  // Four blocks: two on the upper course, two halves and a whole one below.
  for (const [x, y, w] of [
    [0, 0, half],
    [half, 0, half],
    [-half / 2, half, half],
    [half / 2, half, half],
    [half * 1.5, half, half],
  ]) {
    const tone = rnd();
    ctx.fillStyle = tone > 0.5 ? `rgba(255, 255, 255, ${(tone - 0.5) * 0.16})` : `rgba(0, 0, 0, ${(0.5 - tone) * 0.14})`;
    ctx.fillRect(x, y, w, half);
    // The top of each block catches a little light.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(x, y + 3, w, 5);
  }
  ctx.strokeStyle = joint;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (const y of [0, half, STONE_TILE]) {
    ctx.moveTo(0, y);
    ctx.lineTo(STONE_TILE, y);
  }
  for (const x of [0, half, STONE_TILE]) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, half);
  }
  for (const x of [half / 2, half * 1.5]) {
    ctx.moveTo(x, half);
    ctx.lineTo(x, STONE_TILE);
  }
  ctx.stroke();
  return tile;
}

export class Scenery {
  readonly theme: Theme;
  readonly look: WeatherLook;
  private readonly level: LevelDef;
  /** A still, small picture: no clouds, no plants, a smaller sun. */
  private readonly lite: boolean;
  private readonly skyTop: string;
  private readonly skyBottom: string;
  private readonly hazeTop: string;
  private readonly hillColors: string[] = [];
  private readonly hillPhase: number[][] = [];
  private readonly sprites: HTMLCanvasElement[] = [];
  private readonly clouds: Cloud[] = [];
  private readonly ceiling: string | null;
  private readonly stars: number[] = [];
  /** Edges of the terrain that vehicles drive on, drawn as tarmac (x1, y1, x2, y2 in metres). */
  readonly roads: number[] = [];
  private readonly topEdges: number[][] = [];
  private readonly plants: Plant[] = [];
  private readonly sock: Vec2 | null = null;
  private readonly turf: string;
  private readonly turfDark: string;
  private readonly waterTop: string;
  private readonly waterBottom: string;
  /** The joints of dressed stone, as a pattern laid over the walls the level declares as masonry. */
  private stone: CanvasPattern | null = null;
  /** Height of the lower bank: below it, the far side of the gorge closes the view. */
  readonly rim: number;
  /** Abscissas between which the bridge is built. */
  readonly gapMin: number;
  readonly gapMax: number;

  /** Gives back the pictures painted for this site: to call once it will not be drawn again. */
  dispose(): void {
    for (const sprite of this.sprites) releaseCanvas(sprite);
    this.sprites.length = 0;
    this.clouds.length = 0;
  }

  constructor(level: LevelDef, theme: Theme, look: WeatherLook, lite = false) {
    this.level = level;
    this.theme = theme;
    this.look = look;
    this.lite = lite;
    const rnd = seeded(hashString(level.id));

    // The picture is dimmed as a whole by the weather's light. The sky is
    // specified as it must finally look, so it is brightened to compensate.
    const grade = look.grade;
    const pre = (c: RGB): RGB => (grade ? [(c[0] * 255) / grade[0], (c[1] * 255) / grade[1], (c[2] * 255) / grade[2]] : c);
    const skyBottom = mix(rgb(theme.skyBottom), rgb(look.skyBottom), look.skyMix);
    this.skyTop = css(pre(mix(rgb(theme.skyTop), rgb(look.skyTop), look.skyMix)));
    this.skyBottom = css(pre(skyBottom));
    this.hazeTop = css(pre(skyBottom), 0);
    for (let layer = 0; layer < theme.hills.length; layer++) {
      this.hillPhase.push([rnd() * 10, rnd() * 10, rnd() * 10, rnd() * 10]);
      const far = 1 - layer / theme.hills.length;
      this.hillColors.push(css(pre(mix(rgb(theme.hills[layer]), rgb(look.haze), look.hazeMix * (0.55 + 0.45 * far)))));
    }
    this.turf = look.snowCover ? SNOW : theme.turf;
    this.turfDark = look.snowCover ? '#c9d6e4' : theme.turfDark;
    this.waterTop = tintWater(theme.waterTop, skyBottom, look.waterMix);
    this.waterBottom = tintWater(theme.waterBottom, mix(skyBottom, [20, 30, 50], 0.6), look.waterMix);

    if (theme.stars && look.cover < 0.9) for (let i = 0; i < 90; i++) this.stars.push(rnd(), rnd() * 0.7, 0.4 + rnd() * 1.2);

    // Clouds.
    const dusk = theme.stars ? 0.45 : 0;
    const cloudTop = mix(pre(mix([255, 255, 255], [118, 128, 142], look.shade)), rgb(theme.skyBottom), dusk);
    const cloudBottom = mix(pre(mix([214, 226, 238], [52, 60, 72], look.shade)), rgb(theme.skyTop), dusk);
    const overcast = look.cover > 0.95;
    this.ceiling = overcast ? css(pre(mix([200, 210, 222], [38, 44, 54], look.shade))) : null;
    if (!lite && look.cover > 0 && theme.flora !== 'rocks') {
      for (let i = 0; i < 5; i++) this.sprites.push(cloudSprite(rnd, css(cloudTop), css(cloudBottom)));
      const count = Math.round(3 + look.cover * (overcast ? 8 : 8));
      for (let i = 0; i < count; i++) {
        this.clouds.push({
          u: (i + rnd() * 0.8) / count,
          v: overcast ? -0.03 + rnd() * 0.25 : 0.05 + rnd() * 0.3,
          width: (overcast ? 340 + rnd() * 280 : 130 + rnd() * 150) * (0.8 + look.cover * 0.3),
          sprite: Math.floor(rnd() * 5),
          speed: 0.55 + rnd() * 0.7,
          alpha: overcast ? 0.82 + rnd() * 0.18 : 0.9 + rnd() * 0.1,
        });
      }
      // Slow clouds are far away: they stay behind the fast ones.
      this.clouds.sort((a, b) => a.speed - b.speed);
    }

    const heights: number[] = [];
    for (const x of [level.view.minX - 1, level.view.maxX + 1]) {
      const y = this.groundAt(x);
      if (isFinite(y)) heights.push(y);
    }
    this.rim = heights.length ? Math.min(...heights) : 0;

    // What the bridge has to cross: from the first anchor or drop to the last.
    let gapMin = Infinity;
    let gapMax = -Infinity;
    for (const a of level.anchors) {
      gapMin = Math.min(gapMin, a.x);
      gapMax = Math.max(gapMax, a.x);
    }
    for (let x = level.view.minX; x <= level.view.maxX; x += 0.25) {
      if (this.groundAt(x) < this.rim - 0.5) {
        gapMin = Math.min(gapMin, x);
        gapMax = Math.max(gapMax, x);
      }
    }
    this.gapMin = gapMin;
    this.gapMax = gapMax;

    const drive: number[] = [];
    for (const v of level.vehicles) drive.push(v.x, v.goalX);
    // On a site that declares its course, the road is wherever the course runs on the ground.
    const alongCourse = (a: Vec2, b: Vec2) => this.onCourse((a.x + b.x) / 2, (a.y + b.y) / 2);
    level.terrain.forEach((source, pi) => {
      // Walk every polygon clockwise, so that upward-facing edges run left to right.
      const poly = signedArea(source) > 0 ? source.slice().reverse() : source;
      const tops: number[] = [];
      // Stretches of ground a vehicle can drive along: gentle slopes that follow one another.
      const stretches: { edges: number[]; driven: boolean }[] = [];
      let stretch: { edges: number[]; driven: boolean } | null = null;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const drivable = b.x - a.x > 0.01 && Math.abs(b.y - a.y) < 0.75 * (b.x - a.x);
        if (!drivable) stretch = null;
        else {
          if (!stretch) stretches.push((stretch = { edges: [], driven: false }));
          stretch.edges.push(a.x, a.y, b.x, b.y);
          if (drive.some((x) => x >= a.x && x <= b.x) || alongCourse(a, b)) stretch.driven = true;
        }
        if (b.x - a.x <= 0.01) continue;
        if (Math.abs(b.y - a.y) > (b.x - a.x) * 1.2) continue;
        // Nothing grows on a river bed.
        if (level.water && Math.max(a.y, b.y) < level.water.level + 0.3) continue;
        // …nor at the bottom of a gorge, unless the road itself goes down there.
        if (Math.max(a.y, b.y) < this.rim - 4.5 && !alongCourse(a, b)) continue;
        tops.push(a.x, a.y, b.x, b.y);
      }
      // The road covers the whole stretch the vehicles set off from or arrive on: its rises and its slopes too.
      for (const st of stretches) if (st.driven) this.roads.push(...st.edges);
      this.topEdges[pi] = tops;
    });

    if (!lite) {
      if (theme.flora !== 'none') this.plant(rnd);
      const wind = level.wind;
      if (wind && Math.abs(wind.speed) >= 8 && look.kind !== 'space') {
        // On the far bank, between the bridge and the finish flag: clear of the waiting vehicles.
        const x = gapMax + 1.1;
        const y = this.groundAt(x);
        if (isFinite(y)) this.sock = { x, y };
      }
    }
  }

  /** Is this point on the road of the course the site declares? Never, on a site that declares none. */
  private onCourse(x: number, y: number): boolean {
    const course = this.level.course;
    if (course && Math.abs(y - courseHeight(course, x)) < 0.35) return true;
    // A vehicle may have a road of its own: a second route, on another floor.
    for (const v of this.level.vehicles) if (v.course && Math.abs(y - courseHeight(v.course, x)) < 0.35) return true;
    return false;
  }

  /**
   * Height under which the far side of a dry gorge closes the view: under the lower bank, or,
   * on a site whose road climbs and comes down, under the line of that road.
   */
  private farWallTop(x: number): number {
    const course = this.level.course;
    return (course ? courseHeight(course, x) : this.rim) - 0.15;
  }

  /** Traces the far wall of a dry gorge: everything under `farWallTop`, from one edge of the screen to the other. */
  private traceFarWall(ctx: Ctx, cam: Camera): void {
    const course = this.level.course;
    ctx.beginPath();
    if (!course) {
      const top = cam.sy(this.rim - 0.15);
      ctx.rect(0, top, cam.width, Math.max(0, cam.height - top));
      return;
    }
    const left = cam.wx(0);
    const right = cam.wx(cam.width);
    ctx.moveTo(0, cam.height + 2);
    ctx.lineTo(0, cam.sy(this.farWallTop(left)));
    for (const [x, y] of course) if (x > left && x < right) ctx.lineTo(cam.sx(x), cam.sy(y - 0.15));
    ctx.lineTo(cam.width, cam.sy(this.farWallTop(right)));
    ctx.lineTo(cam.width, cam.height + 2);
    ctx.closePath();
  }

  /** Height of the ground surface at abscissa x. */
  groundAt(x: number): number {
    let best = -Infinity;
    this.groundPoly = -1;
    this.level.terrain.forEach((poly, pi) => {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
        const y = a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
        if (y > best) {
          best = y;
          this.groundPoly = pi;
        }
      }
    });
    return best;
  }

  /** Which polygon of the terrain the last `groundAt` found on top. */
  private groundPoly = -1;

  /** Is the ground at abscissa x dressed stone rather than earth? */
  private paved(x: number): boolean {
    this.groundAt(x);
    return this.level.groundStyles?.[this.groundPoly] === 'masonry';
  }

  private behindBackdrop(x: number): boolean {
    for (const poly of this.level.backdrop ?? []) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of poly) {
        lo = Math.min(lo, p.x);
        hi = Math.max(hi, p.x);
      }
      if (x > lo - 1 && x < hi + 1) return true;
    }
    return false;
  }

  /** Scatters trees and bushes on the banks, clear of the bridge, the flags and the cliffs. */
  private plant(rnd: () => number): void {
    const { level } = this;
    // The finish flag stands at the nearest goal: nothing must grow around it.
    const keepOut: number[] = [];
    if (level.vehicles.length) keepOut.push(finishX(level));
    const back = finishBackX(level);
    if (back !== null) keepOut.push(back);
    const course = level.course ?? level.vehicles.find((v) => v.course)?.course;
    const place = (from: number, to: number) => {
      let x = from + 1.5 + rnd() * 2.5;
      while (x < to) {
        const y = this.groundAt(x);
        // Along a course, things grow wherever the road is on the ground, slopes included, clear of the bridgeheads.
        const flat = Math.abs(this.groundAt(x + 0.9) - this.groundAt(x - 0.9)) < (course ? 0.65 : 0.4);
        const near = course ? this.onCourse(x, y) && level.anchors.every((a) => Math.abs(a.x - x) > 2.2) : Math.abs(y - this.rim) < 6;
        const clear = keepOut.every((k) => Math.abs(k - x) > 2.6) && !this.behindBackdrop(x) && !this.paved(x);
        const bush = rnd() < 0.35;
        if (isFinite(y) && flat && clear && near) {
          this.plants.push({ x, y, height: bush ? 0.7 + rnd() * 0.6 : 2.6 + rnd() * 2.2, kind: bush ? 1 : 0, phase: rnd() * 6.28, tone: rnd() });
        }
        x += (bush ? 1.3 : 2.4) + rnd() * 3.2;
      }
    };
    if (course) place(level.view.minX - 14, level.view.maxX + 14);
    else {
      place(level.view.minX - 14, this.gapMin - 1.8);
      place(this.gapMax + 1.8, level.view.maxX + 14);
    }
  }

  drawSky(ctx: Ctx, cam: Camera, time: number, wind: number): void {
    const { theme, look } = this;
    const w = cam.width;
    const h = cam.height;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, this.skyTop);
    sky.addColorStop(0.75, this.skyBottom);
    sky.addColorStop(1, this.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    if (this.stars.length) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < this.stars.length; i += 3) {
        const twinkle = 0.6 + 0.4 * Math.sin(time * 1.3 + i);
        ctx.globalAlpha = twinkle * (1 - this.stars[i + 1]) * (1 - look.cover * 0.7);
        ctx.fillRect(this.stars[i] * w, this.stars[i + 1] * h, this.stars[i + 2], this.stars[i + 2]);
      }
      ctx.globalAlpha = 1;
    }

    if (look.sun > 0.02) {
      const sunX = theme.sunX * w - cam.cx * cam.scale * 0.02;
      const sunY = theme.sunY * h + cam.cy * cam.scale * 0.02;
      const sunR = this.lite ? Math.min(w, h) * 0.12 : Math.max(20, Math.min(w, h) * 0.045);
      ctx.globalAlpha = look.sun;
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.6, sunX, sunY, sunR * 4.5);
      glow.addColorStop(0, theme.sunGlow);
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - sunR * 5, sunY - sunR * 5, sunR * 10, sunR * 10);
      ctx.fillStyle = theme.sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (this.ceiling) {
      const lid = ctx.createLinearGradient(0, 0, 0, h * 0.5);
      lid.addColorStop(0, this.ceiling);
      lid.addColorStop(1, this.hazeTop);
      ctx.fillStyle = lid;
      ctx.fillRect(0, 0, w, h * 0.5);
    }

    // Clouds drift with the wind.
    if (this.clouds.length) {
      const unit = Math.max(0.75, Math.min(1.6, Math.min(w, h) / 620));
      const span = w + 700 * unit;
      for (const c of this.clouds) {
        const cw = c.width * unit;
        const ch = (cw * SPRITE_H) / SPRITE_W;
        let x = (c.u * span + time * wind * 2.4 * c.speed - cam.cx * cam.scale * 0.06) % span;
        if (x < 0) x += span;
        x -= 350 * unit;
        const y = c.v * h + cam.cy * cam.scale * 0.05;
        ctx.globalAlpha = c.alpha;
        ctx.drawImage(this.sprites[c.sprite], x - cw / 2, y - ch / 2, cw, ch);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Far to near silhouettes, with parallax, then the haze that sets them back. */
  drawHills(ctx: Ctx, cam: Camera): void {
    const { theme } = this;
    const w = cam.width;
    const h = cam.height;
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
      ctx.fillStyle = this.hillColors[layer];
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
    const haze = ctx.createLinearGradient(0, h * 0.45, 0, h);
    haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
    haze.addColorStop(1, theme.stars ? 'rgba(20, 16, 50, 0.35)' : 'rgba(255, 255, 255, 0.28)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);
  }

  /** The far side of the gorge, seen through the gap the bridge has to cross. */
  /**
   * What lies between the banks: the far wall of a ravine, or, on a river, the depths under
   * the surface. Above the water a river is open: the hills and the sky show between its banks.
   */
  drawGorge(ctx: Ctx, cam: Camera, time = 0, simTime = 0): void {
    const { theme, level } = this;
    const water = this.level.water;
    // An open gap has no far wall: what lies behind shows between the banks.
    if (this.level.openGap && !water) return;
    // Where the far wall begins, at its highest: under the water, the lower bank, or the top of the course.
    let highest = this.rim;
    if (!water && level.course) for (const [, y] of level.course) highest = Math.max(highest, y);
    const top = cam.sy(water ? water.level + (water.waveAmp ?? 0) + 0.1 : highest - 0.15);
    if (top > cam.height) return;
    const fill = ctx.createLinearGradient(0, top, 0, top + cam.scale * 14);
    if (water) {
      fill.addColorStop(0, mixHex(theme.soilBottom, '#1d5c86', 0.6));
      fill.addColorStop(0.5, mixHex(theme.soilBottom, '#123f63', 0.6));
      fill.addColorStop(1, mixHex(theme.soilBottom, '#0a2740', 0.6));
    } else {
      fill.addColorStop(0, mixHex(theme.soilBottom, theme.skyBottom, 0.42));
      fill.addColorStop(0.5, mixHex(theme.soilBottom, theme.skyBottom, 0.16));
      fill.addColorStop(1, mixHex(theme.soilBottom, '#000000', 0.25));
    }
    ctx.fillStyle = fill;
    if (water) {
      // It stops at the surface itself, waves included.
      const step = Math.max(6, Math.min(16, cam.scale * 0.5));
      ctx.beginPath();
      ctx.moveTo(0, cam.height);
      for (let x = 0; x <= cam.width + step; x += step) ctx.lineTo(x, this.surfaceY(cam, x, time, simTime));
      ctx.lineTo(cam.width + step, cam.height);
      ctx.closePath();
      ctx.fill();
    } else {
      this.traceFarWall(ctx, cam);
      ctx.fill();
    }
    // Its beds of rock, kept inside it where its top follows a road that climbs and comes down.
    ctx.save();
    if (!water && level.course) {
      this.traceFarWall(ctx, cam);
      ctx.clip();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.07)';
    ctx.lineWidth = Math.max(1, cam.scale * 0.08);
    ctx.beginPath();
    const left = Math.floor(cam.wx(0) / 4) * 4 - 4;
    const right = cam.wx(cam.width) + 4;
    const bottom = cam.wy(cam.height);
    for (let y = (water ? water.level - (water.waveAmp ?? 0) : highest) - 2.2; y > bottom; y -= 2.6) {
      for (let x = left; x <= right; x += 4) {
        const yy = y + Math.sin(x * 0.21 + y) * 0.5;
        if (x === left) ctx.moveTo(cam.sx(x), cam.sy(yy));
        else ctx.lineTo(cam.sx(x), cam.sy(yy));
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  private tracePoly(ctx: Ctx, cam: Camera, poly: Vec2[]): void {
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      if (i === 0) ctx.moveTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
      else ctx.lineTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
    }
    ctx.closePath();
  }

  /** Decorative cliffs standing behind the road: they carry anchors but vehicles pass in front. */
  drawBackdrop(ctx: Ctx, cam: Camera): void {
    const polys = this.level.backdrop;
    if (!polys) return;
    const { theme } = this;
    for (const poly of polys) {
      let top = -Infinity;
      let bottom = Infinity;
      for (const p of poly) {
        top = Math.max(top, p.y);
        bottom = Math.min(bottom, p.y);
      }
      this.tracePoly(ctx, cam, poly);
      const fill = ctx.createLinearGradient(0, cam.sy(top), 0, cam.sy(bottom));
      fill.addColorStop(0, mixHex(theme.backdrop, '#ffffff', 0.12));
      fill.addColorStop(1, mixHex(theme.backdrop, theme.backdropEdge, 0.7));
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.save();
      ctx.clip();
      // Bedding planes, so that the cliff reads as rock rather than as a flat shape.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.lineWidth = Math.max(1, cam.scale * 0.07);
      ctx.beginPath();
      for (let y = top - 0.9; y > bottom; y -= 1.15) {
        ctx.moveTo(cam.sx(poly[0].x - 30), cam.sy(y + 0.5));
        ctx.lineTo(cam.sx(poly[0].x + 60), cam.sy(y - 0.9));
      }
      ctx.stroke();
      if (this.look.snowCover) {
        ctx.strokeStyle = SNOW;
        ctx.lineWidth = cam.scale * 0.5;
        ctx.lineJoin = 'round';
        this.tracePoly(ctx, cam, poly);
        ctx.stroke();
      }
      ctx.restore();
      ctx.lineWidth = Math.max(1.5, cam.scale * 0.08);
      ctx.strokeStyle = theme.backdropEdge;
      ctx.lineJoin = 'round';
      this.tracePoly(ctx, cam, poly);
      ctx.stroke();
    }
  }

  drawTerrain(ctx: Ctx, cam: Camera): void {
    const { theme, level } = this;
    const s = cam.scale;
    level.terrain.forEach((poly, pi) => {
      if (level.groundStyles?.[pi] === 'masonry') {
        this.drawMasonry(ctx, cam, poly, this.topEdges[pi]);
        return;
      }
      let top = -Infinity;
      for (const p of poly) top = Math.max(top, p.y);
      ctx.save();
      this.tracePoly(ctx, cam, poly);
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

      // Turf (or snow): a band hugging every upward-facing edge.
      const tops = this.topEdges[pi];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = this.turfDark;
      ctx.lineWidth = s * 0.95;
      ctx.beginPath();
      for (let i = 0; i < tops.length; i += 4) {
        ctx.moveTo(cam.sx(tops[i]), cam.sy(tops[i + 1]));
        ctx.lineTo(cam.sx(tops[i + 2]), cam.sy(tops[i + 3]));
      }
      ctx.stroke();
      ctx.strokeStyle = this.turf;
      ctx.lineWidth = s * 0.62;
      ctx.stroke();
      ctx.restore();
    });
  }

  /** A quay, a wall, a pier: courses of dressed stone under a coping, where earth would have strata under its turf. */
  private drawMasonry(ctx: Ctx, cam: Camera, poly: Vec2[], tops: number[]): void {
    const stone = this.theme.masonry ?? MASONRY;
    const s = cam.scale;
    let top = -Infinity;
    for (const p of poly) top = Math.max(top, p.y);
    ctx.save();
    this.tracePoly(ctx, cam, poly);
    const fill = ctx.createLinearGradient(0, cam.sy(top), 0, cam.sy(top - 16));
    fill.addColorStop(0, stone.top);
    fill.addColorStop(1, stone.bottom);
    ctx.fillStyle = fill;
    ctx.fill();
    this.stone ??= ctx.createPattern(stoneTile(stone.joint), 'repeat');
    if (this.stone) {
      // The tile shows two courses and one block: it is laid to the scale of the view, from the origin of the site.
      const k = (2 * STONE_COURSE * s) / STONE_TILE;
      this.stone.setTransform(new DOMMatrix([(STONE_BLOCK * s) / STONE_TILE, 0, 0, k, cam.sx(0), cam.sy(0)]));
      ctx.fillStyle = this.stone;
      ctx.fill();
    }
    ctx.clip();
    // The coping: a course of larger, lighter stones along every edge that faces the sky.
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    const trace = () => {
      ctx.beginPath();
      for (let i = 0; i < tops.length; i += 4) {
        ctx.moveTo(cam.sx(tops[i]), cam.sy(tops[i + 1]));
        ctx.lineTo(cam.sx(tops[i + 2]), cam.sy(tops[i + 3]));
      }
      ctx.stroke();
    };
    ctx.strokeStyle = stone.copingEdge;
    ctx.lineWidth = s * 0.86;
    trace();
    ctx.strokeStyle = this.look.snowCover ? SNOW : stone.coping;
    ctx.lineWidth = s * 0.66;
    trace();
    ctx.restore();
  }

  /** Trees, bushes and the windsock: they stand behind the road, and the wind moves them. */
  drawProps(ctx: Ctx, cam: Camera, time: number, wind: number): void {
    const s = cam.scale;
    const speed = Math.abs(wind);
    const lean = Math.max(-0.4, Math.min(0.4, wind * 0.013));
    for (const p of this.plants) {
      const x = cam.sx(p.x);
      if (x < -6 * s || x > cam.width + 6 * s) continue;
      const sway = lean + Math.sin(time * (1.1 + speed * 0.11) + p.phase) * (0.012 + speed * 0.0035);
      this.drawPlant(ctx, x, cam.sy(p.y), p.height * s, p, sway);
    }
    if (this.sock) this.drawSock(ctx, cam, time, wind);
  }

  private drawPlant(ctx: Ctx, x: number, y: number, h: number, p: Plant, sway: number): void {
    const { theme, look } = this;
    const [dark, mid, light] = theme.canopy;
    const shift = Math.tan(sway);
    const at = (t: number) => x + shift * h * t * t;
    const snowy = look.snowCover;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (theme.flora === 'rocks') {
      const w = h * (p.kind ? 1.5 : 0.7);
      const hh = p.kind ? h : h * 0.45;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, y);
      ctx.lineTo(x - w * 0.36, y - hh * 0.7);
      ctx.lineTo(x - w * 0.05, y - hh);
      ctx.lineTo(x + w * 0.34, y - hh * 0.78);
      ctx.lineTo(x + w * 0.5, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.36, y - hh * 0.7);
      ctx.lineTo(x - w * 0.05, y - hh);
      ctx.lineTo(x + w * 0.34, y - hh * 0.78);
      ctx.lineTo(x + w * 0.02, y - hh * 0.55);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (p.kind === 1) {
      // A bush: three clumps.
      const r = h * 0.55;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.arc(x - r * 0.7, y - r * 0.5, r * 0.62, 0, Math.PI * 2);
      ctx.arc(x + r * 0.7, y - r * 0.5, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.arc(x + shift * r * 0.4, y - r * 0.8, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      if (snowy) {
        ctx.fillStyle = SNOW;
        ctx.beginPath();
        ctx.arc(x + shift * r * 0.4, y - r * 1.02, r * 0.62, Math.PI * 1.08, Math.PI * 1.92);
        ctx.fill();
      }
      return;
    }

    if (theme.flora === 'cactus') {
      const w = Math.max(3, h * 0.11);
      ctx.strokeStyle = dark;
      ctx.lineWidth = w * 1.5;
      const arm = (side: number, from: number, to: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y - h * from);
        ctx.lineTo(x + side * h * 0.2, y - h * from);
        ctx.lineTo(x + side * h * 0.2, y - h * to);
        ctx.stroke();
      };
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - h * 0.86);
      ctx.stroke();
      arm(-1, 0.38, 0.66);
      arm(1, 0.5, 0.78);
      ctx.strokeStyle = mid;
      ctx.lineWidth = w * 0.5;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.25, y - h * 0.04);
      ctx.lineTo(x - w * 0.25, y - h * 0.84);
      ctx.stroke();
      return;
    }

    // Trunk, bending with the wind.
    ctx.strokeStyle = theme.trunk;
    ctx.lineWidth = Math.max(2.5, h * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x, y - h * 0.3, at(0.6), y - h * 0.6);
    ctx.stroke();

    if (theme.flora === 'pine') {
      const tiers = 3;
      for (let i = 0; i < tiers; i++) {
        const t0 = 0.22 + i * 0.22;
        const t1 = Math.min(1, t0 + 0.42);
        const half = h * (0.26 - i * 0.055);
        ctx.fillStyle = i === tiers - 1 ? mid : dark;
        ctx.beginPath();
        ctx.moveTo(at(t0) - half, y - h * t0);
        ctx.lineTo(at(t1), y - h * t1);
        ctx.lineTo(at(t0) + half, y - h * t0);
        ctx.closePath();
        ctx.fill();
        if (snowy) {
          ctx.fillStyle = SNOW;
          const tm = t0 + (t1 - t0) * 0.45;
          const hm = half * 0.55;
          ctx.beginPath();
          ctx.moveTo(at(tm) - hm, y - h * tm);
          ctx.lineTo(at(t1), y - h * t1);
          ctx.lineTo(at(tm) + hm, y - h * tm);
          ctx.lineTo(at(tm) + hm * 0.4, y - h * (tm + 0.035));
          ctx.lineTo(at(tm) - hm * 0.3, y - h * (tm - 0.02));
          ctx.closePath();
          ctx.fill();
        }
      }
      return;
    }

    if (theme.flora === 'cypress') {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(at(0.2) - h * 0.1, y - h * 0.2);
      ctx.quadraticCurveTo(at(0.6) - h * 0.17, y - h * 0.6, at(1), y - h);
      ctx.quadraticCurveTo(at(0.6) + h * 0.17, y - h * 0.6, at(0.2) + h * 0.1, y - h * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.moveTo(at(0.3), y - h * 0.3);
      ctx.quadraticCurveTo(at(0.6) + h * 0.13, y - h * 0.6, at(0.96), y - h * 0.96);
      ctx.quadraticCurveTo(at(0.6) + h * 0.03, y - h * 0.6, at(0.3), y - h * 0.3);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // A round crown made of three clumps.
    const r = h * (0.25 + p.tone * 0.05);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(at(0.62) - r * 0.62, y - h * 0.6, r * 0.82, 0, Math.PI * 2);
    ctx.arc(at(0.62) + r * 0.66, y - h * 0.62, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(at(0.8), y - h * 0.78, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = snowy ? SNOW : light;
    ctx.globalAlpha = snowy ? 0.95 : 0.55;
    ctx.beginPath();
    ctx.arc(at(0.86) - r * 0.2, y - h * 0.86, r * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** A windsock: it lifts with the wind's speed and points where the wind goes. */
  private drawSock(ctx: Ctx, cam: Camera, time: number, wind: number): void {
    const sock = this.sock!;
    const s = cam.scale;
    const x = cam.sx(sock.x);
    const base = cam.sy(sock.y);
    const top = base - 3.4 * s;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2b303b';
    ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x, top);
    ctx.stroke();

    const speed = Math.abs(wind);
    const dir = wind >= 0 ? 1 : -1;
    const lift = Math.min(1, speed / 16);
    // Limp at rest, horizontal in a gale.
    const droop = (1 - lift) * 1.25;
    const segments = 5;
    const len = 0.36 * s;
    const mouth = top + 0.12 * s;
    let px = x;
    let py = mouth;
    let prevHalf = 0.26 * s;
    for (let i = 0; i < segments; i++) {
      const flutter = Math.sin(time * (5 + speed * 0.5) - i * 1.1) * (0.06 + 0.1 * lift) * (i / segments);
      const angle = droop + flutter;
      const nx = px + Math.cos(angle) * len * dir;
      const ny = py + Math.sin(angle) * len;
      const half = (0.26 - 0.034 * (i + 1)) * s;
      const ox = -Math.sin(angle) * dir;
      const oy = Math.cos(angle);
      ctx.fillStyle = i % 2 === 0 ? '#ff6b4a' : '#fff4ee';
      ctx.beginPath();
      ctx.moveTo(px - ox * prevHalf, py - oy * prevHalf);
      ctx.lineTo(nx - ox * half, ny - oy * half);
      ctx.lineTo(nx + ox * half, ny + oy * half);
      ctx.lineTo(px + ox * prevHalf, py + oy * prevHalf);
      ctx.closePath();
      ctx.fill();
      px = nx;
      py = ny;
      prevHalf = half;
    }
    ctx.strokeStyle = '#2b303b';
    ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, mouth - 0.27 * s);
    ctx.lineTo(x, mouth + 0.27 * s);
    ctx.stroke();
  }

  /** Tarmac where the vehicles drive on solid ground. */
  drawRoads(ctx: Ctx, cam: Camera): void {
    const s = cam.scale;
    const road = this.roads;
    const snowy = this.look.snowCover;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    // One line per stretch of road, `drop` below the ground line: its bends stay closed.
    const trace = (drop: number) => {
      ctx.beginPath();
      for (let i = 0; i < road.length; i += 4) {
        const joined = i > 0 && road[i] === road[i - 2] && road[i + 1] === road[i - 1];
        if (!joined) ctx.moveTo(cam.sx(road[i]), cam.sy(road[i + 1]) + drop);
        ctx.lineTo(cam.sx(road[i + 2]), cam.sy(road[i + 3]) + drop);
      }
      ctx.stroke();
    };
    ctx.strokeStyle = this.theme.road ?? '#3b4252';
    ctx.lineWidth = s * 0.3;
    trace(s * 0.15);
    ctx.strokeStyle = snowy ? 'rgba(247, 250, 253, 0.92)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = snowy ? Math.max(2, s * 0.1) : Math.max(1, s * 0.04);
    trace(s * 0.02);
  }

  /** Screen height of the water's surface at a screen abscissa, ripples included. */
  private surfaceY(cam: Camera, sx: number, time: number, simTime: number): number {
    const x = cam.wx(sx);
    const ripple = 0.035 * Math.sin(x * 1.9 + time * 1.7) + 0.02 * Math.sin(x * 4.3 - time * 2.6);
    return cam.sy(waterSurface(this.level.water!, x, simTime) + ripple);
  }

  /**
   * Translucent water drawn over whatever lies below the surface. The site is seen in
   * section: the water fills the bed the ground leaves it and stops at the banks, which
   * stay earth all the way down, as they do around a dry ravine.
   */
  drawWater(ctx: Ctx, cam: Camera, time: number, simTime: number): void {
    const water = this.level.water;
    if (!water) return;
    const { theme } = this;
    const w = cam.width;
    const h = cam.height;
    const step = Math.max(6, Math.min(16, cam.scale * 0.5));
    const top = cam.sy(water.level + (water.waveAmp ?? 0) + 0.1);
    if (top > h) return;
    ctx.save();
    this.clipOutOfGround(ctx, cam);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, this.surfaceY(cam, x, time, simTime));
    ctx.lineTo(w + step, h);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, top, 0, top + cam.scale * 9);
    fill.addColorStop(0, this.waterTop);
    fill.addColorStop(1, this.waterBottom);
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.strokeStyle = theme.waterLine;
    ctx.lineWidth = Math.max(1.5, cam.scale * 0.07);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = 0; x <= w + step; x += step) {
      const y = this.surfaceY(cam, x, time, simTime);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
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
    ctx.restore();
  }

  /**
   * Restricts drawing to what stands just behind the bridge and can take its shadow: the far wall
   * of a ravine, the cliffs of the backdrop. False when the site has neither. The ground seen in
   * section is drawn afterwards, over whatever spills.
   */
  clipToFarWall(ctx: Ctx, cam: Camera): boolean {
    const { level } = this;
    const wall = !level.water && !level.openGap;
    if (!wall && !level.backdrop?.length) return false;
    if (wall) this.traceFarWall(ctx, cam);
    else ctx.beginPath();
    for (const poly of level.backdrop ?? []) {
      for (let i = 0; i < poly.length; i++) {
        if (i === 0) ctx.moveTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
        else ctx.lineTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
      }
      ctx.closePath();
    }
    ctx.clip();
    return true;
  }

  /** Restricts drawing to the water: under its surface, waves included, and outside the ground. False without water in sight. */
  clipToWater(ctx: Ctx, cam: Camera, time: number, simTime: number): boolean {
    const water = this.level.water;
    if (!water) return false;
    const w = cam.width;
    const h = cam.height;
    if (cam.sy(water.level + (water.waveAmp ?? 0) + 0.1) > h) return false;
    this.clipOutOfGround(ctx, cam);
    const step = Math.max(6, Math.min(16, cam.scale * 0.5));
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, this.surfaceY(cam, x, time, simTime));
    ctx.lineTo(w + step, h);
    ctx.closePath();
    ctx.clip();
    return true;
  }

  /** Where the sun (or the moon) stands on the screen, and how much of it the weather lets through. */
  sunOnScreen(cam: Camera): { x: number; y: number; strength: number } {
    return { x: this.theme.sunX * cam.width - cam.cx * cam.scale * 0.02, y: this.theme.sunY * cam.height + cam.cy * cam.scale * 0.02, strength: this.look.sun };
  }

  /**
   * Restricts drawing to the open air: not inside the ground, not under water.
   * Used for rain and snow, which must not fall through either.
   */
  clipToAir(ctx: Ctx, cam: Camera): void {
    const water = this.level.water;
    const bottom = water ? Math.min(cam.height, cam.sy(water.level)) : cam.height;
    ctx.beginPath();
    ctx.rect(0, 0, cam.width, Math.max(0, bottom));
    ctx.clip();
    this.clipOutOfGround(ctx, cam);
  }

  /**
   * Restricts drawing to what is not ground. One clip for each piece of ground: where two pieces
   * overlap (a pier standing in the bed of a canal), a single even-odd path would count the
   * overlap as open, and water or rain would show inside the stone.
   */
  private clipOutOfGround(ctx: Ctx, cam: Camera): void {
    for (const poly of this.level.terrain) {
      ctx.beginPath();
      ctx.rect(-10, -10, cam.width + 20, cam.height + 20);
      for (let i = 0; i < poly.length; i++) {
        if (i === 0) ctx.moveTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
        else ctx.lineTo(cam.sx(poly[i].x), cam.sy(poly[i].y));
      }
      ctx.closePath();
      ctx.clip('evenodd');
    }
  }
}

function tintWater(color: string, tint: RGB, amount: number): string {
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return color;
  const parts = m[1].split(',').map((p) => parseFloat(p));
  return css(mix([parts[0], parts[1], parts[2]], tint, amount), parts[3] ?? 1);
}
