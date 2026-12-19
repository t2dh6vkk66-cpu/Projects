import { Blueprint } from '../sim/design';
import type { MaterialId } from '../sim/materials';
import type { Vec2 } from '../sim/types';
import { bounds, spawn } from './level-kit';
import { points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { sky } from './weather';

/**
 * The builders in stone. Stone bears an enormous weight and parts at the slightest pull: nothing
 * in this world hangs, nothing is tied; everything stands by pushing, down to the rock.
 *
 * No number is written here: the world takes its own from its place in the campaign (`levels.ts`),
 * and its levels take it with them.
 */
export const STONE: WorldDef = { id: 0, name: 'Les bâtisseurs', subtitle: 'La pierre ne sait que pousser', theme: 'quarry' };

const rider = spawn('rider');
const cart = spawn('cart');
const wagon = spawn('wagon');

/**
 * The ground of a site, point by point. One outline for the whole site, from bank to bank and closed
 * far below: where two outlines share an edge under the ground, a loose stone that lands on their
 * meeting point is put on that edge, and slides down it into the rock.
 */
const outline = (...pts: [number, number][]): Vec2[] => pts.map(([x, y]) => ({ x, y }));
const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** The height of a ring drawn in two strokes from its springings to its crown, above an abscissa: the parabola the stroke of stone takes. */
export const ringAt = (x: number, x1: number, x2: number, springing: number, crown: number): number => mm(crown - (crown - springing) * ((2 * x - x1 - x2) / (x2 - x1)) ** 2);

/**
 * An arch under a level road, as the player draws it: two strokes of stone from the springings
 * up to the crown, then a post of stone from the ring up to every other joint of the road.
 */
function archUnderRoad(b: Blueprint, x1: number, x2: number, springing: number, crown: number, road: number, ring: MaterialId, post: MaterialId = 'stone', every = 2): void {
  const cx = (x1 + x2) / 2;
  b.add(ring, x1, springing, cx, crown).add(ring, cx, crown, x2, springing);
  for (let x = x1 + every; x < x2; x += every) {
    const y = ringAt(x, x1, x2, springing, crown);
    if (road - y > 0.3) b.add(post, x, y, x, road);
  }
}

/** A rock standing in a river, from the bed up to its flat top, which is 2.8 m wide: its outline from left to right. */
const rock = (x: number, top: number, bed: number): [number, number][] => [
  [x - 4.6, bed],
  [x - 3.9, top - 6.8],
  [x - 3.3, top - 5],
  [x - 2.5, top - 3.1],
  [x - 2.1, top - 2.6],
  [x - 1.7, top - 0.7],
  [x - 1.4, top],
  [x + 1.4, top],
  [x + 1.8, top - 1],
  [x + 2.4, top - 1.5],
  [x + 2.7, top - 3.4],
  [x + 3.3, top - 5],
  [x + 3.7, top - 7.2],
  [x + 4.5, bed],
];

function lePontDePierre(): LevelDef {
  // The road comes down 4 m from the hill to a river of 84 m between two cliffs, 9 m below it,
  // with two rocks standing in the stream: three arches of 28 m, springing from the foot of each
  // cliff and from each rock, a metre above the water. The river is deep and slow: the arches
  // show in it.
  const S = -8;
  const BED = -17;
  const anchors = points([0, 0], [84, 0], [0, S], [84, S], [28, S], [56, S]);
  const b = new Blueprint(anchors).road(0, 0, 84, 0);
  for (const x of [0, 28, 56]) archUnderRoad(b, x, x + 28, S, -1, 0, 'ashlar');
  // Above each rock, a column of stone carries the joint of the road the arches leave unsupported.
  for (const x of [28, 56]) b.add('stone', x, S, x, 0);
  return {
    id: 'le-pont-de-pierre',
    world: STONE.id,
    name: 'Le pont de pierre',
    concept: 'La voûte',
    lesson: 'voute',
    brief:
      'Une rivière de 84 m entre deux falaises, et deux rochers au milieu du courant : de quoi poser trois voûtes. La pierre porte un poids énorme, mais elle ne sait que pousser : tirée, elle ne tient rien. Un seul trait de pierre, du rocher vers le haut, et une demi-voûte se dessine. Une charrette, puis un chariot de plus de quatre tonnes doivent passer.',
    terrain: [
      outline(
        [-150, 4],
        [-20, 4],
        [-4, 0],
        [0, 0],
        [0, S - 0.6],
        [0.9, S - 2.4],
        [1.3, S - 5.5],
        [2, BED],
        ...rock(28, S, BED),
        ...rock(56, S, BED),
        [82, BED],
        [82.6, S - 5.2],
        [83.2, S - 2.2],
        [84, S - 0.6],
        [84, 0],
        [240, 0],
        [240, -80],
        [-150, -80],
      ),
    ],
    course: [
      [-150, 4],
      [-20, 4],
      [-4, 0],
      [0, 0],
      [84, 0],
      [240, 0],
    ],
    anchors,
    vehicles: [cart(-24, 100), wagon(-36, 91)],
    bounds: { ...bounds, maxX: 200 },
    view: viewBox(-30, 98, -14.5, 12),
    water: { level: -9, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    axis: 42,
    materials: ['road', 'stone', 'ashlar'],
    budget: 37500,
    expertBudget: 32000,
    hints: [
      'Trace la route d’une rive à l’autre. Puis, avec la pierre, un trait depuis le pied de la falaise jusqu’à un point situé 1 m sous la route, à mi-chemin du premier rocher : une demi-voûte se dessine toute seule. Un second trait, de ce sommet au rocher, la referme. Trois voûtes ainsi ; puis, sous chaque joint de la route, un poteau de pierre posé sur la voûte : avec l’outil Série, un seul trait de pierre le long de la route les pose tous.',
      'Une voûte mince tient debout toute seule, mais elle s’ouvre comme une charnière dès qu’une charge roule dessus, sans qu’aucune pierre ne casse. Pendant l’essai, la vue « Efforts » trace en blanc le chemin de la poussée : tant qu’il reste dans la pierre, le joint tient. Les blocs, deux fois plus épais, lui laissent deux fois plus de place.',
      'Trois voûtes en blocs, de 28 m chacune : du pied de chaque falaise et de chaque rocher, 8 m sous la route, jusqu’à un sommet à 1 m sous la route, au milieu de la travée. Puis un poteau de pierre simple tous les 2 m, de la voûte à la route, et une colonne au-dessus de chaque rocher.',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Chaque joint de la route demande un appui : un poteau de pierre tous les 2 m, posé sur la voûte ou sur le rocher. Sans lui, le tablier plie sous le chariot, et casse.',
    },
    theme: 'quarry',
    ...sky.clear(),
  };
}

function lesCinqVoutes(): LevelDef {
  // The road climbs 6 m to the edge of a valley 104 m wide and 31 m deep, with a torrent at the
  // bottom, and 3 m more on the far side. The rock shows in four places only: four piers, 12 and
  // 19 m tall, and five arches of 24 and 16 m in turn, springing 10 m under the road.
  const S = -10;
  const piers: [number, number][] = [
    [24, -22],
    [40, -29],
    [64, -29],
    [80, -22],
  ];
  const anchors = points([0, 0], [104, 0], [0, S], [104, S], ...piers);
  const b = new Blueprint(anchors).road(0, 0, 104, 0);
  for (const [x, foot] of piers) b.add('ashlar', x, foot, x, S).add('stone', x, S, x, 0);
  // The arches of 24 m rise 9 m; those of 16 m only 5 m, so as to push the piers as hard as their neighbours do.
  for (const [x1, x2] of [
    [0, 24],
    [24, 40],
    [40, 64],
    [64, 80],
    [80, 104],
  ]) archUnderRoad(b, x1, x2, S, x2 - x1 === 24 ? -1 : -5, 0, 'ashlar');
  return {
    id: 'les-cinq-voutes',
    world: STONE.id,
    name: 'Les cinq voûtes',
    concept: 'L’équilibre des poussées',
    lesson: 'poussee',
    brief:
      'La route doit franchir une vallée de 104 m, à trente mètres au-dessus du torrent. Le rocher n’affleure qu’en quatre endroits : quatre piliers, et cinq voûtes qui n’auront pas toutes la même largeur. Sur un pilier, deux voûtes s’appuient l’une contre l’autre : si l’une pousse plus fort que l’autre, le pilier bascule. Un cavalier et une charrette doivent passer.',
    terrain: [
      outline(
        [-150, -6],
        [-60, -6],
        [-20, 0],
        [0, 0],
        [0, S - 1],
        [3, -15],
        [8, -19],
        [16, -21],
        [24, -22],
        [30, -25],
        [40, -29],
        [46, -30.5],
        [50, -31.5],
        [54, -31.5],
        [58, -30.5],
        [64, -29],
        [74, -25],
        [80, -22],
        [88, -21],
        [96, -19],
        [101, -15],
        [104, S - 1],
        [104, 0],
        [106, 0],
        [118, 3],
        [260, 3],
        [260, -80],
        [-150, -80],
      ),
    ],
    // Up to the valley, across it, and up again on the far side.
    course: [
      [-150, -6],
      [-60, -6],
      [-20, 0],
      [0, 0],
      [104, 0],
      [106, 0],
      [118, 3],
      [260, 3],
    ],
    anchors,
    vehicles: [rider(-6, 132), cart(-14, 124)],
    bounds: { ...bounds, maxX: 220 },
    view: viewBox(-22, 126, -33, 12),
    water: { level: -30.6, waveAmp: 0.03, waveLength: 5, wavePeriod: 2.2 },
    axis: 52,
    materials: ['road', 'stone', 'ashlar'],
    budget: 59500,
    expertBudget: 50800,
    hints: [
      'Monte d’abord les quatre piliers en blocs, du rocher jusqu’à 10 m sous la route : c’est la hauteur des appuis qui t’attendent sur les deux versants. Lance ensuite une voûte entre chaque paire d’appuis voisins, des poteaux de pierre jusqu’à la route, et teste : avant même que le cavalier s’élance, tout est joué.',
      'Une voûte pousse ses appuis d’autant plus fort qu’elle est large, et d’autant moins qu’elle est haute : deux fois plus large, près de quatre fois plus de poussée ; deux fois plus haute, près de deux fois moins. Tes voûtes de 24 m poussent bien plus fort que celles de 16 m, et les piliers penchent vers les petites. Dans la vue « Efforts », le chemin de la poussée doit descendre au milieu de chaque pilier.',
      'Les trois voûtes de 24 m : sommet à 1 m sous la route, soit 9 m de haut. Les deux voûtes de 16 m : sommet à 5 m sous la route, soit 5 m de haut seulement ; leurs poteaux n’en sont que plus longs. Voûtes et piliers en blocs ; en pierre simple, un poteau tous les 2 m et une colonne au-dessus de chaque pilier.',
    ],
    solution: b.build(),
    failTips: {
      opened:
        'Sur un pilier, les deux voûtes doivent pousser autant l’une que l’autre. Les grandes poussent plus fort que les petites : donne moins de hauteur aux petites, plus plates, elles pousseront davantage. Dans la vue « Efforts », le chemin de la poussée doit descendre au milieu de chaque pilier.',
      bending: 'Chaque joint de la route demande un appui : un poteau de pierre tous les 2 m, posé sur la voûte, ou une colonne au-dessus du pilier.',
    },
    theme: 'quarry',
    ...sky.clear(),
  };
}

function laCulee(): LevelDef {
  // The road comes down 8 m to a dry valley 82 m wide and 16 m deep. Three rocks for three
  // piers, 24 m apart; but the far cliff is crumbling stone: nothing can spring from it 8 m
  // under the road, where the arches spring. Hard rock shows only at its foot, 13 m down. The
  // last pier has an arch on one side and nothing on the other, unless half an arch leans on
  // it from that rock.
  const S = -8;
  const FLOOR = -16;
  const anchors = points([0, 0], [82, 0], [0, S], [24, FLOOR], [48, FLOOR], [72, FLOOR], [80, -13]);
  const b = new Blueprint(anchors).road(0, 0, 82, 0);
  for (const x of [24, 48, 72]) b.add('ashlar', x, FLOOR, x, S).add('stone', x, S, x, 0);
  for (const x of [0, 24, 48]) archUnderRoad(b, x, x + 24, S, -1, 0, 'ashlar');
  // Half an arch, from the rock up to the head of the last pier, in one stroke: level where it leans on the pier.
  b.add('ashlar', 80, -13, 72, S);
  for (const x of [74, 76, 78]) b.add('stone', x, mm(S - 5 * ((x - 72) / 8) ** 2), x, 0);
  b.add('stone', 80, -13, 80, 0);
  return {
    id: 'la-culee',
    world: STONE.id,
    name: 'La culée',
    concept: 'La poussée va au rocher',
    lesson: 'culee',
    brief:
      'Une vallée sèche de 82 m, trois rochers pour trois piliers : trois belles voûtes de 24 m. Mais la falaise d’en face est en pierre friable : rien ne peut s’y appuyer, sauf tout en bas, sur un banc de roche dure. Le dernier pilier aura donc une voûte d’un côté, et rien de l’autre. Une charrette et un chariot doivent passer.',
    terrain: [
      outline(
        [-150, 8],
        [-56, 8],
        [-24, 0],
        [0, 0],
        [0, S - 1],
        [1.2, -12],
        [4, FLOOR],
        [74, FLOOR],
        [78.6, -13.6],
        [80, -13],
        [80.8, -12.2],
        [81.3, -5],
        [82, 0],
        [86, 0],
        [98, 3],
        [240, 3],
        [240, -80],
        [-150, -80],
      ),
    ],
    // Down to the valley, across it, and up the far side.
    course: [
      [-150, 8],
      [-56, 8],
      [-24, 0],
      [0, 0],
      [82, 0],
      [86, 0],
      [98, 3],
      [240, 3],
    ],
    anchors,
    vehicles: [cart(-7, 113), wagon(-16.5, 104)],
    bounds: { ...bounds, maxX: 200 },
    view: viewBox(-26, 106, -19, 12),
    materials: ['road', 'stone', 'ashlar'],
    budget: 41000,
    expertBudget: 36200,
    hints: [
      'Construis ce que tu sais faire : trois piliers en blocs jusqu’à 8 m sous la route, trois voûtes de 24 m, des poteaux. Puis teste, sans rien derrière le dernier pilier : regarde de quel côté il part.',
      'Un pilier entre deux voûtes égales ne reçoit que du poids : leurs poussées s’annulent. Le dernier n’a qu’une voûte, et toute sa poussée le renverse. Il lui faut quelque chose qui pousse en sens inverse, et qui repose sur du rocher : une demi-voûte y suffit.',
      'Un seul trait de blocs, du banc de roche au pied de la falaise jusqu’à la tête du dernier pilier : une demi-voûte se dessine, à plat là où elle s’appuie sur le pilier. Elle repousse le pilier comme le ferait une voûte voisine, et conduit la poussée au rocher. Pose dessus trois poteaux de pierre pour la route, et une colonne sur le banc de roche.',
    ],
    solution: b.build(),
    failTips: {
      opened:
        'La poussée d’une voûte doit aller jusqu’au rocher. Entre deux voûtes égales, un pilier n’a rien à retenir ; au bout de la rangée, il reçoit toute la poussée de la dernière. Appuie contre sa tête une demi-voûte qui part du banc de roche, au pied de la falaise.',
      bending: 'Chaque joint de la route demande un appui : un poteau de pierre tous les 2 m, posé sur une voûte ou sur le rocher.',
    },
    theme: 'quarry',
    ...sky.clear(),
  };
}

function lePontAuxSeptArches(): LevelDef {
  // The last work of the chapter asks for everything at once. A river 124 m wide between two
  // cliffs of crumbling stone, with hard rock only at their foot, and six rocks in the stream,
  // 24 and 16 m apart in turn. Five arches that must push their piers as hard as each other,
  // half an arch at each end to take the last thrust down to the rock, and rings deep enough for
  // a wagon. The road comes down 6 m to the river and climbs 3 m beyond it.
  const S = -8;
  const FLOOR = -16;
  const LEDGE = -13;
  const piers = [10, 34, 50, 74, 90, 114];
  const anchors = points([0, 0], [124, 0], [2, LEDGE], [122, LEDGE], ...piers.map((x) => [x, FLOOR] as [number, number]));
  const b = new Blueprint(anchors).road(0, 0, 124, 0);
  for (const x of piers) b.add('ashlar', x, FLOOR, x, S).add('stone', x, S, x, 0);
  // Arches of 24 m that rise 7 m, arches of 16 m that rise 4 m.
  for (const [x1, x2] of [
    [10, 34],
    [34, 50],
    [50, 74],
    [74, 90],
    [90, 114],
  ]) archUnderRoad(b, x1, x2, S, x2 - x1 === 24 ? -1 : -4, 0, 'ashlar');
  // At each end, half an arch from the rock to the head of the last pier, three posts on it, and a column on the rock.
  for (const [foot, head] of [
    [2, 10],
    [122, 114],
  ]) {
    b.add('ashlar', foot, LEDGE, head, S);
    const step = head > foot ? 2 : -2;
    for (let x = foot + step; x !== head; x += step) b.add('stone', x, mm(S - (S - LEDGE) * ((x - head) / 8) ** 2), x, 0);
    b.add('stone', foot, LEDGE, foot, 0);
  }
  return {
    id: 'le-pont-aux-sept-arches',
    world: STONE.id,
    name: 'Le pont aux sept arches',
    concept: 'Épaisseur, équilibre, culées',
    brief:
      'Le dernier ouvrage des bâtisseurs : 124 m de rivière, six rochers dans le courant, tantôt à 24 m, tantôt à 16 m l’un de l’autre. Les deux falaises sont en pierre friable : on ne s’y appuie qu’au pied, sur un banc de roche dure. Il faudra des voûtes assez épaisses, des poussées qui s’équilibrent sur chaque pilier, et une culée à chaque bout. Un cavalier, une charrette et un chariot doivent passer.',
    terrain: [
      outline(
        [-150, 6],
        [-64, 6],
        [-40, 0],
        [0, 0],
        [0.7, -5],
        [1.2, -12.2],
        [2, LEDGE],
        [5, -13.4],
        [6.6, -17],
        [7.5, -22],
        ...piers.flatMap((x) => rock(x, FLOOR, -22)),
        [116.5, -22],
        [117.4, -17],
        [119, -13.4],
        [122, LEDGE],
        [122.8, -12.2],
        [123.3, -5],
        [124, 0],
        [128, 0],
        [140, 3],
        [260, 3],
        [260, -80],
        [-150, -80],
      ),
    ],
    course: [
      [-150, 6],
      [-64, 6],
      [-40, 0],
      [0, 0],
      [124, 0],
      [128, 0],
      [140, 3],
      [260, 3],
    ],
    anchors,
    vehicles: [rider(-6, 161), cart(-14, 155), wagon(-24, 146)],
    bounds: { ...bounds, maxX: 240 },
    view: viewBox(-30, 150, -23, 12),
    water: { level: -16.6, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    axis: 62,
    materials: ['road', 'stone', 'ashlar'],
    budget: 66500,
    expertBudget: 57900,
    hints: [
      'Rien de nouveau, mais tout à la fois. Commence par ce qui ne se discute pas : six piliers en blocs jusqu’à 8 m sous la route, et une demi-voûte à chaque bout, du banc de roche à la tête du dernier pilier. Sans elles, les piliers des bouts partent à la renverse.',
      'Les voûtes de 24 m et celles de 16 m doivent pousser autant sur le pilier qu’elles partagent : les petites sont donc plus plates. Et toutes en blocs : le chariot ouvrirait une voûte mince. Regarde la jauge pendant l’essai : si un joint s’ouvre, l’ouvrage a souffert, même s’il tient.',
      'Voûtes de 24 m : sommet à 1 m sous la route, 7 m de haut. Voûtes de 16 m : sommet à 4 m sous la route, 4 m de haut. Demi-voûtes des bouts : un seul trait de blocs, du banc de roche à la tête du pilier voisin. Partout, un poteau de pierre simple tous les 2 m, une colonne au-dessus de chaque pilier et sur chaque banc de roche.',
    ],
    solution: b.build(),
    failTips: {
      opened:
        'Trois choses à vérifier. Au bout de la rangée : une demi-voûte, du banc de roche à la tête du dernier pilier. Sur chaque pilier : deux voûtes qui poussent autant, les petites plus plates que les grandes. Et partout des voûtes en blocs, assez épaisses pour le chariot.',
      bending: 'Chaque joint de la route demande un appui : un poteau de pierre tous les 2 m, posé sur une voûte, ou une colonne sur un pilier ou sur le rocher.',
    },
    theme: 'quarry',
    ...sky.clear(),
  };
}

export const STONE_LEVELS: LevelDef[] = [lePontDePierre(), lesCinqVoutes(), laCulee(), lePontAuxSeptArches()];
