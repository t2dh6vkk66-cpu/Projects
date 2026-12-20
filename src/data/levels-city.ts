import { Blueprint } from '../sim/design';
import type { Design } from '../sim/types';
import { bus, car, metro, truck, van } from './level-kit';
import { points, viewBox, type LevelDef } from './level-types';
import { sky } from './weather';

// ───────────────────────────── 5. La ville ─────────────────────────────

/** A quay: dressed stone from its edge to far beyond the view, and down to far below the water. */
export const quay = (edge: number, top: number, side: 'left' | 'right'): { x: number; y: number }[] =>
  side === 'left' ? points([edge - 120, top], [edge, top], [edge, -80], [edge - 120, -80]) : points([edge, top], [edge + 120, top], [edge + 120, -80], [edge, -80]);

/** The canal: from the low quay to the high one, 56 m further and 7 m higher; two old piers stand in the water. */
export const CANAL = { length: 56, rise: 7, piers: [16, 40] };
/** Height of the road over the canal: it climbs one in eight. */
export const canalRoad = (x: number): number => x / 8;
/**
 * What a cable can hang from: the head of the tower on each pier, 8 m over the road, and a ledge on
 * its face, 5 m over it; and the head of the post on each quay, 5 m over the road.
 */
export const CANAL_HOLDS: [number, number][] = [
  [0, 5],
  [16, 10],
  [16, 7],
  [40, 13],
  [40, 10],
  [56, 12],
];

/** The holds a cable of 14 m reaches a joint of the deck from, the steepest first, with the slope of each cable in degrees. */
export function canalReach(x: number): { hold: [number, number]; degrees: number; length: number }[] {
  const y = canalRoad(x);
  return CANAL_HOLDS.map((hold) => {
    const length = Math.hypot(hold[0] - x, hold[1] - y);
    return { hold, length, degrees: (Math.asin((hold[1] - y) / length) * 180) / Math.PI };
  })
    .filter((c) => c.length <= 14.01)
    .sort((p, q) => q.degrees - p.degrees);
}

/**
 * The bridge of the canal: a deck in three spans, and to each of its joints a cable from the hold
 * that reaches it most steeply. The joints named in `doubled` (by their abscissa) get a second
 * cable, from the next steepest hold.
 */
export function canalBridge(doubled: number[]): Design {
  const stops = [0, ...CANAL.piers, CANAL.length];
  const b = new Blueprint(points(...stops.map((x): [number, number] => [x, canalRoad(x)]), ...CANAL_HOLDS));
  for (let i = 0; i + 1 < stops.length; i++) b.road(stops[i], canalRoad(stops[i]), stops[i + 1], canalRoad(stops[i + 1]));
  for (let x = 2; x < CANAL.length; x += 2) {
    if (stops.includes(x)) continue;
    const reach = canalReach(x);
    b.cable(reach[0].hold, [x, canalRoad(x)]);
    if (doubled.includes(x)) b.cable(reach[1].hold, [x, canalRoad(x)]);
  }
  return b.build();
}

/** The joints whose steepest cable is flatter than so many degrees. */
export const canalFlat = (degrees: number): number[] => {
  const out: number[] = [];
  for (let x = 2; x < CANAL.length; x += 2) if (!CANAL.piers.includes(x) && canalReach(x)[0].degrees < degrees) out.push(x);
  return out;
};

function leCanal(): LevelDef {
  const [first, second] = CANAL.piers;
  const anchors = points([0, 0], [first, canalRoad(first)], [second, canalRoad(second)], [CANAL.length, CANAL.rise], ...CANAL_HOLDS);
  /** A stone tower standing on a pier, behind the road: its head at (x, top), a ledge on its face three metres lower. */
  const tower = (x: number, foot: number, top: number): [number, number][] => [
    [x - 1, foot],
    [x - 0.8, top - 3.3],
    [x - 1.1, top - 3.1],
    [x - 1.1, top - 2.7],
    [x - 0.7, top - 2.6],
    [x - 0.6, top - 0.5],
    [x - 0.9, top - 0.4],
    [x - 0.9, top + 0.2],
    [x - 0.35, top + 0.2],
    [x, top + 0.9],
    [x + 0.35, top + 0.2],
    [x + 0.9, top + 0.2],
    [x + 0.9, top - 0.4],
    [x + 0.6, top - 0.5],
    [x + 0.7, top - 2.6],
    [x + 1.1, top - 2.7],
    [x + 1.1, top - 3.1],
    [x + 0.8, top - 3.3],
    [x + 1, foot],
  ];
  /** A stone post at the edge of a quay, its head at (x, top). */
  const post = (x: number, foot: number, top: number, side: 1 | -1): [number, number][] => [
    [x - side * 0.9, foot],
    [x - side * 0.75, top - 0.5],
    [x - side * 0.95, top - 0.4],
    [x - side * 0.95, top + 0.1],
    [x - side * 0.35, top + 0.6],
    [x + side * 0.25, top + 0.1],
    [x + side * 0.25, top - 0.4],
    [x + side * 0.05, top - 0.5],
    [x + side * 0.1, foot],
  ];
  return {
    id: 'le-canal',
    rev: 2,
    world: 5,
    name: 'Le canal',
    concept: 'La raideur',
    brief:
      'La ville haute domine le quai de sept mètres, et le canal est large : cinquante-six mètres, à franchir en montant. Deux vieilles piles sont restées dans l’eau, chacune coiffée de sa tour de pierre ; sur chaque quai, un pylône. Les péniches passent entre les piles : rien ne doit descendre sous le tablier. Le pont sera donc pendu à des câbles, et le chantier n’en livre que trente-deux. C’est un autobus de 12,9 tonnes qui s’y engage. Un câble ne casse pas facilement. Mais il s’allonge.',
    terrain: [
      // The street climbs to the low quay at the slope of the bridge: the foot of the ramp is on the ground.
      points([-120, -1], [-8, -1], [0, 0], [0, -80], [-120, -80]),
      quay(CANAL.length, CANAL.rise, 'right'),
      points([0, -6], [CANAL.length, -6], [CANAL.length, -80], [0, -80]),
      // The piers: their heads lie just under the line of the road.
      points([first - 1, canalRoad(first - 1) - 0.04], [first + 1, canalRoad(first + 1) - 0.04], [first + 1.5, -6.5], [first - 1.5, -6.5]),
      points([second - 1, canalRoad(second - 1) - 0.04], [second + 1, canalRoad(second + 1) - 0.04], [second + 1.5, -6.5], [second - 1.5, -6.5]),
    ],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry', 'masonry'],
    backdrop: [tower(first, 1.6, 10), tower(second, 4.6, 13), post(0, -0.2, 5, 1), post(CANAL.length, 6.8, 12, -1)].map((shape) => points(...shape)),
    course: [
      [-140, -1],
      [-8, -1],
      [0, 0],
      [CANAL.length, CANAL.rise],
      [200, CANAL.rise],
    ],
    anchors,
    vehicles: [bus(-16, 72), car(-28, 63)],
    bounds: { minX: -100, maxX: 170, minY: -40, maxY: 50 },
    view: viewBox(-22, 74, -8, 16),
    water: { level: -2.2, waveAmp: 0.04, waveLength: 9, wavePeriod: 3.4 },
    noBuild: [{ x1: first + 1.6, y1: -6, x2: second - 1.6, y2: 1.4, label: 'Chenal des péniches' }],
    materials: ['road', 'steel', 'cable'],
    // A cable for each of the 25 joints, and seven more: not enough to hold every joint twice.
    limits: { cable: { pieces: 32 } },
    budget: 62500,
    expertBudget: 54000,
    hints: [
      'Trace le tablier en trois traits : du quai à la première pile, d’une pile à l’autre, puis jusqu’au quai haut. Tends ensuite un câble vers chaque joint, depuis l’ancrage qui le tient le plus droit : la tête de la tour la plus proche, ou le pylône du quai pour les deux joints voisins de chaque quai. Teste, et regarde le tablier sous les roues de l’autobus : où s’enfonce-t-il le plus ?',
      'Un câble est un ressort. Plus il est long, plus il s’allonge ; et plus il est couché, plus le tablier descend pour chaque centimètre dont il s’allonge. Près d’une tour, un joint descend de 2 cm sous l’autobus ; au milieu de la grande travée, de 10 cm, et le tablier casse. Deux câbles sur le même joint se partagent l’effort : chacun s’allonge deux fois moins. Chaque tour porte un second ancrage, trois mètres sous sa tête. Mais tu n’as que trente-deux câbles : un par joint, et sept de plus. Cherche les joints les plus mous.',
      'Un câble vers chaque joint, depuis l’ancrage qui le tient le plus droit. Puis un second câble, depuis l’ancrage voisin, pour les sept joints dont le câble est le plus couché : celui qui est à 6 m du quai bas ; les quatre du milieu de la grande travée, de 8 à 14 m de la première tour ; et ceux qui sont à 6 et 8 m du quai haut. Pour l’étoile d’économie, ne double que les quatre plus mous : ceux dont le câble est à la fois long et couché.',
    ],
    solution: canalBridge(canalFlat(45)),
    failTips: {
      bending:
        'Le tablier s’est plié jusqu’à se briser. Regarde où : c’est là que ses câbles sont les plus longs et les plus couchés. Ils n’ont pas cassé, ils se sont allongés, et le joint est descendu plus bas que ses voisins. Donne-lui un second câble, depuis un autre ancrage : à deux, ils s’allongent deux fois moins.',
      tension: 'Un câble a cédé. Plus un câble est couché, plus il doit tirer fort pour porter le même poids. Donne au joint un second câble, depuis un autre ancrage, pour partager l’effort.',
    },
    lesson: 'raideur',
    ...sky.clear(),
    theme: 'city',
  };
}

/** A platform of masonry, one metre thick, from far beyond the view to its edge: a viaduct above the street. */
const slab = (edge: number, top: number, side: 'left' | 'right'): { x: number; y: number }[] =>
  side === 'left' ? points([edge - 120, top], [edge, top], [edge, top - 1], [edge - 120, top - 1]) : points([edge, top], [edge + 120, top], [edge + 120, top - 1], [edge, top - 1]);

/** A stone pier from its top down into the ground, a little wider at its foot. */
export const pier = (x1: number, x2: number, top: number, foot: number): { x: number; y: number }[] => points([x1, top], [x2, top], [x2 + 0.5, foot], [x1 - 0.5, foot]);

/** The viaduct: its length, and the three plinths in the valley (abscissa of their axis, height of their top), m. */
const VIADUCT_SPAN = 120;
const VIADUCT_PLINTHS: [number, number][] = [
  [30, -16],
  [60, -24],
  [90, -16],
];
/** Where a strut leaves each retaining wall, under the road, m. */
const VIADUCT_WALL = -10;

/** How the viaduct is built: the reference, or the reference with something changed. */
export interface ViaductPlan {
  /** Legs of each pier: two, four metres apart, or a single file of bars on the axis of its plinth. */
  legs?: 1 | 2;
  /** Height of a panel, m: what a leg is cut into. Four by default; five is what one stroke gives. */
  panel?: number;
  /** A rung of steel between the two legs at every joint. */
  rungs?: boolean;
  /** Two cables crossed in every panel; `'below'` leaves the top panel of each pier without. */
  ties?: boolean | 'below';
  /** From each leg, a strut of girder up to the road: how far it reaches, and how far under the road it leaves the leg (the nearest joint). Six and eight by default: a straight strut; one that reaches further than it rises vaults. */
  knees?: false | { reach?: number; under?: number };
  /** From each wall, a strut of girder up to the road this far from the bank: eight metres by default. */
  walls?: false | number;
}

/**
 * Three lattice piers under one girder. Each pier is two legs of steel bars, a rung between them at
 * every joint, and two cables crossed in every panel. The girder runs along the whole road; a strut
 * leaves each leg eight metres under it and meets it six metres further, and one leaves each wall,
 * so that the girder is never more than fourteen metres from a support to the next.
 */
export function viaductBridge(anchors: { x: number; y: number }[], plan: ViaductPlan = {}): Blueprint {
  const L = VIADUCT_SPAN;
  const panel = plan.panel ?? 4;
  const b = new Blueprint(anchors).road(0, 0, L, 0);
  b.add('girder', 0, 0, L, 0);
  for (const [at, foot] of VIADUCT_PLINTHS) {
    const legs = plan.legs === 1 ? [at] : [at - 2, at + 2];
    const levels: number[] = [];
    for (let y = foot; y < 0; y += panel) levels.push(y);
    levels.push(0);
    const panels = levels.length - 1;
    for (const x of legs) for (let i = 0; i < panels; i++) b.steel([x, levels[i]], [x, levels[i + 1]]);
    if (legs.length === 2) {
      const [l, r] = legs;
      if (plan.rungs !== false) for (const y of levels.slice(1, -1)) b.steel([l, y], [r, y]);
      const tied = plan.ties === false ? 0 : plan.ties === 'below' ? panels - 1 : panels;
      for (let i = 0; i < tied; i++) b.cable([l, levels[i]], [r, levels[i + 1]]).cable([r, levels[i]], [l, levels[i + 1]]);
    }
    if (plan.knees !== false) {
      const reach = plan.knees?.reach ?? 6;
      const under = plan.knees?.under ?? 8;
      // The joint of the leg nearest to that depth.
      const from = levels.slice(1, -1).reduce((best, y) => (Math.abs(y + under) < Math.abs(best + under) ? y : best));
      // From the road down to the leg: a strut that vaults is the same curve as from the leg up, its pieces in the order in which they can be laid one by one.
      b.add('girder', legs[0] - reach, 0, legs[0], from);
      b.add('girder', legs[legs.length - 1] + reach, 0, legs[legs.length - 1], from);
    }
  }
  if (plan.walls !== false) {
    const reach = plan.walls ?? 8;
    b.add('girder', reach, 0, 0, VIADUCT_WALL);
    b.add('girder', L - reach, 0, L, VIADUCT_WALL);
  }
  return b;
}

function leViaduc(): LevelDef {
  const L = VIADUCT_SPAN;
  const anchors = points([0, 0], [L, 0], [0, VIADUCT_WALL], [L, VIADUCT_WALL], ...VIADUCT_PLINTHS.flatMap(([x, y]): [number, number][] => [[x - 2, y], [x, y], [x + 2, y]]));
  return {
    id: 'le-viaduc',
    rev: 2,
    world: 5,
    name: 'Le viaduc',
    concept: 'Les piles hautes',
    brief:
      'Cent vingt mètres d’une colline à l’autre, trente mètres au-dessus des toits : le viaduc qui manquait à la ville haute. Trois socles de pierre attendent dans la vallée, entre les maisons. Sur chacun, une pile d’acier à monter : 16 m sur les côtés, 24 m au milieu. Or une barre d’acier ne dépasse pas 5 m : une pile, ce sont des barres mises bout à bout, qui plient à chaque joint si rien ne les tient. La poutre est comptée : 210 m, de quoi doubler le tablier et lancer quelques béquilles, pas de quoi faire les piles. Un autobus et un camion vont s’y suivre.',
    terrain: [
      quay(0, 0, 'left'),
      quay(L, 0, 'right'),
      // The valley: its floor thirty metres under the road, and two terraces of houses on each side, behind their retaining walls.
      points([0, -30], [L, -30], [L, -80], [0, -80]),
      points([0, -16], [20, -16], [20, -22], [42, -22], [42, -30], [0, -30]),
      points([L, -16], [100, -16], [100, -22], [78, -22], [78, -30], [L, -30]),
      pier(26, 34, -16, -22),
      pier(56, 64, -24, -30),
      pier(86, 94, -16, -22),
    ],
    groundStyles: ['masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry'],
    openGap: true,
    anchors,
    vehicles: [bus(-8, L + 14), truck(-38, L + 3)],
    bounds: { minX: -80, maxX: L + 80, minY: -44, maxY: 40 },
    view: viewBox(-12, L + 12, -32, 16),
    axis: L / 2,
    noBuild: [
      { x1: 44, y1: -30, x2: 54, y2: -24.5, label: 'Gabarit du tramway' },
      { x1: 70, y1: -30, x2: 78, y2: -3, label: 'Clocher classé' },
    ],
    materials: ['road', 'steel', 'cable', 'girder'],
    limits: { girder: { metres: 210 } },
    budget: 312000,
    expertBudget: 262000,
    hints: [
      'Pose le tablier et double-le d’une poutre, d’une rive à l’autre. Puis monte une pile d’une seule file de barres sur un socle, et teste : elle plie à ses joints avant même que l’autobus n’arrive. Donne-lui une seconde jambe, à 4 m de la première, et une traverse d’acier à chaque joint : c’est une échelle, et une échelle se couche.',
      'Dans chaque panneau de l’échelle, tends deux câbles en croix : ce sont eux qui l’empêchent de se coucher, les traverses qui tiennent les jambes écartées. Et monte les jambes par barres de 4 m : une barre de 5 m flambe dès 144 kN, une de 4 m tient 225 kN. Or quand l’autobus passe au-dessus d’une jambe, elle le porte presque seule.',
      'La poutre ne franchit seule qu’une douzaine de mètres sous un autobus, et il y en a 26 d’une pile à l’autre. De chaque jambe, à 8 m sous la route, lance une poutre vers le joint du tablier situé 6 m plus loin : une béquille, qui vient le soutenir. De chaque mur, à 10 m sous la route, une autre vers le joint situé à 8 m de la rive. Avec le Miroir, la moitié du viaduc se trace toute seule.',
    ],
    solution: viaductBridge(anchors).build(),
    failTips: {
      buckling:
        'Une barre a flambé. Si c’est une traverse ou une jambe d’une pile sans croix de câbles, la pile s’est couchée : croise deux câbles dans chaque panneau. Si c’est une jambe de 5 m sous l’autobus, elle est trop longue : monte les jambes par barres de 4 m, tenues à chaque joint.',
      bending:
        'La poutre a plié. Si une pile s’est pliée avant elle, comme une chaîne, c’est qu’elle n’a qu’une file de barres, ou pas de croix : deux jambes, une traverse à chaque joint, deux câbles croisés dans chaque panneau. Sinon, la poutre va trop loin d’un appui au suivant : lance une béquille de chaque jambe et de chaque mur.',
    },
    lesson: 'piles',
    ...sky.cloudy(),
    theme: 'city',
  };
}

/** The elevated metro: its length, its slope, and how far under the mouth of the tunnel the boulevard lies, m. */
const METRO_SPAN = 120;
const METRO_GRADE = 0.05;
const METRO_STREET = -5;
/** The street that crosses the boulevard and the canal: from kerb to kerb, from quay to quay, m. */
const METRO_STREET_CROSSING: [number, number] = [28, 40];
const METRO_CANAL: [number, number] = [70, 90];
/** Where a pier may stand: the foundations along the boulevard, clear of the street and of the canal. */
const METRO_FOUNDATIONS = [4, 10, 16, 24, 44, 50, 56, 62, 66, 94, 100, 106, 112];

/** Height of the track at abscissa x: it climbs five centimetres per metre. */
export const metroY = (x: number): number => Math.round(METRO_GRADE * x * 1000) / 1000;

/** A pier of the elevated metro: on the foundation at `at`, a column, or two arms that reach the track so many metres behind and ahead. */
export interface MetroPier {
  at: number;
  back: number;
  ahead: number;
}

const column = (at: number): MetroPier => ({ at, back: 0, ahead: 0 });
const vee = (at: number, back = 4, ahead = back): MetroPier => ({ at, back, ahead });

/** The piers of the reference: a V on each side of the street and of the canal, its arm twice as long over the water. */
const METRO_PIERS: MetroPier[] = [column(10), vee(24), vee(44), column(56), vee(66, 4, 8), vee(94, 8, 4), vee(106)];

/** How the elevated metro is built: the reference, or the reference with something changed. */
export interface MetroPlan {
  piers?: MetroPier[];
  /** The girder under the track, from the tunnel to the station. */
  girder?: boolean;
}

/**
 * One girder under the track, from the mouth of the tunnel to the station, and its piers: columns of
 * girder, or piers in V whose two arms leave the same foundation and hold the track at two points.
 */
export function metroLine(anchors: { x: number; y: number }[], plan: MetroPlan = {}): Blueprint {
  const L = METRO_SPAN;
  const b = new Blueprint(anchors).road(0, 0, L, metroY(L));
  if (plan.girder !== false) b.add('girder', 0, 0, L, metroY(L));
  for (const p of plan.piers ?? METRO_PIERS) {
    if (!p.back && !p.ahead) b.add('girder', p.at, METRO_STREET, p.at, metroY(p.at));
    if (p.back) b.add('girder', p.at, METRO_STREET, p.at - p.back, metroY(p.at - p.back));
    if (p.ahead) b.add('girder', p.at, METRO_STREET, p.at + p.ahead, metroY(p.at + p.ahead));
  }
  return b;
}

function leMetroAerien(): LevelDef {
  const L = METRO_SPAN;
  const top = metroY(L);
  const [kerb1, kerb2] = METRO_STREET_CROSSING;
  const [quay1, quay2] = METRO_CANAL;
  const anchors = points([0, 0], [L, top], ...METRO_FOUNDATIONS.map((x): [number, number] => [x, METRO_STREET]));
  return {
    id: 'le-metro-aerien',
    rev: 2,
    world: 5,
    name: 'Le métro aérien',
    concept: 'Le train de charges',
    brief:
      'La ligne sort de terre au pied de la butte et grimpe vers la station aérienne : 120 m à 5 %, le long du terre-plein du boulevard, par-dessus une rue, puis le canal. Une rame de trois voitures va s’y engager : 44 tonnes, 36 m de long, elle charge trois travées à la fois. Sous la voie, une poutre d’un seul tenant ; sous la poutre, des piles, là où le terre-plein offre une fondation. Il n’y en a ni dans la rue ni dans le canal. Or, sous la rame, la poutre franchit douze mètres à l’aise, seize de justesse, et casse à vingt.',
    terrain: [
      quay(0, 0, 'left'),
      slab(L, top, 'right'),
      // The boulevard, five metres under the mouth of the tunnel, and the canal that cuts it.
      points([0, METRO_STREET], [quay1, METRO_STREET], [quay1, -9], [quay2, -9], [quay2, METRO_STREET], [L + 120, METRO_STREET], [L + 120, -80], [0, -80]),
    ],
    groundStyles: ['masonry', 'masonry', 'masonry'],
    openGap: true,
    course: [
      [-120, 0],
      [0, 0],
      [L, top],
      [L + 140, top],
    ],
    anchors,
    vehicles: [metro(-6.6, L + 44, 3)],
    finish: L + 6,
    bounds: { minX: -80, maxX: L + 80, minY: -40, maxY: 40 },
    view: viewBox(-22, L + 14, -10, 38),
    water: { level: -6.6, waveAmp: 0.03, waveLength: 8, wavePeriod: 3.6 },
    noBuild: [
      { x1: kerb1, y1: METRO_STREET, x2: kerb2, y2: 0.7, label: 'Gabarit de la rue' },
      { x1: quay1, y1: -9, x2: quay2, y2: -3, label: 'Gabarit des péniches' },
    ],
    materials: ['road', 'steel', 'cable', 'girder'],
    budget: 260000,
    expertBudget: 215000,
    hints: [
      'Trace le tablier d’un trait, de la sortie du tunnel à la station, et double-le d’une poutre : elle suit la pente. Puis dresse une colonne de poutre sur les fondations voisines de la rue et du canal, et teste. La poutre casse au-dessus de la rue : vingt mètres d’une colonne à l’autre, c’est trop.',
      'Pas de fondation dans la rue : c’est à la pile d’écarter les bras. D’une même fondation, lance deux poutres inclinées vers la voie, l’une 4 m en arrière, l’autre 4 m en avant : une pile en V. La voie est soutenue en deux points au lieu d’un, et il ne reste que 12 m à franchir au-dessus de la rue.',
      'Une pile en V sur chacune des deux fondations qui bordent la rue (à 24 et 44 m du tunnel), et sur les deux qui bordent le canal (à 66 et 94 m) : là, le bras qui s’avance au-dessus de l’eau est deux fois plus long, 8 m, et il ne reste que 12 m entre les deux. Une colonne à 10 m et une à 56 m ; après le canal, un dernier V à 106 m. Nulle part la poutre ne franchit plus de 12 m.',
    ],
    solution: metroLine(anchors).build(),
    failTips: {
      bending:
        'La poutre a plié. Regarde où. Au milieu d’une travée : elle va trop loin d’un appui au suivant ; rapproche-les par une pile en V, ou allonge un bras. Au-dessus d’un appui : la rame charge les deux travées voisines à la fois ; raccourcis-les.',
    },
    lesson: 'train',
    ...sky.clear(),
    theme: 'city',
  };
}

/** Two decks over the river: its width, the height of the track above the road, the axes of its three piers, m. */
const DECKS_SPAN = 96;
const DECKS_HEIGHT = 5;
const DECKS_PIERS = [24, 48, 72];
/** Where the road is held: the quays, and each pier at its axis and two metres on either side. */
export const DECKS_HELD = [0, ...DECKS_PIERS.flatMap((x) => [x - 2, x, x + 2]), DECKS_SPAN];

/** How the bridge of two decks is built: the reference, or the reference with something changed. */
export interface DecksPlan {
  /** A post of steel under every joint of the track. */
  posts?: boolean;
  /** A cable from every joint of the road up to the joint of the track four metres nearer the closest support. */
  ties?: boolean;
  /**
   * Where a tie stops: at the first support it meets, the edge of a pier (the reference), or, `over`,
   * four metres on whatever it passes: the ties next to a pier then go over its edge to its axis.
   */
  reach?: 'support' | 'over';
  /** The joints of the road this far from the middle of a span, or less, are tied both ways, m; -1 for none. Two by default. */
  crossed?: number;
  /**
   * Which posts of each pier are held half-way up by a strut from the foot of a neighbour: those on
   * its `edges` (the reference: two struts from the foot of the post on its axis), the one on its
   * `axis` (two struts from the feet of the posts on its edges), or `none`.
   */
  braced?: 'edges' | 'axis' | 'none';
  /** Height at which a strut holds its post, m: three by default, three metres of bar under it and two above. */
  heldAt?: number;
}

/**
 * Two decks and what joins them. A post under every joint of the track; from every joint of the
 * road, a cable up to the joint of the track four metres nearer the closest support, and in the
 * middle of each span one each way. On each pier, the two posts that stand on its edges, where the
 * cables of half a span arrive, are held half-way up by a strut from the foot of the post between them.
 */
export function twoDecks(anchors: { x: number; y: number }[], plan: DecksPlan = {}): Blueprint {
  const L = DECKS_SPAN;
  const H = DECKS_HEIGHT;
  const b = new Blueprint(anchors).road(0, 0, L, 0).road(0, H, L, H);
  // The struts first: a post that passes through the head of one is cut there, as the game cuts it when the strut is drawn.
  if (plan.posts !== false && plan.braced !== 'none') {
    const at = plan.heldAt ?? 3;
    for (const x of DECKS_PIERS) {
      if (plan.braced === 'axis') b.steel([x - 2, 0], [x, at], [x + 2, 0]);
      else b.steel([x, 0], [x - 2, at]).steel([x, 0], [x + 2, at]);
    }
  }
  if (plan.posts !== false) for (let x = 2; x < L; x += 2) b.steel([x, 0], [x, H]);
  if (plan.ties === false) return b;
  const crossed = plan.crossed ?? 2;
  const mids: number[] = [];
  for (let i = 0; i + 1 < DECKS_HELD.length; i++) if (DECKS_HELD[i + 1] - DECKS_HELD[i] > 4) mids.push((DECKS_HELD[i] + DECKS_HELD[i + 1]) / 2);
  for (let x = 2; x < L; x += 2) {
    if (DECKS_HELD.includes(x)) continue;
    const support = DECKS_HELD.reduce((a, s) => (Math.abs(s - x) < Math.abs(a - x) ? s : a));
    const towards = Math.sign(support - x);
    const ways = mids.some((m) => Math.abs(x - m) <= crossed) ? [towards, -towards] : [towards];
    for (const way of ways) {
      const to = x + way * 4;
      // No further than the support it leans towards; or, over the edge of a pier, no further than a quay.
      const stop = plan.reach === 'over' ? Math.max(0, Math.min(L, to)) : way === towards && Math.abs(support - x) < 4 ? support : to;
      b.cable([x, 0], [stop, H]);
    }
  }
  return b;
}

function deuxEtages(): LevelDef {
  const L = DECKS_SPAN;
  const H = DECKS_HEIGHT;
  const anchors = points([0, 0], [L, 0], [0, H], [L, H], ...DECKS_PIERS.flatMap((x): [number, number][] => [[x - 2, 0], [x, 0], [x + 2, 0]]));
  return {
    id: 'deux-etages',
    rev: 2,
    world: 5,
    name: 'Deux étages',
    concept: 'La descente de charges',
    brief:
      'Le plus grand chantier de la ville : la route franchit le fleuve d’un quai à l’autre, 96 m sur trois piles, et le métro passe 5 m au-dessus, d’un viaduc à l’autre. Une rame de 44 tonnes en haut, une camionnette et une voiture en bas ; dessous, rien : les péniches passent. Tout ce poids doit trouver son chemin jusqu’aux piles sans jamais descendre plus bas que la route. Il ne reste qu’un endroit où bâtir : entre les deux tabliers.',
    terrain: [
      quay(0, 0, 'left'),
      quay(L, 0, 'right'),
      // The river is deep: what shows under the bridge is water, and the lights of the city in it.
      points([0, -20], [L, -20], [L, -80], [0, -80]),
      slab(0, H, 'left'),
      slab(L, H, 'right'),
      ...DECKS_PIERS.map((x) => pier(x - 3, x + 3, 0, -20.5)),
    ],
    groundStyles: ['masonry', 'masonry', 'earth', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry'],
    anchors,
    vehicles: [{ ...metro(-6.6, L + 44, 3, 1.5), y: H }, { ...van(-6, L + 14), y: 0 }, { ...car(-16, L + 7), y: 0 }],
    boats: [{ type: 'barge', x: 36, time: 9 }],
    bounds: { minX: -80, maxX: L + 80, minY: -40, maxY: 40 },
    view: viewBox(-12, L + 12, -10, 26),
    axis: L / 2,
    water: { level: -5.5, waveAmp: 0.05, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'steel', 'cable'],
    budget: 176000,
    expertBudget: 158000,
    hints: [
      'Trace les deux tabliers, puis un poteau d’acier sous chaque joint de la voie : avec la Série, un seul geste le long de la route suffit. Teste : la route plie avant même qu’un véhicule n’arrive. Les poteaux ont fait descendre le poids de la voie sur la route, et la route n’a rien sous elle.',
      'Le poids ne peut pas descendre tout droit : il doit aller de côté, jusqu’à une pile. Suspends chaque joint de la route, par un câble, au joint de la voie situé 4 m plus près de l’appui le plus proche. De là un poteau le redescend sur la route, un autre câble le reprend : de câble en poteau, le poids gagne la pile. Trace un câble, et la Série répète le même à chaque joint.',
      'Trois précisions. Sur les bords des piles, là où arrivent les câbles de toute une demi-travée, le poteau de 5 m flambe : tiens-le à mi-hauteur par une barre d’acier partie du pied du poteau voisin, celui du milieu de la pile. Deux barres courtes valent mieux qu’une longue. Au milieu de chaque travée, croise les câbles : tant que la rame n’est que d’un côté, le poids part vers l’autre. Et à 2 m d’un appui, le câble monte vers lui sans le dépasser.',
    ],
    solution: twoDecks(anchors).build(),
    failTips: {
      buckling:
        'Un poteau a flambé. S’il est debout sur une pile, c’est là qu’arrivent les câbles de toute une demi-travée : près de 200 kN, plus qu’une barre d’acier de 5 m n’en tient. Tiens-le à mi-hauteur : une barre d’acier, du pied du poteau voisin jusqu’à lui, à 3 m de haut, en fait deux barres courtes.',
      bending:
        'Un tablier a plié : l’un de ses joints n’est tenu par rien. Sous la voie, il faut un poteau à chaque joint. Sur la route, un câble à chaque joint, qui monte vers la voie du côté de l’appui le plus proche ; et au milieu d’une travée, deux, un de chaque côté.',
    },
    lesson: 'descente',
    ...sky.clear(),
    theme: 'citynight',
  };
}

/** The elevated line: its length and its slope; the street under the boulevard, and the quays; the river and its island; m. */
const LINE_SPAN = 200;
const LINE_GRADE = 0.04;
const LINE_STREET = -5;
const LINE_RIVER: [number, number] = [64, 136];
const LINE_ISLAND = 100;
/** Height of the springings of the arches: a metre under the quays, on their walls and on the island. */
const LINE_FOOT = -6;
/** The street that crosses the boulevard, and the listed front that nothing may touch, from one side to the other. */
const LINE_STREET_CROSSING: [number, number] = [24, 36];
const LINE_LISTED: [number, number] = [160, 172];
/** Where a pier may stand on the two banks. */
const LINE_FOUNDATIONS = [8, 14, 20, 40, 46, 54, 146, 150, 156, 176, 182, 190];

/** Height of the track of the elevated line at abscissa x: it climbs four centimetres per metre. */
export const lineY = (x: number): number => Math.round(LINE_GRADE * x * 1000) / 1000;

/** How the elevated line is built: the reference, or the reference with something changed. */
export interface LinePlan {
  /** The piers on the two banks; the reference by default. */
  piers?: MetroPier[];
  /** The girder under the track, from the tunnel to the station. */
  girder?: boolean;
  /** The two arches over the river, from each quay to the island. */
  arches?: boolean;
  /** The posts that stand on the arches, wherever they pass no more than five metres under the track. */
  posts?: boolean;
  /** What stands on the island: two arms that reach the track four metres on either side (the reference), or a column. */
  island?: 'vee' | 'column' | 'none';
  /** A column at each end of the river, from the wall of the quay to the track. */
  quays?: boolean;
}

/** The piers of the reference on the two banks: a V on each side of the street, and on each side of the listed front. */
const LINE_PIERS: MetroPier[] = [column(8), vee(20), vee(40), column(54), column(146), vee(156), vee(176), column(190)];

/**
 * The elevated line. One girder under the track from end to end. On the banks, columns and piers in
 * V. Over the river, two arches of girder that spring from the walls of the quays and from the
 * island and rise to touch the track in the middle of each arm of the river; a post of steel
 * stands on each of their joints that is no more than five metres under the track. On the island,
 * a pier in V; at each end of the river, a column on the wall of the quay.
 */
export function elevatedLine(anchors: { x: number; y: number }[], plan: LinePlan = {}): Blueprint {
  const L = LINE_SPAN;
  const [q1, q2] = LINE_RIVER;
  const b = new Blueprint(anchors).road(0, 0, L, lineY(L));
  if (plan.girder !== false) b.add('girder', 0, 0, L, lineY(L));
  for (const p of plan.piers ?? LINE_PIERS) {
    if (!p.back && !p.ahead) b.add('girder', p.at, LINE_STREET, p.at, lineY(p.at));
    if (p.back) b.add('girder', p.at, LINE_STREET, p.at - p.back, lineY(p.at - p.back));
    if (p.ahead) b.add('girder', p.at, LINE_STREET, p.at + p.ahead, lineY(p.at + p.ahead));
  }
  if (plan.quays !== false) for (const x of [q1, q2]) b.add('girder', x, LINE_FOOT, x, lineY(x));
  if (plan.arches !== false) {
    for (const [from, to] of [
      [q1, LINE_ISLAND],
      [LINE_ISLAND, q2],
    ]) {
      const crown = (from + to) / 2;
      const before = b.members.length;
      // From the track down to each springing: the same curve as from the springing up, its pieces in the order in which they can be laid one by one.
      b.add('girder', crown, lineY(crown), from, LINE_FOOT);
      b.add('girder', crown, lineY(crown), to, LINE_FOOT);
      if (plan.posts === false) continue;
      for (const m of b.members.slice(before)) {
        const gap = lineY(m.x2) - m.y2;
        if (gap > 0.3 && gap <= 5) b.steel([m.x2, m.y2], [m.x2, lineY(m.x2)]);
      }
    }
  }
  if (plan.island === 'column') b.add('girder', LINE_ISLAND, LINE_FOOT, LINE_ISLAND, lineY(LINE_ISLAND));
  else if (plan.island !== 'none') b.add('girder', LINE_ISLAND, LINE_FOOT, LINE_ISLAND - 4, lineY(LINE_ISLAND - 4)).add('girder', LINE_ISLAND, LINE_FOOT, LINE_ISLAND + 4, lineY(LINE_ISLAND + 4));
  return b;
}

function laLigneAerienne(): LevelDef {
  const L = LINE_SPAN;
  const top = lineY(L);
  const [q1, q2] = LINE_RIVER;
  const [kerb1, kerb2] = LINE_STREET_CROSSING;
  const [front1, front2] = LINE_LISTED;
  const anchors = points(
    [0, 0],
    [L, top],
    ...LINE_FOUNDATIONS.map((x): [number, number] => [x, LINE_STREET]),
    [q1, LINE_FOOT],
    [LINE_ISLAND, LINE_FOOT],
    [q2, LINE_FOOT],
  );
  return {
    id: 'la-ligne-aerienne',
    rev: 2,
    world: 5,
    name: 'La ligne aérienne',
    concept: 'La traversée de la ville',
    brief:
      'La ligne traverse toute la ville : deux cents mètres, de la sortie du tunnel à la station haute, huit mètres plus haut, d’une seule pente à 4 %. Trois quartiers, trois chantiers. Le boulevard, où une rue doit rester ouverte. Le fleuve, soixante-douze mètres d’eau et une île au milieu : aucun appui ailleurs que sur elle et sur les murs des quais. Le vieux quartier, où la voie passe au-dessus d’une façade classée que rien ne doit toucher. Une seule poutre sous la voie, d’un bout à l’autre ; à toi de la porter. La rame de 44 tonnes charge trois travées à la fois.',
    terrain: [
      quay(0, 0, 'left'),
      slab(L, top, 'right'),
      // The boulevard and the old quarter, five metres under the mouth of the tunnel; the river between them, and its island.
      points([0, LINE_STREET], [q1, LINE_STREET], [q1, -16], [LINE_ISLAND - 5, -16], [LINE_ISLAND - 4, LINE_FOOT], [LINE_ISLAND + 4, LINE_FOOT], [LINE_ISLAND + 5, -16], [q2, -16], [q2, LINE_STREET], [L + 120, LINE_STREET], [L + 120, -80], [0, -80]),
    ],
    groundStyles: ['masonry', 'masonry', 'masonry'],
    openGap: true,
    course: [
      [-120, 0],
      [0, 0],
      [L, top],
      [L + 140, top],
    ],
    anchors,
    vehicles: [metro(-6.6, L + 44, 3)],
    boats: [{ type: 'barge', x: 82, time: 14 }],
    finish: L + 6,
    bounds: { minX: -80, maxX: L + 80, minY: -40, maxY: 50 },
    view: viewBox(-22, L + 14, -12, 40),
    water: { level: -7, waveAmp: 0.04, waveLength: 9, wavePeriod: 3.6 },
    noBuild: [
      { x1: kerb1, y1: LINE_STREET, x2: kerb2, y2: 0.7, label: 'Gabarit de la rue' },
      { x1: front1, y1: LINE_STREET, x2: front2, y2: 4.4, label: 'Façade classée' },
    ],
    materials: ['road', 'steel', 'cable', 'girder'],
    budget: 505000,
    expertBudget: 440000,
    hints: [
      'Trace le tablier d’un trait, du tunnel à la station, et double-le d’une poutre : elle suit la pente. Sur les deux rives, fais comme pour le métro aérien : une pile en V de chaque côté de la rue, et de chaque côté de la façade classée ; une colonne là où il reste plus de 12 m sans appui.',
      'Au-dessus du fleuve, aucune pile ne peut écarter les bras assez loin : 36 m de chaque quai à l’île. Lance une poutre du pied du mur de quai vers le joint de la voie situé au milieu du bras d’eau, 18 m plus loin : elle se cintre et vient toucher la voie. Une autre depuis l’île : voilà un arc. Puis, avec la Série, un poteau d’acier sur chaque joint de l’arc, jusqu’à la voie.',
      'Sur les rives : colonnes à 8, 54, 146 et 190 m ; piles en V (4 m de chaque côté) à 20, 40, 156 et 176 m. Sur chaque quai, une colonne du mur jusqu’à la voie. Deux arcs, du quai à l’île et de l’île à l’autre quai, chacun en deux poutres qui se rejoignent sous la voie au milieu de l’eau ; des poteaux là où l’arc passe à moins de 5 m sous la voie. Sur l’île, pas de colonne : une pile en V, elle aussi.',
    ],
    solution: elevatedLine(anchors).build(),
    failTips: {
      bending:
        'La poutre a plié. Au milieu d’une travée : elle va trop loin d’un appui au suivant ; rapproche-les. Au-dessus d’une colonne, entre deux arcs : un appui trop raide, seul entre des appuis qui plient, attire toute la charge ; remplace-le par une pile en V, qui la prend en deux points.',
    },
    lesson: 'train',
    ...sky.clear(),
    theme: 'city',
  };
}

export const CITY_LEVELS = [leCanal, leViaduc, leMetroAerien, deuxEtages, laLigneAerienne];
