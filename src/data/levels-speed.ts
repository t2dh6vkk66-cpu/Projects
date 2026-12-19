import { Blueprint } from '../sim/design';
import type { VehicleSpawn } from '../sim/types';
import { spawn } from './level-kit';
import { ground, points, viewBox, type LevelDef, type WorldDef } from './level-types';
import { groundUnder, lineHeight, roadLine, type Corner } from './road-line';
import { sky } from './weather';

// ───────────────────────────── La mine ─────────────────────────────

export const MINE: WorldDef = { id: 9, name: 'La mine', subtitle: 'Prendre de l’élan, sauter, se recevoir', theme: 'mine' };

/** An empty tub, and one heaped with ore: neither has an engine. They are let go on the slope where they wait. */
const tub = spawn('tub');
const orecar = spawn('orecar');

const mm = (v: number): number => Math.round(v * 1000) / 1000;

/** A needle of rock standing in a gap: its flat top, a metre wide, around `x` at height `top`, down to the bed at `floor`. */
function needle(x: number, top: number, floor: number): [number, number][] {
  return [
    [x - 1.4, floor],
    [x - 0.5, top],
    [x + 0.5, top],
    [x + 1.4, floor],
  ];
}

function lePlanIncline(): LevelDef {
  // The hollow: seven strokes of 8 m whose slope goes from 3 in 8 down to 3 in 8 up, an eighth at a time.
  const dip: [number, number][] = [
    [36, 7],
    [44, 4],
    [52, 2],
    [60, 1],
    [68, 1],
    [76, 2],
    [84, 4],
    [92, 7],
  ];
  // Under each turn of that line but the two ends, two metres below it, the top of a needle of rock.
  const rocks = dip.slice(1, -1).map(([x, y]): [number, number] => [x, y - 2]);
  // The yard of the mine, the incline at 1 in 2 and its gap, the hollow, and the climb to the bins.
  const top = 19.5;
  const crest = 92 + (top - 7) / 0.375;
  const corners: Corner[] = [
    [-60, 26],
    [-4, 26, 6],
    [4, 22],
    [16, 16],
    [28, 10, 8],
    ...dip,
    [mm(crest), top, 10],
    [200, top],
  ];
  const line = roadLine(corners);
  const deck = (x: number) => mm(lineHeight(corners, x));
  const anchors = points([4, 22], [16, 16], [10, 17], [4, 19], [16, 14], [36, 7], [92, 7], [36, 4], [92, 4], ...rocks);

  const b = new Blueprint(anchors);
  // The gap in the incline: a sloping deck on a post and two struts from the needle, a strut from each wall.
  b.road(4, 22, 16, 16).wood([10, 17], [10, 19]).wood([10, 17], [8, 20]).wood([10, 17], [12, 18]).wood([4, 19], [6, 21]).wood([16, 14], [14, 17]);
  // The hollow: the deck from turn to turn. On each needle a wooden post and a fan of struts: one to each
  // joint next to the post, of wood on the way down, of steel from the bottom on, where the tub weighs most;
  // and a long one of steel to the joint four metres back, which nothing else holds. The walls hold the rest.
  for (let i = 1; i < dip.length; i++) b.road(dip[i - 1][0], dip[i - 1][1], dip[i][0], dip[i][1]);
  for (const [x, y] of rocks) {
    const near = x < 60 ? 'wood' : 'steel';
    b.wood([x, y], [x, deck(x)]).add(near, x, y, x - 2, deck(x - 2)).add(near, x, y, x + 2, deck(x + 2));
    if (x > 44) b.steel([x, y], [x - 4, deck(x - 4)]);
  }
  b.wood([36, 4], [38, deck(38)]).steel([36, 4], [40, deck(40)]).steel([92, 4], [90, deck(90)]).steel([92, 4], [88, deck(88)]);

  const bed: [number, number][] = [
    [36, 3],
    [37, -5],
    ...rocks.flatMap(([x, y]) => needle(x, y, -5)),
    [91, -5],
    [92, 3],
  ];
  return {
    id: 'le-plan-incline',
    world: 9,
    name: 'Le plan incliné',
    concept: 'Hauteur et vitesse',
    brief:
      'Bienvenue à la mine. Ici, rien n’a de moteur : le wagonnet de minerai attend sur le carreau, vingt-cinq mètres au-dessus du vallon, et c’est la pente qui le lance. Il doit ensuite remonter tout seul jusqu’aux trémies, sur l’autre versant. Deux brèches sur sa route : une dans le plan incliné, puis tout le fond du vallon, 56 m de vide entre six aiguilles de roche. Sa vitesse, c’est de la hauteur qu’il a descendue : ne la lui gaspille pas.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 4, to: 16, bed: [[4, 18], [5, 9], ...needle(10, 17, 9), [15, 9], [16, 12]] },
          { from: 36, to: 92, bed },
        ]),
      ),
    ],
    course: line,
    anchors,
    vehicles: [orecar(-3, 133)],
    bounds: { minX: -80, maxX: 200, minY: -50, maxY: 60 },
    view: viewBox(-16, 146, -7, 31),
    materials: ['road', 'wood', 'steel'],
    budget: 40000,
    expertBudget: 27500,
    hints: [
      'Le wagonnet n’a que son élan. Regarde comment la voie arrive au bord du vallon : elle descend. Et comment elle repart en face : elle monte. Un tablier tout droit d’un bord à l’autre la casserait deux fois, et chaque cassure prise à 60 km/h est un choc qui lui prend de la vitesse.',
      'Fais descendre le tablier dans le vallon, puis remonter, en changeant de pente peu à peu. Un trait de 8 m qui descend de 3 m, le suivant de 2 m, puis de 1 m : chaque fois, la pente ne change que d’un huitième. Les six aiguilles sont là où il faut, deux mètres sous chaque changement de pente.',
      'Dans le plan incliné : un tablier d’un bord à l’autre, un poteau et deux béquilles de bois depuis l’aiguille, une béquille depuis chaque paroi. Dans le vallon, sept traits de tablier de 8 m : il descend de 3 m, de 2 m, de 1 m, reste à plat, puis remonte de 1, 2 et 3 m. Sur chaque aiguille, un poteau de bois de 2 m, deux béquilles de bois vers les joints voisins, et deux béquilles d’acier vers les joints situés 4 m plus loin. Une béquille de bois et une d’acier depuis chaque paroi.',
    ],
    solution: b.build(),
    failTips: {
      spent:
        'Regarde où il a perdu son élan : à chaque cassure de la voie, il s’écrase sur ses ressorts, et ce choc lui prend de la vitesse. Dans le vallon, change la pente du tablier peu à peu, un huitième à la fois, au lieu de la casser d’un coup.',
    },
    lesson: 'energie',
    ...sky.clear(),
    theme: 'mine',
  };
}

function leTremplin(): LevelDef {
  // The in-run: the yard, an incline at 1 in 2 with a gap, a hollow, and up at 1 in 4 to the edge of a ravine.
  // Beyond the ravine, the landing hill: its knoll half a metre under the flight of the loaded tub thrown by a
  // ramp of 6 m that carries on at 1 in 4, steepening under that flight to meet it seven metres on, then easing
  // into a hollow; and a climb at 1 in 2, with a last gap, to the bins.
  const hill: [number, number][] = [
    [54, 17.95],
    [56, 17.5],
    [58, 16.85],
    [60, 16],
    [62, 15],
  ];
  const corners: Corner[] = [
    [-60, 30],
    [-4, 30, 6],
    [2, 27],
    [12, 22],
    [28, 14, 20],
    [40, 17],
    [46, 18.5],
    ...hill,
    [72, 10, 20],
    [92, 10, 16],
    [100, 14],
    [112, 20],
    [118, 23, 8],
    [220, 23],
  ];
  const line = roadLine(corners);
  const anchors = points([2, 27], [12, 22], [2, 24], [12, 20], [6, 23], [40, 17], [40, 14], [100, 14], [112, 20], [100, 12], [112, 17], [106, 15]);
  const b = new Blueprint(anchors);
  // The gap in the incline: a sloping deck on a post and a strut from the needle, a strut from each wall.
  b.road(2, 27, 12, 22).wood([6, 23], [6, 25]).wood([6, 23], [8, 24]).wood([2, 24], [4, 26]).wood([12, 20], [10, 23]);
  // The ramp: three pieces of deck that carry on at 1 in 4, on a small truss from the foot of the wall.
  b.road(40, 17, 46, 18.5).wood([40, 14], [42, 15], [44, 16], [46, 18.5]).wood([42, 15], [42, 17.5]).wood([44, 16], [44, 18]).wood([40, 17], [42, 15]).wood([42, 17.5], [44, 16]);
  // The last gap, on the climb: a deck at 1 in 2 on a post and two struts from the needle, a strut from each wall.
  b.road(100, 14, 112, 20).wood([106, 15], [106, 17]).wood([106, 15], [104, 16]).steel([106, 15], [108, 18]).wood([100, 12], [102, 15]).wood([112, 17], [110, 19]);
  return {
    id: 'le-tremplin',
    world: 9,
    name: 'Le tremplin',
    concept: 'Le vol d’un saut',
    brief:
      'Le torrent a emporté le vieux pont, et la brèche est trop large pour en rebâtir un. Reste à la sauter. Le wagonnet arrive lancé à près de 50 km/h au bord du vide ; en face, la colline redescend : de quoi se recevoir. Donne-lui un tremplin. Sa pente et sa longueur décident de tout : trop court, il tombe dans la brèche ; trop long, il retombe à plat, au-delà de la pente.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 2, to: 12, bed: [[2, 23], [3, 15], ...needle(6, 23, 15), [11, 14], [12, 18]] },
          { from: 40, to: 54, bed: [[40, 13], [41, 4], [53, 3], [54, 12]] },
          { from: 100, to: 112, bed: [[100, 10], [101, 3], ...needle(106, 15, 3), [111, 3], [112, 15]] },
        ]),
      ),
    ],
    course: line,
    flights: [[46, 54]],
    anchors,
    vehicles: [orecar(-3, 126)],
    bounds: { minX: -80, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-16, 139, -2, 35),
    materials: ['road', 'wood', 'steel'],
    budget: 12500,
    expertBudget: 9800,
    hints: [
      'Sans tremplin, le wagonnet quitte le bord en descendant déjà, et tombe dans la brèche. Prolonge la voie au-dessus du vide par un tablier qui continue de monter. En l’air, il garde sa vitesse vers l’avant pendant que la pesanteur le ramène vers le bas : plus il part vite, haut et de loin, plus il va loin.',
      'Regarde où il retombe. Trop court, il heurte le sommet de la butte. Trop long ou trop haut, il dépasse la pente et s’écrase là où la colline s’aplatit : ce choc lui prend son élan, et il cale avant les trémies. Vise la pente, là où la colline descend comme lui. Et ne casse pas la voie au pied du tremplin : garde-lui la pente qu’elle a déjà.',
      'Dans le plan incliné : un tablier d’un bord à l’autre, un poteau et une béquille de bois depuis l’aiguille, une béquille de bois depuis chaque paroi. Au bord du ravin, le tremplin : un trait de tablier de 6 m qui monte de 1,5 m, dans le prolongement de la voie. Dessous, en bois : depuis l’ancrage bas, une membrure qui monte de 1 m tous les 2 m jusqu’au bout du tremplin, un montant sous chaque joint du tablier, et deux diagonales qui descendent vers la paroi. Dans la montée : un tablier, un poteau et une béquille de bois depuis l’aiguille, une béquille d’acier vers le joint d’en haut, une béquille de bois depuis chaque paroi.',
    ],
    solution: b.build(),
    failTips: {
      spent:
        'Il a perdu son élan en se recevant. Regarde où il retombe : sur la pente de la butte, il se pose presque sans choc ; plus loin, la colline s’aplatit et il s’y écrase. Un tremplin plus court ou moins raide le fait retomber plus tôt.',
    },
    lesson: 'saut',
    ...sky.clear(),
    theme: 'mine',
  };
}

/** The levels of this world, in the order the player meets them. */
export const MINE_LEVELS: LevelDef[] = [lePlanIncline(), leTremplin()];

// Kept for the levels to come: the empty tub.
export const emptyTub: (x: number, goalX: number, delay?: number) => VehicleSpawn = tub;
