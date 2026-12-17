import { Blueprint } from '../sim/design';
import type { VehicleSpawn } from '../sim/types';
import { ground, points, viewBox, type LevelDef, type WorldDef } from './level-types';

export const WORLDS: WorldDef[] = [
  { id: 1, name: 'La vallée', subtitle: 'Les bases : appuis, flexion, triangles', theme: 'meadow' },
  { id: 2, name: 'Le canyon', subtitle: 'Acier, câbles et grandes portées', theme: 'canyon' },
  { id: 3, name: 'Le fleuve', subtitle: 'Flotter, enjamber, laisser passer', theme: 'river' },
  { id: 4, name: 'Les sommets', subtitle: 'Tenir face au vent', theme: 'peaks' },
  { id: 5, name: 'Défis d’ingénieur', subtitle: 'Tout ce que tu sais, et un peu plus', theme: 'dusk' },
];

const car = (x: number, goalX: number, delay = 0): VehicleSpawn => ({ type: 'car', x, goalX, delay });
const van = (x: number, goalX: number, delay = 0): VehicleSpawn => ({ type: 'van', x, goalX, delay });

const bounds = { minX: -60, maxX: 100, minY: -40, maxY: 40 };

function level1(): LevelDef {
  const anchors = points([0, 0], [4, 0]);
  return {
    id: 'premiers-pas',
    world: 1,
    name: 'Premiers pas',
    concept: 'Charges et appuis',
    brief:
      'Une voiture veut traverser ce petit ravin. Relie les deux ancrages avec un tablier : pose le doigt sur l’ancrage de gauche et glisse jusqu’à celui de droite.',
    terrain: [ground([0, 0], [0.5, -2], [1, -5], [3, -5], [3.5, -2], [4, 0])],
    anchors,
    vehicles: [car(-5, 9)],
    bounds,
    view: viewBox(-9, 13, -6, 6),
    materials: ['road'],
    budget: 1000,
    expertBudget: 800,
    hints: [
      'Le tablier, c’est la route du pont. Il se pose par tronçons de 2 m entre deux points de la grille.',
      'Glisse d’un ancrage à l’autre : les tronçons se placent tout seuls. Puis appuie sur Tester.',
      'Sur 4 m, le tablier tient sans aide. Regarde-le fléchir quand la voiture passe : c’est normal.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 4, 0).build(),
    lesson: 'forces',
    theme: 'meadow',
  };
}

function level2(): LevelDef {
  const anchors = points([0, 0], [8, 0], [4, -3]);
  return {
    id: 'la-pile',
    world: 1,
    name: 'La pile',
    concept: 'Portée et flexion',
    brief:
      'Ce ravin fait 8 m. Essaie d’abord le tablier seul : il plie, puis casse. C’est la flexion. Le rocher du milieu porte un ancrage — dresse dessus une pile en bois pour soutenir le tablier.',
    terrain: [ground([0, 0], [0.5, -4], [1, -8], [3, -8], [3.5, -3], [4.5, -3], [5, -8], [7, -8], [7.5, -4], [8, 0])],
    anchors,
    vehicles: [car(-5, 13)],
    bounds,
    view: viewBox(-9, 17, -9, 6),
    materials: ['road', 'wood'],
    budget: 2400,
    expertBudget: 1900,
    hints: [
      'Plus la portée est grande, plus le tablier fléchit. Au-delà de 4 m sans soutien, il casse.',
      'Une pile coupe la portée en deux : deux travées de 4 m au lieu d’une de 8 m.',
      'Pose le tablier de 0 à 8 m, puis une barre de bois verticale de l’ancrage du rocher jusqu’au milieu du tablier.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 8, 0).wood([4, -3], [4, 0]).build(),
    lesson: 'flexion',
    theme: 'meadow',
  };
}

function level3(): LevelDef {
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
    view: viewBox(-9, 17, -11, 6),
    materials: ['road', 'wood'],
    budget: 2900,
    expertBudget: 2350,
    hints: [
      'Une barre en diagonale entre un ancrage bas et le tablier forme un triangle avec la paroi : rien ne peut plus bouger.',
      'Il suffit de soutenir le tablier à 2 m de chaque rive : la travée centrale ne fait plus que 4 m.',
      'Tablier de 0 à 8 m, puis deux jambes de force en bois : de l’ancrage bas gauche vers le tablier à 2 m, et de l’ancrage bas droit vers le tablier à 6 m.',
    ],
    solution: new Blueprint(anchors).road(0, 0, 8, 0).wood([0, -3], [2, 0]).wood([8, -3], [6, 0]).build(),
    lesson: 'triangle',
    theme: 'meadow',
  };
}

function level4(): LevelDef {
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
    view: viewBox(-9, 17, -8, 7),
    materials: ['road', 'wood'],
    budget: 3800,
    expertBudget: 3150,
    hints: [
      'Monte deux barres obliques depuis les rives, relie-les en haut par une barre horizontale : tu obtiens une arche de bois.',
      'Suspends le tablier à cette arche avec des barres verticales, puis ajoute des diagonales pour fermer les triangles.',
      'Rives → (2 m ; +2 m) et (6 m ; +2 m), reliés entre eux en passant par (4 m ; +2 m). Verticales à 2, 4 et 6 m. Diagonales de (2 ; 2) et (6 ; 2) vers le milieu du tablier.',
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
    theme: 'meadow',
  };
}

function level5(): LevelDef {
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
      'Une camionnette de 2,8 tonnes : deux fois et demie la voiture. Cette fois chaque joint du tablier doit être soutenu. Pendant le test, observe les couleurs : bleu = barre étirée, rouge = barre écrasée.',
    terrain: [ground([0, 0], [0, -4], [1.5, -12], [8.5, -12], [10, -4], [10, 0])],
    anchors,
    vehicles: [van(-6, 16)],
    bounds,
    view: viewBox(-10, 20, -12, 6),
    materials: ['road', 'wood'],
    budget: 6000,
    expertBudget: 4700,
    hints: [
      'Sous la camionnette, le tablier ne tient plus sur 4 m : il faut un appui tous les 2 m.',
      'Un treillis sous le tablier : des V de bois accrochés à chaque joint, et une barre horizontale qui relie les pointes des V.',
      'Des V entre chaque paire de joints du tablier, pointes à 2 m sous la route (aux abscisses 1, 3, 5, 7, 9), reliées par une membrure horizontale.',
    ],
    solution: b.build(),
    lesson: 'traction-compression',
    theme: 'meadow',
  };
}

export const LEVELS: LevelDef[] = [level1(), level2(), level3(), level4(), level5()];

export function levelById(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.id === id);
}
