import { Blueprint } from '../sim/design';
import type { Design } from '../sim/types';
import { bounds, bus, car, metro, truck, van } from './level-kit';
import { points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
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
    groundStyles: ['masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry', 'masonry'],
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
