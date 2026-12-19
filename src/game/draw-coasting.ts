import type { VehicleId } from '../sim/types';
import type { Vehicle, VehicleSpec } from '../sim/vehicles';
import { VEHICLE_SPECS } from '../sim/vehicles';

type Ctx = CanvasRenderingContext2D;

const PLATE = '#a3553a';
const PLATE_DARK = '#6f3524';
const PLATE_LIGHT = '#c77a55';
const IRON = '#2f3238';
const IRON_LIGHT = '#6a7079';
const OUTLINE = 'rgba(40, 18, 10, 0.6)';

function poly(ctx: Ctx, pts: number[], fill: string | CanvasGradient, edge: string | null = OUTLINE, width = 0.035): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function line(ctx: Ctx, pts: number[], color: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Lumps of ore heaped above the rim of a tub: (x, height above the rim, radius, shade). */
const ORE: [number, number, number, number][] = [
  [-0.56, 0.02, 0.17, 0],
  [-0.3, 0.1, 0.2, 1],
  [0.0, 0.16, 0.22, 0],
  [0.3, 0.1, 0.2, 2],
  [0.56, 0.02, 0.17, 1],
  [-0.15, 0.27, 0.15, 2],
  [0.16, 0.28, 0.14, 1],
];
const ORE_SHADES = ['#5c5f6b', '#4b4e59', '#6d7080'];

/**
 * A tipping tub seen from the side: an under-frame on two wheelsets, a hopper of riveted plate that
 * narrows towards the bottom, a buffer at each end, and a miner's lamp on a hook at the front.
 * `rim` is the height of the top of the hopper in the frame of the body, `ground` that of the rail.
 */
function tub(ctx: Ctx, spec: VehicleSpec, rim: number, loaded: boolean): void {
  const ground = spec.axleY - spec.wheelRadius;
  const axle = ground + spec.wheelRadius;
  const frameTop = axle + 0.2;
  const half = spec.length / 2;
  if (loaded) {
    for (const [x, up, r, shade] of ORE) {
      ctx.beginPath();
      ctx.arc(x, rim + up - 0.06, r, 0, Math.PI * 2);
      ctx.fillStyle = ORE_SHADES[shade];
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 22, 30, 0.55)';
      ctx.lineWidth = 0.03;
      ctx.stroke();
    }
    // A few glints: there is gold in it.
    ctx.fillStyle = '#f2c14e';
    for (const [x, y] of [
      [-0.34, 0.16],
      [0.05, 0.27],
      [0.36, 0.13],
      [-0.08, 0.38],
    ]) {
      ctx.beginPath();
      ctx.arc(x, rim + y - 0.06, 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Pedestals down to the axle boxes, and the under-frame.
  for (const x of spec.axles) {
    poly(ctx, [x - 0.13, frameTop - 0.02, x + 0.13, frameTop - 0.02, x + 0.08, axle - 0.06, x - 0.08, axle - 0.06], IRON, null);
  }
  poly(ctx, [-half + 0.1, frameTop, half - 0.1, frameTop, half - 0.1, frameTop - 0.11, -half + 0.1, frameTop - 0.11], IRON, 'rgba(10, 10, 14, 0.6)', 0.03);
  // Buffers.
  for (const s of [-1, 1]) poly(ctx, [s * (half - 0.1), frameTop - 0.01, s * half, frameTop - 0.01, s * half, frameTop - 0.1, s * (half - 0.1), frameTop - 0.1], IRON_LIGHT, 'rgba(10, 10, 14, 0.6)', 0.025);
  // The hopper.
  const top = half - 0.12;
  const low = half - 0.42;
  const skin = ctx.createLinearGradient(0, rim, 0, frameTop);
  skin.addColorStop(0, PLATE_LIGHT);
  skin.addColorStop(0.35, PLATE);
  skin.addColorStop(1, PLATE_DARK);
  poly(ctx, [-top, rim, top, rim, low, frameTop + 0.03, -low, frameTop + 0.03], skin, OUTLINE, 0.04);
  // Ribs, a rim, and a row of rivets under it.
  ctx.strokeStyle = 'rgba(60, 24, 14, 0.5)';
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  for (const u of [-0.5, 0, 0.5]) {
    ctx.moveTo(u * 2 * top * 0.62, rim - 0.06);
    ctx.lineTo(u * 2 * low * 0.62, frameTop + 0.06);
  }
  ctx.stroke();
  line(ctx, [-top - 0.03, rim, top + 0.03, rim], PLATE_DARK, 0.08);
  line(ctx, [-top - 0.02, rim + 0.015, top + 0.02, rim + 0.015], PLATE_LIGHT, 0.025);
  ctx.fillStyle = 'rgba(50, 20, 12, 0.7)';
  for (let x = -top + 0.12; x < top - 0.05; x += 0.2) {
    ctx.beginPath();
    ctx.arc(x, rim - 0.11, 0.022, 0, Math.PI * 2);
    ctx.fill();
  }
  // The lamp on its hook, at the front.
  line(ctx, [top - 0.02, rim, top + 0.12, rim + 0.1, top + 0.12, rim - 0.02], IRON, 0.03);
  poly(ctx, [top + 0.06, rim - 0.02, top + 0.18, rim - 0.02, top + 0.17, rim - 0.17, top + 0.07, rim - 0.17], '#ffd98a', IRON, 0.025);
}

/** Bodies of the vehicles with no engine, in the frame of the vehicle. */
export const COASTING_BODIES = {
  tub(ctx: Ctx, _oncoming: boolean, _v?: Vehicle): void {
    tub(ctx, VEHICLE_SPECS.tub, VEHICLE_SPECS.tub.bodyTop, false);
  },
  orecar(ctx: Ctx, _oncoming: boolean, _v?: Vehicle): void {
    tub(ctx, VEHICLE_SPECS.orecar, VEHICLE_SPECS.orecar.bodyTop - 0.2, true);
  },
};

/** An iron wheel with a flange: a dark disc, a rim, four holes that turn with it. */
function flanged(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ctx.fillStyle = IRON;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4f58';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = IRON;
  for (let k = 0; k < 4; k++) {
    const a = -spin + (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = IRON_LIGHT;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** How their wheels are drawn, in place of a tyre on a rim. */
export const COASTING_WHEELS: Partial<Record<VehicleId, (ctx: Ctx, x: number, y: number, r: number, spin: number) => void>> = {
  tub: flanged,
  orecar: flanged,
};

/** Where each carries its lamp, in the frame of its body: they have no headlights. */
export const COASTING_LANTERNS: Partial<Record<VehicleId, [number, number] | null>> = {
  tub: [VEHICLE_SPECS.tub.length / 2, VEHICLE_SPECS.tub.bodyTop - 0.1],
  orecar: [VEHICLE_SPECS.orecar.length / 2, VEHICLE_SPECS.orecar.bodyTop - 0.3],
};
