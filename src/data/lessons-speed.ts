import type { Lesson } from './lessons';

/** The pages of the notebook that the mine adds: what speed is made of, how a jump flies, how it lands. */
export const SPEED_LESSONS: Lesson[] = [
  {
    id: 'energie',
    title: 'Hauteur et vitesse',
    summary: 'Descendre, c’est prendre de la vitesse ; monter, c’est la rendre.',
    body: [
      'Un wagonnet arrêté en haut d’une pente ne bouge pas, mais il possède quelque chose : de la hauteur. Lâche-le, et cette hauteur se change en vitesse. Plus il descend, plus il va vite ; et s’il remonte, sa vitesse se change à nouveau en hauteur. Les physiciens appellent cela l’énergie : elle passe d’une forme à l’autre, sans se créer ni disparaître.',
      'La vitesse gagnée ne dépend que de la hauteur descendue, pas de la forme de la pente ni du poids du wagonnet : v = √(2 × g × h). Ici g vaut près de 10 : tout ce qui tombe gagne 10 m/s à chaque seconde. Pour 5 m de chute, 10 m/s, soit 36 km/h. Pour 20 m, le double seulement : 20 m/s, 71 km/h. Il faut descendre quatre fois plus pour aller deux fois plus vite.',
      'En vrai, il en manque toujours un peu. Dans le jeu, un wagonnet de minerai lâché de 20 m arrive en bas à 93 % de cette vitesse. Ses roues, en tournant, gardent une part de l’énergie ; leurs roulements en usent à chaque mètre de voie, comme une pente de 1 % qu’il faudrait monter sans cesse ; l’air le freine ; et chaque cassure de la voie l’écrase sur ses ressorts, qui en avalent encore. Voilà pourquoi il ne remonte jamais aussi haut qu’il est parti, et pourquoi une voie bien arrondie le mène plus loin.',
    ],
    takeaway: 'La hauteur se change en vitesse, et la vitesse en hauteur : v = √(2 × g × h). Ce qui se perd en route, dans les frottements et les chocs, ne revient pas.',
    didYouKnow:
      'Sur des montagnes russes classiques, le train n’a pas de moteur : une chaîne le hisse au sommet de la première côte, et tout le reste du parcours se fait sur cet élan. C’est pourquoi aucune des bosses suivantes n’est plus haute que la première.',
  },
  {
    id: 'saut',
    title: 'Le vol d’un saut',
    summary: 'La vitesse et la direction au bout du tremplin décident de tout.',
    body: [
      'Dès qu’il quitte le tremplin, le wagonnet n’est plus tenu par rien : il vole. Vers l’avant, il garde la vitesse qu’il avait ; vers le bas, son poids l’entraîne : près de 10 m/s de plus à chaque seconde. Sa route est une parabole, la même courbe que celle d’un ballon qu’on lance.',
      'Tout est donc décidé à l’instant du départ : sa vitesse, et sa direction. Lancé à 13 m/s par un tremplin qui monte de 1 m tous les 4 m, il retombe 14 m plus loin s’il se reçoit 2 m plus bas. Plus le tremplin est raide, plus il monte haut et reste longtemps en l’air ; plus il est long, plus il part de loin. Mais plus il tombe de haut, plus il arrive raide : en une seconde de vol, il a pris 10 m/s vers le bas.',
      'Un détail que les cascadeurs connaissent bien : un véhicule ne part jamais tout à fait dans la direction du tremplin. Pendant que ses roues arrière sont encore dessus, l’avant est déjà dans le vide et commence à tomber. Il part donc un peu plus à plat, le nez vers le bas. Dans le jeu, un wagonnet quitte un tremplin qui monte à 25 % sur une trajectoire qui ne monte qu’à 15 %.',
    ],
    takeaway: 'En vol, la vitesse vers l’avant ne change pas, la chute s’accélère. La vitesse et la direction du départ fixent toute la suite : où l’on retombe, et comment.',
    didYouKnow:
      'Au saut à ski, la table d’où s’élance le sauteur ne monte pas : elle descend d’une dizaine de degrés. Ce n’est pas elle qui l’envoie en l’air, mais sa vitesse, plus de 90 km/h sur les grands tremplins, et la colline qui se dérobe sous lui.',
  },
  {
    id: 'reception',
    title: 'La réception',
    summary: 'Ce qui compte n’est pas la vitesse, mais la part de vitesse qu’il faut arrêter.',
    body: [
      'Un wagonnet qui retombe d’un saut va vite : 17 m/s, plus de 60 km/h. Et pourtant il peut se poser presque sans choc, ou s’écraser. Tout dépend de la façon dont sa trajectoire rencontre le sol.',
      'Décompose sa vitesse en deux parts. L’une longe le sol : celle-là, ses roues la gardent, rien ne l’arrête. L’autre le traverse : c’est elle, et elle seule, que la réception doit arrêter d’un coup. Sur une pente qui descend presque comme lui, cette part est petite : dans le jeu, 3 à 4 m/s, et un choc de quatre fois et demie son poids. Sur un tablier à plat, c’est toute sa vitesse de chute, 12 m/s : dix-sept fois son poids, de quoi briser n’importe quel pont.',
      'Ce choc, il faut encore le porter. Il ne dure qu’un instant, mais il tombe en un point précis : là où les roues touchent. Un pont de réception se construit pour ce point, avec des appuis solides sous les joints où le wagonnet se pose. Et ce que le choc lui prend est perdu pour la suite : après une réception brutale, il n’a plus assez d’élan pour remonter.',
    ],
    takeaway: 'À la réception, seule compte la vitesse qui traverse le sol. Une pente qui suit la trajectoire la réduit à presque rien ; un sol à plat la prend tout entière.',
    didYouKnow:
      'Au saut à ski, les sauteurs retombent de la hauteur de plusieurs étages sans se blesser : la piste de réception descend à plus de 30 degrés, presque comme leur trajectoire. Ce qu’ils redoutent, c’est de voler trop loin et de retomber là où elle s’aplatit.',
  },
  {
    id: 'chute',
    title: 'Le vide et le plein',
    summary: 'Le poids ne change presque rien à la vitesse. Pour le pont, il change tout.',
    body: [
      'Lâche ensemble un marteau et une plume : le marteau touche le sol le premier. Mais c’est l’air qui retient la plume, pas sa légèreté. Sans air, ils tombent exactement ensemble. C’est vrai de toute chute et de toute descente : un objet quatre fois plus lourd est tiré vers le bas quatre fois plus fort, mais il est aussi quatre fois plus dur à mettre en mouvement. Les deux s’annulent, et le poids disparaît du résultat.',
      'Tes deux wagonnets le montrent. Le plein pèse 1,4 t, le vide 330 kg : plus de quatre fois moins. Lâchés du même carreau, ils arrivent au bord du vide à 47 et à 43 km/h. Le poids n’y est presque pour rien, et la petite différence vient d’ailleurs : de ce qu’il faut dépenser pour faire tourner les roues et pour pousser l’air. Ces dépenses-là sont les mêmes pour les deux, mais le wagonnet vide a quatre fois moins de poids pour les payer. Il part donc un peu moins vite, et se pose 3,5 m plus tôt.',
      'Pour le pont, en revanche, le poids est tout. À la même vitesse, le wagonnet plein appuie quatre fois plus fort sur chaque pièce, et frappe quatre fois plus fort en se posant. Un tablier qui porte le vide comme un ruban casse sous le plein. Voilà pourquoi un ouvrage se calcule toujours pour le plus lourd de ceux qui l’empruntent, et pour l’endroit où il pèse le plus : un creux, une réception. Sur un pont plat et droit, même à 73 km/h, il ne pèse guère plus que son poids.',
    ],
    takeaway: 'La vitesse d’une descente ne dépend presque pas du poids. Les efforts dans le pont, eux, lui sont proportionnels : c’est le plus lourd qui décide.',
    didYouKnow:
      'En 1971, sur la Lune, l’astronaute David Scott a lâché en même temps un marteau et une plume de faucon devant la caméra. Sans air pour retenir la plume, ils ont touché le sol ensemble.',
  },
];
