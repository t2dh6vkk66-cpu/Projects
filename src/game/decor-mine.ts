import { finishX } from '../data/level-types';
import type { Vec2 } from '../sim/types';
import { courseHeight } from '../sim/world';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import { drawInside, insideLamps, releaseInside } from './decor-mine-inside';
import type { Light } from './lighting';
import { mixHex } from './scenery';

type Ctx = CanvasRenderingContext2D;

/**
 * What a mine adds to its mountain: the mouth of the gallery the tubs come out of, timbered, in
 * its mound of rock; the ore bins on their trestle, where they are bound; lamps on posts along
 * the track. All of it stands on the ground of the course, clear of the gaps and of the flags.
 */
interface MinePlan {
  dusk: boolean;
  /** Foot of the gallery mouth, on its left. */
  portal: Vec2 | null;
  /** Foot of the ore bins, at their middle. */
  bins: Vec2 | null;
  lamps: Vec2[];
  lights?: Light[];
}

const WOOD = '#a8743f';
const WOOD_DARK = '#6f4a26';
const WOOD_LIGHT = '#c9955c';
const IRON = '#34383f';
const NIGHT = '#1b1a3c';
const LAMP_HEIGHT = 2.9;

const plans = new Map<string, MinePlan>();

function plan(scene: Scene): MinePlan {
  const { level, scenery } = scene;
  const known = plans.get(level.id);
  if (known) return known;
  const ground = (x: number) => scenery.groundAt(x);
  const flat = (x: number, half: number) => Math.abs(ground(x - half) - ground(x + half)) < 0.4 && Math.abs(ground(x) - ground(x + half)) < 0.4;
  const course = level.course;
  const onRoad = (x: number) => !course || Math.abs(ground(x) - courseHeight(course, x)) < 0.3;
  const starts = level.vehicles.filter((v) => v.dir !== -1).map((v) => v.x);
  const first = Math.min(...starts);
  const finish = finishX(level);

  // The gallery mouth: on the yard, behind the tubs that wait.
  const px = first - 9;
  const portal = level.vehicles.length && flat(px + 1.5, 4) && onRoad(px) ? { x: px, y: ground(px + 1.5) } : null;
  // The bins: past the line, where the tubs pull up.
  const bx = finish + 7.5;
  const bins = level.vehicles.length && flat(bx, 3.5) && onRoad(bx) ? { x: bx, y: ground(bx) } : null;

  // Lamps: every twenty metres or so where the track is on the ground, clear of anchors, flags and buildings.
  const lamps: Vec2[] = [];
  let last = -Infinity;
  for (let x = Math.ceil(level.view.minX) + 5; x < level.view.maxX - 3; x++) {
    if (x - last < 21) continue;
    const y = ground(x);
    if (!isFinite(y) || !onRoad(x) || Math.abs(ground(x + 1) - y) > 0.7 || Math.abs(ground(x - 1) - y) > 0.7) continue;
    if (level.anchors.some((a) => Math.abs(a.x - x) < 3.5)) continue;
    if (starts.some((s) => Math.abs(s - x) < 3.5) || Math.abs(finish - x) < 3) continue;
    // Nothing stands where a tub takes off, flies or comes down.
    if ((level.flights ?? []).some(([from, to]) => x > from - 8 && x < to + 14)) continue;
    if (portal && x > portal.x - 10 && x < portal.x + 6) continue;
    if (bins && Math.abs(x - bins.x) < 5.5) continue;
    lamps.push({ x, y });
    last = x;
  }
  const made: MinePlan = { dusk: level.theme === 'minedusk', portal, bins, lamps };
  plans.set(level.id, made);
  return made;
}

const tint = (color: string, dusk: boolean) => (dusk ? mixHex(color, NIGHT, 0.5) : color);

/** A timber: a thick line between two points of the site. */
function beam(ctx: Ctx, cam: Camera, x1: number, y1: number, x2: number, y2: number, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, width * cam.scale);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(cam.sx(x1), cam.sy(y1));
  ctx.lineTo(cam.sx(x2), cam.sy(y2));
  ctx.stroke();
}

function shape(ctx: Ctx, cam: Camera, pts: number[], fill: string | CanvasGradient, edge: string | null, width = 0.06): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i === 0) ctx.moveTo(cam.sx(pts[i]), cam.sy(pts[i + 1]));
    else ctx.lineTo(cam.sx(pts[i]), cam.sy(pts[i + 1]));
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, width * cam.scale);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/** A lantern: a small glazed box, lit after dark. */
function lantern(ctx: Ctx, cam: Camera, x: number, y: number, dusk: boolean): void {
  const s = cam.scale;
  ctx.fillStyle = dusk ? '#ffd98a' : '#e9e2cf';
  ctx.strokeStyle = tint(IRON, false);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath();
  ctx.rect(cam.sx(x - 0.11), cam.sy(y), 0.22 * s, 0.3 * s);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cam.sx(x - 0.16), cam.sy(y));
  ctx.lineTo(cam.sx(x), cam.sy(y + 0.12));
  ctx.lineTo(cam.sx(x + 0.16), cam.sy(y));
  ctx.stroke();
}

/** The mouth of the gallery: a mound of rock, a dark opening, its timber frame and a lamp under the lintel. */
function portal(ctx: Ctx, cam: Camera, scene: Scene, at: Vec2, dusk: boolean): void {
  if (cam.sx(at.x - 11) > cam.width || cam.sx(at.x + 6) < 0) return;
  const { theme } = scene.scenery;
  const { x, y } = at;
  const s = cam.scale;
  // The mound: the mountain goes on behind the yard.
  const rock = ctx.createLinearGradient(0, cam.sy(y + 7), 0, cam.sy(y));
  rock.addColorStop(0, mixHex(theme.backdrop, '#ffffff', 0.1));
  rock.addColorStop(1, mixHex(theme.backdrop, theme.backdropEdge, 0.6));
  const mound = [x - 11, y - 0.2, x - 9.6, y + 2.6, x - 8.4, y + 3.4, x - 7.2, y + 5.6, x - 4.6, y + 6.9, x - 1.6, y + 7.2, x + 0.8, y + 6.3, x + 2.6, y + 4.4, x + 3.9, y + 3.6, x + 4.6, y + 1.2, x + 5.2, y - 0.2];
  shape(ctx, cam, mound, rock, theme.backdropEdge, 0.08);
  // Moss on its back.
  ctx.strokeStyle = scene.scenery.look.snowCover ? '#f7fafd' : theme.turf;
  ctx.lineWidth = Math.max(2, s * 0.32);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cam.sx(x - 7.2), cam.sy(y + 5.6));
  ctx.lineTo(cam.sx(x - 4.6), cam.sy(y + 6.9));
  ctx.lineTo(cam.sx(x - 1.6), cam.sy(y + 7.2));
  ctx.lineTo(cam.sx(x + 0.8), cam.sy(y + 6.3));
  ctx.stroke();
  // The opening, darker towards the inside.
  const dark = ctx.createLinearGradient(cam.sx(x + 0.2), 0, cam.sx(x + 3.4), 0);
  dark.addColorStop(0, '#0d0f14');
  dark.addColorStop(1, '#2a2d36');
  shape(ctx, cam, [x + 0.3, y, x + 0.3, y + 2.6, x + 3.3, y + 2.6, x + 3.3, y], dark, null);
  // Props inside, seen in the dark.
  if (!scene.lite) {
    beam(ctx, cam, x + 1.3, y, x + 1.3, y + 2.6, 0.12, 'rgba(120, 90, 60, 0.35)');
    beam(ctx, cam, x + 0.3, y + 2.3, x + 1.3, y + 2.3, 0.1, 'rgba(120, 90, 60, 0.3)');
  }
  // The frame: two posts that lean in a little, a lintel that overhangs, two braces.
  const wood = tint(WOOD, dusk);
  const woodDark = tint(WOOD_DARK, dusk);
  beam(ctx, cam, x + 0.1, y, x + 0.4, y + 2.75, 0.34, woodDark);
  beam(ctx, cam, x + 3.5, y, x + 3.2, y + 2.75, 0.34, wood);
  beam(ctx, cam, x - 0.25, y + 2.9, x + 3.85, y + 2.9, 0.38, wood);
  beam(ctx, cam, x + 0.45, y + 2.05, x + 1.1, y + 2.72, 0.16, woodDark);
  beam(ctx, cam, x + 3.15, y + 2.05, x + 2.5, y + 2.72, 0.16, woodDark);
  ctx.strokeStyle = tint(WOOD_LIGHT, dusk);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(cam.sx(x - 0.2), cam.sy(y + 3.02));
  ctx.lineTo(cam.sx(x + 3.8), cam.sy(y + 3.02));
  ctx.stroke();
  lantern(ctx, cam, x + 1.8, y + 2.25, dusk);
}

/** The ore bins: a plank hopper on a braced trestle, under a small roof, with its chute. */
function bins(ctx: Ctx, cam: Camera, scene: Scene, at: Vec2, dusk: boolean): void {
  if (cam.sx(at.x - 4) > cam.width || cam.sx(at.x + 4) < 0) return;
  const { x, y } = at;
  const s = cam.scale;
  const wood = tint(WOOD, dusk);
  const woodDark = tint(WOOD_DARK, dusk);
  const woodLight = tint(WOOD_LIGHT, dusk);
  // The trestle.
  for (const px of [-2.2, -0.75, 0.75, 2.2]) beam(ctx, cam, x + px, y, x + px, y + 3.3, 0.2, px < 0 ? woodDark : wood);
  beam(ctx, cam, x - 2.2, y + 0.3, x - 0.75, y + 3.0, 0.12, woodDark);
  beam(ctx, cam, x + 2.2, y + 0.3, x + 0.75, y + 3.0, 0.12, woodDark);
  beam(ctx, cam, x - 0.75, y + 0.3, x + 0.75, y + 3.0, 0.12, woodDark);
  beam(ctx, cam, x - 2.5, y + 3.3, x + 2.5, y + 3.3, 0.24, wood);
  // The hopper: plank sides, narrower at the bottom.
  shape(ctx, cam, [x - 2.7, y + 5.6, x + 2.7, y + 5.6, x + 2.2, y + 3.4, x - 2.2, y + 3.4], wood, woodDark, 0.06);
  if (!scene.lite) {
    ctx.strokeStyle = 'rgba(70, 42, 18, 0.35)';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath();
    for (const h of [3.95, 4.5, 5.05]) {
      ctx.moveTo(cam.sx(x - 2.2 - (0.5 * (h - 3.4)) / 2.2), cam.sy(y + h));
      ctx.lineTo(cam.sx(x + 2.2 + (0.5 * (h - 3.4)) / 2.2), cam.sy(y + h));
    }
    ctx.stroke();
  }
  // Ore heaped in it.
  shape(ctx, cam, [x - 2.4, y + 5.6, x - 1.2, y + 6.15, x - 0.2, y + 6.0, x + 0.9, y + 6.3, x + 2.4, y + 5.6], tint('#5c5f6b', dusk), null);
  // The roof, on two posts.
  beam(ctx, cam, x - 2.6, y + 5.6, x - 2.6, y + 7.2, 0.14, woodDark);
  beam(ctx, cam, x + 2.6, y + 5.6, x + 2.6, y + 7.2, 0.14, woodDark);
  shape(ctx, cam, [x - 3.3, y + 7.1, x, y + 8.0, x + 3.3, y + 7.1, x + 3.3, y + 7.35, x, y + 8.25, x - 3.3, y + 7.35], tint('#7d4b3a', dusk), tint('#4f2c22', dusk), 0.05);
  // The chute, towards the valley.
  shape(ctx, cam, [x + 2.2, y + 3.9, x + 3.7, y + 2.9, x + 3.7, y + 2.6, x + 2.2, y + 3.5], woodLight, woodDark, 0.05);
}

function lampPost(ctx: Ctx, cam: Camera, at: Vec2, dusk: boolean): void {
  const x = cam.sx(at.x);
  if (x < -3 * cam.scale || x > cam.width + 3 * cam.scale) return;
  beam(ctx, cam, at.x, at.y, at.x, at.y + LAMP_HEIGHT, 0.13, tint(WOOD_DARK, dusk));
  beam(ctx, cam, at.x, at.y + LAMP_HEIGHT - 0.08, at.x + 0.55, at.y + LAMP_HEIGHT - 0.08, 0.09, tint(WOOD_DARK, dusk));
  lantern(ctx, cam, at.x + 0.5, at.y + LAMP_HEIGHT - 0.52, dusk);
}

let glow: HTMLCanvasElement | null = null;

/** The glow of a lamp in a drift, painted once. */
function glowPicture(): HTMLCanvasElement | null {
  if (glow || typeof document === 'undefined') return glow;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 206, 130, 0.42)');
  g.addColorStop(0.3, 'rgba(255, 176, 96, 0.13)');
  g.addColorStop(1, 'rgba(255, 160, 80, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  glow = canvas;
  return canvas;
}

export const mineDecor: ThemeDecor = {
  release: releaseInside,

  behind(ctx, cam, scene) {
    const mine = plan(scene);
    drawInside(ctx, cam, scene);
    if (mine.portal) portal(ctx, cam, scene, mine.portal, mine.dusk);
    if (mine.bins) bins(ctx, cam, scene, mine.bins, mine.dusk);
    for (const at of mine.lamps) lampPost(ctx, cam, at, mine.dusk);
  },

  lamps(scene) {
    const mine = plan(scene);
    if (!mine.dusk) return [];
    return (mine.lights ??= [
      ...mine.lamps.map((l) => ({ x: l.x + 0.5, y: l.y + LAMP_HEIGHT - 0.4, reach: 6, power: 0.75 })),
      ...(mine.portal ? [{ x: mine.portal.x + 1.8, y: mine.portal.y + 2.3, reach: 5, power: 0.7 }] : []),
    ]);
  },

  lights(ctx, cam, scene) {
    const mine = plan(scene);
    if (!mine.dusk || scene.lite) return;
    const s = cam.scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.lamps!(scene)) {
      const x = cam.sx(l.x);
      if (x < -6 * s || x > cam.width + 6 * s) continue;
      const y = cam.sy(l.y);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 4.5 * s);
      glow.addColorStop(0, 'rgba(255, 206, 120, 0.5)');
      glow.addColorStop(0.25, 'rgba(255, 180, 96, 0.17)');
      glow.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s);
    }
    // The lamps of the drifts, inside the mountain: what the dusk has dimmed of them is given back.
    const halo = glowPicture();
    if (halo) {
      for (const l of insideLamps(scene)) {
        const x = cam.sx(l.x);
        const y = cam.sy(l.y);
        if (x < -3 * s || x > cam.width + 3 * s || y < -3 * s || y > cam.height + 3 * s) continue;
        ctx.drawImage(halo, x - 2.6 * s, y - 2.6 * s, 5.2 * s, 5.2 * s);
      }
    }
    ctx.restore();
  },
};
