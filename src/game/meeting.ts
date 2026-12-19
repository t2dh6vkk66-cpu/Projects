import type { Vehicle } from '../sim/vehicles';
import type { Camera, Framing, Insets } from './camera';

/** Room kept around the vehicles, m: along the road, above them, and below them for what carries them. */
const AHEAD = 9;
const ABOVE = 7;
const BELOW = 8;

/**
 * Where vehicles cross a site both ways, the picture of a test is their meeting. The view holds
 * every vehicle, from the tail of the last one of each convoy: it opens on the whole site while
 * they wait on their banks, draws in as they near one another, and opens again once they have
 * passed. Never wider than `home`, the framing of the whole site, nor closer than `closest`
 * times it: the bridge they meet on stays in the picture.
 */
export function meetingFraming(cam: Camera, insets: Insets, vehicles: readonly Vehicle[], home: Framing, closest = 2.4): Framing {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of vehicles) {
    // One that has fallen is no longer part of the picture to keep.
    if (v.state === 'failed') continue;
    minX = Math.min(minX, v.x - v.spec.length / 2);
    maxX = Math.max(maxX, v.x + v.spec.length / 2);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  if (minX > maxX) return home;
  const box = cam.framing({ minX: minX - AHEAD, maxX: maxX + AHEAD, minY: minY - BELOW, maxY: maxY + ABOVE }, insets);
  const scale = Math.min(home.scale * closest, box.scale);
  if (scale <= home.scale) return home;
  // The same box at the scale allowed: its middle in the middle of the free part of the screen.
  const cx = box.cx + (cam.width / 2 - (insets.left + (cam.width - insets.left - insets.right) / 2)) * (1 / scale - 1 / box.scale);
  const cy = box.cy - (cam.height / 2 - (insets.top + (cam.height - insets.top - insets.bottom) / 2)) * (1 / scale - 1 / box.scale);
  // Barely closer than the whole site, the view is still that of the site: it slides from one to the other.
  const k = Math.min(1, (scale / home.scale - 1) / 0.25);
  return { scale, cx: home.cx + (cx - home.cx) * k, cy: home.cy + (cy - home.cy) * k };
}
