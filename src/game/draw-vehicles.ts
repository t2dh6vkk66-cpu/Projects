import type { VehicleId } from '../sim/types';
import { VEHICLE_SPECS, type Vehicle } from '../sim/vehicles';
import type { Camera } from './camera';
import { COASTING_BODIES, COASTING_WHEELS } from './draw-coasting';
import { MEDIEVAL_BODIES, MEDIEVAL_WHEELS, drawLantern } from './draw-medieval';

type Ctx = CanvasRenderingContext2D;

function poly(ctx: Ctx, pts: number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function shape(ctx: Ctx, pts: number[], fill: string, edge: string | null, edgeWidth = 0.05): void {
  poly(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = edgeWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function box(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r: number, fill: string, edge: string | null, edgeWidth = 0.05): void {
  ctx.beginPath();
  ctx.moveTo(x1 + r, y1);
  ctx.lineTo(x2 - r, y1);
  ctx.quadraticCurveTo(x2, y1, x2, y1 + r);
  ctx.lineTo(x2, y2 - r);
  ctx.quadraticCurveTo(x2, y2, x2 - r, y2);
  ctx.lineTo(x1 + r, y2);
  ctx.quadraticCurveTo(x1, y2, x1, y2 - r);
  ctx.lineTo(x1, y1 + r);
  ctx.quadraticCurveTo(x1, y1, x1 + r, y1);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = edgeWidth;
    ctx.stroke();
  }
}

const GLASS = '#bfe3f5';
const GLASS_EDGE = 'rgba(20, 40, 60, 0.35)';

/**
 * A body, in the frame of the vehicle. `oncoming`: it drives from right to left, on the far lane.
 * Those that live (a horse, its rider) are given the vehicle itself, to move with it; without one, they stand still.
 */
const BODIES: Record<VehicleId, (ctx: Ctx, oncoming: boolean, v?: Vehicle) => void> = {
  ...MEDIEVAL_BODIES,
  ...COASTING_BODIES,
  car(ctx) {
    shape(ctx, [-1.93, -0.3, -1.95, 0.12, -1.78, 0.3, -1.1, 0.34, -0.72, 0.8, 0.42, 0.8, 1.0, 0.34, 1.72, 0.24, 1.94, 0.08, 1.95, -0.3], '#e5484d', '#9c262b', 0.07);
    shape(ctx, [-0.98, 0.37, -0.66, 0.72, -0.14, 0.72, -0.14, 0.37], GLASS, GLASS_EDGE, 0.03);
    shape(ctx, [-0.02, 0.37, -0.02, 0.72, 0.38, 0.72, 0.84, 0.37], GLASS, GLASS_EDGE, 0.03);
    ctx.strokeStyle = 'rgba(90, 16, 20, 0.5)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(-0.08, 0.34);
    ctx.lineTo(-0.08, -0.24);
    ctx.stroke();
    box(ctx, 1.8, 0.02, 1.95, 0.16, 0.03, '#ffe9a3', null);
    box(ctx, -1.95, 0.04, -1.84, 0.2, 0.03, '#ffb3ae', null);
    box(ctx, -1.95, -0.32, 1.95, -0.22, 0.04, '#3a1215', null);
  },
  scooter(ctx) {
    // Rider.
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#27364a';
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    ctx.moveTo(-0.28, 0.12);
    ctx.lineTo(-0.16, 0.72);
    ctx.stroke();
    ctx.lineWidth = 0.11;
    ctx.beginPath();
    ctx.moveTo(-0.16, 0.62);
    ctx.lineTo(0.2, 0.42);
    ctx.lineTo(0.5, 0.42);
    ctx.moveTo(-0.26, 0.12);
    ctx.lineTo(0.1, 0.02);
    ctx.lineTo(0.12, -0.26);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-0.1, 0.94, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#27364a';
    ctx.fillRect(0.0, 0.88, 0.1, 0.1);
    // Machine.
    ctx.strokeStyle = '#0f8a7d';
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    ctx.moveTo(0.62, -0.42);
    ctx.lineTo(0.48, 0.42);
    ctx.stroke();
    shape(ctx, [-0.82, -0.36, -0.86, 0.02, -0.5, 0.12, -0.04, 0.1, 0.0, -0.3, 0.42, -0.3, 0.44, -0.4, -0.5, -0.42], '#18a999', '#0d6b62', 0.05);
    box(ctx, -0.66, 0.08, -0.04, 0.2, 0.05, '#27364a', null);
    box(ctx, 0.4, 0.38, 0.62, 0.46, 0.03, '#27364a', null);
  },
  van(ctx) {
    shape(ctx, [-2.63, -0.52, -2.65, 1.1, -2.5, 1.25, 1.3, 1.25, 2.05, 0.55, 2.55, 0.4, 2.65, 0.1, 2.65, -0.52], '#f6f2e7', '#8f8878', 0.07);
    ctx.fillStyle = '#f08c2e';
    ctx.fillRect(-2.62, -0.02, 3.9, 0.26);
    shape(ctx, [1.36, 1.12, 1.94, 0.6, 1.36, 0.6], GLASS, GLASS_EDGE, 0.03);
    shape(ctx, [0.5, 1.1, 1.24, 1.1, 1.24, 0.6, 0.5, 0.6], GLASS, GLASS_EDGE, 0.03);
    ctx.strokeStyle = 'rgba(70, 64, 50, 0.45)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0.4, 1.2);
    ctx.lineTo(0.4, -0.45);
    ctx.moveTo(-1.1, 1.2);
    ctx.lineTo(-1.1, -0.45);
    ctx.stroke();
    box(ctx, 2.5, 0.12, 2.65, 0.3, 0.03, '#ffe9a3', null);
    box(ctx, -2.65, 0.3, -2.55, 0.56, 0.03, '#ff8a80', null);
    box(ctx, -2.65, -0.56, 2.65, -0.44, 0.04, '#3b3a36', null);
  },
  truck(ctx, oncoming) {
    // Two lorries that pass one another are told apart at a glance: the one that comes the other way is red.
    const paint = oncoming ? '#ef5a3c' : '#2f6fed';
    const shade = oncoming ? '#9c2f1b' : '#1a3f93';
    box(ctx, -3.86, -0.76, 3.7, -0.38, 0.06, '#2b303b', null);
    box(ctx, -3.86, -0.38, 1.56, 1.9, 0.08, '#dfe4ec', '#7f8a9b', 0.07);
    ctx.strokeStyle = 'rgba(100, 112, 130, 0.5)';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    for (let x = -3.2; x < 1.4; x += 0.68) {
      ctx.moveTo(x, -0.3);
      ctx.lineTo(x, 1.82);
    }
    ctx.stroke();
    ctx.fillStyle = paint;
    ctx.fillRect(-3.82, 0.5, 5.34, 0.34);
    shape(ctx, [1.76, -0.6, 1.76, 1.46, 2.0, 1.62, 3.18, 1.62, 3.74, 0.78, 3.88, 0.2, 3.88, -0.6], paint, shade, 0.07);
    shape(ctx, [2.52, 1.46, 3.14, 1.46, 3.56, 0.82, 2.52, 0.82], GLASS, GLASS_EDGE, 0.03);
    box(ctx, 3.72, -0.1, 3.88, 0.12, 0.03, '#ffe9a3', null);
    box(ctx, 1.96, 1.62, 2.2, 1.9, 0.04, '#2b303b', null);
  },
  metro(ctx) {
    // Bogies: a dark frame around each pair of wheels, which are drawn after the body.
    for (const x of [-3.8, 3.8]) box(ctx, x - 1.25, -1.34, x + 1.25, -0.86, 0.08, '#2b303b', null);
    // Underframe equipment between the bogies.
    box(ctx, -1.9, -1.22, 1.9, -0.9, 0.06, '#3a4150', null);
    box(ctx, -5.8, -0.92, 5.8, 1.78, 0.28, METRO.body, METRO.edge, 0.07);
    ctx.fillStyle = METRO.skirt;
    ctx.fillRect(-5.76, -0.88, 11.52, 0.78);
    // Roof, with the line of its ventilators.
    box(ctx, -5.5, 1.78, 5.5, 1.95, 0.08, METRO.roof, null);
    for (let x = -4.4; x < 4.6; x += 2.2) box(ctx, x - 0.45, 1.9, x + 0.45, 2.02, 0.04, '#7f8b89', null);
    // Three double doors and the windows between them.
    const doors = [-3.6, 0, 3.6];
    for (const x of doors) {
      box(ctx, x - 0.62, -0.78, x + 0.62, 1.52, 0.06, METRO.door, METRO.edge, 0.04);
      box(ctx, x - 0.5, 0.42, x - 0.06, 1.36, 0.05, GLASS, GLASS_EDGE, 0.03);
      box(ctx, x + 0.06, 0.42, x + 0.5, 1.36, 0.05, GLASS, GLASS_EDGE, 0.03);
    }
    for (const [x1, x2] of [
      [-5.3, -4.4],
      [-2.8, -0.8],
      [0.8, 2.8],
      [4.4, 5.3],
    ]) box(ctx, x1, 0.42, x2, 1.36, 0.08, GLASS, GLASS_EDGE, 0.03);
    // A line under the windows, and the lights at both ends: the train runs either way.
    ctx.fillStyle = METRO.edge;
    ctx.fillRect(-5.76, -0.14, 11.52, 0.07);
    box(ctx, 5.66, -0.5, 5.8, -0.26, 0.03, '#ffe9a3', null);
    box(ctx, -5.8, -0.5, -5.66, -0.26, 0.03, '#ff8a80', null);
  },
  bus(ctx) {
    box(ctx, -5.38, -0.78, 5.38, 1.9, 0.34, '#f7b733', '#a8740f', 0.08);
    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(-5.34, 1.52, 10.68, 0.14);
    for (let x = -4.9; x < 3.6; x += 1.15) box(ctx, x, 0.56, x + 0.98, 1.44, 0.08, GLASS, GLASS_EDGE, 0.03);
    shape(ctx, [4.0, 1.5, 4.95, 1.5, 5.3, 0.9, 5.3, 0.3, 4.0, 0.3], GLASS, GLASS_EDGE, 0.03);
    box(ctx, 3.0, -0.62, 3.8, 1.44, 0.05, 'rgba(0, 0, 0, 0)', 'rgba(120, 80, 10, 0.6)', 0.04);
    ctx.fillStyle = '#d98a1c';
    ctx.fillRect(-5.34, -0.3, 10.68, 0.2);
    box(ctx, 5.22, -0.42, 5.38, -0.2, 0.03, '#ffe9a3', null);
    box(ctx, -5.38, -0.3, -5.26, 0.0, 0.03, '#ff8a80', null);
  },
};

/** Livery of the metro: a pale body over a green skirt, as on the old Paris stock. */
const METRO = { body: '#e9efe9', skirt: '#2f8f6b', edge: '#1f5f49', roof: '#9aa7a4', door: '#d4ddd6' };

function drawWheel(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ctx.fillStyle = '#1b1e25';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9ced8';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6d7482';
  ctx.lineWidth = Math.max(1, r * 0.11);
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = -spin + (k * Math.PI * 2) / 5;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56);
  }
  ctx.stroke();
  ctx.fillStyle = '#2b303b';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** What it takes to place a vehicle on a picture: a scale and the two maps from the site to the screen. */
type View = Pick<Camera, 'scale' | 'sx' | 'sy'>;

/** The bellows between two coupled cars: drawn from one body to the other, wherever each of them is. */
function drawGangway(ctx: Ctx, cam: View, v: Vehicle, ahead: Vehicle): void {
  const end = (car: Vehicle, side: number, y: number): [number, number] => {
    const x = side * (car.spec.length / 2 - 0.12);
    const c = Math.cos(car.angle);
    const s = Math.sin(car.angle);
    return [cam.sx(car.x + c * x - s * y), cam.sy(car.y + s * x + c * y)];
  };
  const low = v.spec.bodyBottom + 0.15;
  const high = v.spec.bodyTop - 0.35;
  const corners = [end(ahead, -ahead.dir, high), end(v, v.dir, high), end(v, v.dir, low), end(ahead, -ahead.dir, low)];
  ctx.beginPath();
  corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = '#3a4150';
  ctx.fill();
  // The folds of the bellows.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = Math.max(1, cam.scale * 0.04);
  ctx.beginPath();
  for (const t of [0.3, 0.5, 0.7]) {
    ctx.moveTo(corners[0][0] + (corners[1][0] - corners[0][0]) * t, corners[0][1] + (corners[1][1] - corners[0][1]) * t);
    ctx.lineTo(corners[3][0] + (corners[2][0] - corners[3][0]) * t, corners[3][1] + (corners[2][1] - corners[3][1]) * t);
  }
  ctx.stroke();
}

export function drawVehicle(ctx: Ctx, cam: View, v: Vehicle): void {
  const s = cam.scale;
  const spec = v.spec;
  if (v.ahead) drawGangway(ctx, cam, v, v.ahead);
  // Rear wheels of the far side, then the body, then the near wheels.
  ctx.save();
  ctx.translate(cam.sx(v.x), cam.sy(v.y));
  ctx.rotate(-v.angle);
  ctx.scale(s * v.dir, -s);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  BODIES[spec.id](ctx, v.dir === -1, v);
  ctx.restore();
  const wheel = MEDIEVAL_WHEELS[spec.id] ?? COASTING_WHEELS[spec.id] ?? drawWheel;
  for (let i = 0; i < v.n; i++) {
    // The feet of a horse are an axle for the engine, and legs for the eye.
    if (spec.hidden?.includes(i)) continue;
    wheel(ctx, cam.sx(v.wx[i]), cam.sy(v.wy[i]), spec.wheelRadius * s, v.wSpin[i]);
  }
}

/** How much smaller a vehicle on the far lane is drawn, and the veil of air that lies in front of it. */
const FAR_SCALE = 0.9;
const FAR_HAZE = 'rgba(208, 226, 242, 0.22)';
/**
 * The far vehicle is painted on a picture of its own, never wider than this many pixels: zoomed in
 * closer than that, the picture is enlarged instead. A phone or a tablet has no memory to spare for
 * a second screenful, and iOS gives up on a canvas of more than sixteen million pixels.
 */
const FAR_LAYER_MAX = 2048;
let farLayer: HTMLCanvasElement | null = null;

/**
 * A vehicle on the far lane of a two-way bridge. The picture is flat, so its distance is told
 * the way a painter tells it: a little smaller, standing on the same road, and veiled by the
 * air in between. Two vehicles that pass one another then read as side by side, not as one
 * going through the other.
 */
export function drawFarVehicle(ctx: Ctx, cam: View, v: Vehicle): void {
  const spec = v.spec;
  const s = cam.scale * FAR_SCALE;
  // Half the side of a square that holds the vehicle however it is tilted, wheels at the end of
  // their travel included, in points of the screen.
  const half = (v.reach + 0.5) * s;
  // Pixels per point: those of the screen, or fewer when the view is zoomed in very close.
  const density = Math.min(ctx.getTransform().a, FAR_LAYER_MAX / (2 * half));
  const size = Math.ceil(2 * half * density);
  const layer = (farLayer ??= document.createElement('canvas'));
  if (layer.width < size || layer.height < size) {
    layer.width = size;
    layer.height = size;
  }
  const lc = layer.getContext('2d')!;
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalCompositeOperation = 'source-over';
  lc.clearRect(0, 0, size, size);
  lc.setTransform(density, 0, 0, density, 0, 0);
  drawVehicle(lc, { scale: s, sx: (x) => half + (x - v.x) * s, sy: (y) => half - (y - v.y) * s }, v);
  lc.globalCompositeOperation = 'source-atop';
  lc.fillStyle = FAR_HAZE;
  lc.fillRect(0, 0, 2 * half, 2 * half);
  // It shrinks towards the foot of its wheels, not towards its middle: it stays on the road.
  const foot = (spec.axleY - spec.wheelRadius) * (1 - FAR_SCALE);
  const x = cam.sx(v.x - Math.sin(v.angle) * foot) - half;
  const y = cam.sy(v.y + Math.cos(v.angle) * foot) - half;
  ctx.drawImage(layer, 0, 0, size, size, x, y, 2 * half, 2 * half);
}

/**
 * Headlights: light is added to the picture, so this is drawn after the weather has dimmed it.
 * A beam is only seen where there is air to scatter it: none in a vacuum.
 */
/** In a train, only the leading car shows headlights (`front`), only the last its tail lights (`rear`). */
export function drawHeadlights(ctx: Ctx, cam: Camera, v: Vehicle, air = true, front = true, rear = true): void {
  const spec = v.spec;
  // A cart has no headlights: a lantern at most.
  if (drawLantern(ctx, cam, v)) return;
  const x0 = spec.length / 2 - 0.05;
  const y0 = spec.bodyBottom + (spec.bodyTop - spec.bodyBottom) * (spec.id === 'scooter' ? 0.62 : 0.3);
  const reach = 5 + spec.length * 0.25;
  ctx.save();
  ctx.translate(cam.sx(v.x), cam.sy(v.y));
  ctx.rotate(-v.angle);
  ctx.scale(cam.scale * v.dir, -cam.scale);
  ctx.globalCompositeOperation = 'lighter';
  if (air && front) {
    const beam = ctx.createLinearGradient(x0, 0, x0 + reach, 0);
    beam.addColorStop(0, 'rgba(255, 238, 180, 0.32)');
    beam.addColorStop(1, 'rgba(255, 238, 180, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 0.06);
    ctx.lineTo(x0 + reach, y0 + 0.5);
    ctx.lineTo(x0 + reach, y0 - 1.25);
    ctx.lineTo(x0, y0 - 0.06);
    ctx.closePath();
    ctx.fill();
  }
  if (front) {
    const lamp = ctx.createRadialGradient(x0, y0, 0, x0, y0, 0.42);
    lamp.addColorStop(0, 'rgba(255, 248, 215, 0.95)');
    lamp.addColorStop(1, 'rgba(255, 248, 215, 0)');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(x0, y0, 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rear) {
    const tail = ctx.createRadialGradient(-x0, y0, 0, -x0, y0, 0.3);
    tail.addColorStop(0, 'rgba(255, 70, 60, 0.8)');
    tail.addColorStop(1, 'rgba(255, 70, 60, 0)');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.arc(-x0, y0, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Side view of a vehicle for menus and badges, centred on (cx, cy); `oncoming`: one that drives from right to left. */
export function drawVehicleIcon(ctx: Ctx, type: VehicleId, cx: number, cy: number, scale: number, axles: number[], axleY: number, radius: number, oncoming = false): void {
  const way = oncoming ? -1 : 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale * way, -scale);
  BODIES[type](ctx, oncoming);
  ctx.restore();
  const wheel = MEDIEVAL_WHEELS[type] ?? COASTING_WHEELS[type] ?? drawWheel;
  axles.forEach((ax, i) => {
    if (!VEHICLE_SPECS[type].hidden?.includes(i)) wheel(ctx, cx + ax * scale * way, cy - axleY * scale, radius * scale, 0.4);
  });
}
