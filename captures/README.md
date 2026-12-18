# Captures et vidéos

Les images et les vidéos du jeu prises pendant son développement. Elles viennent de deux endroits, et **aucune d’un vrai iPad ou iPhone** :

- `jeu/` et les quatre premières vidéos : le jeu piloté dans un navigateur, aux dimensions d’un iPad Pro 13 pouces et d’un iPhone ;
- `application-ios/` et les vidéos suivantes : l’application elle-même, dans les simulateurs iOS d’Apple (iPad Pro 13 pouces et iPhone 18 Pro, iOS 27.2), sur un Mac distant.

Plusieurs montrent un pont qui marche (niveaux 1, 4, 8, 15, 16, 17, 19, 20 et 21) : pour chercher par soi-même, mieux vaut ne pas les regarder de trop près.

## Vidéos

| Vidéo | Durée | Ce qu’on y voit |
| --- | --- | --- |
| [La charge, du vert au rouge](videos/la-charge-du-vert-au-rouge.mp4) | 69 s | Niveau 8, « Le vieux pont » : le pont de bois testé tel quel sous le camion. Sa membrure basse passe du vert au jaune, à l’orange puis au rouge, et casse au milieu. Le jeu explique pourquoi ; deux jambes de force en acier, posées au doigt, et le camion passe. Puis le niveau 17, « Le croisement » : deux camions partis de chaque rive se croisent au milieu du pont. |
| [Construction et test d’un pont](videos/construction-et-test-d-un-pont.mp4) | 29 s | Niveau 4, « Par-dessus » : le tablier posé en glissant le doigt, des barres de bois ajoutées au-dessus pour former un treillis, puis le test, la charge de chaque barre en couleurs, la sonde sur une barre et la nouvelle page du carnet. |
| [Neige, orage et effondrement](videos/meteo-neige-orage-et-effondrement.mp4) | 58 s | Le niveau 19 sous la neige, le niveau 20 sous l’orage, puis un tablier seul qui cède. |
| [Pont flottant sous la pluie, puis atelier libre](videos/pont-flottant-sous-la-pluie-puis-atelier-libre.mp4) | 32 s | Niveau 15, « La houle » : un pont sur flotteurs traversé sous la pluie, avec les flèches des forces. Puis la liste des niveaux et l’atelier libre, réglé sur le fleuve sous la neige. |
| [L’application iOS : le premier niveau sur iPad](videos/application-ios-premier-niveau-sur-ipad.mp4) | 63 s | Dans le simulateur d’un iPad Pro 13 pouces : ouverture, premier niveau joué au doigt, appareil tourné dans les deux sens, passage par l’écran d’accueil de l’iPad en plein test, trois étoiles, puis fermeture et réouverture avec la progression intacte. C’est le parcours que rejoue `npm run check:ios`. |

Deux précisions sur la dernière vidéo. L’image y est enregistrée dans le sens de départ : pendant que l’appareil tourne, l’écran apparaît de côté, puis à l’envers. Et elle date d’avant l’affichage des charges du vert au rouge et la refonte de l’écran de lancement : pendant le test, les barres y ont encore les couleurs de la vue « Efforts ».

## Le jeu

<table>
  <tr>
    <td width="50%"><img src="jeu/charge-du-vert-au-rouge-ipad.png" alt="Le vieux pont sous le camion, un instant avant de céder"><br>Niveau 8, « Le vieux pont », un instant avant qu’il cède : chaque pièce a la couleur de sa charge. Le tablier et la plupart des diagonales sont verts ; la membrure basse passe du jaune, près des rives, à l’orange puis au rouge, au milieu. La jauge suit la pièce la plus chargée.</td>
    <td width="50%"><img src="jeu/le-vieux-pont-renforce-ipad.png" alt="Le vieux pont renforcé par deux jambes de force"><br>Le même instant une fois le pont renforcé : deux jambes de force en acier, et plus rien de rouge.</td>
  </tr>
  <tr>
    <td><img src="jeu/le-croisement-ipad.png" alt="Deux camions se croisent au milieu du pont"><br>Niveau 17, « Le croisement » : deux camions partis de chaque rive se croisent au milieu. Celui qui vient d’en face roule sur l’autre voie, plus loin de nous.</td>
    <td><img src="jeu/le-croisement-vue-efforts-ipad.png" alt="Le même instant, vue Efforts"><br>Le même instant dans la vue « Efforts » : bleu pour la traction, rouge pour la compression. Les diagonales du milieu ne portent presque rien : ce que l’un des camions leur demande, l’autre le défait.</td>
  </tr>
  <tr>
    <td><img src="jeu/le-saut-ipad.png" alt="La voiture en plein vol au-dessus de la faille"><br>Niveau 21, « Le saut » : le tremplin est le seul ouvrage, la voiture fait le reste.</td>
    <td><img src="jeu/carnet-lecon-lire-les-charges-ipad.png" alt="Une leçon du carnet de l’ingénieur : lire les charges"><br>Le carnet de l’ingénieur : la leçon « Lire les charges ».</td>
  </tr>
  <tr>
    <td><img src="jeu/accueil-ipad.png" alt="L’écran d’accueil sur iPad"><br>L’écran d’accueil, sur iPad.</td>
    <td><img src="jeu/niveaux-ipad.png" alt="La liste des niveaux sur iPad"><br>Les niveaux, monde par monde.</td>
  </tr>
  <tr>
    <td><img src="jeu/treillis-au-dessus-du-chenal-iphone.png" alt="Le niveau 16 sur un iPhone tenu en largeur"><br>Niveau 16, « Le chenal », sur un iPhone tenu en largeur.</td>
    <td>
      <img src="jeu/charge-du-vert-au-rouge-iphone.png" alt="Le niveau 8 sur un iPhone tenu en hauteur" width="46%">
      <img src="jeu/pont-flottant-sous-la-pluie-iphone.png" alt="Le niveau 15 sur un iPhone tenu en hauteur" width="46%">
      <br>Sur un iPhone tenu en hauteur : le vieux pont à 100 % de charge, l’instant d’avant la rupture, et le niveau 15, « La houle », un pont sur flotteurs sous la pluie.
    </td>
  </tr>
</table>

## L’application dans les simulateurs iOS

Ces captures datent d’avant l’affichage des charges du vert au rouge et l’ajout de deux niveaux : pendant les tests, les barres y ont les couleurs de la vue « Efforts », et les niveaux 14, 17 et 18 qu’elles montrent portent aujourd’hui les numéros 15, 19 et 20.

### iPad Pro 13 pouces

<table>
  <tr>
    <td width="50%"><img src="application-ios/ipad-accueil.png" alt="L’écran d’accueil au premier lancement"><br>Le premier lancement.</td>
    <td width="50%"><img src="application-ios/ipad-niveau-1-tablier.png" alt="Le niveau 1 avec son tablier"><br>Niveau 1 : le tablier, posé en glissant le doigt d’un ancrage à l’autre.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-1-essai.png" alt="Le test du niveau 1"><br>Le test : la voiture s’engage.</td>
    <td><img src="application-ios/ipad-niveau-1-ouvrage-parfait.png" alt="La fiche de résultat aux trois étoiles"><br>« Ouvrage parfait ! » : les trois étoiles.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-accueil-apres-relance.png" alt="L’écran d’accueil après une relance"><br>Après avoir fermé puis rouvert l’application : « Continuer », et les trois étoiles gagnées.</td>
    <td><img src="application-ios/ipad-niveau-1-portrait.png" alt="Le niveau 1, iPad tenu en hauteur" width="75%"><br>L’iPad tenu en hauteur : l’interface suit.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-14-la-houle-chantier.png" alt="Le chantier de « La houle » sous la pluie"><br>« La houle » : le chantier sous la pluie, avec la houle sur le lac.</td>
    <td><img src="application-ios/ipad-niveau-14-la-houle-essai.png" alt="Le test de « La houle »"><br>Le même niveau pendant un test : les flotteurs dans la houle.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-17-premiere-neige-chantier.png" alt="Le chantier de « Première neige »"><br>« Première neige » : le chantier.</td>
    <td><img src="application-ios/ipad-niveau-17-premiere-neige-essai.png" alt="Le test de « Première neige »"><br>Le même niveau pendant un test : la neige tient sur le tablier.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-18-coup-de-vent-essai.png" alt="Le test de « Coup de vent » sous l’orage"><br>« Coup de vent » : l’orage, la pluie couchée par le vent.</td>
    <td><img src="application-ios/ipad-niveau-18-coup-de-vent-eclair.png" alt="Un éclair pendant « Coup de vent »"><br>Le même niveau à l’instant d’un éclair, derrière la fiche de résultat.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-icone.jpg" alt="L’icône de l’application sur l’écran d’accueil de l’iPad"><br>L’icône et le nom de l’application, « Ponts », sur l’écran d’accueil de l’iPad. « CheckUITests-R… » est l’outil de test : il ne fait pas partie de l’application.</td>
    <td><img src="application-ios/ipad-ecran-de-lancement.png" alt="L’écran de lancement sur iPad"><br>L’écran de lancement : le ciel de l’écran d’accueil et l’emblème, le temps que le jeu se charge.</td>
  </tr>
</table>

### iPhone 18 Pro

<table>
  <tr>
    <td width="25%"><img src="application-ios/iphone-accueil.png" alt="L’écran d’accueil sur iPhone"><br>Le premier lancement.</td>
    <td width="25%"><img src="application-ios/iphone-niveau-1-tablier.png" alt="Le niveau 1 sur iPhone"><br>Niveau 1 : le tablier posé.</td>
    <td width="25%"><img src="application-ios/iphone-niveau-1-ouvrage-parfait.png" alt="La fiche de résultat sur iPhone"><br>« Ouvrage parfait ! »</td>
    <td width="25%"><img src="application-ios/iphone-icone.jpg" alt="L’icône de l’application sur l’écran d’accueil de l’iPhone"><br>L’icône, « Ponts », à côté de l’outil de test.</td>
  </tr>
  <tr>
    <td colspan="3"><img src="application-ios/iphone-niveau-1-paysage.png" alt="Le niveau 1, iPhone tenu en largeur"><br>L’iPhone tenu en largeur.</td>
    <td><img src="application-ios/iphone-ecran-de-lancement.png" alt="L’écran de lancement sur iPhone"><br>L’écran de lancement.</td>
  </tr>
</table>
