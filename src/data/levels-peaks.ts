import { Blueprint } from '../sim/design';
import type { Design } from '../sim/types';
import { bus, car, scooter, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { deckOnTruss } from './trusses';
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

/**
 * The ridge road: a ramp at one in four, a level span of seventy-two metres between two tall piers,
 * and a second ramp up to the crest. The piers are girders that stand on one foot: they carry, and
 * hold nothing sideways. An arch above the road pushes their heads apart; a chain below it pulls
 * them together; on the same two heads, the one cancels the other.
 */
export const RIDGE = { span: 72, ramp: 16, climb: 4, pier: 20, rise: 7, sag: 5 };
/** Height of the road, from the foot of the first ramp (x = -16) to the top of the second (x = 88). */
export const ridgeRoad = (x: number): number => (x <= 0 ? x / 4 : x <= RIDGE.span ? 0 : (x - RIDGE.span) / 4);
/** The two banks, and the two needles of rock the piers stand on. */
const RIDGE_ANCHORS: [number, number][] = [
  [-RIDGE.ramp, -RIDGE.climb],
  [RIDGE.span + RIDGE.ramp, RIDGE.climb],
  [0, -RIDGE.pier],
  [RIDGE.span, -RIDGE.pier],
];

/** The two piers the site came with: a girder each, from its needle of rock up to the road. */
export function ridgePiers(): Blueprint {
  const { span, pier } = RIDGE;
  return new Blueprint(points(...RIDGE_ANCHORS)).add('girder', 0, -pier, 0, 0).add('girder', span, -pier, span, 0);
}

/** Height of the rib of an arch that rises `rise` above the road at mid-span, above the joint of the road at x. */
export const ridgeArch = (x: number, rise: number = RIDGE.rise): number => Math.round((rise - rise * ((x - RIDGE.span / 2) / (RIDGE.span / 2)) ** 2) * 1000) / 1000;
/** Height of a chain that hangs `sag` under the road at mid-span, under the joint of the road at x. */
export const ridgeChain = (x: number, sag: number = RIDGE.sag): number => Math.round((-sag + sag * ((x - RIDGE.span / 2) / (RIDGE.span / 2)) ** 2) * 1000) / 1000;

/** What is built between the two piers; the ramps are the same for all. */
export interface RidgeOptions {
  /** Rise of the arch above the road, m: 7 unless said; 0 for no arch. */
  rise?: number;
  /** Sag of the chain under the road, m: 5 unless said; 0 for no chain. */
  sag?: number;
  /** A hanger from the arch to the road every so many metres: 2 unless said; 0 for none. */
  hangers?: number;
  /** A post of steel from the road down to every joint of the chain: yes unless said. */
  posts?: boolean;
  /** The stiffening truss along the span, over the road unless said, or none; and its depth, 4 m unless said. */
  truss?: 'over' | 'under' | null;
  depth?: number;
  /** The main cable pulled straight from one pier to the other, along the road. */
  tie?: boolean;
}

export function ridgeBridge(o: RidgeOptions = {}): Design {
  const { span, ramp, climb } = RIDGE;
  const { rise = RIDGE.rise, sag = RIDGE.sag, hangers = 2, posts = true, truss = 'over', depth = 4, tie = false } = o;
  const half = span / 2;
  // The heads of the piers are joints already.
  const b = new Blueprint(points(...RIDGE_ANCHORS, [0, 0], [span, 0]));
  const steel = { web: (): 'steel' => 'steel', chord: 'steel' as const };
  deckOnTruss(b, -ramp, -climb, 0, 0, steel);
  b.road(0, 0, span, 0);
  deckOnTruss(b, span, 0, span + ramp, climb, steel);
  if (rise > 0) {
    b.add('girder', 0, 0, half, rise).add('girder', span, 0, half, rise);
    if (hangers > 0) for (let x = hangers; x < span; x += hangers) b.cable([x, ridgeArch(x, rise)], [x, 0]);
  }
  if (sag > 0) {
    b.add('maincable', 0, 0, half, -sag).add('maincable', span, 0, half, -sag);
    // A bar of steel goes no further than five metres: where the chain hangs lower, no post.
    if (posts) for (let x = 4; x < span; x += 4) if (-ridgeChain(x, sag) <= 5.01) b.add('steel', x, 0, x, ridgeChain(x, sag));
  }
  if (truss) {
    const y = truss === 'over' ? depth : -depth;
    for (let x = 0; x < span; x += 2) b.add('steel', x, 0, x + 1, y).add('steel', x + 1, y, x + 2, 0);
    for (let x = 1; x + 2 < span; x += 2) b.add('steel', x, y, x + 2, y);
  }
  if (tie) b.add('maincable', 0, 0, span, 0);
  return b.build();
}

function laRouteDesCretes(): LevelDef {
  const { span, ramp, climb, pier } = RIDGE;
  const [left, right] = [-ramp, span + ramp];
  return {
    id: 'la-route-des-cretes',
    rev: 2,
    world: 4,
    name: 'La route des crêtes',
    concept: 'L’arc et la chaîne',
    brief:
      'La route des crêtes saute d’une crête à l’autre : une rampe, soixante-douze mètres de vide, une autre rampe. Pour tout appui, deux piles d’acier dressées sur des aiguilles de roche : hautes et fines, elles portent, mais ne retiennent rien. Qu’on pousse ou qu’on tire sur leur tête, elles basculent. Le chantier a reçu de la poutre, de quoi cintrer un arc très plat, et du câble porteur. L’arc, tu le sais, pousse sur ses pieds. Le câble tire sur les siens. L’autobus du refuge, près de treize tonnes, attend au pied de la rampe.',
    terrain: [
      ground(
        [left, -climb],
        [left, -9],
        [left + 0.8, -17],
        [left + 2, -30],
        [-8, -46],
        [-5, -31],
        [-2, -21.5],
        [-1.2, -pier],
        [1.2, -pier],
        [2, -21.5],
        [5, -33],
        [9, -50],
        [14, -62],
        [span - 14, -62],
        [span - 9, -50],
        [span - 5, -33],
        [span - 2, -21.5],
        [span - 1.2, -pier],
        [span + 1.2, -pier],
        [span + 2, -21.5],
        [span + 5, -31],
        [span + 8, -44],
        [right - 3, -26],
        [right - 1, -10],
        [right, -2],
        [right, climb],
      ),
    ],
    course: [
      [-200, -climb],
      [left, -climb],
      [0, 0],
      [span, 0],
      [right, climb],
      [300, climb],
    ],
    anchors: points(...RIDGE_ANCHORS),
    preset: ridgePiers().build().members,
    presetWords: { label: 'pile', refusal: 'Cette pièce fait partie d’une pile : on n’y touche pas.' },
    vehicles: [bus(left - 8, right + 16), car(left - 19, right + 7)],
    bounds: { minX: -120, maxX: 220, minY: -70, maxY: 60 },
    view: viewBox(left - 4, right + 4, -pier - 4, 13),
    axis: span / 2,
    materials: ['road', 'wood', 'steel', 'cable', 'maincable', 'girder'],
    // Girder for an arch that rises seven metres and no more, and none to lay along the road; main cable for
    // one line from pier to pier, hanging or straight.
    limits: { girder: { metres: 74 }, maincable: { metres: 74 } },
    budget: 345000,
    expertBudget: 307500,
    hints: [
      'Trace la route : une rampe, la travée entre les deux piles, l’autre rampe, et un treillis d’acier sous chaque rampe. Puis essaie l’arc du canyon : la poutre, de la tête d’une pile jusqu’à 7 m au-dessus du milieu de la travée, et des suspentes. Teste. Essaie ensuite le câble porteur seul : de la tête d’une pile jusqu’à 5 m sous le milieu, avec des poteaux d’acier entre ses joints et la route. Regarde chaque fois où vont les têtes des piles.',
      'L’arc pousse ses pieds vers l’extérieur : les piles s’écartent, et il s’affaisse. Le câble tire les siens vers l’intérieur : les piles se rapprochent. Mets les deux sur les mêmes têtes de piles : la poussée de l’un rencontre la traction de l’autre, et les piles n’ont plus qu’à porter. Il reste le poids qui se promène : sous l’autobus, l’arc plie. Comme au pont suspendu, il faut à la route un treillis de rigidité, d’une pile à l’autre, et il le faut haut.',
      'L’arc : de chaque tête de pile jusqu’à 7 m au-dessus du milieu de la travée ; sous chacun de ses joints, une suspente de câble jusqu’au tablier. La chaîne : le câble porteur, de chaque tête de pile jusqu’à 5 m sous le milieu ; sur chacun de ses joints, un poteau d’acier jusqu’au tablier. Au-dessus du tablier, d’une pile à l’autre, un treillis d’acier haut de 4 m. Sous chaque rampe, un treillis d’acier de 2 m. Pour l’étoile d’économie : le treillis tient maintenant chaque joint du tablier. Faut-il encore une suspente à chacun ?',
    ],
    solution: ridgeBridge(),
    failTips: {
      bending:
        'Si le tablier a plié près d’une pile, dès le départ : les têtes des piles ont bougé. Un arc seul les écarte. Un câble tendu tout droit d’une tête à l’autre le retient mal : il s’allonge, et l’arc s’aplatit. Fais pendre le câble sous la route, et pose la route dessus par des poteaux : il porte alors sa part, et tire autant que l’arc pousse. Si c’est l’arc ou le tablier qui a plié sous l’autobus : il manque un treillis de rigidité, d’une pile à l’autre, haut de 4 m.',
      tension:
        'Le tablier a été déchiré : les têtes des piles se sont écartées, ou rapprochées. Un arc seul les pousse vers l’extérieur ; un câble seul les tire vers l’intérieur, et ce sont les rampes qui s’étirent. L’arc et le câble ensemble, sur les mêmes têtes, s’équilibrent : encore faut-il que chacun porte, l’arc par ses suspentes, le câble par ses poteaux.',
      compression:
        'Le tablier a été écrasé entre les deux piles : le câble qui pend sous la route tire leurs têtes l’une vers l’autre. Il lui manque quelqu’un qui pousse en sens inverse : un arc, au-dessus de la route, chargé par des suspentes.',
    },
    lesson: 'lentille',
    ...sky.clear(),
    theme: 'peaks',
  };
}

export const PEAKS_LEVELS = [laPasserelle, premiereNeige, coupDeVent, leCol, laRouteDesCretes];
