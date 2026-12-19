import { finishX } from '../data/level-types';
import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import { hashString, mixHex, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** A place on the ground that is level enough to build on, and where no vehicle waits: its abscissa and height, or null. */
export function levelGround(scene: Scene, candidates: number[], width: number): { x: number; y: number } | null {
  for (const x of candidates) {
    // Not where a vehicle waits for the start: it would stand in front of it, and its name over it.
    if (scene.level.vehicles.some((v) => Math.abs(v.x - x) < width / 2 + 6)) continue;
    const y = scene.scenery.groundAt(x);
    if (!Number.isFinite(y)) continue;
    const left = scene.scenery.groundAt(x - width / 2);
    const right = scene.scenery.groundAt(x + width / 2);
    if (Math.abs(left - y) < 0.35 && Math.abs(right - y) < 0.35) return { x, y };
  }
  return null;
}

/** Places to try for a house past the place where the vehicles park, beyond the finish flag. */
export function pastTheParking(scene: Scene): number[] {
  const { level } = scene;
  const last = Math.max(finishX(level), ...level.vehicles.filter((v) => v.dir !== -1).map((v) => v.goalX));
  return [last + 8, last + 12, last + 16];
}

/** A windmill on the far bank, seen through the haze: its sails turn with the wind. */
function windmill(ctx: Ctx, cam: Camera, scene: Scene): void {
  const { level, scenery } = scene;
  // Not behind the windsock nor behind the finish flag, which stand a few metres past the bridge.
  const busy = [scenery.gapMax + 2.5, finishX(level)];
  const free = (x: number) => busy.every((b) => Math.abs(b - x) > 5);
  const last = pastTheParking(scene)[0];
  const at = levelGround(scene, [level.view.maxX - 7, level.view.maxX - 13, last + 9, last + 14, level.view.minX + 6].filter(free), 5);
  if (!at) return;
  const s = cam.scale;
  const x = cam.sx(at.x);
  if (x < -8 * s || x > cam.width + 8 * s) return;
  const y = cam.sy(at.y);
  const sky = scenery.theme.skyBottom;
  const wall = mixHex('#d9cfbd', sky, 0.45);
  const roof = mixHex('#7d5a4a', sky, 0.45);
  const wood = mixHex('#5b4a3d', sky, 0.4);
  // The tower, narrower at the top, and its cap.
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(x - 1.5 * s, y);
  ctx.lineTo(x - 1.05 * s, y - 5.2 * s);
  ctx.lineTo(x + 1.05 * s, y - 5.2 * s);
  ctx.lineTo(x + 1.5 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 1.25 * s, y - 5.2 * s);
  ctx.quadraticCurveTo(x, y - 7.4 * s, x + 1.25 * s, y - 5.2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = wood;
  ctx.fillRect(x - 0.3 * s, y - 1.5 * s, 0.6 * s, 1.5 * s);
  ctx.fillRect(x - 0.22 * s, y - 3.6 * s, 0.44 * s, 0.6 * s);
  // Four sails on a hub at the front of the cap.
  const hubX = x;
  const hubY = y - 5.5 * s;
  const turn = scene.lite ? 0.4 : scene.time * (0.25 + Math.min(1.6, Math.abs(scene.wind) * 0.05)) * (scene.wind < 0 ? -1 : 1);
  ctx.strokeStyle = wood;
  ctx.fillStyle = mixHex('#efe6d2', sky, 0.4);
  ctx.lineWidth = Math.max(1, 0.1 * s);
  for (let k = 0; k < 4; k++) {
    const a = turn + (k * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const arm = (d: number, w: number): [number, number] => [hubX + (cos * d - sin * w) * s, hubY + (sin * d + cos * w) * s];
    ctx.beginPath();
    ctx.moveTo(hubX, hubY);
    ctx.lineTo(...arm(3.4, 0));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...arm(0.9, 0.06));
    ctx.lineTo(...arm(3.4, 0.06));
    ctx.lineTo(...arm(3.4, 0.7));
    ctx.lineTo(...arm(0.9, 0.55));
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.arc(hubX, hubY, 0.16 * s, 0, Math.PI * 2);
  ctx.fill();
}

/** A fisherman's hut of planks past the finish flag: a door, a window, a rod against the wall. */
function hut(ctx: Ctx, cam: Camera, scene: Scene): void {
  const at = levelGround(scene, pastTheParking(scene), 4.5);
  if (!at) return;
  const s = cam.scale;
  const x = cam.sx(at.x);
  if (x < -6 * s || x > cam.width + 6 * s) return;
  const y = cam.sy(at.y);
  const snowy = scene.scenery.look.snowCover;
  ctx.fillStyle = '#b08558';
  ctx.fillRect(x - 1.7 * s, y - 2.3 * s, 3.4 * s, 2.3 * s);
  // The planks.
  ctx.strokeStyle = 'rgba(70, 48, 30, 0.35)';
  ctx.lineWidth = Math.max(1, 0.03 * s);
  ctx.beginPath();
  for (let k = 1; k < 8; k++) {
    ctx.moveTo(x + (-1.7 + 0.425 * k) * s, y - 2.3 * s);
    ctx.lineTo(x + (-1.7 + 0.425 * k) * s, y);
  }
  ctx.stroke();
  ctx.fillStyle = snowy ? '#f3f6fa' : '#6f4f3a';
  ctx.beginPath();
  ctx.moveTo(x - 2.1 * s, y - 2.25 * s);
  ctx.lineTo(x - 0.3 * s, y - 3.5 * s);
  ctx.lineTo(x + 2.1 * s, y - 2.25 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a372a';
  ctx.fillRect(x - 1.2 * s, y - 1.7 * s, 0.8 * s, 1.7 * s);
  ctx.fillStyle = '#cfe6f2';
  ctx.fillRect(x + 0.3 * s, y - 1.6 * s, 0.9 * s, 0.7 * s);
  ctx.strokeStyle = '#4a372a';
  ctx.lineWidth = Math.max(1, 0.06 * s);
  ctx.strokeRect(x + 0.3 * s, y - 1.6 * s, 0.9 * s, 0.7 * s);
  // A rod leaning on the wall, and its line.
  ctx.strokeStyle = '#3d3128';
  ctx.lineWidth = Math.max(1, 0.05 * s);
  ctx.beginPath();
  ctx.moveTo(x + 1.9 * s, y);
  ctx.lineTo(x + 2.6 * s, y - 3.6 * s);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(61, 49, 40, 0.5)';
  ctx.lineWidth = Math.max(0.5, 0.02 * s);
  ctx.beginPath();
  ctx.moveTo(x + 2.6 * s, y - 3.6 * s);
  ctx.quadraticCurveTo(x + 2.9 * s, y - 2 * s, x + 2.75 * s, y - 0.5 * s);
  ctx.stroke();
}

/** Tufts of reeds standing in the water at the foot of each bank: they bend with the wind. */
function reeds(ctx: Ctx, cam: Camera, scene: Scene): void {
  const { level, scenery } = scene;
  const water = level.water;
  if (!water) return;
  const s = cam.scale;
  const rnd = seeded(hashString(level.id) + 77);
  const lean = Math.max(-0.5, Math.min(0.5, scene.wind * 0.02));
  const stem = mixHex('#5e8a4a', scenery.theme.skyBottom, 0.1);
  const head = '#6b4a30';
  ctx.lineCap = 'round';
  for (const [edge, dir] of [
    [scenery.gapMin, 1],
    [scenery.gapMax, -1],
  ]) {
    for (let tuft = 0; tuft < 3; tuft++) {
      const tx = edge + dir * (0.5 + tuft * 0.9 + rnd() * 0.5);
      const stems = 4 + Math.floor(rnd() * 3);
      // Only where there is water to stand in: the bed there lies under the surface.
      const bed = scenery.groundAt(tx);
      if (!(bed < water.level - 0.2)) {
        for (let k = 0; k < stems * 3; k++) rnd();
        continue;
      }
      const sx = cam.sx(tx);
      if (sx < -3 * s || sx > cam.width + 3 * s) {
        for (let k = 0; k < stems * 3; k++) rnd();
        continue;
      }
      for (let k = 0; k < stems; k++) {
        const off = (rnd() - 0.5) * 0.7;
        const height = 0.9 + rnd() * 0.9;
        const phase = rnd() * 6;
        const sway = scene.lite ? lean : lean + Math.sin(scene.time * 1.3 + phase) * (0.03 + Math.abs(scene.wind) * 0.004);
        const x0 = cam.sx(tx + off);
        const y0 = cam.sy(water.level - 0.25);
        const x1 = x0 + Math.tan(sway) * height * s;
        const y1 = cam.sy(water.level + height);
        ctx.strokeStyle = stem;
        ctx.lineWidth = Math.max(1, 0.06 * s);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0, (y0 + y1) / 2, x1, y1);
        ctx.stroke();
        if (k % 2 === 0) {
          ctx.strokeStyle = head;
          ctx.lineWidth = Math.max(1.5, 0.14 * s);
          ctx.beginPath();
          ctx.moveTo(x1 - Math.tan(sway) * 0.1 * s, y1 + 0.12 * s);
          ctx.lineTo(x1 - Math.tan(sway) * 0.42 * s, y1 + 0.46 * s);
          ctx.stroke();
        }
      }
    }
  }
  ctx.lineCap = 'butt';
}

/** What the river adds to its banks: a windmill in the distance, a fisherman's hut, reeds in the shallows. */
export const riverDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    windmill(ctx, cam, scene);
  },
  behind(ctx, cam, scene) {
    hut(ctx, cam, scene);
    reeds(ctx, cam, scene);
  },
};
