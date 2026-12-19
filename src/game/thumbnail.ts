import type { LevelDef } from '../data/level-types';
import { Camera } from './camera';
import { DECOR, type Scene } from './decor';
import { drawAnchors, drawDesign } from './draw-structure';
import { Scenery } from './scenery';
import { THEMES } from './themes';
import { weatherLook } from './weather-look';

/** Paints a small still picture of a level's site and weather: sky, relief, water, anchors. */
export function drawThumbnail(canvas: HTMLCanvasElement, level: LevelDef): void {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || canvas.clientWidth || 160;
  const height = rect.height || canvas.clientHeight || 80;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const look = weatherLook(level.weather);
  const scenery = new Scenery(level, THEMES[level.theme], look, true);
  const cam = new Camera();
  cam.width = width;
  cam.height = height;
  // The gap and a little of each bank across the picture, with the road a little
  // below the middle: the anchors stay clear of the badges in the top corners.
  const pad = 3.5;
  let scale = width / (scenery.gapMax - scenery.gapMin + 2 * pad);
  // No anchor may be cut by the edge of the picture: a site with high towers is seen from further away.
  const above = Math.max(0, ...level.anchors.map((a) => a.y - scenery.rim)) + 1;
  const below = Math.max(0, ...level.anchors.map((a) => scenery.rim - a.y)) + 1;
  scale = Math.min(scale, (height * 0.58) / above, (height * 0.42) / below);
  cam.apply({ scale, cx: (scenery.gapMin + scenery.gapMax) / 2, cy: scenery.rim + (height * 0.08) / scale });

  const decor = DECOR[level.theme];
  const scene: Scene = { level, scenery, time: 0, simTime: 0, wind: 0, world: null, lite: true };
  scenery.drawSky(ctx, cam, 0, 0);
  scenery.drawHills(ctx, cam);
  decor?.far?.(ctx, cam, scene);
  scenery.drawGorge(ctx, cam);
  scenery.drawBackdrop(ctx, cam);
  scenery.drawTerrain(ctx, cam);
  scenery.drawRoads(ctx, cam);
  decor?.behind?.(ctx, cam, scene);
  // The bridge that is there already is part of the site.
  if (level.preset?.length) drawDesign(ctx, cam, level.preset, level.presetFloats ?? [], level.anchors, { old: true });
  drawAnchors(ctx, cam, level.anchors);
  decor?.front?.(ctx, cam, scene);
  scenery.drawWater(ctx, cam, 0, 0);
  if (look.grade) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${look.grade[0]}, ${look.grade[1]}, ${look.grade[2]})`;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  }
  decor?.lights?.(ctx, cam, scene);
  // A hint of what is falling.
  const fall = look.rain > 0 ? look.rain : look.snow;
  if (fall > 0) {
    ctx.strokeStyle = look.snow ? 'rgba(255, 255, 255, 0.95)' : 'rgba(220, 232, 248, 0.6)';
    ctx.lineCap = 'round';
    ctx.lineWidth = look.snow ? 2 : 1;
    ctx.beginPath();
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const count = Math.round(fall * (look.snow ? 26 : 40));
    for (let i = 0; i < count; i++) {
      const x = rnd() * width;
      const y = rnd() * height * 0.62;
      ctx.moveTo(x, y);
      if (look.snow) ctx.lineTo(x + 0.01, y);
      else ctx.lineTo(x - 3 - 3 * look.rain, y - 7);
    }
    ctx.stroke();
  }
}
