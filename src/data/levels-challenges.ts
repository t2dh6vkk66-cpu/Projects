import { Blueprint } from '../sim/design';
import { bus, car, truck, van } from './level-kit';
import { ground, points, viewBox, type LevelDef } from './level-types';
import { groundUnder, roadLine, type Corner } from './road-line';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

// ───────────────────────────── Défis d’ingénieur ─────────────────────────────

/** A third of a metre, to the millimetre: where a deck that climbs 1 m in 3 or in 6 puts its joints. */
const mm = (v: number): number => Math.round(v * 1000) / 1000;

function leSaut(): LevelDef {
  // A car at 58 km/h and 150 m of road that it must not leave. The road curves up to the edge of a canyon
  // that nothing may span: a ramp to build, 6 m at 1 in 3, throws the car 13 m onto a knoll. Down at 1 in 3
  // into a hollow of 20 m that turns by sixths (a radius of 30 m: the car weighs twice its weight there),
  // up at 1 in 3 to a crest where the rock itself is the ramp: the second gap is flown over, and needs nothing.
  const corners: Corner[] = [
    [-80, 0],
    [-6, 0, 8],
    [0, 2],
    [6, 4],
    [16, mm(4 - 1 / 6)],
    [19, mm(4 - 1 / 6 - 0.5)],
    [38, -3],
    [44, -4],
    [52, -4],
    [58, -3],
    [70, 1],
    [72, 1],
    [80, 1],
    [82, 1],
    [85, 0.5],
    [100, -4.5, 16],
    [220, -4.5],
  ];
  const line = roadLine(corners);
  const anchors = points([0, 2], [0, -1], [38, -3], [58, -3], [38, -6], [58, -6], [44, -7], [52, -7], [72, 1], [80, 1], [72, -2], [80, -2]);
  const b = new Blueprint(anchors);
  // The ramp: three pieces of deck on a truss from the cliff.
  b.road(0, 2, 6, 4);
  b.wood([0, -1], [2, 1], [0, 2]).wood([2, 1], [4, 2]).add('wood', 2, 1, 2, mm(2 + 2 / 3)).add('wood', 4, 2, 4, mm(2 + 4 / 3)).add('wood', 2, 1, 4, mm(2 + 4 / 3)).wood([4, 2], [6, 4]);
  // The hollow: a deck that turns by sixths, on two needles and the walls.
  b.road(38, -3, 44, -4).road(44, -4, 52, -4).road(52, -4, 58, -3);
  // Wood, but for the strut that leans the way the car goes, on each needle: those two take the most.
  b.wood([44, -7], [44, -4]).steel([44, -7], [46, -4]).add('wood', 44, -7, 42, mm(-4 + 1 / 3));
  b.wood([52, -7], [52, -4]).wood([52, -7], [50, -4]).add('steel', 52, -7, 54, mm(-4 + 1 / 3));
  b.add('wood', 38, -6, 40, mm(-3 - 1 / 3)).add('wood', 58, -6, 56, mm(-3 - 1 / 3));
  return {
    id: 'le-saut',
    rev: 2,
    world: 7,
    name: 'Le saut',
    concept: 'Vitesse et trajectoire',
    brief:
      'Une ligne à haute tension traverse le canyon : interdiction d’y construire. Reste une solution de cascadeur. La voiture arrive lancée à 58 km/h : donne-lui un tremplin au bord du vide, la butte d’en face la recevra. Plus loin, la route plonge dans un creux qu’il faut franchir, puis remonte vers une crête et un second vide. À cette vitesse, une voiture ne pèse plus son poids : bien plus au fond d’un creux, bien moins au sommet d’une bosse.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 0, to: 16, bed: [[0, -2], [1, -14], [15, -14], [16, -2]] },
          { from: 38, to: 58, bed: [[38, -7], [39, -12], ...spike(44, -7, -12), ...spike(52, -7, -12), [57, -12], [58, -7]] },
          { from: 72, to: 80, bed: [[72, -3], [73, -9], [79, -9], [80, -3]] },
        ]),
      ),
    ],
    course: line,
    flights: [
      [6, 16],
      [72, 80],
    ],
    anchors,
    vehicles: [car(-34, 116, 0, 16)],
    bounds: { minX: -100, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-38, 122, -13, 12),
    noBuild: [{ x1: 7, y1: -13, x2: 16, y2: 12, label: 'Ligne à haute tension' }],
    materials: ['road', 'wood', 'steel'],
    budget: 12600,
    expertBudget: 8700,
    hints: [
      'Une fois en l’air, la voiture suit une parabole : elle garde sa vitesse vers l’avant pendant que la pesanteur la ramène vers le sol. Donne-lui un tremplin qui prolonge la route : elle arrive au bord en montant de 1 m tous les 3 m, fais monter le tablier de même, sur 6 m. Seul, il basculerait : tiens-le par des triangles de bois depuis l’ancrage de la falaise.',
      'Au fond du creux, la route oblige la voiture à remonter : elle la pousse vers le haut bien plus fort que son poids. À 58 km/h, dans ce creux de 30 m de rayon, elle pèse 2,4 fois son poids ; à 25 km/h, elle n’en pèserait que 1,5. Donne donc à ton pont un tablier qui tourne peu à peu, comme la route, et de quoi porter une voiture deux fois plus lourde qu’elle n’est. Et à la crête, regarde ses roues : touchent-elles encore quelque chose ?',
      'Le tremplin : un trait de tablier depuis le bord, 6 m plus loin et 2 m plus haut. Dessous, en bois : de l’ancrage de la falaise, une barre vers un joint situé 2 m plus loin et 2 m plus haut ; de ce joint, une barre vers le bord, un poteau vers le premier joint du tablier, une barre vers le deuxième, et une autre vers un second joint, 2 m plus loin et 1 m plus haut ; de celui-ci, un poteau vers le deuxième joint du tablier et une barre vers le bout du tremplin. Le creux : trois traits de tablier, 6 m qui descendent de 1 m, 8 m à plat, 6 m qui remontent de 1 m. Sur chaque aiguille : un poteau de bois, et une barre vers chacun des deux joints voisins du tablier, en bois vers l’arrière, en acier vers l’avant. Une béquille de bois depuis chaque paroi, vers le premier joint du tablier. Au-dessus du second vide : rien. La voiture le survole.',
    ],
    solution: b.build(),
    lesson: 'vitesse',
    ...sky.clear(),
    theme: 'dusk',
  };
}

/** A needle of rock standing in a gap: its flat top, a metre wide, around `x` at height `top`, down to the bed at `floor`. */
function spike(x: number, top: number, floor: number): [number, number][] {
  return [
    [x - 1.4, floor],
    [x - 0.5, top],
    [x + 0.5, top],
    [x + 1.4, floor],
  ];
}

function laSecousse(): LevelDef {
  // The piers of the old viaduct still stand: spans of 24, 30 and 18 m to lay across them again, 80 m in all,
  // between a descent and a climb at 1 in 5; the last span climbs 2 m. The ground shakes sideways at 1.2 Hz
  // and up and down at 1.64 Hz: on a steel truss 2 m deep, under the deck or over it, a span of 24 m swings
  // at that rhythm (1.7 Hz under, 1.55 Hz over); one of 30 m is slower, one of 18 m quicker.
  const corners: Corner[] = [
    [-80, 5],
    [-36, 5, 6],
    [-11, 0, 6],
    [0, 0],
    [62, 0],
    [80, 2],
    [84, 2, 6],
    [99, 5, 6],
    [200, 5],
  ];
  const line = roadLine(corners);
  const anchors = points([0, 0], [24, 0], [28, 0], [58, 0], [62, 0], [80, 2], [12, -5]);
  const b = new Blueprint(anchors);
  deckOnTruss(b, 0, 0, 24, 0, { web: () => 'steel', chord: 'steel' });
  deckOnTruss(b, 28, 0, 58, 0, { web: () => 'steel', chord: 'steel' });
  deckOnTruss(b, 62, 0, 80, 2, { web: () => 'steel', chord: 'steel' });
  // Under the middle of the span of 24 m, the needle: two bars of steel up to the low chord.
  b.steel([12, -5], [11, -2]).steel([12, -5], [13, -2]);
  const pier = (x1: number, x2: number) => points([x1, 0], [x2, 0], [x2 + 0.4, -30], [x1 - 0.4, -30]);
  return {
    id: 'la-secousse',
    rev: 2,
    world: 7,
    name: 'La secousse',
    concept: 'La résonance',
    brief:
      'Zone sismique. Les piles de l’ancien viaduc sont encore debout ; le dernier séisme a emporté son tablier. Repose-le sur ces piles : 24 m, puis 30 m au-dessus de la rivière, puis 18 m. Pendant que la camionnette approche, la terre va trembler de nouveau, de gauche à droite et de haut en bas, un peu plus d’une fois et demie par seconde. Un pont a son propre rythme : gare à la travée qui danse au rythme du sol.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 0, to: 80, bed: [[0, -5], [1.5, -9], ...spike(12, -5, -9), [22, -9], [26, -11], [30, -16], [56, -16], [60, -10], [64, -8], [78.5, -8], [80, -3]] },
        ]),
      ),
      pier(24, 28),
      pier(58, 62),
    ],
    groundStyles: ['earth', 'masonry', 'masonry'],
    course: line,
    anchors,
    vehicles: [van(-38, 106)],
    bounds: { minX: -100, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-44, 112, -17, 12),
    water: { level: -12.5, waveAmp: 0.08, waveLength: 7, wavePeriod: 3.4 },
    quake: { start: 1.5, duration: 12, accel: 5, freq: 1.2, vertical: 6 },
    materials: ['road', 'wood', 'steel', 'cable', 'damper'],
    budget: 95000,
    expertBudget: 45500,
    hints: [
      'Le sol tremble de haut en bas 1,6 fois par seconde. Chaque travée a son propre rythme, comme une balançoire : sur un treillis d’acier de 2 m, une travée de 18 m vibre 3 fois par seconde, une de 24 m 1,7 fois, une de 30 m 1,2 fois. Celle dont le rythme est celui du sol s’emballe : chaque secousse l’envoie un peu plus loin. Regarde laquelle danse avant de se déchirer.',
      'La travée de 24 m est au rythme du séisme. Sous son milieu, une aiguille de roche : un appui à cet endroit la rend bien plus raide, et elle vibre alors trop vite pour le sol. Un amortisseur au même endroit fait autrement : il ne la porte pas, il la freine ; elle se balance encore de 14 cm, mais ne s’emballe plus. Et ne touche pas à la grande travée : plus souple, elle vibre plus lentement que le sol, ondule de 18 cm et tient. Renforcée, elle rejoindrait le rythme de la secousse.',
      'Trois travées, chacune sur un treillis d’acier sous le tablier : un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure. Sous la première, depuis l’aiguille : deux barres d’acier vers les deux pointes du milieu. Rien d’autre : la travée de 30 m et celle de 18 m tiennent telles quelles.',
    ],
    solution: b.build(),
    failTips: {
      swing:
        'Cette travée vibre au rythme du séisme. Change son rythme, ou freine-la : sous la travée de 24 m, l’aiguille de roche offre un point fixe près du milieu, pour une barre d’acier ou pour un amortisseur. Si c’est la grande travée qui s’est déchirée, c’est que tu l’as raidie : rends-lui sa souplesse, elle était plus lente que le sol.',
    },
    lesson: 'seisme',
    ...sky.cloudy(),
    theme: 'dusk',
  };
}

function missionLune(): LevelDef {
  // A lunar road of 150 m for a lorry of 9.6 t that weighs 16 kN here. Down from the base at 1 in 4, then a
  // crater of 60 m that no beam of wood can span, even here: the deck hangs from rim to rim like a rope, 3 m
  // low in the middle, and carries by being pulled; a light truss over it spreads the weight of the lorry.
  // Then the rim of a small crater for a ramp, a rille of 12 m that nothing may span, and beyond it a hollow
  // to deck at 1 in 3 under the flight: the lorry lands there.
  const hang: [number, number][] = [
    [-4, 0],
    [2, -1],
    [10, -2],
    [20, -3],
    [32, -3],
    [42, -2],
    [50, -1],
    [56, 0],
  ];
  const corners: Corner[] = [
    [-90, 4],
    [-28, 4, 8],
    ...hang,
    [60, 0.667, 8],
    [70, 0, 8],
    [78, 2],
    [89.5, 0],
    [90, 0],
    [102, -4],
    [108, -6, 10],
    [220, -6],
  ];
  const line = roadLine(corners);
  const anchors = points([-4, 0], [56, 0], [-4, -3], [56, -3], [90, 0], [102, -4], [90, -2], [102, -6], [96, -4]);
  const b = new Blueprint(anchors);
  // The deck, stretch by stretch, and over it a truss of wood 2 m high that goes down and up with it.
  for (let i = 1; i < hang.length; i++) deckOnTruss(b, ...hang[i - 1], ...hang[i], { web: () => 'wood', chord: 'wood', depth: -2 });
  for (let i = 1; i + 1 < hang.length; i++) {
    const last = (hang[i][0] - hang[i - 1][0]) / 2 - 1;
    b.wood(trussPoint(...hang[i - 1], ...hang[i], last, -2), trussPoint(...hang[i], ...hang[i + 1], 0, -2));
  }
  // The landing: a deck that goes down with the flight, on the needle and the walls.
  b.road(90, 0, 102, -4);
  // Where it comes down, nothing longer than 2 m: a post on the needle, and on either side of it a short bar
  // to a joint half-way up, from which two more go to the deck.
  b.wood([96, -4], [96, -2]).wood([96, -4], [95, -3], [96, -2]).wood([96, -4], [97, -3], [96, -2]);
  b.add('wood', 95, -3, 94, mm(-4 / 3)).add('wood', 97, -3, 98, mm(-8 / 3));
  b.add('wood', 90, -2, 92, mm(-2 / 3)).add('wood', 102, -6, 100, mm(-10 / 3));
  return {
    id: 'mission-lune',
    rev: 2,
    world: 7,
    name: 'Mission Lune',
    concept: 'Masse et poids',
    brief:
      'Base lunaire. Le camion de ravitaillement, 9,6 tonnes, doit rejoindre l’avant-poste : 150 m de piste, un cratère de 60 m sans un seul appui, puis une faille instable où rien ne peut être construit. Tu n’as que du bois dans la soute. Sur Terre, ce serait sans espoir. Mais ici, la pesanteur est six fois plus faible : le camion pèse six fois moins, ton pont aussi. Même ainsi, 60 m, c’est beaucoup demander à une poutre : il faudra peut-être lui trouver une autre forme. Plus loin, le bourrelet d’un petit cratère suffit à lancer le camion par-dessus la faille. Reste à le recevoir : sa masse, elle, n’a pas changé.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: -4, to: 56, bed: [[-4, -4], [-1, -11], [6, -13], [20, -14], [34, -14], [46, -13], [53, -11], [56, -4]] },
          { from: 78, to: 102, bed: [[78, -4], [79, -12], [86, -12], [88, -5], [89.5, 0], [90, 0], [90, -4], [91, -10], ...spike(96, -4, -10), [101, -10], [102, -8]] },
        ]),
      ),
    ],
    course: line,
    flights: [[78, 89.5]],
    anchors,
    vehicles: [truck(-36, 114)],
    bounds: { minX: -100, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-40, 122, -16, 12),
    gravity: 1.62,
    noBuild: [{ x1: 79, y1: -12, x2: 89, y2: 12, label: 'Faille instable' }],
    materials: ['road', 'wood'],
    budget: 40000,
    expertBudget: 31000,
    hints: [
      'Sur la Lune, le camion de 9,6 tonnes ne pèse que 15,5 kN : à peine plus qu’une voiture sur Terre. Et ton pont pèse six fois moins, lui aussi. Pourtant un treillis droit, haut de 2 ou 3 m, casse avant que le camion ait fait le tiers du chemin ; il en faudrait un de 5 m, dessus et dessous, avec plus de deux fois plus de bois. Regarde plutôt la piste : elle plonge vers le cratère, et elle en ressort en montant. Et si le tablier plongeait avec elle ?',
      'Laisse pendre le tablier d’un bord à l’autre, comme un pont de singe, 3 m plus bas au milieu. Il ne porte plus comme une poutre : il est tiré, comme une corde, et ce qui est tiré ne flambe pas. Mais une corde prend la forme de ce qu’on y pose : pour que le tablier ne plie pas sous les roues, pose dessus un treillis léger, tout en bois, qui répartit le poids du camion. Sur Terre, ce pont se déchirerait sous son propre poids en moins de deux secondes. Ensuite, à 20 km/h, le bourrelet du petit cratère lance le camion pour un vol de 2,6 secondes : 14 m. Sur Terre, il tomberait dans la faille, à 5 m du bord. Mais quand il retombe, c’est sa masse qu’il faut arrêter, et elle est restée la même : le choc vaut plus de quatre fois son poids lunaire, près des trois quarts de ce qu’il pèse sur Terre. Là où il se pose, rien que des barres courtes : 2 m au plus.',
      'Le cratère : sept traits de tablier d’un bord à l’autre. Il descend de 1 m sur 6 m, puis de 1 m sur 8 m, puis de 1 m sur 10 m, reste à plat sur 12 m, et remonte de même jusqu’à l’autre bord. Au-dessus, tout en bois : un V renversé sur chaque tronçon, pointe à 2 m environ au-dessus du tablier, et une membrure qui relie toutes les pointes. La réception : un trait de tablier du sommet du piton jusqu’à l’autre bord, 4 m plus bas. Sur l’aiguille : un poteau jusqu’au tablier ; de chaque côté, une barre courte vers un joint situé 1 m plus loin et 1 m plus haut, puis, de ce joint, une barre vers le haut du poteau et une autre vers le joint voisin du tablier. Enfin une béquille depuis chaque paroi vers le premier joint du tablier.',
    ],
    solution: b.build(),
    failTips: {
      buckling:
        'Si la barre a flambé là où le camion s’est posé : sur la Lune il pèse six fois moins, mais sa masse est la même, et le choc d’une réception vaut plus de quatre fois son poids lunaire. Remplace les longues béquilles par des barres de 2 m au plus, assemblées en triangles. Si c’est au-dessus du grand cratère : une poutre droite de 60 m, c’est trop, même ici. Laisse pendre le tablier d’un bord à l’autre, 3 m plus bas au milieu : il portera en étant tiré, et ce qui est tiré ne flambe pas.',
      compression:
        'Une barre écrasée au-dessus du cratère : ton pont travaille encore comme une poutre, et 60 m, c’est trop, même ici. Laisse pendre le tablier franchement, comme un pont de singe, 3 m plus bas au milieu : il portera en étant tiré, comme une corde, et ton treillis n’aura plus qu’à répartir le poids du camion.',
      tension:
        'Si c’est le tablier qui s’est déchiré : tendu droit d’un bord à l’autre, il est tiré bien trop fort. Laisse-le pendre, 3 m plus bas au milieu, et pose dessus un treillis de bois. Si c’est la membrure d’un treillis placé sous le tablier : place-le plutôt au-dessus.',
      bending:
        'Si le tablier a plié au-dessus du cratère : une corde prend la forme de ce qu’on y pose, et le camion y creuse un pli. Pose sur le tablier un treillis de bois, d’un bord à l’autre : il répartit le poids du camion. Si c’est à la réception : donne un appui à chaque joint.',
    },
    lesson: 'pesanteur',
    ...sky.space(),
    theme: 'moon',
  };
}

function leGrandPont(): LevelDef {
  // The last work: 114 m of bridge in four parts, for a coach of 12.9 t and a car, in the rain and the wind.
  // A lagoon of 24 m with two rocks in it; a climb of 6 m at 1 in 3; the channel, 36 m wide, where nothing
  // may stand lower than 2.6 m under the road, between two rocks with a pinnacle behind each; and the way
  // down to the far quay. The rock rounds every change of slope: the coach is long and low.
  const corners: Corner[] = [
    [-70, 1],
    [0, 1],
    [24, 1],
    [27, 1, 6],
    [30, 2],
    [48, 8],
    [51, 9, 6],
    [54, 9],
    [90, 9],
    [93, 9, 6],
    [96, 8],
    [114, 2],
    [117, 1, 6],
    [220, 1],
  ];
  const line = roadLine(corners);
  const anchors = points([0, 1], [24, 1], [8, -2], [16, -2], [30, 2], [48, 8], [39, 2], [54, 9], [90, 9], [52, 17], [92, 17], [96, 8], [114, 2], [105, 2]);
  const b = new Blueprint(anchors);
  // The lagoon: a truss under the deck, set down on the two rocks.
  deckOnTruss(b, 0, 1, 24, 1, { web: () => 'steel', chord: 'steel' });
  b.steel([8, -2], [7, -1]).steel([8, -2], [9, -1]).steel([16, -2], [15, -1]).steel([16, -2], [17, -1]);
  // The climb and the way down: a truss each, set down on the needle under its middle.
  deckOnTruss(b, 30, 2, 48, 8, { web: () => 'steel', chord: 'steel' });
  deckOnTruss(b, 96, 8, 114, 2, { web: () => 'steel', chord: 'steel' });
  b.steel([39, 2], [39, 3]).steel([105, 2], [105, 3]);
  // The channel: a truss of steel, and four stays from each pinnacle.
  deckOnTruss(b, 54, 9, 90, 9, { web: () => 'steel', chord: 'steel' });
  for (const reach of [6, 10, 14, 18]) {
    b.cable([52, 17], [54 + reach, 9]);
    if (reach < 18) b.cable([92, 17], [90 - reach, 9]);
  }
  const spire = (x: number) => points([x - 1.8, 8.4], [x - 0.5, 17.6], [x + 0.5, 17.6], [x + 1.8, 8.4]);
  return {
    id: 'le-grand-pont',
    rev: 2,
    world: 7,
    name: 'Le grand pont',
    concept: 'Chef-d’œuvre',
    brief:
      'Ton chef-d’œuvre : 114 m de pont, en quatre parties, pour une voiture et un autobus de 12,9 tonnes, sous la pluie et dans le vent. Une lagune de 24 m où deux rochers affleurent ; une rampe qui monte de 6 m ; le chenal, 36 m d’un seul jet, où rien ne doit descendre à plus de 2,60 m sous la route, car les bateaux passent ; et la descente vers le quai d’en face. Deux aiguilles de roche dominent le chenal. Tout ce que tu as appris va servir. Prends ton temps.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 0, to: 24, bed: [[0, -4], [1, -6], ...spike(8, -2, -6), ...spike(16, -2, -6), [23, -6], [24, -4]] },
          { from: 30, to: 48, bed: [[30, -4], [31, -7], ...spike(39, 2, -7), [47, -8], [48, 3]] },
          { from: 54, to: 90, bed: [[54, 1], [56, -10], [88, -10], [90, 1]] },
          { from: 96, to: 114, bed: [[96, 3], [97, -8], ...spike(105, 2, -7), [113, -7], [114, -4]] },
        ]),
      ),
    ],
    backdrop: [spire(52), spire(92)],
    course: line,
    anchors,
    vehicles: [car(-2, 140), bus(-19, 126)],
    bounds: { minX: -100, maxX: 240, minY: -50, maxY: 60 },
    view: viewBox(-26, 148, -9, 21),
    water: { level: -3, waveAmp: 0.15, waveLength: 9, wavePeriod: 3 },
    noBuild: [{ x1: 56, y1: -9, x2: 88, y2: 6.4, label: 'Chenal' }],
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 145000,
    expertBudget: 104000,
    hints: [
      'Commence par ce que tu sais faire : un treillis d’acier sous le tablier de la lagune, posé sur les deux rochers ; un autre sous chaque rampe, posé sur l’aiguille qui se dresse sous son milieu. Chaque appui coupe une travée en deux, et une travée deux fois plus courte fatigue quatre fois moins.',
      'Le chenal est trop large pour un treillis seul : 36 m sans appui. Il porte la voiture, et se déchire dès que l’autobus s’y engage. Aucun appui possible dessous. Mais regarde au-dessus : les deux aiguilles. Des câbles tendus depuis leur sommet jusqu’au tablier le tiennent d’en haut, comme autant d’appuis. Plus ils sont nombreux, moins chacun tire, et plus le treillis peut être léger.',
      'La lagune : un treillis d’acier sous le tablier (un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure), et depuis chaque rocher deux barres d’acier vers les deux pointes voisines. Chaque rampe : le même treillis, et une barre d’acier depuis l’aiguille vers la pointe située juste au-dessus. Le chenal : le même treillis encore, et quatre câbles depuis chaque aiguille, vers les joints du tablier situés à 6, 10, 14 et 18 m du bord. Vise une charge maximale de 75 % : c’est ta marge.',
    ],
    solution: b.build(),
    failTips: {
      tension:
        'Si c’est le tablier du chenal qui s’est déchiré : 36 m, c’est trop pour un treillis seul. Regarde au-dessus de lui : les deux aiguilles de roche. Des câbles tendus depuis leur sommet jusqu’aux joints du tablier le tiennent d’en haut, comme autant d’appuis.',
    },
    lesson: 'securite',
    ...sky.rain(10),
    theme: 'river',
  };
}

/** The levels of this world, in the order the player meets them. */
export const CHALLENGE_LEVELS = [leSaut, laSecousse, missionLune, leGrandPont];
