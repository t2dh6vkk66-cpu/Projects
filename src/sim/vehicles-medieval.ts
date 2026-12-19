import type { VehicleSpec } from './vehicles';

/**
 * What crosses the bridges of the fortress: a rider, and carts drawn by horses or oxen.
 *
 * Each is one rigid body, like any other vehicle. Its axles are the wheels of the cart, and one
 * more under the animals: their feet follow the ground as a wheel would, and carry their weight
 * to the bridge where they stand. That axle is not drawn; their legs are, and walk over it.
 *
 * The frame of a body has its origin at the centre of mass: the cart and its team are placed so
 * that their common centre of mass falls there, and each axle then carries what stands over it.
 */

type Outline = [number, number][];

/** A draught horse seen from the side, nose towards +x, standing on y = 0 around x = 0: 1.7 m at the withers. */
const HORSE: Outline = [
  [-0.78, 0.95],
  [-0.45, 0.82],
  [0.35, 0.8],
  [0.62, 1.0],
  [0.78, 1.35],
  [1.18, 1.52],
  [1.38, 1.62],
  [1.32, 1.82],
  [1.02, 2.06],
  [0.86, 2.02],
  [0.52, 1.66],
  [0.1, 1.55],
  [-0.6, 1.58],
  [-0.85, 1.35],
];

/** An ox: lower, longer, its head carried low under the yoke. */
const OX: Outline = [
  [-1.0, 0.8],
  [0.75, 0.75],
  [0.95, 0.95],
  [1.25, 1.0],
  [1.4, 1.15],
  [1.3, 1.45],
  [1.0, 1.55],
  [0.7, 1.5],
  [0.45, 1.6],
  [-0.9, 1.5],
  [-1.05, 1.2],
];

/** An outline moved to where it stands in the frame of a body whose centre of mass is `height` above the ground. */
function place(outline: Outline, x: number, height: number, scale = 1): number[] {
  return outline.flatMap(([px, py]) => [Math.round((x + px * scale) * 1000) / 1000, Math.round((py * scale - height) * 1000) / 1000]);
}

export const MEDIEVAL_SPECS = {
  // A messenger at a canter: 550 kg of horse, 110 kg of rider and mail. His mount's feet are the two axles.
  rider: {
    id: 'rider',
    mass: 600,
    length: 2.5,
    bodyBottom: -0.4,
    bodyTop: 1.3,
    axles: [-0.62, 0.68],
    axleY: -0.98,
    wheelRadius: 0.22,
    wheelMass: 30,
    speed: 6,
    frontalArea: 1.2,
    width: 0.7,
    hidden: [0, 1],
    shape: [place(HORSE, -0.12, 1.2, 0.92), place([[-0.1, 1.48], [0.3, 1.48], [0.4, 2.0], [0.26, 2.42], [0.0, 2.44], [-0.14, 2.0]], -0.12, 1.2)],
  },
  // A two-wheeled cart and its horse: 250 kg of cart, 600 kg of sacks, the carter, and a horse of 650 kg.
  cart: {
    id: 'cart',
    mass: 1460,
    length: 5.6,
    bodyBottom: -0.4,
    bodyTop: 1.0,
    axles: [-1.15, 1.65],
    axleY: -0.58,
    wheelRadius: 0.62,
    wheelMass: 60,
    speed: 4.2,
    frontalArea: 2.6,
    width: 1.6,
    hidden: [1],
    shape: [place([[-1.3, 0.82], [1.05, 0.82], [1.05, 1.45], [0.92, 2.12], [0.5, 2.14], [0.42, 1.78], [-1.2, 1.78], [-1.3, 1.4]], -1.15, 1.2), place(HORSE, 1.55, 1.2, 0.96)],
  },
  // A covered wagon and its pair: 700 kg of wagon, 2.2 t of barrels, the driver, two horses of 700 kg abreast.
  wagon: {
    id: 'wagon',
    mass: 4110,
    length: 8.2,
    bodyBottom: -0.42,
    bodyTop: 1.48,
    axles: [-2.51, -0.11, 2.79],
    axleY: -0.72,
    wheelRadius: 0.58,
    wheelMass: 90,
    speed: 3.6,
    frontalArea: 5,
    width: 2,
    hidden: [2],
    shape: [place([[-2.1, 0.88], [2.1, 0.88], [2.1, 1.6], [2.0, 2.3], [1.6, 2.68], [0.0, 2.78], [-1.6, 2.68], [-2.05, 2.3], [-2.1, 1.6]], -1.31, 1.3), place(HORSE, 2.72, 1.3)],
  },
  // An ox-cart bringing a block of dressed stone to the ramparts: 1.2 t of cart, 5.5 t of stone, the drover, two oxen of 900 kg.
  oxcart: {
    id: 'oxcart',
    mass: 7760,
    length: 8.7,
    bodyBottom: -0.55,
    bodyTop: 0.72,
    axles: [-2.07, 0.43, 3.08],
    axleY: -0.75,
    wheelRadius: 0.6,
    // Each axle is a pair of solid oak wheels shod with iron and the beam between them; under the
    // oxen, their legs. Heavy wheels also keep the grip of so slow a load on a climb from hanging
    // on the time step: the slip the tyre model needs to pull is the smaller the heavier the wheel.
    wheelMass: 280,
    speed: 2.4,
    frontalArea: 4.5,
    width: 2,
    hidden: [2],
    shape: [place([[-2.3, 0.8], [2.3, 0.8], [2.3, 1.05], [0.95, 1.05], [0.95, 2.05], [-0.95, 2.05], [-0.95, 1.05], [-2.3, 1.05]], -0.82, 1.35), place(OX, 3.0, 1.35)],
  },
} satisfies Record<string, VehicleSpec>;
