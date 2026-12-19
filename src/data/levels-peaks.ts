import { Blueprint } from '../sim/design';
import { bounds, bus, car, scooter, truck, van } from './level-kit';
import { ground, mesa, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 4. Les sommets ─────────────────────────────

function laPasserelle(): LevelDef {
  const anchors = points([0, 0], [20, 0], [-1, 5], [21, 5], [0, -4], [20, -4]);
  return {
    id: 'la-passerelle',
    world: 4,
    name: 'La passerelle',
    concept: 'Le vent',
    brief:
      'Deux scooters, c’est léger : un simple ruban de tablier les porterait. Mais ici le vent souffle en rafales à plus de 100 km/h. Il soulève le tablier, le rabat, le secoue. Un câble ne retient que dans un sens…',
    terrain: [ground([0, 0], [0, -5], [0.6, -10], [0, -34], [20, -34], [19.4, -10], [20, -5], [20, 0])],
    backdrop: [mesa('left', 0), mesa('right', 20)],
    anchors,
    vehicles: [scooter(-3, 28), scooter(-7, 24, 2)],
    bounds,
    view: viewBox(-6, 26, -5, 7),
    axis: 10,
    materials: ['road', 'wood', 'cable'],
    budget: 13500,
    expertBudget: 9500,
    hints: [
      'Teste d’abord le tablier seul et regarde-le danser. Le vent le pousse tantôt vers le haut, tantôt vers le bas.',
      'Des haubans venus d’en haut l’empêchent de descendre, mais se détendent dès que le vent le soulève. Il en faut aussi qui tirent vers le bas.',
      'Tiens les joints du tablier situés à 4 et 8 m de chaque rive par deux câbles chacun : un vers l’ancrage haut, un vers l’ancrage bas de la même rive.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 20, 0).cable([-1, 5], [4, 0]).cable([-1, 5], [8, 0]).cable([0, -4], [4, 0]).cable([0, -4], [8, 0]).mirror(10).build(),
    lesson: 'vent',
    ...sky.wind(28, { gust: 0.8, period: 4, vertical: 10 }),
    theme: 'peaks',
  };
}

function premiereNeige(): LevelDef {
  const anchors = points([0, 0], [14, 0], [0, -3], [14, -3]);
  const b = new Blueprint(anchors).road(0, 0, 14, 0);
  for (let x = 0; x < 14; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([0, -3], [1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2], [14, -3]);
  return {
    id: 'premiere-neige',
    world: 4,
    name: 'Première neige',
    concept: 'Charges réparties',
    brief:
      'Il a neigé toute la nuit : trente centimètres de neige lourde, soit 300 kg sur chaque mètre de tablier. Cette charge-là ne roule pas. Elle pèse partout à la fois, avant même que la camionnette ne s’engage.',
    terrain: [ground([0, 0], [0, -4], [1.5, -13], [12.5, -13], [14, -4], [14, 0])],
    anchors,
    vehicles: [van(-6, 27), car(-15, 20)],
    bounds,
    view: viewBox(-8, 22, -5, 4),
    axis: 7,
    materials: ['road', 'wood', 'steel'],
    budget: 9800,
    expertBudget: 7000,
    hints: [
      'Essaie ton treillis habituel, tout en bois, sous le tablier. Sous la neige, c’est sa membrure du bas qui casse : elle est tirée de toutes parts, et le plus fort en son milieu.',
      'Deux remèdes. Une membrure basse en acier… ou bien relier les deux bouts du treillis aux ancrages bas des parois. Ainsi encastré dans la roche, le treillis fléchit beaucoup moins en son milieu.',
      'Un V de bois sous chaque tronçon du tablier, pointes à 2 m sous la route, reliées par une membrure horizontale en bois. Puis relie la première et la dernière pointe aux ancrages bas des parois.',
    ],
    solution: b.build(),
    lesson: 'charge-repartie',
    ...sky.snow(300),
    theme: 'peaks',
  };
}

function coupDeVent(): LevelDef {
  const anchors = points([0, 0], [20, 0], [10, -3], [0, -4], [20, -4]);
  const b = new Blueprint(anchors).road(0, 0, 20, 0).steel([10, -3], [10, 0], [10, 3], [10, 6]);
  b.cable([10, 6], [0, 0]).cable([10, 6], [2, 0]).cable([10, 6], [4, 0]).cable([10, 6], [6, 0]).cable([10, 3], [8, 0]).cable([10, 3], [6, 0]);
  b.cable([0, -4], [4, 0]).cable([10, -3], [6, 0]).cable([0, -4], [2, 0]).cable([10, -3], [8, 0]).mirror(10);
  return {
    id: 'coup-de-vent',
    world: 4,
    name: 'Coup de vent',
    concept: 'Haubaner dans les deux sens',
    brief:
      'Tu connais ce site : une aiguille au milieu, vingt mètres à franchir. Mais nous voilà en altitude, en pleine tempête. Un pont à haubans léger s’envolerait. À toi de le retenir… ou de bâtir plus lourd et plus raide.',
    terrain: [ground([0, 0], [0, -5], [0.5, -9], [0, -34], [8, -34], [9, -3], [11, -3], [12, -34], [20, -34], [19.5, -9], [20, -5], [20, 0])],
    anchors,
    vehicles: [car(-5, 32), van(-13, 25)],
    bounds,
    view: viewBox(-7, 27, -5, 8),
    axis: 10,
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 25500,
    expertBudget: 18500,
    hints: [
      'Reprends ton pont à haubans et teste-le : entre deux rafales, le tablier se soulève, les haubans se détendent, puis tout retombe d’un coup.',
      'Ajoute des câbles qui tirent le tablier vers le bas, depuis les ancrages des parois et le pied du mât. Ou change de famille : un treillis d’acier, lourd et raide, se moque du vent.',
      'Le pont à haubans du niveau « Le mât », plus huit câbles de retenue : des ancrages bas des parois vers les joints à 2 et 4 m de chaque rive, et du pied du mât vers les joints à 2 et 4 m de part et d’autre.',
    ],
    solution: b.build(),
    lesson: 'vent',
    ...sky.storm(26, { vertical: 9 }),
    theme: 'peaks',
  };
}

/** Under each ramp of the pass, the points of the V's climb in steps with the road: the truss stays 1.5 to 2.5 m deep. */
const COL_POINTS = [-2, -2, -1, -1, -1, -1, 0];

function leCol(): LevelDef {
  const anchors = points([0, 0], [16, 2], [18, 2], [34, 0], [0, -3], [34, -3], [15, -1], [19, -1], [14, -4], [20, -4]);
  // The left ramp, then its mirror image. Steel in the two V's nearest each support, wood in the three of the middle.
  const b = new Blueprint(anchors).road(0, 0, 16, 2);
  const deck = (k: number): [number, number] => [2 * k, 0.25 * k];
  const point = (j: number): [number, number] => [2 * j + 1, COL_POINTS[j]];
  for (let k = 0; k < 7; k++) {
    const mat = k <= 1 || k >= 5 ? 'steel' : 'wood';
    b.add(mat, ...deck(k), ...point(k)).add(mat, ...point(k), ...deck(k + 1));
  }
  for (let j = 0; j < 6; j++) b.steel(point(j), point(j + 1));
  b.steel([0, -3], point(0)).steel(point(6), [15, -1]).steel(deck(7), [15, -1]).mirror(17);
  return {
    id: 'le-col',
    world: 4,
    name: 'Le col',
    concept: 'L’effort tranchant',
    brief:
      'Un rocher barre la gorge, plus haut que les deux rives : la route doit monter dessus, puis redescendre. Deux rampes de seize mètres, chacune posée sur une rive et sur le rocher. Un tablier se trace d’un seul trait d’un ancrage à l’autre, même en pente. Le budget ne paie pas de l’acier partout : cherche où chaque rampe travaille le plus.',
    terrain: [ground([0, 0], [0, -5], [0.5, -9], [0, -34], [10, -34], [12, -10], [14, -4], [15, -1], [16, 2], [18, 2], [19, -1], [20, -4], [22, -10], [24, -34], [34, -34], [33.5, -9], [34, -5], [34, 0])],
    anchors,
    vehicles: [truck(-7, 50), van(-17, 41)],
    bounds,
    view: viewBox(-9, 43, -6, 9),
    axis: 17,
    materials: ['road', 'wood', 'steel'],
    budget: 36500,
    expertBudget: 30500,
    hints: [
      'Trace les deux rampes, puis un treillis tout en bois sous chacune, et teste. Regarde quelles diagonales cassent ou rougissent les premières : où sont-elles, le long de la rampe ?',
      'Dans une poutre posée sur deux appuis, les diagonales forcent près des appuis, et presque pas au milieu. Pour les membrures, c’est l’inverse. Garde le bois là où ça force peu.',
      'Sous chaque rampe, sept V dont les pointes montent par paliers avec la route : 2 m sous le niveau de la rive pour les deux premières, 1 m pour les quatre suivantes, au niveau de la rive pour la dernière. Une membrure d’acier de pointe en pointe. En acier aussi, les deux V les plus proches de chaque appui ; en bois, les trois du milieu. Puis trois jambes d’acier : de l’ancrage bas de la rive à la première pointe, et de l’ancrage haut du rocher à la dernière pointe et au dernier joint de la route.',
    ],
    solution: b.build(),
    failTips: {
      buckling: 'Une diagonale a flambé. Regarde où elle était : près d’un appui, là où toute la charge de la rampe descend vers le sol. C’est là que les diagonales doivent être en acier.',
    },
    lesson: 'tranchant',
    ...sky.clear(),
    theme: 'peaks',
  };
}

/** A rock pinnacle standing behind the road, its top at (x, 16.2): the mast nature left for a hanging bridge. */
function pinnacle(x: number, side: 1 | -1): { x: number; y: number }[] {
  const shape: [number, number][] = [
    [-7.2, 1],
    [-7, 5],
    [-5.6, 8.2],
    [-4, 9.5],
    [-3, 12],
    [-1.6, 13],
    [-0.8, 15.8],
    [0.3, 16.2],
    [0.8, 14],
    [0.9, 10],
    [0.7, 6.5],
    [0.7, 1],
  ];
  return shape.map(([dx, y]) => ({ x: x + side * dx, y }));
}

function laRouteDesCretes(): LevelDef {
  const anchors = points(
    // The climb, and the rock half-way up it.
    [0, 0],
    [16, 4],
    [0, -3],
    [16, 1],
    [8, -1],
    // The summit, between two pinnacles.
    [28, 7],
    [48, 7],
    [28, 4],
    [48, 4],
    [28, 15],
    [48, 15],
    // The way down, and its rock.
    [56, 7],
    [72, 3],
    [56, 4],
    [72, 0],
    [64, 2],
    // The foot of the descent.
    [80, 1],
    [94, 1],
    [80, -2],
    [94, -2],
  );
  const b = new Blueprint(anchors);
  // Steel in the V's that stand next to a support, wood in the others; for the last bridge, which has no rock, the two V's of each end.
  const bySupports = (k: number, n: number): 'steel' | 'wood' => (k === 0 || k === n - 1 || k === 3 || k === 4 ? 'steel' : 'wood');
  const twoEnds = (k: number, n: number): 'steel' | 'wood' => (k <= 1 || k >= n - 2 ? 'steel' : 'wood');
  deckOnTruss(b, 0, 0, 16, 4, { web: bySupports, chord: 'wood' });
  const up = (k: number) => trussPoint(0, 0, 16, 4, k);
  b.steel([0, -3], up(0)).steel([8, -1], up(3)).steel([8, -1], up(4)).steel(up(7), [16, 1]);
  b.road(28, 7, 48, 7);
  for (const x of [30, 32, 34, 36, 38]) b.cable([28, 15], [x, 7]);
  for (const x of [38, 40, 42, 44, 46]) b.cable([48, 15], [x, 7]);
  deckOnTruss(b, 56, 7, 72, 3, { web: bySupports, chord: 'wood' });
  const down = (k: number) => trussPoint(56, 7, 72, 3, k);
  b.steel([56, 4], down(0)).steel([64, 2], down(3)).steel([64, 2], down(4)).steel(down(7), [72, 0]);
  deckOnTruss(b, 80, 1, 94, 1, { web: twoEnds, chord: 'wood' });
  const foot = (k: number) => trussPoint(80, 1, 94, 1, k);
  b.steel([80, -2], foot(0)).steel(foot(6), [94, -2]);
  return {
    id: 'la-route-des-cretes',
    world: 4,
    name: 'La route des crêtes',
    concept: 'Quatre ponts, une seule route',
    brief:
      'Quatre-vingt-quatorze mètres de route de montagne, et quatre brèches. La route grimpe de sept mètres, passe au sommet, puis redescend. À chaque brèche son pont : une rampe posée sur un rocher, une travée suspendue entre deux aiguilles, une descente, et un dernier pont au pied de la pente. Un autocar attend en bas. Prends ton temps : zoome sur chaque brèche, l’une après l’autre.',
    terrain: [
      ground(
        [0, 0],
        [0, -5],
        [0.6, -11],
        [0, -34],
        [5, -34],
        [6.6, -12],
        [7, -1],
        [9, -1],
        [9.4, -12],
        [11, -34],
        [16, -34],
        [15.4, -9],
        [16, -1],
        [16, 4],
        [28, 7],
        [28, 1],
        [27.4, -8],
        [28, -34],
        [48, -34],
        [48.6, -8],
        [48, 1],
        [48, 7],
        [56, 7],
        [56, 1],
        [55.4, -9],
        [56, -34],
        [61, -34],
        [62.6, -10],
        [63, 2],
        [65, 2],
        [65.4, -10],
        [67, -34],
        [72, -34],
        [72.6, -9],
        [72, -2],
        [72, 3],
        [80, 1],
        [80, -4],
        [79.4, -10],
        [80, -34],
        [94, -34],
        [94.6, -10],
        [94, -4],
        [94, 1],
      ),
    ],
    backdrop: [pinnacle(28, 1), pinnacle(48, -1)],
    course: [
      [-60, 0],
      [0, 0],
      [16, 4],
      [28, 7],
      [48, 7],
      [56, 7],
      [72, 3],
      [80, 1],
      [94, 1],
      [160, 1],
    ],
    anchors,
    vehicles: [bus(-8, 113), car(-19, 104)],
    bounds: { minX: -80, maxX: 180, minY: -50, maxY: 50 },
    view: viewBox(-10, 104, -7, 18),
    axis: 38,
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 64000,
    expertBudget: 50000,
    hints: [
      'Commence par la route : un trait de tablier d’un ancrage à l’autre au-dessus de chaque brèche, même là où elle monte ou descend. Puis teste : l’autocar te montre laquelle cède la première.',
      'Première et troisième brèches : un rocher au milieu, donc un treillis sous le tablier, posé sur les deux rives et sur le rocher. Au sommet, pas de rocher mais deux aiguilles : un câble de chaque aiguille vers chaque joint du tablier à sa portée. Dernière brèche : un treillis d’une paroi à l’autre.',
      'Sous les trois ponts en treillis : des V dont les pointes restent à 2 m environ sous la route, une membrure de bois de pointe en pointe, et des jambes d’acier depuis chaque ancrage (parois, rochers) vers les pointes voisines. En acier, les V qui touchent un appui, et les deux de chaque bout pour le dernier pont ; en bois, les autres. Au sommet, cinq câbles par aiguille : un par joint, jusqu’au milieu.',
    ],
    solution: b.build(),
    lesson: 'profil',
    ...sky.clear(),
    theme: 'peaks',
  };
}

/** The levels of this world, in the order the player meets them. */
export const PEAKS_LEVELS = [laPasserelle, premiereNeige, coupDeVent, leCol, laRouteDesCretes];
