import { MATERIALS } from './materials';
import { HALF_WIDTH, flightAt } from './projectiles';
import type { Terrain } from './terrain';
import type { Attack, DesignMember, WaterDef } from './types';

/** Where a boulder's flight ends: the first thing it touches. */
export interface Landing {
  /** Seconds of flight, from the sling to the touch. */
  flight: number;
  /** Centre of the boulder at that instant. */
  x: number;
  y: number;
  /** The point it touches. */
  px: number;
  py: number;
  /** What it touches: a piece of the bridge, the ground, the water; null if it leaves the site without touching anything. */
  on: 'bridge' | 'ground' | 'water' | null;
  /** The piece it touches, as an index in the list of members given. */
  member: number;
}

/** Time between two looks at the flight, s: a boulder covers a few centimetres in it. */
const LOOK = 1 / 240;

/**
 * Follows a boulder along its parabola until it touches something: a member of the bridge as it
 * stands at rest, the ground, or the water. This is what the player is shown before a test, and
 * the test then does the same thing for real: `tests/projectiles.test.ts` holds them to one another.
 */
export function firstHit(attack: Attack, gravity: number, terrain: Terrain, members: DesignMember[], water: WaterDef | undefined, horizon = 14): Landing {
  const r = attack.radius;
  const at = { x: 0, y: 0 };
  const touch = { px: 0, py: 0, member: -1, on: null as Landing['on'] };

  /** How far the boulder is from touching anything when it has flown for `t` seconds: negative once it does. */
  const clearance = (t: number): number => {
    flightAt(attack, gravity, t, at);
    let best = Infinity;
    touch.on = null;
    touch.member = -1;
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const reach = r + HALF_WIDTH[MATERIALS[m.mat].index];
      if (at.x < Math.min(m.x1, m.x2) - reach - 0.5 || at.x > Math.max(m.x1, m.x2) + reach + 0.5) continue;
      const dx = m.x2 - m.x1;
      const dy = m.y2 - m.y1;
      let u = ((at.x - m.x1) * dx + (at.y - m.y1) * dy) / (dx * dx + dy * dy);
      // Past its ends a piece is met at its joint, which is a point: its thickness is that of its flanks.
      const end = u <= 0 || u >= 1;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = m.x1 + u * dx;
      const qy = m.y1 + u * dy;
      const gap = Math.hypot(at.x - qx, at.y - qy) - (end ? r : reach);
      if (gap < best) {
        best = gap;
        touch.on = 'bridge';
        touch.member = i;
        touch.px = qx;
        touch.py = qy;
      }
    }
    if (terrain.edgeCount > 0) {
      const inside = terrain.inside(at.x, at.y);
      if (terrain.nearest(at.x, at.y, inside ? 6 : r + 0.5)) {
        const gap = inside ? -terrain.nDist - r : terrain.nDist - r;
        if (gap < best) {
          best = gap;
          touch.on = 'ground';
          touch.member = -1;
          touch.px = terrain.nX;
          touch.py = terrain.nY;
        }
      }
    }
    if (water) {
      const gap = at.y - r - water.level;
      if (gap < best) {
        best = gap;
        touch.on = 'water';
        touch.member = -1;
        touch.px = at.x;
        touch.py = water.level;
      }
    }
    return best;
  };

  let before = 0;
  for (let t = LOOK; t <= horizon; t += LOOK) {
    if (clearance(t) > 0) {
      before = t;
      continue;
    }
    // It touches between two looks: close in on the instant, on whatever it touches first.
    let lo = before;
    let hi = t;
    for (let k = 0; k < 24; k++) {
      const mid = 0.5 * (lo + hi);
      if (clearance(mid) > 0) lo = mid;
      else hi = mid;
    }
    clearance(hi);
    // Where the two surfaces meet: on the face of a bar, not on its axis.
    const reach = Math.hypot(touch.px - at.x, touch.py - at.y) || 1;
    const px = touch.on === 'water' ? touch.px : at.x + ((touch.px - at.x) * r) / reach;
    const py = touch.on === 'water' ? touch.py : at.y + ((touch.py - at.y) * r) / reach;
    return { flight: hi, x: at.x, y: at.y, px, py, on: touch.on, member: touch.member };
  }
  flightAt(attack, gravity, horizon, at);
  return { flight: horizon, x: at.x, y: at.y, px: at.x, py: at.y, on: null, member: -1 };
}
