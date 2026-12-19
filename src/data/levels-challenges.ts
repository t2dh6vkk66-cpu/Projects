import { Blueprint } from '../sim/design';
import { bounds, bus, car, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { groundUnder, roadLine, type Corner } from './road-line';
import { sky } from './weather';

// ───────────────────────────── Défis d’ingénieur ─────────────────────────────

/** A third of a metre, to the millimetre: where a deck that climbs 1 m in 3 or in 6 puts its joints. */
const mm = (v: number): number => Math.round(v * 1000) / 1000;

function leSaut(): LevelDef {
  // A car at 58 km/h and 150 m of road that it must not leave. The road curves up to the edge of a canyon
  // that nothing may span: a ramp to build, 6 m at 1 in 3, throws the car 13 m onto a knoll. Down at 1 in 3
  // into a hollow of 20 m that turns by sixths (a radius of 30 m: the car weighs twice its weight there),
  // up at 1 in 3 to a crest where the rock itself is the ramp: the second gap is flown over, and needs nothing.
  const corners: Corner[] = [
    [-80, 0],
    [-6, 0, 8],
    [0, 2],
    [6, 4],
    [16, mm(4 - 1 / 6)],
    [19, mm(4 - 1 / 6 - 0.5)],
    [38, -3],
    [44, -4],
    [52, -4],
    [58, -3],
    [70, 1],
    [72, 1],
    [80, 1],
    [82, 1],
    [85, 0.5],
    [100, -4.5, 16],
    [220, -4.5],
  ];
  const line = roadLine(corners);
  const anchors = points([0, 2], [0, -1], [38, -3], [58, -3], [38, -6], [58, -6], [44, -7], [52, -7], [72, 1], [80, 1], [72, -2], [80, -2]);
  const b = new Blueprint(anchors);
  // The ramp: three pieces of deck on a truss from the cliff.
  b.road(0, 2, 6, 4);
  b.wood([0, -1], [2, 1], [0, 2]).wood([2, 1], [4, 2]).add('wood', 2, 1, 2, mm(2 + 2 / 3)).add('wood', 4, 2, 4, mm(2 + 4 / 3)).add('wood', 2, 1, 4, mm(2 + 4 / 3)).wood([4, 2], [6, 4]);
  // The hollow: a deck that turns by sixths, on two needles and the walls.
  b.road(38, -3, 44, -4).road(44, -4, 52, -4).road(52, -4, 58, -3);
  // Wood, but for the strut that leans the way the car goes, on each needle: those two take the most.
  b.wood([44, -7], [44, -4]).steel([44, -7], [46, -4]).add('wood', 44, -7, 42, mm(-4 + 1 / 3));
  b.wood([52, -7], [52, -4]).wood([52, -7], [50, -4]).add('steel', 52, -7, 54, mm(-4 + 1 / 3));
  b.add('wood', 38, -6, 40, mm(-3 - 1 / 3)).add('wood', 58, -6, 56, mm(-3 - 1 / 3));
  return {
    id: 'le-saut',
    rev: 2,
    world: 7,
    name: 'Le saut',
    concept: 'Vitesse et trajectoire',
    brief:
      'Une ligne à haute tension traverse le canyon : interdiction d’y construire. Reste une solution de cascadeur. La voiture arrive lancée à 58 km/h : donne-lui un tremplin au bord du vide, la butte d’en face la recevra. Plus loin, la route plonge dans un creux qu’il faut franchir, puis remonte vers une crête et un second vide. À cette vitesse, une voiture ne pèse plus son poids : bien plus au fond d’un creux, bien moins au sommet d’une bosse.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 0, to: 16, bed: [[0, -2], [1, -14], [15, -14], [16, -2]] },
          { from: 38, to: 58, bed: [[38, -7], [39, -12], ...spike(44, -7, -12), ...spike(52, -7, -12), [57, -12], [58, -7]] },
          { from: 72, to: 80, bed: [[72, -3], [73, -9], [79, -9], [80, -3]] },
        ]),
      ),
    ],
    course: line,
    flights: [
      [6, 16],
      [72, 80],
    ],
    anchors,
    vehicles: [car(-34, 116, 0, 16)],
    bounds: { minX: -100, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-38, 122, -13, 12),
    noBuild: [{ x1: 7, y1: -13, x2: 16, y2: 12, label: 'Ligne à haute tension' }],
    materials: ['road', 'wood', 'steel'],
    budget: 12600,
    expertBudget: 8700,
    hints: [
      'Une fois en l’air, la voiture suit une parabole : elle garde sa vitesse vers l’avant pendant que la pesanteur la ramène vers le sol. Donne-lui un tremplin qui prolonge la route : elle arrive au bord en montant de 1 m tous les 3 m, fais monter le tablier de même, sur 6 m. Seul, il basculerait : tiens-le par des triangles de bois depuis l’ancrage de la falaise.',
      'Au fond du creux, la route oblige la voiture à remonter : elle la pousse vers le haut bien plus fort que son poids. À 58 km/h, dans ce creux de 30 m de rayon, elle pèse 2,4 fois son poids ; à 25 km/h, elle n’en pèserait que 1,5. Donne donc à ton pont un tablier qui tourne peu à peu, comme la route, et de quoi porter une voiture deux fois plus lourde qu’elle n’est. Et à la crête, regarde ses roues : touchent-elles encore quelque chose ?',
      'Le tremplin : un trait de tablier depuis le bord, 6 m plus loin et 2 m plus haut. Dessous, en bois : de l’ancrage de la falaise, une barre vers un joint situé 2 m plus loin et 2 m plus haut ; de ce joint, une barre vers le bord, un poteau vers le premier joint du tablier, une barre vers le deuxième, et une autre vers un second joint, 2 m plus loin et 1 m plus haut ; de celui-ci, un poteau vers le deuxième joint du tablier et une barre vers le bout du tremplin. Le creux : trois traits de tablier, 6 m qui descendent de 1 m, 8 m à plat, 6 m qui remontent de 1 m. Sur chaque aiguille : un poteau de bois, et une barre vers chacun des deux joints voisins du tablier, en bois vers l’arrière, en acier vers l’avant. Une béquille de bois depuis chaque paroi, vers le premier joint du tablier. Au-dessus du second vide : rien. La voiture le survole.',
    ],
    solution: b.build(),
    lesson: 'vitesse',
    ...sky.clear(),
    theme: 'dusk',
  };
}

/** A needle of rock standing in a gap: its flat top, a metre wide, around `x` at height `top`, down to the bed at `floor`. */
function spike(x: number, top: number, floor: number): [number, number][] {
  return [
    [x - 1.4, floor],
    [x - 0.5, top],
    [x + 0.5, top],
    [x + 1.4, floor],
  ];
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
