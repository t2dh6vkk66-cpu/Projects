import { Blueprint } from '../sim/design';
import { bounds, bus, car, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { sky } from './weather';

// ───────────────────────────── Défis d’ingénieur ─────────────────────────────

/**
 * The landing hill of the jump, from its top to the road below: heights every metre from x = 15.
 * It runs just under the flight of a car thrown by a two-piece ramp, 0.9 m below it at the top and
 * meeting it nine metres further, so that the wheels come down almost along the slope. Then it
 * straightens and flattens out gently: a car arriving at 60 km/h must not be squashed into a hollow.
 */
const LANDING = [
  4.39, 4.41, 4.37, 4.18, 3.93, 3.63, 3.26, 2.84, 2.37, 1.84, 1.31, 0.77, 0.24, -0.3, -0.82, -1.3, -1.76, -2.17, -2.56, -2.91, -3.23, -3.51, -3.77, -3.98, -4.17,
  -4.32, -4.43, -4.52, -4.57, -4.59,
];

function leSaut(): LevelDef {
  const anchors = points([0, 1], [0, -2]);
  const b = new Blueprint(anchors).road(0, 1, 4, 3).wood([0, -2], [2, 0], [0, 1]).wood([2, 0], [2, 2]).wood([2, 0], [4, 3]);
  // The road rises towards the edge in a smooth curve: one metre over the last six.
  const runUp: [number, number][] = [-6, -5, -4, -3, -2, -1].map((x) => [x, Math.round(((x + 6) / 6) ** 2 * 100) / 100]);
  const hill: [number, number][] = LANDING.map((y, i) => [15 + i, y]);
  return {
    id: 'le-saut',
    world: 7,
    name: 'Le saut',
    concept: 'Vitesse et trajectoire',
    brief:
      'Une ligne à haute tension traverse le canyon : interdiction d’y construire. Reste une solution de cascadeur. La voiture arrive lancée à près de 60 km/h : donne-lui un tremplin, la pesanteur fera le reste. En face, la route redescend le long d’une butte : de quoi se recevoir en douceur.',
    terrain: [ground(...runUp, [0, 1], [0, -4], [0.5, -9], [0, -34], [15, -34], [14.5, -9], [15, -3], ...hill)],
    anchors,
    vehicles: [car(-34, 50, 0, 16)],
    bounds,
    view: viewBox(-8, 54, -6, 9),
    noBuild: [{ x1: 5, y1: -6, x2: 15, y2: 9, label: 'Ligne à haute tension' }],
    materials: ['road', 'wood', 'steel'],
    budget: 3000,
    expertBudget: 1200,
    hints: [
      'Une fois en l’air, la voiture suit une parabole : elle garde sa vitesse horizontale pendant que la pesanteur la ramène vers le sol. Plus elle décolle vite et haut, plus elle va loin.',
      'Le tablier peut monter : chaque tronçon avance de 2 m et s’élève de 1 m. Seul, il basculerait sous la voiture : tiens chacun de ses joints par des barres qui forment des triangles avec la falaise. Et fais solide : au pied du tremplin, la route change de pente d’un coup, et les roues appuient un instant près de quatre fois plus fort que le poids de la voiture.',
      'Deux tronçons de tablier qui montent depuis le bord de la falaise. Dessous, en bois : de l’ancrage bas vers un joint situé 2 m plus loin et 1 m sous le bord, puis de ce joint vers le bord et vers les deux joints du tremplin.',
    ],
    solution: b.build(),
    lesson: 'vitesse',
    ...sky.clear(),
    theme: 'dusk',
  };
}

function laSecousse(): LevelDef {
  const anchors = points([0, 0], [12, 0], [0, -3], [12, -3]);
  const b = new Blueprint(anchors).road(0, 0, 12, 0);
  for (let x = 0; x < 12; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2]);
  return {
    id: 'la-secousse',
    world: 7,
    name: 'La secousse',
    concept: 'Marge de sécurité',
    brief:
      'Zone sismique ! Pendant que la camionnette traverse, la terre va trembler : le sol bouge de gauche à droite et de haut en bas. Un pont calculé au plus juste n’y survivra pas. Garde de la réserve.',
    terrain: [ground([0, 0], [0, -4], [1.5, -12], [10.5, -12], [12, -4], [12, 0])],
    anchors,
    vehicles: [van(-6, 18)],
    bounds,
    view: viewBox(-8, 20, -5, 4),
    axis: 6,
    quake: { start: 2, duration: 7, accel: 5, freq: 1.3, vertical: 6 },
    materials: ['road', 'wood', 'steel'],
    budget: 7400,
    expertBudget: 6200,
    hints: [
      'Pendant la secousse, tout pèse par moments moitié plus lourd. Un pont qui travaille à 90 % au calme casse à coup sûr.',
      'Vise une charge maximale de 60 % sans séisme : un treillis complet, sans barre longue ni joint laissé sans soutien.',
      'Un treillis sous le tablier, tout en bois : un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure horizontale.',
    ],
    solution: b.build(),
    lesson: 'seisme',
    ...sky.cloudy(),
    theme: 'dusk',
  };
}

function missionLune(): LevelDef {
  const anchors = points([0, 0], [24, 0]);
  const b = new Blueprint(anchors).road(0, 0, 24, 0);
  for (let x = 0; x < 24; x += 2) b.wood([x, 0], [x + 1, 2], [x + 2, 0]);
  b.wood([1, 2], [3, 2], [5, 2], [7, 2], [9, 2], [11, 2], [13, 2], [15, 2], [17, 2], [19, 2], [21, 2], [23, 2]);
  return {
    id: 'mission-lune',
    world: 7,
    name: 'Mission Lune',
    concept: 'Masse et poids',
    brief:
      'Base lunaire, cratère de 24 m. Un camion de ravitaillement doit passer, et tu n’as que du bois dans la soute. Sur Terre, ce serait sans espoir. Mais ici, la pesanteur est six fois plus faible…',
    terrain: [ground([0, 0], [1, -6], [3, -9], [21, -9], [23, -6], [24, 0])],
    anchors,
    vehicles: [truck(-8, 32)],
    bounds,
    view: viewBox(-10, 34, -4, 6),
    axis: 12,
    gravity: 1.62,
    materials: ['road', 'wood'],
    budget: 14000,
    expertBudget: 12500,
    hints: [
      'Sur la Lune, le camion de 9,6 tonnes ne pèse que 16 kN : à peine plus qu’une voiture sur Terre. Et ton pont, lui aussi, pèse six fois moins.',
      'Un treillis en bois suffit donc, même sur 24 m. Mais chaque joint du tablier doit rester soutenu.',
      'Un treillis au-dessus du tablier, tout en bois : un V renversé sur chaque tronçon, pointe à 2 m de haut, et une membrure qui relie toutes les pointes.',
    ],
    solution: b.build(),
    lesson: 'pesanteur',
    ...sky.space(),
    theme: 'moon',
  };
}

function leGrandPont(): LevelDef {
  const anchors = points([0, 0], [30, 0], [10, -2], [20, -2], [0, -3], [30, -3]);
  const b = new Blueprint(anchors).road(0, 0, 30, 0).steel([10, -2], [10, 0]).steel([20, -2], [20, 0]);
  b.steel([10, -2], [8, 0]).steel([10, -2], [12, 0]).steel([20, -2], [18, 0]).steel([20, -2], [22, 0]).steel([0, -3], [2, 0]).steel([30, -3], [28, 0]);
  for (const x0 of [2, 12, 22]) {
    b.steel([x0, 0], [x0 + 1, 2], [x0 + 3, 2], [x0 + 5, 2], [x0 + 6, 0]).wood([x0 + 1, 2], [x0 + 2, 0], [x0 + 3, 2], [x0 + 4, 0], [x0 + 5, 2]);
  }
  return {
    id: 'le-grand-pont',
    world: 7,
    name: 'Le grand pont',
    concept: 'Chef-d’œuvre',
    brief:
      'Trente mètres d’estuaire, deux îlots, du vent, de la houle… et un autobus de 12,9 tonnes suivi d’une voiture. Tout ce que tu as appris va servir. Prends ton temps : c’est ton chef-d’œuvre.',
    terrain: [ground([0, 0], [0, -3], [1, -8], [8, -8], [9, -2], [11, -2], [12, -8], [18, -8], [19, -2], [21, -2], [22, -8], [29, -8], [30, -3], [30, 0])],
    anchors,
    vehicles: [bus(-8, 46), car(-20, 37)],
    bounds,
    view: viewBox(-10, 40, -5, 6),
    axis: 15,
    water: { level: -4.5, waveAmp: 0.15, waveLength: 9, wavePeriod: 3 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 25000,
    expertBudget: 19500,
    hints: [
      'Les deux îlots découpent le pont en trois travées de 10 m. Commence par poser une pile d’acier sur chacun.',
      'Depuis chaque îlot et chaque ancrage de paroi, des jambes de force en acier raccourcissent encore les travées : il ne reste que 6 m à franchir entre deux appuis.',
      'Sur chaque îlot : une pile verticale et deux jambes de force vers les joints voisins. Une jambe de force depuis chaque paroi. Puis, au-dessus de chacune des trois travées de 6 m, un treillis : membrure haute en acier à 2 m, diagonales en bois.',
    ],
    solution: b.build(),
    lesson: 'securite',
    ...sky.rain(10),
    theme: 'river',
  };
}

/** The levels of this world, in the order the player meets them. */
export const CHALLENGE_LEVELS = [leSaut, laSecousse, missionLune, leGrandPont];
