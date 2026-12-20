import { Blueprint } from '../sim/design';
import { bus, car, scooter, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { roundedCorner } from './road-line';
import { sky } from './weather';

// ───────────────────────────── 2. Le canyon ─────────────────────────────

/** The girder of the mine: its length, and the needles it rests on, m. */
const GIRDER_SPAN = 80;
const GIRDER_NEEDLES = [16, 32, 48, 64];

/**
 * The girder of the mine: a level deck from rim to rim over the needles, and a truss above it, a
 * V upside down over each piece of deck, their points 2 m above the road joined by a chord.
 * `steelWeb` says which V's are of steel, by the abscissa of their point; `steelChord` which pieces
 * of the chord, by the abscissa of their middle. The rest is wood.
 */
export function mineGirder(anchors: { x: number; y: number }[], steelWeb: (x: number) => boolean, steelChord: (x: number) => boolean): Blueprint {
  const L = GIRDER_SPAN;
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  for (let x = 1; x < L; x += 2) b.path(steelWeb(x) ? 'steel' : 'wood', [x - 1, 0], [x, 2], [x + 1, 0]);
  for (let x = 2; x < L - 1; x += 2) b.add(steelChord(x) ? 'steel' : 'wood', x - 1, 2, x + 1, 2);
  return b;
}

/** How far a point of the girder is from the nearest needle, m. */
const fromNeedle = (x: number): number => Math.min(...GIRDER_NEEDLES.map((n) => Math.abs(x - n)));

function poidsLourd(): LevelDef {
  const L = GIRDER_SPAN;
  const anchors = points([0, 0], [L, 0], ...GIRDER_NEEDLES.map((x): [number, number] => [x, 0]));
  // Steel where the girder works hardest: the three V's on each side of every needle and the two of each rim,
  // and the chord between the needles. Wood in the V's of the middle of each span, and in the chord over the needles.
  const b = mineGirder(
    anchors,
    (x) => fromNeedle(x) <= 5 || x <= 3 || x >= L - 3,
    (x) => fromNeedle(x) > 2,
  );
  // The foot of the climb beyond the far rim, rounded by the rock over 8 m: where the road went at once from
  // level to three in ten, the nose of the lorry came down onto it.
  const foot = roundedCorner([L, 0], [L + 6, 0], [L + 40, 10], 8);
  /** A needle of rock that rises from the floor of the canyon to the road. */
  const rock = (x: number): [number, number][] => [
    [x - 2.4, -46],
    [x - 0.9, -15],
    [x - 0.4, 0],
    [x + 0.4, 0],
    [x + 0.9, -15],
    [x + 2.4, -46],
  ];
  return {
    id: 'poids-lourd',
    rev: 2,
    world: 2,
    name: 'Poids lourd',
    concept: 'Choisir ses matériaux',
    brief:
      'Quatre-vingts mètres d’un bord à l’autre du canyon, et quatre aiguilles de roche où se poser : la mine veut un pont d’un seul tenant : un treillis au-dessus de la route, comme sur un pont de chemin de fer. Son camion de 9,6 tonnes casserait du bois seul. Voici l’acier : cinq fois plus solide, mais trois fois plus lourd et trois fois plus cher, et la mine n’en livre que 190 mètres. Trouve où il est indispensable, et où le bois suffit. Après le pont, la route grimpe de dix mètres jusqu’au carreau de la mine.',
    terrain: [ground([0, 0], [0, -5], [0.6, -12], [0, -46], ...GIRDER_NEEDLES.flatMap(rock), [L, -46], [L - 0.6, -12], [L, -5], [L, 0], ...foot, [L + 40, 10])],
    course: [[-100, 0], [0, 0], [L, 0], ...foot, [L + 40, 10], [L + 120, 10]],
    anchors,
    vehicles: [truck(-7, L + 62)],
    bounds: { minX: -90, maxX: L + 130, minY: -60, maxY: 50 },
    view: viewBox(-12, L + 50, -8, 14),
    axis: L / 2,
    materials: ['road', 'wood', 'steel'],
    limits: { steel: { metres: 190 } },
    budget: 87000,
    expertBudget: 72000,
    hints: [
      'Trace le tablier d’un bord à l’autre, puis le treillis au-dessus : un V renversé sur chaque tronçon, pointe à 2 m de haut, et une membrure qui relie les pointes. Fais-le d’abord tout en bois et teste : la pièce qui cède la première te montre où commencer.',
      'Deux sortes de pièces forcent. Près de chaque appui, rive ou aiguille, ce sont les diagonales : tout le poids du camion descend par elles. Au milieu de chaque travée, c’est la membrure du haut, comprimée. Passe-les en acier, sans dépasser 190 m : ailleurs, le bois suffit.',
      'En acier : les trois V de part et d’autre de chaque aiguille, les deux V de chaque rive, et la membrure du haut, sauf ses trois tronçons au-dessus de chaque aiguille. En bois : tout le reste, c’est-à-dire les V du milieu de chaque travée, et la membrure au-dessus des aiguilles, où elle est tirée.',
    ],
    solution: b.build(),
    lesson: 'materiaux',
    ...sky.clear(),
    theme: 'canyon',
  };
}

/** Length of the old bridge, and where its three stone piers stand, m. */
const OLD_SPAN = 52;
const OLD_PIERS = [11, 27, 41];

/** A stone pier two metres wide, its top `top` and its foot far below: upright faces, a wider base. */
function pier(x: number, top: number): { x: number; y: number }[] {
  return points([x - 1.7, -16], [x - 1, top - 5.2], [x - 1, top], [x + 1, top], [x + 1, top - 5.2], [x + 1.7, -16]);
}

function leVieuxPont(): LevelDef {
  const L = OLD_SPAN;
  const anchors = points(
    // The banks, and the tops of the three piers, where the old truss sits.
    [0, 0],
    [L, 0],
    ...OLD_PIERS.map((x): [number, number] => [x, -2]),
    // What the old builders left unused: a ring in each wall, a corbel on each face of the piers, a rock in the bed.
    [0, -3],
    [L, -3],
    ...OLD_PIERS.flatMap((x): [number, number][] => [
      [x - 1, -5],
      [x + 1, -5],
    ]),
    [19, -6],
  );
  // The bridge that is there already: four spans of deck on wooden V's, their points joined by a wooden chord that rests on the piers.
  const old = new Blueprint(anchors).road(0, 0, L, 0);
  for (let x = 0; x < L; x += 2) old.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  for (let x = 1; x < L - 1; x += 2) old.wood([x, -2], [x + 2, -2]);
  // What saves it: nine bars of steel, each from an anchor left unused to a joint of the low chord.
  const added = new Blueprint(anchors).steel([0, -3], [3, -2]).steel([19, -6], [19, -2]).steel([L, -3], [L - 3, -2]);
  for (const x of OLD_PIERS) added.steel([x - 1, -5], [x - 4, -2]).steel([x + 1, -5], [x + 4, -2]);
  // The feet of the two slopes, rounded by the rock over 8 m each: where the road went at once from three in ten
  // to level, and back, the nose of the lorry came down onto it.
  const down = roundedCorner([-30, 6], [-10, 0], [0, 0], 8);
  const up = roundedCorner([L, 0], [L + 6, 0], [L + 26, 6], 8);
  return {
    id: 'le-vieux-pont',
    rev: 2,
    world: 2,
    name: 'Le vieux pont',
    concept: 'Lire les charges',
    brief:
      'Cinquante-deux mètres de bois sur trois piles de pierre, au fond du ravin : ce pont a vu passer des charrettes pendant cent ans. Il est classé : défense d’en retirer la moindre pièce, et de rien bâtir au-dessus de sa route. Mais c’est un camion de 9,6 tonnes qui descend vers lui, deux fois trop lourd. Teste le pont tel quel, regarde quelles pièces virent au rouge, puis ajoute juste ce qu’il faut.',
    // The piers first: the bed of the ravine is drawn over their feet.
    terrain: [
      ...OLD_PIERS.map((x) => pier(x, -2)),
      ground([-30, 6], ...down, [0, 0], [0, -4], [1.4, -9], [7, -12.4], [17.2, -13], [18.1, -6], [19.9, -6], [20.8, -13], [34, -13.6], [46, -12.2], [50.6, -9], [L, -4], [L, 0], ...up, [L + 26, 6]),
    ],
    groundStyles: ['masonry', 'masonry', 'masonry', 'earth'],
    course: [[-100, 6], [-30, 6], ...down, [0, 0], [L, 0], ...up, [L + 26, 6], [L + 100, 6]],
    anchors,
    vehicles: [truck(-36, L + 32)],
    bounds: { minX: -90, maxX: L + 90, minY: -40, maxY: 50 },
    view: viewBox(-41, L + 36, -13, 10),
    preset: old.build().members,
    materials: ['wood', 'steel'],
    limits: { steel: { pieces: 10 } },
    noBuild: [{ x1: -2, y1: 0.4, x2: L + 2, y2: 10, label: 'Site classé' }],
    budget: 12000,
    expertBudget: 8000,
    hints: [
      'Teste le pont sans rien y ajouter. La première pièce à céder est une diagonale, juste avant la première pile : c’est par elle que le poids du camion descend dans la pierre. Comprimée à 64 kN, une barre de bois de cette longueur flambe.',
      'Cette diagonale, tu ne peux ni la retirer ni la doubler. Mais tu peux offrir au poids un autre chemin : une jambe de force en acier, d’un ancrage resté libre jusqu’à la membrure basse, prend sa part de la charge. Puis teste à nouveau : le camion ira plus loin, et une autre pièce te dira où elle souffre.',
      'Neuf barres d’acier, toutes vers la membrure basse, à 2 m sous la route. De l’anneau de chaque paroi, une jambe vers le joint situé à 3 m de la rive. De chaque corbeau des piles, une jambe vers le joint situé à 3 m de là, en s’éloignant de la pile. Du rocher, un poteau droit jusqu’au joint qui le surplombe.',
    ],
    solution: added.build(),
    failTips: {
      buckling:
        'Une barre comprimée a flambé. Si elle est d’origine, tu ne peux ni la retirer ni la doubler : offre au poids un autre chemin, par une jambe de force en acier posée près d’elle, d’un ancrage resté libre jusqu’à la membrure basse. Si c’est l’une des tiennes, elle est trop longue et trop fine pour pousser : fais-la en acier.',
    },
    lesson: 'diagnostic',
    ...sky.cloudy(),
    theme: 'canyon',
  };
}

/** The corniche: how far the road hangs along the cliff, and how far down it goes meanwhile, m. */
const CORNICHE = 60;
const CORNICHE_DROP = 12;
/** The rings sealed in the cliff: a row far above the road, and a row close to it. */
const HIGH_RINGS: [number, number][] = [
  [0, 11],
  [20, 7],
  [40, 3],
  [60, -1],
];
const LOW_RINGS: [number, number][] = [
  [10, 3],
  [30, -1],
  [50, -5],
];

/** Height of the hanging road at abscissa x. */
const cornicheY = (x: number): number => Math.round(((-CORNICHE_DROP * x) / CORNICHE) * 1000) / 1000;

/**
 * The road hung along the cliff, every joint from one ring: `ring` says which, for the joint at x.
 * (The reference takes the ring that gives the steepest stay.)
 */
export function corniche(anchors: { x: number; y: number }[], ring: (x: number) => [number, number]): Blueprint {
  const b = new Blueprint(anchors).road(0, 0, CORNICHE, -CORNICHE_DROP);
  for (let x = 2; x < CORNICHE; x += 2) b.cable(ring(x), [x, cornicheY(x)]);
  return b;
}

export const CORNICHE_RINGS = [...HIGH_RINGS, ...LOW_RINGS];

/** How steep the stay from a ring to the joint at x is, as the sine of its angle with the road's horizontal. */
const steepness = (ring: [number, number], x: number): number => (ring[1] - cornicheY(x)) / Math.hypot(ring[0] - x, ring[1] - cornicheY(x));

function lesFalaises(): LevelDef {
  const L = CORNICHE;
  const D = CORNICHE_DROP;
  const anchors = points([0, 0], [L, -D], ...HIGH_RINGS, ...LOW_RINGS);
  const b = corniche(anchors, (x) => CORNICHE_RINGS.reduce((best, r) => (steepness(r, x) > steepness(best, x) ? r : best)));
  return {
    id: 'les-falaises',
    rev: 2,
    world: 2,
    name: 'Les falaises',
    concept: 'Les câbles',
    brief:
      'La vieille route en corniche longeait la falaise ; sur soixante mètres, elle est tombée dans le canyon. Plus rien où s’appuyer : il ne reste que la paroi, et les anneaux que les muletiers y ont scellés. Voici le câble : léger, solide, mais il ne sait que tirer. Suspends à la falaise une route qui descend de douze mètres, pour le car des visiteurs du belvédère : 12,9 tonnes. Le chantier a reçu vingt-neuf câbles, pas un de plus.',
    terrain: [ground([0, 0], [0, -5], [0.7, -13], [0, -60], [L, -60], [L - 0.7, -D - 13], [L, -D - 5], [L, -D])],
    backdrop: [
      points(
        [-140, -70],
        [-140, 31],
        [-96, 30],
        [-91, 27],
        [-62, 27.5],
        [-57, 24.5],
        [-31, 25],
        [-28, 22],
        [-6, 21.5],
        [-2, 24],
        [13, 24.5],
        [17, 21],
        [33, 20],
        [36, 17],
        [52, 16.5],
        [55, 13.5],
        [74, 13],
        [78, 10],
        [104, 9.5],
        [108, 12.5],
        [140, 13],
        [200, 12],
        [200, -70],
      ),
    ],
    course: [
      [-100, 0],
      [0, 0],
      [L, -D],
      [L + 140, -D],
    ],
    anchors,
    vehicles: [bus(-9, L + 26)],
    bounds: { minX: -90, maxX: L + 130, minY: -70, maxY: 50 },
    view: viewBox(-17, L + 30, -22, 14),
    materials: ['road', 'cable'],
    limits: { cable: { pieces: 29 } },
    budget: 58000,
    expertBudget: 50500,
    hints: [
      'Trace le tablier d’un bord à l’autre, puis tire un câble d’un anneau de la paroi jusqu’à un joint du tablier : c’est un hauban, il retient ce joint par le haut. Le car est lourd : chacun des vingt-neuf joints doit avoir le sien.',
      'Tous les haubans ne se valent pas. Couché, presque à plat, un hauban doit tirer bien plus fort pour porter le même poids : il s’allonge, le joint descend, et le tablier plie. Redressé, il tient. Les anneaux du bas sont tout près de la route, mais leurs câbles se couchent dès qu’ils s’en éloignent.',
      'De chaque anneau du bas : un hauban vers le joint juste en dessous, et un vers chacun de ses deux voisins. Tous les autres joints : à l’anneau du haut le plus proche. Vingt-neuf joints, vingt-neuf haubans.',
    ],
    solution: b.build(),
    failTips: {
      bending:
        'Le tablier a plié. Regarde le hauban qui tenait ce joint : s’il est couché, presque à plat, il doit tirer très fort pour porter peu, il s’allonge et laisse descendre le joint. Accroche ce joint à un anneau plus haut, d’où le câble descend plus droit. Et si le joint n’avait pas de hauban, donne-lui le sien.',
      tension:
        'Un hauban a cassé. Plus un câble est couché, plus il doit tirer fort pour porter le même poids : presque à plat, sa tension devient énorme. Accroche ce joint à un anneau plus haut, d’où le câble descend plus droit.',
    },
    lesson: 'cables',
    ...sky.clear(),
    theme: 'canyonnoon',
  };
}

/** The bridge of the mast: its length, and how far under the road the needle in its middle stops, m. */
const MAST_SPAN = 60;
const MAST_FOOT = -3;

/** How the bridge of the mast is built: the reference, or the reference with something left out. */
export interface MastPlan {
  /** Height of the mast above the road, in bars of 3 m. */
  bars?: number;
  /** The stays that carry the deck leave the top for the joints of the deck every so many metres. */
  every?: number;
  /** The two long stays from the top to the banks. */
  back?: boolean;
  /** A stay on each side of every joint of the mast under its top, to the deck, 4 m out per level. */
  braces?: boolean;
  /** Depth of the wooden girder under the deck, m; 0 for none. */
  depth?: number;
  /** Stays on both sides (0), or on the left (-1) or the right (1) only. */
  side?: -1 | 0 | 1;
}

/** A mast of steel on the needle, a fan of stays from its top, and a thin wooden girder under the deck. */
export function mastBridge(anchors: { x: number; y: number }[], plan: MastPlan = {}): Blueprint {
  const L = MAST_SPAN;
  const at = L / 2;
  const bars = plan.bars ?? 5;
  const top = 3 * bars;
  const sides = plan.side ? [plan.side] : [-1, 1];
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  b.steel([at, MAST_FOOT], [at, 0]);
  for (let k = 0; k < bars; k++) b.steel([at, 3 * k], [at, 3 * k + 3]);
  for (const s of sides) {
    for (let d = plan.every ?? 6; d < at; d += plan.every ?? 6) b.cable([at, top], [at + s * d, 0]);
    if (plan.back !== false) b.cable([at, top], [at + s * at, 0]);
    if (plan.braces !== false) for (let k = 1; k < bars; k++) b.cable([at, 3 * k], [at + s * 4 * k, 0]);
  }
  const depth = plan.depth ?? 1;
  if (depth > 0) {
    for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, -depth], [x + 2, 0]);
    for (let x = 1; x < L - 1; x += 2) b.wood([x, -depth], [x + 2, -depth]);
  }
  return b;
}

function leMat(): LevelDef {
  const L = MAST_SPAN;
  const at = L / 2;
  const anchors = points([0, 0], [L, 0], [at, MAST_FOOT]);
  return {
    id: 'le-mat',
    rev: 2,
    world: 2,
    name: 'Le mât',
    concept: 'Le pont à haubans',
    brief:
      'Soixante mètres de vide, et pour seul appui une aiguille de roche au milieu, qui s’arrête trois mètres sous la route. Dresse un mât d’acier dessus, et suspends-y le tablier par des haubans, de part et d’autre. Un mât n’est qu’une pile de barres : il ne tient debout que s’il est retenu des deux côtés, à chacun de ses joints. Deux camionnettes descendent du plateau l’une derrière l’autre. Le bois est rare dans ce désert : le chantier n’en a reçu que 150 mètres, de quoi raidir le tablier par un treillis mince, pas davantage.',
    terrain: [
      ground(
        [-52, 9],
        [-16, 0],
        [0, 0],
        [0, -5],
        [0.6, -13],
        [0, -52],
        [at - 5, -52],
        [at - 1.6, -20],
        [at - 0.8, MAST_FOOT],
        [at + 0.8, MAST_FOOT],
        [at + 1.6, -20],
        [at + 5, -52],
        [L, -52],
        [L - 0.6, -13],
        [L, -5],
        [L, 0],
        [L + 10, 0],
        [L + 34, -6],
      ),
    ],
    course: [
      [-120, 9],
      [-52, 9],
      [-16, 0],
      [0, 0],
      [L, 0],
      [L + 10, 0],
      [L + 34, -6],
      [L + 140, -6],
    ],
    anchors,
    vehicles: [van(-57, L + 46), van(-65, L + 38)],
    bounds: { minX: -90, maxX: L + 130, minY: -60, maxY: 50 },
    view: viewBox(-24, L + 24, -12, 22),
    axis: at,
    materials: ['road', 'wood', 'steel', 'cable'],
    limits: { wood: { metres: 150 } },
    budget: 89000,
    expertBudget: 60000,
    hints: [
      'Monte le mât par barres d’acier de 3 m : de l’aiguille au tablier, puis cinq barres au-dessus, jusqu’à 15 m. Sous le tablier, un treillis mince en bois : un V sous chaque tronçon, pointe à 1 m sous la route, et une membrure de pointe en pointe. Puis teste : le mât se plie comme une chaîne, à ses joints.',
      'Chaque joint du mât doit être tenu par un câble de chaque côté. Du sommet partent les haubans qui portent le tablier. Quand les camionnettes chargent un côté, ces haubans tirent le sommet vers elles : le mât penche, et le tablier descend. Deux longs haubans de retenue, du sommet jusqu’aux rives, l’en empêchent : la roche ne bouge pas.',
      'Du sommet du mât, de chaque côté : un hauban vers le tablier tous les 6 m (à 6, 12, 18 et 24 m du mât), et un jusqu’à la rive. De chacun des quatre autres joints du mât : un câble de chaque côté vers le tablier, à 4 m du mât pour le plus bas, puis 8, 12 et 16 m. Avec le Miroir, chaque câble se trace des deux côtés à la fois.',
    ],
    solution: mastBridge(anchors).build(),
    failTips: {
      bending:
        'Le tablier a plié. Si le mât s’est plié avant lui, comme une chaîne, c’est que l’un de ses joints n’était pas tenu des deux côtés : donne-lui un câble à gauche et un à droite. Si le mât a penché vers les camionnettes, il lui manque ses haubans de retenue : du sommet jusqu’aux rives. Sinon, ce joint du tablier est trop loin d’un hauban : rapproche-les, ou raidis le tablier par un treillis.',
    },
    lesson: 'composition',
    ...sky.clear(),
    theme: 'canyondusk',
  };
}

/**
 * A needle of rock standing behind the road at the rim of the canyon, nearly 17 m high: the tower
 * nature left for a great hanging bridge. `x` is where the rim ends and the gap begins; the anchor
 * the needle carries is on its shoulder, 12 m above the road and right over the rim. `stout` fattens
 * its back, so that two needles never have the same outline.
 */
function needle(x: number, side: 1 | -1, base: number, stout = 0): { x: number; y: number }[] {
  const shape: [number, number][] = [
    [-9.6, -3],
    [-9.1, 2.8],
    [-7.7, 5.9],
    [-7.1, 9.1],
    [-5.5, 9.9],
    [-4.9, 12.4],
    [-3.7, 13.3],
    [-3.1, 15.5],
    [-2, 16.7],
    [-0.9, 16.2],
    [-0.3, 14.3],
    [0.5, 13],
    [0.95, 11.4],
    [1.1, 8.2],
    [0.8, 4.8],
    [1.15, 1.8],
    [0.9, -3],
  ];
  return shape.map(([dx, y]) => ({ x: x + side * (dx < -1 ? dx * (1 + stout * (1 - Math.max(0, y) / 17)) : dx), y: base + y }));
}

/** Length of the great span, from one needle to the other, m. */
const GREAT_SPAN = 100;

function lePontSuspendu(): LevelDef {
  const L = GREAT_SPAN;
  const anchors = points([0, 0], [L, 0], [0, 12], [L, 12]);
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  // The main cable hangs from the top of each needle to its lowest point, 2 m above the middle of the deck.
  b.add('maincable', 0, 12, L / 2, 2).add('maincable', L, 12, L / 2, 2);
  // A hanger every 4 m, from the joint of the cable that stands over the joint of the deck.
  for (let x = 4; x < L; x += 4) {
    const over = b.members.find((m) => m.mat === 'maincable' && m.x1 === x)!;
    b.cable([x, over.y1], [x, 0]);
  }
  // The stiffening girder: a wooden V under each piece of deck, their points joined by a chord.
  for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  for (let x = 1; x < L - 1; x += 2) b.wood([x, -2], [x + 2, -2]);
  return {
    id: 'le-pont-suspendu',
    rev: 2,
    world: 2,
    name: 'Le pont suspendu',
    concept: 'Le câble porteur',
    brief:
      'Cent mètres d’une aiguille de roche à l’autre, et rien entre les deux : ni piton, ni îlot, un vide de cinquante mètres. Des haubans tirés jusqu’au milieu seraient presque à plat, et il en faudrait des centaines de mètres. Voici le câble porteur, quatre câbles réunis en un : il ne se tend pas, il pend, et c’est en pendant qu’il porte. Accroche-le aux aiguilles, suspends-y le tablier… puis regarde ce que lui font les roues du convoi qui monte de la vallée.',
    terrain: [ground([-24, -6], [-4, 0], [0, 0], [0, -5], [0.6, -12], [0, -50], [L, -50], [L - 0.6, -12], [L, -5], [L, 0])],
    backdrop: [needle(0, 1, 0), needle(L, -1, 0, 0.35)],
    course: [
      [-100, -6],
      [-24, -6],
      [-4, 0],
      [0, 0],
      [L, 0],
      [L + 80, 0],
    ],
    anchors,
    vehicles: [van(-27, L + 25), car(-36, L + 18, 1.5), van(-45, L + 11, 3), car(-54, L + 4, 4.5)],
    bounds: { minX: -90, maxX: L + 90, minY: -64, maxY: 50 },
    view: viewBox(-34, L + 12, -9, 18),
    axis: L / 2,
    materials: ['road', 'wood', 'cable', 'maincable'],
    limits: { maincable: { metres: 110 } },
    budget: 142000,
    expertBudget: 116000,
    hints: [
      'Choisis le câble porteur et tire du sommet d’une aiguille jusqu’au-dessus du milieu du tablier : il pend tout seul, et arrive à plat là où tu le lâches. Avec le Miroir, l’autre moitié se trace en même temps. Puis relie ses joints au tablier par des câbles verticaux : ce sont les suspentes.',
      'Teste : sous le convoi, le câble se creuse d’un côté et se relève de l’autre, et le tablier, tenu seulement tous les 4 m, plie et casse sous la première camionnette. Il lui manque une poutre de rigidité : un treillis tout le long du tablier, qui tient chaque joint et répartit le poids de chaque roue sur plusieurs suspentes.',
      'Le câble porteur : du sommet de chaque aiguille jusqu’à 2 m au-dessus du milieu du tablier. Une suspente verticale sous chacun de ses joints, tous les 4 m. Sous le tablier, un treillis de bois de 2 m de haut : un V sous chaque tronçon, les pointes reliées par une membrure.',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Le tablier a plié entre deux suspentes : le câble qui le porte change de forme sous chaque roue, et rien ne tenait ce joint. Une poutre de rigidité, c’est-à-dire un treillis tout le long du tablier, tiendrait chaque joint et répartirait le poids sur plusieurs suspentes.',
    },
    lesson: 'suspendu',
    ...sky.clear(),
    theme: 'canyon',
  };
}

/** The great arch: how far it is from one rim to the other, m. */
const ARCH_SPAN = 56;

/** How the bridge of the arch is built: the reference, or the reference with something changed. */
export interface ArchPlan {
  /** Height of the crown of the arch above the road, m. */
  rise?: number;
  /**
   * How far each hanger leans: every joint of the arch is tied to the joints of the deck so many
   * metres to its left and to its right. 0 for hangers that come straight down.
   */
  lean?: number;
}

/** Height of the arch above the road at abscissa x, for a crown `rise` m high: the parabola a girder vaults along. */
export const archY = (x: number, rise: number): number => Math.round(rise * (1 - ((x - ARCH_SPAN / 2) / (ARCH_SPAN / 2)) ** 2) * 1000) / 1000;

/** A girder that vaults from rim to rim over the road, and the deck hung from it. */
export function archBridge(anchors: { x: number; y: number }[], plan: ArchPlan = {}): Blueprint {
  const L = ARCH_SPAN;
  const rise = plan.rise ?? 12;
  const lean = plan.lean ?? 6;
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  b.add('girder', 0, 0, L / 2, rise).add('girder', L, 0, L / 2, rise);
  for (let x = 2; x < L; x += 2) {
    if (lean === 0) {
      b.cable([x, archY(x, rise)], [x, 0]);
      continue;
    }
    for (const to of [x - lean, x + lean]) if (to > 0 && to < L) b.cable([x, archY(x, rise)], [to, 0]);
  }
  return b;
}

function lArche(): LevelDef {
  const L = ARCH_SPAN;
  const anchors = points([0, 0], [L, 0]);
  // The foot of the climb beyond the arch, rounded by the rock over 8 m: the nose of the lorry came down onto it.
  const foot = roundedCorner([L, 0], [L + 8, 0], [L + 34, 8], 8);
  return {
    id: 'l-arche',
    rev: 2,
    world: 2,
    name: 'L’arche',
    concept: 'L’arc',
    brief:
      'Cinquante-six mètres d’un bord à l’autre, et rien au fond où s’appuyer. Mais la roche des deux rives est solide : c’est le terrain rêvé pour un arc, qui renvoie tout le poids vers ses deux pieds, en compression. Le chantier a reçu une poutre d’acier de 66 mètres, en tronçons : lancée d’un pied vers le ciel, elle se cintre toute seule. Ni bois ni barres cette fois : l’arc, du câble pour y suspendre le tablier, et c’est tout. Un camion de 9,6 tonnes et une camionnette montent vers le plateau.',
    terrain: [ground([-46, -6], [-22, 0], [0, 0], [0, -5], [0.6, -13], [0, -52], [L, -52], [L - 0.6, -13], [L, -5], [L, 0], ...foot, [L + 34, 8])],
    course: [[-120, -6], [-46, -6], [-22, 0], [0, 0], [L, 0], ...foot, [L + 34, 8], [L + 140, 8]],
    anchors,
    vehicles: [truck(-50, L + 46), van(-61, L + 37)],
    bounds: { minX: -90, maxX: L + 130, minY: -60, maxY: 50 },
    view: viewBox(-24, L + 24, -10, 18),
    axis: L / 2,
    materials: ['road', 'cable', 'girder'],
    limits: { girder: { metres: 66 } },
    budget: 157000,
    expertBudget: 124000,
    hints: [
      'Trace le tablier d’un bord à l’autre. Puis choisis la poutre, et tire d’un pied de l’arc, au bord du vide, jusqu’au-dessus du milieu du tablier, 12 m plus haut : elle se cintre et arrive à plat à son sommet. Avec le Miroir, l’autre moitié se trace en même temps. Suspends ensuite chaque joint du tablier à l’arc par un câble, et teste.',
      'Sous des suspentes verticales, l’arc plie et casse quand le camion s’engage : un arc garde sa forme sous un poids bien réparti, pas sous un poids qui se promène. Incline les suspentes, et fais-les se croiser : avec le tablier, elles forment des triangles, qui répartissent le poids du camion tout le long de l’arc.',
      'Un arc de 12 m de haut. De chacun de ses joints, deux suspentes : l’une vers le joint du tablier situé 6 m plus à gauche, l’autre vers celui situé 6 m plus à droite. Près des rives, là où l’un des deux tomberait hors du pont, une seule.',
    ],
    solution: archBridge(anchors).build(),
    failTips: {
      bending:
        'Si c’est l’arc qui a plié : il garde sa forme sous un poids bien réparti, pas sous un camion qui avance. Incline ses suspentes et fais-les se croiser, pour qu’elles forment des triangles avec le tablier ; et s’il est très plat, donne-lui de la hauteur. Si c’est le tablier : chacun de ses joints doit être tenu par une suspente.',
    },
    lesson: 'arc',
    ...sky.cloudy(),
    theme: 'canyonnoon',
  };
}

/** The bridge of the two needles: its length, where the left needle stands, how far under the road it stops, m. */
const FORTH_SPAN = 68;
const FORTH_PIER = 14;
const FORTH_FOOT = -10;

/** How the bridge of the two needles is built: the reference, or the reference with something changed. */
export interface CantileverPlan {
  /** How far each inner arm reaches from its needle, m. What is left between the two is the span in the middle. */
  reach?: number;
  /** Height of the towers above the road, m; 0 for none (and then neither ties nor stays). */
  tower?: number;
  /** The ties from the top of each tower to the tip of its inner arm and to the bank. */
  ties?: boolean;
  /** The struts from the foot of each column, and the posts that stand on them. */
  struts?: boolean;
  /** A girder along the road from tip to tip of the two inner arms. */
  span?: boolean;
  /** A girder along the whole road, instead of posts and stays. */
  beam?: boolean;
}

/**
 * Two cantilevers. On each needle a column and a tower. From the foot of the column two struts
 * that vault up to the road: one to the bank, one to the tip of the arm that reaches into the void;
 * a post stands on each of their joints that is within four metres of the road without touching it.
 * From the top of the tower a tie to the tip of the arm and one to the bank, and short stays to the
 * joints next to the tower. A girder bridges what is left between the two arms.
 */
export function cantileverBridge(anchors: { x: number; y: number }[], plan: CantileverPlan = {}): Blueprint {
  const L = FORTH_SPAN;
  const reach = plan.reach ?? 14;
  const tower = plan.tower ?? 8;
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  for (const side of [0, 1]) {
    const X = (x: number) => (side ? L - x : x);
    const p = FORTH_PIER;
    b.add('girder', X(p), FORTH_FOOT, X(p), 0);
    if (tower > 0) b.add('girder', X(p), 0, X(p), tower);
    for (const [to, dir] of [
      [0, -1],
      [p + reach, 1],
    ]) {
      if (plan.struts !== false) {
        const from = b.members.length;
        // From the road down to the foot: the same curve as from the foot up, its pieces in the order
        // in which they can be laid one by one.
        b.add('girder', X(to), 0, X(p), FORTH_FOOT);
        for (const m of b.members.slice(from)) if (m.y1 < 0 && m.y1 >= -4) b.steel([m.x1, m.y1], [m.x1, 0]);
      }
      if (tower > 0 && plan.ties !== false) b.cable([X(p), tower], [X(to), 0]);
      if (tower > 0 && !plan.beam) for (let y = 4; y <= tower; y += 4) b.cable([X(p), y], [X(p + (dir * y) / 2), 0]);
    }
  }
  if (plan.beam) b.add('girder', 0, 0, L, 0);
  else if (plan.span !== false) b.add('girder', FORTH_PIER + reach, 0, L - FORTH_PIER - reach, 0);
  return b;
}

function lePorteAFaux(): LevelDef {
  const L = FORTH_SPAN;
  const P = FORTH_PIER;
  const anchors = points([0, 0], [L, 0], [P, FORTH_FOOT], [L - P, FORTH_FOOT]);
  /** A needle of rock that stops ten metres under the road. */
  const rock = (x: number): [number, number][] => [
    [x - 5, -52],
    [x - 1.8, -24],
    [x - 0.9, FORTH_FOOT],
    [x + 0.9, FORTH_FOOT],
    [x + 1.8, -24],
    [x + 5, -52],
  ];
  return {
    id: 'le-porte-a-faux',
    rev: 2,
    world: 2,
    name: 'Le porte-à-faux',
    concept: 'Moment et bras de levier',
    brief:
      'Soixante-huit mètres au sommet du col, et deux aiguilles de roche qui s’arrêtent dix mètres sous la route. Aucune poutre ne franchit d’un seul jet les quarante mètres qui les séparent. Alors, de chaque aiguille, lance deux bras, l’un vers la rive, l’autre vers le vide : deux porte-à-faux qui se tendent la main, et une courte poutre entre eux. Un bras tient par deux pièces, l’une qui tire en haut, l’autre qui pousse en bas : plus elles sont écartées, moins elles forcent. Mais le câble de la mine passe au-dessus du col : rien ne doit monter à plus de 9 m. Un scooter ouvre la route à un camion de 9,6 tonnes.',
    terrain: [
      ground([-50, -6], [-20, 0], [0, 0], [0, -5], [0.6, -13], [0, -52], ...rock(P), ...rock(L - P), [L, -52], [L - 0.6, -13], [L, -5], [L, 0], [L + 4, 0], [L + 34, -6]),
    ],
    course: [
      [-130, -6],
      [-50, -6],
      [-20, 0],
      [0, 0],
      [L, 0],
      [L + 4, 0],
      [L + 34, -6],
      [L + 150, -6],
    ],
    anchors,
    vehicles: [scooter(-48, L + 44), truck(-58, L + 36)],
    bounds: { minX: -90, maxX: L + 130, minY: -60, maxY: 50 },
    view: viewBox(-20, L + 20, -14, 14),
    axis: L / 2,
    materials: ['road', 'steel', 'cable', 'girder'],
    noBuild: [{ x1: -30, y1: 9, x2: L + 30, y2: 14, label: 'Câble de la mine' }],
    budget: 163000,
    expertBudget: 120000,
    hints: [
      'Dresse d’abord une poutre sur chaque aiguille, jusqu’à la route : une colonne. Une poutre couchée d’une colonne à l’autre casse sous le camion : quarante mètres, c’est trop. Il faut avancer les appuis. Du pied de chaque colonne, lance une poutre vers le joint du tablier situé 14 m plus loin : elle se cintre, touche la route et la suit. C’est une jambe de force, le bas d’un bras.',
      'Des poteaux d’acier posés sur la jambe de force portent le tablier, là où elle passe à moins de 4 m de la route. Plus près de la colonne, il faut le tenir par le haut : prolonge la colonne de 8 m au-dessus de la route, et tends des câbles de cette tour aux joints voisins. Puis un câble de son sommet au bout du bras : la jambe de force pousse en bas, le câble tire en haut, à 18 m l’un de l’autre. C’est ce couple qui tient le bras.',
      'Sur chaque aiguille : une poutre verticale de 18 m, du rocher jusqu’à 8 m au-dessus de la route. De son pied, deux jambes de force : l’une vers la rive, l’autre vers le joint du tablier situé 14 m plus loin ; sur chacune, trois poteaux d’acier, là où elle passe entre 0,5 et 4 m sous la route. Du sommet de la tour : un câble vers la rive, un vers le bout du bras, et un vers le joint situé à 4 m de chaque côté. De son milieu : un câble vers le joint situé à 2 m de chaque côté. Enfin une poutre le long de la route, d’un bras à l’autre.',
    ],
    solution: cantileverBridge(anchors).build(),
    failTips: {
      bending:
        'Si c’est une poutre couchée qui a plié : elle va trop loin d’un appui à l’autre ; rapproche ses appuis en allongeant les bras. Si c’est une jambe de force : elle pousse seule ; donne-lui un tirant, du sommet d’une tour jusqu’au bout du bras. Si c’est le tablier : l’un de ses joints n’est tenu ni par un poteau ni par un câble.',
    },
    lesson: 'porte-a-faux',
    ...sky.cloudy(),
    theme: 'canyondusk',
  };
}

/**
 * The crossing: three gaps on the way down into the canyon and out of it. `x1..x2` and the height of
 * the road say where each is.
 */
const CROSSING = {
  /** The first gap, with nothing around it. */
  bare: { x1: 0, x2: 28, y: 0 },
  /** The second, at the bottom, between two needles that rise twelve metres above the road. */
  towers: { x1: 52, x2: 100, y: -6 },
  /** The third, with a needle under its middle that stops four metres under the road. */
  needle: { x1: 124, x2: 164, y: 0, foot: -4 },
} as const;

/** How the three bridges of the crossing are built: the reference, or the reference with something changed. */
export interface CrossingPlan {
  /** The girders along the three decks. */
  girders?: boolean;
  /** Under the first girder: a main cable that hangs so many metres under the road ('cable' for a plain one pulled from post to post); 0 for nothing. */
  under?: number;
  underWith?: 'maincable' | 'cable';
  /** Over the second: the stays from the two needles. */
  stays?: boolean;
  /** Under the third: the two struts from the needle, so many metres to either side; 'column' for a single column; 0 for nothing. */
  struts?: number | 'column';
}

/** Three girders, each relieved by what its site offers: a cable under it, stays over it, struts under it. */
export function crossingBridges(anchors: { x: number; y: number }[], plan: CrossingPlan = {}): Blueprint {
  const { bare, towers, needle } = CROSSING;
  const b = new Blueprint(anchors);
  for (const gap of [bare, towers, needle]) {
    b.road(gap.x1, gap.y, gap.x2, gap.y);
    if (plan.girders !== false) b.add('girder', gap.x1, gap.y, gap.x2, gap.y);
  }
  // The first: a cable under the girder, from bank to bank, and a post on each of its joints.
  const depth = plan.under ?? 4;
  if (depth > 0) {
    const mid = (bare.x1 + bare.x2) / 2;
    if ((plan.underWith ?? 'maincable') === 'maincable') {
      const from = b.members.length;
      b.add('maincable', bare.x1, bare.y, mid, bare.y - depth).add('maincable', bare.x2, bare.y, mid, bare.y - depth);
      for (const m of b.members.slice(from)) if (m.x2 !== mid || !b.members.some((q) => q.mat === 'steel' && q.x1 === mid)) b.steel([m.x2, m.y2], [m.x2, bare.y]);
    } else {
      // A plain cable cannot hang: it is pulled straight from the foot of one post to the next.
      const feet: [number, number][] = [[bare.x1, bare.y]];
      for (let x = bare.x1 + 4; x < bare.x2; x += 4) feet.push([x, bare.y - Math.round(depth * (1 - ((x - mid) / (mid - bare.x1)) ** 2))]);
      feet.push([bare.x2, bare.y]);
      for (let i = 0; i + 1 < feet.length; i++) b.cable(feet[i], feet[i + 1]);
      for (const [x, y] of feet.slice(1, -1)) b.steel([x, y], [x, bare.y]);
    }
  }
  // The second: stays from the two needles to the girder, every eight metres.
  if (plan.stays !== false) {
    const mid = (towers.x1 + towers.x2) / 2;
    for (let d = 8; d <= mid - towers.x1; d += 8) {
      b.cable([towers.x1, towers.y + 12], [towers.x1 + d, towers.y]);
      b.cable([towers.x2, towers.y + 12], [towers.x2 - d, towers.y]);
    }
  }
  // The third: two struts from the needle up to the girder.
  const mid = (needle.x1 + needle.x2) / 2;
  const struts = plan.struts ?? 8;
  if (struts === 'column') b.add('girder', mid, needle.foot, mid, needle.y);
  else if (struts > 0) for (const s of [-1, 1]) b.add('girder', mid + s * struts, needle.y, mid, needle.foot);
  return b;
}

function laTraverseeDuCanyon(): LevelDef {
  const { bare, towers, needle: third } = CROSSING;
  const mid = (third.x1 + third.x2) / 2;
  const anchors = points(
    [bare.x1, bare.y],
    [bare.x2, bare.y],
    [towers.x1, towers.y],
    [towers.x2, towers.y],
    [towers.x1, towers.y + 12],
    [towers.x2, towers.y + 12],
    [third.x1, third.y],
    [third.x2, third.y],
    [mid, third.foot],
  );
  /** The walls of a gap, down to the bottom of the canyon. */
  const gap = (x1: number, x2: number, y: number): [number, number][] => [
    [x1, y],
    [x1, y - 5],
    [x1 + 0.6, y - 13],
    [x1, -64],
    [x2, -64],
    [x2 - 0.6, y - 13],
    [x2, y - 5],
    [x2, y],
  ];
  const wall = gap(third.x1, third.x2, third.y);
  // The feet of the two slopes at the bottom of the canyon, each two metres from the bridge: rounded by the rock
  // over the four metres there are, up to the anchor. Where the road went at once from three in ten to level, and
  // back, the nose of the lorry came down onto it.
  const descent = roundedCorner([bare.x2 + 2, 0], [towers.x1 - 2, towers.y], [towers.x1, towers.y], 4).slice(0, -1);
  const climb = roundedCorner([towers.x2, towers.y], [towers.x2 + 2, towers.y], [third.x1 - 2, 0], 4).slice(1);
  return {
    id: 'la-traversee-du-canyon',
    rev: 2,
    world: 2,
    name: 'La traversée du canyon',
    concept: 'Descendre dans le canyon, et en ressortir',
    brief:
      'La piste plonge de douze mètres au fond du canyon, puis en ressort : deux cents mètres, et trois brèches. Une poutre d’acier franchit chacune, mais aucune ne tient seule sous le camion de 9,6 tonnes : il faut la soulager, et chaque site offre autre chose. Autour de la première, rien : ni plus haut, ni plus bas. Au-dessus de la deuxième, deux aiguilles de roche. Sous la troisième, une aiguille qui s’arrête à quatre mètres de la route. Le chantier a reçu 140 mètres de poutre et 32 mètres de câble porteur : à chaque pièce sa place.',
    terrain: [
      ground(
        [-30, 6],
        [-6, 0],
        ...gap(bare.x1, bare.x2, bare.y),
        [bare.x2 + 2, 0],
        ...descent,
        ...gap(towers.x1, towers.x2, towers.y),
        ...climb,
        [third.x1 - 2, 0],
        ...wall.slice(0, 4),
        [mid - 5, -64],
        [mid - 1.6, -20],
        [mid - 0.8, third.foot],
        [mid + 0.8, third.foot],
        [mid + 1.6, -20],
        [mid + 5, -64],
        ...wall.slice(4),
        [third.x2 + 4, 0],
        [third.x2 + 28, 6],
      ),
    ],
    backdrop: [needle(towers.x1, 1, towers.y), needle(towers.x2, -1, towers.y, 0.3)],
    course: [
      [-120, 6],
      [-30, 6],
      [-6, 0],
      [bare.x1, 0],
      [bare.x2, 0],
      [bare.x2 + 2, 0],
      ...descent,
      [towers.x1, towers.y],
      [towers.x2, towers.y],
      ...climb,
      [third.x1 - 2, 0],
      [third.x1, 0],
      [third.x2, 0],
      [third.x2 + 4, 0],
      [third.x2 + 28, 6],
      [third.x2 + 140, 6],
    ],
    anchors,
    vehicles: [truck(-36, third.x2 + 36), van(-47, third.x2 + 27)],
    bounds: { minX: -110, maxX: third.x2 + 130, minY: -70, maxY: 50 },
    view: viewBox(-8, third.x2 + 6, -16, 12),
    // No mirror here: the three bridges are not each other's image, and a stroke on the first would lay pieces on the third.
    materials: ['road', 'steel', 'cable', 'maincable', 'girder'],
    limits: { girder: { metres: 140 }, maincable: { metres: 32 } },
    budget: 203000,
    expertBudget: 175000,
    hints: [
      'Trace les trois tabliers, et couche une poutre le long de chacun. Teste : les deux plus longues cassent sous leur propre poids, avant même que le camion ne démarre ; la plus courte casse dès qu’il s’y engage. Sous lui, une poutre ne franchit guère plus d’une douzaine de mètres. Il lui faut des appuis en chemin, et c’est à toi de les fabriquer avec ce que le site propose.',
      'La première brèche n’offre rien : alors tends un câble sous la poutre, d’une rive à l’autre, et dresse des poteaux d’acier entre les deux. Le câble tire, les poteaux poussent la poutre vers le haut. La deuxième a deux aiguilles : des haubans. La troisième a une aiguille en dessous : une colonne seule laisse vingt mètres de chaque côté, c’est trop ; deux jambes de force écartées font mieux.',
      'Première brèche : le câble porteur, de chaque rive jusqu’à 4 m sous le milieu de la poutre, et un poteau d’acier sur chacun de ses joints. Deuxième : de chaque aiguille, un hauban vers la poutre à 8, 16 et 24 m de la rive. Troisième : de l’aiguille, deux poutres qui montent vers la route, à 8 m de part et d’autre.',
    ],
    solution: crossingBridges(anchors).build(),
    failTips: {
      bending:
        'Si c’est une poutre qui a plié : elle va trop loin sans appui. Regarde ce que cette brèche offre. Rien ? Un câble porteur sous la poutre, et des poteaux entre les deux. Des aiguilles au-dessus ? Des haubans. Une aiguille en dessous ? Deux jambes de force, bien écartées. Si c’est le tablier : il lui manque sa poutre.',
      tension:
        'Un câble a cassé. Sous une poutre, il tire très fort : c’est l’affaire du câble porteur, quatre fois plus résistant. Au-dessus, un hauban trop couché tire trop : rapproche les haubans les uns des autres, ou accroche-les plus haut.',
    },
    lesson: 'poutre',
    ...sky.clear(),
    theme: 'canyonnoon',
  };
}

/** The levels of this world, in the order the player meets them. */
export const CANYON_LEVELS = [poidsLourd, leVieuxPont, lesFalaises, leMat, lePontSuspendu, lArche, lePorteAFaux, laTraverseeDuCanyon];
