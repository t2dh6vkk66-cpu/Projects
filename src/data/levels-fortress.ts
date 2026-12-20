import { Blueprint } from '../sim/design';
import { aim, boulderMass } from '../sim/projectiles';
import type { Attack, Vec2 } from '../sim/types';
import { bounds, spawn } from './level-kit';
import { SLING, points, viewBox, type Catapult, type LevelDef, type WorldDef } from './level-types';
import { deckOnTruss, trussPoint } from './trusses';
import { sky } from './weather';

export const FORTRESS: WorldDef = { id: 6, name: 'La forteresse', subtitle: 'Tenir sous les boulets', theme: 'castle' };

const G = 9.81;

const rider = spawn('rider');
const cart = spawn('cart');
const wagon = spawn('wagon');
const oxcart = spawn('oxcart');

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
  // The road climbs 12 m to the castle on its hill: a bridge over a stream, a steep stretch of
  // hillside under a crag the besiegers hold, then a viaduct of 40 m over a dry ravine where three
  // rocks stand. The catapult is on the crag, above the road: its boulders come down on the viaduct.
  const anchors = points(
    // The stream: its banks and the foot of each wall.
    [0, 0],
    [14, 2],
    [0, -3],
    [14, -1],
    // The ravine: its banks, the foot of each wall, and the top of each rock.
    [30, 6],
    [70, 12],
    [30, 3],
    [70, 9],
    [40, 4],
    [52, 6],
    [56, 6],
  );
  const catapult: Catapult = { x: 21.5, y: 13, dir: 1 };
  const viaduct = (x: number) => Math.round((6 + 0.15 * (x - 30)) * 1000) / 1000;
  const b = new Blueprint(anchors);
  // A wooden truss under each deck, and a wooden leg from the foot of each wall: enough for two carts.
  deckOnTruss(b, 0, 0, 14, 2, { web: () => 'wood', chord: 'wood' });
  b.wood([0, -3], trussPoint(0, 0, 14, 2, 0)).wood(trussPoint(0, 0, 14, 2, 6), [14, -1]);
  deckOnTruss(b, 30, 6, 70, 12, { web: () => 'wood', chord: 'wood' });
  b.wood([30, 3], trussPoint(30, 6, 70, 12, 0)).wood(trussPoint(30, 6, 70, 12, 19), [70, 9]);
  // Under the first boulder, which lands above a rock: a steel post straight down to it.
  b.steel([40, 4], [40, viaduct(40)]);
  // Under the second, which lands between two rocks: a steel leg from each, meeting under the blow.
  b.steel([52, 6], [54, viaduct(54)]).steel([56, 6], [54, viaduct(54)]);
  return {
    id: 'le-premier-boulet',
    rev: 2,
    world: 6,
    name: 'Sous la falaise',
    concept: 'Le choc',
    lesson: 'choc',
    brief:
      'La route monte au château : un pont sur le ruisseau, une côte raide, puis quarante mètres de viaduc au-dessus d’un ravin sec. L’ennemi tient la falaise qui domine la côte, et sa catapulte tirera deux fois sur le viaduc. Le tracé en pointillés montre où tombera chaque boulet, et à quel instant. Deux charrettes de vivres doivent passer.',
    terrain: [
      outline([-150, 0], [0, 0], [0, -4], [1, -7], [13, -7], [13, -80], [-150, -80]),
      outline([14, 2], [30, 6], [30, 1], [31, -2], [31, -80], [13, -80], [13, -7], [14, -3]),
      outline(
        [31, -2],
        [38.6, -2],
        [39.4, 3.4],
        [39.7, 4],
        [40.3, 4],
        [40.6, 3.4],
        [41.4, -2],
        [50.2, -2],
        [51.3, 5.4],
        [51.7, 6],
        [52.3, 6],
        [52.8, 5],
        [53.4, 3.6],
        [54.6, 3.6],
        [55.2, 5],
        [55.7, 6],
        [56.3, 6],
        [56.7, 5.4],
        [57.8, -2],
        [70, -2],
        [70, -80],
        [31, -80],
      ),
      rampart([70, 12]),
    ],
    groundStyles: ['earth', 'earth', 'earth', 'masonry'],
    // The crag above the steep stretch of road: the catapult stands on top of it.
    backdrop: [outline([11.5, -8], [13.2, 3], [15, 8.2], [16.8, 12.2], [18, 13], [25.4, 13], [26.6, 12.3], [28.2, 9], [29.6, 4.5], [31.5, -8])],
    // The road: up over the stream, up the hillside, up over the ravine to the gate.
    course: [
      [-80, 0],
      [0, 0],
      [14, 2],
      [30, 6],
      [70, 12],
      [190, 12],
    ],
    anchors,
    vehicles: [cart(-6, 86), cart(-27, 78)],
    // The first lands 8 m ahead of the first cart; the second between the two, far from both.
    attacks: [shot(catapult, 7.06, [40, viaduct(40)], 2.3, 0.3), shot(catapult, 15.53, [54, viaduct(54)], 2.7, 0.3)],
    catapults: [catapult],
    bounds: { ...bounds, maxX: 200, maxY: 50 },
    view: viewBox(-31, 86, -8, 26),
    water: { level: -3.5, waveAmp: 0.04, waveLength: 8, wavePeriod: 3.2 },
    materials: ['road', 'wood', 'steel'],
    budget: 36000,
    expertBudget: 28500,
    hints: [
      'Construis d’abord ce qu’il faut aux charrettes seules : un treillis de bois sous chaque tablier, et des appuis sur les rochers du ravin, car quarante mètres d’une seule portée ne tiennent pas. Teste. Un boulet ne pèse que 190 kg, huit fois moins qu’une charrette… mais regarde la jauge à l’instant où il frappe.',
      'Un choc n’est pas un poids. Le boulet arrive à près de 70 km/h et s’arrête en deux centièmes de seconde : pendant cet instant, il pousse comme une charge de plus de quinze tonnes. Il lui faut un chemin court, droit et solide jusqu’à la roche. Le premier tombe juste au-dessus d’un rocher. Le second tombe entre deux rochers : rien n’est dessous.',
      'Sur le ruisseau et sur le ravin, un treillis de bois sous le tablier : un V sous chaque tronçon, pointes à 2 m sous la route, reliées par une membrure, et une jambe de bois depuis le pied de chaque mur. Sous le premier point de chute, un poteau d’acier d’un seul tenant, du rocher au tablier : en bois, il flamberait. Sous le second, deux jambes de force en acier, une depuis chacun des deux rochers, qui se rejoignent au joint du tablier où tombe le boulet.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Un choc n’est pas un poids : ce boulet de 190 kg a poussé un instant comme une charge de quinze tonnes. Donne-lui un chemin court et solide jusqu’à la roche : un poteau d’acier sous le point de chute, ou deux jambes de force en acier depuis les rochers voisins.',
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
    ...sky.cloudy(),
    theme: 'castle',
  };
}

function tirCroise(): LevelDef {
  // The road dives 5 m into a valley, crosses the river on 52 m of bridge and climbs 5 m to the
  // fortress. Two stone piers stand in the river, each with a mast to hang the bridge from. The
  // besiegers hold both slopes: a catapult on each, which fires on its own end of the bridge.
  const anchors = points([0, 0], [52, 0], [14, 1], [38, 1], [14, 9], [38, 9], [0, -3], [52, -3]);
  const left: Catapult = { x: -8, y: 3, dir: 1 };
  const right: Catapult = { x: 60, y: 3, dir: -1 };
  // The deck climbs one metre to each pier and runs level between them.
  const rise = (x: number) => Math.round((Math.min(x, 52 - x, 14) / 14) * 1000) / 1000;
  // Under it, a girder one metre deep that follows it.
  const low = (x: number) => Math.round(rise(x)) - 1;
  const b = new Blueprint(anchors).road(0, 0, 14, 1).road(14, 1, 38, 1).road(38, 1, 52, 0);
  for (let x = 0; x < 52; x += 2) b.wood([x, rise(x)], [x + 1, low(x + 1)], [x + 2, rise(x + 2)]);
  for (let x = 1; x < 51; x += 2) b.wood([x, low(x)], [x + 2, low(x + 2)]);
  // Stays from each mast: two to its side span, one of them to the joint the boulder comes down
  // on, where the blow then has two ways to go; two to the long span between the piers.
  for (const x of [6, 10]) b.cable([14, 9], [x, rise(x)]).cable([38, 9], [52 - x, rise(52 - x)]);
  for (const x of [18, 22]) b.cable([14, 9], [x, 1]).cable([38, 9], [52 - x, 1]);
  return {
    id: 'tir-croise',
    rev: 2,
    world: 6,
    name: 'Tir croisé',
    concept: 'Deux chemins',
    lesson: 'redondance',
    brief:
      'Trois cavaliers portent un message à la forteresse. La route plonge dans la vallée, franchit la rivière et remonte vers la porte : cinquante-deux mètres de pont, avec deux piles de pierre pour le porter et deux mâts pour le haubaner. Mais l’ennemi tient les deux versants, et ses deux catapultes tirent l’une après l’autre, chacune sur son bout du pont. La pluie ne les arrête pas.',
    terrain: [
      outline([-160, 5], [-22, 5], [-4, 0], [0, 0], [0, -4], [1, -9], [1, -80], [-160, -80]),
      outline([1, -9], [51, -9], [51, -80], [1, -80]),
      outline([52, 0], [56, 0], [74, 5], [74, -80], [51, -80], [51, -9], [52, -4]),
      rampart([74, 5]),
    ],
    groundStyles: ['earth', 'earth', 'earth', 'masonry'],
    // The road: level on the hilltop, down into the valley, over the river, up to the fortress.
    course: [
      [-100, 5],
      [-22, 5],
      [-4, 0],
      [0, 0],
      [14, 1],
      [38, 1],
      [52, 0],
      [56, 0],
      [74, 5],
      [200, 5],
    ],
    anchors,
    vehicles: [rider(-23.5, 96), rider(-31.5, 88), rider(-39.5, 80)],
    // The first falls far ahead of the riders, on the far end of the bridge; the second behind the last of them.
    attacks: [shot(right, 5.41, [46, rise(46)], 2.2, 0.3), shot(left, 6.89, [6, rise(6)], 2.2, 0.3)],
    catapults: [left, right],
    bounds: { ...bounds, minX: -120, maxX: 200 },
    view: viewBox(-42, 92, -7, 17),
    axis: 26,
    water: { level: -4.5, waveAmp: 0.06, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 38000,
    expertBudget: 24000,
    hints: [
      'Les cavaliers ne pèsent presque rien : ici, c’est pour les boulets qu’il faut construire. Regarde où tombe chacun : près d’une rive, loin des piles. Essaie un pont posé sur un simple treillis : il casse là où le boulet tombe. Essaie un pont suspendu à ses seuls haubans : le tablier se déchire.',
      'Aucun des deux ne tient seul, mais ensemble ils tiennent. Là où le boulet tombe, le choc a alors deux chemins pour s’en aller : le hauban, vers le sommet du mât, et le treillis, vers les appuis. Chacun n’en porte qu’une part. Ne laisse jamais une charge dépendre d’une seule pièce : c’est la redondance.',
      'Sous tout le tablier, un treillis de bois d’un mètre de haut : un V sous chaque tronçon, pointes reliées par une membrure. Depuis le sommet de chaque mât, quatre haubans : deux vers la travée de rive, aux joints situés à 6 et 10 m de la rive (le boulet tombe sur le premier), et deux vers la grande travée, à 4 et 8 m de la pile. L’outil Miroir construit l’autre moitié.',
    ],
    solution: b.build(),
    failTips: {
      blow: 'Là où ce boulet est tombé, le choc n’avait qu’un chemin pour s’en aller, et ce chemin a cédé. Donne-lui-en deux : un treillis tout le long du tablier, qui relie chaque joint à ses voisins, et un hauban depuis le mât vers le joint où tombe le boulet.',
    },
    ...sky.rain(),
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
      'Au ravin, ni un treillis de bois ni des haubans ne portent le char à eux seuls : il faut les deux, les haubans partant de la pointe de l’aiguille. Sur le deuxième pont, un filet tendu entre les deux tours arrête le boulet, et du bois suffit alors dessous, avec une jambe de force en acier au pied de chaque mur. Le dernier encaisse les chocs : de l’acier partout, en triangles profonds de deux mètres.',
      'Ravin : un treillis de bois d’un mètre de haut sous tout le tablier, et quatre haubans depuis la pointe de l’aiguille, vers les joints situés à 4 et 6 m de part et d’autre. Deuxième pont : un treillis de bois d’un mètre de haut, une jambe de force en acier depuis le pied de chaque mur jusqu’à sa membrure, de l’acier pour les deux barres qui montent de chaque jambe de force au tablier ; au-dessus, un filet de six câbles d’une tour à l’autre, qui descend jusqu’à 5 m au-dessus de la route. Dernier pont : un treillis d’acier de deux mètres de haut, et une jambe de force depuis le pied de chaque mur.',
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
