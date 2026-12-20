import type { Lesson } from './lessons';

/**
 * The pages of the notebook that the builders in stone open. Every sentence about how stone
 * behaves says what the engine does, and is asserted in tests/masonry.test.ts or
 * tests/stone.test.ts.
 */
export const STONE_LESSONS: Lesson[] = [
  {
    id: 'voute',
    title: 'La voûte de pierre',
    summary: 'La pierre ne sait que pousser.',
    body: [
      'La pierre supporte un poids énorme quand on l’écrase, et rien du tout quand on la tire : deux pierres posées l’une contre l’autre ne se retiennent pas. Pour franchir un vide avec elle, il faut une forme où tout se pousse : la voûte. Chaque pierre s’appuie sur la suivante, jusqu’au rocher.',
      'D’un joint à l’autre, la poussée suit un chemin. Tant que ce chemin passe dans l’épaisseur de la pierre, le joint reste fermé. S’il arrive au bord, le joint bâille et tourne comme une charnière. Rien n’a cassé ; mais une voûte qui a assez de charnières se plie, et tombe.',
      'C’est pourquoi l’épaisseur d’une voûte compte plus que la dureté de sa pierre. Quand une charge roule dessus, le chemin de la poussée se déplace : une voûte deux fois plus épaisse lui laisse deux fois plus de place. Pendant un test, la vue « Efforts » trace ce chemin en blanc.',
    ],
    takeaway: 'Une voûte tient tant que le chemin de la poussée reste dans l’épaisseur de ses pierres.',
    didYouKnow: 'Vers 1675, le savant anglais Robert Hooke comprit qu’une voûte tient comme une chaîne qui pend, mais retournée : la chaîne ne fait que tirer, la voûte ne fait que pousser.',
  },
  {
    id: 'poussee',
    title: 'La poussée des voûtes',
    summary: 'Plus large, elle pousse plus ; plus haute, elle pousse moins.',
    body: [
      'Une voûte ne fait pas que peser sur ses appuis : elle les écarte. Cette force de côté s’appelle la poussée. Elle vaut à peu près le poids porté, multiplié par la portée de la voûte, divisé par huit fois sa hauteur.',
      'Deux fois plus large pour la même hauteur, une voûte porte deux fois plus de poids, deux fois plus loin de ses appuis : elle pousse près de quatre fois plus fort. Deux fois plus haute pour la même largeur, elle pousse près de deux fois moins.',
      'Sur un pilier, deux voûtes voisines se poussent l’une contre l’autre. Si elles poussent autant, le pilier ne reçoit que du poids. Sinon il penche du côté de la plus faible, et un pilier de pierre, qui ne tient debout que par son poids, n’y résiste pas. À des voûtes de largeurs différentes il faut donc des hauteurs différentes : les plus étroites sont les plus plates.',
    ],
    takeaway: 'Poussée ≈ poids × portée ÷ (8 × hauteur). Sur un pilier, les deux voûtes doivent pousser autant l’une que l’autre.',
    didYouKnow:
      'En 1772, au pont de Neuilly, l’ingénieur Perronet fit retirer en même temps les cintres de bois qui soutenaient toutes les arches, devant le roi Louis XV : ses piles étaient trop fines pour résister à la poussée d’une arche seule.',
  },
  {
    id: 'culee',
    title: 'La culée',
    summary: 'La poussée doit finir dans le rocher.',
    body: [
      'La poussée d’une voûte doit bien aller quelque part. Entre deux voûtes égales, un pilier n’a rien à retenir : chacune répond à l’autre. Mais la dernière voûte d’une rangée pousse son pilier vers le vide.',
      'Poussé de côté, un pilier de pierre bascule sans que rien casse : ses joints s’ouvrent, et il tourne. Ce qui reçoit la dernière poussée s’appelle la culée : le rocher lui-même, ou un ouvrage qui conduit la poussée jusqu’à lui.',
      'Une demi-voûte peut être cet ouvrage. Appuyée à plat contre la tête du dernier pilier, elle le repousse comme le ferait une voûte voisine, et fait descendre la poussée jusqu’au rocher d’où elle part.',
    ],
    takeaway: 'Au bout d’une rangée de voûtes, il faut une culée : la poussée doit finir dans le rocher.',
    didYouKnow: 'Les arcs-boutants des cathédrales gothiques sont des demi-voûtes de ce genre : ils reçoivent la poussée des voûtes de la nef et la conduisent jusqu’au sol.',
  },
];
