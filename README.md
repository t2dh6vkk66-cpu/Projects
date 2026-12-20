# L’Atelier des Ponts

Un jeu de construction de ponts pour apprendre la mécanique des forces. C’est une application pour iPad et iPhone (Android possible avec le même code) : elle se joue au doigt, en plein écran, sans connexion.

Le joueur dessine un pont barre par barre, lance des véhicules dessus et regarde chaque pièce prendre la couleur de sa charge : vert tant qu’elle a de la réserve, puis jaune, orange, et rouge quand elle arrive à sa limite. Un peu plus, et elle casse : le jeu ralentit alors, montre la pièce qui a cédé la première et explique pourquoi.

<p>
  <img src="captures/jeu/accueil-ipad.png" alt="L’écran d’accueil sur iPad" width="49%">
  <img src="captures/jeu/charge-du-vert-au-rouge-ipad.png" alt="Un vieux pont sous un camion : la charge de chaque pièce, du vert au rouge" width="49%">
</p>

À droite, le niveau « Le vieux pont » un instant avant la rupture : le camion s’engage sur la première travée d’un pont de bois de 52 m, testé tel qu’on l’a trouvé. Presque tout est vert ; près de la première pile, une diagonale et la membrure basse passent au jaune, à l’orange, puis au rouge. La jauge suit la pièce la plus chargée : 95 %. D’autres captures et dix vidéos sont dans [`captures/`](captures/README.md). Pour y jouer sur un iPad, avec ou sans ordinateur : [Y jouer sur un iPad](#y-jouer-sur-un-ipad).

## Ce qu’il contient

- **51 niveaux, 10 mondes.** Les six premiers niveaux apprennent les gestes sur de petits ponts. Tous les autres sont des ouvrages ou des parcours de 50 à 220 m, avec du relief, et chacun a sa forme de pont.
  1. **La vallée** (7 niveaux) — les bases : appuis, flexion, triangles, treillis, flambement ; puis « La route des collines », 58 m de route et trois ponts de bois.
  2. **Le canyon** (8) — l’acier, les câbles et les grandes portées, une famille de ponts par niveau : une poutre-treillis de 80 m au-dessus de la route, l’acier compté ; un vieux pont de bois de 52 m à renforcer sans rien lui retirer ; 60 m de route accrochés à une paroi par vingt-neuf câbles ; un mât et son éventail de haubans ; un pont suspendu de 100 m ; un arc de 56 m dont le tablier pend à un filet de suspentes croisées ; deux consoles et une travée suspendue entre elles, à la manière du pont du Forth ; et 222 m de piste qui descendent dans le canyon et en ressortent par trois ouvrages.
  3. **Le fleuve** (5) — flotter, enjamber, laisser passer : deux pontons autour d’une île, pour un scooter et une voiture qui n’ont pas besoin des mêmes flotteurs ; un pont flottant de 64 m dans la houle ; un treillis de 32 m au-dessus d’un chenal où rien ne doit descendre ; un dos d’âne de 98 m où deux camions se croisent au sommet ; un pont sur pilotis, et les pilotis sur quinze flotteurs.
  4. **La mine** (4) — prendre de l’élan, sauter, se recevoir : des wagonnets sans moteur dévalent 130 à 150 m de voie, avec 19 à 28 m de dénivelé. Une pente qui ne doit tourner que peu à peu, sous peine de choc ; un tremplin au-dessus d’un ravin ; une réception qui doit descendre avec le vol ; un wagonnet vide puis un wagonnet plein, quatre fois plus lourd, qui ne retombe pas au même endroit.
  5. **Les sommets** (5) — tenir face au vent et à la neige : une passerelle suspendue de 62 m dans un coup de vent, tenue par un second câble sous son tablier ; 112 m de route vers un col sous la neige, avec deux vieux ponts à lire avant de franchir la gorge ; une route haubanée par-dessus une crête, que l’orage soulève d’un seul côté ; un lacet qui franchit deux fois la même gorge, une route huit mètres au-dessus de l’autre et un camion sur chacune ; la route des crêtes, 94 m et quatre ponts.
  6. **Les bâtisseurs** (4) — la pierre, qui porte un poids énorme et ne sait que pousser : tirée, elle ne tient rien. Trois voûtes sur une rivière de 84 m ; cinq voûtes de largeurs inégales, à trente mètres au-dessus d’un torrent, qui doivent pousser autant l’une que l’autre sur chaque pilier ; une culée, demi-voûte qui conduit la poussée de la dernière arche jusqu’au rocher ; et un pont de sept arches, 124 m.
  7. **La ville** (5) — entre des quais de pierre, sous les toits de zinc : un pont de 56 m qui monte, suspendu à deux tours, sous un autobus ; un viaduc de 120 m sur trois piles d’acier en treillis, trente mètres au-dessus des toits ; 120 m de métro aérien à 5 % sur des piles en V, par-dessus une rue et un canal où rien ne peut s’appuyer ; un pont à deux étages de 96 m, le métro au-dessus des voitures, dont les deux tabliers sont les deux membrures d’une même poutre ; et 200 m de ligne aérienne à travers toute la ville — un boulevard, un fleuve et son île, un vieux quartier.
  8. **Le port** (5) — des ponts qui s’ouvrent pour laisser passer les bateaux, puis se referment pour les voitures : un pont-levis et son vérin ; une bascule d’acier de 20 m équilibrée par un contrepoids ; deux volées qui se verrouillent l’une à l’autre, pour un trois-mâts ; une travée de 18 m levée à plat par deux balanciers ; et tout le port à la fois, au crépuscule, avec quatre bateaux de quatre hauteurs et des voitures dans les deux sens.
  9. **La forteresse** (4) — des ponts sous les boulets d’une catapulte, sur des routes de 70 à 96 m : encaisser le choc, l’arrêter avec un filet de câbles, ou passer ailleurs.
  10. **Défis d’ingénieur** (4) — 140 à 150 m chacun : un saut en voiture ; un séisme, où la travée qui casse est celle qui se balance au rythme du sol ; sur la Lune, un cratère de 60 m qu’un pont pendu d’un bord à l’autre franchit et qui, sur Terre, se déchirerait sous son propre poids ; et un dernier ouvrage de 206 pièces, sous la pluie et le vent.
- **Une idée qu’on essaie d’abord, et qui échoue pour une raison qu’on peut dire** : chaque niveau refait est construit autour de cela. Des flotteurs posés comme sur une eau calme cassent le tablier dans la houle ; une suspension qui tient par temps calme se soulève dans les rafales ; un pont-levis sans contrepoids cale son vérin. La fiche de résultat dit ce qui s’est passé, et les trois indices mènent au remède.
- **Un test se regarde de près** : au départ, la vue se rapproche du convoi, puis le suit le long de la route, en montée comme en descente. Elle garde tout le convoi à l’écran, recule d’elle-même s’il s’étire ou s’il va vite, et revient au chantier entier à la fin. Là où l’action est ailleurs que sous le convoi (les tirs de la forteresse, les bateaux du port), la vue d’ensemble reste.
- **Des ponts mobiles** : dans « Le port », un vérin est une barre qui change de longueur ; des verrous, des charnières et des contrepoids se posent sur les joints. Une frise montre l’horaire de la manœuvre — quand le pont s’ouvre, quel bateau passe, quand les voitures roulent — et un bouton fait voir le pont ouvert avant le test. Un vérin trop chargé cale, un bateau qui trouve le pont sur sa route le heurte, et la fiche le dit.
- **Des ponts attaqués** : dans « La forteresse », le tracé en pointillés montre, avant le test, où chaque boulet tombera et quand. Les boulets sont de vrais projectiles : une parabole, un choc qui se partage entre les deux joints de la pièce touchée, un rebond, une chute dans l’eau. Un câble se plie autour du boulet qu’il retient, et casse si le choc est trop rude. Un boulet qui touche un véhicule le met hors de combat.
- **De l’élan et des sauts** : dans « La mine », un wagonnet n’a pas de moteur. Il n’a que la hauteur d’où il part : trop de chocs en route et il s’arrête avant l’arrivée, « à court d’élan ». En vol, sa trajectoire est celle d’un vrai projectile.
- **Un atelier libre** : on choisit le site (ravin, canyon, fleuve, ville), la portée (8 à 40 m), le dénivelé entre les deux rives (jusqu’à 4 m), la météo et les véhicules, sans budget ni étoiles.
- **Une météo qui compte** : beau temps, nuages, grand vent, pluie, orage, neige. Elle change le décor (ciel, lumière, nuages, pluie ou neige inclinées par le vent, éclairs, arbres et manche à air qui plient, phares, neige au sol), le son, et la physique :
  - le vent pousse sur chaque barre, par rafales ;
  - la neige ajoute son poids sur chaque mètre de tablier ;
  - la pluie et la neige réduisent l’adhérence des pneus.
- **10 matériaux** : tablier, bois, acier, câble — plus des flotteurs sur l’eau — et six pièces que seuls certains chantiers proposent :
  - le **câble porteur**, quatre câbles en un. On ne le dessine pas point par point : tiré d’un joint vers un autre plus bas, il pend tout seul en parabole, avec un joint tous les quatre mètres pour y suspendre le tablier ;
  - la **poutre** d’acier, continue d’un joint à l’autre, qui résiste à la flexion. Tirée vers le haut, elle se cintre en arc ;
  - le **vérin**, qui pousse ou tire jusqu’à 90 kN pour ouvrir un pont, et cale au-delà ;
  - l’**amortisseur**, qui ne porte rien mais freine ce qui se balance, pour le séisme ;
  - la **pierre** et les **blocs** de taille, dessinés bloc par bloc, qui ne travaillent qu’en compression : un joint tiré s’ouvre et ne tient plus rien. Un trait de pierre en pente se pose tout seul en demi-voûte, et la ligne de poussée se lit pendant le test.
- **Des matériaux rationnés** : un chantier peut n’accorder que tant de mètres d’acier ou tant de câbles. Le bouton du matériau dit ce qu’il en reste, et un trait refusé dit pourquoi.
- **12 véhicules**, du scooter (186 kg) à l’autobus (12,9 t) et à la rame de métro (trois voitures de 14,8 t, attelées), qui gardent leurs distances ; dans la forteresse et chez les bâtisseurs, un cavalier, une charrette, un chariot bâché et un char à bœufs ; dans la mine, deux wagonnets sans moteur, vide (330 kg) et chargé de minerai (1,4 t). Et cinq bateaux dans le port : péniche, voilier, chalutier, caboteur et trois-mâts.
- **3 étoiles par niveau** : traverser dans le budget, sans rien casser, et pour un coût d’expert.
- **3 indices progressifs par niveau**, le dernier pouvant afficher le plan d’un pont qui marche.
- **Une progression ouverte** : réussir la moitié des niveaux d’un monde ouvre le suivant, et dans un monde on peut passer un niveau qui résiste : de deux niveaux qui se suivent, réussir l’un ou l’autre ouvre celui d’après. La liste des niveaux dit ce qu’il manque pour ouvrir un monde fermé.
- **Un carnet de l’ingénieur** : 48 leçons illustrées, débloquées au fil des niveaux.
- **Une progression qui se transporte** : dans les Réglages, « Exporter » donne la progression — étoiles, meilleurs coûts, ponts laissés sur les chantiers — sous la forme d’un code à copier ; « Importer », là où le jeu tourne ailleurs (un autre appareil, une autre adresse, l’application), l’ajoute à ce qui s’y trouve déjà. Rien de gagné n’est jamais perdu : les étoiles s’additionnent, le meilleur coût est le plus bas, et un pont déjà posé sur un chantier y reste.
- **Une lumière calculée** à partir de la scène, dans le plan de l’image :
  - de jour, l’ombre du pont et des véhicules sur la paroi du ravin ou sur la falaise, derrière eux ;
  - sur l’eau, leur reflet, qui ondule et s’efface avec la profondeur, le scintillement du soleil et les traînées des réverbères ;
  - de nuit, le faisceau de chaque phare, rayon par rayon, jusqu’à ce qu’il rencontre la route, le sol ou le véhicule de devant, et la lueur que phares, réverbères et voitures de métro éclairées posent sur les barres qu’ils approchent. Sur la Lune, sans air, on ne voit pas le faisceau : seulement l’endroit où il se pose.
  - C’est un lancer de rayons en deux dimensions, pas le « ray tracing » en trois dimensions des jeux sur console.
- **Un décor qui vit** : des oiseaux passent par beau temps ; sur l’eau, une cane et ses canetons vont d’une rive à l’autre ; en ville, des voitures, des camionnettes et des cyclistes circulent sur le boulevard derrière le viaduc, une barque tire sur son amarre, des fenêtres s’allument et s’éteignent.
- Pendant un test :
  - la **charge** de chaque pièce, du vert au rouge, et une jauge qui suit la pièce la plus chargée en gardant la trace du pire moment ;
  - la vue **Efforts**, qui dit de quelle façon chaque pièce travaille : bleu pour la traction, rouge pour la compression, orange pour la flexion ;
  - les flèches des **forces** : poids des essieux, réactions des appuis ;
  - une sonde : on touche une barre pour lire son effort en kilonewtons et sa charge en pour cent ;
  - ralenti, pause, accéléré.
- Pendant la construction : gomme, déplacement des joints, miroir, annuler / rétablir, tronçonnage automatique des longues barres.
- **L’outil « Série »**, à côté du miroir, pour les grands ouvrages : un seul glissement du doigt pose tout un treillis le long d’un tablier, une suspente sous chaque joint d’un câble porteur, un éventail de haubans depuis un anneau, ou répète de joint en joint le câble qu’on vient de poser à la main. Le pont suspendu de 100 m demande 4 traits au lieu de 65. Si le chantier rationne un matériau et que le trait en demande trop, rien n’est posé et le chantier dit combien il en faudrait.

## L’application iPad et iPhone

Le jeu est écrit en TypeScript et dessiné sur un canvas ; [Capacitor](https://capacitorjs.com) l’embarque dans une application native. Le projet Xcode est dans `ios/App`. L’application masque la barre d’état, garde une copie de la progression dans les préférences de l’appareil, se tait quand on la quitte et fait vibrer les iPhone quand une barre se pose ou casse. Elle embarque sa police (Nunito) : le texte a la même allure sur tous les appareils. Si un appareil peine à remplir son écran (moins de 25 images par seconde), elle dessine moins de pixels plutôt que moins d’images. Sous son icône, elle s’appelle « Ponts » : l’écran d’accueil d’un iPhone couperait un nom plus long.

### Y jouer sur un iPad

| Façon | Ce qu’il faut | Ce qu’on obtient |
| --- | --- | --- |
| Dans Safari, sans ordinateur : [une adresse GitHub](#dans-safari-une-adresse-qui-dure) | Deux réglages dans GitHub, une fois ; le site est public | Le jeu à une adresse qui dure. Par *Partager* → *Sur l’écran d’accueil*, Safari l’installe comme une application : une icône « Ponts », le plein écran, et le jeu sans connexion. Sa sauvegarde n’est pas celle de l’application |
| Dans Safari, sans ordinateur : la version privée de Cursor | Le bouton *Publish* de la conversation Cursor, s’il s’affiche ; l’adresse apparaît une fois la publication confirmée | Le même jeu, ouvert à son seul propriétaire |
| [Par TestFlight, sans Mac](#linstaller-sans-mac-par-testflight) | Le programme pour développeurs d’Apple (99 € par an) | L’application, installée par l’application TestFlight ; chaque version reste valable 90 jours |
| [Depuis un Mac](#linstaller-sur-un-ipad-depuis-un-mac) | Un Mac avec Xcode, et un câble | L’application ; avec un identifiant Apple gratuit, elle fonctionne sept jours |

### Dans Safari : une adresse qui dure

La branche [`cursor/play-online-0bee`](https://github.com/t2dh6vkk66-cpu/Projects/tree/cursor/play-online-0bee) ne contient que le jeu construit, prêt à être servi tel quel. Elle est réécrite à chaque version vérifiée (`scripts/publish-play-branch.sh`). GitHub peut en faire un site, GitHub Pages, à deux conditions que seul le propriétaire du dépôt peut remplir :

1. GitHub ne sert un site depuis un dépôt privé qu’avec un abonnement payant. Avec un compte gratuit, il faut rendre le dépôt public : *Settings* → tout en bas, *Danger Zone* → *Change repository visibility* → *Public*. Le code devient alors lisible par tous ; il ne contient ni mot de passe ni clé.
2. *Settings* → *Pages* → *Build and deployment* : *Source* « Deploy from a branch », *Branch* `cursor/play-online-0bee`, dossier `/ (root)`, puis *Save*.

Une minute plus tard, le jeu est à l’adresse `https://t2dh6vkk66-cpu.github.io/Projects/`. Le jeu fonctionne servi depuis un sous-dossier comme celui-là : c’est vérifié ici (chargement, jeu sans connexion, progression). Le site GitHub lui-même n’a pas pu l’être tant qu’il n’est pas activé.

Pour garder le code privé, la même branche peut être poussée dans un second dépôt, public, qui ne contiendrait que le jeu construit.

Chaque adresse garde sa propre progression. Pour l’emporter d’une adresse à une autre, ou vers l’application : *Réglages* → *Exporter*, puis *Importer* là-bas.

### Ce qui a été vérifié, et ce qui ne l’a pas été

Le projet Xcode a été généré sur Linux, puis compilé sur un Mac (macOS 26, Xcode 27.2) : il compile du premier coup, pour le simulateur comme en version de distribution, sans avertissement dans ses propres fichiers. C’est le modèle standard de Capacitor 9, avec l’icône, l’écran de lancement et quelques réglages. Un seul fichier Swift s’en écarte, `CapacitorView.swift`, pour l’ouverture de l’application (voir plus bas).

L’application a ensuite tourné dans les simulateurs d’un iPad Pro 13 pouces et d’un iPhone, sous iOS 27.2. `npm run check:ios` y rejoue le premier niveau à chaque fois qu’on le lance :

- le doigt glisse d’un ancrage à l’autre et le tablier se pose, la voiture traverse, les trois étoiles s’affichent ;
- la progression est toujours là après avoir fermé puis rouvert l’application ;
- un passage par l’écran d’accueil de l’appareil en plein test met le test en pause, et il reprend au retour ;
- l’appareil tourne dans les deux sens, l’interface suit et le chantier est redessiné ;
- un appui long ne sélectionne rien, un double appui ne zoome pas, un glissement depuis le bord de l’écran ne quitte pas le niveau.

Quatre défauts propres à iOS y sont apparus, qu’aucun navigateur ne montrait. Ils sont corrigés :

- **Un écran noir à l’ouverture.** iOS dessine lui-même l’écran de lancement et y renonce quand une de ses images dépasse 25 Mo une fois décodée ; celle de Capacitor en pesait 30. L’écran de lancement est maintenant fait de deux petites images, une bande de ciel étirée sur tout l’écran et l’emblème au milieu, et un test surveille leur taille.
- **Un ciel nu pendant un cinquième de seconde.** Entre l’écran de lancement d’iOS et la copie qu’en montre l’application, on voyait le fond de l’application, sans dégradé ni emblème. L’application pose maintenant cette copie dès sa première image : c’est le rôle de `CapacitorView.swift`.
- **Sur iPhone, un écran d’accueil qui sautait.** Au premier lancement, la carte d’accueil apparaissait 62 points trop haut, sous la caméra, puis descendait à sa place. iOS n’indique en effet à la page les marges de l’écran qu’après son premier affichage. L’écran de lancement attend désormais que l’écran d’accueil soit dessiné avec ces marges.
- **Un bouton pressé malgré soi.** Un doigt posé un instant sur un bouton, puis glissé ailleurs avant d’être levé, activait quand même le bouton. Il le lâche maintenant, comme le fait un bouton d’iOS.

L’ouverture a été enregistrée image par image dans les deux simulateurs, au premier lancement et à la relance, et sur l’iPad depuis l’icône : entre l’écran de lancement et l’écran d’accueil complet, aucune des images enregistrées ne montre autre chose.

La dernière série de vérifications dans les simulateurs a fait voir trois autres défauts, qui n’avaient rien de propre à iOS. Ils sont corrigés eux aussi : au retour d’un premier test, le chantier se retrouvait onze points plus bas ; un camion en attente au bord du site avait l’arrière coupé par l’écran ; la fiche d’un pont qui cède donnait deux fois le même chiffre (« 80 kN, pour une résistance de 80 kN »). Une fois, sur un Mac surchargé exprès, le chantier est aussi sorti de l’écran après un demi-tour de l’iPhone. La cause probable est corrigée : quand l’appareil tourne, iOS change les marges de l’écran un peu après sa taille, sans prévenir, et le jeu cadre désormais le chantier sur la mise en page qui reste. Depuis, la vérification a été rejouée quatre fois dans les simulateurs, dont deux sous la même surcharge. Elle a réussi trois fois ; la quatrième, le Mac était si chargé qu’elle a échoué avant les demi-tours de l’iPhone, pour des raisons qui tiennent à la vérification et non au jeu (voir [Développement](#développement)). L’iPhone a donc fait ses trois demi-tours trois fois, l’iPad quatre fois, et le chantier est resté en place à chaque fois. Le défaut n’avait été vu qu’une fois : ne pas le revoir en si peu d’essais ne prouve pas qu’il a disparu. Elle a aussi montré que la vérification elle-même partait parfois trop tôt, quand l’écran de lancement couvrait encore l’écran d’accueil : elle attend maintenant de le voir à l’écran.

Une différence reste visible dans le simulateur : l’écran de lancement que dessine iOS a un ciel plus vif que sa copie dans l’application, qui prend le relais un instant plus tard. Les images sont justes ; c’est iOS qui, dans le simulateur, les affiche comme si leurs couleurs étaient celles d’un écran à large gamme. Rien dans l’application n’y change quoi que ce soit, et seul un vrai appareil dira s’il en fait autant.

Le reste est vérifié dans des navigateurs, par des outils qui se relancent à volonté (voir [Développement](#développement)) :

- les 51 niveaux sont joués un par un à travers l’interface, avec leur pont de référence ;
- la progression est jouée comme par un nouveau joueur, sans rien débloquer à la main, dans Chromium et dans WebKit : ce que la liste des niveaux ouvre et ferme à mesure que des niveaux sont réussis, un niveau laissé de côté, la moitié d’un monde qui ouvre le suivant, le bouton « Continuer » et le bouton « Niveau suivant » devant un monde encore fermé ;
- une progression est exportée d’une tablette puis importée sur un téléphone qui n’a rien, à travers les Réglages, dans Chromium et dans WebKit : le téléphone compte ensuite les mêmes étoiles, retrouve les ponts sur leurs chantiers et ouvre les mêmes niveaux ; ce qui n’est pas un code est refusé, et le même code une seconde fois n’apporte rien ;
- la vue est suivie pendant le test de chacun des 51 niveaux : là où il faut regarder autre chose que le convoi (un pont qui s’ouvre, des bateaux, des boulets), elle garde le chantier entier du début à la fin ; sur une longue route, elle se rapproche du convoi ; sur une longue route à double sens, elle se resserre sur le croisement, sauf là où il remplit déjà l’écran (les deux routes superposées du col, sur un téléphone) ; et partout elle revient exactement où elle était. Cela aux dimensions d’un iPad et à celles d’un iPhone tenu en largeur ;
- chaque écran, chaque panneau et chaque niveau est parcouru à six tailles — iPad 13 pouces en largeur et en hauteur, iPad mini, iPhone en largeur et en hauteur, iPhone SE — dans Chromium et dans WebKit, le moteur de Safari, à la recherche de textes coupés, de débordements, de chevauchements et de boutons de moins de 44 points ; au retour d’un test, le chantier doit aussi se retrouver au point près là où il était. Le dernier parcours complet comptait 2 484 écrans, pour 47 niveaux ; les neuf niveaux arrivés ou refaits depuis ont été parcourus de la même façon, un par un, avec les menus ;
- les outils de construction sont maniés au doigt comme par un joueur, sur un écran d’iPad et sur un écran d’iPhone : ce que pose chaque geste de l’outil Série, ce qu’un pincement ne doit jamais poser, la gomme, annuler et rétablir. Trois des scènes de cette vérification se jouaient sur l’ancien « Deux étages », de 36 m : elles réussissaient avant sa reconstruction et sont à réécrire pour le nouveau, où l’outil Série a été essayé au doigt à part (deux tabliers en deux traits, puis 47 poteaux d’un seul geste) ;
- la partie du jeu qui parle au système est exécutée avec le script que Capacitor injecte dans l’application iOS et les tables de méthodes des plugins, lues dans leurs sources Swift. Seul le dernier maillon est remplacé par une doublure : sauvegarde puis restauration de la progression après un vidage du stockage, vibrations sur iPhone et jamais sur iPad, mise en pause quand on quitte l’application, bouton retour d’Android, écran de lancement levé une seule fois et sur un écran déjà dessiné, démarrage même si le système ne répond pas.

Ce qui n’a pas été vérifié :

- **le jeu n’a encore tourné sur aucun vrai iPad ni iPhone.** Un simulateur ne dit rien de la fluidité, du son ni des vibrations, et le doigt y est simulé ;
- **presque tout ce qui fait le jeu d’aujourd’hui n’a été vu que dans des navigateurs** : le canyon, le fleuve, les sommets et la ville reconstruits, la mine, les bâtisseurs, le port, les défis refaits, les six pièces nouvelles, les matériaux rationnés, l’outil Série, la progression ouverte et son transport d’un appareil à l’autre sont arrivés après la dernière série de vérifications à l’œil dans les simulateurs iOS. Depuis, les simulateurs n’ont servi qu’à deux choses, sur une version qui comptait 47 niveaux : la vérification automatique de l’application (ouverture, premier niveau joué au doigt, demi-tours, sauvegarde) y a réussi deux fois de suite sur l’iPad et sur l’iPhone, et la mémoire de l’iPad simulé est restée stable sur trente niveaux enchaînés. La forteresse, les ombres, les reflets, les phares et la vue qui garde tout le convoi à l’écran avaient été vus auparavant sur l’iPad et sur l’iPhone simulés : tout y était dessiné comme dans les navigateurs, sans erreur. Dans ces simulateurs, les niveaux de nuit tournent plus lentement que les autres, et c’est la lumière calculée qui y coûte : sur l’iPad, « Le siège » dessine une quarantaine d’images par seconde quand les niveaux de jour en dessinent soixante. Ce que cela donne sur un vrai appareil n’est pas connu ;
- la signature et l’envoi à TestFlight n’ont jamais été exécutés : il y faut un compte de développeur Apple. Tout ce qui les précède l’a été, jusqu’à l’archive de distribution ;
- l’installation sur l’écran d’accueil depuis Safari, et le jeu sans connexion qui va avec : la page a ce qu’il faut pour cela (manifeste, icône, service worker), mais cela n’a été essayé ni sur un vrai iPad, ni derrière la connexion à Cursor que demande une version d’essai privée ;
- les couleurs de l’écran de lancement sur un vrai appareil (voir plus haut), et l’ouverture sur un appareil à bouton principal, dont l’écran n’a pas de marges : l’écran de lancement y reste un quart de seconde de plus.

### L’installer sur un iPad depuis un Mac

Il faut un Mac avec Xcode 16 ou plus récent (gratuit sur le Mac App Store, dont la version courante convient), [Node.js 24](https://nodejs.org) ou plus récent, un câble, et un identifiant Apple. L’iPad doit être sous iPadOS 16 ou plus récent. Au premier lancement, Xcode propose de télécharger la plateforme iOS : il faut accepter, et compter plusieurs gigaoctets.

```bash
git clone https://github.com/t2dh6vkk66-cpu/Projects.git
cd Projects
npm install
npm run ios        # construit le jeu, le copie dans le projet iOS et ouvre Xcode
```

Dans Xcode, une fois les dépendances chargées (une minute la première fois) :

1. Cliquer sur **App** en haut de la colonne de gauche, puis sur l’onglet **Signing & Capabilities**. Cocher *Automatically manage signing* et choisir son identifiant Apple dans **Team** (*Add an Account…* la première fois). Si Xcode refuse l’identifiant de l’application, le changer dans **Bundle Identifier**, par exemple `com.monnom.atelierdesponts`.
2. Brancher l’iPad, accepter « Faire confiance à cet ordinateur », puis le choisir comme destination dans la barre du haut.
3. Sur l’iPad, activer le mode développeur : Réglages → Confidentialité et sécurité → Mode développeur. L’iPad redémarre.
4. Cliquer sur ▶. Au premier lancement, autoriser le développeur sur l’iPad : Réglages → Général → VPN et gestion de l’appareil.

Avec un identifiant Apple gratuit, l’application fonctionne sept jours ; il suffit de la relancer depuis Xcode pour repartir. Avec le programme pour développeurs d’Apple (99 € par an), elle est valable un an et peut être distribuée par TestFlight puis sur l’App Store.

Après chaque modification du jeu : `npm run ios:sync`, puis ▶ dans Xcode.

### L’installer sans Mac, par TestFlight

TestFlight est l’application d’Apple pour essayer une application avant sa sortie. Elle demande le programme pour développeurs d’Apple (99 € par an). La compilation se fait sur un Mac distant, et tout le reste se règle dans un navigateur : l’iPad suffit.

Une fois pour toutes :

1. S’inscrire au programme, comme particulier, avec l’application *Apple Developer* de l’iPad. Apple valide l’inscription en un ou deux jours.
2. Déclarer l’identifiant de l’application : sur [developer.apple.com/account](https://developer.apple.com/account), *Certificates, Identifiers & Profiles* → *Identifiers* → **+** → *App IDs* → *App*, avec le *Bundle ID* `com.hteisseire.atelierdesponts` (*Explicit*).
3. Créer la fiche de l’application : sur [appstoreconnect.apple.com](https://appstoreconnect.apple.com), *Apps* → **+** → *New App* : plateforme iOS, un nom encore libre sur l’App Store, le français comme langue principale, le *Bundle ID* de l’étape 2, un *SKU* au choix, par exemple `atelier-des-ponts`, et *Full Access*.
4. Créer une clé d’accès : dans App Store Connect, *Users and Access* → *Integrations* → *App Store Connect API* → *Team Keys* → **+**, avec le rôle **Admin** : Apple refuse de signer pour tout autre rôle. Télécharger le fichier `AuthKey_….p8` par *Download API Key* : Apple ne le propose qu’une fois. Noter le *Key ID* de la clé et l’*Issuer ID* affiché au-dessus de la liste.
5. Relever l’identifiant de l’équipe (*Team ID*, dix caractères) : sur developer.apple.com/account, *Membership details*.
6. Confier ces quatre valeurs à la machine qui compile, comme secrets : `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY` (le contenu du fichier `.p8`, collé tel quel) et `APPLE_TEAM_ID`. Pour un agent Cursor : Dashboard → Cloud Agents → Secrets.

Puis, à chaque version, sur un Mac qui a Xcode, Node.js 24 et ces quatre variables :

```bash
npm ci
npm run ios:testflight
```

Le script demande d’abord à Apple, en quelques secondes, si la clé est acceptée et si la fiche existe. Il construit ensuite le jeu, compile l’application sans la signer, laisse Apple la signer à l’export avec le certificat de distribution qu’Apple garde pour l’équipe, la fait valider, puis l’envoie. Rien n’est installé dans un trousseau, et le fichier de la clé est effacé à la fin. Deux variantes : `npm run ios:testflight -- --no-upload` s’arrête après la validation d’Apple, et `-- --archive-only` ne demande aucun compte : elle prouve seulement que la version de distribution compile.

Un quart d’heure après l’envoi, la version apparaît dans App Store Connect, à l’onglet *TestFlight* de l’application. La première fois, y créer un groupe avec le **+** de *Internal Testing*, en cochant *Enable automatic distribution* pour que chaque version lui soit remise d’elle-même, puis s’y ajouter par *Invite Testers*. Sur l’iPad, installer l’application *TestFlight* depuis l’App Store et s’y connecter avec le même identifiant Apple : « Ponts » y est proposé. Une version reste valable 90 jours.

### Android

`npm install @capacitor/android`, `npx cap add android`, puis `npx cap sync android` : le même code donne une application Android. Rien d’autre n’est à changer, mais cela n’a pas été essayé.

## La physique

Le moteur est écrit pour ce jeu (`src/sim`). Il n’utilise aucune bibliothèque.

- La structure est un treillis articulé : des masses aux joints, des barres élastiques entre elles. Les efforts affichés sont donc exactement ceux de la statique des treillis.
- Le tablier est continu d’un tronçon à l’autre : il résiste à la flexion, et casse quand le moment fléchissant dépasse sa résistance.
- Une barre casse en traction, en compression, ou par flambement : sa résistance en compression suit la formule d’Euler, π²·E·I / L².
- Les câbles ne travaillent qu’en traction.
- Les véhicules sont des corps rigides sur roues suspendues, avec pneus élastiques et frottement. Chaque pneu appuie sur le tablier là où il le touche, et sa force se partage entre les deux joints du tronçon selon la règle du bras de levier : la charge se déplace avec la roue, sans à-coup d’un joint au suivant.
- Le poids n’est pas tout : dans un creux, la route doit aussi faire tourner le véhicule vers le haut et porte m·(g + v²/R) ; sur une bosse, m·(g − v²/R), et plus rien au-delà de √(g·R) : il décolle. Un véhicule qui freine pousse le pont vers l’avant.
- Les véhicules gardent leurs distances sur la route, et sont solides les uns pour les autres : quand un pont cède, ils s’entassent au lieu de se traverser. Ceux qui roulent en sens inverse ont chacun leur voie : ils se croisent sans se toucher, et le pont porte la somme de leurs poids. La poussière et le bruit d’une chute partent de l’endroit où la carrosserie touche le sol.
- Un véhicule est arrivé quand il a passé la ligne sur ses roues, pas en la survolant ni en faisant des tonneaux. Il a échoué dès qu’il est au fond du trou ou dans l’eau et qu’il n’avance plus : le verdict n’attend pas. Les suivants freinent aussitôt : personne ne le suit dans le vide.
- La charge affichée pour une pièce est la part de sa résistance qu’elle utilise : son effort divisé par ce qu’elle supporte dans ce sens (traction, écrasement ou flambement), ou le moment fléchissant du tablier divisé par celui qui le casse. À 100 %, elle casse : la couleur et la rupture disent la même chose.
- Eau : poussée d’Archimède sur les flotteurs, les barres et les véhicules ; traînée ; houle.
- Vent : pression dynamique ½·ρ·C·v² sur chaque barre, avec rafales.
- Neige : masse ajoutée à chaque mètre de tablier. Pluie et neige : coefficient de frottement des pneus réduit.
- Séisme : forces d’inertie dans le repère du sol.
- Intégration à pas fixe de 1/2400 s : le même pont donne toujours le même résultat.

Les tests (`npm test`) comparent le moteur à des résultats connus : méthode des nœuds, méthode des déplacements sur un treillis Warren, tension d’un câble selon sa flèche, charge critique d’Euler, moment W·L/4 d’une poutre, période et énergie d’un pendule, trajectoire parabolique, poussée d’Archimède, pression du vent, poids de la neige repris par les appuis, accélération limitée à µ·g sur route mouillée, véhicules qui se repoussent sans jamais s’interpénétrer, verdict d’une chute dans un fossé peu profond.

Les charges roulantes ont leurs propres tests :

- le poids d’une roue se partage entre les deux joints d’un tronçon selon le bras de levier, à chaque instant de la traversée ;
- pendant qu’une voiture traverse un treillis, l’effort de chaque barre suit, à 2 % près, celui que donne la statique pour la position des roues à cet instant ;
- un véhicule deux fois plus lourd charge chaque barre deux fois plus ;
- un freinage rend au pont, vers l’avant, exactement la quantité de mouvement que le véhicule a perdue ;
- dans un creux et sur une bosse, la route porte m·(g ± v²/R), et la voiture décolle au-dessus de √(g·R) ;
- deux camions qui se croisent : l’effort de la membrure, au milieu, est presque doublé, et celui des diagonales du milieu s’annule, parce que les efforts s’ajoutent avec leur signe ;
- calculé deux fois plus finement (4 800 pas par seconde au lieu de 2 400), chacun des 51 niveaux donne le même résultat, et la charge de chacune de ses pièces ne change pas de plus de deux points.

Les tests vérifient aussi que chaque niveau est résolu par son pont de référence, qu’un tablier nu n’y suffit pas, que les trois étoiles peuvent y être gagnées, que la météo affichée et la météo simulée concordent, que tous les sites de l’atelier libre sont praticables, et que la couleur d’une pièce correspond à sa charge jusqu’à la rupture.

## Développement

```bash
npm install
npm run dev            # le jeu dans un navigateur, sur http://127.0.0.1:5173 : pratique pour développer
npm test               # physique, charges roulantes, niveaux, atelier, conseils après une rupture, typographie, régulateur d'affichage
npm run build          # vérification des types puis build de production dans dist/
npm run verify-levels  # résultat du pont de référence de chaque niveau
npm run ios:sync       # build, puis copie dans le projet iOS (Node 24 ou plus récent)
npm run ios:testflight # sur un Mac : compile, fait signer par Apple et envoie à TestFlight (voir plus haut)
```

Sept vérifications pilotent le jeu dans un navigateur sans affichage. Elles s’adressent au build de production, servi par `npm run preview` dans un autre terminal :

```bash
npm run check:play     # joue les 51 niveaux à travers l'interface
npm run check:layout   # parcourt tous les écrans à six tailles (ajouter -- --engine webkit pour le moteur de Safari)
npm run check:native   # fait tourner le jeu comme dans l'application iOS, face à une doublure du système
npm run check:turn     # tourne l'écran d'un téléphone six fois de suite : le chantier doit chaque fois retrouver son cadrage
npm run check:progress # joue comme un nouveau joueur : ce qui s'ouvre et se ferme à mesure que des niveaux sont réussis
npm run check:transfer # exporte une progression d'une tablette et l'importe sur un téléphone qui n'a rien
npm run check:view     # ce que fait la vue pendant le test de chaque niveau : elle suit le convoi, ou garde tout le chantier
```

Une huitième s’adresse au serveur de développement (`npm run dev`) : elle manie les outils de construction au doigt, geste par geste, et prend une image de chaque étape.

```bash
node scripts/tools-check.mjs --url http://127.0.0.1:5173/   # ajouter --device iphone, ou --engine webkit
```

Une neuvième demande un Mac avec Xcode, et rien d’autre : aucun compte Apple.

```bash
npm run check:ios      # compile l'application, l'installe dans les simulateurs d'un iPad et d'un iPhone, et y joue le premier niveau
```

Elle laisse une capture de chaque étape dans `build/ios/check/`. Le test est dans `ios/Check`, un projet Xcode à part qui pilote l’application installée : celui de Capacitor reste tel quel. Il lui faut des simulateurs sous iOS 17 ou plus récent.

Sur un Mac loué, qui n’a pas de sortie son, le service audio du Mac se bloque parfois et fige l’application dix secondes à chaque ouverture. La vérification s’en aperçoit et donne la commande qui le relance (`sudo killall coreaudiod`).

Sur un Mac saturé, par exemple quand les simulateurs viennent tout juste de démarrer, la vérification peut échouer sans que le jeu y soit pour rien : elle ne trouve pas les deux ancrages dans le temps qu’elle se donne, ou la voiture a fini de traverser avant qu’elle ait pu mettre l’application en arrière-plan. Il suffit de la relancer.

Outils de mise au point, dans `scripts/` :

- `npx tsx scripts/verify-levels.ts <id> prune` cherche un pont moins cher pour un niveau, en retirant des barres une à une ; c’est ce qui a servi à fixer les budgets d’expert.
- `npx tsx scripts/verify-levels.ts all expert` met à jour `tests/expert-designs/` (un fichier par monde) : pour chaque niveau dont le pont de référence dépasse le budget d’expert, un pont qui prouve que la troisième étoile est à portée. Les tests le rejouent.
- `node scripts/shot.mjs` prend des captures du jeu dans un navigateur sans affichage (Chromium ou WebKit), `node scripts/sheet.mjs` en assemble plusieurs en une planche.
- `node scripts/perf.mjs` mesure le temps de dessin d’une image, niveau par niveau.
- `node scripts/make-icons.mjs` régénère l’icône, à partir de `public/icons/icon.svg`, et les deux images de l’écran de lancement.

## Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/sim` | Moteur physique, sans dépendance au navigateur |
| `src/data` | Niveaux, météo, atelier libre, leçons |
| `src/game` | Rendu sur canvas (décor, météo, structure, véhicules), caméra, éditeur, contrôleur de partie |
| `src/ui` | Écrans et interface (Preact) |
| `src/audio` | Sons synthétisés avec Web Audio |
| `src/state` | Progression enregistrée sur l’appareil |
| `src/native.ts` | Ce qui dépend de l’application native : vibrations, sauvegarde, cycle de vie |
| `src/assets/fonts` | La police Nunito et sa licence (SIL Open Font License 1.1) |
| `ios/App` | Projet Xcode de l’application (Capacitor) |
| `ios/Check` | Test qui joue le premier niveau dans les simulateurs iOS |
| `tests` | Tests de la physique, des charges roulantes, du pas de temps, des niveaux, de l’affichage des charges, de l’atelier, de la typographie, du régulateur d’affichage, de l’écran de lancement, des appuis qui glissent hors d’un bouton et de la clé d’accès à Apple |
| `scripts` | Vérifications et outils de mise au point |
| `captures` | Captures d’écran et vidéos du jeu |
