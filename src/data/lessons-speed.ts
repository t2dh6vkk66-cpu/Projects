import type { Lesson } from './lessons';

/** The pages of the notebook that the mine adds: what speed is made of, how a jump flies, how it lands. */
export const SPEED_LESSONS: Lesson[] = [
  {
    id: 'energie',
    title: 'Hauteur et vitesse',
    summary: 'Descendre, c’est prendre de la vitesse ; monter, c’est la rendre.',
    body: [
      'Un wagonnet arrêté en haut d’une pente ne bouge pas, mais il possède quelque chose : de la hauteur. Lâche-le, et cette hauteur se change en vitesse. Plus il descend, plus il va vite ; et s’il remonte, sa vitesse se change à nouveau en hauteur. Les physiciens appellent cela l’énergie : elle passe d’une forme à l’autre, sans se créer ni disparaître.',
      'La vitesse gagnée ne dépend que de la hauteur descendue, pas de la forme de la pente ni du poids du wagonnet : v = √(2 × g × h). Pour 5 m de chute, 10 m/s, soit 36 km/h. Pour 20 m, le double seulement : 20 m/s, 71 km/h. Il faut descendre quatre fois plus pour aller deux fois plus vite.',
      'En vrai, il en manque toujours un peu. Dans le jeu, un wagonnet de minerai lâché de 20 m arrive en bas à 93 % de cette vitesse. Ses roues, en tournant, gardent une part de l’énergie ; leurs roulements en usent à chaque mètre de voie, comme une pente de 1 % qu’il faudrait monter sans cesse ; l’air le freine ; et chaque cassure de la voie l’écrase sur ses ressorts, qui en avalent encore. Voilà pourquoi il ne remonte jamais aussi haut qu’il est parti, et pourquoi une voie bien arrondie le mène plus loin.',
    ],
    takeaway: 'La hauteur se change en vitesse, et la vitesse en hauteur : v = √(2 × g × h). Ce qui se perd en route, dans les frottements et les chocs, ne revient pas.',
    didYouKnow:
      'Sur des montagnes russes classiques, le train n’a pas de moteur : une chaîne le hisse au sommet de la première côte, et tout le reste du parcours se fait sur cet élan. C’est pourquoi aucune des bosses suivantes n’est plus haute que la première.',
  },
];
