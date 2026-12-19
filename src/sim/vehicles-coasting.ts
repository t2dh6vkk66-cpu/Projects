import type { VehicleSpec } from './vehicles';

/**
 * What runs down the tracks of the mine: tubs with no engine, let go at the top of a slope.
 *
 * Each is a rigid body on two sprung axles like any other vehicle, and weighs on a bridge in the
 * same way. What it lacks is a drive torque: `coasts` says so, and gives the share of their load
 * that its wheels lose to rolling. Iron wheels on plain bearings, on a track that is not a
 * railway's: one part in a hundred, so that a hundred metres of level track cost one metre of height.
 *
 * The frame of a body has its origin at the centre of mass. An empty tub carries it low; heaped
 * with ore, higher.
 */
export const COASTING_SPECS = {
  // An empty tipping tub: 270 kg of riveted plate on two wheelsets of 30 kg.
  tub: {
    id: 'tub',
    mass: 270,
    length: 1.8,
    bodyBottom: -0.2,
    bodyTop: 0.5,
    axles: [-0.5, 0.5],
    axleY: -0.4,
    wheelRadius: 0.2,
    wheelMass: 30,
    speed: 8,
    frontalArea: 0.8,
    width: 0.9,
    coasts: 0.01,
  },
  // The same tub heaped with ore: a little over a tonne more, carried higher.
  orecar: {
    id: 'orecar',
    mass: 1340,
    length: 1.8,
    bodyBottom: -0.3,
    bodyTop: 0.6,
    axles: [-0.5, 0.5],
    axleY: -0.5,
    wheelRadius: 0.2,
    wheelMass: 30,
    speed: 8,
    frontalArea: 0.9,
    width: 0.9,
    coasts: 0.01,
  },
} satisfies Record<string, VehicleSpec>;
