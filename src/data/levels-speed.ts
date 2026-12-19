import { Blueprint } from '../sim/design';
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

/**
 * A pinnacle with a sheer face: its top, half a metre wide, ends at `x`, where the rock falls straight down to
 * `foot`. What is built from the anchors of that face leaves the rock at once.
 */
function tooth(x: number, top: number, foot: number, floor: number): [number, number][] {
  return [
    [x - 4, floor],
    [x - 2, mm(floor + 0.55 * (top - floor))],
    [x - 0.5, top],
    [x, top],
    [x, foot],
    [x + 0.8, mm(floor + 0.6 * (foot - floor))],
    [x + 2.5, floor],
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

function laReception(): LevelDef {
  // The same in-run as the ramp's, but here the rock itself is the ramp: up at 1 in 4 to a lip. Beyond, the
  // void: a pinnacle whose top is half a metre under the flight, a needle, and the far bank 7.5 m below the
  // lip. Then down into a hollow, and a climb at 1 in 2, with a gap, to the bins.
  const corners: Corner[] = [
    [-60, 30.5],
    [-4, 30.5, 6],
    [5, 26],
    [15, 21],
    [28, 14.5, 20],
    [44, 18.5],
    // The landing, as the reference bridge has it: 12 m at 1 in 2 from the top of the pinnacle to the bank.
    [55, 17],
    [67, 11],
    [79, 5, 20],
    [97, 5, 16],
    [107, 10],
    [119, 16],
    [133, 23, 8],
    [220, 23],
  ];
  const line = roadLine(corners);
  const anchors = points([5, 26], [15, 21], [5, 23], [15, 19], [9, 22], [55, 17], [55, 14], [55, 11], [61, 11], [67, 11], [67, 8], [107, 10], [119, 16], [107, 8], [119, 13], [113, 11]);
  const b = new Blueprint(anchors);
  b.road(5, 26, 15, 21).wood([9, 22], [9, 24]).wood([9, 22], [11, 23]).wood([5, 23], [7, 25]).wood([15, 19], [13, 22]);
  // The landing: a deck that comes down with the flight, from the top of the pinnacle to the bank.
  b.road(55, 17, 67, 11);
  b.wood([55, 14], [57, 16]).steel([55, 14], [59, 15]).steel([61, 11], [61, 14]).steel([61, 11], [59, 15]).steel([61, 11], [63, 13]).steel([67, 8], [65, 12]);
  // The last gap, on the climb.
  b.road(107, 10, 119, 16).wood([113, 11], [113, 13]).wood([113, 11], [111, 12]).steel([113, 11], [115, 14]).wood([107, 8], [109, 11]).wood([119, 13], [117, 15]);
  return {
    id: 'la-reception',
    world: 9,
    name: 'La réception',
    concept: 'Le choc d’une réception',
    brief:
      'Ici, c’est la roche qui fait tremplin : le wagonnet s’envole tout seul, à 50 km/h. Mais en face, rien pour le recevoir : la rive est 7,5 m plus bas, au-delà de 23 m de vide. Une grande aiguille de roche monte juste sous sa trajectoire, une petite attend à mi-chemin. Construis-lui une réception. Sur un pont à plat, au niveau de la rive, il s’écraserait : il arrive en descendant, et c’est en descendant qu’il faut le cueillir.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: 5, to: 15, bed: [[5, 22], [6, 14], ...needle(9, 22, 14), [14, 13], [15, 17]] },
          { from: 44, to: 67, bed: [[44, 12], [45, 1], ...tooth(55, 17, 10, 0), ...needle(61, 11, 0), [66, 0], [67, 7]] },
          { from: 107, to: 119, bed: [[107, 6], [108, -1], ...needle(113, 11, -1), [118, -1], [119, 11]] },
        ]),
      ),
    ],
    course: line,
    flights: [[44, 54.5]],
    anchors,
    vehicles: [orecar(-3, 141)],
    bounds: { minX: -80, maxX: 220, minY: -50, maxY: 60 },
    view: viewBox(-16, 154, -2, 36),
    materials: ['road', 'wood', 'steel'],
    budget: 19000,
    expertBudget: 11200,
    hints: [
      'Regarde comment il arrive : après une seconde de vol, il descend presque autant qu’il avance. Sur un tablier à plat, toute cette vitesse de chute doit s’arrêter d’un coup : un choc de dix-sept fois son poids. Sur un tablier qui descend avec lui, il ne reste à arrêter que la petite part de sa vitesse qui traverse la pente.',
      'Pars du sommet de la grande aiguille, juste sous sa trajectoire, et descends droit jusqu’à la rive : 1 m tous les 2 m. Puis regarde où il se pose, aux deux tiers de la descente : c’est là que tombe le choc, plus de quatre fois son poids. Le bois n’y suffit pas.',
      'Dans le plan incliné : un tablier d’un bord à l’autre, un poteau et une béquille de bois depuis l’aiguille, une béquille de bois depuis chaque paroi. La réception : un trait de tablier du sommet de la grande aiguille jusqu’à la rive. Depuis l’ancrage situé 3 m sous ce sommet, une béquille de bois vers le premier joint et une d’acier vers le deuxième. Sur la petite aiguille, un poteau d’acier de 3 m et deux béquilles d’acier vers les joints voisins. Depuis l’ancrage de la rive, une béquille d’acier vers l’avant-dernier joint. Dans la montée : un tablier, un poteau et une béquille de bois depuis l’aiguille, une béquille d’acier vers le joint d’en haut, une béquille de bois depuis chaque paroi.',
    ],
    solution: b.build(),
    failTips: {
      spent:
        'Il s’est écrasé en se recevant, et y a laissé son élan. Sur un tablier à plat, toute sa vitesse de chute s’arrête d’un coup. Fais descendre la réception avec lui : du sommet de la grande aiguille jusqu’à la rive.',
      bending: 'Regarde où le wagonnet s’est posé : c’est là que le tablier a cédé. À cet endroit, la réception reçoit plus de quatre fois son poids : il lui faut un appui d’acier sous chaque joint.',
      buckling: 'Regarde où le wagonnet s’est posé : la béquille qui a flambé était juste dessous. À cet endroit, la réception reçoit plus de quatre fois son poids : passe à l’acier.',
    },
    lesson: 'reception',
    ...sky.clear(),
    theme: 'mine',
  };
}

function laGrandeDescente(): LevelDef {
  // The last run of the day, with both tubs: the empty one, then the loaded one. A yard that slopes a little,
  // the incline and a gap in it, then the rock curls up to the level and stops: a take-off from the end of
  // the curve, so that a tub leaves it turning nose up as fast as the edge will tip it nose down, and stays
  // level in the air. Below, two pinnacles and a needle on the line of the landing, down to the bank 11 m
  // under the edge. Then the bottom of the mine, level, with a pit to cross at full speed, and the climb.
  const corners: Corner[] = [
    [-60, 32],
    [-16, 32, 4],
    [-4, 31.5, 6],
    [-1, 30],
    [9, 25],
    [15, 22, 10],
    [20, 22],
    // The landing, as the reference bridge has it: from the top of the pinnacle, 2 m under the edge, down to
    // the bank at 1 in 2.
    [25.5, 20],
    [26, 20],
    [44, 11],
    [60, 3, 24],
    [73, 3],
    [85, 3],
    [98, 3, 24],
    [133, 20.5, 14],
    [240, 20.5],
  ];
  const line = roadLine(corners);
  const anchors = points([-1, 30], [9, 25], [-1, 27], [9, 23], [5, 25], [26, 20], [26, 17], [32, 15], [38, 12], [44, 11], [44, 9], [73, 3], [85, 3], [73, 0], [85, 0], [79, 0]);
  const b = new Blueprint(anchors);
  // The gap in the incline: a post and two struts on the needle, a strut from each wall.
  b.road(-1, 30, 9, 25).wood([5, 25], [5, 27]).wood([5, 25], [3, 28]).wood([5, 25], [7, 26]).wood([-1, 27], [1, 29]).wood([9, 23], [7, 26]);
  // The landing: from the first pinnacle to the bank. Wood where the empty tub comes down, steel where the loaded one does.
  b.road(26, 20, 44, 11);
  b.wood([26, 17], [28, 19]).wood([32, 15], [32, 17]).wood([32, 15], [30, 18]).wood([32, 15], [34, 16]);
  b.wood([38, 12], [38, 14]).steel([38, 12], [36, 15]).wood([38, 12], [40, 13]).wood([44, 9], [42, 12]);
  // The pit at the bottom.
  b.road(73, 3, 85, 3).wood([79, 0], [79, 3]).wood([79, 0], [77, 3]).wood([79, 0], [81, 3]).wood([73, 0], [75, 3]).wood([85, 0], [83, 3]);
  return {
    id: 'la-grande-descente',
    world: 9,
    name: 'La grande descente',
    concept: 'Le vide et le plein',
    brief:
      'La dernière descente de la journée, avec les deux wagonnets : le vide part devant, le plein le suit. Lâchés du même carreau, ils dévalent la même pente et s’envolent du même bord de roche, à plat, au-dessus de 24 m de vide. Le plein pèse quatre fois plus lourd que le vide ; il ne va pas quatre fois plus vite. Trois ouvrages à construire : un pont dans le plan incliné, une réception sous le saut, un pont sur la fosse, tout au fond. Chacun doit servir aux deux.',
    terrain: [
      ground(
        ...groundUnder(line, [
          { from: -1, to: 9, bed: [[-1, 26], [0, 18], ...needle(5, 25, 18), [8, 17], [9, 21]] },
          { from: 20, to: 44, bed: [[20, 16], [21, 4], ...tooth(26, 20, 13, 3), ...needle(32, 15, 3), ...needle(38, 12, 3), [43, 3], [44, 7]] },
          { from: 73, to: 85, bed: [[73, -1], [74, -7], ...needle(79, 0, -7), [84, -7], [85, -1]] },
        ]),
      ),
    ],
    course: line,
    flights: [[20, 25.5]],
    anchors,
    vehicles: [tub(-3, 151), orecar(-6.5, 142)],
    bounds: { minX: -80, maxX: 240, minY: -50, maxY: 60 },
    view: viewBox(-20, 163, -8, 38),
    materials: ['road', 'wood', 'steel'],
    budget: 16500,
    expertBudget: 13400,
    hints: [
      'Essaie d’abord un tablier nu dans le plan incliné, et regarde : le wagonnet vide le traverse comme sur un ruban, le plein le casse. Même pente, même vitesse ou presque, mais quatre fois plus de poids sur le pont. C’est le plus lourd qui décide de la solidité d’un ouvrage.',
      'Ils ne retombent pas au même endroit. Le vide quitte le bord à 43 km/h, le plein à 47 : il faut faire tourner les roues et pousser l’air, et cela coûte plus cher à celui qui a le moins de poids pour le tirer. Le vide se pose donc 3,5 m plus tôt. Ta réception doit partir du sommet de la grande aiguille pour le cueillir ; et c’est plus bas, là où se pose le plein, qu’elle reçoit le grand choc : près de quatre fois 1,4 t.',
      'Dans le plan incliné : un tablier d’un bord à l’autre, un poteau et deux béquilles de bois depuis l’aiguille, une béquille de bois depuis chaque paroi. La réception : un trait de tablier du sommet de la grande aiguille jusqu’à la rive, à 1 m tous les 2 m. Une béquille de bois depuis l’ancrage sous ce sommet ; sur chacune des deux petites aiguilles, un poteau et deux béquilles de bois, sauf une : la béquille qui monte de la seconde aiguille vers le haut de la pente, en acier, car c’est là que se pose le plein ; une béquille de bois depuis la rive. Au fond : un tablier, un poteau et deux béquilles de bois depuis l’aiguille, une béquille de bois depuis chaque bord. Le bois y suffit : sur un pont plat et droit, même à 73 km/h, un wagonnet ne pèse guère plus que son poids.',
    ],
    solution: b.build(),
    failTips: {
      spent:
        'Regarde où il s’est arrêté. Au pied de ta réception ? Il est retombé avant elle : le wagonnet vide vole moins loin que le plein, fais partir le tablier du sommet de la grande aiguille. Dans la montée ? Il a laissé trop d’élan en route : une réception qui descend avec lui, des tabliers bien soutenus.',
      bending: 'Le wagonnet plein pèse quatre fois le vide : un pont qui porte le premier qui passe peut céder sous le second. Donne un appui à chaque joint du tablier, et regarde où le plein se pose : c’est là que tombe le plus grand choc.',
      buckling: 'Une béquille a flambé. Si c’est à la réception, regarde où se pose le wagonnet plein : il y pèse près de quatre fois son poids, et une longue béquille de bois n’y suffit pas. Là, passe à l’acier.',
    },
    lesson: 'chute',
    ...sky.clear(),
    theme: 'minedusk',
  };
}

/** The levels of this world, in the order the player meets them. */
export const MINE_LEVELS: LevelDef[] = [lePlanIncline(), leTremplin(), laReception(), laGrandeDescente()];
