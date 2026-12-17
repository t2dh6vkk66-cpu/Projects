# L’Atelier des Ponts

Un jeu de construction de ponts pour apprendre la mécanique des forces. Il se joue au doigt sur iPhone et iPad (et à la souris sur ordinateur), dans le navigateur ou installé sur l’écran d’accueil, avec ou sans connexion.

Le joueur dessine un pont barre par barre, lance des véhicules dessus et regarde, en couleurs, où passent les efforts : bleu pour la traction, rouge pour la compression, orange pour la flexion. Quand ça casse, le jeu montre la pièce qui a cédé la première et explique pourquoi.

## Ce qu’il contient

- **20 niveaux, 5 mondes** : les bases (appuis, flexion, triangles, treillis, flambement), l’acier et les câbles (haubans, arc, porte-à-faux), l’eau (flotteurs, houle, chenal de navigation), le vent, puis des défis (saut, séisme, Lune, grand pont).
- **4 matériaux** : tablier, bois, acier, câble — plus des flotteurs dans les niveaux d’eau.
- **5 véhicules**, du scooter (190 kg) à l’autobus (12,9 t).
- **3 étoiles par niveau** : traverser dans le budget, sans rien casser, et pour un coût d’expert.
- **3 indices progressifs par niveau**, le dernier pouvant afficher le plan d’un pont qui marche.
- **Un carnet de l’ingénieur** : 16 leçons illustrées, débloquées au fil des niveaux.
- Pendant un test : ralenti, pause, accéléré, vue des efforts, flèches des forces (poids des essieux, réactions des appuis), sonde pour lire l’effort dans une barre.
- Pendant la construction : gomme, déplacement des joints, miroir, annuler / rétablir, tronçonnage automatique des longues barres.

## La physique

Le moteur est écrit pour ce jeu (`src/sim`). Il n’utilise aucune bibliothèque.

- La structure est un treillis articulé : des masses aux joints, des barres élastiques entre elles. Les efforts affichés sont donc exactement ceux de la statique des treillis.
- Le tablier est continu d’un tronçon à l’autre : il résiste à la flexion, et casse quand le moment fléchissant dépasse sa résistance.
- Une barre casse en traction, en compression, ou par flambement : sa résistance en compression suit la formule d’Euler, π²·E·I / L².
- Les câbles ne travaillent qu’en traction.
- Les véhicules sont des corps rigides sur roues suspendues, avec pneus élastiques et frottement.
- Eau : poussée d’Archimède sur les flotteurs, les barres et les véhicules ; traînée ; houle.
- Vent : pression dynamique ½·ρ·C·v² sur chaque barre, avec rafales.
- Séisme : forces d’inertie dans le repère du sol.
- Intégration à pas fixe de 1/2400 s : le même pont donne toujours le même résultat.

Les tests (`npm test`) comparent le moteur à des résultats connus : méthode des nœuds, méthode des déplacements sur un treillis Warren, tension d’un câble selon sa flèche, charge critique d’Euler, moment W·L/4 d’une poutre, période et énergie d’un pendule, trajectoire parabolique, poussée d’Archimède, pression du vent. Ils vérifient aussi que chaque niveau est résolu par son pont de référence, et qu’un tablier nu n’y suffit pas.

## Développement

```bash
npm install
npm run dev            # serveur de développement sur http://127.0.0.1:5173
npm test               # tests de la physique et des niveaux
npm run build          # vérification des types puis build de production dans dist/
npm run verify-levels  # résultat du pont de référence de chaque niveau
```

`npx tsx scripts/verify-levels.ts <id> prune` cherche un pont moins cher pour un niveau, en retirant des barres une à une ; c’est ce qui a servi à fixer les budgets d’expert.

## Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/sim` | Moteur physique, sans dépendance au navigateur |
| `src/data` | Niveaux, leçons |
| `src/game` | Rendu sur canvas, caméra, éditeur, contrôleur de partie |
| `src/ui` | Écrans et interface (Preact) |
| `src/audio` | Sons synthétisés avec Web Audio |
| `src/state` | Progression enregistrée sur l’appareil |
| `tests` | Tests de la physique et des niveaux |
| `scripts` | Outils de mise au point des niveaux |
