import type { Camera } from './camera';
import { drawDucks } from './city-life';
import type { Scene } from './decor';
import { hashString, seeded } from './scenery';

type Ctx = CanvasRenderingContext2D;

/** Seconds between two flocks setting out, and the time one takes to cross the sky. */
const FLOCK_EVERY = 21;
const CROSSING = 17;

/** Whether birds fly over this site: by day, in fair weather, where there is air to fly in. */
export function hasBirds(scene: Scene): boolean {
  const { level } = scene;
  if (level.weather !== 'clear' && level.weather !== 'cloudy') return false;
  return level.theme !== 'moon' && level.theme !== 'citynight';
}

/**
 * Birds crossing the sky, a few at a time, in a loose V. They fly far behind the site: they are
 * placed on the screen, not in the world, and the view slides under them.
 */
export function drawBirds(ctx: Ctx, cam: Camera, scene: Scene): void {
  if (scene.lite || !hasBirds(scene)) return;
  const { level, time } = scene;
  const w = cam.width;
  const h = cam.height;
  const unit = Math.max(0.75, Math.min(1.5, h / 720));
  const seed = hashString(level.id + '/birds');
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = level.theme === 'dusk' ? 'rgba(70, 36, 58, 0.6)' : 'rgba(44, 50, 68, 0.5)';
  ctx.lineWidth = 1.5 * unit;
  ctx.beginPath();
  // The flock that has just set out, and the one before it if it is still in the sky.
  for (let k = 0; k < 2; k++) {
    const n = Math.floor(time / FLOCK_EVERY) - k;
    if (n < 0) continue;
    const age = time - n * FLOCK_EVERY;
    if (age > CROSSING) continue;
    const rnd = seeded(seed + n * 7919);
    const dir = rnd() < 0.5 ? 1 : -1;
    const count = 3 + Math.floor(rnd() * 5);
    const altitude = h * (0.09 + rnd() * 0.2);
    const climb = (rnd() - 0.5) * h * 0.08;
    const span = (5 + rnd() * 2.5) * unit;
    const p = age / CROSSING;
    const margin = count * 9 * unit + 20;
    const lead = dir > 0 ? -margin + p * (w + 2 * margin) : w + margin - p * (w + 2 * margin);
    for (let i = 0; i < count; i++) {
      const rank = Math.ceil(i / 2);
      const side = i % 2 === 0 ? 1 : -1;
      const x = lead - dir * rank * 13 * unit + Math.sin(time * 0.7 + i * 2.3) * 2 * unit;
      const y = altitude + climb * p + side * rank * 7 * unit + Math.sin(time * 1.1 + i * 1.7) * 2.5 * unit;
      if (x < -20 || x > w + 20) continue;
      // Wings beat, then glide a moment: each bird in its own time.
      const beat = Math.sin(time * 8.5 + i * 2.1 + n);
      const glide = 0.55 + 0.45 * Math.sin(time * 0.9 + i * 1.3);
      const lift = beat * glide * span * 0.6;
      ctx.moveTo(x - span, y - lift);
      ctx.quadraticCurveTo(x - span * 0.45, y - lift * 0.2 - span * 0.3, x, y);
      ctx.quadraticCurveTo(x + span * 0.45, y - lift * 0.2 - span * 0.3, x + span, y - lift);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * What lives on the water, where there is some: a duck and her brood, from one bank to the other
 * and back, by day and in fair weather. Drawn before the banks and the bridge, which pass in front.
 */
export function drawWaterLife(ctx: Ctx, cam: Camera, scene: Scene): void {
  const { level, scenery } = scene;
  if (scene.lite || !level.water || !hasBirds(scene)) return;
  // A harbour's water is for boats: no brood paddles across their channel.
  if (level.boats?.length) return;
  // Clear of the moored boat, where there is one (the city), and of the banks.
  drawDucks(ctx, cam, scene, scenery.gapMin + (level.theme === 'city' ? 4.2 : 1.6), scenery.gapMax - 1.4);
}
