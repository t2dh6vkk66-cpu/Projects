import { Blueprint } from '../sim/design';
import { aim, boulderMass } from '../sim/projectiles';
import type { Attack, VehicleSpawn } from '../sim/types';
import { ground, points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { sky } from './weather';

export const FORTRESS: WorldDef = { id: 6, name: 'La forteresse', subtitle: 'Tenir sous les boulets', theme: 'meadow' };

const G = 9.81;
const bounds = { minX: -80, maxX: 120, minY: -40, maxY: 40 };

const spawn =
  (type: VehicleSpawn['type']) =>
  (x: number, goalX: number, delay = 0, speed?: number): VehicleSpawn => ({ type, x, goalX, delay, speed });
const rider = spawn('rider');
const cart = spawn('cart');
const wagon = spawn('wagon');
const oxcart = spawn('oxcart');

/**
 * A boulder thrown from `from` so as to be at `to` after `seconds` of flight, were nothing in its
 * way; `time` is when it leaves the sling, in seconds after the bridge has settled.
 */
function shot(time: number, from: [number, number], to: [number, number], seconds: number, radius: number): Attack {
  const v = aim({ x: from[0], y: from[1] }, { x: to[0], y: to[1] }, seconds, G);
  return { time, x: from[0], y: from[1], vx: Math.round(v.vx * 1000) / 1000, vy: Math.round(v.vy * 1000) / 1000, mass: boulderMass(radius), radius };
}

function lePremierBoulet(): LevelDef {
  const anchors = points([0, 0], [20, 0], [0, -3], [20, -3], [10, -4]);
  const b = new Blueprint(anchors).road(0, 0, 20, 0);
  for (let x = 0; x < 20; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2], [15, -2], [17, -2], [19, -2]);
  b.wood([0, -3], [1, -2]).wood([20, -3], [19, -2]);
  b.wood([10, -4], [9, -2]).wood([10, -4], [11, -2]);
  return {
    id: 'le-premier-boulet',
    world: 6,
    name: 'Le premier boulet',
    concept: 'Le choc',
    brief: 'Le château est assiégé, et son pont a brûlé. Un convoi de vivres attend sur la rive. Rebâtis le pont… mais regarde la colline : une catapulte y est pointée. La ligne en pointillés montre où tombera son boulet, et à quel instant.',
    terrain: [ground([0, 0], [0, -4], [1, -9], [8, -9], [9, -4], [11, -4], [12, -9], [19, -9], [20, -4], [20, 0])],
    anchors,
    vehicles: [rider(-3, 50), cart(-8, 42), wagon(-17, 34), oxcart(-28, 24)],
    attacks: [shot(2, [-7, 9], [6, 0], 2.3, 0.27)],
    bounds,
    view: viewBox(-10, 30, -6, 13),
    axis: 10,
    materials: ['road', 'wood'],
    budget: 12500,
    expertBudget: 11200,
    hints: ['Un.', 'Deux.', 'Trois.'],
    solution: b.build(),
    ...sky.clear(),
    theme: 'meadow',
  };
}

export const FORTRESS_LEVELS: LevelDef[] = [lePremierBoulet()];
