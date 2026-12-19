import { Blueprint } from '../sim/design';
import { bounds, car, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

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

/** The levels of this world, in the order the player meets them. */
export const VALLEY_LEVELS = [premiersPas, laPile, leTriangle, parDessus, laCamionnette, leRavin, laRouteDesCollines];
