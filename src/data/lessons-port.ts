import type { Lesson } from './lessons';

/** The pages of the notebook that the harbour opens: what makes a bridge move. */
export const PORT_LESSONS: Lesson[] = [
  {
    id: 'levier',
    title: 'Le levier',
    summary: 'Une force compte par sa distance à l’axe.',
    body: [
      'Une volée de pont-levis tourne autour de son axe, le joint qui la tient au quai. Son poids cherche à la rabattre : il agit en son milieu, loin de l’axe. Ce qui compte n’est pas le poids seul, mais le poids multiplié par sa distance à l’axe : son moment.',
      'Pour la lever, le vérin doit produire le moment contraire. Il dispose pour cela de sa force et de son propre bras de levier : la distance entre l’axe et la droite le long de laquelle il pousse. Placé deux fois plus loin de l’axe, il pousse deux fois moins fort.',
      'Mais rien n’est gratuit. Plus loin de l’axe, le joint qu’il pousse décrit un arc plus grand : pour lever la volée du même angle, le vérin doit s’allonger deux fois plus, et met plus longtemps. Ce qu’on gagne en force, on le perd en course.',
    ],
    takeaway: 'Moment = force × bras de levier. Loin de l’axe, le vérin force moins mais s’allonge davantage ; près de l’axe, c’est l’inverse.',
    didYouKnow: '« Donnez-moi un point d’appui et je soulèverai le monde » : on prête le mot à Archimède, qui a donné la loi du levier il y a plus de deux mille ans.',
  },
  {
    id: 'contrepoids',
    title: 'Le contrepoids',
    summary: 'Ce qu’on équilibre, on n’a plus à le soulever.',
    body: [
      'Une longue volée d’acier pèse des tonnes, et ce poids agit loin de l’axe : son moment dépasse ce que le vérin peut fournir. Inutile de rêver d’un vérin plus fort. Prolonge plutôt la volée de l’autre côté de l’axe, et accroches-y une masse : en descendant, elle aide la volée à monter.',
      'C’est une balance. D’un côté le poids de la volée multiplié par sa distance à l’axe, de l’autre celui du contrepoids multiplié par la sienne. Quand ces deux moments sont égaux, le pont est en équilibre : le vérin n’a plus qu’à le mettre en mouvement, puis à l’arrêter. Placé deux fois plus près de l’axe, le même contrepoids équilibre deux fois moins.',
      'Mais l’équilibre n’enlève rien à la masse. Il y a maintenant bien plus de matière à lancer et à freiner, et tout ce poids passe par l’axe et par la charpente qui l’entoure : c’est là qu’un pont basculant est le plus épais. Et gare à l’excès : un contrepoids qui pèse plus que la volée l’emporte, et c’est lui qu’il faut alors retenir.',
    ],
    takeaway: 'Contrepoids × son bras = volée × le sien : le pont ne pèse plus rien pour son vérin. Mais il garde toute sa masse, et se manœuvre en douceur.',
    didYouKnow: 'Un ascenseur fonctionne de la même façon : un contrepoids descend quand la cabine monte, et le moteur n’a que la différence à soulever.',
  },
  {
    id: 'demi-portee',
    title: 'Deux volées valent mieux qu’une',
    summary: 'Une volée deux fois plus longue est quatre fois plus dure à lever.',
    body: [
      'Le poids d’une volée grandit avec sa longueur. Mais ce poids agit en son milieu, et ce milieu s’éloigne de l’axe à mesure qu’elle s’allonge. Deux fois plus longue, la volée pèse deux fois plus, deux fois plus loin : son moment est multiplié par quatre. Le vérin, lui, n’a pas changé.',
      'D’où l’idée de couper la portée en deux. Deux volées de quatorze mètres, une sur chaque pile, demandent chacune quatre fois moins qu’une volée de vingt-huit : à eux deux, leurs vérins ont deux fois moins à fournir. Et une volée courte plie moins, balance moins, s’ouvre plus vite.',
      'Reste à les réunir. Fermées, leurs pointes se touchent au milieu du chenal, au-dessus du vide : un verrou les attache l’une à l’autre, pour que la roue qui passe ne trouve pas de marche. Chaque volée n’en reste pas moins tenue par un seul bout, comme un plongeoir : elle travaille surtout près de son axe, et c’est là qu’il faut la renforcer ou la soutenir.',
    ],
    takeaway: 'Le moment d’une volée grandit comme le carré de sa longueur. Deux demi-volées : quatre fois moins d’effort pour chacune.',
    didYouKnow: 'À Saint-Pétersbourg, les grands ponts de la Néva s’ouvrent chaque nuit à la belle saison pour laisser passer les navires : le pont du Palais dresse alors ses deux volées face à face.',
  },
  {
    id: 'balancier',
    title: 'Le balancier',
    summary: 'Un levier peut multiplier la course au lieu de la force.',
    body: [
      'Un vérin est fort, mais il ne va pas loin : il ne s’allonge ou ne se raccourcit que de la moitié de sa longueur, à peu près. Pour lever une travée de sept ou huit mètres, il faut multiplier sa course. C’est ce que fait un balancier : une poutre qui tourne autour d’un axe, avec un petit bras d’un côté et un grand de l’autre.',
      'Tire le petit bras de deux mètres vers le bas : le bout du grand bras, quatre fois plus long, monte de huit. Mais le levier ne donne rien pour rien. Ce qui pend au bout du grand bras pèse quatre fois plus lourd sur le petit : la course est multipliée, l’effort aussi.',
      'Heureusement, le petit bras peut porter autre chose que le vérin : un contrepoids. Placé derrière l’axe, il équilibre la travée comme sur une balance, et le vérin n’a plus qu’à mettre l’ensemble en mouvement. Les grands ponts levants cachent leurs contrepoids dans leurs pylônes ; les ponts-levis de Hollande les portent bien en vue, au bout de leurs balanciers.',
    ],
    takeaway: 'Petit bras : grande force, petite course. Grand bras : petite force, grande course. Force × course ne change pas.',
    didYouKnow: 'En 1888, à Arles, Van Gogh a peint plusieurs fois le pont de Langlois : un pont-levis à balanciers, comme ceux de sa Hollande natale.',
  },
  {
    id: 'treuil',
    title: 'Le treuil',
    summary: 'Un câble ne sait que tirer, et seulement dans sa direction.',
    body: [
      'Un vérin pousse et tire, mais sa tige est courte. Un treuil fait autre chose : son tambour enroule un câble, dix mètres s’il le faut, et ce qui pend au crochet monte d’autant. Il ne sait que tirer. Pour redescendre, il laisse filer son câble : c’est le poids de la charge qui fait le travail, et le treuil se contente de la retenir.',
      'Un câble tire dans sa propre direction, jamais ailleurs. S’il descend tout droit du tambour au crochet, toute sa force soulève. S’il penche, une part seulement de sa force monte ; le reste tire la charge de côté, vers la tour, et la tour vers la charge. Et plus la charge monte, plus le câble penche : le treuil force de plus en plus pour lever le même poids, jusqu’à caler. Les grutiers le savent : on lève à la verticale, jamais en biais. Le tambour au-dessus du crochet.',
      'Enfin, ce qui monte par le câble redescend par ce qui porte le tambour. Tant que le pont est fermé, il repose sur ses quais, et la tour ne porte qu’elle-même. Dès qu’il se lève, tout son poids passe par elle. Des barres mises bout à bout plieraient au premier joint : il faut à la tour des triangles, comme à un pont ; et à sa flèche, qui s’avance dans le vide, une jambe en dessous ou un tirant au-dessus.',
    ],
    takeaway: 'Un câble tire droit, ou gaspille sa force : le tambour au-dessus du crochet. Et tout ce qu’il soulève pèse sur sa tour.',
    didYouKnow: 'À Bordeaux, le pont Jacques-Chaban-Delmas, ouvert en 2013, soulève d’un bloc une travée de 117 mètres entre quatre pylônes. Dans chacun, un contrepoids descend quand la travée monte : les moteurs n’ont que la différence à tirer.',
  },
  {
    id: 'manoeuvre',
    title: 'L’heure du pont',
    summary: 'Un pont mobile est aussi un horaire.',
    body: [
      'Un pont qui bouge ne se juge pas seulement à sa solidité. Il doit être ouvert en grand quand le bateau arrive, puis fermé et verrouillé quand le camion se présente : ni l’un ni l’autre n’attendra. Sa manœuvre prend du temps, et ce temps se calcule.',
      'Les verrous se dégagent d’abord. Puis le vérin démarre en douceur, file à un demi-mètre par seconde, et ralentit avant sa butée. Plus sa course est longue, plus la manœuvre dure : un pont qui se lève juste assez haut est prêt plus tôt. C’est la leçon du levier, côté horloge.',
      'Quand plusieurs ponts se suivent, chacun a son heure. Sur la frise, en haut de l’écran, chaque pont a sa ligne, chaque bateau sa barre, chaque véhicule la sienne : le bateau doit tomber là où son pont est ouvert, le véhicule là où tout est fermé. Les pontiers travaillent ainsi, montre en main.',
    ],
    takeaway: 'Ouvert avant le bateau, fermé avant la route. Course courte, manœuvre courte.',
    didYouKnow: 'À Londres, chaque volée du Tower Bridge pèse plus de mille tonnes, et des contrepoids cachés dans ses piles l’équilibrent. Le pont se lève encore plusieurs centaines de fois par an : les bateaux y ont priorité sur la route, à condition de prévenir la veille.',
  },
];
