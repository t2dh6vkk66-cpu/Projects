import type { Camera } from './camera';
import type { Scene, ThemeDecor } from './decor';
import { levelGround, pastTheParking } from './decor-river';
import { mixHex } from './scenery';

type Ctx = CanvasRenderingContext2D;

/**
 * A cable car high over the site, seen through the haze: a cable that comes from far beyond each
 * end of the view, and a cabin that glides along it. In a gale the cabin stays where it is, and swings.
 */
function cableCar(ctx: Ctx, cam: Camera, scene: Scene): void {
  const { level, scenery } = scene;
  const { view } = level;
  const s = cam.scale;
  // Its stations are far beyond both ends of the site: only the cable and the cabin show.
  const ax = view.minX - 70;
  const bx = view.maxX + 70;
  // Where a road runs high in the view (a vehicle set down on an upper road), the cable passes well above it.
  const roof = Math.max(...level.vehicles.map((v) => v.y ?? -Infinity));
  const lift = Math.max(0, roof + 8 - (view.maxY - 4));
  const ay = view.maxY - 4 + lift;
  const by = view.maxY + 5.5 + lift;
  const sag = 4;
  const at = (u: number): [number, number] => [cam.sx(ax + (bx - ax) * u), cam.sy(ay + (by - ay) * u - sag * 4 * u * (1 - u))];
  const sky = scenery.theme.skyBottom;
  const line = mixHex('#4b5568', sky, 0.55);
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(0.75, 0.035 * s);
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const [x, y] = at(i / 48);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // The cabin: to and fro in eighty seconds; at rest near the lower station when the wind is up.
  const stormy = Math.abs(level.wind?.speed ?? 0) >= 15;
  const trip = scene.lite || stormy ? 0.3 : (scene.time % 80) / 80;
  const u = 0.3 + 0.4 * (trip < 0.5 ? trip * 2 : 2 - trip * 2);
  const [cx, cy] = at(u);
  const swing = scene.lite ? 0 : Math.sin(scene.time * (stormy ? 2.1 : 0.9)) * (stormy ? 0.22 : 0.04) + Math.max(-0.3, Math.min(0.3, scene.wind * 0.008));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(swing);
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(1, 0.07 * s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 0.9 * s);
  ctx.stroke();
  ctx.fillStyle = mixHex('#d8453b', sky, 0.35);
  ctx.beginPath();
  ctx.roundRect(-0.85 * s, 0.9 * s, 1.7 * s, 1.35 * s, 0.25 * s);
  ctx.fill();
  ctx.fillStyle = mixHex('#dbeaf2', sky, 0.3);
  ctx.fillRect(-0.62 * s, 1.1 * s, 1.24 * s, 0.5 * s);
  ctx.restore();
}

/** A mountain refuge of stone past the finish flag: a steep roof, a red shutter, a chimney that smokes into the wind. */
function refuge(ctx: Ctx, cam: Camera, scene: Scene): void {
  const at = levelGround(scene, pastTheParking(scene), 5.5);
  if (!at) return;
  const s = cam.scale;
  const x = cam.sx(at.x);
  if (x < -7 * s || x > cam.width + 7 * s) return;
  const y = cam.sy(at.y);
  const snowy = scene.scenery.look.snowCover;
  // The walls of rough stone.
  ctx.fillStyle = '#9a9ba3';
  ctx.fillRect(x - 2.2 * s, y - 2.4 * s, 4.4 * s, 2.4 * s);
  ctx.fillStyle = 'rgba(60, 62, 74, 0.28)';
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 6; k++) {
      const bx = x + (-2.2 + ((k + (row % 2) * 0.5) * 4.4) / 6) * s;
      ctx.fillRect(bx, y - (0.6 * row + 0.6) * s, 0.04 * s, 0.6 * s);
    }
    ctx.fillRect(x - 2.2 * s, y - 0.6 * (row + 1) * s, 4.4 * s, 0.04 * s);
  }
  // The roof, and the snow on it.
  ctx.fillStyle = '#5a4a44';
  ctx.beginPath();
  ctx.moveTo(x - 2.7 * s, y - 2.3 * s);
  ctx.lineTo(x, y - 4.6 * s);
  ctx.lineTo(x + 2.7 * s, y - 2.3 * s);
  ctx.closePath();
  ctx.fill();
  if (snowy) {
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.moveTo(x - 2.75 * s, y - 2.35 * s);
    ctx.lineTo(x, y - 4.75 * s);
    ctx.lineTo(x + 2.75 * s, y - 2.35 * s);
    ctx.lineTo(x + 2.3 * s, y - 2.5 * s);
    ctx.lineTo(x, y - 4.3 * s);
    ctx.lineTo(x - 2.3 * s, y - 2.5 * s);
    ctx.closePath();
    ctx.fill();
  }
  // The chimney and its smoke.
  ctx.fillStyle = '#7b7c85';
  ctx.fillRect(x + 1.0 * s, y - 4.3 * s, 0.55 * s, 1.1 * s);
  if (!scene.lite) {
    const drift = Math.max(-2.5, Math.min(2.5, scene.wind * 0.12));
    for (let k = 0; k < 4; k++) {
      const age = (scene.time * 0.35 + k / 4) % 1;
      ctx.fillStyle = `rgba(236, 240, 246, ${(0.5 * (1 - age)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x + (1.27 + drift * age * age * 2 + Math.sin(scene.time + k * 2) * 0.1) * s, y - (4.4 + age * 2.2) * s, (0.22 + age * 0.4) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The door, and a window with its red shutter.
  ctx.fillStyle = '#5b4030';
  ctx.fillRect(x - 1.5 * s, y - 1.7 * s, 0.85 * s, 1.7 * s);
  ctx.fillStyle = '#f5d98a';
  ctx.fillRect(x + 0.2 * s, y - 1.65 * s, 0.8 * s, 0.75 * s);
  ctx.fillStyle = '#c4382f';
  ctx.fillRect(x + 1.05 * s, y - 1.7 * s, 0.4 * s, 0.85 * s);
  // A signpost for walkers.
  ctx.fillStyle = '#6b5a48';
  ctx.fillRect(x - 3.45 * s, y - 1.9 * s, 0.1 * s, 1.9 * s);
  ctx.fillStyle = '#f2c230';
  ctx.beginPath();
  ctx.moveTo(x - 3.4 * s, y - 1.85 * s);
  ctx.lineTo(x - 4.3 * s, y - 1.85 * s);
  ctx.lineTo(x - 4.55 * s, y - 1.65 * s);
  ctx.lineTo(x - 4.3 * s, y - 1.45 * s);
  ctx.lineTo(x - 3.4 * s, y - 1.45 * s);
  ctx.closePath();
  ctx.fill();
}

/** What the summits add: a cable car in the distance, a refuge where the road arrives. */
export const peaksDecor: ThemeDecor = {
  far(ctx, cam, scene) {
    cableCar(ctx, cam, scene);
  },
  behind(ctx, cam, scene) {
    refuge(ctx, cam, scene);
  },
};
