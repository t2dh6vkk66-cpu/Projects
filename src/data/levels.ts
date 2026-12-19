import { Blueprint } from '../sim/design';
import { bounds, bus, car, scooter, truck, van } from './level-kit';
import { deckOnTruss, trussPoint } from './trusses';
import { ground, mesa, points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { CITY_LEVELS } from './levels-city';
import { FORTRESS, FORTRESS_LEVELS } from './levels-fortress';
import { sky } from './weather';

export const WORLDS: WorldDef[] = [
  { id: 1, name: 'La vallée', subtitle: 'Les bases : appuis, flexion, triangles', theme: 'meadow' },
  { id: 2, name: 'Le canyon', subtitle: 'Acier, câbles et grandes portées', theme: 'canyon' },
  { id: 3, name: 'Le fleuve', subtitle: 'Flotter, enjamber, laisser passer', theme: 'river' },
  { id: 4, name: 'Les sommets', subtitle: 'Tenir face au vent', theme: 'peaks' },
  { id: 5, name: 'La ville', subtitle: 'Grands ouvrages : quais, viaducs, métro', theme: 'city' },
  FORTRESS,
  { id: 7, name: 'Défis d’ingénieur', subtitle: 'Tout ce que tu sais, et un peu plus', theme: 'dusk' },
];


// ───────────────────────────── 1. La vallée ─────────────────────────────

function premiersPas(): LevelDef {
  const anchors = points([0, 0], [4, 0]);
  return {
    id: 'premiers-pas',
    world: 1,
    name: 'Premiers pas',
    concept: 'Charges et appuis',
    brief:
      'Une voiture veut traverser ce petit ravin. Relie les deux ancrages avec un tablier : pose le doigt sur l’ancrage de gauche et glisse jusqu’à celui de droite. Puis appuie sur Tester.',
    terrain: [ground([0, 0], [0.5, -2], [1, -5], [3, -5], [3.5, -2], [4, 0])],
    anchors,
    vehicles: [car(-5, 9)],
    bounds,
    view: viewBox(-8, 12, -4, 4),
    axis: 2,
    materials: ['road'],
    budget: 1000,
    expertBudget: 800,
    hints: [
      'Le tablier, c’est la route du pont. Il se pose par tronçons de 2 m entre deux points de la grille.',
      'Glisse d’un ancrage à l’autre : les tronçons se placent tout seuls.',
      'Sur 4 m, le tablier tient sans aide. Regarde-le fléchir et changer de couleur quand la voiture passe : plus une pièce est chargée, plus elle tire vers le rouge.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 4, 0).build(),
    lesson: 'forces',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function laPile(): LevelDef {
  const anchors = points([0, 0], [8, 0], [4, -3]);
  return {
    id: 'la-pile',
    world: 1,
    name: 'La pile',
    concept: 'Portée et flexion',
    brief:
      'Ce ravin fait 8 m. Essaie d’abord le tablier seul : il plie, puis casse. C’est la flexion. Le rocher du milieu porte un ancrage : dresse dessus une pile en bois pour soutenir le tablier.',
    terrain: [ground([0, 0], [0.5, -4], [1, -8], [3, -8], [3.5, -3], [4.5, -3], [5, -8], [7, -8], [7.5, -4], [8, 0])],
    anchors,
    vehicles: [car(-5, 13)],
    bounds,
    view: viewBox(-7, 15, -5, 4),
    axis: 4,
    materials: ['road', 'wood'],
    budget: 2400,
    expertBudget: 1900,
    hints: [
      'Plus la portée est grande, plus le tablier fléchit. Au-delà de 4 m sans soutien, il casse sous la voiture.',
      'Une pile coupe la portée en deux : deux travées de 4 m au lieu d’une de 8 m.',
      'Pose le tablier de rive à rive, puis une barre de bois verticale, de l’ancrage du rocher jusqu’au milieu du tablier.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 8, 0).wood([4, -3], [4, 0]).build(),
    lesson: 'flexion',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function leTriangle(): LevelDef {
  const anchors = points([0, 0], [8, 0], [0, -3], [8, -3]);
  return {
    id: 'le-triangle',
    world: 1,
    name: 'Le triangle',
    concept: 'Triangulation',
    brief:
      'Plus de rocher au milieu ! Mais les parois portent des ancrages, 3 m sous la route. Avec des barres en diagonale, forme des triangles : c’est la seule figure qui ne se déforme pas.',
    terrain: [ground([0, 0], [0, -4], [1, -10], [7, -10], [8, -4], [8, 0])],
    anchors,
    vehicles: [car(-5, 13)],
    bounds,
    view: viewBox(-7, 15, -5, 4),
    axis: 4,
    materials: ['road', 'wood'],
    budget: 2900,
    expertBudget: 2350,
    hints: [
      'Une barre en diagonale entre un ancrage bas et le tablier forme un triangle avec la paroi : plus rien ne peut bouger.',
      'Il suffit de soutenir le tablier à 2 m de chaque rive : la travée centrale ne fait plus que 4 m.',
      'Tablier de rive à rive, puis deux jambes de force en bois : de l’ancrage bas gauche vers le premier joint du tablier, et de l’ancrage bas droit vers le dernier.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 8, 0).wood([0, -3], [2, 0]).wood([8, -3], [6, 0]).build(),
    lesson: 'triangle',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function parDessus(): LevelDef {
  const anchors = points([0, 0], [8, 0]);
  return {
    id: 'par-dessus',
    world: 1,
    name: 'Par-dessus',
    concept: 'Le treillis',
    brief:
      'Aucun ancrage dans les parois, et le fond est bien trop loin. Construis la charpente au-dessus du tablier : un treillis de triangles qui le porte comme une anse porte un panier.',
    terrain: [ground([0, 0], [0.5, -6], [0, -14], [8, -14], [7.5, -6], [8, 0])],
    anchors,
    vehicles: [car(-5, 13)],
    bounds,
    view: viewBox(-7, 15, -3, 5),
    axis: 4,
    materials: ['road', 'wood'],
    budget: 3800,
    expertBudget: 3150,
    hints: [
      'Monte deux barres obliques depuis les rives et relie-les en haut par des barres horizontales : tu obtiens une arche de bois.',
      'Suspends le tablier à cette arche par des barres verticales, puis ajoute des diagonales pour fermer les triangles.',
      'Deux obliques des rives vers 2 m de haut, reliées par deux barres horizontales. Trois montants verticaux vers les joints du tablier, et deux diagonales qui descendent vers son milieu.',
    ],
    solution: new Blueprint(anchors)
      .road(0, 0, 8, 0)
      .wood([0, 0], [2, 2], [4, 2], [6, 2], [8, 0])
      .wood([2, 0], [2, 2])
      .wood([4, 0], [4, 2])
      .wood([6, 0], [6, 2])
      .wood([2, 2], [4, 0], [6, 2])
      .build(),
    lesson: 'treillis',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function laCamionnette(): LevelDef {
  const anchors = points([0, 0], [10, 0], [0, -3], [10, -3]);
  const b = new Blueprint(anchors).road(0, 0, 10, 0);
  for (let x = 0; x < 10; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2]);
  return {
    id: 'la-camionnette',
    world: 1,
    name: 'La camionnette',
    concept: 'Traction et compression',
    brief:
      'Une camionnette de 2,8 tonnes : deux fois et demie la voiture. Cette fois, chaque joint du tablier doit être soutenu. Pendant le test, touche le bouton Efforts : les barres étirées passent au bleu, les barres écrasées au rouge.',
    terrain: [ground([0, 0], [0, -4], [1.5, -12], [8.5, -12], [10, -4], [10, 0])],
    anchors,
    vehicles: [van(-6, 16)],
    bounds,
    view: viewBox(-8, 18, -5, 4),
    axis: 5,
    materials: ['road', 'wood'],
    budget: 6000,
    expertBudget: 4700,
    hints: [
      'Sous la camionnette, le tablier ne tient plus sur 4 m : il lui faut un appui tous les 2 m.',
      'Construis un treillis sous le tablier : des V de bois accrochés à ses joints, et une barre horizontale qui relie les pointes des V.',
      'Un V sous chaque tronçon du tablier, pointe à 2 m sous la route. Puis une membrure horizontale de pointe en pointe.',
    ],
    solution: b.build(),
    lesson: 'traction-compression',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function leRavin(): LevelDef {
  const anchors = points([0, 0], [12, 0], [0, -3], [12, -3], [4, -6], [8, -6]);
  return {
    id: 'le-ravin',
    world: 1,
    name: 'Le ravin',
    concept: 'Le flambement',
    brief:
      'Douze mètres à franchir, et deux véhicules. Un socle rocheux au fond du ravin offre deux ancrages : de quoi dresser une pile. Attention : une longue barre comprimée plie d’un coup. C’est le flambement.',
    terrain: [ground([0, 0], [0, -3], [1, -8], [3, -8], [4, -6], [8, -6], [9, -8], [11, -8], [12, -3], [12, 0])],
    anchors,
    vehicles: [car(-5, 24), van(-13, 17)],
    bounds,
    view: viewBox(-7, 19, -7, 4),
    axis: 6,
    materials: ['road', 'wood'],
    budget: 6600,
    expertBudget: 5000,
    hints: [
      'Une barre de bois de 4 m ne supporte qu’un quart de ce que supporte une barre de 2 m. Préfère plusieurs barres courtes, tenues par des triangles.',
      'Depuis les deux ancrages du socle, monte deux barres qui se rejoignent en pointe : ce chevalet ne peut pas basculer. De sa pointe, repars en éventail vers le tablier.',
      'Chevalet : des deux ancrages du socle vers un point situé 3 m au-dessus, au milieu. De ce point, trois barres vers le tablier (à 4, 6 et 8 m). Enfin une jambe de force depuis chaque ancrage de paroi.',
    ],
    solution: new Blueprint(anchors)
      .road(0, 0, 12, 0)
      .wood([4, -6], [6, -3], [8, -6])
      .wood([6, -3], [6, 0])
      .wood([6, -3], [4, 0])
      .wood([6, -3], [8, 0])
      .wood([0, -3], [2, 0])
      .wood([12, -3], [10, 0])
      .build(),
    lesson: 'flambement',
    ...sky.cloudy(),
    theme: 'meadow',
  };
}

// ───────────────────────────── 2. Le canyon ─────────────────────────────

function laRouteDesCollines(): LevelDef {
  const anchors = points(
    // Up the first hill.
    [0, 0],
    [12, 2],
    [0, -3],
    [12, -1],
    [6, -2],
    // Down into the valley.
    [24, 2],
    [38, -1],
    [24, -1],
    [38, -4],
    [31, -3],
    // And up the other side.
    [46, -1],
    [58, 1],
    [46, -4],
    [58, -2],
    [52, -3],
  );
  const b = new Blueprint(anchors);
  const wood = { web: () => 'wood' as const, chord: 'wood' as const };
  deckOnTruss(b, 0, 0, 12, 2, wood);
  const first = (k: number) => trussPoint(0, 0, 12, 2, k);
  b.wood([0, -3], first(0)).wood([6, -2], first(2)).wood([6, -2], first(3)).wood(first(5), [12, -1]);
  deckOnTruss(b, 24, 2, 38, -1, wood);
  const second = (k: number) => trussPoint(24, 2, 38, -1, k);
  b.wood([24, -1], second(0)).wood([31, -3], second(2)).wood([31, -3], second(3)).wood([31, -3], second(4)).wood(second(6), [38, -4]);
  deckOnTruss(b, 46, -1, 58, 1, wood);
  const third = (k: number) => trussPoint(46, -1, 58, 1, k);
  b.wood([46, -4], third(0)).wood([52, -3], third(2)).wood([52, -3], third(3)).wood(third(5), [58, -2]);
  return {
    id: 'la-route-des-collines',
    world: 1,
    name: 'La route des collines',
    concept: 'Trois ponts à la suite',
    brief:
      'Fini les petits ravins : voici une vraie route. Cinquante-huit mètres à travers les collines, qui montent, redescendent dans un vallon et remontent en face. Trois brèches, trois ponts de bois, et un rocher au milieu de chacune pour s’appuyer. Un tablier se trace d’un seul trait d’un ancrage à l’autre, même en pente. Zoome sur une brèche, construis, teste, puis passe à la suivante.',
    terrain: [
      ground(
        [0, 0],
        [0, -5],
        [0.5, -9],
        [0, -20],
        [4.4, -20],
        [5.4, -8],
        [5.6, -2],
        [6.4, -2],
        [6.6, -8],
        [7.6, -20],
        [12, -20],
        [11.5, -8],
        [12, -3],
        [12, 2],
        [18, 3],
        [24, 2],
        [24, -3],
        [24.5, -9],
        [24, -20],
        [29.4, -20],
        [30.4, -9],
        [30.6, -3],
        [31.4, -3],
        [31.6, -9],
        [32.6, -20],
        [38, -20],
        [37.5, -10],
        [38, -6],
        [38, -1],
        [46, -1],
        [46, -6],
        [46.5, -10],
        [46, -20],
        [50.4, -20],
        [51.4, -9],
        [51.6, -3],
        [52.4, -3],
        [52.6, -9],
        [53.6, -20],
        [58, -20],
        [57.5, -9],
        [58, -4],
        [58, 1],
      ),
    ],
    course: [
      [-60, 0],
      [0, 0],
      [12, 2],
      [18, 3],
      [24, 2],
      [38, -1],
      [46, -1],
      [58, 1],
      [130, 1],
    ],
    anchors,
    vehicles: [car(-5, 74), van(-14, 66)],
    bounds: { minX: -80, maxX: 150, minY: -40, maxY: 40 },
    view: viewBox(-8, 66, -7, 9),
    axis: 29,
    materials: ['road', 'wood'],
    budget: 25500,
    expertBudget: 20500,
    hints: [
      'Trace les trois tabliers, puis teste : la voiture s’arrête à la première brèche qui cède. Tout ce que tu as appris sert ici : les piles, les triangles, le treillis.',
      'Sous chaque tablier, un treillis : des V dont les pointes pendent à 2 m sous la route, reliées par une membrure. Puis des barres depuis les ancrages des parois et du rocher vers les pointes voisines : ce sont elles qui posent le treillis sur ses appuis.',
      'Pour chaque brèche : un V de bois sous chaque tronçon de tablier, pointe à 2 m environ sous la route ; une membrure de pointe en pointe ; une barre de l’ancrage bas de chaque paroi à la pointe la plus proche ; et, depuis le rocher, une barre vers chacune des pointes qui l’entourent.',
    ],
    solution: b.build(),
    lesson: 'treillis',
    ...sky.clear(),
    theme: 'meadow',
  };
}

// ───────────────────────────── 2 ─────────────────────────────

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

// ───────────────────────────── 3. Le fleuve ─────────────────────────────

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

// ───────────────────────────── 3 ─────────────────────────────

function archimede(): LevelDef {
  const anchors = points([0, 0], [16, 0]);
  return {
    id: 'archimede',
    world: 3,
    name: 'Archimède',
    concept: 'La poussée d’Archimède',
    brief:
      'Seize mètres d’eau calme, et pas un ancrage en vue. Voici les flotteurs : touche un joint du tablier pour y accrocher un gros bidon étanche. L’eau le pousse vers le haut, d’autant plus fort qu’il s’enfonce.',
    terrain: [ground([0, 0], [0, -2], [2, -6], [14, -6], [16, -2], [16, 0])],
    anchors,
    vehicles: [car(-5, 21)],
    bounds,
    view: viewBox(-7, 23, -5, 4),
    axis: 8,
    water: { level: -1.8 },
    materials: ['road'],
    floats: true,
    budget: 6200,
    expertBudget: 4700,
    hints: [
      'Choisis Flotteur dans la palette, puis touche un joint du tablier. Le flotteur pend juste dessous, à fleur d’eau.',
      'Un flotteur porte le tablier comme le ferait une pile. Sous une voiture, le tablier franchit 4 m entre deux appuis.',
      'Tablier de rive à rive, puis quatre flotteurs : à 2, 6, 10 et 14 m de la rive gauche.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 16, 0).float(2, 0).float(6, 0).float(10, 0).float(14, 0).build(),
    lesson: 'archimede',
    ...sky.clear(),
    theme: 'river',
  };
}

function laHoule(): LevelDef {
  const anchors = points([0, 0], [20, 0]);
  const b = new Blueprint(anchors).road(0, 0, 20, 0);
  for (let x = 4; x <= 16; x += 4) b.float(x, 0);
  for (let x = 0; x < 20; x += 2) b.wood([x, 0], [x + 1, 1], [x + 2, 0]);
  b.wood([1, 1], [3, 1], [5, 1], [7, 1], [9, 1], [11, 1], [13, 1], [15, 1], [17, 1], [19, 1]);
  return {
    id: 'la-houle',
    world: 3,
    name: 'La houle',
    concept: 'Raidir un pont flottant',
    brief:
      'Le lac est agité, et c’est une camionnette qui doit passer. Chaque flotteur monte et descend avec les vagues, puis s’enfonce sous la charge : un tablier seul se tordrait. Il lui faut une poutre qui le raidisse.',
    terrain: [ground([0, 0], [0, -2], [2, -7], [18, -7], [20, -2], [20, 0])],
    anchors,
    vehicles: [van(-6, 26)],
    bounds,
    view: viewBox(-8, 28, -5, 5),
    axis: 10,
    water: { level: -1.8, waveAmp: 0.3, waveLength: 11, wavePeriod: 3.2 },
    materials: ['road', 'wood'],
    floats: true,
    budget: 12500,
    expertBudget: 10800,
    hints: [
      'Des flotteurs sous chaque joint ne suffisent pas : celui qui est sous la roue s’enfonce plus que ses voisins, et le tablier casse en flexion.',
      'Un treillis le long du tablier répartit la charge d’une roue sur plusieurs flotteurs. Même bas, 1 m de haut, il change tout.',
      'Un flotteur tous les 4 m. Au-dessus du tablier, un petit treillis : un V renversé sur chaque tronçon, pointe à 1 m de haut, et une membrure qui relie les pointes.',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Le flotteur qui est sous la roue s’enfonce plus que ses voisins, et le tablier plie entre eux. Un treillis tout le long du tablier répartirait la charge sur plusieurs flotteurs.',
    },
    lesson: 'archimede',
    ...sky.rain(7),
    theme: 'river',
  };
}

function leChenal(): LevelDef {
  const anchors = points([0, 0], [16, 0], [0, -3], [16, -3]);
  const b = new Blueprint(anchors).road(0, 0, 16, 0).steel([0, 0], [2, 2], [4, 3], [6, 3], [8, 3]);
  for (const x of [2, 4, 6, 8]) b.wood([x, x === 2 ? 2 : 3], [x, 0]);
  b.cable([2, 2], [4, 0]).cable([4, 3], [6, 0]).cable([6, 3], [8, 0]).cable([6, 0], [8, 3]).mirror(8);
  return {
    id: 'le-chenal',
    world: 3,
    name: 'Le chenal',
    concept: 'Treillis Pratt',
    brief:
      'Les péniches doivent pouvoir passer : rien ne doit descendre sous le tablier au milieu du fleuve. Toute la charpente ira donc au-dessus. Fais travailler chaque matériau comme il aime : l’acier en compression, les câbles en traction.',
    terrain: [ground([0, 0], [0, -3], [1, -7], [15, -7], [16, -3], [16, 0])],
    anchors,
    vehicles: [van(-6, 29), car(-15, 22)],
    bounds,
    view: viewBox(-8, 24, -5, 5),
    axis: 8,
    water: { level: -2.2, waveAmp: 0.06, waveLength: 8, wavePeriod: 3 },
    noBuild: [{ x1: 3, y1: -6, x2: 13, y2: -0.2, label: 'Chenal de navigation' }],
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 16000,
    expertBudget: 11500,
    hints: [
      'Un treillis au-dessus du tablier : une membrure haute qui part des rives, des montants verticaux, des diagonales.',
      'La membrure haute est comprimée : acier. Les montants aussi sont comprimés, mais courts : le bois suffit. Les diagonales qui descendent vers le milieu sont tendues : de simples câbles.',
      'Membrure d’acier : des rives vers (2 ; +2), (4 ; +3), puis à plat à 3 m de haut. Un montant en bois sous chaque joint. Des câbles en diagonale, du haut de chaque montant vers le pied du montant suivant, côté milieu ; croise-les dans le panneau central.',
    ],
    solution: b.build(),
    lesson: 'treillis',
    ...sky.cloudy(),
    theme: 'river',
  };
}

function leCroisement(): LevelDef {
  const anchors = points([0, 0], [14, 0]);
  const b = new Blueprint(anchors).road(0, 0, 14, 0);
  for (let x = 0; x < 14; x += 2) {
    // Only the V in the middle stays in wood.
    const mat = x === 6 ? 'wood' : 'steel';
    b.add(mat, x, 0, x + 1, -2).add(mat, x + 1, -2, x + 2, 0);
  }
  b.steel([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2]);
  return {
    id: 'le-croisement',
    world: 3,
    name: 'Le croisement',
    concept: 'Additionner les charges',
    brief:
      'Ce pont-ci est à double sens. Un camion attend sur chaque rive : ils partiront au même instant et se croiseront au beau milieu du fleuve. Un pont taillé pour un camion n’en porte pas forcément deux : à l’instant du croisement, leurs efforts s’ajoutent, barre par barre.',
    terrain: [ground([0, 0], [0, -3], [1, -7], [13, -7], [14, -3], [14, 0])],
    anchors,
    vehicles: [truck(-7, 21), { ...truck(21, -7), dir: -1 }],
    // A flag on each bank, just past the bridge. Each lorry waits behind the other one's, far enough
    // for the cloth, which flies away from the bridge, to stay clear of its cab.
    finish: 15.6,
    finishBack: -1.6,
    bounds,
    view: viewBox(-11, 25, -5, 5),
    axis: 7,
    water: { level: -2.7, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel'],
    budget: 15400,
    expertBudget: 13200,
    hints: [
      'Construis d’abord le pont qui suffirait à un seul camion : des V sous le tablier, une membrure d’acier, de l’acier pour le V de chaque rive, du bois ailleurs. Teste-le, et surveille la jauge à l’instant où les camions se croisent.',
      'Au croisement, chaque barre porte la somme de ce que chaque camion lui demande. Les diagonales en bois les plus proches des rives flambent les premières : passe-les en acier, en partant des rives, jusqu’à ce que le pont tienne.',
      'Des V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure d’acier. En acier aussi : les trois V de chaque rive. En bois : le V du milieu. Pour l’étoile d’économie, repère ensuite les barres d’acier qui restent bien vertes…',
    ],
    solution: b.build(),
    lesson: 'superposition',
    ...sky.clear(),
    theme: 'river',
  };
}

// ───────────────────────────── 4. Les sommets ─────────────────────────────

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

// ───────────────────────────── 5. Défis ─────────────────────────────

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

export const LEVELS: LevelDef[] = [
  premiersPas(),
  laPile(),
  leTriangle(),
  parDessus(),
  laCamionnette(),
  leRavin(),
  laRouteDesCollines(),
  poidsLourd(),
  leVieuxPont(),
  lesFalaises(),
  leMat(),
  lePontSuspendu(),
  lArche(),
  lePorteAFaux(),
  laTraverseeDuCanyon(),
  archimede(),
  laHoule(),
  leChenal(),
  leCroisement(),
  laDescenteAuLac(),
  laPasserelle(),
  premiereNeige(),
  coupDeVent(),
  leCol(),
  laRouteDesCretes(),
  ...CITY_LEVELS.map((level) => level()),
  ...FORTRESS_LEVELS,
  leSaut(),
  laSecousse(),
  missionLune(),
  leGrandPont(),
];

export function levelById(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}
