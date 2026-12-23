# Tests

Deux niveaux, tous deux hors réseau applicatif :

| Niveau | Outil | Commande | Cible |
|---|---|---|---|
| Unitaire | [Vitest](https://vitest.dev), Node pur (ni jsdom ni bundler) | `npm test` / `npm run test:watch` | `unit/` : modules purs de `js/core/` et façade `js/services/db.js` ; `static/` : garde-fous sur les fichiers livrés |
| E2E | [Playwright](https://playwright.dev) (Chromium, viewport Pixel 7) + [axe-core](https://github.com/dequelabs/axe-core) | `npm run test:e2e` | parcours dans un vrai navigateur (accueil, import, exemple, carnet partagé), accessibilité |

Plus `npm run security:test` (`static/security-check.js`) : règles Firebase (aucune
écriture anonyme), CSP, motifs JS interdits (`eval`, `document.write`, `fetch()` direct).

## Principe : la prod exécute le code testé

Les scripts de `js/` ne sont pas des modules ES : ils sont chargés par `<script>` dans
`index.html`. Toute logique non triviale (calcul, validation, normalisation, formatage)
vit dans un module pur de `js/core/` à **double export** :

```js
(function(){
  function maFonction(x){ /* … */ }
  var api = { maFonction: maFonction };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; // tests
  if (typeof window !== 'undefined') window.MonCore = api;                  // navigateur
})();
```

Les modules DOM/I/O n'y délèguent que par des wrappers d'une ligne
(`function escAttr(s){ return Utils.escAttr(s); }`) : aucune copie de logique.

## Fichiers Vitest (404 tests)

| Fichier | Tests | Couvre |
|---|---|---|
| `unit/utils.test.js` | 158 | escaping (sécurité), dates locales, validations, dépenses et remboursements, quota, `safeFetch` (retries/timeout), filtres carnet |
| `unit/gps-core.test.js` | 38 | snap au tracé, points devant, bbox, distance POI, parsing GPX, recalcul des km |
| `unit/plan-core.test.js` | 28 | itinéraire avec ou sans altitude, découpage, nuits, villes, bande |
| `unit/demo-core.test.js` | 24 | arbre en mémoire, snapshots, choix du mode |
| `unit/journal-core.test.js` | 22 | bravos, libellés, fusion brouillons / temps réel |
| `unit/stages-core.test.js` | 18 | libellés, totaux, date d'une journée, paths Storage, compteur de jours |
| `unit/activity-core.test.js` | 15 | normalisation, filtre des cyclistes, séries 7 jours, classement |
| `unit/visitor-auth-core.test.js` | 14 | hash, config, changement de mot de passe |
| `unit/gpx-core.test.js` | 13 | lecture (traces, itinéraires, coupures, repères), écriture |
| `unit/offline-core.test.js` | 11 | file hors-ligne bornée, index des caches |
| `unit/events-core.test.js` | 10 | bus d'événements |
| `unit/db.test.js` | 9 | façade RTDB avec `window._fb*` simulés, Firebase absent → rejet propre |
| `unit/campings-core.test.js` | 8 | mapping des POI, proximité du tracé |
| `unit/days-core.test.js` | 8 | journées prévues et roulées, totaux, titres |
| `unit/comments-core.test.js` | 7 | nom d'auteur, normalisation des réponses |
| `unit/weather-core.test.js` | 6 | parsing open-meteo |
| `unit/zip-core.test.js` | 3 | CRC et archive |
| `static/sw-precache.test.js` | 6 | `PRECACHE` couvre les assets et pages liées d'`index.html`, chemins relatifs, fichiers existants |
| `static/index-html.test.js` | 5 | viewport zoomable, manifest et dimensions des icônes |

Les tests de dates construisent leurs horloges en heure **locale**
(`new Date(2026, 4, 20, 12)`) : la suite passe quel que soit `TZ`
(vérifié avec `TZ` = America/Los_Angeles, UTC, Europe/Paris, Pacific/Auckland,
Pacific/Kiritimati).

## E2E (35 tests)

`playwright.config.js` démarre `scripts/serve.mjs`, qui sert le dépôt sous
`/petit-developpement/` comme GitHub Pages : le service worker tourne avec les chemins de prod.
Aucun service réel n'est contacté : tuiles, météo, Overpass et Firebase sont interceptés.

- `e2e/planner.e2e.js` : import d'un GPX plat sans altitude, découpage, nuit déplacée aux
  boutons, au clavier et à la souris, export ZIP, long voyage sans plan, persistance, fichier
  illisible, aucune requête vers Firebase.
- `e2e/demo.e2e.js` : voyage d'exemple, vue des proches, commentaire, bravo, publication,
  activité, barre des journées et nouveautés, rendu archivé, service worker et rechargement **hors ligne**.
- `e2e/shared.e2e.js` : carnet partagé avec une base en mémoire servie à la place de Firebase,
  côté proche (lecture seule, brouillons invisibles), côté auteur, et carnet non configuré.
- `e2e/a11y.e2e.js` : audit axe WCAG 2 A/AA de toutes les vues, des fenêtres et de
  `confidentialite.html`, photo ouverte au clavier, Échap.

Première exécution locale : `npx playwright install chromium`.

## Ce qui n'est pas testé automatiquement

| Zone | Raison |
|---|---|
| Firebase réel, login admin, position GPS | Nécessite le backend de prod ; `shared.e2e.js` exerce les mêmes chemins de code via `MemoryBackend` |
| Règles Firebase à l'exécution | Seule leur forme est vérifiée (`security-check.js`) ; à valider dans le Rules Playground avant publication |
| Upload réel photo/vidéo, compression canvas | API navigateur + Storage ; la démo simule l'upload |

## Ajouter un test

1. Logique pure → dans le module concerné de `js/core/` (ou un nouveau, sur le patron
   ci-dessus : à ajouter aussi dans `index.html` et dans `PRECACHE` de `sw.js` ; ESLint le
   reconnaît par son dossier), puis test dans `unit/<module>.test.js`.
2. Logique mêlée au DOM ou à Firebase → extraire la partie pure, garder un wrapper.
3. Nouveau parcours ou nouvelle vue → test dans `e2e/`, qui doit passer l'audit axe.
4. `npm run test:watch` pendant le développement.

## Fixture du tracé

`fixtures/route-sample.js` : 50 points du tracé de l'exemple (`js/demo/demo-route.js`), avec
`CUM_KM` recalculé à la haversine : on teste la logique, pas le tracé.

