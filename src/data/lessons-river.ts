import type { Lesson } from './lessons';

/** The pages of the notebook that the river adds: they come right after Archimedes' in the list. */
export const RIVER_LESSONS: Lesson[] = [
  {
    id: 'houle',
    title: 'La houle',
    summary: 'Quand l’eau bouge, le pont doit tenir d’une seule pièce.',
    body: [
      'Sur l’eau calme, chaque flotteur porte sa part et ne bouge pas. Dans la houle, il monte et descend avec la vague qui passe sous lui, pendant que ses voisins font l’inverse. Un tablier simplement posé sur des flotteurs doit onduler avec eux : il plie à chaque vague, et casse près d’une rive, là où la terre immobile rencontre le pont qui bouge.',
      'Une poutre en treillis tout le long du tablier est trop raide pour épouser chaque vague. Elle oblige les flotteurs à travailler ensemble : celui qu’une crête soulève porte un instant la part de celui qu’un creux abandonne. Le pont ne suit plus que la moyenne de l’eau qui est sous lui : sur une houle qui monte et descend de 60 cm, il ne bouge que de 35.',
      'Ce service se paie. À chaque vague, la poutre est pliée dans un sens, puis dans l’autre, d’un bout à l’autre du pont : avant même qu’un véhicule ne s’engage, la houle prend à ses membrures les trois quarts de leur résistance. Une poutre deux fois plus haute bouge presque deux fois moins, et ses membrures forcent moins.',
    ],
    takeaway: 'Sur l’eau qui bouge, flotter ne suffit pas : une poutre de rigidité fait travailler les flotteurs ensemble. Elle porte les vagues autant que les véhicules.',
    didYouKnow: 'À Seattle, un pont flottant de plus de deux kilomètres traverse le lac Washington sur des caissons de béton creux : le lac est trop profond, et son fond trop mou, pour y fonder des piles.',
  },
  {
    id: 'charge-roulante',
    title: 'La charge qui roule',
    summary: 'Quand la charge se déplace, un effort peut changer de sens.',
    body: [
      'Un pont ne porte pas une charge posée une fois pour toutes : elle roule d’un appui à l’autre. Chaque pièce voit son effort grandir, diminuer, et parfois changer de sens pendant la traversée.',
      'Dans une poutre en treillis, le poids rejoint les appuis par les diagonales. Près d’un appui, tout ce qui pèse sur la travée part du même côté : la diagonale travaille toujours dans le même sens. Au milieu, tout dépend d’où est le véhicule. À gauche du panneau, il y fait passer son poids vers la droite ; à droite, vers la gauche. L’effort de la diagonale s’inverse.',
      'Pour une barre, ce n’est rien : elle sait tirer comme pousser. Un câble, lui, ne sait que tirer. Quand son effort s’inverse, il se détend, le panneau se déforme et le tablier plie. Dans les panneaux du milieu, on croise donc deux câbles : l’un travaille quand la charge est d’un côté, l’autre quand elle est passée. Ce sont les contre-diagonales.',
    ],
    takeaway: 'Suis la charge d’un bout à l’autre du pont. Là où l’effort d’une pièce change de sens, un câble seul ne suffit pas : croise-les.',
    didYouKnow: 'Regarde un vieux pont de chemin de fer en treillis : ses panneaux du milieu portent souvent des croix, et ceux des bouts une seule diagonale. Ses ingénieurs avaient suivi la locomotive d’un appui à l’autre.',
  },
];

/** The pages the summits add; they come after the page on the wind. */
export const PEAKS_LESSONS: Lesson[] = [
  {
    id: 'portance',
    title: 'La portance',
    summary: 'Un tablier en pente est une aile.',
    body: [
      'Le vent ne fait pas que pousser devant lui. Quand il rencontre une surface inclinée, elle le dévie, vers le haut ou vers le bas ; en retour, l’air pousse la surface dans l’autre sens. C’est ainsi qu’une aile porte un avion. Cette force s’appelle la portance.',
      'Un tablier en pente est une aile malgré lui. S’il monte face au vent, l’air frappe le dessus de la chaussée : le tablier est plaqué vers le bas. S’il descend dans le sens du vent, l’air le prend par en dessous : il est soulevé. Dans le jeu, par un orage à 160 km/h, le vent appuie sur chaque mètre d’une rampe à 25 % jusqu’à trois fois son poids du côté d’où il vient. De l’autre côté de la crête, il le soulève de plus de trois fois et demie son poids.',
      'Pour un pont à haubans, cela change tout, car un câble ne sait que tirer. Sur la rampe au vent, les haubans restent tendus et le pylône porte davantage : sous l’orage, deux fois et demie ce que porte l’autre. Sur la rampe sous le vent, les haubans se détendent, le tablier monte, puis retombe d’un coup. Il faut le retenir par en dessous, avec des câbles ancrés dans la roche. Et là seulement : de l’autre côté, le vent s’en charge.',
    ],
    takeaway: 'Le vent plaque la rampe qui lui fait face et soulève celle qui lui tourne le dos. Retiens vers le bas ce que le vent soulève.',
    didYouKnow: 'L’aileron d’une voiture de course est une aile montée à l’envers. À pleine vitesse, l’air plaque une Formule 1 au sol avec une force supérieure à son poids.',
  },
];

/** The page of the ridge road; it comes after the page on shear. */
export const RIDGE_LESSONS: Lesson[] = [
  {
    id: 'lentille',
    title: 'L’arc et la chaîne',
    summary: 'L’un pousse, l’autre tire : ensemble, ils ne demandent rien à leurs appuis.',
    body: [
      'Un arc pousse ses pieds vers l’extérieur. Un câble qui pend tire les siens vers l’intérieur. C’est le même effort, dans un sens ou dans l’autre, et il est d’autant plus fort que la portée est longue et la courbe plate. Sur le rocher, peu importe : la roche encaisse. Sur de hautes piles, tout change : une pile sait porter, pas retenir. Poussée ou tirée par la tête, elle bascule.',
      'Alors on marie les deux. Un arc au-dessus de la route, une chaîne en dessous, accrochés aux mêmes têtes de piles : la poussée de l’un rencontre la traction de l’autre, et elles s’annulent. Encore faut-il que chacun porte sa part de la route, l’arc par des suspentes, la chaîne par des poteaux : une chaîne qui ne porte rien ne tire pas. De loin, l’ensemble dessine une lentille.',
      'Ce qui fait la force d’une lentille, c’est son épaisseur : la distance, au milieu, entre l’arc et la chaîne. Plus elle est épaisse, moins l’un et l’autre forcent. Un câble tendu tout droit d’un pied de l’arc à l’autre le retient aussi ; les ingénieurs l’appellent un tirant. Mais il ne porte rien : il ne reste que la flèche de l’arc, tout force davantage, et le tirant, en s’allongeant, laisse l’arc s’aplatir.',
    ],
    takeaway: 'Un arc pousse, une chaîne tire : accrochés aux mêmes appuis, ils s’équilibrent, et les piles n’ont plus qu’à porter. C’est l’épaisseur de la lentille qui fait sa force.',
    didYouKnow: 'À Saltash, en Angleterre, le pont Royal Albert d’Isambard Brunel porte des trains depuis 1859 sur deux travées de 139 m. En haut, un gros tube de fer cintré en arc ; en bas, des chaînes ; dessous, le tablier, suspendu aux deux. Ses hautes piles ne reçoivent que du poids.',
  },
];

/** The page the canal adds; it comes after the page on slopes. */
export const CANAL_LESSONS: Lesson[] = [
  {
    id: 'raideur',
    title: 'La raideur',
    summary: 'Un câble est un ressort : il s’allonge quand on le tire.',
    body: [
      'Rien n’est parfaitement rigide. Tire sur un câble d’acier : il s’allonge, très peu, comme un ressort très dur. Deux fois plus de force, deux fois plus d’allongement. Et deux fois plus de longueur, deux fois plus d’allongement aussi : un câble long est un ressort plus mou qu’un câble court.',
      'Pour un hauban, l’inclinaison compte encore davantage. Presque vertical, il retient le tablier de toute sa raideur. Couché, il doit tirer bien plus fort pour porter le même poids, et chaque centimètre dont il s’allonge fait descendre le tablier de plusieurs. Sur le pont du canal, sous l’autobus, le joint voisin d’une tour, tenu par un câble de 8 m presque debout, descend de 2 cm. Celui du milieu de la grande travée, tenu par un câble de 14 m très couché, descend de 10 cm : cinq fois plus. Or un tablier casse dès qu’un de ses joints descend nettement plus bas que ses voisins.',
      'Le remède : mettre de la matière là où c’est mou. Deux câbles qui tiennent le même joint se partagent l’effort, et chacun s’allonge deux fois moins : avec un second câble, le joint du milieu ne descend plus que de 4 à 5 cm. Un pont ne doit pas seulement résister : il doit à peine bouger.',
    ],
    takeaway: 'Plus un câble est long et couché, plus il est mou. Deux câbles sur le même joint sont deux fois plus raides qu’un seul.',
    didYouKnow: 'C’est Robert Hooke, au XVIIe siècle, qui a énoncé cette loi : l’allongement d’un ressort grandit comme la force qui le tire.',
  },
];

