# Captures et vidéos

Les images et les vidéos du jeu prises pendant son développement. Elles viennent de deux endroits, et **aucune d’un vrai iPad ou iPhone** :

- `jeu/` et les trois premières vidéos : le jeu piloté dans un navigateur, aux dimensions d’un iPad Pro 13 pouces et d’un iPhone ;
- `application-ios/` et la dernière vidéo : l’application elle-même, dans les simulateurs iOS d’Apple (iPad Pro 13 pouces et iPhone 18 Pro, iOS 27.2), sur un Mac distant.

Plusieurs montrent un pont qui marche (niveaux 1, 4, 14, 15, 17 et 18) : pour chercher par soi-même, mieux vaut ne pas les regarder de trop près.

## Vidéos

| Vidéo | Durée | Ce qu’on y voit |
| --- | --- | --- |
| [Construction et test d’un pont](videos/construction-et-test-d-un-pont.mp4) | 29 s | Niveau 4, « Par-dessus » : le tablier posé en glissant le doigt, des barres de bois ajoutées au-dessus pour former un treillis, puis le test avec les efforts en couleurs et la nouvelle page du carnet. |
| [Neige, orage et effondrement](videos/meteo-neige-orage-et-effondrement.mp4) | 58 s | Le niveau 17 sous la neige, le niveau 18 sous l’orage, puis un tablier seul qui cède. |
| [Pont flottant sous la pluie, puis atelier libre](videos/pont-flottant-sous-la-pluie-puis-atelier-libre.mp4) | 32 s | Niveau 14, « La houle » : un pont sur flotteurs traversé sous la pluie. Puis la liste des niveaux et l’atelier libre, réglé sur le fleuve sous la neige. |
| [L’application iOS : le premier niveau sur iPad](videos/application-ios-premier-niveau-sur-ipad.mp4) | 63 s | Dans le simulateur d’un iPad Pro 13 pouces : ouverture, premier niveau joué au doigt, appareil tourné dans les deux sens, passage par l’écran d’accueil de l’iPad en plein test, trois étoiles, puis fermeture et réouverture avec la progression intacte. C’est le parcours que rejoue `npm run check:ios`. |

Deux précisions sur la dernière vidéo. L’image y est enregistrée dans le sens de départ : pendant que l’appareil tourne, l’écran apparaît de côté, puis à l’envers. Et elle date d’avant la refonte de l’écran de lancement, que montrent deux captures plus bas.

## Le jeu

<table>
  <tr>
    <td width="50%"><img src="jeu/accueil-ipad.png" alt="L’écran d’accueil sur iPad"><br>L’écran d’accueil, sur iPad.</td>
    <td width="50%"><img src="jeu/niveaux-ipad.png" alt="La liste des niveaux sur iPad"><br>Les niveaux, monde par monde.</td>
  </tr>
  <tr>
    <td><img src="jeu/carnet-lecon-treillis-ipad.png" alt="Une leçon du carnet de l’ingénieur : le treillis"><br>Le carnet de l’ingénieur : la leçon sur le treillis.</td>
    <td><img src="jeu/treillis-au-dessus-du-chenal-iphone.png" alt="Le niveau 15 sur un iPhone tenu en largeur"><br>Niveau 15, « Le chenal », sur un iPhone tenu en largeur : les efforts en couleurs pendant le test.</td>
  </tr>
  <tr>
    <td><img src="jeu/pont-flottant-sous-la-pluie-iphone.png" alt="Le niveau 14 sur un iPhone tenu en hauteur" width="46%"><br>Niveau 14, « La houle », sur un iPhone tenu en hauteur : un pont sur flotteurs, sous la pluie.</td>
    <td></td>
  </tr>
</table>

## L’application dans les simulateurs iOS

### iPad Pro 13 pouces

<table>
  <tr>
    <td width="50%"><img src="application-ios/ipad-accueil.png" alt="L’écran d’accueil au premier lancement"><br>Le premier lancement.</td>
    <td width="50%"><img src="application-ios/ipad-niveau-1-tablier.png" alt="Le niveau 1 avec son tablier"><br>Niveau 1 : le tablier, posé en glissant le doigt d’un ancrage à l’autre.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-1-essai.png" alt="Le test du niveau 1"><br>Le test : la voiture s’engage, les efforts s’affichent en couleurs.</td>
    <td><img src="application-ios/ipad-niveau-1-ouvrage-parfait.png" alt="La fiche de résultat aux trois étoiles"><br>« Ouvrage parfait ! » : les trois étoiles.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-accueil-apres-relance.png" alt="L’écran d’accueil après une relance"><br>Après avoir fermé puis rouvert l’application : « Continuer », et les trois étoiles gagnées.</td>
    <td><img src="application-ios/ipad-niveau-1-portrait.png" alt="Le niveau 1, iPad tenu en hauteur" width="75%"><br>L’iPad tenu en hauteur : l’interface suit.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-14-la-houle-chantier.png" alt="Le chantier du niveau 14 sous la pluie"><br>Niveau 14, « La houle » : le chantier sous la pluie, avec la houle sur le lac.</td>
    <td><img src="application-ios/ipad-niveau-14-la-houle-essai.png" alt="Le test du niveau 14"><br>Le même niveau pendant un test : les flotteurs dans la houle.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-17-premiere-neige-chantier.png" alt="Le chantier du niveau 17 sous la neige"><br>Niveau 17, « Première neige » : le chantier.</td>
    <td><img src="application-ios/ipad-niveau-17-premiere-neige-essai.png" alt="Le test du niveau 17"><br>Le même niveau pendant un test : la neige tient sur le tablier.</td>
  </tr>
  <tr>
    <td><img src="application-ios/ipad-niveau-18-coup-de-vent-essai.png" alt="Le test du niveau 18 sous l’orage"><br>Niveau 18, « Coup de vent » : l’orage, la pluie couchée par le vent.</td>
    <td><img src="application-ios/ipad-niveau-18-coup-de-vent-eclair.png" alt="Un éclair pendant le niveau 18"><br>Le même niveau à l’instant d’un éclair, derrière la fiche de résultat.</td>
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
