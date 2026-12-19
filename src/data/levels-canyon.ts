import { Blueprint } from '../sim/design';
import { bounds, car, truck, van } from './level-kit';
import { ground, mesa, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 2. Le canyon ─────────────────────────────

function poidsLourd(): LevelDef {
  const anchors = points([0, 0], [12, 0], [0, -3], [12, -3]);
  const b = new Blueprint(anchors).road(0, 0, 12, 0).steel([0, 0], [1, -2], [2, 0]).steel([10, 0], [11, -2], [12, 0]);
  for (let x = 2; x < 10; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.steel([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2]);
  return {
    id: 'poids-lourd',
    world: 2,
    name: 'Poids lourd',
    concept: 'Choisir ses matériaux',
    brief:
      'Un camion de 9,6 tonnes. Le bois seul n’y résistera pas : voici l’acier, cinq fois plus solide… et trois fois plus cher. Le budget ne permet pas d’en mettre partout : réserve-le aux barres qui forcent le plus.',
    terrain: [ground([0, 0], [0, -4], [1, -14], [11, -14], [12, -4], [12, 0])],
    anchors,
    vehicles: [truck(-7, 19)],
    bounds,
    view: viewBox(-9, 21, -5, 4),
    axis: 6,
    materials: ['road', 'wood', 'steel'],
    budget: 11500,
    expertBudget: 8600,
    hints: [
      'Commence par un treillis tout en bois et teste-le : les barres qui cassent, ou qui virent à l’orange et au rouge, sont celles qu’il faut passer en acier.',
      'Dans un treillis posé sur deux appuis, la membrure du bas est la plus tendue, et les diagonales proches des rives sont les plus chargées.',
      'Des V sous chaque tronçon, pointes à 2 m sous la route. En acier : la membrure du bas et les deux V des extrémités. En bois : les autres V.',
    ],
    solution: b.build(),
    lesson: 'materiaux',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function leVieuxPont(): LevelDef {
  const anchors = points([0, 0], [12, 0], [0, -3], [12, -3]);
  // The bridge that is there already: a deck on wooden V's, their points joined by a wooden chord.
  const old = new Blueprint(anchors).road(0, 0, 12, 0);
  for (let x = 0; x < 12; x += 2) old.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  old.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2]);
  return {
    id: 'le-vieux-pont',
    world: 2,
    name: 'Le vieux pont',
    concept: 'Lire les charges',
    brief:
      'Ce pont de bois a vu passer des charrettes pendant cent ans. Il est classé : défense d’en retirer la moindre pièce. Mais c’est le camion de 9,6 tonnes qui doit le franchir. Teste-le tel quel, regarde quelles pièces virent au rouge, puis ajoute juste ce qu’il faut.',
    terrain: [ground([0, 0], [0, -4], [1, -14], [11, -14], [12, -4], [12, 0])],
    anchors,
    vehicles: [truck(-7, 19)],
    bounds,
    view: viewBox(-9, 21, -5, 4),
    axis: 6,
    preset: old.build().members,
    materials: ['wood', 'steel'],
    budget: 2400,
    expertBudget: 1100,
    hints: [
      'Teste le pont sans rien y ajouter. La première pièce à céder est au milieu, tout en bas : elle est tirée comme la corde d’un arc. Plus un treillis est long entre ses appuis, plus sa membrure basse est tendue.',
      'Cette pièce, tu ne peux pas la remplacer. Mais tu peux la soulager en donnant au treillis de nouveaux appuis : les parois portent deux ancrages qui ne servent à rien. Une jambe de force partie de chacun d’eux coupe la portée en deux… pourvu qu’elle ne flambe pas.',
      'Deux jambes de force en acier : de chaque ancrage de paroi vers le deuxième joint de la membrure basse, à 3 m de la rive et 2 m sous la route.',
    ],
    solution: new Blueprint(anchors).steel([0, -3], [3, -2]).steel([12, -3], [9, -2]).build(),
    lesson: 'diagnostic',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function lesFalaises(): LevelDef {
  const anchors = points([0, 0], [14, 0], [-1, 5], [15, 5]);
  return {
    id: 'les-falaises',
    world: 2,
    name: 'Les falaises',
    concept: 'Les câbles',
    brief:
      'Le canyon est sans fond, mais deux ancrages sont scellés en haut des falaises. Voici le câble : léger, solide, et il peut être très long. Mais il ne sait que tirer. Suspends le tablier par le dessus !',
    terrain: [ground([0, 0], [0.5, -8], [0, -34], [14, -34], [13.5, -8], [14, 0])],
    backdrop: [mesa('left', 0), mesa('right', 14)],
    anchors,
    vehicles: [car(-5, 26), van(-13, 19)],
    bounds,
    view: viewBox(-7, 21, -3, 7),
    axis: 7,
    materials: ['road', 'wood', 'cable'],
    budget: 9600,
    expertBudget: 8850,
    hints: [
      'Un câble tendu entre un ancrage haut et un joint du tablier retient ce joint. Un tel câble s’appelle un hauban.',
      'La camionnette exige que chaque joint du tablier soit tenu. Il y a six joints libres : trois pour chaque falaise.',
      'Depuis chaque ancrage haut, tire trois haubans vers les trois joints du tablier les plus proches.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 14, 0).cable([-1, 5], [2, 0]).cable([-1, 5], [4, 0]).cable([-1, 5], [6, 0]).mirror(7).build(),
    lesson: 'cables',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function leMat(): LevelDef {
  const anchors = points([0, 0], [20, 0], [10, -3]);
  const b = new Blueprint(anchors).road(0, 0, 20, 0).steel([10, -3], [10, 0], [10, 3], [10, 6]);
  b.cable([10, 6], [0, 0]).cable([10, 6], [2, 0]).cable([10, 6], [4, 0]).cable([10, 6], [6, 0]).cable([10, 3], [8, 0]).cable([10, 3], [6, 0]).mirror(10);
  return {
    id: 'le-mat',
    world: 2,
    name: 'Le mât',
    concept: 'Le pont à haubans',
    brief:
      'Vingt mètres, et pour seul appui une aiguille rocheuse au milieu. Dresse un mât d’acier dessus et suspends le tablier à des haubans, de part et d’autre. Un mât ne tient debout que s’il est retenu des deux côtés.',
    terrain: [ground([0, 0], [0.5, -7], [0, -34], [8, -34], [9, -3], [11, -3], [12, -34], [20, -34], [19.5, -7], [20, 0])],
    anchors,
    vehicles: [car(-5, 32), van(-13, 25)],
    bounds,
    view: viewBox(-7, 27, -4, 8),
    axis: 10,
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 21500,
    expertBudget: 19000,
    hints: [
      'Monte le mât par tronçons d’acier de 3 m : jusqu’au tablier, puis 3 m et 6 m au-dessus. Chaque joint du mât doit être tenu par des câbles des deux côtés.',
      'Quand un véhicule charge un côté, les haubans tirent le sommet du mât vers lui. Deux longs haubans de retenue, du sommet jusqu’aux rives, l’en empêchent.',
      'Du sommet : un hauban vers chaque rive et vers les joints à 2, 4 et 6 m de chaque rive. Du milieu du mât : un hauban vers les deux joints les plus proches, de chaque côté.',
    ],
    solution: b.build(),
    lesson: 'composition',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function lePontSuspendu(): LevelDef {
  const anchors = points([0, 0], [24, 0], [-1, 5], [25, 5]);
  const cable: [number, number][] = [
    [2, 3],
    [4, 3],
    [6, 2],
    [8, 1],
    [10, 1],
    [12, 1],
  ];
  const b = new Blueprint(anchors).road(0, 0, 24, 0).cable([-1, 5], ...cable);
  for (const [x, y] of cable) b.cable([x, y], [x, 0]);
  for (let x = 0; x < 12; x += 2) b.wood([x, 0], [x + 1, -1], [x + 2, 0]);
  b.wood([1, -1], [3, -1], [5, -1], [7, -1], [9, -1], [11, -1], [13, -1]);
  b.mirror(12);
  return {
    id: 'le-pont-suspendu',
    world: 2,
    name: 'Le pont suspendu',
    concept: 'Le câble porteur',
    brief:
      'Vingt-quatre mètres, et rien au milieu : ni piton, ni îlot. Tends un grand câble d’une falaise à l’autre et suspends-y le tablier. Attention : un câble est souple, il change de forme sous chaque roue.',
    terrain: [ground([0, 0], [0.5, -8], [0, -34], [24, -34], [23.5, -8], [24, 0])],
    backdrop: [mesa('left', 0), mesa('right', 24)],
    anchors,
    vehicles: [car(-5, 36), van(-13, 29)],
    bounds,
    view: viewBox(-7, 31, -4, 7),
    axis: 12,
    materials: ['road', 'wood', 'cable'],
    budget: 18500,
    expertBudget: 16000,
    hints: [
      'Tire un câble porteur d’un ancrage haut à l’autre, par tronçons de 2 m, en le laissant pendre jusqu’à 1 m du tablier au milieu. Relie chacun de ses joints au tablier par un câble vertical : ce sont les suspentes.',
      'Teste : sous la voiture, le câble se creuse d’un côté et se relève de l’autre, et le tablier se tord jusqu’à casser. Il lui manque une poutre de rigidité : un petit treillis, qui répartit le poids de chaque roue sur plusieurs suspentes.',
      'Le câble porteur passe à 3, 3, 2, 1, 1 et 1 m au-dessus du tablier, tous les 2 m en allant de chaque falaise vers le milieu, avec une suspente verticale sous chaque joint. Sous le tablier, un treillis en bois de 1 m de haut : un V sous chaque tronçon, pointes reliées par une membrure.',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Le câble porteur change de forme sous chaque roue, et le tablier se tord avec lui. Une poutre de rigidité, c’est-à-dire un petit treillis tout le long du tablier, répartirait ce poids sur plusieurs suspentes.',
    },
    lesson: 'suspendu',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function lArche(): LevelDef {
  const anchors = points([0, 0], [16, 0], [0, -4], [16, -4]);
  const b = new Blueprint(anchors)
    .road(0, 0, 16, 0)
    .steel([0, -4], [2, -2], [4, -1])
    .wood([4, -1], [6, 0])
    .wood([2, -2], [2, 0])
    .wood([4, -1], [4, 0])
    .wood([0, 0], [2, -2])
    .wood([2, 0], [4, -1])
    .mirror(8);
  b.wood([6, 0], [8, -1], [10, 0]).wood([8, -1], [8, 0]);
  return {
    id: 'l-arche',
    world: 2,
    name: 'L’arche',
    concept: 'L’arc',
    brief:
      'Seize mètres, et des ancrages solides au pied des falaises. C’est le terrain rêvé pour un arc : une courbe qui s’appuie sur ses deux pieds et renvoie tout le poids vers la roche, en compression.',
    terrain: [ground([0, 0], [0, -5], [1.5, -15], [14.5, -15], [16, -5], [16, 0])],
    anchors,
    vehicles: [van(-6, 29), car(-15, 22)],
    bounds,
    view: viewBox(-8, 24, -6, 4),
    axis: 8,
    materials: ['road', 'wood', 'steel'],
    budget: 10500,
    expertBudget: 8300,
    hints: [
      'Trace une courbe de barres qui monte des ancrages bas jusqu’au tablier. Les barres du pied de l’arc sont les plus comprimées : fais-les en acier.',
      'Un arc de barres articulées se déforme quand la charge se déplace. Relie-le au tablier par des montants et des diagonales, pour former des triangles.',
      'De chaque ancrage bas, deux barres d’acier qui montent (2 m plus loin et 2 m plus haut, puis 2 m plus loin et 1 m plus haut), puis une barre de bois jusqu’au tablier. Des montants et des diagonales en bois entre l’arc et le tablier, et un V sous le milieu.',
    ],
    solution: b.build(),
    lesson: 'arc',
    ...sky.clear(),
    theme: 'canyon',
  };
}

function lePorteAFaux(): LevelDef {
  const anchors = points([0, 0], [0, -3], [-1, 5]);
  return {
    id: 'le-porte-a-faux',
    world: 2,
    name: 'Le porte-à-faux',
    concept: 'Moment et bras de levier',
    brief:
      'La rive droite est en roche friable : impossible d’y sceller quoi que ce soit. Tout le pont doit tenir depuis la gauche, comme un plongeoir. Son extrémité s’arrêtera juste avant l’autre rive.',
    terrain: [ground([0, 0], [0, -4], [0.6, -9], [0, -34], [10.3, -34], [10.8, -7], [10.3, 0])],
    backdrop: [mesa('left', 0)],
    anchors,
    vehicles: [car(-5, 23), van(-13, 16)],
    bounds,
    view: viewBox(-7, 17, -4, 7),
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 8800,
    expertBudget: 7800,
    hints: [
      'Un tablier tenu d’un seul côté pivote autour de son ancrage. Il faut le retenir par le haut avec des haubans, ou le soutenir par le bas avec des jambes de force.',
      'Plus le véhicule est loin de la falaise, plus il fait levier. Le hauban du bout est le plus important : accroche-le le plus haut possible.',
      'Depuis l’ancrage haut, un hauban vers les joints du tablier à 4, 6, 8 et 10 m. Pour le premier joint, une jambe de force en bois depuis l’ancrage bas.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 10, 0).cable([-1, 5], [4, 0]).cable([-1, 5], [6, 0]).cable([-1, 5], [8, 0]).cable([-1, 5], [10, 0]).wood([0, -3], [2, 0]).build(),
    lesson: 'porte-a-faux',
    ...sky.clear(),
    theme: 'canyon',
  };
}


function laTraverseeDuCanyon(): LevelDef {
  const anchors = points(
    // Down from the plateau, over a rock.
    [0, 0],
    [16, -4],
    [0, -3],
    [16, -7],
    [8, -5],
    // The bottom of the canyon, on two needles.
    [24, -6],
    [48, -6],
    [24, -9],
    [48, -9],
    [32, -9],
    [40, -9],
    // Up again, over a rock.
    [60, -4],
    [76, 0],
    [60, -7],
    [76, -3],
    [68, -5],
    // The last gap, under two cliffs.
    [84, 2],
    [100, 2],
    [83, 7],
    [101, 7],
    [84, -1],
    [100, -1],
  );
  const b = new Blueprint(anchors);
  // Steel in the V's that stand next to a support, wood in the others.
  const bySupports = (k: number, n: number): 'steel' | 'wood' => (k === 0 || k === n - 1 || k % 4 === 3 || k % 4 === 0 ? 'steel' : 'wood');
  deckOnTruss(b, 0, 0, 16, -4, { web: bySupports, chord: 'wood' });
  const down = (k: number) => trussPoint(0, 0, 16, -4, k);
  b.steel([0, -3], down(0)).steel([8, -5], down(3)).steel([8, -5], down(4)).steel(down(7), [16, -7]);
  deckOnTruss(b, 24, -6, 48, -6, { web: bySupports, chord: 'wood' });
  const floor = (k: number) => trussPoint(24, -6, 48, -6, k);
  b.steel([24, -9], floor(0)).steel([32, -9], floor(3)).steel([32, -9], floor(4)).steel([40, -9], floor(7)).steel([40, -9], floor(8)).steel(floor(11), [48, -9]);
  deckOnTruss(b, 60, -4, 76, 0, { web: bySupports, chord: 'wood' });
  const up = (k: number) => trussPoint(60, -4, 76, 0, k);
  b.steel([60, -7], up(0)).steel([68, -5], up(3)).steel([68, -5], up(4)).steel(up(7), [76, -3]);
  b.road(84, 2, 100, 2);
  for (const x of [86, 88, 90, 92]) b.cable([83, 7], [x, 2]);
  for (const x of [92, 94, 96, 98]) b.cable([101, 7], [x, 2]);
  const raised = (poly: { x: number; y: number }[]) => poly.map((p) => ({ x: p.x, y: p.y + 2 }));
  return {
    id: 'la-traversee-du-canyon',
    world: 2,
    name: 'La traversée du canyon',
    concept: 'Descendre dans le canyon, et en ressortir',
    brief:
      'Cent mètres de piste. Elle quitte le plateau, descend de six mètres dans le canyon par une rampe, en franchit le fond sur deux aiguilles de roche, puis remonte de huit mètres par une autre rampe et une dernière travée, sous deux falaises. Quatre brèches, un camion de 9,6 tonnes et une camionnette. L’acier est cher : garde-le pour les pièces qui touchent un appui.',
    terrain: [
      ground(
        [0, 0],
        [0, -5],
        [0.6, -12],
        [0, -40],
        [6, -40],
        [7.4, -14],
        [7.6, -5],
        [8.4, -5],
        [8.6, -14],
        [10, -40],
        [16, -40],
        [15.4, -14],
        [16, -9],
        [16, -4],
        [24, -6],
        [24, -11],
        [23.4, -16],
        [24, -40],
        [30, -40],
        [31.4, -18],
        [31.6, -9],
        [32.4, -9],
        [32.6, -18],
        [34, -40],
        [38, -40],
        [39.4, -18],
        [39.6, -9],
        [40.4, -9],
        [40.6, -18],
        [42, -40],
        [48, -40],
        [48.6, -16],
        [48, -11],
        [48, -6],
        [52, -6],
        [60, -4],
        [60, -9],
        [59.4, -15],
        [60, -40],
        [66, -40],
        [67.4, -15],
        [67.6, -5],
        [68.4, -5],
        [68.6, -15],
        [70, -40],
        [76, -40],
        [76.6, -13],
        [76, -5],
        [76, 0],
        [84, 2],
        [84, -3],
        [83.4, -12],
        [84, -40],
        [100, -40],
        [100.6, -12],
        [100, -3],
        [100, 2],
      ),
    ],
    backdrop: [raised(mesa('left', 84)), raised(mesa('right', 100))],
    course: [
      [-60, 0],
      [0, 0],
      [16, -4],
      [24, -6],
      [48, -6],
      [52, -6],
      [60, -4],
      [76, 0],
      [84, 2],
      [100, 2],
      [170, 2],
    ],
    anchors,
    vehicles: [truck(-7, 119), van(-17, 110)],
    bounds: { minX: -80, maxX: 190, minY: -60, maxY: 50 },
    view: viewBox(-10, 110, -12, 12),
    axis: 92,
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 66500,
    expertBudget: 47000,
    hints: [
      'Trace les quatre tabliers d’ancrage en ancrage, même en pente, et teste : le camion s’arrête à la première brèche qui cède. Traite-les une par une.',
      'Les trois premières brèches ont des rochers : un treillis sous le tablier, posé sur les parois et sur chaque rocher par des jambes d’acier. La dernière n’en a pas, mais deux falaises la dominent : un câble de chaque falaise vers chaque joint du tablier à sa portée.',
      'Sous les trois premiers tabliers : des V dont les pointes restent 2 m environ sous la route, une membrure de bois de pointe en pointe, une jambe d’acier de chaque ancrage (parois, rochers) vers les pointes voisines. En acier, les V qui touchent un appui ; en bois, les autres. En haut : quatre câbles par falaise, un par joint, jusqu’au milieu.',
    ],
    solution: b.build(),
    lesson: 'materiaux',
    ...sky.clear(),
    theme: 'canyon',
  };
}

/** The levels of this world, in the order the player meets them. */
export const CANYON_LEVELS = [poidsLourd, leVieuxPont, lesFalaises, leMat, lePontSuspendu, lArche, lePorteAFaux, laTraverseeDuCanyon];
