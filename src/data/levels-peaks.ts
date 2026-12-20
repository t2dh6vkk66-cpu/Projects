import { Blueprint } from '../sim/design';
import type { Design } from '../sim/types';
import { bus, car, scooter, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── 4. Les sommets ─────────────────────────────

/**
 * A needle of rock standing behind the road, its tip at (x, top): where a carrying cable is hung.
 * It leans back from the edge of the gorge, which lies on the side `side` points to.
 */
function needle(x: number, top: number, side: 1 | -1): { x: number; y: number }[] {
  // Across, in metres from the tip, and up, as a share of its height: the last points are under the ground.
  const shape: [number, number][] = [
    [-9.5, -0.78],
    [-9, -0.3],
    [-7.6, -0.12],
    [-6.6, 0.1],
    [-5.2, 0.16],
    [-4.4, 0.34],
    [-3.3, 0.4],
    [-2.6, 0.58],
    [-1.7, 0.66],
    [-1.2, 0.86],
    [-0.5, 0.93],
    [-0.2, 1],
    [0.3, 1.02],
    [0.7, 0.95],
    [0.9, 0.72],
    [1.3, 0.6],
    [1.35, 0.36],
    [1.7, 0.2],
    [1.75, 0],
    [0.9, -0.2],
    [-0.3, -0.78],
  ];
  return shape.map(([dx, u]) => ({ x: x + side * dx, y: Math.round(u * top * 10) / 10 }));
}

/** Where the hangers of the footbridge meet its deck: every six metres, the middle of the span between two of them. */
export const FOOTBRIDGE_HANGERS = [4, 10, 16, 22, 28, 34, 40, 46, 52, 58];

/**
 * How far from the deck a cable of the footbridge passes at a hanger: 2 m at the two in the middle,
 * then 1, 2, 3 and 4 m more at each one towards the bank, and 5 m more again to its anchor. A cable
 * that carries the same load on every metre hangs in a parabola; these are the points of one that
 * fall on the grid.
 */
export function footbridgeSag(x: number): number {
  const k = Math.round((Math.abs(x - 31) - 3) / 6);
  return 2 + (k * (k + 1)) / 2;
}

function laPasserelle(): LevelDef {
  const anchors = points([0, 0], [62, 0], [-2, 17], [64, 17], [-2, -17], [64, -17]);
  const b = new Blueprint(anchors).road(0, 0, 62, 0);
  // The carrying cable, from needle to needle, and a hanger under each of its joints.
  const up = FOOTBRIDGE_HANGERS.map((x): [number, number] => [x, footbridgeSag(x)]);
  b.cable([-2, 17], ...up, [64, 17]);
  for (const [x, y] of up) b.cable([x, y], [x, 0]);
  // Its mirror image under the deck, from wall to wall, and a tie above each of its joints.
  const down = FOOTBRIDGE_HANGERS.map((x): [number, number] => [x, -footbridgeSag(x)]);
  b.cable([-2, -17], ...down, [64, -17]);
  for (const [x, y] of down) b.cable([x, y], [x, 0]);
  return {
    id: 'la-passerelle',
    rev: 2,
    world: 4,
    name: 'La passerelle',
    concept: 'Le vent',
    brief:
      'Le sentier du refuge bute sur une gorge : soixante-deux mètres de vide, entre deux aiguilles de roche. Trois scooters, c’est léger : un simple ruban de tablier pendu à un câble les porterait. Mais ici le vent souffle en rafales à près de 150 km/h. Il soulève le tablier, le rabat, le secoue. Un câble ne retient que dans un sens…',
    terrain: [
      ground(
        [-56, -10],
        [-28, -3],
        [-16, -3],
        [-4, 0],
        [0, 0],
        [-0.7, -2.4],
        [-2, -8],
        [-2, -21],
        [-1.2, -28],
        [-2, -46],
        [64, -46],
        [63.2, -28],
        [64, -21],
        [64, -8],
        [62.7, -2.4],
        [62, 0],
        [68, 0],
        [88, 5],
      ),
    ],
    backdrop: [needle(-2, 17.2, 1), needle(64, 17.2, -1)],
    course: [
      [-176, -10],
      [-56, -10],
      [-28, -3],
      [-16, -3],
      [-4, 0],
      [0, 0],
      [62, 0],
      [68, 0],
      [88, 5],
      [208, 5],
    ],
    anchors,
    vehicles: [scooter(-18, 97), scooter(-22, 93.5), scooter(-26, 90)],
    bounds: { minX: -100, maxX: 180, minY: -60, maxY: 50 },
    view: viewBox(-30, 100, -20, 20),
    axis: 31,
    materials: ['road', 'wood', 'cable'],
    budget: 56000,
    expertBudget: 47500,
    hints: [
      'Le câble porteur, d’abord : il part du sommet d’une aiguille, descend jusqu’à 2 m du tablier et remonte vers l’autre aiguille, avec un joint tous les 6 m. Un câble chargé sur toute sa longueur prend de lui-même la forme d’une parabole : donne-la-lui d’avance, en le faisant descendre de 5 m, puis de 4, 3, 2 et 1 m. Sous chaque joint, une suspente jusqu’au tablier. Puis teste, et regarde ce que les rafales font de ce pont-là.',
      'Les rafales soulèvent le tablier de près d’un mètre : les suspentes se détendent, puis tout retombe d’un coup, et le pont casse. Un câble ne sait que tirer. Il en faut d’autres, qui tirent vers le bas.',
      'Sous le tablier, le même câble à l’envers : de l’ancrage bas d’une paroi, il monte de 5 m, puis de 4, 3, 2 et 1 m, tous les 6 m, passe à 2 m sous le tablier et redescend vers l’autre paroi. Relie chacun de ses joints au joint du tablier juste au-dessus. Pris entre ses deux câbles, le tablier ne peut plus ni monter ni descendre. Pour l’étoile d’économie : le tablier est raide, faut-il vraiment le retenir à chaque joint ?',
    ],
    solution: b.build(),
    failTips: {
      bending: 'Le tablier s’est plié jusqu’à se briser : le vent l’a soulevé, puis rabattu, et rien ne le retenait par en dessous. Tends sous lui un second câble, image du câble porteur dans un miroir, et relie-le au tablier : celui-là tirera vers le bas.',
      tension: 'Un câble a cédé. Si c’est le câble porteur, regarde le tablier juste avant : le vent l’a soulevé, les suspentes se sont détendues, puis tout est retombé d’un coup. Retiens le tablier par en dessous, avec un second câble qui tire vers le bas. Et laisse pendre tes câbles : plus un câble est creusé, moins il est tendu.',
    },
    lesson: 'vent',
    ...sky.wind(24),
    theme: 'peaks',
  };
}

/**
 * The three gaps of the snowy road: where each begins and ends, the height of the road over it, and
 * how far under the road each of its walls carries a low anchor.
 */
export const SNOW_GAPS = [
  { from: 0, to: 12, y: 0, low: 3 },
  { from: 36, to: 52, y: 4, low: 3 },
  { from: 76, to: 112, y: 8, low: 5 },
];

/** One of the two old bridges: a deck on wooden V's two metres deep, their points joined by a wooden chord that stops short of the walls. */
function oldBridge(b: Blueprint, gap: number): void {
  const { from, to, y } = SNOW_GAPS[gap];
  b.road(from, y, to, y);
  for (let x = from; x < to; x += 2) b.wood([x, y], [x + 1, y - 2], [x + 2, y]);
  for (let x = from + 1; x < to - 1; x += 2) b.wood([x, y - 2], [x + 2, y - 2]);
}

/** Builds an old bridge into its walls: a bar from each low anchor to the end of the chord next to it. */
export function snowTies(b: Blueprint, gap: number, mat: 'wood' | 'steel' = 'wood'): void {
  const { from, to, y, low } = SNOW_GAPS[gap];
  b.add(mat, from, y - low, from + 1, y - 2).add(mat, to, y - low, to - 1, y - 2);
}

/** How far under the road the points of the V's of the great span hang, from a wall to the middle: an arch. */
export const SNOW_ARCH = [4, 4, 3, 3, 2, 2, 1];

/**
 * The great span: a deck on V's whose points hang at `depths` under the road, from each wall to the
 * middle, and a steel chord from point to point, built into the low anchors of the walls when
 * `builtIn`. The V's are in steel; from the `woodFrom`-th from a wall on, in wood.
 */
export function snowSpan(b: Blueprint, depths: number[] = SNOW_ARCH, woodFrom = Infinity, builtIn = true): void {
  const { from, to, y, low } = SNOW_GAPS[2];
  const n = (to - from) / 2;
  const rank = (k: number) => Math.min(k, n - 1 - k);
  const point = (k: number): [number, number] => [from + 2 * k + 1, y - depths[Math.min(rank(k), depths.length - 1)]];
  b.road(from, y, to, y);
  for (let k = 0; k < n; k++) {
    const mat = rank(k) >= woodFrom ? 'wood' : 'steel';
    b.add(mat, from + 2 * k, y, ...point(k)).add(mat, ...point(k), from + 2 * k + 2, y);
  }
  for (let k = 0; k + 1 < n; k++) b.steel(point(k), point(k + 1));
  if (builtIn) b.steel([from, y - low], point(0)).steel(point(n - 1), [to, y - low]);
}

function premiereNeige(): LevelDef {
  const anchors = points(...SNOW_GAPS.flatMap(({ from, to, y, low }): [number, number][] => [[from, y], [to, y], [from, y - low], [to, y - low]]));
  const old = new Blueprint(anchors);
  oldBridge(old, 0);
  oldBridge(old, 1);
  const b = new Blueprint(anchors);
  snowTies(b, 1);
  snowSpan(b);
  return {
    id: 'premiere-neige',
    rev: 2,
    world: 4,
    name: 'Première neige',
    concept: 'Charges réparties',
    brief:
      'Il a neigé toute la nuit sur la route du col : quinze centimètres de neige lourde, soit 150 kg sur chaque mètre de tablier. Cette charge-là ne roule pas. Elle pèse partout à la fois, avant même que la camionnette ne s’engage. Les deux vieux ponts de bois ont tenu tout l’été ; ils sont classés, on n’en retire rien. Plus haut, la gorge attend encore son pont : trente-six mètres d’une paroi à l’autre, sous la même neige.',
    terrain: [
      ground(
        // The gully of the first old bridge, and its frozen stream.
        [0, 0],
        [0, -3.6],
        [1.4, -7.5],
        [4.2, -9],
        [7.6, -9.2],
        [10.4, -7.4],
        [12, -3.6],
        [12, 0],
        // The first climb.
        [16, 0],
        [32, 4],
        // The cleft of the second.
        [36, 4],
        [36, 0.4],
        [36.9, -6],
        [36.4, -12],
        [38.5, -17],
        [49, -17],
        [51.4, -11],
        [51, -5],
        [52, 0.4],
        [52, 4],
        // The second climb.
        [56, 4],
        [72, 8],
        // The gorge.
        [76, 8],
        [76, 2],
        [77.2, -4],
        [76.6, -12],
        [79, -22],
        [84, -27],
        [104, -27],
        [109, -21],
        [111.6, -12],
        [110.8, -4],
        [112, 2],
        [112, 8],
        [126, 8],
        [142, 11],
      ),
    ],
    course: [
      [-140, 0],
      [0, 0],
      [12, 0],
      [16, 0],
      [32, 4],
      [36, 4],
      [52, 4],
      [56, 4],
      [72, 8],
      [76, 8],
      [112, 8],
      [126, 8],
      [142, 11],
      [262, 11],
    ],
    anchors,
    preset: old.build().members,
    vehicles: [van(-6, 124), car(-16, 117)],
    bounds: { minX: -100, maxX: 220, minY: -60, maxY: 50 },
    view: viewBox(-12, 128, -9, 15),
    // The great span has an axis of its own: the mirror builds its two halves at once.
    axis: 94,
    materials: ['road', 'wood', 'steel'],
    budget: 52500,
    expertBudget: 44000,
    hints: [
      'Teste d’abord sans rien construire, et regarde les deux vieux ponts. Ce sont les mêmes, à 4 m près. Sous la neige, avant qu’aucune roue ne les touche, la membrure basse du premier (12 m) travaille déjà à 30 % de sa résistance, celle du second (16 m) à 53 %. Un tiers de portée en plus, presque deux fois plus d’effort : le second casse sous la camionnette.',
      'Le second pont ne se refait pas, mais ses parois portent deux ancrages bas qui ne servent à rien. Relie chacun au bout de la membrure basse, juste à côté : un mètre et demi de bois de chaque côté suffit. Ainsi encastré dans la roche, le treillis force bien moins en son milieu. Pense-y pour la gorge : un pont encastré force le plus près de ses appuis. C’est là qu’il lui faut de la hauteur.',
      'Au-dessus de la gorge : le tablier d’une rive à l’autre, et un V d’acier sous chaque tronçon. Les pointes des V dessinent un arc : à 4 m sous la route pour les deux premières depuis chaque paroi, puis 3 m, 3 m, 2 m, 2 m, et 1 m pour toutes celles du milieu. Une membrure d’acier de pointe en pointe, qui part de l’ancrage bas d’une paroi et finit à celui de l’autre. Pour l’étoile d’économie, regarde les V du milieu : courts, peu chargés…',
    ],
    solution: b.build(),
    failTips: {
      tension:
        'Une pièce a été arrachée. Si c’est la membrure basse du second vieux pont : elle est d’origine, tu ne peux que la soulager. Relie ses deux bouts aux ancrages bas des parois. Si c’est le tablier de ta grande travée, tout contre une paroi : un pont encastré force le plus là où il est tenu. Donne plus de hauteur aux premiers V, et fais partir la membrure basse des ancrages bas.',
    },
    lesson: 'charge-repartie',
    ...sky.snow(150),
    theme: 'peaks',
  };
}

/**
 * The road over the ridge, in the storm: up one in four, and down again. It runs on rock at each end,
 * on the head of a needle half-way up each ramp, and on the crest; between them, four gaps.
 */
export const STORM_ROAD: [number, number][] = [
  [0, 0],
  [4, 1],
  [12, 3],
  [16, 4],
  [28, 7],
  [32, 7],
  [44, 4],
  [48, 3],
  [56, 1],
  [60, 0],
];
/** The four gaps of the ridge, from rock to rock. */
export const STORM_GAPS: [number, number][] = [
  [4, 12],
  [16, 28],
  [32, 44],
  [48, 56],
];
/** The tops of the two pylons, one on each needle. */
export const STORM_TOPS: [number, number][] = [
  [14, 11],
  [46, 11],
];
/** The low anchors: in each wall, on both flanks of each needle, on both flanks of the crest. */
export const STORM_LOW: [number, number][] = [
  [4, -5],
  [12, -3],
  [16, -2],
  [28, 1],
  [32, 1],
  [44, -2],
  [48, -3],
  [56, -5],
];
/** Height of the road over the ridge. */
export const stormRoad = (x: number): number => (x <= 28 ? x / 4 : x <= 32 ? 7 : (60 - x) / 4);

/** A pylon in A on each needle: two legs in two pieces, a crossbar between them, and a diagonal under it. */
function stormPylons(): Blueprint {
  const b = new Blueprint(points(...STORM_ROAD));
  for (const X of [(x: number) => x, (x: number) => 60 - x]) {
    b.steel([X(12), 3], [X(13), 7], [X(14), 11]).steel([X(16), 4], [X(15), 7], [X(14), 11]).steel([X(13), 7], [X(15), 7]).steel([X(12), 3], [X(15), 7]);
  }
  return b;
}

/**
 * The bridge of the ridge: a deck over each gap, and a stay from the top of the nearer pylon to each
 * of its joints. `down` says which joints are held down as well, by a cable from the nearest low
 * anchor of their own gap: those of the ramp the wind lifts (`lee`, beyond the crest), of the ramp it
 * presses (`wind`), of both, or none; `every` keeps one of them in so many, counted from that anchor.
 */
export function stormBridge(down: 'none' | 'lee' | 'wind' | 'both', every = 1): Design {
  const b = new Blueprint(points(...STORM_ROAD, ...STORM_LOW, ...STORM_TOPS));
  for (const [from, to] of STORM_GAPS) {
    b.road(from, stormRoad(from), to, stormRoad(to));
    for (let x = from + 2; x < to; x += 2) {
      const nearest = (among: [number, number][]) => among.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best));
      b.cable(nearest(STORM_TOPS), [x, stormRoad(x)]);
      const lee = x > 30;
      if (down === 'none' || (down === 'lee' && !lee) || (down === 'wind' && lee)) continue;
      const anchor = nearest(STORM_LOW.filter(([ax]) => ax >= from && ax <= to));
      if ((Math.abs(anchor[0] - x) / 2) % every === 0) b.cable(anchor, [x, stormRoad(x)]);
    }
  }
  return b.build();
}

function coupDeVent(): LevelDef {
  const anchors = points(...STORM_ROAD, ...STORM_LOW);
  /**
   * A needle of rock whose head carries the road from (x1, y1) to (x2, y2). Its flanks fall sheer to
   * the low anchors, so that a cable leaves each of them freely, and spread out below.
   */
  const head = (x1: number, y1: number, x2: number, y2: number, lean = 0): [number, number][] => {
    const low = (x: number) => STORM_LOW.find(([ax]) => ax === x)![1];
    return [
      [x1 - 3.4 + lean, -34],
      [x1 - 2.2 + lean, low(x1) - 15],
      [x1 - 1.3, low(x1) - 7],
      [x1 - 0.4, low(x1) - 2],
      [x1, low(x1)],
      [x1, y1],
      [x2, y2],
      [x2, low(x2)],
      [x2 + 0.5, low(x2) - 2.4],
      [x2 + 1.2, low(x2) - 8],
      [x2 + 2 + lean, low(x2) - 16],
      [x2 + 3.2 + lean, -34],
    ];
  };
  return {
    id: 'coup-de-vent',
    rev: 2,
    world: 4,
    name: 'Coup de vent',
    concept: 'Haubaner dans les deux sens',
    brief:
      'La route franchit la crête de dent en dent : sept mètres à monter, sept à redescendre, et quatre brèches. Les deux pylônes sont déjà dressés sur leurs aiguilles ; à toi le tablier et les câbles. Par temps calme, un hauban vers chaque joint du tablier suffirait. Mais l’orage souffle en rafales à 160 km/h, et un tablier en pente est une aile : le vent plaque l’une des deux rampes, et soulève l’autre…',
    terrain: [
      ground(
        [0, 0],
        [4, 1],
        [4, -5],
        [4.5, -8],
        [3.8, -14],
        [4.4, -34],
        ...head(12, 3, 16, 4, -0.4),
        ...head(28, 7, 32, 7),
        ...head(44, 4, 48, 3, 0.4),
        [55.6, -34],
        [56.2, -14],
        [55.5, -8],
        [56, -5],
        [56, 1],
        [60, 0],
      ),
    ],
    course: [[-140, 0], ...STORM_ROAD, [200, 0]],
    anchors,
    preset: stormPylons().build().members,
    presetWords: { label: 'pylône', refusal: 'Cette pièce fait partie d’un pylône : on n’y touche pas.' },
    vehicles: [car(-5, 76), van(-13, 69)],
    bounds: { minX: -100, maxX: 180, minY: -60, maxY: 60 },
    view: viewBox(-12, 74, -8, 14),
    axis: 30,
    materials: ['road', 'cable'],
    // A stay for each of the sixteen joints, and eight cables more: enough to hold one ramp down, not both.
    limits: { cable: { pieces: 24 } },
    budget: 44000,
    expertBudget: 36500,
    hints: [
      'Trace le tablier au-dessus des quatre brèches, puis tends un hauban du sommet du pylône le plus proche vers chaque joint du tablier. Teste, et regarde les deux rampes : elles sont l’image l’une de l’autre dans un miroir, et pourtant une seule s’envole.',
      'La rampe qui monte face au vent est plaquée vers le bas : ses haubans restent tendus, et travaillent davantage. Celle qui redescend, de l’autre côté de la crête, est prise par en dessous : le vent la soulève de plus de trois fois son poids. Ses haubans se détendent, elle monte, retombe, et casse. Un câble ne sait que tirer : il en faut d’autres, qui tirent vers le bas. Et seulement là où le vent soulève : le chantier ne livre que vingt-quatre câbles, pas de quoi retenir les deux rampes.',
      'Au-delà de la crête, retiens chaque joint du tablier par un câble venu de l’ancrage bas le plus proche : flancs de la crête, flancs de l’aiguille, paroi de la rive. De l’autre côté, rien : le vent s’en charge. Pour l’étoile d’économie : le tablier est raide, il n’a pas besoin d’être retenu à chacun de ses joints…',
    ],
    solution: stormBridge('lee'),
    failTips: {
      bending:
        'Le tablier s’est plié jusqu’à se briser. Regarde de quel côté de la crête. Si c’est la rampe qui redescend, le vent l’a soulevée, ses haubans se sont détendus et elle est retombée d’un coup : retiens-la par en dessous, avec des câbles ancrés dans la roche. Si c’est un joint sans hauban, il lui en manque un.',
    },
    lesson: 'portance',
    ...sky.storm(26, { vertical: 9 }),
    theme: 'peaks',
  };
}

/** Under each ramp of the pass, the points of the V's climb in steps with the road: the truss stays 1.5 to 2.5 m deep. */
const COL_POINTS = [-2, -2, -1, -1, -1, -1, 0];

/**
 * The pass: a road in a hairpin. The lower road crosses the gorge from left to right, over a rock
 * that stands higher than both banks; the upper road, eight metres above the banks, crosses it
 * again the other way, from ledge to ledge, fifty metres.
 */
export const COL = { width: 34, rock: [16, 18] as [number, number], upper: 8, from: -8, to: 42 };
/** Height of the lower road: up to the rock at one in eight, and down again. */
export const colLower = (x: number): number => (x <= 16 ? x / 8 : x <= 18 ? 2 : (34 - x) / 8);
/** The upper road, from far left to far right: it climbs away to the pass on the left. */
export const COL_UPPER: [number, number][] = [
  [-160, 12],
  [-40, 12],
  [-24, 8],
  [42, 8],
  [180, 8],
];

/** The two ramps of the lower road on their trusses: `web(k)` is the material of the k-th V from a bank (0) to the rock (6). */
export function colRamps(b: Blueprint, web: (k: number) => 'wood' | 'steel' = (k) => (k <= 1 || k >= 5 ? 'steel' : 'wood')): void {
  b.road(0, 0, 16, 2);
  const deck = (k: number): [number, number] => [2 * k, 0.25 * k];
  const point = (j: number): [number, number] => [2 * j + 1, COL_POINTS[j]];
  for (let k = 0; k < 7; k++) b.add(web(k), ...deck(k), ...point(k)).add(web(k), ...point(k), ...deck(k + 1));
  for (let j = 0; j < 6; j++) b.steel(point(j), point(j + 1));
  b.steel([0, -3], point(0)).steel(point(6), [15, -1]).steel(deck(7), [15, -1]).mirror(17);
}

/**
 * The upper road: its deck from ledge to ledge, a column of girder under it at each abscissa of
 * `columns`, standing on the joint of the lower road just below, and a truss under the deck from
 * ledge to ledge: a V two metres deep under each piece, its legs of steel within `near` V's of a
 * support (a ledge, a column) and of wood further away, and a chord of steel from point to point,
 * which `cut` leaves out where it would pass a column.
 */
export function colUpper(b: Blueprint, columns: number[], near = 2, cut = false): void {
  const { from, to, upper } = COL;
  b.road(from, upper, to, upper);
  for (const x of columns) b.add('girder', x, colLower(x), x, upper);
  const supports = [from, ...columns, to];
  /** How many V's stand between the V that starts at x and the nearest support. */
  const away = (x: number): number => Math.min(...supports.map((s) => (s <= x ? x - s : s - x - 2) / 2));
  for (let x = from; x < to; x += 2) {
    const web = away(x) < near ? 'steel' : 'wood';
    b.add(web, x, upper, x + 1, upper - 2).add(web, x + 1, upper - 2, x + 2, upper);
  }
  for (let x = from + 1; x + 2 < to; x += 2) if (!cut || !columns.includes(x + 1)) b.steel([x, upper - 2], [x + 2, upper - 2]);
}

/** What the bridge of the pass is made of, beyond where its columns stand. */
export interface ColOptions {
  /** Material of the k-th V of a lower ramp, from a bank (0) to the rock (6). */
  ramps?: (k: number) => 'wood' | 'steel';
  /** Under the upper road, how many V's next to each support are of steel: two, unless said otherwise. */
  near?: number;
  /** The chord of the upper truss stops at each column, instead of running past it. */
  cut?: boolean;
}

/** The whole bridge of the pass, with its columns where `columns` says. */
export function colBridge(columns: number[], o: ColOptions = {}): Design {
  const b = new Blueprint(points([0, 0], [16, 2], [18, 2], [34, 0], [0, -3], [34, -3], [15, -1], [19, -1], [14, -4], [20, -4], [COL.from, COL.upper], [COL.to, COL.upper]));
  colRamps(b, o.ramps);
  colUpper(b, columns, o.near, o.cut);
  return b.build();
}

function leCol(): LevelDef {
  const { from, to, upper } = COL;
  const anchors = points([0, 0], [16, 2], [18, 2], [34, 0], [0, -3], [34, -3], [15, -1], [19, -1], [14, -4], [20, -4], [from, upper], [to, upper]);
  return {
    id: 'le-col',
    rev: 2,
    world: 4,
    name: 'Le col',
    concept: 'L’effort tranchant',
    brief:
      'La route du col fait un lacet : elle franchit deux fois la même gorge. En bas, elle monte sur le rocher qui barre la gorge et redescend. Huit mètres plus haut, après le virage, elle repasse d’une corniche à l’autre : cinquante mètres d’un seul trait, sans rien dessous que le pont du bas. Un camion sur chaque route, en sens inverse : ils passeront l’un au-dessus de l’autre. Le budget ne paie pas de l’acier partout : cherche où chaque étage travaille le plus.',
    terrain: [
      ground([0, 0], [0, -5], [0.5, -9], [0, -34], [10, -34], [12, -10], [14, -4], [15, -1], [16, 2], [18, 2], [19, -1], [20, -4], [22, -10], [24, -34], [34, -34], [33.5, -9], [34, -5], [34, 0]),
      // The ledges of the upper road, cut in the mountainside above the lower one.
      points([-160, 12], [-40, 12], [-24, upper], [from, upper], [from, upper - 1.6], [-24, upper - 1.6], [-40, 10.4], [-160, 10.4]),
      points([to, upper], [180, upper], [180, upper - 1.6], [to, upper - 1.6]),
    ],
    // The mountainside behind the lower road, up to the ledges.
    backdrop: [
      points([-160, -1], [-6.6, -1], [-7.2, 3], [-8.3, upper - 1.4], [-24, upper - 1.4], [-40, 10.6], [-160, 10.6]),
      points([40.6, -1], [180, -1], [180, upper - 1.4], [42.3, upper - 1.4], [41.2, 3]),
    ],
    course: [
      [-160, 0],
      [0, 0],
      [16, 2],
      [18, 2],
      [34, 0],
      [180, 0],
    ],
    anchors,
    // Each vehicle is told which road it stands on: under a ledge, the highest ground is not the lower road.
    vehicles: [
      { ...truck(-7, 50), y: 0 },
      { ...car(-17, 42.5), y: 0 },
      { ...truck(50, -18), dir: -1, y: upper, course: COL_UPPER },
    ],
    finish: 36,
    finishBack: -10,
    bounds: { minX: -100, maxX: 140, minY: -50, maxY: 50 },
    view: viewBox(-14, 54, -7, 14),
    axis: 17,
    materials: ['road', 'wood', 'steel', 'girder'],
    // Girder for four columns, eight metres on each bank and six at each end of the rock: none to lay along a deck.
    limits: { girder: { metres: 28 } },
    budget: 117000,
    expertBudget: 98000,
    hints: [
      'Le pont du bas d’abord : deux rampes, et un treillis sous chacune. Puis le tablier du haut, d’une corniche à l’autre, un treillis dessous, et des colonnes pour le porter : la poutre, tracée debout, ne plie pas. Mets du bois dans tous les V, aux deux étages, et teste. Où sont les diagonales qui cassent les premières ?',
      'Partout la même règle : les diagonales forcent près des appuis, presque pas au milieu. En bas, les appuis sont les rives et le rocher. En haut, ce sont les corniches… et les colonnes. Car une colonne est un appui pour la route du haut, et une charge pour le pont du bas : dressée au-dessus d’une rive ou du rocher, elle descend tout droit dans la roche ; au milieu d’une rampe, elle pèse sur le bois.',
      'Quatre colonnes de poutre : une sur chaque rive du pont du bas, une à chaque bout du rocher. Sous chaque rampe, sept V dont les pointes montent par paliers : 2 m sous le niveau de la rive pour les deux premières, 1 m pour les quatre suivantes, au niveau de la rive pour la dernière ; une membrure d’acier de pointe en pointe, et trois jambes d’acier vers les ancrages bas de la rive et du rocher. Sous le tablier du haut, un V par tronçon, pointes à 2 m sous la route, et une membrure d’acier. Aux deux étages, de l’acier dans les deux V voisins de chaque appui, du bois dans tous les autres. Pour l’étoile d’économie : les colonnes des rives sont-elles indispensables ?',
    ],
    solution: colBridge([0, 16, 18, 34]),
    failTips: {
      buckling:
        'Une diagonale a flambé. Regarde où elle était. Près d’un appui : c’est là que toute la charge descend, il y faut de l’acier ; et sous la route du haut, chaque colonne est un appui. Sous une colonne posée au milieu d’une rampe : elle pèse là où le bois ne portait presque rien ; dresse-la plutôt au-dessus d’une rive ou du rocher.',
      tension:
        'Si c’est le tablier du haut qui s’est déchiré au-dessus d’une colonne : un treillis qui passe d’une travée à l’autre se cambre sur son appui, et tire sur le tablier. Des travées plus courtes le soulagent ; un treillis interrompu au-dessus de la colonne aussi.',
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

/** The levels of this world, in the order the player meets them. */
export const PEAKS_LEVELS = [laPasserelle, premiereNeige, coupDeVent, leCol, laRouteDesCretes];
