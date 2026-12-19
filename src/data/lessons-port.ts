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
];
