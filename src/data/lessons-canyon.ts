import type { Lesson } from './lessons';

/** The pages of the notebook that the canyon adds to those it already had. */
export const CANYON_LESSONS: Lesson[] = [
  {
    id: 'poutre',
    title: 'La poutre',
    summary: 'Elle plie, et cela se calcule.',
    body: [
      'Une barre articulée ne sait que tirer ou pousser. Une poutre, elle, résiste à la flexion : posée sur deux appuis, elle porte ce qui roule entre eux en pliant un peu. C’est en son milieu qu’elle plie le plus, et c’est là qu’elle casse.',
      'Ce qui la fait plier s’appelle le moment fléchissant. Pour un poids réparti tout du long, il vaut w × L² ÷ 8 : il grandit comme le carré de la portée. Deux fois plus longue, la même poutre est pliée quatre fois plus fort. Celle du jeu, un profilé d’acier haut de 40 cm, casse à 300 kN·m : elle franchit douze mètres sous un camion, pas vingt ; et sur quarante-huit mètres, elle casse sous le seul poids du tablier et le sien.',
      'On ne l’allonge donc pas : on lui donne des appuis en chemin. Par-dessous, un câble tendu d’une rive à l’autre et des poteaux entre les deux : le câble tire, les poteaux poussent. Par-dessus, des haubans. Ou, depuis un rocher, deux jambes de force. Chaque appui raccourcit la portée, et le moment bien davantage.',
    ],
    takeaway: 'Le moment grandit comme le carré de la portée : pour soulager une poutre, rapproche ses appuis.',
    didYouKnow: 'Galilée s’est demandé le premier, en 1638, pourquoi une poutre casse. Il a trouvé qu’à largeur égale, une poutre deux fois plus haute résiste quatre fois mieux : voilà pourquoi les poutres se posent sur la tranche.',
  },
];
