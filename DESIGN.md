---
name: Petit développement
description: Une trace GPX surlignée jour après jour
colors:
  ink: "#12161C"
  ink-soft: "#414A54"
  line: "#DCE1E5"
  paper: "#FFFFFF"
  todo: "#E9EDEF"
  jaune: "#FFF04A"
  rose: "#FF9CCB"
  vert: "#8FEE7C"
  orange: "#FFB95C"
  bleu: "#86D8FF"
  violet: "#CDB0FF"
  danger: "#B3142B"
typography:
  display:
    fontFamily: "National Park, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 800
    lineHeight: 1.06
  headline:
    fontFamily: "National Park, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: 1.12
  title:
    fontFamily: "National Park, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.12
  body:
    fontFamily: "National Park, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "National Park, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.35
rounded:
  r: "6px"
spacing:
  pad: "18px"
  pad-wide: "28px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.r}"
  button-line:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
  tool-active:
    backgroundColor: "{colors.jaune}"
    textColor: "{colors.ink}"
  editable:
    backgroundColor: "{colors.jaune}"
    textColor: "{colors.ink}"
  day-row:
    textColor: "{colors.ink}"
    height: "47px"
---
# Design System: Petit développement

## Overview

**Creative North Star: "Au surligneur"**

Une carte de papier, une trace imprimée en noir, et des surligneurs. L'interface est ce geste : chaque journée est un coup de surligneur sur la trace, de la même couleur partout où elle apparaît (carte, bande, liste, carnet).

Le reste se tait. Le fond de carte est gris, les pages sont blanches, le texte est noir. L'écran doit rester lisible en plein soleil et se comprendre d'un regard à l'arrêt.

**Key Characteristics:**
- Couleur = journée ; longueur = quantité ; jaune = modifiable ou choisi.
- Une seule famille de caractères, National Park, comme sur un panneau de sentier.
- Aucune ombre, aucune carte flottante, des filets fins.
- Le relief enrichit le dessin mais ne le porte jamais.

## Colors

Cinq encres claires sur du blanc et du noir.

### Primary
- **Jaune surligneur** (#FFF04A) : Ce qui se modifie ou est choisi.

### Secondary
Les encres de journée tournent dans cet ordre.
- **Rose** (#FF9CCB) : Journées 1, 6, 11…
- **Vert** (#8FEE7C) : Journées 2, 7, 12…
- **Orange** (#FFB95C) : Journées 3, 8, 13…
- **Bleu** (#86D8FF) : Journées 4, 9, 14…
- **Violet** (#CDB0FF) : Journées 5, 10, 15…

### Neutral
- **Encre** (#12161C) : Texte, trace, boutons principaux.
- **Encre douce** (#414A54) : Texte secondaire.
- **Filet** (#DCE1E5) : Séparations.
- **Papier** (#FFFFFF) : Tous les fonds.
- **À faire** (#E9EDEF) : Partie de la route sans journée, barres neutres, survol.

### Danger
- **Rouge** (#B3142B) : Suppression et erreur.

### Named Rules

**The One Ink Per Day Rule.** La couleur d'une journée est la même partout et n'est jamais décorative. Son numéro l'accompagne toujours.

**The Yellow Rule.** Le jaune signale ce qui se règle ou ce qui est sélectionné, jamais une simple mise en avant.

## Typography

**Police unique :** National Park (OFL, auto-hébergée), repli `system-ui`. Ses lettres rondes et larges viennent des panneaux gravés ; les chiffres sont tabulaires.

### Hierarchy
- **Display** (800, 46px, 1.06) : Titre de l'accueil (33 à 46 px).
- **Headline** (800, 32px, 1.12) : Nom du voyage et titres de page (39 px sur grand écran).
- **Title** (800, 22px, 1.12) : Titres de section.
- **Body** (400, 17px, 1.5) : Texte courant ; 18 px pour le récit et la phrase du voyage.
- **Label** (700, 15px, 1.35) : Numéros, outils, étiquettes.

## Layout

Sur téléphone : en-tête, contenu défilant, onglets en bas. L'onglet Étapes empile une carte réduite, la bande, la phrase du voyage et la liste ; l'onglet Carte agrandit la carte au-dessus de la bande. De 640 à 1023 px, le texte se limite à 640 px de large.

À partir de 1024 px, un panneau occupe 45 % de la largeur à gauche, la carte les 55 % restants à droite et la bande traverse tout le bas ; l'onglet Carte disparaît. Marges de 18 px, 28 px sur grand écran.

**The Flat Country Rule.** Toute vue doit être aussi juste sans altitude : la bande devient un trait de 26 px, les colonnes de montée disparaissent.

## Elevation & Depth

Aucune ombre. Les encres se multiplient avec la carte, comme sur du papier. Les fenêtres se détachent par un voile sombre, les contrôles de carte par un trait de 1,6 px.

**The No Shadow Rule.** La profondeur vient des encres superposées en multiplication, jamais d'une ombre portée.

## Shapes

Rayon unique de 6 px pour les boutons, champs et photos. Les coups de surligneur ont des bords à peine irréguliers (`--stroke`) et des bouts francs. Les nuits sont des cercles, les numéros de journée de petits carrés.

## Components

### Logo
Le petit braquet : grand pignon derrière, petit plateau devant, chaîne en montée, en encre sur un coup de surligneur jaune. `icons/icon.svg` est la version dentée ; `icons/favicon.svg`, sans les dents, sert aux très petites tailles. Le nom s'écrit toujours en minuscules, sur le même jaune. Le symbole n'apparaît dans l'interface que sur l'accueil, à droite du titre, sans prendre de hauteur ; l'en-tête garde le nom seul.

### Bande de l'itinéraire (signature)
Tout le parcours de gauche à droite, colorié par journée, avec le profil quand il existe, les villes, les kilomètres et une poignée jaune par nuit à venir. Les poignées se glissent, s'aimantent aux villes et répondent aux flèches (1 km) et à Page précédente ou suivante (10 km). Un nom de ville passe à côté d'une poignée, jamais dessous.

### Ligne de journée
Un trait de surligneur dont la longueur suit les kilomètres et ne dépasse jamais leur colonne. Ouverte, elle montre la date, la nuit et les actions du jour.

### Phrase du voyage
Une phrase ordinaire dont les valeurs jaunes s'ouvrent au toucher (date, jours, heures de selle).

### Boutons
Plein noir pour l'action principale, contour de 1,6 px pour les autres, texte souligné pour les liens. Hauteur de 44 px ou plus. Contour de 3 px au focus.

### Champs
Fond blanc, contour noir fin, libellé au-dessus, erreur écrite sous le champ.

### Onglets
Icône et mot ; l'onglet actif est surligné en jaune.

### Mouvement
Un seul moment animé : après un import, la trace se surligne journée après journée (0,32 s chacune). Rien si le système demande moins d'animations.

## Do's and Don'ts

### Do:
- **Do** colorer une journée avec `.ink-*`, qui pose `--day`, plutôt qu'avec une teinte directe.
- **Do** représenter une quantité par la longueur d'un trait (`--w`), avec sa valeur écrite à côté.
- **Do** estomper à 42 % l'encre des journées à venir.
- **Do** garder le texte à 16 px ou plus, les repères de carte et de bande à 12 px au moins.
- **Do** essayer chaque vue avec un GPX sans altitude et à 320 px de large.

### Don't:
- **Don't** introduire une couleur qui ne soit ni une journée, ni le jaune, ni le rouge de suppression.
- **Don't** utiliser d'emoji : les icônes viennent du sprite Phosphor (`icon(nom)`).
- **Don't** poser une ombre, un dégradé de fond ou une carte dans une carte.
- **Don't** montrer un pays, un drapeau ou un voyage particulier comme thème de l'application.
- **Don't** écrire de texte de couleur sur blanc : les encres sont des fonds, pas des textes.
