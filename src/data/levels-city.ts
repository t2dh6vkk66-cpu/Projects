import { Blueprint } from '../sim/design';
import { bounds, bus, car, metro, truck, van } from './level-kit';
import { points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 5. La ville ─────────────────────────────

/** A quay: dressed stone from its edge to far beyond the view, and down to far below the water. */
export const quay = (edge: number, top: number, side: 'left' | 'right'): { x: number; y: number }[] =>
  side === 'left' ? points([edge - 120, top], [edge, top], [edge, -80], [edge - 120, -80]) : points([edge, top], [edge + 120, top], [edge + 120, -80], [edge, -80]);

function leCanal(): LevelDef {
  const anchors = points([0, 0], [24, 3], [0, -2], [24, 0], [12, -1]);
  // Height of the deck at abscissa x: it climbs three metres in twenty-four.
  const up = (x: number): [number, number] => [x, x / 8];
  const b = new Blueprint(anchors).road(0, 0, 24, 3);
  // From each support, struts to the joints of the deck within reach.
  for (const x of [8, 10, 12, 14, 16]) b.steel([12, -1], up(x));
  for (const x of [2, 4]) b.steel([0, -2], up(x));
  for (const x of [20, 22]) b.steel([24, 0], up(x));
  // The joints out of their reach stand on a chord stretched from support to support under the deck.
  b.steel([0, -2], [4, -1], [8, -1], [12, -1], [16, 0], [20, 0], [24, 0]);
  b.steel(up(4), [4, -1], up(6), [8, -1], up(8)).steel(up(16), [16, 0], up(18), [20, 0], up(20));
  return {
    id: 'le-canal',
    world: 5,
    name: 'Le canal',
    concept: 'Un pont qui monte',
    brief:
      'La ville haute domine l’autre quai de trois mètres : ce pont-ci monte. Le tablier se trace d’un seul trait, d’un ancrage à l’autre, quelle que soit sa pente. Au milieu du canal, une vieille pile de pierre ne demande qu’à servir. Mais c’est un autobus de 12,9 tonnes qui arrive : ici, le bois ne fait plus le poids.',
    terrain: [quay(0, 0, 'left'), quay(24, 3, 'right'), points([0, -6], [24, -6], [24, -80], [0, -80]), points([11, -1], [13, -1], [13.6, -6.5], [10.4, -6.5])],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry'],
    anchors,
    vehicles: [bus(-8, 36), car(-20, 27)],
    bounds,
    view: viewBox(-10, 34, -7, 11),
    water: { level: -2.2, waveAmp: 0.04, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel'],
    budget: 33000,
    expertBudget: 22500,
    hints: [
      'Trace le tablier d’un seul geste, de l’ancrage du quai bas à celui du quai haut, puis teste-le seul. Regarde où il casse, et compte les joints qui restent sans soutien.',
      'Sous un autobus, chaque joint du tablier doit être soutenu. De la pile et des ancrages des quais, des jambes de force en acier atteignent les joints voisins. Pour ceux qui sont trop loin, tends une membrure d’acier sous le tablier, d’appui en appui : ils s’appuieront dessus.',
      'Tout en acier. Depuis la pile : une jambe de force vers chaque joint du tablier, de 8 à 16 m de la rive. Depuis l’ancrage bas de chaque quai : vers les deux joints les plus proches. Puis une membrure d’appui en appui, 2 à 3 m sous le tablier, reliée par des V aux joints situés à 4, 6, 8 m et à 16, 18, 20 m.',
    ],
    solution: b.build(),
    lesson: 'pente',
    ...sky.clear(),
    theme: 'city',
  };
}

/** A platform of masonry, one metre thick, from far beyond the view to its edge: a viaduct above the street. */
const slab = (edge: number, top: number, side: 'left' | 'right'): { x: number; y: number }[] =>
  side === 'left' ? points([edge - 120, top], [edge, top], [edge, top - 1], [edge - 120, top - 1]) : points([edge, top], [edge + 120, top], [edge + 120, top - 1], [edge, top - 1]);

/** A stone pier from its top down into the ground, a little wider at its foot. */
export const pier = (x1: number, x2: number, top: number, foot: number): { x: number; y: number }[] => points([x1, top], [x2, top], [x2 + 0.5, foot], [x1 - 0.5, foot]);

function leViaduc(): LevelDef {
  const foundations: [number, number][] = [
    [11, -8],
    [21, -4],
    [31, -6],
  ];
  const anchors = points([0, 0], [40, 0], [0, -3], [40, -3], ...foundations);
  const b = new Blueprint(anchors).road(0, 0, 40, 0);
  for (let x = 0; x < 40; x += 2) b.steel([x, 0], [x + 1, -3], [x + 2, 0]);
  b.steel([0, -3], ...Array.from({ length: 20 }, (_, i): [number, number] => [2 * i + 1, -3]), [40, -3]);
  // Each foundation rises to the chord in a single bar: five metres on the left, the longest steel there is.
  for (const [x, y] of foundations) b.steel([x, y], [x, -3]);
  return {
    id: 'le-viaduc',
    world: 5,
    name: 'Le viaduc',
    concept: 'Les piles hautes',
    brief:
      'Quarante mètres entre deux quartiers, par-dessus une rue et un jardin en terrasse : le plus long ouvrage que tu aies tracé. Trois fondations attendent en bas, à 8, 4 et 6 m sous la route. Un autobus et un camion vont s’y suivre. La rue, elle, doit rester ouverte : rien dans son gabarit.',
    terrain: [quay(0, 0, 'left'), quay(40, 0, 'right'), points([0, -8], [22, -8], [22, -6], [40, -6], [40, -80], [0, -80]), points([20, -4], [22, -4], [22, -8], [20, -8])],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry'],
    openGap: true,
    anchors,
    vehicles: [bus(-8, 52), truck(-22, 41)],
    bounds,
    view: viewBox(-10, 50, -8.6, 11),
    noBuild: [{ x1: 12, y1: -8, x2: 20, y2: -3.6, label: 'Gabarit de la rue' }],
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 68000,
    expertBudget: 50000,
    hints: [
      'Quarante mètres d’un seul jet, c’est trop : partage-les. Pose le tablier, puis cherche comment monter de chaque fondation jusqu’à lui. Elles ne sont pas à la même profondeur : la pile de gauche sera la plus haute, donc la plus fragile.',
      'Une barre d’acier ne dépasse pas 5 m, et plus une barre comprimée est longue, plus elle flambe tôt. Une pile de 8 m en deux morceaux plie à son joint comme un genou, à moins que des triangles ne le tiennent. Autre idée : faire descendre la poutre à la rencontre de la pile.',
      'Sous le tablier, un treillis d’acier de 3 m de haut : un V sous chaque tronçon, et une membrure qui relie leurs pointes, juste au-dessus du gabarit de la rue, d’un mur à l’autre. Chaque fondation y monte alors par une seule barre verticale : 5 m à gauche, 1 m au milieu, 3 m à droite.',
    ],
    solution: b.build(),
    lesson: 'piles',
    ...sky.cloudy(),
    theme: 'city',
  };
}

function leMetroAerien(): LevelDef {
  const anchors = points([0, 0], [36, 0], [0, -2], [36, -2], [17, -2], [19, -2]);
  const b = new Blueprint(anchors).road(0, 0, 36, 0);
  for (let x = 0; x < 36; x += 2) b.steel([x, 0], [x + 1, -2], [x + 2, 0]);
  b.steel([0, -2], ...Array.from({ length: 18 }, (_, i): [number, number] => [2 * i + 1, -2]), [36, -2]);
  // Where the beam arches its back, the deck is its top chord and is pulled: a steel bar alongside takes the pull.
  for (const x of [0, 16, 18, 34]) b.steel([x, 0], [x + 2, 0]);
  return {
    id: 'le-metro-aerien',
    world: 5,
    name: 'Le métro aérien',
    concept: 'Le train de charges',
    brief:
      'La ligne sort de terre et file au-dessus du boulevard, d’une station à l’autre : 36 m, avec une seule pile de pierre au milieu. Une rame de trois voitures, 44 tonnes en tout, va s’y engager : quand elle est sur le pont, elle le charge d’un bout à l’autre. Le boulevard doit rester dégagé sur 5,70 m de haut.',
    terrain: [slab(0, 0, 'left'), slab(36, 0, 'right'), points([-120, -8], [156, -8], [156, -80], [-120, -80]), pier(17, 19, -2, -8)],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry'],
    openGap: true,
    anchors,
    vehicles: [metro(-6.6, 44, 3)],
    bounds,
    view: viewBox(-10, 46, -8.6, 11.4),
    noBuild: [
      { x1: 0.5, y1: -8, x2: 16, y2: -2.3, label: 'Gabarit du boulevard' },
      { x1: 20, y1: -8, x2: 35.5, y2: -2.3, label: 'Gabarit du boulevard' },
    ],
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 50000,
    expertBudget: 37000,
    hints: [
      'Le boulevard doit rester dégagé : rien ne descend à plus de 2 m sous le tablier. Commence par un treillis d’acier de cette hauteur, d’une station à l’autre, posé sur la pile et sur les appuis des stations.',
      'Teste-le, et regarde le tablier pendant que la rame passe : il vire au rouge au-dessus de la pile, et près des stations. À ces endroits la poutre se cambre vers le haut : le tablier, qui lui sert de membrure haute, est tiré plus qu’il ne peut l’être.',
      'Une barre peut relier les deux mêmes joints qu’un tronçon de tablier : double le tablier d’une barre d’acier là où il est trop tiré. Les deux tronçons au-dessus de la pile, le premier et le dernier.',
    ],
    solution: b.build(),
    failTips: {
      tension: 'Si c’est le tablier qui a cédé, regarde où : au-dessus d’une pile ou d’un appui, la poutre se cambre et c’est sa membrure haute, le tablier, qui est tirée. Double-le d’une barre d’acier entre les deux mêmes joints.',
    },
    lesson: 'train',
    ...sky.clear(),
    theme: 'citynight',
  };
}

function deuxEtages(): LevelDef {
  const piers = [11, 13, 23, 25];
  const anchors = points([0, 0], [36, 0], [0, 5], [36, 5], [0, -2], [36, -2], ...piers.map((x): [number, number] => [x, -2]));
  const b = new Blueprint(anchors).road(0, 0, 36, 0).road(0, 5, 36, 5);
  // A strong bridge under the road, on the piers and the quay walls…
  for (let x = 0; x < 36; x += 2) b.steel([x, 0], [x + 1, -2], [x + 2, 0]);
  b.steel([0, -2], ...Array.from({ length: 18 }, (_, i): [number, number] => [2 * i + 1, -2]), [36, -2]);
  // … and slender posts standing on it, which bring the weight of the train down to it.
  for (let x = 2; x < 36; x += 2) b.steel([x, 0], [x, 5]);
  return {
    id: 'deux-etages',
    world: 5,
    name: 'Deux étages',
    concept: 'La descente de charges',
    brief:
      'Le plus grand chantier de la ville : la route franchit le fleuve d’un quai à l’autre, et le métro passe 5 m au-dessus, d’un viaduc à l’autre. Deux tabliers, deux piles dans l’eau, une rame de 44 tonnes en haut, une camionnette et une voiture en bas. Tout ce poids doit trouver son chemin jusqu’aux piles.',
    terrain: [quay(0, 0, 'left'), quay(36, 0, 'right'), points([0, -7], [36, -7], [36, -80], [0, -80]), slab(0, 5, 'left'), slab(36, 5, 'right'), pier(11, 13, -2, -7.5), pier(23, 25, -2, -7.5)],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry', 'masonry', 'masonry', 'masonry'],
    anchors,
    vehicles: [{ ...metro(-6.6, 44, 3, 1.5), y: 5 }, { ...van(-6, 48), y: 0 }, { ...car(-16, 41), y: 0 }],
    bounds,
    view: viewBox(-10, 46, -8, 11),
    water: { level: -3, waveAmp: 0.05, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 84000,
    expertBudget: 66000,
    hints: [
      'Deux tabliers à poser : la route d’un quai à l’autre, et la voie du métro 5 m plus haut, d’un viaduc à l’autre. Puis une question : par où le poids de la rame descendra-t-il jusqu’aux piles ?',
      'Le chemin le plus court est le plus droit : des poteaux d’acier debout sur les joints de la route, qui portent la voie. Tout le poids du métro descend alors dans le pont routier : c’est lui qu’il faut bâtir assez fort pour deux.',
      'Sous la route, un treillis d’acier de 2 m de haut d’un quai à l’autre : un V sous chaque tronçon, et une membrure qui passe par les quatre ancrages des piles et rejoint ceux des quais. Puis un poteau d’acier de 5 m sur chaque joint de la route, jusqu’au joint de la voie juste au-dessus.',
    ],
    solution: b.build(),
    lesson: 'descente',
    ...sky.clear(),
    theme: 'citynight',
  };
}

function laLigneAerienne(): LevelDef {
  // Three spans of 24 m, each with its stone pier in the middle; the second one climbs two metres.
  const spans: [number, number, number, number][] = [
    [0, 0, 24, 0],
    [30, 0, 54, 2],
    [60, 2, 84, 2],
  ];
  const anchors = points(
    [0, 0],
    [24, 0],
    [0, -2],
    [24, -2],
    [11, -2],
    [13, -2],
    [30, 0],
    [54, 2],
    [30, -2],
    [54, 0],
    [41, -1],
    [43, -1],
    [60, 2],
    [84, 2],
    [60, 0],
    [84, 0],
    [71, 0],
    [73, 0],
  );
  const b = new Blueprint(anchors);
  for (const [x1, y1, x2, y2] of spans) {
    deckOnTruss(b, x1, y1, x2, y2, { web: () => 'steel', chord: 'steel' });
    // The chord reaches the bearing of each abutment, at the height of its last point.
    const first = trussPoint(x1, y1, x2, y2, 0);
    const last = trussPoint(x1, y1, x2, y2, (x2 - x1) / 2 - 1);
    b.steel([x1, first[1]], first).steel(last, [x2, last[1]]);
  }
  return {
    id: 'la-ligne-aerienne',
    world: 5,
    name: 'La ligne aérienne',
    concept: 'Trois travées, une rampe',
    brief:
      'La ligne continue : 84 mètres de viaduc au-dessus des boulevards, de la station du bas à celle du haut, deux mètres plus haut. Trois travées de 24 m, chacune avec sa pile de pierre ; entre elles, deux culées de maçonnerie où la voie se pose. Celle du milieu monte. La rame de 44 tonnes est longue de 36 m : elle roule toujours sur deux travées à la fois.',
    terrain: [
      slab(0, 0, 'left'),
      slab(84, 2, 'right'),
      points([-120, -8], [204, -8], [204, -80], [-120, -80]),
      pier(11, 13, -2, -8),
      pier(24, 30, 0, -8),
      pier(41, 43, -1, -8),
      pier(54, 60, 2, -8),
      pier(71, 73, 0, -8),
    ],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry'],
    openGap: true,
    course: [
      [-120, 0],
      [0, 0],
      [24, 0],
      [30, 0],
      [54, 2],
      [60, 2],
      [84, 2],
      [210, 2],
    ],
    anchors,
    vehicles: [metro(-6.6, 92, 3)],
    bounds: { minX: -130, maxX: 220, minY: -40, maxY: 40 },
    view: viewBox(-10, 94, -8.6, 12),
    noBuild: [
      { x1: 0.5, y1: -8, x2: 10.5, y2: -2.3, label: 'Gabarit du boulevard' },
      { x1: 13.5, y1: -8, x2: 23.5, y2: -2.3, label: 'Gabarit du boulevard' },
      { x1: 30.5, y1: -8, x2: 40.5, y2: -2.3, label: 'Gabarit du boulevard' },
      { x1: 43.5, y1: -8, x2: 53.5, y2: -1.3, label: 'Gabarit du boulevard' },
      { x1: 60.5, y1: -8, x2: 70.5, y2: -0.3, label: 'Gabarit de la rue' },
      { x1: 73.5, y1: -8, x2: 83.5, y2: -0.3, label: 'Gabarit de la rue' },
    ],
    axis: 42,
    materials: ['road', 'wood', 'steel'],
    budget: 93000,
    expertBudget: 66000,
    hints: [
      'Trois travées, trois fois le même pont ou presque. Trace les trois tabliers, construis la première travée, teste, puis refais ce qui marche sur les deux autres.',
      'Sous chaque tablier, un treillis d’acier de 2 m de haut, dont la membrure passe par les deux ancrages de la pile et rejoint ceux des culées. Pour la travée en pente, les pointes des V montent par paliers avec la voie.',
      'Pour chaque travée : un V d’acier sous chaque tronçon de tablier, pointe à 2 m environ sous la voie ; une membrure d’acier de pointe en pointe, qui passe par les deux ancrages de la pile ; et, à chaque bout, une barre de la dernière pointe à l’ancrage de la culée, au même niveau.',
    ],
    solution: b.build(),
    lesson: 'train',
    ...sky.clear(),
    theme: 'citynight',
  };
}

export const CITY_LEVELS = [leCanal, leViaduc, leMetroAerien, deuxEtages, laLigneAerienne];
