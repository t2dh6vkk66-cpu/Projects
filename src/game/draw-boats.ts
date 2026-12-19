import type { BoatId } from '../sim/types';
import { mixHex } from './scenery';

type Ctx = CanvasRenderingContext2D;

/**
 * The boats of the harbour, seen from the bow (or from the stern, for one that sails away).
 *
 * A boat is painted in slices across its length: its hull as it meets the eye, then what stands
 * further along it, its wheelhouse, its mast, its funnel. Each slice says how far it is from the
 * end of the boat that is nearest the viewer, and the caller draws the furthest first, each as
 * small and as high on the picture as its distance makes it: a boat that comes on is seen in
 * depth, its stern still far when its bow is near.
 *
 * Each slice is painted in metres, y upwards, from the point where the waterline crosses the
 * centreline. Slice upon slice at full size, the picture stays inside the outline the engine
 * tests (`BOAT_SPECS[id].shape`): what the player sees touch the bridge is what the engine says
 * has touched it.
 */
export interface BoatLook {
  /** Seen from the stern: it sails away from the viewer. */
  stern: boolean;
  /** Seconds, for what flutters and what steams. */
  time: number;
  /** Lamps lit, colours sunk into the evening. */
  night: boolean;
  /** Wind along x, m/s: which way flags and smoke go. */
  wind: number;
  /** A still, small picture (a badge): nothing moves. */
  still?: boolean;
}

const NIGHT = '#1b1f45';

/** A colour as the hour has it. */
const shade = (color: string, look: BoatLook, amount = 0.5): string => (look.night ? mixHex(color, NIGHT, amount) : color);

function path(ctx: Ctx, pts: number[], close = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  if (close) ctx.closePath();
}

function fill(ctx: Ctx, color: string, pts: number[]): void {
  path(ctx, pts);
  ctx.fillStyle = color;
  ctx.fill();
}

function box(ctx: Ctx, color: string, x1: number, y1: number, x2: number, y2: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
}

function line(ctx: Ctx, color: string, width: number, pts: number[]): void {
  path(ctx, pts, false);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function disc(ctx: Ctx, color: string, x: number, y: number, r: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A hull seen end on: from the rail on one side, round under the keel, to the rail on the other. `full` says how square its bilge is. */
function hull(ctx: Ctx, half: number, rail: number, keel: number, bottom: number, full: number): void {
  ctx.beginPath();
  ctx.moveTo(-half, rail);
  ctx.bezierCurveTo(-half * (0.98 - 0.1 * (1 - full)), rail - (rail - keel) * (0.45 + 0.4 * full), -bottom - (half - bottom) * full, keel, -bottom * 0.5, keel);
  ctx.lineTo(bottom * 0.5, keel);
  ctx.bezierCurveTo(bottom + (half - bottom) * full, keel, half * (0.98 - 0.1 * (1 - full)), rail - (rail - keel) * (0.45 + 0.4 * full), half, rail);
  ctx.closePath();
}

/** A flag on its staff at (x, y), `w` long and `h` high, flying with the wind: three bands of colour from the hoist out. */
function flag(ctx: Ctx, x: number, y: number, w: number, h: number, colors: string[], look: BoatLook, phase = 0): void {
  const way = look.wind < -0.3 ? -1 : 1;
  const t = look.still ? 0.9 : look.time * 5.5 + phase;
  const wave = (u: number) => Math.sin(t - u * 4.5) * h * 0.22 * u;
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    const u0 = i / n;
    const u1 = (i + 1) / n;
    ctx.beginPath();
    ctx.moveTo(x + way * w * u0, y + wave(u0));
    ctx.lineTo(x + way * w * u1, y + wave(u1));
    ctx.lineTo(x + way * w * u1, y - h + wave(u1));
    ctx.lineTo(x + way * w * u0, y - h + wave(u0));
    ctx.closePath();
    ctx.fillStyle = colors[i];
    ctx.fill();
  }
}

const TRICOLOUR = ['#2a4da0', '#f4f1e8', '#d23a34'];

/** A porthole or a window that is lit once night falls. */
const glass = (look: BoatLook): string => (look.night ? '#ffd98a' : '#2c3b4d');

/** The side lights of a boat that comes towards the viewer: red on her port side, which is the viewer's right; green on the other. Seen from astern, a single white light. */
function sideLights(ctx: Ctx, look: BoatLook, x: number, y: number, r: number, sternY = y): void {
  if (look.stern) {
    disc(ctx, look.night ? '#fff6d8' : '#e9e4d2', 0, sternY, r);
    return;
  }
  disc(ctx, look.night ? '#ff5a4d' : '#c8372f', x, y, r);
  disc(ctx, look.night ? '#5dff9b' : '#2f9a5a', -x, y, r);
}

/** A slice of a boat: how far along the boat it stands, and what it looks like. */
export interface BoatPart {
  /** Metres from the bow, for a boat seen from the bow; from the stern, for one seen from astern. */
  bow: number;
  stern: number;
  paint(ctx: Ctx, look: BoatLook): void;
}

const yacht: BoatPart[] = [
  {
    bow: 0,
    stern: 0,
    paint(ctx, look) {
      const white = shade('#f7f4ec', look, 0.42);
      const navy = shade('#1d3f7a', look);
      // Hull: navy topsides under a white rail, red paint below the waterline, the fin of the keel.
      box(ctx, shade('#2a2f3a', look), -0.13, -1.9, 0.13, -0.5);
      hull(ctx, 1.8, 0.95, -0.55, 0.5, 0.35);
      ctx.fillStyle = navy;
      ctx.fill();
      ctx.save();
      ctx.clip();
      box(ctx, shade('#b8352f', look), -2, -0.7, 2, -0.06);
      box(ctx, white, -2, -0.06, 2, 0.05);
      box(ctx, white, -2, 0.66, 2, 0.78);
      // The shadow of the flare, under the rail.
      box(ctx, 'rgba(6, 12, 40, 0.22)', -2, 0.05, 0, 0.95);
      ctx.restore();
      if (look.stern) {
        // The transom, with the rudder under it.
        fill(ctx, shade('#ece8dc', look, 0.42), [-1.25, 0.9, 1.25, 0.9, 0.95, 0.12, -0.95, 0.12]);
        box(ctx, navy, -0.5, 0.42, 0.5, 0.56);
        disc(ctx, look.night ? '#fff6d8' : '#e9e4d2', 0, 1.0, 0.09);
      } else {
        // The stem, and the pulpit at the bow.
        line(ctx, 'rgba(255, 255, 255, 0.35)', 0.06, [0, 0.95, 0, -0.45]);
        line(ctx, shade('#c9d2dc', look), 0.05, [-0.55, 0.95, -0.5, 1.5, 0.5, 1.5, 0.55, 0.95]);
      }
      box(ctx, shade('#c9a36b', look), -1.8, 0.88, 1.8, 0.97);
    },
  },
  {
    // Whoever is at the helm, in oilskins, and the ensign on its staff.
    bow: 9.2,
    stern: 1.3,
    paint(ctx, look) {
      fill(ctx, shade('#f2c230', look, 0.3), [-0.55, 1.1, -0.05, 1.1, -0.12, 1.85, -0.48, 1.85]);
      disc(ctx, shade('#e8b48c', look, 0.3), -0.3, 2.02, 0.17);
      flag(ctx, 1.2, 2.3, 0.95, 0.6, TRICOLOUR, look, 0.4);
    },
  },
  {
    // The coachroof and its windows.
    bow: 3.4,
    stern: 4.4,
    paint(ctx, look) {
      fill(ctx, shade('#e6e2d6', look, 0.42), [-1, 0.95, 1, 0.95, 0.8, 1.55, -0.8, 1.55]);
      box(ctx, glass(look), -0.72, 1.12, -0.18, 1.38);
      box(ctx, glass(look), 0.18, 1.12, 0.72, 1.38);
      if (!look.stern) sideLights(ctx, look, 0.62, 1.52, 0.09);
    },
  },
  {
    // Mast, spreaders, shrouds, and the sails furled for the harbour.
    bow: 4.3,
    stern: 6.6,
    paint(ctx, look) {
      line(ctx, shade('#5d6876', look), 0.035, [0, 12.8, -1.15, 7, -1.55, 0.95]);
      line(ctx, shade('#5d6876', look), 0.035, [0, 12.8, 1.15, 7, 1.55, 0.95]);
      box(ctx, shade('#4a5464', look), -0.12, 1.55, 0.12, 13);
      box(ctx, shade('#4a5464', look), -1.15, 6.9, 1.15, 7.1);
      // The boom end on, with the mainsail lashed along it under its cover.
      fill(ctx, shade('#d8572a', look), [-0.34, 2.35, 0.34, 2.35, 0.26, 2.95, -0.26, 2.95]);
      // The jib rolled up on its stay, in front of the mast: white, with the band that keeps the sun off it.
      if (!look.stern) {
        box(ctx, shade('#f2efe6', look, 0.42), -0.1, 1.6, 0.1, 11.6);
        box(ctx, shade('#d8572a', look), -0.1, 1.6, -0.02, 11.6);
      }
      // Masthead: the wind vane, a pennant under the spreader, the steaming light.
      line(ctx, shade('#3a4452', look), 0.04, [-0.25, 12.95, 0.25, 12.95]);
      flag(ctx, 1.05, 6.85, 0.75, 0.42, ['#d23a34', '#d23a34', '#f4f1e8'], look, 1.3);
      disc(ctx, look.night ? '#fff6d8' : '#e9e4d2', 0, 5.4, 0.08);
    },
  },
];

const barge: BoatPart[] = [
  {
    bow: 0,
    stern: 0,
    paint(ctx, look) {
      // A full, blunt hull: black, with a band of red lead along the rail.
      hull(ctx, 2.5, 1, -1.4, 1.6, 0.9);
      ctx.fillStyle = shade('#262a33', look);
      ctx.fill();
      ctx.save();
      ctx.clip();
      box(ctx, shade('#7c2b26', look), -3, -1.5, 3, -0.1);
      box(ctx, shade('#a3372f', look), -3, 0.62, 3, 1);
      box(ctx, shade('#f0ebdd', look, 0.42), -3, 0.52, 3, 0.62);
      ctx.restore();
      if (look.stern) {
        // The rudder head and the name board.
        box(ctx, shade('#3a3f4b', look), -0.14, -0.9, 0.14, 0.5);
        box(ctx, shade('#f0ebdd', look, 0.42), -0.95, 0.12, 0.95, 0.4);
      } else {
        // The stem bar, an anchor on each bow.
        box(ctx, shade('#3a3f4b', look), -0.08, -0.6, 0.08, 1);
        for (const s of [-1, 1]) {
          disc(ctx, shade('#14161c', look), s * 1.45, 0.3, 0.2);
          line(ctx, shade('#8b9099', look), 0.08, [s * 1.45, 0.3, s * 1.45, -0.05, s * 1.25, -0.2]);
          line(ctx, shade('#8b9099', look), 0.08, [s * 1.45, -0.05, s * 1.65, -0.2]);
        }
        flag(ctx, 0, 1.55, 0.6, 0.38, TRICOLOUR, look, 2.2);
      }
      // The mooring bitts.
      box(ctx, shade('#14161c', look), -2.05, 1, -1.8, 1.22);
      box(ctx, shade('#14161c', look), 1.8, 1, 2.05, 1.22);
    },
  },
  {
    // The hold under its tarpaulin.
    bow: 5,
    stern: 9,
    paint(ctx, look) {
      fill(ctx, shade('#55705f', look), [-1.6, 1, 1.6, 1, 1.45, 1.55, -1.45, 1.55]);
      line(ctx, 'rgba(0, 0, 0, 0.18)', 0.05, [-1.5, 1.28, 1.5, 1.28]);
    },
  },
  {
    // The wheelhouse, aft, windows all round; on its roof the horn, the lowered mast, the radar.
    bow: 31,
    stern: 4,
    paint(ctx, look) {
      fill(ctx, shade('#f0ebdd', look, 0.42), [-1.45, 1.0, 1.45, 1.0, 1.45, 3.1, -1.45, 3.1]);
      box(ctx, shade('#8b2f2a', look), -1.45, 1.55, 1.45, 1.78);
      for (let i = 0; i < 3; i++) box(ctx, glass(look), -1.22 + i * 0.86, 2.08, -0.5 + i * 0.86, 2.8);
      fill(ctx, shade('#3a3f4b', look), [-1.6, 3.05, 1.6, 3.05, 1.45, 3.22, -1.45, 3.22]);
      box(ctx, shade('#c9d2dc', look), -0.88, 3.2, 0.3, 3.3);
      box(ctx, shade('#d9822b', look), 0.45, 3.2, 0.85, 3.4);
      if (look.stern) flag(ctx, 1.3, 3.05, 0.8, 0.5, TRICOLOUR, look, 2.2);
      sideLights(ctx, look, 1.36, 2.92, 0.1, 1.9);
    },
  },
];

const trawler: BoatPart[] = [
  {
    bow: 0,
    stern: 0,
    paint(ctx, look) {
      // A high flared bow: blue topsides over red bottom paint, a white strake under the rail.
      hull(ctx, 3.2, 1.8, -2.2, 1.2, 0.55);
      ctx.fillStyle = shade('#1e6fb8', look);
      ctx.fill();
      ctx.save();
      ctx.clip();
      box(ctx, shade('#a8332c', look), -4, -2.4, 4, -0.12);
      box(ctx, shade('#f4f1e8', look, 0.42), -4, 1.28, 4, 1.46);
      box(ctx, 'rgba(10, 20, 50, 0.13)', -4, -0.12, 0, 1.28);
      ctx.restore();
      if (look.stern) {
        // The trawl gallows and the net drum over the stern.
        box(ctx, shade('#d9822b', look), -2.2, 1.8, -1.95, 3.6);
        box(ctx, shade('#d9822b', look), 1.95, 1.8, 2.2, 3.6);
        box(ctx, shade('#d9822b', look), -2.2, 3.4, 2.2, 3.6);
        fill(ctx, shade('#3f8f6b', look), [-1.3, 1.8, 1.3, 1.8, 1.1, 2.7, -1.1, 2.7]);
      } else {
        line(ctx, 'rgba(10, 20, 50, 0.3)', 0.07, [0, 1.8, 0, -1.9]);
        // Her number, as a fishing boat carries it on each bow.
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(ctx, shade('#f4f1e8', look, 0.42), s * (1.15 + i * 0.3) - 0.09, 0.55, s * (1.15 + i * 0.3) + 0.09, 0.95);
      }
      box(ctx, shade('#14365c', look), -3.2, 1.72, 3.2, 1.86);
    },
  },
  {
    // The wheelhouse, and a lifebuoy on its front.
    bow: 5,
    stern: 12,
    paint(ctx, look) {
      fill(ctx, shade('#f4f1e8', look, 0.42), [-1.75, 1.8, 1.75, 1.8, 1.75, 4.4, -1.75, 4.4]);
      for (let i = 0; i < 3; i++) box(ctx, glass(look), -1.45 + i * 1.02, 3.1, -0.57 + i * 1.02, 3.95);
      fill(ctx, shade('#14365c', look), [-1.9, 4.28, 1.9, 4.28, 1.7, 4.48, -1.7, 4.48]);
      ctx.strokeStyle = shade('#e8632c', look);
      ctx.lineWidth = 0.13;
      ctx.beginPath();
      ctx.arc(1.15, 2.45, 0.27, 0, Math.PI * 2);
      ctx.stroke();
      sideLights(ctx, look, 1.6, 4.1, 0.12, 2.1);
    },
  },
  {
    // Mast, crosstree with its lights and aerials, stays down to the rail.
    bow: 8.5,
    stern: 13.5,
    paint(ctx, look) {
      line(ctx, shade('#55606e', look), 0.04, [-2.1, 6.4, -2.9, 1.85]);
      line(ctx, shade('#55606e', look), 0.04, [2.1, 6.4, 2.9, 1.85]);
      box(ctx, shade('#d9822b', look), -0.15, 4.4, 0.15, 9);
      box(ctx, shade('#d9822b', look), -2.1, 6.3, 2.1, 6.5);
      box(ctx, shade('#f4f1e8', look, 0.42), -0.75, 7.45, 0.75, 7.62);
      disc(ctx, look.night ? '#fff6d8' : '#e9e4d2', 0, 8.55, 0.13);
      disc(ctx, look.night ? '#5dff9b' : '#2f9a5a', 0, 6.9, 0.12);
      flag(ctx, 0.15, 8.95, 0.9, 0.5, TRICOLOUR, look, 0.8);
    },
  },
];

const tallship: BoatPart[] = [
  {
    bow: 0,
    stern: 0,
    paint(ctx, look) {
      const black = shade('#1e222b', look);
      // The hull: black, a white band with gun ports painted on it, copper below.
      hull(ctx, 4.3, 2.4, -3, 1.3, 0.5);
      ctx.fillStyle = black;
      ctx.fill();
      ctx.save();
      ctx.clip();
      box(ctx, shade('#7a4a3a', look), -5, -3.2, 5, -0.15);
      box(ctx, shade('#f2efe6', look, 0.42), -5, 0.85, 5, 1.55);
      for (let i = -3; i <= 3; i++) if (i !== 0 || look.stern) box(ctx, black, i * 1.05 - 0.22, 1.0, i * 1.05 + 0.22, 1.4);
      box(ctx, shade('#d9a441', look), -5, 2.14, 5, 2.4);
      ctx.restore();
      if (look.stern) {
        // The stern gallery: a row of lit windows under a gilded rail.
        fill(ctx, shade('#2b303b', look), [-2.4, 2.35, 2.4, 2.35, 2.0, 0.4, -2.0, 0.4]);
        for (let i = 0; i < 5; i++) box(ctx, glass(look), -1.6 + i * 0.7, 1.05, -1.2 + i * 0.7, 1.75);
        box(ctx, shade('#d9a441', look), -2.2, 1.95, 2.2, 2.1);
      } else {
        // The bowsprit comes straight at the viewer: a spar end, and the catheads either side.
        disc(ctx, shade('#6b4a2f', look), 0, 3.05, 0.3);
        disc(ctx, shade('#d9a441', look), 0, 3.05, 0.13);
        for (const s of [-1, 1]) line(ctx, shade('#8b9099', look), 0.1, [s * 2.3, 1.95, s * 2.3, 1.3, s * 2.0, 1.1]);
      }
      sideLights(ctx, look, 3.3, 2.6, 0.14, 2.6);
    },
  },
  {
    // The foremast and its three square sails, each under its yard, bellying in the wind; the stays of the jibs climb to it from the bowsprit.
    bow: 9,
    stern: 8,
    paint(ctx, look) {
      const cream = shade('#f3ead2', look, 0.38);
      const creamDark = shade('#dfd3b2', look, 0.38);
      const spar = shade('#6b4a2f', look);
      if (!look.stern) {
        line(ctx, shade('#8f99a6', look), 0.04, [-0.55, 2.9, 0, 15.2, 0.55, 2.9]);
        fill(ctx, creamDark, [0, 14.6, -0.75, 3.4, 0.75, 3.4]);
      }
      box(ctx, spar, -0.22, 2.4, 0.22, 19);
      const sail = (y0: number, y1: number, w0: number, w1: number) => {
        const belly = (y1 - y0) * 0.16;
        ctx.beginPath();
        ctx.moveTo(-w1, y1);
        ctx.lineTo(w1, y1);
        ctx.quadraticCurveTo(w0 - 0.05, (y0 + y1) / 2, w0, y0);
        ctx.quadraticCurveTo(0, y0 + belly, -w0, y0);
        ctx.quadraticCurveTo(-w0 + 0.05, (y0 + y1) / 2, -w1, y1);
        ctx.closePath();
        ctx.fillStyle = cream;
        ctx.fill();
        ctx.save();
        ctx.clip();
        // The seams of the cloths, and the shade on the lee side.
        ctx.strokeStyle = creamDark;
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        for (let x = -Math.floor(w0); x <= w0; x += 0.9) {
          ctx.moveTo(x, y0);
          ctx.lineTo(x * (w1 / w0), y1);
        }
        ctx.stroke();
        box(ctx, 'rgba(90, 70, 30, 0.1)', -w0, y0, 0, y1);
        ctx.restore();
        box(ctx, spar, -w1, y1 - 0.09, w1, y1 + 0.09);
      };
      sail(5.7, 9.0, 5.3, 4.7);
      sail(9.35, 12.7, 4.6, 3.95);
      sail(13.05, 16.3, 3.85, 3.2);
      // Braces from the yard arms, the masthead and its pennant.
      line(ctx, shade('#8f99a6', look), 0.035, [-4.7, 9, -4.1, 2.4]);
      line(ctx, shade('#8f99a6', look), 0.035, [4.7, 9, 4.1, 2.4]);
      flag(ctx, 0.2, 18.95, 1.5, 0.55, TRICOLOUR, look, 0.2);
    },
  },
];

const CONTAINERS = ['#b5482f', '#2f6fa8', '#d9a13a', '#4d8a5a', '#8a8f99', '#c9552e', '#3a7f8c', '#e9e2d0'];

const coaster: BoatPart[] = [
  {
    bow: 0,
    stern: 0,
    paint(ctx, look) {
      // A wall of a bow: navy, red boot-top, the bulb under the water, the anchors in their pockets.
      hull(ctx, 5.6, 3.2, -3.6, 3.2, 0.8);
      ctx.fillStyle = shade('#27466e', look);
      ctx.fill();
      ctx.save();
      ctx.clip();
      box(ctx, shade('#a8332c', look), -6, -3.8, 6, -0.15);
      box(ctx, 'rgba(8, 16, 40, 0.16)', -6, -0.15, 0, 3.2);
      box(ctx, shade('#f4f1e8', look, 0.42), -6, 2.86, 6, 3.02);
      ctx.restore();
      if (look.stern) {
        // The square stern, its name, the rudder under it.
        fill(ctx, shade('#1d3557', look), [-4.3, 3.1, 4.3, 3.1, 3.9, 0.3, -3.9, 0.3]);
        box(ctx, shade('#f4f1e8', look, 0.42), -1.6, 1.3, 1.6, 1.62);
        box(ctx, shade('#3a3f4b', look), -0.2, -2.6, 0.2, 0.3);
      } else {
        line(ctx, 'rgba(8, 16, 40, 0.3)', 0.1, [0, 3.2, 0, -1.2]);
        ctx.fillStyle = shade('#a8332c', look);
        ctx.beginPath();
        ctx.ellipse(0, -1.9, 0.95, 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const s of [-1, 1]) {
          disc(ctx, shade('#14213a', look), s * 3.3, 1.55, 0.42);
          line(ctx, shade('#9aa1ab', look), 0.14, [s * 3.3, 1.7, s * 3.3, 0.95, s * 2.9, 0.7]);
          line(ctx, shade('#9aa1ab', look), 0.14, [s * 3.3, 0.95, s * 3.7, 0.7]);
          // Draught marks.
          for (let i = 0; i < 4; i++) box(ctx, shade('#f4f1e8', look, 0.42), s * 0.55 - 0.12, 0.2 + i * 0.5, s * 0.55 + 0.12, 0.34 + i * 0.5);
        }
      }
      box(ctx, shade('#f4f1e8', look, 0.42), -5.6, 3.12, 5.6, 3.26);
    },
  },
  {
    // Two tiers of containers, four abreast: their corrugations, their doors.
    bow: 9,
    stern: 15,
    paint(ctx, look) {
      for (let tier = 0; tier < 2; tier++) {
        for (let i = 0; i < 4; i++) {
          const x = -4.9 + i * 2.46;
          const y = 3.26 + tier * 2.56;
          box(ctx, shade(CONTAINERS[(i * 3 + tier * 5 + (look.stern ? 2 : 0)) % CONTAINERS.length], look, 0.45), x, y, x + 2.38, y + 2.5);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
          ctx.lineWidth = 0.05;
          ctx.beginPath();
          for (let k = 1; k < 8; k++) {
            ctx.moveTo(x + k * 0.3, y + 0.12);
            ctx.lineTo(x + k * 0.3, y + 2.38);
          }
          ctx.stroke();
          box(ctx, 'rgba(255, 255, 255, 0.16)', x, y + 2.3, x + 2.38, y + 2.5);
          box(ctx, 'rgba(0, 0, 0, 0.3)', x + 1.16, y + 0.1, x + 1.22, y + 2.4);
        }
      }
    },
  },
  {
    // The bridge, aft, seen over the boxes: a white block with a row of windows; the funnel and the mast behind it.
    bow: 50,
    stern: 5,
    paint(ctx, look) {
      fill(ctx, shade('#f4f1e8', look, 0.42), [-3.1, 3.26, 3.1, 3.26, 2.9, 11.4, -2.9, 11.4]);
      box(ctx, glass(look), -2.6, 10.1, 2.6, 10.85);
      for (let i = 1; i < 6; i++) box(ctx, shade('#f4f1e8', look, 0.42), -2.6 + i * 0.867 - 0.05, 10.1, -2.6 + i * 0.867 + 0.05, 10.85);
      box(ctx, shade('#d9dfe6', look, 0.42), -3.0, 9.55, 3.0, 9.72);
      for (let i = 0; i < 3; i++) box(ctx, glass(look), -2.2, 4.4 + i * 1.6, 2.2, 4.9 + i * 1.6);
      // Funnel and mast: the company's band, the radar scanner turning, the lights.
      box(ctx, shade('#d9822b', look), -0.35, 11.4, 0.35, 12.7);
      box(ctx, shade('#20242c', look), -0.35, 12.7, 0.35, 13.1);
      box(ctx, shade('#55606e', look), -0.08, 13.1, 0.08, 13.5);
      const turn = look.still ? 0.7 : Math.cos(look.time * 2.2);
      box(ctx, shade('#f4f1e8', look, 0.42), -0.33 * Math.abs(turn) - 0.02, 13.2, 0.33 * Math.abs(turn) + 0.02, 13.33);
      disc(ctx, look.night ? '#fff6d8' : '#e9e4d2', 0, 12.9, 0.13);
      sideLights(ctx, look, 2.7, 9.3, 0.15, 4.0);
    },
  },
];

const PARTS: Record<BoatId, BoatPart[]> = { yacht, barge, trawler, tallship, coaster };
const ordered = new Map<string, BoatPart[]>();

/** The slices of a boat as they are to be drawn: the furthest from the viewer first. */
export function boatParts(id: BoatId, stern: boolean): BoatPart[] {
  const key = id + (stern ? '/stern' : '/bow');
  let list = ordered.get(key);
  if (!list) {
    list = PARTS[id].slice().sort((a, b) => (stern ? b.stern - a.stern : b.bow - a.bow));
    ordered.set(key, list);
  }
  return list;
}

/** Paints a whole boat flat, every slice at the same size: in metres, y upwards, from where its waterline crosses its centreline. */
export function paintBoat(ctx: Ctx, id: BoatId, look: BoatLook): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const part of boatParts(id, look.stern)) part.paint(ctx, look);
}

/** Where each kind of boat lets out smoke or steam, if it does: the top of its funnel in its own metres, and how far along the boat that is. */
export const FUNNEL: Partial<Record<BoatId, { x: number; y: number; bow: number; stern: number }>> = {
  coaster: { x: 0, y: 13.1, bow: 50, stern: 5 },
  barge: { x: 0.65, y: 3.4, bow: 31, stern: 4 },
  trawler: { x: -0.9, y: 4.5, bow: 5, stern: 12 },
};

/** The name of each kind of boat, as the player reads it. */
export const BOAT_NAMES: Record<BoatId, string> = {
  barge: 'Péniche',
  yacht: 'Voilier',
  trawler: 'Chalutier',
  tallship: 'Trois-mâts',
  coaster: 'Caboteur',
};
