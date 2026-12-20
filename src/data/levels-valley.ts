import { Blueprint } from '../sim/design';
import { bounds, car, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { groundUnder, roadLine } from './road-line';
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
  // A river twenty metres wide at the bottom of a valley: the road comes down two metres to its bank, at one
  // in three, and climbs two metres out. Nothing may stand in the water, and the banks carry an anchor each, at the level of
  // the road: the truss goes over the deck, from bank to bank, five times as far as the first bridge.
  // The river is shallow, a metre of water over a flat bed 3 m under the road: what falls in stays in. In
  // deep water the pieces of a broken bridge float, and a car has been seen to cross on the wreck.
  const L = 20;
  const line = roadLine([[-60, 2], [-9, 2, 3], [-3, 0, 3], [0, 0], [L, 0], [L + 3, 0, 3], [L + 9, 2, 3], [L + 60, 2]]);
  const anchors = points([0, 0], [L, 0]);
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  // A V turned over on each piece of deck, its point 2 m above the road, and a chord from point to point.
  for (let x = 0; x < L; x += 2) b.wood([x, 0], [x + 1, 2], [x + 2, 0]);
  b.wood([1, 2], [L - 1, 2]);
  return {
    id: 'par-dessus',
    rev: 2,
    world: 1,
    name: 'Par-dessus',
    concept: 'Le treillis',
    brief:
      'Une rivière de vingt mètres, cinq fois ton premier pont, et pas un rocher où s’appuyer : le courant emporte tout ce qui trempe dans l’eau. Il reste le ciel. Construis la charpente au-dessus du tablier : un treillis, une suite de triangles de bois qui le porte comme une anse porte un panier.',
    terrain: [ground(...groundUnder(line, [{ from: 0, to: L, bed: [[0, -1.8], [0.7, -3.2], [L - 0.7, -3.2], [L, -1.8]] }]))],
    course: line,
    anchors,
    vehicles: [car(-13, L + 13)],
    bounds,
    view: viewBox(-16, L + 16, -5, 9),
    axis: L / 2,
    water: { level: -2, waveAmp: 0.03, waveLength: 7, wavePeriod: 3.2 },
    noBuild: [{ x1: 0.5, y1: -3.2, x2: L - 0.5, y2: -0.5, label: 'Rivière en crue' }],
    materials: ['road', 'wood'],
    budget: 11800,
    expertBudget: 10100,
    hints: [
      'Sans rien dessous, le tablier plie et casse bien avant le milieu. Sur chacun de ses tronçons, dresse deux barres de bois qui se rejoignent en pointe au-dessus de la route : un triangle. Puis le suivant, et ainsi de suite, d’une rive à l’autre.',
      'Des triangles posés côte à côte ne se tiennent pas entre eux : relie toutes leurs pointes par une ligne de barres, la membrure. Et donne-leur de la hauteur : à 1 m, la membrure est écrasée dès que la voiture s’engage sur le pont ; à 2 m, elle travaille deux fois moins.',
      'Le tablier d’une rive à l’autre. Sur chacun de ses dix tronçons, deux barres de bois qui montent se rejoindre 2 m au-dessus de la route. Puis une membrure horizontale, de la première pointe à la dernière. Avec l’outil Miroir, chaque barre posée à gauche se pose aussi à droite.',
    ],
    solution: b.build(),
    failTips: {
      compression:
        'La membrure du haut a été écrasée : ton treillis est trop plat. Plus il est haut, moins ses membrures travaillent : monte ses pointes à 2 m au-dessus de la route.',
      bending:
        'Le tablier a plié là où rien ne le tenait. Accroche ses joints à des triangles, d’une rive à l’autre, et relie toutes leurs pointes par la membrure : sans elle, les triangles s’affaissent l’un après l’autre.',
    },
    lesson: 'treillis',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function laCamionnette(): LevelDef {
  // An old quarry on a hillside, twenty-six metres from rim to rim, and the road climbs two metres beyond it,
  // at one in three. On each side of the quarry a bench 6 m wide, 2 m under the road,
  // with an anchor under each joint of the deck; between them a pit of 14 m with nothing to stand on.
  // Posts on the benches, which are pushed; a truss under the deck over the pit, whose low chord is pulled.
  const L = 26;
  const B = 6;
  const line = roadLine([[-60, 0], [0, 0], [L, 0], [L + 3, 0, 3], [L + 9, 2, 3], [L + 60, 2]]);
  const anchors = points([0, 0], [L, 0], [2, -2], [4, -2], [B, -2], [L - B, -2], [L - 4, -2], [L - 2, -2]);
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  for (let x = 2; x <= B; x += 2) b.wood([x, -2], [x, 0]).wood([L - x, -2], [L - x, 0]);
  for (let x = B; x < L - B; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  // The low chord, from the first point to the last. It stops short of the benches: tied to their corners, its
  // two ends would be pushed, as the feet of an arch are, and a chord that is pulled from end to end is the lesson.
  b.wood([B + 1, -2], [L - B - 1, -2]);
  return {
    id: 'la-camionnette',
    rev: 2,
    world: 1,
    name: 'La camionnette',
    concept: 'Traction et compression',
    brief:
      'Une camionnette de 2,8 tonnes doit traverser l’ancienne carrière : deux fois et demie la voiture. Sous elle, chaque joint du tablier doit être soutenu. Sur les gradins, le rocher n’est qu’à 2 m : des poteaux suffiront. Au-dessus de la fosse, plus rien sur quoi s’appuyer : il faudra un treillis. Pendant le test, touche le bouton Efforts : les barres étirées passent au bleu, les barres écrasées au rouge.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 0, to: L, bed: [[0, -2], [B + 0.4, -2], [B + 0.4, -5.6], [B + 1.6, -5.6], [B + 1.6, -9.4], [L - B - 1.6, -9.4], [L - B - 1.6, -5.6], [L - B - 0.4, -5.6], [L - B - 0.4, -2], [L, -2]] },
        ]),
      ),
    ],
    course: line,
    anchors,
    vehicles: [van(-7, L + 14)],
    bounds,
    view: viewBox(-11, L + 17, -11, 8),
    axis: L / 2,
    materials: ['road', 'wood'],
    budget: 12300,
    expertBudget: 10500,
    hints: [
      'Sous la camionnette, le tablier ne tient plus sur 4 m : il lui faut un appui tous les 2 m. Sur les gradins, dresse un poteau de bois sous chaque joint. Ces poteaux sont poussés : dans la vue Efforts, ils sont rouges.',
      'Au-dessus de la fosse, accroche un V de bois sous chaque tronçon, puis relie les pointes des V par une membrure, d’un gradin à l’autre. Cette membrure du bas est tirée, comme une corde : elle est bleue. Sans elle, les V pendent et ne portent rien. Trop près du tablier, elle est tirée trop fort : place-la 2 m sous la route.',
      'Le tablier d’un bord à l’autre. Sur chaque gradin, trois poteaux de bois, un sous chaque joint. Au-dessus de la fosse, sept V dont la pointe est à 2 m sous la route. Enfin une membrure horizontale, de la première pointe à la dernière.',
    ],
    solution: b.build(),
    failTips: {
      tension:
        'La membrure du bas a été tirée trop fort : ton treillis est trop plat. Descends ses pointes à 2 m sous la route : deux fois plus haut, il tire deux fois moins sur sa membrure.',
      bending:
        'Sous la camionnette, un joint du tablier sans appui plie. Sur les gradins, un poteau sous chaque joint ; au-dessus de la fosse, un V sous chaque tronçon, et une membrure qui relie toutes leurs pointes.',
    },
    lesson: 'traction-compression',
    ...sky.clear(),
    theme: 'meadow',
  };
}

function leRavin(): LevelDef {
  // A ravine of twenty-eight metres, sixteen deep. On each wall a ledge 6 m wide, 2 m under the road,
  // with an anchor under each joint; in the middle a needle of rock that stops 6 m under the road, with
  // two anchors 2 m apart. A pier to build on it: a tower of two storeys, each braced by a cross, whose
  // head spreads to carry the nine metres of deck over it.
  const L = 28;
  const c = L / 2;
  const anchors = points([0, 0], [L, 0], [2, -2], [4, -2], [6, -2], [L - 6, -2], [L - 4, -2], [L - 2, -2], [c - 1, -6], [c + 1, -6]);
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  // The ledges: a post under each joint, and a strut to the joint beyond the last.
  for (const s of [0, 1]) {
    const x = (d: number) => (s ? L - d : d);
    b.wood([x(2), -2], [x(2), 0]).wood([x(4), -2], [x(4), 0]).wood([x(6), -2], [x(6), 0]).wood([x(6), -2], [x(8), 0]);
  }
  // The tower. The crosses first: they make the joints at which the uprights are cut in pieces of 2 m.
  b.wood([c - 1, -6], [c + 1, -4]).wood([c + 1, -6], [c - 1, -4]);
  b.wood([c - 1, -4], [c + 1, -2]).wood([c + 1, -4], [c - 1, -2]);
  b.wood([c - 1, -6], [c - 1, -2]).wood([c + 1, -6], [c + 1, -2]);
  // Its head: a bar outwards from each upright, and a beam across the four joints 2 m under the road.
  b.wood([c - 1, -4], [c - 3, -2]).wood([c + 1, -4], [c + 3, -2]);
  b.wood([c - 3, -2], [c + 3, -2]);
  // The fans: from each joint of the head, a short bar to each of the two joints of the deck nearest to it.
  for (const s of [-1, 1]) {
    b.wood([c + 3 * s, -2], [c + 4 * s, 0]).wood([c + 3 * s, -2], [c + 2 * s, 0]);
    b.wood([c + s, -2], [c + 2 * s, 0]).wood([c + s, -2], [c, 0]);
  }
  return {
    id: 'le-ravin',
    rev: 2,
    world: 1,
    name: 'Le ravin',
    concept: 'Le flambement',
    brief:
      'Vingt-huit mètres, seize de profondeur, et deux véhicules : la voiture, puis la camionnette. Au milieu, une aiguille de roche s’arrête 6 m sous la route : de quoi dresser une pile. Mais attention : une longue barre comprimée plie d’un coup, bien avant de s’écraser. C’est le flambement. Une barre de bois de 4 m ne porte que le quart de ce que porte une barre de 2 m.',
    terrain: [
      ground(
        [0, 0],
        [0, -2],
        [6.4, -2],
        [6.9, -6.5],
        [8.6, -12],
        [9.4, -16],
        [11.6, -16],
        [12.1, -10],
        [12.3, -6],
        [15.7, -6],
        [15.9, -10],
        [16.4, -16],
        [18.6, -16],
        [19.4, -12],
        [21.1, -6.5],
        [21.6, -2],
        [L, -2],
        [L, 0],
      ),
    ],
    anchors,
    vehicles: [car(-5, L + 18), van(-13, L + 11)],
    bounds,
    view: viewBox(-8, L + 8, -17, 8),
    axis: c,
    materials: ['road', 'wood'],
    budget: 13800,
    expertBudget: 11800,
    hints: [
      'Sur les corniches, rien de nouveau : un poteau de 2 m sous chaque joint, et une jambe de force vers le joint suivant. Sur l’aiguille, essaie d’abord deux barres de 4 m : la voiture passe, la camionnette les fait flamber. Elles sont trop longues pour ce qu’on leur demande.',
      'Construis la pile par étages de 2 m. Dans chaque étage, deux barres en croix entre les deux montants : elles tiennent leurs joints sur le côté, et les montants ne peuvent plus plier. En haut, élargis la pile : une barre vers l’extérieur de chaque côté, une traverse, puis des barres courtes en éventail vers les joints du tablier.',
      'Corniches : un poteau sous chacun des trois joints, et une jambe de force du dernier ancrage vers le joint suivant. La pile : deux croix l’une sur l’autre, des pieds de l’aiguille jusqu’à 2 m sous la route ; puis les deux montants, d’un seul trait chacun. De chaque montant, à mi-hauteur, une barre vers l’extérieur, jusqu’à 2 m sous la route ; une traverse horizontale par ces quatre points ; et de chacun d’eux, une barre vers chacun des deux joints du tablier les plus proches.',
    ],
    solution: b.build(),
    failTips: {
      buckling:
        'Cette barre était trop longue pour ce qu’elle portait : à 4 m, le bois ne supporte que le quart de ce qu’il supporte à 2 m. Construis par étages de 2 m, et tiens chaque joint sur le côté par une croix.',
      bending:
        'Si le tablier a cédé au-dessus de la pile, regarde-la : une barre s’y est pliée à un joint. Deux barres bout à bout ne valent pas mieux qu’une longue, tant que leur joint n’est pas tenu sur le côté. Sinon, c’est qu’un joint du tablier n’avait pas d’appui : sous la camionnette, il en faut un tous les 2 m.',
    },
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
