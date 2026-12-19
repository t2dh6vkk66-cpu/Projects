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
