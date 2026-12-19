import { Blueprint } from '../sim/design';
import { aim, boulderMass } from '../sim/projectiles';
import type { Attack, Vec2, VehicleSpawn } from '../sim/types';
import { SLING, points, viewBox, type Catapult, type LevelDef, type WorldDef } from './level-types';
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

/** The left bank, the bed of the moat and what stands in it, as one piece of earth: `pts` from the bank to the foot of the castle wall. */
function earth(...pts: [number, number][]): Vec2[] {
  const first = pts[0];
  const last = pts[pts.length - 1];
  return [{ x: first[0] - 120, y: first[1] }, ...pts.map(([x, y]) => ({ x, y })), { x: last[0], y: -80 }, { x: first[0] - 120, y: -80 }];
}

/** The bank the castle stands on: a wall that drops sheer into the moat, and the road on top of it, from left to right. */
function rampart(...top: [number, number][]): Vec2[] {
  const first = top[0];
  const last = top[top.length - 1];
  return [...top.map(([x, y]) => ({ x, y })), { x: last[0] + 120, y: last[1] }, { x: last[0] + 120, y: -80 }, { x: first[0], y: -80 }];
}

/**
 * A boulder thrown by a catapult so as to be at `to` after `seconds` of flight, were nothing in
 * its way; `time` is when it leaves the sling, in seconds after the bridge has settled.
 */
function shot(from: Catapult, time: number, to: [number, number], seconds: number, radius: number): Attack {
  const x = from.x + from.dir * SLING.x;
  const y = from.y + SLING.y;
  const v = aim({ x, y }, { x: to[0], y: to[1] }, seconds, G);
  return { time, x, y, vx: Math.round(v.vx * 1000) / 1000, vy: Math.round(v.vy * 1000) / 1000, mass: boulderMass(radius), radius };
}

function lePremierBoulet(): LevelDef {
  const anchors = points([0, 0], [20, 0], [0, -3], [20, -3], [10, -4]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  const b = new Blueprint(anchors).road(0, 0, 20, 0);
  for (let x = 0; x < 20; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2], [15, -2], [17, -2], [19, -2]);
  // One piece from the rock to the joint the catapult is aimed at.
  b.steel([10, -4], [10, 0]);
  return {
    id: 'le-premier-boulet',
    world: 6,
    name: 'Le premier boulet',
    concept: 'Le choc',
    brief:
      'Le château est assiégé, et son pont a brûlé. Une charrette de vivres attend sur la rive : rebâtis-lui un passage. Mais sur la butte, une catapulte est pointée sur ton chantier. Le tracé en pointillés montre où tombera son boulet, et à quel instant : 190 kg, lancés à 60 km/h.',
    terrain: [earth([0, 0], [0, -4], [1, -9], [8, -9], [9, -4], [11, -4], [12, -9], [20, -9]), rampart([20, 0], [23, 0], [31, 1.5])],
    groundStyles: ['earth', 'masonry'],
    anchors,
    vehicles: [cart(-6, 31)],
    attacks: [shot(catapult, 0.1, [10, 0], 2.3, 0.3)],
    catapults: [catapult],
    bounds,
    view: viewBox(-11, 33, -6, 13),
    axis: 10,
    materials: ['road', 'wood', 'steel'],
    budget: 12500,
    expertBudget: 10200,
    hints: [
      'Construis d’abord le pont qu’il faudrait à la charrette seule, et teste-le. Le boulet ne pèse que 190 kg, huit fois moins qu’elle… mais regarde la jauge à l’instant où il frappe.',
      'Un choc n’est pas un poids. Le boulet arrive à 60 km/h et s’arrête en deux centièmes de seconde : pendant cet instant, il pousse comme une charge de quinze tonnes. Il lui faut un chemin solide entre le point d’impact et la roche, juste en dessous.',
      'Un treillis de bois sous le tablier : un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure. Puis une pile d’acier d’un seul tenant, de l’ancrage du rocher jusqu’au joint du tablier que vise la catapulte. Un poteau de bois de 4 m flamberait au premier choc.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Un choc n’est pas un poids : ce boulet de 190 kg a poussé un instant comme une charge de quinze tonnes. Donne-lui un chemin solide jusqu’à la roche : une pile d’acier sous le point d’impact, ou des barres de bois courtes tenues par des triangles.',
    },
    ...sky.clear(),
    theme: 'meadow',
  };
}

function leBouclier(): LevelDef {
  const anchors = points([0, 0], [24, 2], [0, -3], [24, -2], [12, -3], [-2, 8], [26, 10]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  // The deck climbs two metres to the gate: its joints are two metres apart, each a sixth of a metre above the last.
  const rise = (x: number) => Math.round((x / 12) * 1000) / 1000;
  // Under it, a wooden truss whose low chord climbs by steps.
  const low = (x: number) => (x < 8 ? -2 : x < 16 ? -1 : 0);
  const b = new Blueprint(anchors).road(0, 0, 24, 2);
  for (let x = 0; x < 24; x += 2) b.wood([x, rise(x)], [x + 1, low(x + 1)], [x + 2, rise(x + 2)]);
  for (let x = 1; x < 23; x += 2) b.wood([x, low(x)], [x + 2, low(x + 2)]);
  b.steel([12, -3], [11, -1]).steel([12, -3], [13, -1]).wood([0, -3], [1, -2]).steel([24, -2], [23, 0]);
  // The shield: a chain of cables from tower to tower, hanging well above the wagon.
  b.cable([-2, 8], [5, 6], [12, 6], [19, 7], [26, 10]);
  return {
    id: 'le-bouclier',
    world: 6,
    name: 'Le bouclier',
    concept: 'Arrêter en douceur',
    brief:
      'Cette fois, la catapulte ne vise plus le pont : elle vise le chariot. Le tracé le montre : son boulet tombera sur la bâche, au milieu de la traversée. Le pont n’y peut rien… à moins de tendre un bouclier entre les deux tours. Et la route grimpe : la porte du château est deux mètres plus haut que la rive.',
    terrain: [earth([0, 0], [0, -4], [1, -8], [10, -8], [11, -3], [13, -3], [14, -8], [24, -8]), rampart([24, 2])],
    groundStyles: ['earth', 'masonry'],
    anchors,
    vehicles: [wagon(-8, 36)],
    attacks: [shot(catapult, 3.2, [10.3, 3.6], 2.4, 0.3)],
    catapults: [catapult],
    bounds,
    view: viewBox(-12, 36, -6, 13),
    water: { level: -4.5, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 20500,
    expertBudget: 17000,
    hints: [
      'Regarde où finit le tracé, et la silhouette en pointillés du chariot à cet instant. Tout ce que tu construis sur le chemin du boulet l’arrête avant : c’est ton bouclier. Il doit passer bien au-dessus du chariot, qui mesure près de 3 m de haut.',
      'Un câble tendu d’une tour à l’autre arrêterait le boulet net… et casserait. Laisse-lui du mou : un filet qui pend plie sous le choc, arrête le boulet sur un mètre au lieu d’un doigt, et tire d’autant moins sur ses ancrages. Ce qui plie un peu souffre moins.',
      'Sous le tablier, un treillis de bois dont la membrure basse monte par paliers, deux jambes d’acier sur l’îlot et une jambe depuis chaque paroi. Au-dessus, le filet : une chaîne de quatre câbles d’une tour à l’autre, dont les joints pendent 6 à 7 m au-dessus de la rive.',
    ],
    solution: b.build(),
    failTips: {
      struck: 'Le pont a tenu, mais rien n’a arrêté le boulet. Tends un bouclier sur son chemin, au-dessus du chariot : un filet de câbles accroché aux deux tours, avec du mou pour qu’il plie sans casser.',
      blow: 'Le bouclier a pris le choc de plein fouet. Un câble trop tendu ne plie pas : il arrête le boulet net et casse. Laisse pendre ton filet d’une tour à l’autre : plus il a de mou, moins il souffre.',
    },
    ...sky.clear(),
    theme: 'meadow',
  };
}

function tirCroise(): LevelDef {
  // A stone pier in the middle of the river: the deck climbs to it from each bank, and its top is there to hang things from.
  const anchors = points([0, 0], [28, 0], [14, 2], [14, 8], [0, -3], [28, -3]);
  const left: Catapult = { x: -8, y: 3, dir: 1 };
  const right: Catapult = { x: 36, y: 3, dir: -1 };
  // The deck climbs two metres in twelve, runs level past the pier, and comes down again:
  // its joints are two metres apart, a third of a metre up or down at each on the slopes.
  const rise = (x: number) => Math.round((Math.min(x, 28 - x, 12) / 6) * 1000) / 1000;
  // Under it, a girder one metre deep that follows the hump.
  const low = (x: number) => Math.round(rise(x)) - 1;
  const b = new Blueprint(anchors).road(0, 0, 12, 2).road(12, 2, 16, 2).road(16, 2, 28, 0);
  for (let x = 0; x < 28; x += 2) b.wood([x, rise(x)], [x + 1, low(x + 1)], [x + 2, rise(x + 2)]);
  for (let x = 1; x < 27; x += 2) b.wood([x, low(x)], [x + 2, low(x + 2)]);
  // Stays to the joints the boulders come down on: there the blow has two ways to go.
  for (const x of [8, 10, 18, 20]) b.cable([14, 8], [x, rise(x)]);
  return {
    id: 'tir-croise',
    world: 6,
    name: 'Tir croisé',
    concept: 'Deux chemins',
    brief:
      'Une pile de pierre se dresse au milieu de la rivière : de quoi haubaner tout le pont depuis son sommet, ou le poser dessus. Mais l’ennemi tient les hauteurs des deux rives, et ses deux catapultes tirent l’une après l’autre. Ici, un pont qui ne compte que sur une seule sorte d’appui ne passera pas la journée.',
    terrain: [earth([0, 0], [0, -4], [1, -9], [27, -9], [28, -4], [28, 0], [148, 0])],
    anchors,
    vehicles: [rider(-3, 44), cart(-8, 38)],
    attacks: [shot(left, 4.1, [8, 1.33], 2.2, 0.3), shot(right, 6.9, [20, 1.33], 2.2, 0.3)],
    catapults: [left, right],
    bounds,
    view: viewBox(-11, 39, -6, 13),
    axis: 14,
    water: { level: -4.5, waveAmp: 0.06, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 19000,
    expertBudget: 14800,
    hints: [
      'Essaie les deux ponts que tu connais. Suspendu à ses seuls haubans, le tablier se déchire : le câble frappé tire d’un coup sec sur son joint. Posé sur un simple treillis, il casse aussi : le boulet tombe en pleine travée, loin de tout appui.',
      'Aucun des deux ne tient seul, mais ensemble ils tiennent. Là où le boulet tombe, le choc a alors deux chemins pour s’en aller : le hauban, vers le sommet de la pile, et le treillis, vers les appuis. Chacun n’en porte qu’une part. Ne laisse jamais une charge dépendre d’une seule pièce : c’est la redondance.',
      'Le tablier en trois parties : une rampe depuis chaque rive, un palier devant la pile. Dessous, un treillis de bois d’un mètre de haut, qui suit la pente : un V sous chaque tronçon, pointes reliées par une membrure. Et quatre haubans depuis le sommet de la pile, vers les joints situés à 8 et 10 m de chaque rive, là où tombent les boulets.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Là où ce boulet est tombé, le choc n’avait qu’un chemin pour s’en aller, et ce chemin a cédé. Donne-lui-en deux : un treillis tout le long du tablier, qui relie chaque joint à ses voisins, et un hauban vers le joint où tombe le boulet.',
    },
    ...sky.clear(),
    theme: 'meadow',
  };
}

export const FORTRESS_LEVELS: LevelDef[] = [lePremierBoulet(), leBouclier(), tirCroise()];
