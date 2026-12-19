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
  const anchors = points([0, 0], [24, 2], [0, -3], [24, -2], [12, -3], [-2, 8], [26, 10]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  // The deck climbs two metres to the gate: its joints are two metres apart, each a sixth of a metre above the last.
  const rise = (x: number) => Math.round((x / 12) * 1000) / 1000;
  // Under it, a wooden truss whose low chord climbs by steps.
  const low = (x: number) => (x < 8 ? -2 : x < 16 ? -1 : 0);
  const b = new Blueprint(anchors).road(0, 0, 24, 2);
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
      'Cette fois, la catapulte ne vise plus le pont : elle vise le chariot. Le tracé le montre : son boulet tombera sur la bâche, au milieu de la traversée. Le pont n’y peut rien… à moins de tendre un bouclier entre les deux tours. Et la route grimpe : la porte du château est deux mètres plus haut que la rive.',
    terrain: [earth([0, 0], [0, -4], [1, -8], [10, -8], [11, -3], [13, -3], [14, -8], [24, -8]), rampart([24, 2])],
    groundStyles: ['earth', 'masonry'],
    anchors,
    vehicles: [wagon(-8, 36)],
    attacks: [shot(catapult, 3.2, [10.3, 3.6], 2.4, 0.3)],
    catapults: [catapult],
    bounds,
    view: viewBox(-14.5, 36, -6, 13),
    water: { level: -4.5, waveAmp: 0.05, waveLength: 9, wavePeriod: 3.4 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 20500,
    expertBudget: 17000,
    hints: [
      'Regarde où finit le tracé, et la silhouette en pointillés du chariot à cet instant. Tout ce que tu construis sur le chemin du boulet l’arrête avant : c’est ton bouclier. Il doit passer bien au-dessus du chariot, qui mesure près de 3 m de haut.',
      'Un câble tendu d’une tour à l’autre arrêterait le boulet net… et casserait. Laisse-lui du mou : un filet qui pend plie sous le choc, arrête le boulet sur un mètre au lieu d’un doigt, et tire d’autant moins sur ses ancrages. Ce qui plie un peu souffre moins.',
      'Sous le tablier, un treillis de bois dont la membrure basse monte par paliers, deux jambes d’acier sur l’îlot et une jambe depuis chaque paroi. Au-dessus, le filet : une chaîne de quatre câbles d’une tour à l’autre, dont les joints pendent 6 à 7 m au-dessus de la rive.',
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
    ...sky.clear(),
    theme: 'castle',
  };
}

function leSiege(): LevelDef {
  // The road goes down to a barbican that stands in the moat, then climbs to the gate: two bridges,
  // with the foot of a wall under each end of each, and three tower tops to hang things from.
  const anchors = points([0, 0], [14, -1], [18, -1], [38, 2], [0, -3], [14, -4], [18, -4], [38, -2], [-2, 8], [16, 9], [40, 11]);
  const catapult: Catapult = { x: -9, y: 3, dir: 1 };
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const first = (x: number) => r3(-x / 14);
  const second = (x: number) => r3(-1 + 0.15 * (x - 18));
  const b = new Blueprint(anchors).road(0, 0, 14, -1).road(18, -1, 38, 2);
  // A truss under each bridge, which follows its slope by steps of one metre: a V under each piece
  // of deck, the points joined by a chord. `steel` lists the deck joints whose two bars are of steel.
  const truss = (x0: number, x1: number, y: (x: number) => number, depth: number, steel: number[] | 'all') => {
    const low = (x: number) => Math.round(y(x)) - depth;
    const mat = (joint: number) => (steel === 'all' || steel.includes(joint) ? 'steel' : 'wood');
    for (let x = x0; x < x1; x += 2) b.add(mat(x), x, y(x), x + 1, low(x + 1)).add(mat(x + 2), x + 1, low(x + 1), x + 2, y(x + 2));
    for (let x = x0 + 1; x < x1 - 1; x += 2) b.add(steel === 'all' ? 'steel' : 'wood', x, low(x), x + 2, low(x + 2));
  };
  // The first bridge is the one the shield covers: wood will do, one metre deep, with steel only
  // where the ox-cart's weight goes down into the props.
  truss(0, 14, first, 1, [2, 4, 10, 12]);
  // The second takes three boulders: steel all the way, two metres deep.
  truss(18, 38, second, 2, 'all');
  // A prop from the foot of each wall shortens each span by three metres at each end.
  b.steel([0, -3], [3, -1]).steel([14, -4], [11, -2]).steel([18, -4], [21, -3]).steel([38, -2], [35, 0]);
  // The shield over the first bridge, where the ox-cart is aimed at: a chain that hangs from tower to tower.
  b.cable([-2, 8], [1, 6], [4, 5], [7, 5], [10, 5], [13, 6], [16, 9]);
  // When each boulder is wanted where it is aimed, in seconds after the start of the test.
  const landing = (seconds: number, to: [number, number], flight: number) => shot(catapult, r3(seconds - 1.4 - flight), to, flight, 0.3);
  return {
    id: 'le-siege',
    world: 6,
    name: 'Le siège',
    concept: 'Tout à la fois',
    lesson: 'parabole',
    brief:
      'Le château est assiégé. Un cavalier ouvre la route à un char à bœufs chargé de pierre de taille, de quoi relever le rempart : 8,6 tonnes, le plus lourd que tu aies eu à faire passer. La route descend jusqu’à la barbacane, au milieu des douves, puis remonte vers la porte : deux ponts à bâtir. Et la catapulte tirera quatre fois. Regarde où tombe chaque boulet, et qui sera là à cet instant.',
    terrain: [
      earth([0, 0], [0, -4], [1, -9], [12.5, -9]),
      [
        { x: 14, y: -1 },
        { x: 18, y: -1 },
        { x: 18, y: -4 },
        { x: 19.5, y: -9 },
        { x: 19.5, y: -80 },
        { x: 12.5, y: -80 },
        { x: 12.5, y: -9 },
        { x: 14, y: -4 },
      ],
      [
        { x: 19.5, y: -9 },
        { x: 38, y: -9 },
        { x: 38, y: -80 },
        { x: 19.5, y: -80 },
      ],
      rampart([38, 2]),
    ],
    groundStyles: ['earth', 'masonry', 'earth', 'masonry'],
    anchors,
    vehicles: [rider(-3, 52), oxcart(-10, 42)],
    attacks: [
      landing(5, [26, second(26)], 2.8),
      landing(8.7, [30, second(30)], 2.8),
      landing(10.9, [11.45, 0.6], 2.3),
      landing(15.3, [34, second(34)], 2.8),
    ],
    catapults: [catapult],
    bounds,
    view: viewBox(-14.5, 45, -7, 17),
    water: { level: -4.5, waveAmp: 0.06, waveLength: 10, wavePeriod: 3.6 },
    materials: ['road', 'wood', 'steel', 'cable'],
    budget: 42000,
    expertBudget: 35500,
    hints: [
      'Lis le plan, tir après tir. Trois boulets tombent sur le second pont, loin du cavalier comme du char : c’est le pont qu’ils visent. Le troisième tir, lui, vise le char à bœufs pendant qu’il traverse le premier pont : rien de ce que tu mets sous le tablier ne l’arrêtera.',
      'À chaque pont sa défense. Le second encaisse les chocs : il lui faut de l’acier partout, en triangles profonds de deux mètres. Le premier n’a que le convoi à porter si tu l’abrites : un filet entre la tour de la rive et celle de la barbacane arrête le boulet, et du bois suffit alors dessous. Mais le char à bœufs pèse 8,6 tonnes : prévois une béquille d’acier depuis le pied de chaque mur.',
      'Premier pont : un treillis de bois d’un mètre de haut, une béquille d’acier depuis le pied de chaque mur jusqu’à sa membrure, et de l’acier pour les deux barres qui montent de chaque béquille au tablier. Second pont : un treillis d’acier de deux mètres de haut, avec ses deux béquilles. Au-dessus du premier, un filet : une chaîne de six câbles d’une tour à l’autre, qui descend jusqu’à 5 m au-dessus de la rive.',
    ],
    solution: b.build(),
    failTips: {
      struck: 'Le boulet a atteint le convoi sur le premier pont. Tends un filet de câbles au-dessus, de la tour de la rive à celle de la barbacane, et laisse-le pendre : il pliera sous le choc sans casser.',
      blow: 'Un choc secoue toute la travée, pas seulement l’endroit où il tombe : une barre de bois a cédé loin du boulet. Sous le second pont, mets de l’acier partout, en triangles profonds qui relient chaque joint à ses voisins.',
    },
    ...sky.clear(),
    theme: 'castledusk',
  };
}

export const FORTRESS_LEVELS: LevelDef[] = [lePremierBoulet(), leBouclier(), tirCroise(), leSiege()];
