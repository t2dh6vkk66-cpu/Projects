import { Blueprint } from '../sim/design';
import { aim, boulderMass } from '../sim/projectiles';
import type { Attack, Vec2 } from '../sim/types';
import { bounds, spawn } from './level-kit';
import { SLING, points, viewBox, type Catapult, type LevelDef, type WorldDef } from './level-types';
import { sky } from './weather';

export const FORTRESS: WorldDef = { id: 6, name: 'La forteresse', subtitle: 'Tenir sous les boulets', theme: 'castle' };

const G = 9.81;

const rider = spawn('rider');
const cart = spawn('cart');
const wagon = spawn('wagon');
const oxcart = spawn('oxcart');

/** The left bank, the bed of the moat and what stands in it, as one piece of earth: `pts` from the bank to the foot of the castle wall. */
function earth(...pts: [number, number][]): Vec2[] {
  const first = pts[0];
  const last = pts[pts.length - 1];
  return [{ x: first[0] - 120, y: first[1] }, ...pts.map(([x, y]) => ({ x, y })), { x: last[0], y: -80 }, { x: first[0] - 120, y: -80 }];
}

/** An outline of ground, point by point. */
const outline = (...pts: [number, number][]): Vec2[] => pts.map(([x, y]) => ({ x, y }));

/** The bank the castle stands on: a wall that drops sheer into the moat, and the road on top of it, from left to right. */
function rampart(...top: [number, number][]): Vec2[] {
  const first = top[0];
  const last = top[top.length - 1];
  return [...top.map(([x, y]) => ({ x, y })), { x: last[0] + 120, y: last[1] }, { x: last[0] + 120, y: -80 }, { x: first[0], y: -80 }];
}

/**
 * A boulder thrown by a catapult so as to be at `to` after `seconds` of flight, were nothing in
 * its way; `time` is when it leaves the sling, in seconds after the bridge has settled.
 */
function shot(from: Catapult, time: number, to: [number, number], seconds: number, radius: number): Attack {
  const x = from.x + from.dir * SLING.x;
  const y = from.y + SLING.y;
  const v = aim({ x, y }, { x: to[0], y: to[1] }, seconds, G);
  return { time, x, y, vx: Math.round(v.vx * 1000) / 1000, vy: Math.round(v.vy * 1000) / 1000, mass: boulderMass(radius), radius };
}

function lePremierBoulet(): LevelDef {
  const anchors = points([0, 0], [20, 0], [0, -3], [20, -3], [10, -4]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  const b = new Blueprint(anchors).road(0, 0, 20, 0);
  for (let x = 0; x < 20; x += 2) b.wood([x, 0], [x + 1, -2], [x + 2, 0]);
  b.wood([1, -2], [3, -2], [5, -2], [7, -2], [9, -2], [11, -2], [13, -2], [15, -2], [17, -2], [19, -2]);
  // One piece from the rock to the joint the catapult is aimed at.
  b.steel([10, -4], [10, 0]);
  return {
    id: 'le-premier-boulet',
    world: 6,
    name: 'Le premier boulet',
    concept: 'Le choc',
    lesson: 'choc',
    brief:
      'Le château est assiégé, et son pont a brûlé. Une charrette de vivres attend sur la rive : rebâtis-lui un passage. Mais sur la butte, une catapulte est pointée sur ton chantier. Le tracé en pointillés montre où tombera son boulet, et à quel instant : 190 kg, lancés à 60 km/h.',
    terrain: [earth([0, 0], [0, -4], [1, -9], [8, -9], [9, -4], [11, -4], [12, -9], [20, -9]), rampart([20, 0], [23, 0], [31, 1.5])],
    groundStyles: ['earth', 'masonry'],
    anchors,
    vehicles: [cart(-6, 31)],
    attacks: [shot(catapult, 0.1, [10, 0], 2.3, 0.3)],
    catapults: [catapult],
    bounds,
    view: viewBox(-14, 33, -6, 13),
    axis: 10,
    materials: ['road', 'wood', 'steel'],
    budget: 12500,
    expertBudget: 10200,
    hints: [
      'Construis d’abord le pont qu’il faudrait à la charrette seule, et teste-le. Le boulet ne pèse que 190 kg, huit fois moins qu’elle… mais regarde la jauge à l’instant où il frappe.',
      'Un choc n’est pas un poids. Le boulet arrive à 60 km/h et s’arrête en deux centièmes de seconde : pendant cet instant, il pousse comme une charge de quinze tonnes. Il lui faut un chemin solide entre le point d’impact et la roche, juste en dessous.',
      'Un treillis de bois sous le tablier : un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure. Puis une pile d’acier d’un seul tenant, de l’ancrage du rocher jusqu’au joint du tablier que vise la catapulte. Un poteau de bois de 4 m flamberait au premier choc.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Un choc n’est pas un poids : ce boulet de 190 kg a poussé un instant comme une charge de quinze tonnes. Donne-lui un chemin solide jusqu’à la roche : une pile d’acier sous le point d’impact, ou des barres de bois courtes tenues par des triangles.',
    },
    ...sky.clear(),
    theme: 'castle',
  };
}

function leBouclier(): LevelDef {
  // The road comes down from the hills: a bridge over a torrent, out of the catapult's reach, the
  // slope of the hill, then the moat, where the catapult is waiting for the wagon.
  const anchors = points([0, 0], [24, 2], [0, -3], [24, -2], [12, -3], [-2, 8], [26, 10], [-52, 7], [-36, 5], [-52, 4], [-36, 2]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  // Over the torrent the deck comes down two metres in sixteen; over the moat it climbs two metres to the gate.
  const torrent = (x: number) => r3(7 - (x + 52) / 8);
  const rise = (x: number) => r3(x / 12);
  const b = new Blueprint(anchors).road(-52, 7, -36, 5).road(0, 0, 24, 2);
  // Over the torrent, a truss above the deck: wood is not enough for its top chord, which the
  // wagon's weight squeezes hardest, nor for the bars next to the banks, which carry it all.
  const up = (x: number) => Math.round(torrent(x)) + 2;
  for (let x = -52; x < -36; x += 2) {
    const web = x < -48 || x >= -40 ? 'steel' : 'wood';
    b.add(web, x, torrent(x), x + 1, up(x + 1)).add(web, x + 1, up(x + 1), x + 2, torrent(x + 2));
  }
  for (let x = -51; x < -37; x += 2) b.steel([x, up(x)], [x + 2, up(x + 2)]);
  // Under the deck of the moat, a wooden truss whose low chord climbs by steps.
  const low = (x: number) => (x < 8 ? -2 : x < 16 ? -1 : 0);
  for (let x = 0; x < 24; x += 2) b.wood([x, rise(x)], [x + 1, low(x + 1)], [x + 2, rise(x + 2)]);
  for (let x = 1; x < 23; x += 2) b.wood([x, low(x)], [x + 2, low(x + 2)]);
  b.steel([12, -3], [11, -1]).steel([12, -3], [13, -1]).wood([0, -3], [1, -2]).steel([24, -2], [23, 0]);
  // The shield: a chain of cables from tower to tower, hanging well above the wagon.
  b.cable([-2, 8], [5, 6], [12, 6], [19, 7], [26, 10]);
  return {
    id: 'le-bouclier',
    world: 6,
    name: 'Le bouclier',
    concept: 'Arrêter en douceur',
    lesson: 'amortir',
    brief:
      'La route du château descend de la colline : un premier pont sur le torrent, puis la pente jusqu’aux douves. C’est là que la catapulte attend le chariot. Le tracé le montre : son boulet tombera sur la bâche, au milieu de la traversée. Le pont n’y peut rien… à moins de tendre un bouclier entre les deux tours. Et la porte du château est deux mètres plus haut que la rive.',
    terrain: [
      outline([-200, 7], [-52, 7], [-52, 3], [-51, -8], [-51, -80], [-200, -80]),
      outline([-51, -8], [-37, -8], [-37, -80], [-51, -80]),
      outline([-36, 5], [-14, 0], [0, 0], [0, -4], [1, -8], [10, -8], [11, -3], [13, -3], [14, -8], [24, -8], [24, -80], [-37, -80], [-37, -8], [-36, 1]),
      rampart([24, 2]),
    ],
    groundStyles: ['earth', 'earth', 'earth', 'masonry'],
    anchors,
    // The road: level on the hilltop, down over the torrent, down the hill, level to the moat, up to the gate.
    course: [
      [-120, 7],
      [-52, 7],
      [-36, 5],
      [-14, 0],
      [0, 0],
      [24, 2],
      [120, 2],
    ],
    vehicles: [wagon(-60, 36)],
    attacks: [shot(catapult, 17.25, [10.3, 3.6], 2.4, 0.3)],
    catapults: [catapult],
    bounds: { ...bounds, minX: -120 },
    view: viewBox(-66, 36, -6, 15),
    water: { level: -4.5, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 36000,
    expertBudget: 29000,
    hints: [
      'Deux ponts. Le premier, sur le torrent, est hors de portée de la catapulte : il n’a que le chariot à porter, et ses 4,4 tonnes demandent déjà mieux que du bois seul. Pour le second, regarde où finit le tracé, et la silhouette en pointillés du chariot à cet instant. Tout ce que tu construis sur le chemin du boulet l’arrête avant : c’est ton bouclier.',
      'Un câble tendu d’une tour à l’autre arrêterait le boulet net… et casserait. Laisse-lui du mou : un filet qui pend plie sous le choc, arrête le boulet sur un mètre au lieu d’un doigt, et tire d’autant moins sur ses ancrages. Ce qui plie un peu souffre moins.',
      'Sur le torrent, un treillis au-dessus du tablier : un triangle sur chaque tronçon, pointe à 2 m au-dessus de la route, les pointes reliées par une membrure d’acier ; en acier aussi, les deux triangles les plus proches de chaque rive. Sur les douves, sous le tablier, un treillis de bois dont la membrure basse monte par paliers, deux jambes d’acier sur l’îlot et une jambe depuis chaque paroi. Au-dessus, le filet : une chaîne de quatre câbles d’une tour à l’autre, dont les joints pendent 6 à 7 m au-dessus de la rive.',
    ],
    solution: b.build(),
    failTips: {
      struck: 'Le pont a tenu, mais rien n’a arrêté le boulet. Tends un bouclier sur son chemin, au-dessus du chariot : un filet de câbles accroché aux deux tours, avec du mou pour qu’il plie sans casser.',
      blow: 'Le bouclier a pris le choc de plein fouet. Un câble trop tendu ne plie pas : il arrête le boulet net et casse. Laisse pendre ton filet d’une tour à l’autre : plus il a de mou, moins il souffre.',
    },
    ...sky.clear(),
    theme: 'castle',
  };
}

function tirCroise(): LevelDef {
  // A stone pier in the middle of the river: the deck climbs to it from each bank, and its top is there to hang things from.
  const anchors = points([0, 0], [28, 0], [14, 2], [14, 8], [0, -3], [28, -3]);
  const left: Catapult = { x: -8, y: 3, dir: 1 };
  const right: Catapult = { x: 36, y: 3, dir: -1 };
  // The deck climbs two metres in twelve, runs level past the pier, and comes down again:
  // its joints are two metres apart, a third of a metre up or down at each on the slopes.
  const rise = (x: number) => Math.round((Math.min(x, 28 - x, 12) / 6) * 1000) / 1000;
  // Under it, a girder one metre deep that follows the hump.
  const low = (x: number) => Math.round(rise(x)) - 1;
  const b = new Blueprint(anchors).road(0, 0, 12, 2).road(12, 2, 16, 2).road(16, 2, 28, 0);
  for (let x = 0; x < 28; x += 2) b.wood([x, rise(x)], [x + 1, low(x + 1)], [x + 2, rise(x + 2)]);
  for (let x = 1; x < 27; x += 2) b.wood([x, low(x)], [x + 2, low(x + 2)]);
  // Stays to the joints the boulders come down on: there the blow has two ways to go.
  for (const x of [8, 10, 18, 20]) b.cable([14, 8], [x, rise(x)]);
  return {
    id: 'tir-croise',
    world: 6,
    name: 'Tir croisé',
    concept: 'Deux chemins',
    lesson: 'redondance',
    brief:
      'Une pile de pierre se dresse au milieu de la rivière : de quoi haubaner tout le pont depuis son sommet, ou le poser dessus. Mais l’ennemi tient les hauteurs des deux rives, et ses deux catapultes tirent l’une après l’autre. Ici, un pont qui ne compte que sur une seule sorte d’appui ne passera pas la journée.',
    terrain: [earth([0, 0], [0, -4], [1, -9], [27, -9], [28, -4], [28, 0], [148, 0])],
    anchors,
    vehicles: [rider(-3, 44), cart(-8, 38)],
    attacks: [shot(left, 4.1, [8, 1.33], 2.2, 0.3), shot(right, 6.9, [20, 1.33], 2.2, 0.3)],
    catapults: [left, right],
    bounds,
    view: viewBox(-13, 41, -6, 13),
    axis: 14,
    water: { level: -4.5, waveAmp: 0.06, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 19000,
    expertBudget: 14800,
    hints: [
      'Essaie les deux ponts que tu connais. Suspendu à ses seuls haubans, le tablier se déchire : le câble frappé tire d’un coup sec sur son joint. Posé sur un simple treillis, il casse aussi : le boulet tombe en pleine travée, loin de tout appui.',
      'Aucun des deux ne tient seul, mais ensemble ils tiennent. Là où le boulet tombe, le choc a alors deux chemins pour s’en aller : le hauban, vers le sommet de la pile, et le treillis, vers les appuis. Chacun n’en porte qu’une part. Ne laisse jamais une charge dépendre d’une seule pièce : c’est la redondance.',
      'Le tablier en trois parties : une rampe depuis chaque rive, un palier devant la pile. Dessous, un treillis de bois d’un mètre de haut, qui suit la pente : un V sous chaque tronçon, pointes reliées par une membrure. Et quatre haubans depuis le sommet de la pile, vers les joints situés à 8 et 10 m de chaque rive, là où tombent les boulets.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Là où ce boulet est tombé, le choc n’avait qu’un chemin pour s’en aller, et ce chemin a cédé. Donne-lui-en deux : un treillis tout le long du tablier, qui relie chaque joint à ses voisins, et un hauban vers le joint où tombe le boulet.',
    },
    ...sky.cloudy(),
    theme: 'castle',
  };
}

function leSiege(): LevelDef {
  // A long road to the castle. First a ravine, with a needle of rock in the middle of it: the road
  // climbs 3 m across it. Then the ridge the besiegers hold, down to the moat. Then two bridges,
  // one on each side of a barbican that stands in the water: down 1 m, up 3 m to the gate.
  const S = 40;
  const anchors = points(
    // The ravine: its two banks, the foot of each wall, the ledge of the needle at road level and its tip.
    [0, 0],
    [20, 3],
    [0, -3],
    [20, 0],
    [10, 1.5],
    [10, 9.5],
    // The moat: the banks of each bridge, the foot of each wall, and three tower tops.
    [S, 0],
    [S + 14, -1],
    [S + 18, -1],
    [S + 38, 2],
    [S, -3],
    [S + 14, -4],
    [S + 18, -4],
    [S + 38, -2],
    [S - 2, 8],
    [S + 16, 9],
    [S + 40, 11],
  );
  const catapult: Catapult = { x: S - 9, y: 3, dir: 1 };
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const ravine = (x: number) => r3(0.15 * x);
  const first = (x: number) => r3(-(x - S) / 14);
  const second = (x: number) => r3(-1 + 0.15 * (x - S - 18));
  const b = new Blueprint(anchors).road(0, 0, 10, 1.5).road(10, 1.5, 20, 3).road(S, 0, S + 14, -1).road(S + 18, -1, S + 38, 2);
  // A truss under a bridge, which follows its slope by steps of one metre: a V under each piece
  // of deck, the points joined by a chord. `steel` lists the deck joints whose two bars are of steel.
  const truss = (x0: number, x1: number, y: (x: number) => number, depth: number, steel: number[] | 'all') => {
    const low = (x: number) => Math.round(y(x)) - depth;
    const mat = (joint: number) => (steel === 'all' || steel.includes(joint) ? 'steel' : 'wood');
    for (let x = x0; x < x1; x += 2) b.add(mat(x), x, y(x), x + 1, low(x + 1)).add(mat(x + 2), x + 1, low(x + 1), x + 2, y(x + 2));
    for (let x = x0 + 1; x < x1 - 1; x += 2) b.add(steel === 'all' ? 'steel' : 'wood', x, low(x), x + 2, low(x + 2));
  };
  // The ravine is out of the catapult's reach: only the ox-cart counts there. A wooden girder
  // cannot carry it alone, nor can stays alone: the girder hangs from the tip of the needle.
  truss(0, 20, ravine, 1, []);
  for (const x of [4, 6, 14, 16]) b.cable([10, 9.5], [x, ravine(x)]);
  // The first bridge of the moat is the one the shield covers: wood will do, with steel only
  // where the ox-cart's weight goes down into the props.
  truss(S, S + 14, first, 1, [S + 2, S + 4, S + 10, S + 12]);
  // The second takes three boulders: steel all the way, two metres deep.
  truss(S + 18, S + 38, second, 2, 'all');
  // A prop from the foot of each wall shortens each span by three metres at each end.
  b.steel([S, -3], [S + 3, -1]).steel([S + 14, -4], [S + 11, -2]).steel([S + 18, -4], [S + 21, -3]).steel([S + 38, -2], [S + 35, 0]);
  // The shield, where the ox-cart is aimed at: a chain that hangs from tower to tower.
  b.cable([S - 2, 8], [S + 1, 6], [S + 4, 5], [S + 7, 5], [S + 10, 5], [S + 13, 6], [S + 16, 9]);
  // When each boulder is wanted where it is aimed, in seconds after the start of the test.
  const landing = (seconds: number, to: [number, number], flight: number) => shot(catapult, r3(seconds - 1.4 - flight), to, flight, 0.3);
  return {
    id: 'le-siege',
    world: 6,
    name: 'Le siège',
    concept: 'Tout à la fois',
    lesson: 'parabole',
    brief:
      'Le château est assiégé. Un cavalier ouvre la route à un char à bœufs chargé de pierre de taille, de quoi relever le rempart : 8,6 tonnes, le plus lourd que tu aies eu à faire passer. Trois ponts à bâtir : au-dessus du ravin, autour de son aiguille de roche, puis de part et d’autre de la barbacane, sous le tir de la catapulte. Elle tirera quatre fois. Regarde où tombe chaque boulet, et qui sera là à cet instant.',
    terrain: [
      outline([-150, 0], [0, 0], [0, -4], [1, -9], [19, -9], [19, -80], [-150, -80]),
      outline([20, 3], [36, 0], [S, 0], [S, -4], [S + 1, -9], [S + 12.5, -9], [S + 12.5, -80], [19, -80], [19, -9], [20, -4]),
      outline([S + 14, -1], [S + 18, -1], [S + 18, -4], [S + 19.5, -9], [S + 19.5, -80], [S + 12.5, -80], [S + 12.5, -9], [S + 14, -4]),
      outline([S + 19.5, -9], [S + 38, -9], [S + 38, -80], [S + 19.5, -80]),
      rampart([S + 38, 2]),
    ],
    groundStyles: ['earth', 'earth', 'masonry', 'earth', 'masonry'],
    // The needle of rock in the ravine: the road passes in front of it, on its ledge.
    backdrop: [outline([7.2, -12], [7.9, -5], [8.5, -1], [8.9, 2.5], [9.3, 6], [9.55, 9.1], [9.8, 9.6], [10.25, 9.6], [10.5, 8.9], [10.9, 5], [11.3, 1.5], [11.9, -3], [12.8, -12])],
    // The road: up over the ravine, down the ridge, down to the barbican, up to the gate.
    course: [
      [-80, 0],
      [0, 0],
      [20, 3],
      [36, 0],
      [S, 0],
      [S + 14, -1],
      [S + 18, -1],
      [S + 38, 2],
      [200, 2],
    ],
    anchors,
    vehicles: [rider(-3, S + 52), oxcart(-10, S + 42)],
    attacks: [
      landing(11.75, [S + 26, second(S + 26)], 2.8),
      landing(20, [S + 30, second(S + 30)], 2.8),
      landing(27.9, [S + 11.45, 0.6], 2.3),
      landing(32.3, [S + 34, second(S + 34)], 2.8),
    ],
    catapults: [catapult],
    bounds: { ...bounds, maxX: 200 },
    view: viewBox(-14, S + 46, -8, 17),
    water: { level: -4.5, waveAmp: 0.06, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 57000,
    expertBudget: 50500,
    hints: [
      'Trois ponts, trois situations. Le ravin est hors de portée de la catapulte : là, seul le poids du char compte. Le pont suivant est celui où le char est visé. Le dernier, qui monte à la porte, reçoit trois boulets, toujours loin du convoi : c’est lui que la catapulte veut briser.',
      'Au ravin, ni un treillis de bois ni des haubans ne portent le char à eux seuls : il faut les deux, les haubans partant de la pointe de l’aiguille. Sur le deuxième pont, un filet tendu entre les deux tours arrête le boulet, et du bois suffit alors dessous, avec une béquille d’acier au pied de chaque mur. Le dernier encaisse les chocs : de l’acier partout, en triangles profonds de deux mètres.',
      'Ravin : un treillis de bois d’un mètre de haut sous tout le tablier, et quatre haubans depuis la pointe de l’aiguille, vers les joints situés à 4 et 6 m de part et d’autre. Deuxième pont : un treillis de bois d’un mètre de haut, une béquille d’acier depuis le pied de chaque mur jusqu’à sa membrure, de l’acier pour les deux barres qui montent de chaque béquille au tablier ; au-dessus, un filet de six câbles d’une tour à l’autre, qui descend jusqu’à 5 m au-dessus de la route. Dernier pont : un treillis d’acier de deux mètres de haut, et une béquille depuis le pied de chaque mur.',
    ],
    solution: b.build(),
    failTips: {
      struck: 'Le boulet a atteint le char sur le deuxième pont. Tends un filet de câbles au-dessus, d’une tour à l’autre, et laisse-le pendre : il pliera sous le choc sans casser.',
      blow: 'Un choc secoue toute la travée, pas seulement l’endroit où il tombe : une barre de bois a cédé loin du boulet. Sous le dernier pont, mets de l’acier partout, en triangles profonds qui relient chaque joint à ses voisins.',
    },
    ...sky.clear(),
    theme: 'castledusk',
  };
}

export const FORTRESS_LEVELS: LevelDef[] = [lePremierBoulet(), leBouclier(), tirCroise(), leSiege()];
