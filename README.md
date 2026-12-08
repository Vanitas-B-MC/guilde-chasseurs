# Guilde des Chasseurs

Jeu de gestion **idle** dans le navigateur : recrute des chasseurs, envoie-les traquer des monstres dans des zones de plus en plus dangereuses et fais grandir ta guilde, même quand la page est fermée.

HTML, CSS et JavaScript sans framework ni dépendance.

## Fonctionnalités

- **10 zones** à débloquer, du Grand Raptor au Dévoreur d’étoiles. Chaque zone chasse en boucle avec une équipe de 3 chasseurs (plus avec les Bannières).
- **4 classes** aux bonus d’équipe différents : Lame (puissance), Archer (vitesse), Marteau (matériaux), Lance (XP).
- **Recrutement aléatoire** avec 4 raretés : Commun, Rare, Épique et Légendaire.
- **Niveaux et entraînement** : l’XP gagnée en chasse fait monter les chasseurs, ou on peut les entraîner avec de l’or.
- **9 améliorations** de guilde (Forge, Comptoir, Tour de guet, Dortoir…).
- **Renommée** : on refonde la guilde contre des bonus permanents, plus des héritages achetés avec la renommée.
- **13 succès**, des statistiques et un journal des évènements.
- **Progression hors ligne** jusqu’à 8 h (davantage avec les Archives), avec un récapitulatif au retour.
- **Sauvegarde** automatique dans le navigateur, et export/import par code.
- Interface adaptée au mobile.

## Structure

```
index.html
css/style.css
js/data.js   classes, zones, améliorations, succès (tout l'équilibrage)
js/game.js   logique du jeu, sauvegarde, progression hors ligne
js/ui.js     interface
```

L’interface ne reconstruit un onglet que lorsque sa structure change (recrue, achat, nouvelle zone). Les chiffres et les barres sont mis à jour à part, 5 fois par seconde, ce qui garde les boutons cliquables.

## Lancer le jeu

Il suffit d’ouvrir `index.html`, ou de publier le dépôt avec **GitHub Pages**.
