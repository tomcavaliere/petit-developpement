# Petit développement

[![CI](https://github.com/tomcavaliere/petit-developpement/actions/workflows/ci.yml/badge.svg)](https://github.com/tomcavaliere/petit-developpement/actions/workflows/ci.yml)

Importe la trace GPX de ton voyage à vélo : Petit développement la découpe en journées, t'aide à
choisir où dormir et devient ton carnet de route. Sans compte : le voyage reste dans ton
navigateur.

**[Ouvrir Petit développement](https://tomcavaliere.github.io/petit-developpement/)** ·
**[Voir un exemple](https://tomcavaliere.github.io/petit-developpement/#demo)** (Léman – Nice en 10 jours, données fictives)

| Étapes | Carte | Carnet | Itinéraire plat |
|---|---|---|---|
| ![Étapes surlignées sur la carte et le profil](docs/media/etapes.jpg) | ![Carte plein écran avec campings et points d'eau](docs/media/carte.jpg) | ![Récit et photos d'une journée](docs/media/carnet.jpg) | ![La Loire à vélo, sans relief](docs/media/plat.jpg) |

## Deux façons de voyager

- **Tout prévoir.** Pour un voyage d'une dizaine de jours : choisis la date de départ et le
  nombre de jours (ou les heures de selle par jour), puis déplace les nuits sur la bande.
- **Avancer au fil de la route.** Pour un long voyage : rien n'est prévu, chaque journée
  roulée se surligne le soir sur la trace, avec la trace de ton GPS si tu l'as.

On passe de l'une à l'autre quand on veut. Les montagnes comme les bords de Loire
conviennent : l'altitude enrichit le découpage quand le GPX en contient, elle n'est jamais
nécessaire.

## Ce que fait l'application

- Import GPX (traces et itinéraires, avec ou sans altitude, coupures de ferry ou de train).
- Découpage qui répartit l'effort, montée comprise, et cale les nuits sur les villes proches.
- Campings, points d'eau et hébergements le long de la trace ; météo à la demande.
- Un fichier GPX par journée, pour le compteur ou l'appli de navigation.
- Carnet : récit, photos, vidéos ; export en texte ou en JSON.
- Dépenses à plusieurs, avec qui doit combien à qui.
- Installable sur le téléphone et utilisable hors ligne (sauf le fond de carte).

Tes voyages sont enregistrés dans ce navigateur seulement (IndexedDB). Il n'y a ni cookie,
ni mesure d'audience : voir [Confidentialité](https://tomcavaliere.github.io/petit-developpement/confidentialite.html).

## Lancer en local

```bash
npm ci
npm run serve            # http://localhost:4173/petit-developpement/
npm test                 # tests unitaires
npx playwright install chromium && npm run test:e2e
npm run lint
npm run security:test
```

L'application est faite de fichiers statiques, **sans framework ni build** : n'importe quel
hébergeur statique convient. `scripts/serve.mjs` la sert sous `/petit-developpement/`, comme
GitHub Pages, pour que le service worker fonctionne avec les chemins de production.

## Carnet partagé (facultatif)

Un voyage peut être suivi en direct par des proches, avec commentaires et « bravos ». Il faut
alors ton propre projet Firebase : **[guide d'installation pas à pas](docs/carnet-partage.md)**.
Sans cette configuration, l'application n'utilise aucun serveur.

## Architecture

```mermaid
flowchart LR
  subgraph Navigateur
    UI["Rendu · js/features/"] --> CORE["Logique pure et testée<br/>js/core/"]
    UI --> IO["I/O · js/services/<br/>façade Db"]
    SW["Service worker"] -.-> UI
  end
  IO --> LOCAL[("Ton voyage<br/>IndexedDB")]
  IO --> DEMO[("Exemple<br/>mémoire")]
  IO --> FB[("Carnet partagé<br/>Firebase")]
```

- **Trois couches.** Le rendu ne touche jamais au stockage, la logique ne touche jamais au
  DOM. Le navigateur exécute exactement les modules de `js/core/` que les tests couvrent.
- **Une seule façade.** `Db.get/set/remove/on` a les mêmes chemins quel que soit le stockage
  (IndexedDB, mémoire ou Firebase). Firebase n'est chargé que pour un carnet partagé, ce que
  vérifient les tests E2E.
- **Sécurité.** CSP sans script inline, échappement systématique, aucune dépendance tierce au
  chargement (Leaflet, police et icônes sont dans le dépôt), règles Firebase vérifiées en CI.
- **Accessibilité.** Audit axe-core WCAG 2 A/AA sur chaque vue ; les nuits se déplacent aussi
  au clavier.

```
js/core/        logique pure : lecture GPX, découpage, journées, zip, dépenses…
js/services/    I/O : voyages locaux, façade Db, Firebase, file hors ligne
js/app/         mode, état partagé, composants communs, amorçage
js/features/    une fonctionnalité par fichier
js/demo/        voyage d'exemple
js/data/        réglages du carnet partagé, trace de l'accueil
tests/          unit/ (Vitest) · static/ (garde-fous) · e2e/ (Playwright et axe)
data/           trace du carnet partagé (facultatif)
firebase/       règles de sécurité
```

## Contribuer

Les signalements et les propositions sont bienvenus. Avant une pull request, lance `npm test`,
`npm run lint`, `npm run security:test` et `npm run test:e2e`. Toute logique va dans un module
de `js/core/` avec son test ; [`tests/README.md`](tests/README.md) explique comment faire et
[`DESIGN.md`](DESIGN.md) décrit l'interface. Les commits suivent
[Conventional Commits](https://www.conventionalcommits.org), en anglais.

## Licence et crédits

Code sous licence [MIT](LICENSE). Les éléments tiers gardent leur licence :

- [Leaflet](https://leafletjs.com) (BSD 2 clauses) ; icônes [Phosphor](https://phosphoricons.com)
  (MIT) ; police [National Park](https://github.com/benhoepner/National-Park) (SIL OFL 1.1,
  [`fonts/OFL.txt`](fonts/OFL.txt)) ;
- fonds de carte, villes, points d'eau et trace d'exemple : © contributeurs
  [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) ;
- campings : [OpenCampingMap](https://opencampingmap.org) ; météo : [Open-Meteo](https://open-meteo.com).
