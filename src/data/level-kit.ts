import type { VehicleSpawn } from '../sim/types';

/** A vehicle of a given kind, from where it waits to where it is bound. */
export const spawn =
  (type: VehicleSpawn['type']) =>
  (x: number, goalX: number, delay = 0, speed?: number): VehicleSpawn => ({ type, x, goalX, delay, speed });

export const scooter = spawn('scooter');
export const car = spawn('car');
export const van = spawn('van');
export const truck = spawn('truck');
export const bus = spawn('bus');

/** A metro train of so many cars, its leading car at `x`. */
export const metro = (x: number, goalX: number, cars = 3, delay = 0): VehicleSpawn => ({ type: 'metro', x, goalX, delay, cars });

/** How far anything may stray before the simulation gives it up. */
export const bounds = { minX: -80, maxX: 120, minY: -40, maxY: 40 };
