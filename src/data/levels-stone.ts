import { Blueprint } from '../sim/design';
import type { MaterialId } from '../sim/materials';
import type { Vec2 } from '../sim/types';
import { bounds, spawn } from './level-kit';
import { points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { sky } from './weather';

/**
 * The builders in stone. Stone bears an enormous weight and parts at the slightest pull: nothing
 * in this world hangs, nothing is tied; everything stands by pushing, down to the rock.
 */
export const STONE: WorldDef = { id: 10, name: 'Les bâtisseurs', subtitle: 'La pierre ne sait que pousser', theme: 'quarry' };

const cart = spawn('cart');
const wagon = spawn('wagon');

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
    world: 10,
    name: 'Le pont de pierre',
    concept: 'La voûte',
    brief:
      'Une rivière de 84 m entre deux falaises, et deux rochers au milieu du courant : de quoi poser trois voûtes. La pierre porte un poids énorme, mais elle ne sait que pousser : tirée, elle ne tient rien. Un seul trait de pierre, du rocher vers le haut, et une demi-voûte se dessine. Une charrette, puis un chariot de plus de quatre tonnes doivent passer.',
    terrain: [
      outline([-150, 4], [-20, 4], [-4, 0], [0, 0], [0, S - 0.6], [0.9, S - 2.4], [1.3, S - 5.5], [2, BED], [2, -80], [-150, -80]),
      outline([2, BED], ...rock(28, S, BED), ...rock(56, S, BED), [82, BED], [82, -80], [2, -80]),
      outline([84, 0], [240, 0], [240, -80], [82, -80], [82, BED], [82.6, S - 5.2], [83.2, S - 2.2], [84, S - 0.6]),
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
      'Trace la route d’une rive à l’autre. Puis, avec la pierre, un trait depuis le pied de la falaise jusqu’à un point situé 1 m sous la route, à mi-chemin du premier rocher : une demi-voûte se dessine toute seule. Un second trait, de ce sommet au rocher, la referme. Trois voûtes ainsi ; puis, sous chaque joint de la route, un poteau de pierre posé sur la voûte.',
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

export const STONE_LEVELS: LevelDef[] = [lePontDePierre()];
