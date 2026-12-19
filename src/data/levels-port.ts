import { Blueprint } from '../sim/design';
import type { Vec2 } from '../sim/types';
import { car, van } from './level-kit';
import { points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 8. Le port ─────────────────────────────

export const PORT: WorldDef = { id: 8, name: 'Le port', subtitle: 'Des ponts qui s’ouvrent pour laisser passer les bateaux', theme: 'port' };

/** An outline of ground, point by point. */
const outline = (...pts: [number, number][]): Vec2[] => pts.map(([x, y]) => ({ x, y }));

/** A quay: dressed stone from `x1` to `x2`, its top at `y`, down to the bottom of everything. */
const quay = (x1: number, x2: number, y: number): Vec2[] => outline([x1, y], [x2, y], [x2, -80], [x1, -80]);

/** The bed of a basin between two quays. */
const bed = (x1: number, x2: number, y: number): Vec2[] => outline([x1, y], [x2, y], [x2, -80], [x1, -80]);

function lePontLevis(): LevelDef {
  // The road comes down from the cliff, crosses a creek on a fixed bridge, runs along the quay,
  // and has to cross the pass of the inner harbour: fourteen metres of water that boats use.
  const anchors = points(
    // The creek: the cliff and the terrace, the foot of each wall, the rock between them.
    [0, 5],
    [16, 1],
    [0, 2],
    [16, -2],
    [8, -1],
    // The pass: the edge of each quay, and a ring in each quay wall half a metre above the water.
    [40, 0],
    [54, 0],
    [40, -4],
    [54, -4],
  );
  const b = new Blueprint(anchors);
  // Over the creek, a wooden truss under the deck, steel next to each support.
  const bySupports = (k: number, n: number): 'steel' | 'wood' => (k === 0 || k === n - 1 || k === 3 || k === 4 ? 'steel' : 'wood');
  deckOnTruss(b, 0, 5, 16, 1, { web: bySupports, chord: 'wood' });
  const creek = (k: number) => trussPoint(0, 5, 16, 1, k);
  b.steel([0, 2], creek(0)).steel([8, -1], creek(3)).steel([8, -1], creek(4)).steel(creek(7), [16, -2]);
  // Over the pass, a leaf: a deck and a wooden truss above it, held by the edge of the left quay,
  // pushed by a piston from the ring in the quay wall, and locked on the edge of the right quay.
  b.road(40, 0, 54, 0);
  for (let x = 40; x < 54; x += 2) b.wood([x, 0], [x + 1, 2], [x + 2, 0]);
  b.wood([41, 2], [43, 2], [45, 2], [47, 2], [49, 2], [51, 2], [53, 2]);
  b.piston(40, -4, 44, 0, 2).lock(54, 0);
  return {
    id: 'le-pont-levis',
    world: 8,
    name: 'Le pont-levis',
    concept: 'Un vérin, un verrou',
    lesson: 'levier',
    brief:
      'Le port s’éveille. La route descend de la falaise, enjambe une crique, longe le quai… et s’arrête devant la passe : quatorze mètres d’eau par où les bateaux entrent dans le bassin. Un voilier est attendu, et son mât dépasse la route de plus de huit mètres. Ton pont devra se lever pour lui, puis se refermer pour la camionnette. Deux pièces nouvelles : le vérin, une barre qui s’allonge quand le pont s’ouvre, et le verrou, qui laisse le tablier se détacher du quai.',
    terrain: [
      outline([-200, 5], [0, 5], [0, 1.5], [0.6, -5], [0, -12], [6.6, -12], [7.2, -4], [7.4, -1], [8.6, -1], [8.8, -4], [9.4, -12], [16, -12], [15.4, -6], [16, -2.5], [16, 1], [26, 0], [26, -80], [-200, -80]),
      quay(26, 40, 0),
      bed(40, 54, -9),
      quay(54, 200, 0),
    ],
    groundStyles: ['earth', 'masonry', 'earth', 'masonry'],
    course: [
      [-60, 5],
      [0, 5],
      [16, 1],
      [26, 0],
      [40, 0],
      [54, 0],
      [130, 0],
    ],
    anchors,
    // The car leaves the harbour before the bridge opens; the van comes down from the cliff and gets there once it has closed again.
    vehicles: [{ ...car(62, -14), dir: -1 }, van(-8, 66, 15.6)],
    finish: 55.6,
    finishBack: -1.6,
    stages: [
      { time: 4.5, open: true },
      { time: 16.2, open: false },
    ],
    boats: [{ type: 'yacht', x: 50, time: 12.8 }],
    movers: [{ x1: 40, x2: 54 }],
    bounds: { minX: -80, maxX: 140, minY: -50, maxY: 50 },
    view: viewBox(-12, 72, -8, 15),
    water: { level: -4.5, waveAmp: 0.06, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'piston'],
    fittings: ['lock'],
    budget: 29000,
    expertBudget: 20000,
    hints: [
      'Commence par la crique : un tablier d’un ancrage à l’autre, et dessous le treillis que tu connais. Puis la passe. Un tablier qui se lève est une volée : il tourne autour du joint qui le tient au quai de gauche. Pour qu’il reste d’une pièce en tournant, il lui faut son treillis à lui.',
      'Le vérin se trace comme une barre, de l’anneau du mur de quai jusqu’à un joint de la volée. Touche-le pour régler sa course : plus il s’allonge, plus la volée se lève. Touche ensuite le joint qui repose sur le quai de droite, puis « Verrou » : sans lui, la volée y reste attachée. Enfin, touche « Ouvert », en haut à droite : tu verras ta volée levée, et la silhouette du voilier là où il passera.',
      'Crique : le treillis de bois habituel sous le tablier, avec de l’acier près des appuis et des jambes d’acier depuis les parois et le rocher. Passe : tablier d’un quai à l’autre, un triangle de bois au-dessus de chaque tronçon, pointes à 2 m de haut reliées par une membrure. Vérin depuis l’anneau du quai de gauche jusqu’au joint du tablier situé à 4 m du quai, réglé pour s’allonger de 2 m. Verrou sur le joint du quai de droite.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'port',
  };
}

/** The levels of this world, in the order the player meets them. */
export const PORT_LEVELS: LevelDef[] = [lePontLevis()];
