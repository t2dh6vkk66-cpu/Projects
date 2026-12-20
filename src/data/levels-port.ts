import { Blueprint } from '../sim/design';
import type { Vec2 } from '../sim/types';
import { car, truck, van } from './level-kit';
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

function leContrepoids(): LevelDef {
  // The mouth of a harbour. The road comes down from the headland along a stone mole, to the pier
  // the old bridge turned on: there is a pit in it, six metres long and seven deep. Beyond, twenty
  // metres of deep water, a pier standing in it, and a way down to the fish quay.
  const anchors = points(
    // The pier of the bascule: the two edges of its pit, and a ring in the wall it faces the channel with.
    [24, 1],
    [30, 1],
    [32, -3],
    // The far pier, edge to edge, and its wall.
    [50, 1],
    [54, 1],
    [54, -2],
    // The way down: a pile, the edge of the fish quay and its wall.
    [64, -4],
    [74, -2],
    [74, -5],
  );
  const b = new Blueprint(anchors);
  // The bascule: one truss of steel from the far edge of the pit to the far pier, turning about the
  // near edge of the channel. Deepest over its axis: open, it is held there and nowhere else.
  const crest: [number, number][] = [
    [25, 3],
    [27, 4],
    [29, 5],
    [31, 5],
    [33, 5],
    [35, 5],
    [37, 4],
    [39, 4],
    [41, 4],
    [43, 3],
    [45, 3],
    [47, 3],
    [49, 2],
  ];
  b.road(24, 1, 50, 1);
  for (const [x, y] of crest) b.steel([x - 1, 1], [x, y], [x + 1, 1]);
  b.steel(...crest);
  b.piston(32, -3, 36, 1, 2.4).lock(24, 1).lock(50, 1).weight(26, 1, 7000);
  // The way down: a deck on a truss, on legs from the pier wall, the pile and the quay wall.
  const nearSupports = (k: number): 'steel' | 'wood' => ([0, 4, 5, 8, 9].includes(k) ? 'steel' : 'wood');
  deckOnTruss(b, 54, 1, 74, -2, { web: nearSupports, chord: 'wood' });
  const descent = (k: number) => trussPoint(54, 1, 74, -2, k);
  b.steel([54, -2], descent(0)).steel([64, -4], descent(4)).steel([64, -4], descent(5)).steel(descent(9), [74, -5]);
  return {
    id: 'le-contrepoids',
    world: 8,
    name: 'Le contrepoids',
    concept: 'Équilibrer pour soulever',
    lesson: 'contrepoids',
    brief:
      'L’entrée du port de commerce : dix-huit mètres d’eau profonde entre deux piles de pierre. Un camion de plus de neuf tonnes doit la franchir, puis un caboteur chargé de conteneurs, dont le mât dépasse la route de plus de cinq mètres, puis une voiture. Il te faut une volée de vingt mètres, en acier pour porter le camion… et bien trop lourde pour ton vérin, qui ne pousse que 90 kN. Regarde la pile de gauche : derrière l’axe, les anciens y ont creusé une fosse. Nouvelle pièce : le contrepoids, une masse que tu accroches à un joint du pont.',
    terrain: [
      // The headland and its mole, the pit, the seat of the axis, and the top of the pier a metre under the road: the leaf's first joints are clear of the stone.
      outline([-200, 6], [-28, 6], [-4, 1], [24, 1], [24, -6], [30, -6], [30, 1], [30.5, 1], [30.5, 0], [32, 0], [32, -80], [-200, -80]),
      bed(32, 50, -14),
      quay(50, 54, 1),
      bed(54, 74, -11),
      outline([63.2, -4], [64.8, -4], [64.8, -80], [63.2, -80]),
      quay(74, 200, -2),
    ],
    groundStyles: ['masonry', 'earth', 'masonry', 'earth', 'masonry', 'masonry'],
    course: [
      [-60, 6],
      [-28, 6],
      [-4, 1],
      [24, 1],
      [54, 1],
      [74, -2],
      [140, -2],
    ],
    anchors,
    // The lorry crosses while the bridge is still shut; the car sets off when the coaster is through, and finds the bridge closed again.
    vehicles: [truck(16, 88), { ...car(80, 12, 30.1), dir: -1 }],
    finish: 75.6,
    finishBack: 20,
    stages: [
      { time: 7.7, open: true },
      { time: 26.6, open: false },
    ],
    boats: [{ type: 'coaster', x: 41, time: 16.3 }],
    movers: [{ x1: 24, x2: 50 }],
    bounds: { minX: -80, maxX: 160, minY: -50, maxY: 50 },
    view: viewBox(-14, 86, -12, 22),
    water: { level: -7, waveAmp: 0.08, waveLength: 11, wavePeriod: 3.8 },
    materials: ['road', 'wood', 'steel', 'piston'],
    fittings: ['weight', 'lock'],
    budget: 68000,
    expertBudget: 51000,
    hints: [
      'Commence comme au pont-levis : une volée d’acier de l’axe jusqu’à la pile d’en face, un vérin, un verrou, et teste. Le vérin cale : la volée pèse trop, et trop loin de l’axe. Il lui faut un poids de l’autre côté de l’axe, qui descende pendant qu’elle monte. Prolonge donc la volée en arrière, par-dessus la fosse : cette culasse y plongera quand le pont s’ouvrira.',
      'La culasse et la volée ne font qu’un : le même treillis, d’une seule pièce par-dessus l’axe. Au bord de la fosse, côté quai, la culasse doit pouvoir se détacher : il lui faut un verrou, comme au bout de la volée. Touche ensuite un joint de la culasse, puis « Contrepoids », et règle sa masse. Trop léger, le vérin force ; trop lourd, c’est le contrepoids qui entraîne le pont. Et ouverte, la volée ne tient plus que par son axe et son vérin : c’est près de l’axe qu’elle travaille le plus, et que son treillis gagne à être le plus haut.',
      'Treillis d’acier au-dessus du tablier, du bord de la fosse à la pile d’en face : des triangles dont les pointes sont à 4 m au-dessus de la route de part et d’autre de l’axe, à 3 m au milieu de la passe, à 2 m puis 1 m vers le bout, à 3 m puis 2 m au-dessus de la fosse, reliées par une membrure. Vérin de l’anneau du mur au joint du tablier situé à 6 m de l’axe, course de 2,4 m. Un verrou à chaque bout. Contrepoids de 7 t sur le joint de la culasse situé à 4 m de l’axe. Enfin la descente vers le quai : tablier sur treillis de bois, acier près des appuis, jambes d’acier depuis la pile, le pieu et le mur du quai.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'port',
  };
}

function lesDeuxVolees(): LevelDef {
  // A ship channel twenty-eight metres wide between two piers, each with the tower of the old
  // bridge still standing on it. Too wide for a leaf: two of them, that meet in the middle. On
  // either side a basin ten metres wide, to be crossed from the bank to the pier.
  const side = (x: number): number => 80 - x;
  const anchors = points(
    // The left bank: its edge. The left pier: its two edges, the ring in its wall, the top of its tower.
    [10, 2],
    [20, 2],
    [26, 2],
    [26, -2],
    [23, 10],
    // The same on the right.
    [side(10), 2],
    [side(20), 2],
    [side(26), 2],
    [side(26), -2],
    [side(23), 10],
  );
  const b = new Blueprint(anchors);
  for (const at of [(x: number) => x, side]) {
    // From the bank to the pier, a deck hung from the top of the tower, a stay to each of its joints.
    b.road(at(10), 2, at(20), 2);
    for (const x of [12, 14, 16, 18]) b.cable([at(23), 10], [at(x), 2]);
    // From the pier to the middle of the channel, a leaf: its deck, a truss above it, a piston from the ring.
    b.road(at(26), 2, at(40), 2);
    for (let x = 26; x < 40; x += 2) b.wood([at(x), 2], [at(x + 1), 4], [at(x + 2), 2]);
    b.wood([at(27), 4], [at(29), 4], [at(31), 4], [at(33), 4], [at(35), 4], [at(37), 4], [at(39), 4]);
    b.piston(at(26), -2, at(30), 2, 2);
    // And a stay from the tower to the leaf: taut while the bridge is shut, slack as soon as it lifts.
    b.cable([at(23), 10], [at(34), 2]);
  }
  // Where the two leaves meet, a lock: shut, it makes one road of them.
  b.lock(40, 2);
  return {
    id: 'les-deux-volees',
    world: 8,
    name: 'Les deux volées',
    concept: 'Partager la portée',
    lesson: 'demi-portee',
    brief:
      'Le grand chenal : vingt-huit mètres d’eau entre deux piles, chacune coiffée de la tour de l’ancien pont. Un trois-mâts doit y passer toutes voiles dehors : ses mâts dépassent la route de quatorze mètres, et sa voilure est large de près de onze. Une seule volée n’y suffirait pas : deux fois plus longue, elle pèserait deux fois plus, deux fois plus loin de son axe. Il t’en faut deux, une par pile, qui se rejoignent au milieu. Et les tours ? Chacune porte un ancrage à son sommet : de quoi accrocher des câbles.',
    terrain: [
      quay(-200, 10, 2),
      bed(10, 20, -9),
      quay(20, 26, 2),
      bed(26, 54, -13),
      quay(54, 60, 2),
      bed(60, 70, -9),
      outline([70, 2], [78, 2], [100, 7], [200, 7], [200, -80], [70, -80]),
    ],
    groundStyles: ['masonry', 'earth', 'masonry', 'earth', 'masonry', 'earth', 'masonry'],
    course: [
      [-60, 2],
      [10, 2],
      [70, 2],
      [78, 2],
      [100, 7],
      [150, 7],
    ],
    anchors,
    axis: 40,
    // The van crosses and climbs the hill while the bridge is still shut; the car comes down when the three-master is through.
    vehicles: [van(2, 102), { ...car(86, 4, 30.5), dir: -1 }],
    finish: 71.6,
    finishBack: 8.4,
    stages: [
      { time: 9.3, open: true },
      { time: 26.8, open: false },
    ],
    boats: [{ type: 'tallship', x: 40, time: 17.1 }],
    movers: [{ x1: 26, x2: 54 }],
    bounds: { minX: -80, maxX: 160, minY: -50, maxY: 50 },
    view: viewBox(-8, 88, -10, 21),
    water: { level: -3, waveAmp: 0.08, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable', 'piston'],
    fittings: ['lock'],
    budget: 49000,
    expertBudget: 42000,
    hints: [
      'Une volée ne tient que par son axe : ce que son vérin doit vaincre, c’est son poids multiplié par la distance de son milieu à l’axe. Deux fois plus longue, elle pèse deux fois plus, deux fois plus loin : quatre fois plus dure à lever. Fais donc deux volées de 14 m, chacune avec son vérin, et pose un verrou sur le joint où elles se rejoignent : fermé, il en fait une seule route ; ouvert, il les laisse se séparer. L’outil « Miroir » trace pour toi la seconde moitié du pont.',
      'Au passage de la camionnette, chaque volée n’est tenue que d’un bout : c’est près de son axe qu’elle souffre. Tu peux la renforcer là, en acier… ou la suspendre : un câble tendu du sommet de la tour jusqu’à la volée la soutient tant que le pont est fermé, et se détend dès qu’elle se lève. Les mêmes câbles portent le tablier entre la rive et la pile. Pour le trois-mâts, ouvre grand : règle la course des deux vérins, puis vérifie avec « Ouvert » que rien ne coupe sa silhouette.',
      'De chaque rive à sa pile : un tablier, et un câble du sommet de la tour à chacun de ses quatre joints. De chaque pile au milieu du chenal : un tablier de 14 m, des triangles de bois au-dessus, pointes à 2 m reliées par une membrure ; un vérin de l’anneau de la pile au joint du tablier situé à 4 m de l’axe, course de 2 m ; un câble du sommet de la tour au joint du tablier situé à 8 m de l’axe. Un verrou sur le joint du milieu.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'port',
  };
}

function lePontLevant(): LevelDef {
  // The gate of the wet dock: eighteen metres of water between two quays, and on each quay the
  // pylon of the old lift bridge, with its axle at the top and a ring behind it. Nothing to push
  // from below: what crosses here has to be lifted from above. Further on, a dock that barges
  // use, to be crossed on the way up to the town.
  const side = (x: number): number => 58 - x;
  const anchors = points(
    // The gate: the edge of each quay, the axle and the ring of each pylon.
    [20, 0],
    [14, 11],
    [12, 6],
    [side(20), 0],
    [side(14), 11],
    [side(12), 6],
    // The dock: its two edges, the low one and the high one.
    [60, 0],
    [76, 4],
  );
  const b = new Blueprint(anchors);
  // The span: a deck and a truss of steel above it, locked on both quays.
  b.road(20, 0, 38, 0);
  for (let x = 20; x < 38; x += 2) b.steel([x, 0], [x + 1, 2], [x + 2, 0]);
  b.steel([21, 2], [23, 2], [25, 2], [27, 2], [29, 2], [31, 2], [33, 2], [35, 2], [37, 2]);
  b.lock(20, 0).lock(38, 0);
  for (const at of [(x: number) => x, side]) {
    const p = (x: number, y: number): [number, number] => [at(x), y];
    // A balance beam on each pylon. Its long arm, eight metres out over the span, from which the span hangs…
    b.steel(p(14, 11), p(18, 9), p(22, 7)).steel(p(14, 11), p(17, 11), p(18, 9), p(20, 9), p(22, 7)).steel(p(17, 11), p(20, 9));
    b.cable(p(22, 7), p(22, 0));
    // …its short arm, two metres behind the axle, which a piston pulls down from the ring…
    b.steel(p(14, 11), p(14, 13), p(12, 12), p(14, 11)).steel(p(14, 13), p(17, 11));
    b.piston(at(12), 6, at(12), 12, -2.3);
    // …and the counterweight, further back still.
    b.steel(p(12, 12), p(10, 13), p(14, 13));
    b.weight(at(10), 13, 4500);
  }
  // Over the dock, a deck that climbs to the town, its truss above it: the barges pass under.
  b.road(60, 0, 76, 4);
  const deck = (k: number): [number, number] => [60 + 2 * k, 0.5 * k];
  const top = (k: number): [number, number] => [61 + 2 * k, Math.round(0.5 * k + 2.25)];
  for (let k = 0; k < 8; k++) b.steel(deck(k), top(k), deck(k + 1));
  for (let k = 0; k < 7; k++) b.steel(top(k), top(k + 1));
  return {
    id: 'le-pont-levant',
    world: 8,
    name: 'Le pont levant',
    concept: 'Le balancier',
    lesson: 'balancier',
    brief:
      'La porte du bassin à flot : dix-huit mètres d’eau entre deux quais, et sur chaque quai le pylône de l’ancien pont levant, avec son axe au sommet et un anneau derrière lui. Rien pour pousser d’en bas : ici, la travée se lève d’un bloc, suspendue. Un chalutier doit passer dessous, et son mât dépasse la route de six mètres ; or un vérin ne change de longueur que de deux ou trois mètres. Il te faut un balancier : un levier en haut de chaque pylône, qui troque de la force contre de la course. Plus loin, la route monte vers la ville en franchissant une darse : les péniches y passent sous le pont, sans qu’on ouvre rien.',
    terrain: [
      outline([-200, 4], [-16, 4], [0, 0], [20, 0], [20, -80], [-200, -80]),
      bed(20, 38, -12),
      quay(38, 60, 0),
      bed(60, 76, -9),
      quay(76, 200, 4),
    ],
    groundStyles: ['masonry', 'earth', 'masonry', 'earth', 'masonry'],
    course: [
      [-60, 4],
      [-16, 4],
      [0, 0],
      [60, 0],
      [76, 4],
      [140, 4],
    ],
    anchors,
    // The lorry crosses first, over the barge that is going into the dock; the van comes back when the trawler is through.
    vehicles: [truck(2, 90), { ...van(90, 2, 22.5), dir: -1 }],
    finish: 77.6,
    finishBack: 5.6,
    stages: [
      { time: 8.2, open: true },
      { time: 21.8, open: false },
    ],
    boats: [
      { type: 'barge', x: 69, time: 7 },
      { type: 'trawler', x: 29, time: 16.6 },
    ],
    movers: [{ x1: 18, x2: 40 }],
    axis: 29,
    bounds: { minX: -80, maxX: 160, minY: -50, maxY: 50 },
    view: viewBox(-10, 92, -9, 22),
    water: { level: -3, waveAmp: 0.07, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'cable', 'piston'],
    fittings: ['weight', 'lock'],
    budget: 86000,
    expertBudget: 60000,
    hints: [
      'Le balancier est une poutre qui tourne autour de l’axe du pylône. Son grand bras s’avance de 8 m au-dessus de la travée ; son petit bras part vers l’arrière, sur 2 m. Tire le petit bras de 2 m vers le bas : le bout du grand bras monte de 8. Un câble pendu à ce bout soulève la travée. C’est le levier du pont-levis pris à l’envers : quatre fois plus de course, pour quatre fois plus d’effort.',
      'Ici le vérin tire : trace-le de l’anneau jusqu’au petit bras, touche-le, et baisse sa course avec « − » jusqu’à lire qu’il se raccourcit. Mais quatre fois plus d’effort, c’est trop pour lui : sous une travée d’acier, il cale. Prolonge donc le petit bras vers l’arrière et accroches-y un contrepoids : il pèse à ta place. N’oublie ni les verrous aux deux bouts de la travée, ni de raidir le balancier par des triangles. Et pour la darse, laisse le dessous du tablier libre : le treillis se met au-dessus.',
      'Travée : tablier d’un quai à l’autre, triangles d’acier au-dessus, pointes à 2 m reliées par une membrure, un verrou à chaque bout. Sur chaque pylône, en acier : de l’axe vers la travée, deux barres bout à bout qui descendent chacune de 2 m en avançant de 4 m, raidies par des triangles posés dessus ; un câble de leur extrémité au joint du tablier juste en dessous. Vers l’arrière : un joint 2 m au-dessus de l’axe, un joint 2 m derrière l’axe et 1 m plus haut, un joint 4 m derrière et 2 m plus haut, reliés en triangles entre eux et au grand bras. Vérin de l’anneau au joint situé 2 m derrière l’axe, réglé pour se raccourcir de 2,3 m. Contrepoids de 4,5 t sur le joint le plus en arrière. Darse : tablier d’un bord à l’autre, triangles d’acier au-dessus, reliés par une membrure.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'port',
  };
}

function leGoulet(): LevelDef {
  // The mouth of the outer harbour: twenty metres of water between two quays. No pit, no ring
  // under the road, no pylon left standing: nothing to push from below, nothing to hang from.
  // What crosses here is lifted whole, from above, on winches; and what carries the winches is
  // to be built. On each quay the old crane track has left two blocks of masonry, six and ten
  // metres back from the edge, and a mooring ring further back still.
  const side = (x: number): number => 60 - x;
  const anchors = points(
    // The pass: the edge of each quay, where the span sits; the two blocks; the ring.
    [20, 2],
    [14, 2],
    [10, 2],
    [4, 2],
    [side(20), 2],
    [side(14), 2],
    [side(10), 2],
    [side(4), 2],
  );
  const b = new Blueprint(anchors);
  // The span: a deck and a truss of steel above it, locked on both quays. Nothing under the deck: a barge goes through there.
  b.road(20, 2, 40, 2);
  for (let x = 20; x < 40; x += 2) b.steel([x, 2], [x + 1, 4], [x + 2, 2]);
  b.steel([21, 4], [23, 4], [25, 4], [27, 4], [29, 4], [31, 4], [33, 4], [35, 4], [37, 4], [39, 4]);
  b.lock(20, 2).lock(40, 2);
  for (const at of [(x: number) => x, side]) {
    const p = (x: number, y: number): [number, number] => [at(x), y];
    // A tower on the two blocks: two legs four metres apart, a rung every three metres, a diagonal in each panel.
    for (let y = 2, k = 0; y < 14; y += 3, k++) {
      b.steel(p(10, y), p(10, y + 3)).steel(p(14, y), p(14, y + 3)).steel(p(10, y + 3), p(14, y + 3));
      if (k % 2 === 0) b.steel(p(10, y), p(14, y + 3));
      else b.steel(p(14, y), p(10, y + 3));
    }
    // Its jib: six metres out from the top of the front leg, as far as over the end of the span.
    b.steel(p(14, 14), p(17, 14), p(20, 14));
    // A king post on the front leg, braced from the top of the rear one. From its head a bar holds the middle of the
    // jib, up and down, and a cable holds its tip, which is only ever pulled down.
    b.steel(p(14, 14), p(14, 17)).steel(p(10, 14), p(14, 17)).steel(p(14, 17), p(17, 14));
    b.cable(p(14, 17), p(20, 14));
    // The winch, straight down from the tip of the jib to the end of the span.
    b.winch(at(20), 14, at(20), 2, 9.5);
  }
  return {
    id: 'le-goulet',
    world: 8,
    name: 'Le goulet',
    concept: 'Le treuil',
    lesson: 'treuil',
    brief:
      'Le goulet de l’avant-port : vingt mètres d’eau entre deux quais, et rien pour pousser d’en bas. Ni fosse, ni anneau sous la route, ni pylône resté debout. Ici la travée se lève d’un bloc, tirée d’en haut par des treuils : des câbles qui s’enroulent sur un tambour. Encore faut-il de quoi les porter. Sur chaque quai, les grues d’autrefois ont laissé deux massifs de maçonnerie, à six et dix mètres du bord, et un anneau plus loin : à toi d’y dresser ce qu’il faut, aussi haut qu’il le faut. Une péniche sortira d’abord, sous le pont fermé, pendant que le camion le traverse. Puis viendra le caboteur, haut de treize mètres et demi : pour lui, la travée doit monter de neuf mètres au moins, et rester là-haut le temps qu’il passe.',
    // The hill the road comes down from, the quay, the bed of the pass, the other quay, the headland the road climbs to.
    terrain: [outline([-200, 6], [-30, 6], [-10, 2], [-10, -80], [-200, -80]), quay(-10, 20, 2), bed(20, 40, -12), quay(40, 70, 2), outline([70, 2], [90, 6], [200, 6], [200, -80], [70, -80])],
    groundStyles: ['earth', 'masonry', 'earth', 'masonry', 'earth'],
    // (No course: from its first wheel-turn to its last, the road is the level top of the two quays. This site goes up, not along.)
    anchors,
    // The lorry crosses first, over the barge that is going out; the van comes back when the coaster is through.
    vehicles: [truck(-4, 64), { ...van(64, -4, 38.6), dir: -1 }],
    finish: 55.6,
    finishBack: 4.4,
    stages: [
      { time: 12.6, open: true },
      { time: 33, open: false },
    ],
    boats: [
      { type: 'barge', x: 30, time: 4.6 },
      { type: 'coaster', x: 30, time: 22.8 },
    ],
    movers: [{ x1: 20, x2: 40 }],
    axis: 30,
    bounds: { minX: -80, maxX: 160, minY: -50, maxY: 60 },
    view: viewBox(-8, 68, -9, 22),
    water: { level: -3, waveAmp: 0.07, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable', 'winch'],
    fittings: ['lock'],
    budget: 91000,
    expertBudget: 48000,
    hints: [
      'Un treuil ne sait que tirer, et seulement le long de son câble. Pour soulever la travée, il doit donc se trouver au-dessus d’elle, plus haut que l’endroit où elle doit monter : il te faut une tour sur chaque quai. Et tout ce que le treuil soulève redescend par sa tour : donne-lui deux montants, un sur chaque massif, et des triangles à chaque étage. Des barres mises bout à bout plieraient au premier joint.',
      'Du haut d’une tour dressée sur ses massifs, le câble part de biais : le bout de la travée est six mètres plus loin. Plus elle monte, plus il penche, plus le treuil force… et il cale avant d’arriver en haut. Deux remèdes. Monter la tour plus haut, pour que le câble penche moins : mais un treuil n’a que seize mètres de câble. Ou, comme une grue, avancer le tambour : une flèche en haut de la tour, jusqu’au-dessus du bout de la travée, tenue par un tirant. Le câble descend alors tout droit. N’oublie ni le verrou à chaque bout de la travée, ni la péniche : rien sous le tablier, le treillis se met au-dessus.',
      'Travée : tablier d’un quai à l’autre, triangles d’acier au-dessus, pointes à 2 m reliées par une membrure, un verrou à chaque bout. Sur chaque quai, en acier : un montant sur chaque massif, jusqu’à 12 m au-dessus du quai, par barres de 3 m ; une traverse tous les 3 m, et une diagonale dans chaque étage, en zigzag. En haut du montant le plus proche de l’eau : une flèche de deux barres de 3 m, à l’horizontale, jusqu’au-dessus du bout de la travée ; et un poinçon de 3 m, debout, étayé par une barre depuis le sommet de l’autre montant. Du haut du poinçon, une barre jusqu’au milieu de la flèche et un câble jusqu’à sa pointe. Treuil de la pointe de la flèche au bout de la travée, réglé pour enrouler 9,5 m.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'port',
  };
}

function laGrandePasse(): LevelDef {
  // Evening on the harbour, and the whole of it to cross: the canal the barges use, the great
  // channel, the pass of the marina, two islands between them, and the hill of the lighthouse
  // beyond. Four boats are under way, none of them as tall as the next, and the road is driven
  // both ways.
  const anchors = points(
    // The canal: its two edges, a ring in each wall.
    [0, 2],
    [0, -1],
    [16, 2],
    [16, -1],
    // The great channel: the edge and the ring of each pier.
    [24, 2],
    [24, -2],
    [44, 2],
    [44, -2],
    // The pass of the marina: on the island, the two edges of a pit and a ring in the wall; the edge of the far quay.
    [46, 2],
    [50, 2],
    [52, -2],
    [66, 2],
  );
  const b = new Blueprint(anchors);
  // Over the canal: a deck, its truss above it, and a leg from each wall. The middle is left to the barge.
  b.road(0, 2, 16, 2);
  for (let x = 0; x < 16; x += 2) b.steel([x, 2], [x + 1, 4], [x + 2, 2]);
  b.steel([1, 4], [3, 4], [5, 4], [7, 4], [9, 4], [11, 4], [13, 4], [15, 4]);
  b.steel([0, -1], [4, 2]).steel([16, -1], [12, 2]);
  // Over the great channel: two leaves of steel that meet in the middle, a piston under each, a lock between them.
  for (const at of [(x: number) => x, (x: number) => 68 - x]) {
    b.road(at(24), 2, at(34), 2);
    for (let x = 24; x < 34; x += 2) b.steel([at(x), 2], [at(x + 1), 4], [at(x + 2), 2]);
    b.steel([at(25), 4], [at(27), 4], [at(29), 4], [at(31), 4], [at(33), 4]);
    b.piston(at(24), -2, at(28), 2, 2.2);
  }
  b.lock(34, 2);
  // Over the pass: a bascule of steel, its tail over the pit of the island, a counterweight on it, a lock at each end.
  b.road(46, 2, 66, 2);
  for (let x = 46; x < 66; x += 2) b.steel([x, 2], [x + 1, 4], [x + 2, 2]);
  b.steel([47, 4], [49, 4], [51, 4], [53, 4], [55, 4], [57, 4], [59, 4], [61, 4], [63, 4], [65, 4]);
  b.piston(52, -2, 54, 2, 2.4).lock(46, 2).lock(66, 2).weight(48, 2, 6000);
  return {
    id: 'la-grande-passe',
    world: 8,
    name: 'La grande passe',
    concept: 'Tout le port, à l’heure',
    lesson: 'manoeuvre',
    brief:
      'Le soir tombe, et tout le port est à traverser : le canal des péniches, le grand chenal, la passe de plaisance, deux îles entre eux, puis la colline du phare. Quatre bateaux sont en route, et aucun n’a la hauteur du voisin : une péniche qui se contente de passer sous la route, un trois-mâts, un chalutier qui rentre, un voilier qui sort. Et l’on roule dans les deux sens. Tu as tout ce qu’il faut : le levier, le contrepoids, les deux volées… et l’heure de chacun, sur la frise.',
    terrain: [
      quay(-200, 0, 2),
      bed(0, 16, -8),
      quay(16, 24, 2),
      bed(24, 44, -13),
      // The second island: the pit of the bascule, the seat of its axis, and the top of the wall a metre under the road.
      outline([44, 2], [46, 2], [46, -2.6], [50, -2.6], [50, 2], [50.5, 2], [50.5, 1], [52, 1], [52, -80], [44, -80]),
      bed(52, 66, -9),
      outline([66, 2], [74, 2], [98, 7], [200, 7], [200, -80], [66, -80]),
    ],
    groundStyles: ['masonry', 'earth', 'masonry', 'earth', 'masonry', 'earth', 'masonry'],
    course: [
      [-60, 2],
      [0, 2],
      [66, 2],
      [74, 2],
      [98, 7],
      [150, 7],
    ],
    anchors,
    // A van one way and a car the other while everything is shut; the lorry last, when both bridges are down again.
    vehicles: [van(-6, 100), { ...car(80, -14), dir: -1 }, { ...truck(100, -4, 29.1), dir: -1 }],
    finish: 67.6,
    finishBack: -1.6,
    stages: [
      { time: 9.4, open: true, bridge: 0 },
      { time: 12.4, open: true, bridge: 1 },
      { time: 26.4, open: false, bridge: 1 },
      { time: 27.2, open: false, bridge: 0 },
    ],
    boats: [
      { type: 'barge', x: 8, time: 5 },
      { type: 'tallship', x: 34, time: 17.6 },
      { type: 'trawler', x: 57, time: 21.2 },
      { type: 'yacht', x: 63, time: 22, dir: -1 },
    ],
    movers: [
      { x1: 24, x2: 44 },
      { x1: 46, x2: 66 },
    ],
    bounds: { minX: -80, maxX: 160, minY: -50, maxY: 50 },
    view: viewBox(-14, 90, -10, 21),
    water: { level: -3, waveAmp: 0.07, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'piston'],
    fittings: ['weight', 'lock'],
    budget: 90000,
    expertBudget: 52000,
    hints: [
      'Trois ouvrages, trois leçons. Sur le canal, rien ne bouge : la péniche passe sous le tablier, pourvu que rien ne pende au milieu ; mets le treillis au-dessus, et appuie-toi sur les anneaux des murs. Sur le grand chenal, vingt mètres : trop pour une volée, alors deux, qui se rejoignent. Sur la passe, un seul anneau… mais l’île a sa fosse : une bascule et son contrepoids.',
      'Regarde la frise : chaque pont y a sa ligne, et doit être ouvert en grand avant l’arrivée de son bateau, refermé avant celle du camion. Touche-la : elle se déplie, avec l’heure de chaque chose. Une course plus courte va plus vite : ne lève pas plus haut qu’il ne faut, mais vérifie avec « Ouvert » que les voiles du trois-mâts passent. Dans la passe, deux bateaux se croisent : le chalutier rentre du côté de l’île, le voilier sort le long du quai.',
      'Canal : tablier d’un bord à l’autre, triangles d’acier au-dessus, pointes à 2 m reliées par une membrure, et une jambe d’acier de chaque anneau au joint du tablier situé à 4 m du bord. Grand chenal : deux volées d’acier de 10 m, triangles au-dessus et membrure ; un vérin de chaque anneau au joint situé à 4 m de l’axe, course de 2,2 m ; un verrou au milieu. Passe : tablier du bord de la fosse jusqu’au quai, triangles d’acier au-dessus et membrure ; vérin de l’anneau au joint situé à 4 m de l’axe, course de 2,4 m ; un verrou à chaque bout ; contrepoids de 6 t sur le joint au-dessus du milieu de la fosse.',
    ],
    solution: b.build(),
    ...sky.clear(),
    theme: 'portdusk',
  };
}

/** The levels of this world, in the order the player meets them. */
export const PORT_LEVELS: LevelDef[] = [lePontLevis(), leContrepoids(), lesDeuxVolees(), lePontLevant(), leGoulet(), laGrandePasse()];
