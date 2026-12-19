import { Blueprint } from '../sim/design';
import type { Design } from '../sim/types';
import { car, scooter, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 3. Le fleuve ─────────────────────────────

/** The two arms of the calm lake, on either side of its island: where each pontoon begins and ends. */
export const LAKE_ARMS: [number, number][] = [
  [0, 24],
  [58, 90],
];

/** Two pontoons across the calm lake, with floats at the given distances from the start of each. */
export function pontoons(first: number[], second: number[]): Design {
  const b = new Blueprint(points(...LAKE_ARMS.flat().map((x): [number, number] => [x, 0])));
  [first, second].forEach((floats, i) => {
    const [from, to] = LAKE_ARMS[i];
    b.road(from, 0, to, 0);
    for (const x of floats) b.float(from + x, 0);
  });
  return b.build();
}

function archimede(): LevelDef {
  return {
    id: 'archimede',
    rev: 2,
    world: 3,
    name: 'Archimède',
    concept: 'La poussée d’Archimède',
    brief:
      'Un lac d’eau calme, une île au milieu, et pas un ancrage en vue entre les rives : deux ponts à poser sur l’eau. Voici les flotteurs : touche un joint du tablier pour y accrocher un gros bidon étanche. L’eau le pousse vers le haut, d’autant plus fort qu’il s’enfonce. Un scooter part de la rive. Une voiture l’attend sur l’île : elle ne passera que le second pont.',
    terrain: [ground([0, 0], [0, -2.2], [2.2, -7], [21.8, -7], [24, -2.2], [24, 0], [28, 0], [38, 2.5], [40, 2.5], [50, 0], [58, 0], [58, -2.2], [60.2, -7.6], [87.8, -7.6], [90, -2.2], [90, 0])],
    course: [
      [-120, 0],
      [0, 0],
      [24, 0],
      [28, 0],
      [38, 2.5],
      [40, 2.5],
      [50, 0],
      [58, 0],
      [90, 0],
      [210, 0],
    ],
    anchors: points([0, 0], [24, 0], [58, 0], [90, 0]),
    // The car waits on the island and pulls out as the scooter comes down the hill behind it.
    vehicles: [scooter(-4, 96), car(54, 101, 7.5)],
    bounds: { minX: -140, maxX: 230, minY: -50, maxY: 50 },
    view: viewBox(-8, 100, -7, 9),
    water: { level: -1.8 },
    materials: ['road'],
    floats: true,
    budget: 18500,
    expertBudget: 16500,
    hints: [
      'Trace un tablier de rive à rive sur chaque bras du lac. Puis choisis Flotteur dans la palette et touche un joint du tablier : le flotteur pend juste dessous, à fleur d’eau.',
      'Un flotteur porte le tablier comme le ferait une pile, et s’enfonce d’autant plus qu’on le charge. Sous une voiture, le tablier franchit 4 m entre deux appuis ; sous un scooter, six fois plus léger, le double. Regarde qui passe sur chaque pont.',
      'Premier pont, celui du scooter : deux flotteurs, à 8 et 16 m de la rive. Second pont, celui de la voiture : un flotteur tous les 4 m, le premier à 2 m de l’île, le dernier à 2 m de l’autre rive.',
    ],
    solution: pontoons([8, 16], [2, 6, 10, 14, 18, 22, 26, 30]),
    lesson: 'archimede',
    ...sky.clear(),
    theme: 'river',
  };
}

/** The lake of the swell, from shore to shore, and the swell itself: two of its waves fit under the bridge. */
export const SWELL_LAKE = 64;
export const SWELL: { level: number; waveAmp: number; waveLength: number; wavePeriod: number } = { level: -1.8, waveAmp: 0.6, waveLength: 32, wavePeriod: 4.5 };

/**
 * A floating bridge across the lake of the swell: a deck from shore to shore, a float every
 * `every` metres, and over the deck a wooden truss `height` metres high (none at 0).
 */
export function swellBridge(every: number, height: number): Design {
  const b = new Blueprint(points([0, 0], [SWELL_LAKE, 0])).road(0, 0, SWELL_LAKE, 0);
  for (let x = every; x < SWELL_LAKE; x += every) b.float(x, 0);
  if (height > 0) {
    for (let x = 0; x < SWELL_LAKE; x += 2) b.wood([x, 0], [x + 1, height], [x + 2, 0]);
    b.wood(...Array.from({ length: SWELL_LAKE / 2 }, (_, i): [number, number] => [2 * i + 1, height]));
  }
  return b.build();
}

function laHoule(): LevelDef {
  return {
    id: 'la-houle',
    rev: 2,
    world: 3,
    name: 'La houle',
    concept: 'Raidir un pont flottant',
    brief:
      'Soixante-quatre mètres de lac, et une tempête qui y lève une houle de plus d’un mètre de creux : deux de ses vagues tiennent sous le pont. Chaque flotteur monte et descend avec la sienne. Une camionnette et une voiture attendent en haut de la dune. Sur l’eau calme, il suffisait de flotter ; ici, il faut aussi tenir d’une seule pièce.',
    terrain: [ground([-26, 4], [-10, 0], [0, 0], [0, -2.4], [2.5, -8], [10, -10], [54, -10], [61.5, -8], [64, -2.4], [64, 0], [74, 0], [90, 4])],
    course: [
      [-146, 4],
      [-26, 4],
      [-10, 0],
      [0, 0],
      [64, 0],
      [74, 0],
      [90, 4],
      [210, 4],
    ],
    anchors: points([0, 0], [SWELL_LAKE, 0]),
    vehicles: [van(-31.5, 103), car(-41, 95.5)],
    bounds: { minX: -160, maxX: 220, minY: -50, maxY: 50 },
    view: viewBox(-36, 100, -9, 11),
    axis: 32,
    water: SWELL,
    materials: ['road', 'wood'],
    floats: true,
    budget: 40000,
    expertBudget: 33500,
    hints: [
      'Comme sur l’eau calme : un tablier de rive à rive, et un flotteur tous les 4 m. Teste, et regarde le pont avant même que la camionnette n’y arrive : chaque flotteur monte et descend avec sa vague, et le tablier plie pour les suivre tous. C’est près d’une rive qu’il casse : là, la terre ne bouge pas, et le pont bouge.',
      'Un treillis tout le long du tablier est trop raide pour épouser chaque vague : il oblige les flotteurs à travailler ensemble, et le pont ne suit plus que la moyenne de l’eau qui est sous lui. Même bas, 1 m de haut, il change tout.',
      'Un flotteur tous les 4 m. Au-dessus du tablier, un treillis de bois : un V renversé sur chaque tronçon, pointe à 1 m de haut, et une membrure qui relie toutes les pointes, d’une rive à l’autre. Pour l’étoile d’économie, demande-toi si une poutre aussi raide a encore besoin d’autant de flotteurs…',
    ],
    solution: swellBridge(4, 1),
    failTips: {
      bending: 'Le tablier a plié jusqu’à casser. Chaque flotteur suit sa vague, et le tablier doit se tordre pour les suivre tous ; sous une roue, il plie encore entre deux flotteurs. Un treillis tout le long du tablier les ferait travailler ensemble.',
    },
    lesson: 'houle',
    ...sky.rain(7),
    theme: 'river',
  };
}

/** The channel: where its span begins and ends, and how high its deck runs over the low bank. */
export const CHANNEL: { from: number; to: number; deck: number } = { from: 28, to: 60, deck: 6 };

/**
 * A truss over the deck of the channel span, three metres high, its top chord coming down to each
 * support through a joint two metres up. Under each joint of the chord, a post: of steel within
 * `steelPosts` metres of a support, of wood further in. A cable from the top of each post down to
 * the foot of the next one towards mid-span; and cables the other way too in the panels whose
 * middle is within `crossed` metres of mid-span.
 */
export function channelTruss(b: Blueprint, steelPosts: number, crossed: number): void {
  const { from, to, deck } = CHANNEL;
  const mid = (from + to) / 2;
  const top = (x: number) => deck + (x === from || x === to ? 0 : Math.min(x - from, to - x) === 2 ? 2 : 3);
  b.road(from, deck, to, deck);
  for (let x = from; x < to; x += 2) b.steel([x, top(x)], [x + 2, top(x + 2)]);
  for (let x = from + 2; x < to; x += 2) b.add(Math.min(x - from, to - x) <= steelPosts ? 'steel' : 'wood', x, deck, x, top(x));
  for (let x = from + 2; x < to - 2; x += 2) {
    const both = Math.abs(x + 1 - mid) < crossed;
    if (x < mid || both) b.cable([x, top(x)], [x + 2, deck]);
    if (x + 2 > mid || both) b.cable([x + 2, top(x + 2)], [x, deck]);
  }
}

function leChenal(): LevelDef {
  const anchors = points([0, 0], [24, 6], [28, 6], [60, 6], [0, -2], [8, -1], [16, 1], [24, 2]);
  const b = new Blueprint(anchors).road(0, 0, 24, 6);
  // The ramp: from each support, a strut to every joint of the deck within its reach.
  const up = (x: number): [number, number] => [x, x / 4];
  for (const x of [2, 4]) b.steel([0, -2], up(x));
  for (const x of [6, 8, 10]) b.steel([8, -1], up(x));
  for (const x of [12, 14, 16, 18]) b.steel([16, 1], up(x));
  for (const x of [20, 22]) b.steel([24, 2], up(x));
  channelTruss(b, 10, 6);
  return {
    id: 'le-chenal',
    rev: 2,
    world: 3,
    name: 'Le chenal',
    concept: 'Treillis Pratt',
    brief:
      'Le chenal du fleuve longe la falaise : les péniches y passent, et sur trente-deux mètres rien ne doit descendre sous le tablier. La route part de la rive basse, grimpe de six mètres au-dessus des hauts-fonds, puis franchit le chenal d’un seul jet jusqu’au plateau. Sous la rampe, appuie-toi où tu veux. Au-dessus du chenal, toute la charpente ira sur le tablier, pas dessous : fais travailler chaque matériau comme il aime, l’acier en compression, les câbles en traction.',
    terrain: [
      ground([0, 0], [0, -2.5], [1.5, -4.6], [7, -4.6], [7.6, -1], [8.4, -1], [9, -4.6], [15, -4.6], [15.6, 1], [16.4, 1], [17, -4.6], [28, -5], [31, -10], [57, -10], [60, -4], [60, 6]),
      // The pier at the edge of the channel: sheer on the side of the ramp, where an anchor is sealed in it.
      points([24, 6], [28, 6], [28.6, -7], [24, -7]),
    ],
    groundStyles: ['earth', 'masonry'],
    course: [
      [-120, 0],
      [0, 0],
      [24, 6],
      [28, 6],
      [60, 6],
      [180, 6],
    ],
    anchors,
    vehicles: [van(-6, 74), car(-16, 66)],
    bounds: { minX: -140, maxX: 200, minY: -50, maxY: 50 },
    view: viewBox(-10, 72, -9, 14),
    // The truss over the channel has an axis of its own: the mirror builds its two halves at once.
    axis: (CHANNEL.from + CHANNEL.to) / 2,
    water: { level: -2, waveAmp: 0.06, waveLength: 8, wavePeriod: 3 },
    noBuild: [{ x1: 28.6, y1: -10, x2: 59.6, y2: 5.6, label: 'Chenal de navigation' }],
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 60000,
    expertBudget: 52500,
    hints: [
      'La rampe d’abord : elle grimpe de six mètres au-dessus des hauts-fonds, et là tu peux t’appuyer partout. De chaque ancrage (la rive, les deux rochers, le flanc de la pile), tire des jambes de force en acier vers les joints du tablier qui sont à sa portée.',
      'Au-dessus du chenal, rien sous le tablier : la poutre passe par-dessus. Une membrure haute, des montants, des diagonales. La membrure haute est comprimée : acier. Les montants aussi sont comprimés, et ceux des bouts portent presque toute la charge : acier encore ; au milieu, le bois suffit. Les diagonales qui descendent vers le milieu sont tendues : de simples câbles.',
      'Membrure d’acier à 3 m au-dessus du tablier, qui redescend vers chaque appui par un joint à 2 m de haut. Un montant sous chacun de ses joints : en acier pour les cinq premiers de chaque bout, en bois pour les cinq du milieu. Un câble du haut de chaque montant vers le pied du suivant, côté milieu. Et dans les six panneaux du milieu, croise les câbles : sous une charge qui roule, l’effort y change de sens. Pour l’étoile d’économie, regarde la rampe : certaines de ses jambes de force sont assez courtes pour le bois…',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Le tablier a plié. Si c’est au-dessus du chenal, regarde les câbles du milieu : une diagonale ne retient que dans un sens, et une charge qui roule inverse l’effort dans les panneaux du milieu. Croise-y les câbles. Si c’est sur la rampe, un joint du tablier est resté sans jambe de force.',
      buckling: 'Un montant a flambé : près des appuis, les montants portent presque tout le poids de ce qui roule sur la travée. Ceux-là veulent de l’acier ; le bois suffit à ceux du milieu.',
    },
    lesson: 'charge-roulante',
    ...sky.cloudy(),
    theme: 'river',
  };
}

/**
 * The road of the crossing, from bank to bank: a humpback bridge of five spans on four stone
 * piers. Two ramps climb from each bank, at one in four then one in eight; the span at the
 * summit, seven metres up, is level. Every other stretch is a gap to bridge; between two gaps,
 * the top of a pier.
 */
export const CROSSING_ROAD: [number, number][] = [
  [0, 0],
  [16, 4],
  [20, 5],
  [36, 7],
  [40, 7],
  [58, 7],
  [62, 7],
  [78, 5],
  [82, 4],
  [98, 0],
];

/** A stone pier of the crossing: its top carries the road from one bridge to the next; it widens a little down to the river bed. */
const crossingPier = (i: number): { x: number; y: number }[] => {
  const [x1, y1] = CROSSING_ROAD[i];
  const [x2, y2] = CROSSING_ROAD[i + 1];
  return points([x1, y1], [x2, y2], [x2 + 0.6, -12], [x1 - 0.6, -12]);
};

function leCroisement(): LevelDef {
  const anchors = points(...CROSSING_ROAD);
  const b = new Blueprint(anchors);
  const steel = { web: () => 'steel' as const, chord: 'steel' as const };
  // Under each ramp, the truss that carries one lorry: two metres deep.
  for (const i of [0, 2, 6, 8]) deckOnTruss(b, ...CROSSING_ROAD[i], ...CROSSING_ROAD[i + 1], steel);
  // Under the span where the two lorries meet, the same truss half as deep again.
  deckOnTruss(b, 40, 7, 58, 7, { ...steel, depth: 3 });
  return {
    id: 'le-croisement',
    rev: 2,
    world: 3,
    name: 'Le croisement',
    concept: 'Additionner les charges',
    brief:
      'Un pont en dos d’âne, sur quatre piles de pierre : 98 m d’une rive à l’autre, et sept mètres à monter jusqu’à la travée du sommet. Il est à double sens. Sur chaque rive, un camion et le véhicule qui le suit attendent : ils partiront au même instant, et les deux camions se croiseront au beau milieu du sommet. Un pont taillé pour un camion n’en porte pas forcément deux : à l’instant du croisement, leurs efforts s’ajoutent, barre par barre.',
    terrain: [ground([0, 0], [0, -3], [1.5, -8], [6, -10.5], [26, -11], [49, -10.4], [72, -11], [92, -10.5], [96.5, -8], [98, -3], [98, 0]), crossingPier(1), crossingPier(3), crossingPier(5), crossingPier(7)],
    groundStyles: ['earth', 'masonry', 'masonry', 'masonry', 'masonry'],
    course: [[-120, 0], ...CROSSING_ROAD, [218, 0]],
    anchors,
    // Same lorry, same distance to the summit, same start: they meet in the middle of the level span.
    vehicles: [truck(-7, 108), { ...truck(105, -10.5), dir: -1 }, car(-17, 100), { ...van(115, -2), dir: -1 }],
    // A flag on each bank, just past the bridge. Each lorry waits behind the other one's, far enough
    // for the cloth, which flies away from the bridge, to stay clear of its cab.
    finish: 99.6,
    finishBack: -1.6,
    bounds: { minX: -140, maxX: 240, minY: -50, maxY: 50 },
    view: viewBox(-12, 110, -11, 14),
    axis: 49,
    water: { level: -3, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel'],
    budget: 110000,
    expertBudget: 90000,
    hints: [
      'Cinq travées, cinq ponts. Construis d’abord partout celui qui suffit à un camion seul : un V d’acier sous chaque tronçon du tablier, pointes à 2 m environ sous la route, et une membrure d’acier de pointe en pointe. Teste, et surveille la jauge : où sont les deux camions quand elle monte le plus haut ?',
      'Sur les rampes, les camions passent l’un après l’autre. Sur la travée du sommet, ils se croisent : chaque pièce y porte la somme de ce que chacun lui demande, et le tablier, tiré près des piles, cède le premier. Plus un treillis est haut, moins ses membrures forcent : donne plus de hauteur à celui du sommet, et à lui seul.',
      'Sous les quatre rampes : un V d’acier sous chaque tronçon, pointes à 2 m environ sous la route, reliées par une membrure d’acier qui monte par paliers. Sous la travée du sommet, le même treillis haut de 3 m : pointes à 3 m sous la route, membrure horizontale. Pour l’étoile d’économie, repère ensuite les barres qui restent bien vertes…',
    ],
    solution: b.build(),
    failTips: {
      tension:
        'Si c’est le tablier qui a cédé, regarde où : près d’une pile, sur la travée du sommet. Il sert de membrure haute à ton treillis, et quand deux camions s’y croisent, il est tiré deux fois plus fort que sous un seul. Un treillis plus haut le soulagerait : plus les membrures sont écartées, moins elles forcent.',
    },
    lesson: 'superposition',
    ...sky.clear(),
    theme: 'river',
  };
}


function laDescenteAuLac(): LevelDef {
  const anchors = points(
    // From the cliff down to the terrace, over a rock.
    [0, 9],
    [12, 6],
    [0, 6],
    [12, 3],
    [6, 4],
    // From the terrace down to the shore.
    [20, 4],
    [32, 1],
    [20, 1],
    [32, 0],
    // The lake: nothing but water between the two shores.
    [38, 1],
    [62, 1],
    // Up to the far cliff, over a rock.
    [74, 3],
    [90, 7],
    [74, 0],
    [90, 4],
    [82, 2],
  );
  const b = new Blueprint(anchors);
  const wood = { web: () => 'wood' as const, chord: 'wood' as const };
  deckOnTruss(b, 0, 9, 12, 6, wood);
  const first = (k: number) => trussPoint(0, 9, 12, 6, k);
  b.steel([0, 6], first(0)).steel([6, 4], first(2)).steel([6, 4], first(3)).steel(first(5), [12, 3]);
  // The second bridge skims the water at its foot: a shallower truss.
  deckOnTruss(b, 20, 4, 32, 1, { ...wood, depth: 1.5 });
  const second = (k: number) => trussPoint(20, 4, 32, 1, k, 1.5);
  b.steel([20, 1], second(0)).steel(second(5), [32, 0]);
  // On the lake: a float every four metres, and a low truss above the deck to make them work together.
  b.road(38, 1, 62, 1);
  for (const x of [42, 46, 50, 54, 58]) b.float(x, 1);
  for (let x = 38; x < 62; x += 2) b.wood([x, 1], [x + 1, 2], [x + 2, 1]);
  for (let x = 39; x < 61; x += 2) b.wood([x, 2], [x + 2, 2]);
  deckOnTruss(b, 74, 3, 90, 7, wood);
  const last = (k: number) => trussPoint(74, 3, 90, 7, k);
  b.steel([74, 0], last(0)).steel([82, 2], last(3)).steel([82, 2], last(4)).steel(last(7), [90, 4]);
  return {
    id: 'la-descente-au-lac',
    world: 3,
    name: 'La descente au lac',
    concept: 'Descendre, flotter, remonter',
    brief:
      'La route quitte la falaise, neuf mètres au-dessus du lac, descend jusqu’à la rive par deux ponts en pente, traverse vingt-quatre mètres d’eau, puis remonte de l’autre côté. Quatre brèches sur quatre-vingt-dix mètres. Là-haut, des parois et des rochers où s’appuyer ; en bas, rien que de l’eau : c’est l’affaire des flotteurs. Trois véhicules attendent au sommet.',
    terrain: [
      ground(
        [0, 9],
        [0, 3],
        [0.6, -4],
        [0, -14],
        [4.6, -14],
        [5.6, -4],
        [5.8, 4],
        [6.2, 4],
        [6.4, -4],
        [7.4, -14],
        [12, -14],
        [11.4, -3],
        [12, 1],
        [12, 6],
        [20, 4],
        [20, -1],
        [20.6, -6],
        [20, -14],
        [32, -14],
        [31.4, -6],
        [32, -2],
        [32, 1],
        [38, 1],
        [38, -2],
        [38.6, -6],
        [38, -14],
        [62, -14],
        [61.4, -6],
        [62, -2],
        [62, 1],
        [66, 1],
        [74, 3],
        [74, -1],
        [74.6, -6],
        [74, -14],
        [80.4, -14],
        [81.4, -6],
        [81.6, 2],
        [82.4, 2],
        [82.6, -6],
        [83.6, -14],
        [90, -14],
        [89.4, -4],
        [90, 2],
        [90, 7],
      ),
    ],
    course: [
      [-60, 9],
      [0, 9],
      [12, 6],
      [20, 4],
      [32, 1],
      [38, 1],
      [62, 1],
      [66, 1],
      [74, 3],
      [90, 7],
      [160, 7],
    ],
    anchors,
    vehicles: [van(-6, 109), car(-16, 102), scooter(-24, 96)],
    bounds: { minX: -80, maxX: 180, minY: -50, maxY: 50 },
    view: viewBox(-10, 100, -6, 14),
    axis: 50,
    water: { level: -0.8, waveAmp: 0.05, waveLength: 11, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'cable'],
    floats: true,
    budget: 42500,
    expertBudget: 34500,
    hints: [
      'Trace d’abord les quatre tabliers, d’ancrage en ancrage. Puis occupe-toi d’une brèche à la fois, de gauche à droite, en testant après chacune : le convoi te dira jusqu’où il va.',
      'Les trois ponts en pente reposent sur des treillis : des V sous la route, une membrure de pointe en pointe, des jambes d’acier depuis les ancrages des parois et des rochers. Sur le lac, des flotteurs sous le tablier, et un petit treillis au-dessus pour qu’ils travaillent ensemble.',
      'Sous chaque pont en pente : des V de bois dont les pointes restent à 2 m environ sous la route (1,5 m pour le deuxième, qui frôle l’eau), une membrure de bois de pointe en pointe, et une jambe d’acier de chaque ancrage vers les pointes voisines. Sur le lac : un flotteur tous les 4 m, de 4 à 20 m de la rive ; puis, au-dessus du tablier, un V renversé de bois sur chaque tronçon, pointe à 1 m de haut, et une membrure qui relie les pointes.',
    ],
    solution: b.build(),
    lesson: 'archimede',
    ...sky.clear(),
    theme: 'river',
  };
}

/** The levels of this world, in the order the player meets them. */
export const RIVER_LEVELS = [archimede, laHoule, leChenal, leCroisement, laDescenteAuLac];
