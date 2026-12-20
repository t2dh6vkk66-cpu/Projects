import { CANYON_LESSONS } from './lessons-canyon';
import { CANAL_LESSONS, PEAKS_LESSONS, RIVER_LESSONS } from './lessons-river';
import { PORT_LESSONS } from './lessons-port';
import { SPEED_LESSONS } from './lessons-speed';
import { STONE_LESSONS } from './lessons-stone';

export interface Lesson {
  id: string;
  title: string;
  /** One-line summary shown in the list. */
  summary: string;
  body: string[];
  /** The idea to remember. */
  takeaway: string;
  /** A real-world fact that makes the idea stick. */
  didYouKnow?: string;
}

export const LESSONS: Lesson[] = [
  {
    id: 'forces',
    title: 'Forces et appuis',
    summary: 'Le poids descend, les appuis répondent.',
    body: [
      'Tout ce qui est posé sur un pont pèse : la voiture, mais aussi le pont lui-même. Ce poids est une force, dirigée vers le bas. On la mesure en newtons (N). Sur Terre, une masse de 100 kg pèse à peu près 1 000 N, soit 1 kilonewton (kN).',
      'Le pont ne tombe pas parce que ses appuis le retiennent : chaque ancrage pousse vers le haut avec une force appelée réaction. Quand rien ne bouge, les réactions compensent exactement le poids. C’est l’équilibre.',
      'Pendant un test, active les flèches : en violet le poids de chaque essieu, en vert la réaction de chaque ancrage. Additionne les vertes : tu retrouves toujours le poids total.',
    ],
    takeaway: 'À l’équilibre, la somme des réactions des appuis est égale au poids total porté.',
    didYouKnow: 'Une voiture de 1,2 tonne pèse environ 12 kN ; un camion chargé, plus de 90 kN.',
  },
  {
    id: 'flexion',
    title: 'La flexion',
    summary: 'Pourquoi une planche trop longue casse.',
    body: [
      'Pose une règle entre deux livres et appuie au milieu : elle se courbe. C’est la flexion. Le dessus de la règle se raccourcit (il est comprimé), le dessous s’allonge (il est tendu).',
      'L’effort de flexion s’appelle le moment fléchissant. Pour une charge au milieu d’une travée, il vaut le poids multiplié par la portée, divisé par quatre. Doubler la portée double donc l’effort… et multiplie la flèche par huit !',
      'Dans le jeu, le tablier résiste un peu à la flexion : il franchit 4 m sous une voiture, pas davantage. Au-delà, il faut le soutenir. Tout l’art du pont consiste à remplacer la flexion par des efforts plus faciles à supporter.',
    ],
    takeaway: 'La flexion grandit très vite avec la portée : rapproche les appuis ou soutiens le tablier.',
    didYouKnow: 'Une poutre posée sur chant résiste bien mieux qu’à plat : c’est pour cela que les poutres sont hautes et étroites.',
  },
  {
    id: 'triangle',
    title: 'Le triangle indéformable',
    summary: 'La seule figure qui ne se déforme pas.',
    body: [
      'Assemble quatre barres par des articulations : tu obtiens un carré qui s’aplatit dès qu’on le pousse. Les angles peuvent changer sans qu’aucune barre ne change de longueur.',
      'Avec trois barres, c’est impossible : pour déformer un triangle, il faudrait allonger ou raccourcir un de ses côtés. Tant que les barres résistent, le triangle garde sa forme.',
      'Voilà pourquoi les charpentes, les grues et les ponts sont faits de triangles. Si une partie de ton pont se balance ou s’affaisse, cherche le quadrilatère : il lui manque une diagonale.',
    ],
    takeaway: 'Un assemblage de barres articulées n’est rigide que s’il est découpé en triangles.',
    didYouKnow: 'La tour Eiffel compte plus de 18 000 pièces de fer, presque toutes assemblées en triangles.',
  },
  {
    id: 'traction-compression',
    title: 'Traction et compression',
    summary: 'Chaque barre est soit tirée, soit poussée.',
    body: [
      'Dans un treillis, les barres sont articulées à leurs extrémités : elles ne peuvent être sollicitées que dans leur axe. Une barre qu’on étire travaille en traction ; une barre qu’on écrase travaille en compression.',
      'Pendant un test, touche le bouton Efforts, à côté de Charge : les barres tirées passent au bleu, les barres poussées au rouge. Plus la couleur est vive, plus la barre est proche de sa limite. Le tablier vire à l’orange quand il fléchit.',
      'Les deux efforts ne se valent pas. Une barre tendue peut être fine, même un simple câble suffit. Une barre comprimée doit être trapue, sinon elle plie avant de s’écraser.',
    ],
    takeaway: 'Dans la vue des efforts, bleu = tirée, rouge = poussée. Savoir si une barre tire ou pousse dit comment la renforcer.',
  },
  {
    id: 'treillis',
    title: 'Le treillis',
    summary: 'Des triangles mis bout à bout pour franchir loin.',
    body: [
      'Un treillis est une poutre faite de triangles. Les barres du haut et du bas s’appellent les membrures ; entre elles, des diagonales et des montants.',
      'Quand le pont est chargé, la membrure du haut est comprimée et celle du bas est tendue : elles forment un couple qui s’oppose à la flexion. Plus le treillis est haut, plus ce couple a de bras de levier, et moins les membrures sont sollicitées.',
      'Les diagonales, elles, reportent le poids vers les appuis. Selon leur sens, elles travaillent en traction (treillis Pratt) ou en compression (treillis Howe). Le treillis Warren alterne les deux.',
    ],
    takeaway: 'Doubler la hauteur d’un treillis divise par deux les efforts dans ses membrures.',
    didYouKnow: 'Le viaduc de Garabit, de Gustave Eiffel, est un immense treillis de fer : 165 m d’une seule arche.',
  },
  {
    id: 'flambement',
    title: 'Le flambement',
    summary: 'Les longues barres comprimées plient d’un coup.',
    body: [
      'Appuie sur les deux bouts d’une règle en plastique : bien avant de s’écraser, elle se courbe sur le côté. C’est le flambement. Il ne touche que les barres comprimées.',
      'Le mathématicien Leonhard Euler a montré que la charge qui fait flamber une barre diminue comme le carré de sa longueur. Une barre deux fois plus longue flambe pour une charge quatre fois plus faible.',
      'Dans le jeu, une barre de bois garde toute sa résistance jusqu’à 2 m ; à 4 m, il ne lui en reste qu’un quart. L’acier tient jusqu’à 3 m. Pour une longue pièce comprimée, coupe-la en tronçons courts et tiens chaque joint par un triangle.',
    ],
    takeaway: 'Compression + grande longueur = danger. Raccourcis les barres comprimées ou contrevente-les.',
    didYouKnow: 'Deux barres alignées bout à bout ne valent pas mieux qu’une longue : leur joint doit être tenu sur le côté.',
  },
  {
    id: 'materiaux',
    title: 'Choisir ses matériaux',
    summary: 'Bois, acier, câble : à chacun son rôle.',
    body: [
      'Le bois est léger et bon marché. Il convient aux petites charges et aux barres courtes.',
      'L’acier résiste cinq fois plus, mais il pèse trois fois plus lourd et coûte trois fois plus cher. On le réserve aux barres les plus sollicitées : membrures, pylônes, appuis.',
      'Le câble est le champion de la traction : très résistant pour son poids et son prix. Mais il ne sait que tirer : poussé, il se détend et ne sert plus à rien.',
      'Un bon ingénieur ne met pas de l’acier partout. Il regarde où passent les efforts, et choisit pour chaque barre le matériau juste suffisant.',
    ],
    takeaway: 'Le bon matériau au bon endroit : acier là où ça force, bois ailleurs, câble pour tout ce qui tire.',
  },
  {
    id: 'diagnostic',
    title: 'Lire les charges',
    summary: 'Du vert au rouge : ce que chaque pièce supporte.',
    body: [
      'Pendant un test, chaque pièce du pont prend la couleur de sa charge : la part de sa résistance qu’elle utilise. Vert clair, elle ne fait presque rien. Jaune, elle travaille à la moitié de ce qu’elle peut donner. Orange, il est temps de s’en soucier. Rouge, elle est à sa limite : un peu plus, et elle casse.',
      'La jauge, en bas de l’écran, suit la pièce la plus chargée ; un trait y reste là où elle est montée le plus haut. Touche une barre pour lire sa charge exacte, et savoir si elle est tirée, poussée ou fléchie.',
      'Un pont casse par sa pièce la plus chargée. Mais la renforcer n’est pas toujours le bon remède : souvent, mieux vaut offrir aux efforts un autre chemin. Un appui de plus, une barre qui ferme un triangle… et la pièce qui cédait tient, avec de la marge.',
    ],
    takeaway: 'Cherche le rouge : c’est là que le pont cédera. Puis demande-toi comment soulager cette pièce, pas seulement comment la grossir.',
    didYouKnow: 'Sur les grands ponts, des capteurs mesurent en permanence l’effort dans les câbles et les poutres : les ingénieurs lisent leur ouvrage comme toi, en couleurs sur un écran.',
  },
  ...CANYON_LESSONS,
  {
    id: 'cables',
    title: 'Câbles et haubans',
    summary: 'Suspendre plutôt que soutenir.',
    body: [
      'Un hauban est un câble tendu en biais entre un point haut et le tablier. Il porte le tablier par le dessus, comme un bras tendu porte un seau.',
      'L’angle compte énormément. Un câble vertical portant 10 kN est tendu à 10 kN. Incliné à 30° sur l’horizontale, il est tendu à 20 kN. Presque à plat, sa tension devient énorme : c’est la formule T = P / sin(angle).',
      'En tirant en biais, le hauban comprime aussi le tablier et tire sur son point d’attache. Un mât doit donc être retenu des deux côtés, sinon il penche vers la charge.',
    ],
    takeaway: 'Plus un câble est proche de la verticale, moins il est tendu. Accroche haut !',
    didYouKnow: 'Le viaduc de Millau est suspendu à 154 haubans ; ses pylônes culminent à 343 m, plus haut que la tour Eiffel.',
  },
  {
    id: 'composition',
    title: 'Composer les forces',
    summary: 'Deux forces en valent une troisième.',
    body: [
      'Une force a une direction autant qu’une intensité : on la dessine par une flèche. Deux forces qui tirent sur le même point se combinent en une seule, leur résultante, que l’on obtient en mettant les deux flèches bout à bout.',
      'À l’inverse, toute force oblique se décompose en une part horizontale et une part verticale. Un hauban incliné fait donc deux choses à la fois : il soulève le tablier, et il tire le haut du mât vers le côté.',
      'Au sommet d’un mât, les haubans de gauche et ceux de droite tirent en sens opposés. Leurs parts horizontales s’annulent ; leurs parts verticales s’ajoutent et compriment le mât. Si un côté tire plus fort, parce qu’un véhicule s’y engage, le mât penche… sauf si un hauban de retenue rétablit l’équilibre.',
    ],
    takeaway: 'À l’équilibre, la somme des forces sur chaque joint est nulle : ce qui tire d’un côté doit être repris de l’autre.',
    didYouKnow: 'C’est en composant ainsi les forces, joint après joint, sur de grandes feuilles de dessin, que les ingénieurs d’Eiffel ont calculé les efforts dans chaque barre de la tour.',
  },
  {
    id: 'suspendu',
    title: 'Le pont suspendu',
    summary: 'Un câble qui pend, des suspentes, un tablier raide.',
    body: [
      'Dans un pont suspendu, un grand câble pend d’un pylône à l’autre. Des câbles verticaux, les suspentes, y accrochent le tablier.',
      'C’est en pendant que ce câble porte. Tendu tout droit, il ne retient rien : le pont s’effondre sous son propre poids. Plus il est creusé, moins il est tendu. Et sous un poids réparti également, comme celui du tablier, il dessine une parabole : sa pente change d’autant à chaque suspente, et chaque suspente porte la même part.',
      'Un câble porteur est fait de plusieurs câbles réunis en un seul. Celui du jeu en vaut quatre : quatre fois plus résistant, quatre fois plus lourd, quatre fois plus cher. Sur cent mètres de portée, un câble simple casserait sous le seul poids du pont ; le porteur, lui, n’y emploie pas le tiers de sa force.',
      'Mais un câble est souple : il prend toujours la forme qui équilibre les charges qu’il porte. Quand un convoi s’avance, il se creuse d’un côté et se relève de l’autre, de plus d’un demi-mètre sur le grand pont. Le tablier doit suivre sans casser : il lui faut une poutre de rigidité, un treillis qui tient chacun de ses joints et répartit le poids de chaque roue sur plusieurs suspentes.',
    ],
    takeaway: 'Un câble porteur porte en pendant : plus il est creusé, moins il est tendu. Et comme il est souple, le tablier qu’il porte doit être raide.',
    didYouKnow:
      'Chacun des deux câbles porteurs du Golden Gate, à San Francisco, réunit plus de 27 000 fils d’acier. Et en 1940, le pont de Tacoma, aux États-Unis, trop souple, s’est mis à onduler dans le vent jusqu’à se rompre.',
  },
  {
    id: 'arc',
    title: 'L’arc',
    summary: 'Tout en compression, depuis deux mille ans.',
    body: [
      'Un arc transforme le poids qu’il porte en compression le long de sa courbe. Chaque morceau s’appuie sur le suivant, jusqu’aux appuis.',
      'En échange, l’arc pousse sur ses appuis vers l’extérieur : c’est la poussée. Il lui faut des culées solides, de la roche par exemple. Plus l’arc est plat, plus il pousse fort.',
      'Comme le câble, un arc a une forme idéale pour une charge donnée : la parabole, pour un poids réparti également. Mais là où un câble tendu retrouve toujours sa forme, un arc comprimé la perd : fait de barres articulées, il s’effondre avant qu’un véhicule n’y roule. Il lui faut une poutre, dont les tronçons restent dans le prolongement l’un de l’autre.',
      'Et quand un véhicule avance, le poids n’est plus réparti : l’arc plie, le plus fort vers le quart de sa portée. Des suspentes inclinées, qui se croisent, forment des triangles avec le tablier : elles répartissent la charge le long de l’arc, qui plie alors deux fois moins.',
    ],
    takeaway: 'L’arc est un câble à l’envers : la traction devient compression, et il pousse sur ses appuis. Mais comprimé, il ne garde pas sa forme tout seul : il doit être raide.',
    didYouKnow: 'Le pont du Gard, bâti par les Romains il y a deux mille ans, tient sans mortier : ses pierres ne travaillent qu’en compression.',
  },
  ...STONE_LESSONS,
  {
    id: 'porte-a-faux',
    title: 'Le porte-à-faux',
    summary: 'Tenir d’un seul côté, grâce au bras de levier.',
    body: [
      'Un plongeoir est fixé d’un seul côté : c’est un porte-à-faux. Le poids au bout cherche à le faire tourner autour de son attache.',
      'Cet effet de rotation s’appelle le moment : c’est la force multipliée par sa distance à l’attache, le bras de levier. Un même poids placé deux fois plus loin tire deux fois plus fort.',
      'Pour résister, il faut un couple opposé : une barre tendue en haut et une barre comprimée en bas, les plus écartées possible. Ou bien un hauban accroché très haut.',
    ],
    takeaway: 'Moment = force × bras de levier. Écarte tes points d’attache pour résister sans effort.',
    didYouKnow: 'Le pont du Forth, en Écosse, est fait de porte-à-faux géants qui se rejoignent au-dessus de l’eau.',
  },
  {
    id: 'archimede',
    title: 'La poussée d’Archimède',
    summary: 'Pourquoi un flotteur porte un pont.',
    body: [
      'Tout corps plongé dans l’eau reçoit une poussée vers le haut, égale au poids de l’eau qu’il déplace. Un mètre cube d’eau pèse une tonne : un flotteur d’un mètre cube peut donc porter jusqu’à une tonne.',
      'Un flotteur s’enfonce jusqu’à déplacer exactement le poids qu’il porte. Chargé davantage, il s’enfonce un peu plus. Complètement immergé, il ne peut plus rien donner : au-delà, il coule. Dans le jeu, quand une voiture de 1,2 tonne passe sur un pont flottant, ses flotteurs descendent d’une vingtaine de centimètres au plus, et déplacent à eux tous 1,2 tonne d’eau de plus ; il en faudrait plus de sept pour en noyer un seul.',
      'Un pont flottant bouge donc sous la charge. Il lui faut assez de flotteurs, et un tablier assez raide pour répartir le poids entre eux.',
    ],
    takeaway: 'Poussée = poids de l’eau déplacée. Plus de charge demande plus de volume immergé.',
    didYouKnow: 'Le bois flotte parce qu’il est moins dense que l’eau ; l’acier coule, sauf s’il a la forme d’une coque creuse.',
  },
  ...RIVER_LESSONS,
  {
    id: 'superposition',
    title: 'Additionner les charges',
    summary: 'Deux charges, deux fois l’effort : le pire moment.',
    body: [
      'Un pont ne porte presque jamais une seule charge. Quand deux véhicules s’y trouvent ensemble, chaque barre subit la somme de ce que chacun lui demanderait seul. Les ingénieurs appellent cela le principe de superposition.',
      'Les efforts s’ajoutent avec leur sens. Quand deux camions se croisent au milieu d’une travée, ses membrures travaillent près de deux fois plus fort… mais les diagonales du milieu, elles, se reposent : ce que l’un leur demande, l’autre le défait.',
      'Tout dépend donc de l’endroit où sont les charges. Pour les membrures d’une poutre posée sur deux appuis, le pire moment est celui où tout le monde est au milieu. Pour les diagonales proches d’un appui, c’est l’instant où les poids lourds pèsent ensemble sur la travée.',
      'Un vrai pont à double sens se calcule pour le jour où deux camions se croisent là où il est le plus fragile, même si cela n’arrive qu’une fois par an. Ici, tu sais où ils se croiseront : c’est cette travée-là, et elle seule, que ton budget permet de renforcer. Dans la vue Charge, la jauge garde la trace de ce pire moment : le trait qui reste là où elle est montée le plus haut.',
    ],
    takeaway: 'Un pont se calcule pour son pire moment, pas pour son quotidien. Cherche où et quand les charges s’ajoutent.',
    didYouKnow: 'Avant son ouverture, en 2004, le viaduc de Millau a été éprouvé pour de bon : 28 camions chargés, 960 tonnes en tout, se sont arrêtés là où ils le faisaient plier le plus, pendant que des géomètres mesuraient sa flèche.',
  },
  {
    id: 'vent',
    title: 'Le vent',
    summary: 'Une force qui grandit comme le carré de la vitesse.',
    body: [
      'Le vent pousse sur tout ce qu’il rencontre. Sa pression dépend du carré de sa vitesse : un vent deux fois plus rapide pousse quatre fois plus fort.',
      'Il pousse surtout sur les grandes surfaces qui lui font face. Un tablier incliné ou pris dans un courant ascendant se comporte comme une aile : il peut être soulevé. Sur la passerelle, des rafales de 145 km/h soulèvent chaque mètre de tablier avec près de deux fois son poids, puis le rabattent plus fort qu’il ne pèse.',
      'Or un câble ne sait que tirer. Celui qui porte le tablier se détend dès que le vent le soulève, et tout retombe ensuite d’un coup. Il faut donc retenir dans les deux sens : des câbles au-dessus, d’autres en dessous. Et le vent pèse, lui aussi : quand il rabat le tablier de la passerelle, son câble porteur est deux fois et demie plus tendu que par temps calme.',
    ],
    takeaway: 'Vitesse × 2 = force × 4. Le vent soulève autant qu’il appuie : retiens ton pont vers le bas comme vers le haut.',
    didYouKnow: 'Les ingénieurs testent les maquettes des grands ponts en soufflerie avant de les construire.',
  },
  {
    id: 'charge-repartie',
    title: 'Charges réparties',
    summary: 'La neige pèse partout à la fois.',
    body: [
      'Un véhicule appuie en quelques points : ses roues. C’est une charge ponctuelle, et elle se déplace. La neige, elle, s’étale sur tout le tablier : c’est une charge répartie. Le poids propre du pont, la foule ou le vent en sont d’autres. Elle agit sur tous les tronçons en même temps, sans répit : chaque barre porte sa part avant même qu’un véhicule n’arrive.',
      'Une charge répartie grandit avec le pont. Deux fois plus long, il porte deux fois plus de neige, et cette neige agit avec un bras de levier deux fois plus grand : l’effort dans ses membrures est multiplié par quatre. Sur la route du col, les deux vieux ponts de bois sont les mêmes, à 4 m près. Sous 150 kg de neige par mètre, la membrure basse du pont de 12 m travaille à 30 % de sa résistance, celle du pont de 16 m à 53 %. Le premier supporte encore la camionnette ; le second casse.',
      'Premier remède : encastrer le pont dans ses appuis, au lieu de simplement l’y poser. Reliée aux parois par ses deux bouts, la membrure basse du pont de 16 m ne travaille plus qu’à 33 %. Mais un pont encastré force le plus là où il est tenu, près des parois : c’est là qu’il lui faut de la hauteur, et il peut s’amincir vers le milieu. Cette silhouette a un nom : c’est un arc.',
    ],
    takeaway: 'Une charge répartie agit partout à la fois. Portée × 2 = effort × 4. Encastre le pont dans ses appuis, et donne-lui de la hauteur là où il est tenu.',
    didYouKnow: 'La neige fraîche pèse environ 100 kg par mètre cube ; mouillée, jusqu’à 500. En montagne, on calcule les toits et les ponts pour en porter plusieurs centaines de kilos par mètre carré.',
  },
  ...PEAKS_LESSONS,
  {
    id: 'tranchant',
    title: 'L’effort tranchant',
    summary: 'Une poutre ne travaille pas partout de la même façon.',
    body: [
      'Pose une poutre sur deux appuis et charge-la. Deux efforts la parcourent. Le premier la fait plier : c’est la flexion, la plus forte au milieu de la portée, nulle aux appuis. Le second cherche à la cisailler, comme une paire de ciseaux : c’est l’effort tranchant, le plus fort près des appuis, presque nul au milieu.',
      'Dans un treillis, chacun a ses pièces. Les membrures, en haut et en bas, reprennent la flexion : elles forcent au milieu. Les diagonales reprennent l’effort tranchant : elles forcent près des appuis. C’est par elles que toute la charge finit par descendre dans le sol.',
      'L’ingénieur met donc la matière là où est l’effort : des diagonales robustes aux extrémités, plus légères au centre ; des membrures fortes au milieu, plus fines vers les bouts. Le même pont, avec moins de matière. Et il pose ses charges où elles coûtent le moins : une colonne dressée au-dessus d’un appui descend tout droit dans le sol ; la même, au milieu de la travée, fait travailler toutes les diagonales, d’un bout à l’autre.',
    ],
    takeaway: 'Près des appuis, ce sont les diagonales qui forcent ; au milieu, les membrures. Mets la matière où est l’effort.',
    didYouKnow: 'Dans une poutre en béton armé, des cadres d’acier appelés étriers reprennent l’effort tranchant. Sur un chantier, on les voit serrés près des appuis et plus espacés au milieu de la poutre.',
  },
  {
    id: 'profil',
    title: 'Creux et bosses',
    summary: 'Là où la route change de pente, le poids change aussi.',
    body: [
      'Un véhicule qui roule droit devant lui pèse son poids, ni plus ni moins. Mais au pied d’une rampe, la route se redresse sous ses roues : pour lui faire changer de direction, elle doit le pousser plus fort. Pendant un instant, il pèse plus lourd. Dans le jeu, un camion qui arrive à 20 km/h au pied d’une pente à 25 % pèse une fois et demie son poids.',
      'Au sommet d’une bosse, c’est l’inverse : la route se dérobe, et le véhicule s’allège. Le même camion, en passant une crête, ne pèse plus que la moitié de son poids. Un peu plus vite, et il décolle : c’est le tremplin du niveau « Le saut ».',
      'L’effet grandit avec la vitesse, et avec la brutalité du changement de pente. Les ingénieurs des routes arrondissent donc les creux et les bosses, et évitent de placer un pont juste là où le profil se casse. Sur la route des crêtes, chaque cassure tombe sur le rocher : c’est lui qui encaisse, pas tes ponts.',
    ],
    takeaway: 'Au creux, un véhicule pèse plus lourd ; à la bosse, plus léger. Plus il va vite et plus la cassure est vive, plus l’écart est grand.',
    didYouKnow: 'Sur une pente régulière, un véhicule pèse un peu moins qu’à plat : la route ne porte que la part de son poids qui appuie sur elle. À 25 %, il en reste 97 %.',
  },
  {
    id: 'pente',
    title: 'La pente',
    summary: 'Sur une rampe, le poids se partage en deux.',
    body: [
      'Sur un tablier à plat, le poids d’un véhicule appuie droit sur la route. Sur un tablier qui monte, il se partage : une part appuie toujours sur la route, l’autre tire le véhicule vers le bas de la pente.',
      'Cette seconde part, ce sont les pneus qui la retiennent, par adhérence : ils poussent la route vers l’arrière, et la route les pousse vers l’avant. Sur les rampes du pont du lac, à 25 %, elle vaut près d’un quart du poids : 280 kg pour une voiture de 1,2 tonne, à la descente comme à la montée. Pour une pente de 12 %, elle vaut 12 % du poids : sous un autobus de 12,9 tonnes, une tonne et demie, tout le temps qu’il monte. Sur une route mouillée ou enneigée, les pneus retiennent moins, et la pente qu’un véhicule peut gravir diminue d’autant.',
      'Le pont, lui, ne porte rien de plus : un poids reste vertical, pente ou pas, et c’est à la verticale que les appuis le reprennent. Mais regarde tes pièces : sous une route qui monte, un poteau planté d’équerre au tablier n’est plus d’aplomb, et un triangle dessiné comme à plat penche avec elle. Pour porter droit, c’est la verticale qu’il faut suivre, pas la route.',
    ],
    takeaway: 'Sur une pente, une part du poids court le long de la route : elle grandit avec la pente, et seule l’adhérence des pneus la retient. Le poids, lui, reste vertical.',
    didYouKnow: 'Une route de montagne dépasse rarement 10 % de pente, une voie ferrée 4 % : l’acier d’une roue glisse bien plus facilement sur l’acier d’un rail qu’un pneu sur le bitume. C’est pourquoi les trains des cols s’aident d’une crémaillère.',
  },
  ...CANAL_LESSONS,
  {
    id: 'piles',
    title: 'Les piles hautes',
    summary: 'Plus un appui est haut, plus il faut le tenir.',
    body: [
      'Une pile porte le pont en compression, comme une colonne. Courte, il faudrait une charge énorme pour l’écraser. Haute et mince, elle plie bien avant : c’est le flambement, et sa résistance chute comme le carré de sa hauteur. Deux fois plus haute, quatre fois moins forte.',
      'Dans le jeu, une barre d’acier garde toute sa force, 400 kN, jusqu’à 3 m ; à 4 m il lui en reste 225, et à 5 m, sa longueur maximale, 144 : guère plus du tiers. Et des barres bout à bout ne font pas une pile : chaque joint entre elles est une articulation, qui plie au premier effort si rien ne le tient de côté.',
      'Une pile de viaduc est donc une tour en treillis. Deux jambes, en barres courtes. Une traverse à chaque joint, qui les tient écartées. Et dans chaque panneau deux tirants en croix, qui empêchent l’échelle de se coucher : de quelque côté qu’elle penche, l’un des deux se tend. Les jambes portent ; traverses et tirants tiennent les joints à leur place. C’est le contreventement.',
    ],
    takeaway: 'Une pile haute est une tour : deux jambes en barres courtes, une traverse à chaque joint, deux tirants croisés dans chaque panneau. Un joint comprimé que rien ne tient de côté est un genou qui plie.',
    didYouKnow: 'Les plus hautes piles du viaduc de Garabit, achevé par Gustave Eiffel en 1884, montent à 80 m. Ce sont des tours de fer en treillis, contreventées tous les dix mètres : pas une de leurs barres n’est longue.',
  },
  {
    id: 'train',
    title: 'Le train de charges',
    summary: 'Une charge aussi longue que le pont.',
    body: [
      'Une voiture charge un pont en un endroit. Un train le charge sur toute sa longueur : ce qui compte alors, c’est son poids par mètre. Une rame de 44 tonnes, longue de 36 m, pèse 1,2 tonne sur chaque mètre qu’elle couvre, et elle couvre plusieurs travées à la fois.',
      'Sous une telle charge, une poutre d’un seul tenant, posée sur plusieurs appuis, ne plie pas partout dans le même sens. Au milieu de chaque travée, elle se creuse. Au-dessus de chaque appui, elle se cambre. Sous une voiture seule, c’est au milieu d’une travée qu’elle souffre le plus ; sous la rame, qui charge en même temps les travées de part et d’autre, c’est au-dessus des appuis.',
      'Le remède est le même dans les deux cas : rapprocher les appuis. Là où l’on ne peut pas fonder, une rue, un canal, c’est à la pile d’écarter les bras. Une pile en V tient la poutre en deux points depuis une seule fondation. Ses deux bras poussent ; entre leurs têtes, la poutre est tirée : elle ferme le triangle.',
    ],
    takeaway: 'Une charge longue fatigue la poutre au-dessus de ses appuis. Rapproche-les : une pile en V en fait deux sur une seule fondation.',
    didYouKnow: 'La ligne 6 du métro de Paris passe près de la moitié de son trajet sur des viaducs. Depuis 1974, ses rames y roulent sur pneus : moins de bruit et de vibrations pour les immeubles qu’elle longe.',
  },
  {
    id: 'descente',
    title: 'La descente de charges',
    summary: 'Suivre le poids, de la route jusqu’au sol.',
    body: [
      'Un poids ne disparaît jamais : il descend. Du véhicule au tablier, du tablier aux barres, des barres aux piles, des piles au sol. Dessiner un ouvrage, c’est d’abord tracer ce chemin, et vérifier que chaque pièce rencontrée peut porter ce qui lui arrive.',
      'Entre deux piles, il ne peut pas descendre tout droit : dessous, il n’y a que de l’eau. Il voyage alors de côté, en zigzag. Un poteau le descend d’un tablier à l’autre ; un câble incliné le reprend et le remonte un peu plus près de la pile ; et ainsi de suite. Deux tabliers reliés de cette façon ne font plus qu’une seule poutre, haute de toute la distance qui les sépare.',
      'Et le poids s’additionne en route. Un câble du milieu d’une travée porte deux fois moins que celui qui atteint la pile : ce dernier ramène tous les joints qui sont derrière lui. Le poteau debout sur le bord de la pile reçoit ainsi toute une demi-travée, près de 200 kN sous la rame : plus qu’une barre d’acier de 5 m n’en tient. C’est pourquoi un ouvrage s’épaissit vers ses appuis.',
    ],
    takeaway: 'Suis le poids jusqu’au sol : chaque pièce porte tout ce qui vient derrière elle. Les plus chargées sont les plus proches des appuis.',
    didYouKnow: 'À Paris, sur le pont de Bir-Hakeim, le métro roule au-dessus des voitures depuis le début du XXe siècle : sa voie repose sur deux rangées de fines colonnes d’acier, hautes de 6,90 m, debout sur le pont routier.',
  },
  ...PORT_LESSONS,
  {
    id: 'choc',
    title: 'Le choc',
    summary: 'Une force énorme, pendant un instant.',
    body: [
      'Posé sur le pont, un boulet de 190 kg appuie de son poids : 1,9 kN, moins qu’un cheval. Lancé, le même boulet arrive à 15 m/s, et le pont doit l’arrêter. Ce qu’il faut alors lui retirer s’appelle la quantité de mouvement : sa masse multipliée par sa vitesse.',
      'La force nécessaire dépend du temps que dure l’arrêt. Sur un tablier bien tenu, tout est fini en deux centièmes de seconde : la force moyenne vaut 190 × 15 ÷ 0,02, soit 140 kN. Pendant cet instant, c’est comme si un camion de quatorze tonnes se posait à cet endroit.',
      'Une telle force cherche aussitôt le chemin des appuis, et elle secoue toute la travée en passant. Donne-lui un chemin court et solide : un poteau d’acier sous le point de chute, posé sur un ancrage. Le choc descend alors tout droit dans le sol, sans demander aux autres barres plus qu’elles ne peuvent donner.',
    ],
    takeaway: 'Force d’un choc = masse × vitesse ÷ durée de l’arrêt. Plus l’arrêt est bref, plus la force est grande : donne-lui un chemin direct vers un appui.',
    didYouKnow: 'Les piles de pont qui bordent une autoroute sont calculées pour le choc d’un poids lourd : en Europe, une force de l’ordre de 1 000 kN, le poids de cent tonnes.',
  },
  {
    id: 'amortir',
    title: 'Arrêter en douceur',
    summary: 'Ce qui plie un peu souffre moins.',
    body: [
      'Un boulet en vol transporte de l’énergie : la moitié de sa masse multipliée par le carré de sa vitesse. Pour 190 kg à 15 m/s, cela fait 21 000 joules. L’arrêter, c’est lui prendre toute cette énergie, et cela se paie en force multipliée par distance.',
      'Si l’obstacle ne cède que d’un centimètre, il faut une force de 2 100 kN : rien ne résiste. S’il cède d’un mètre, 21 kN suffisent, cent fois moins. Voilà pourquoi un filet arrête ce qu’un mur ne peut pas arrêter : il plie, et prend le temps de freiner.',
      'Encore faut-il que le filet ait du mou. Un câble presque droit doit tirer très fort pour soutenir une charge en son milieu : quatre fois la charge s’il ne fait qu’un angle de 7° avec l’horizontale. Bien creusé, à 40°, il tire moins que la charge elle-même.',
    ],
    takeaway: 'Énergie = force × distance d’arrêt : allonge la distance pour réduire la force. Et laisse pendre un câble : plus il est creusé, moins il est tendu.',
    didYouKnow: 'Au bord des routes de montagne, des filets de câbles d’acier arrêtent des blocs de plusieurs tonnes lancés à près de 100 km/h. Ils sont faits pour se déformer de plusieurs mètres.',
  },
  {
    id: 'redondance',
    title: 'La redondance',
    summary: 'Deux chemins valent mieux qu’un.',
    body: [
      'Dans un pont au plus juste, chaque charge n’a qu’un chemin pour rejoindre les appuis. C’est économique, et c’est fragile : qu’une seule pièce de ce chemin cède, et tout ce qu’elle portait tombe avec elle.',
      'Un ouvrage redondant offre deux chemins à la même charge. Un joint du tablier tenu à la fois par un hauban, vers le haut, et par un treillis, vers les appuis, partage l’effort entre les deux : chacun n’en reçoit qu’une part, la plus grande allant au plus raide.',
      'Et si l’un des deux est touché, l’autre prend le relais. Le pont plie davantage, il n’est plus aussi sûr, mais il tient : de quoi laisser passer le convoi. C’est ce qu’on demande à un pont que l’on bombarde, et à tout ouvrage dont la rupture serait grave.',
    ],
    takeaway: 'Ne laisse jamais une charge dépendre d’une seule pièce. Deux chemins se partagent l’effort, et l’un peut remplacer l’autre.',
    didYouKnow: 'En 1967, le Silver Bridge, aux États-Unis, s’est effondré en une minute : une seule barre de sa chaîne de suspension avait cédé, et aucune autre ne pouvait la remplacer. On inspecte depuis tous les ponts à intervalles réguliers.',
  },
  {
    id: 'parabole',
    title: 'La trajectoire',
    summary: 'Savoir où tombera ce qui est lancé.',
    body: [
      'Une fois lancé, un boulet n’est plus poussé par rien : seul son poids agit sur lui. Vers l’avant, rien ne le freine ni ne l’accélère : il garde la même vitesse. Vers le bas, la pesanteur lui ajoute près de 10 m/s à chaque seconde.',
      'Lancé à 10 m/s vers l’avant et 10 m/s vers le haut, il monte pendant une seconde, culmine 5 m plus haut, puis retombe. Deux secondes après le départ, il est revenu à sa hauteur de départ, 20 m plus loin. La courbe qu’il a suivie est une parabole.',
      'Tout est donc écrit dès le lancer : la courbe, l’endroit de la chute, l’instant. C’est ainsi que le plan peut te montrer chaque tir à l’avance. Et comme ton convoi avance lui aussi à vitesse connue, tu sais qui sera sous le boulet, et ce qu’il faut mettre entre les deux.',
    ],
    takeaway: 'En vol, la vitesse horizontale ne change pas, la vitesse verticale change de 9,8 m/s chaque seconde. Connaître le lancer, c’est connaître la chute.',
    didYouKnow: 'Galilée a montré en 1638 qu’un projectile suit une parabole. Les maîtres d’engins du Moyen Âge le savaient d’expérience : un grand trébuchet envoyait un boulet de 100 kg à plus de 200 m, et presque toujours au même endroit.',
  },
  {
    id: 'vitesse',
    title: 'La vitesse',
    summary: 'Une charge qui bouge peut peser bien plus que son poids.',
    body: [
      'Un véhicule arrêté appuie sur la route de tout son poids, pas davantage. Quand il roule, tout dépend du chemin qu’il suit. Sur une route droite et lisse, rien ne change. Mais au fond d’un creux, la route doit le faire remonter : elle le pousse vers le haut plus fort que son poids. Au sommet d’une bosse, c’est l’inverse : il s’allège.',
      'Ce supplément grandit comme le carré de la vitesse : deux fois plus vite, quatre fois plus fort. Dans un creux de rayon R pris à la vitesse v, tout se passe comme si la pesanteur valait g + v²/R au lieu de g. À 60 km/h dans un creux de 30 m de rayon, une voiture appuie presque deux fois son poids.',
      'Une cassure de la route est un creux de rayon presque nul : c’est un choc. Au pied d’un tremplin, les roues d’une voiture lancée appuient plusieurs fois son poids pendant un instant. Et sur une bosse prise plus vite que √(g × R), elles quittent le sol : la voiture s’envole.',
    ],
    takeaway: 'Un pont porte des charges en mouvement. Vite sur une bosse, on s’allège ; vite dans un creux ou sur une cassure, on pèse bien plus lourd.',
    didYouKnow: 'Pour calculer un pont, les ingénieurs majorent le poids des camions d’un coefficient dynamique, souvent 10 à 30 %, qui tient compte des cahots de la route.',
  },
  {
    id: 'securite',
    title: 'La marge de sécurité',
    summary: 'Un vrai pont ne travaille jamais à 100 %.',
    body: [
      'Dans le jeu, un pont qui tient à 99 % de sa résistance est validé. Dans la réalité, ce serait un pont dangereux : la moindre surcharge, un coup de vent, un peu de rouille… et il céderait.',
      'Les ingénieurs dimensionnent donc avec une marge. Ils multiplient les charges prévues et divisent la résistance des matériaux par des coefficients de sécurité. Un pont réel travaille le plus souvent à moins de la moitié de sa capacité.',
      'Regarde la charge maximale affichée après chaque test : entre le pont le moins cher et le pont le plus sûr, c’est à l’ingénieur de trouver le juste milieu.',
    ],
    takeaway: 'Économiser, oui, mais en gardant de la réserve : c’est elle qui absorbe l’imprévu.',
  },
  {
    id: 'pesanteur',
    title: 'Masse et poids',
    summary: 'Sur la Lune, tout pèse six fois moins.',
    body: [
      'La masse mesure la quantité de matière ; elle est la même partout. Le poids est la force avec laquelle un astre attire cette masse : il dépend de l’endroit où l’on se trouve.',
      'Sur Terre, la pesanteur vaut 9,8 N par kilogramme. Sur la Lune, 1,6 seulement. Un camion de 10 tonnes y pèse autant qu’une voiture chez nous.',
      'Mais sa masse n’a pas changé : il est toujours aussi difficile à lancer et à arrêter. Et un pont lunaire pourrait être six fois plus léger… ou franchir bien plus loin. Dans le jeu, un tablier de 60 m qui pend d’un bord à l’autre d’un cratère, tiré comme une corde, y porte un camion de 9,6 tonnes ; sur Terre, ce même pont se déchirerait sous son propre poids en moins de deux secondes.',
    ],
    takeaway: 'Poids = masse × pesanteur. La masse ne change pas, le poids si.',
  },
  {
    id: 'seisme',
    title: 'Les séismes',
    summary: 'Quand le sol tremble au rythme du pont.',
    body: [
      'Pendant un tremblement de terre, le sol va et vient, plus d’une fois par seconde. Le pont, lui, voudrait rester où il est : c’est l’inertie. Tout se passe comme si chacune de ses parties était secouée, d’autant plus fort qu’elle est lourde. Tant que le pont suit le sol sans broncher, ce n’est que du poids en plus, par moments moitié plus : une bonne marge suffit.',
      'Mais un pont a son propre rythme. Lâche une balançoire : elle va et vient toujours à la même cadence. Une travée aussi. Dans le jeu, sur un treillis d’acier de 2 m, une travée de 18 m vibre trois fois par seconde, une de 24 m un peu moins de deux fois, une de 30 m à peine plus d’une fois. Si le sol tremble au rythme d’une travée, chaque secousse arrive au bon moment pour l’envoyer un peu plus loin que la précédente, comme on pousse la balançoire : c’est la résonance. Secouée à son rythme, la travée de 24 m s’écarte de 32 cm de sa place, puis se déchire ; sous la même secousse, ses voisines de 18 et de 30 m tiennent.',
      'Pour y échapper, deux chemins. Changer de rythme : plus raide, la travée vibre plus vite que le sol (un appui sous son milieu, et elle ne bouge presque plus) ; plus souple, elle vibre plus lentement et laisse passer la secousse. Méfie-toi du contraire : renforcer une travée souple peut l’amener juste au rythme du séisme. Ou bien freiner : un amortisseur ne porte rien, mais il résiste à tout ce qui le bouge vite. Entre un point fixe et le milieu de la travée qui s’emballe, il retient son balancement à 14 cm.',
    ],
    takeaway: 'Chaque pont a son rythme. Si le sol tremble à ce rythme, les secousses s’ajoutent : change le rythme du pont, ou amortis-le.',
    didYouKnow:
      'Le Millennium Bridge de Londres a ouvert le 10 juin 2000. Deux jours plus tard, il a fallu le fermer : il se balançait de côté sous les pas de ses promeneurs. Il a rouvert en 2002, équipé d’amortisseurs.',
  },
  ...SPEED_LESSONS,
];

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}
