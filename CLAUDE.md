# Petit développement : planifier et raconter un voyage à vélo depuis un GPX

PWA libre (MIT), sans compte : on importe une trace GPX, elle est découpée en journées, puis le
voyage devient carnet et suivi des dépenses. Tout reste dans le navigateur.
**L'application est générale** : aucun pays ni voyage particulier n'en est le thème. Le carnet
partagé (`#carnet`) est une option, désactivée tant que `js/data/trip-config.js` n'a pas de
configuration Firebase. Installation : `docs/carnet-partage.md`.
Produit : `PRODUCT.md`. Interface : `DESIGN.md` (à lire avant toute modification visuelle).

## Quatre modes (`js/app/mode.js`, `DemoCore.resolveMode`)

| `APP_MODE` | Accès | Stockage | Propriétaire |
|---|---|---|---|
| `home` | par défaut, `#accueil` | aucun | |
| `local` | voyage importé (`bt-open`) | IndexedDB `petit-developpement` | l'utilisateur, d'office |
| `demo` | `#demo` | arbre en mémoire, volatil | oui, bouton « Voir comme un proche » |
| `trip` | `#carnet` | Firebase | après connexion (admin) |

Globales : `HOME_MODE`, `LOCAL_MODE`, `DEMO_MODE`, `SHARED_MODE` (= `trip`). Changer de `#` recharge
la page. **Firebase n'est chargé qu'en `SHARED_MODE`** ; les E2E le vérifient.

**Deux façons de voyager** (`trip.plan.mode`) : `plan` (nuits `cuts` fixées d'avance, proposé jusqu'à
10 jours) et `road` (journées ajoutées après coup). `DaysCore.build` en tire une liste unique `days`,
que lisent la carte, la bande, les étapes, le carnet et les dépenses.
**Un GPX sans altitude est un cas normal** : `route.ele` vaut alors `null`, aucune vue ne doit en dépendre.

## Stack

- **Frontend** : HTML/CSS/JS vanilla, `index.html` (shell), `css/styles.css` (tokens dans `:root`), ~50 scripts dans `js/` rangés par couche. Zéro build, chargés par `<script>` dans l'ordre.
- **Auto-hébergés** : Leaflet 1.9.4 (`vendor/leaflet/`), police National Park (`fonts/`), icônes Phosphor (`js/app/icons.js`, `icon(nom)`). Aucun CDN hors Firebase.
- **Backend facultatif** : Firebase RTDB, configuré dans `js/data/trip-config.js`. Lecture publique sauf `expenses`, `activity`, `visitorProfiles`. Écriture : auth uniquement partout.
- **Deploy** : GitHub Pages → `https://tomcavaliere.github.io/petit-developpement/` (sous-chemin `/petit-developpement/`).
- **PWA** : service worker `sw.js` (cache `ev1-v55`), `manifest.json`, icônes PNG rendues depuis `icons/icon.svg`. `icons/favicon.svg` (sans les dents) sert à l'onglet du navigateur.
- **Tests** : Vitest (`npm test`, Node pur) et Playwright + axe-core (`npm run test:e2e`).
- **Lint/CI** : ESLint 9 flat config + GitHub Actions (`.github/workflows/ci.yml`) : job `test` et job `e2e` sur chaque push/PR.

## Structure du repo

```
index.html                  shell HTML (racine obligatoire : GitHub Pages)
sw.js                       service worker (racine obligatoire : scope)
confidentialite.html        page Confidentialité et mentions légales (sans JS)
PRODUCT.md, DESIGN.md       produit et système visuel ; .impeccable/ : brief et données du design
js/
  core/                     logique PURE, double export, testée (tests/unit/)
    gpx-core.js             lecture et écriture GPX, distances
    plan-core.js            itinéraire, découpage en journées, nuits, villes, bande
    days-core.js            liste des journées (prévues et roulées), totaux
    zip-core.js             archive ZIP sans dépendance
    utils.js                escaping, formatage, validation, dépenses, quota, safeFetch
    gps-core.js, stages-core.js, journal-core.js, comments-core.js, activity-core.js,
    campings-core.js, weather-core.js, visitor-auth-core.js, offline-core.js, events-core.js
    demo-core.js            arbre par chemin, snapshots, choix du mode
  services/                 I/O, jamais de DOM
    db.js                   façade Db.ready/get/set/remove/on
    memory-backend.js       pose window._fb* sur un arbre en mémoire (exemple et voyages locaux)
    trip-store.js           voyages dans IndexedDB
    firebase-init.js        Firebase, seulement en SHARED_MODE ; window.FB_READY
    offline.js              caches et file hors ligne du carnet partagé
  app/                      mode.js, state.js, icons.js, ui.js (ACTIONS, overlays, brouillons), init.js (dernier)
  features/                 home, trip (chargement, sélection, exports), map, ribbon (bande), plan,
                            stages, journal, photos, videos, comments, expenses, activity, campings,
                            weather, settings (onglet Voyage), admin, visitor-auth
  demo/                     voyage d'exemple Léman – Nice : demo-mode, demo-data, demo-photos, demo-route
  data/                     trip-config.js (carnet partagé), home-route.js
tests/                      unit/ · static/ · e2e/ · fixtures/ (voir tests/README.md)
firebase/                   règles RTDB et Storage versionnées (source de vérité)
data/                       route.gpx du carnet partagé (absent par défaut)
scripts/                    serve.mjs
docs/                       rgpd.md, media/ (captures), superpowers/ (specs et plans historiques)
```

Total : 404 tests Vitest (19 fichiers) + 35 tests E2E Playwright (4 fichiers).

## Architecture JS — séparation stricte des responsabilités

Le code des modules `js/` est organisé en trois couches. **Ne jamais les croiser.** Les sous-dossiers de `js/` les matérialisent (voir « Où placer un fichier »).

| Couche | Fonctions | Règle |
|---|---|---|
| **Rendu DOM** | `render*()` | Ne lit/écrit que le DOM. Ne touche pas Firebase. |
| **Métier / état** | mutations de `current`/`stages`/`journals`, calculs | Pas de DOM, pas d'I/O directe. |
| **I/O** | `Db.*`, `flushJournals()`, `flushState()`, listeners RTDB, `offlineQueue` | Ne manipule jamais le DOM directement. |

Les modules feature délèguent via des wrappers d'une ligne aux modules purs `*-core.js` :
```js
function escAttr(s){ return Utils.escAttr(s); }
```
La prod exécute donc exactement le code couvert par les tests.

**Où placer un fichier**

| Dossier | Contient | Règle |
|---|---|---|
| `js/core/` | logique pure (calcul, validation, normalisation, formatage) | Ni DOM ni I/O. Double export `window.XxxCore` + `module.exports`. Test obligatoire dans `tests/unit/<module>.test.js`. |
| `js/services/` | I/O : Firebase, façade `Db`, file hors-ligne | Jamais de DOM. |
| `js/app/` | état partagé, helpers UI communs, amorçage | `init.js` reste le dernier script chargé. |
| `js/features/` | une fonctionnalité par fichier (`render*`, handlers, orchestration) | Délègue sa logique à `core/` et ses écritures à `services/`. |
| `js/demo/` | le voyage d'exemple | Les autres modes doivent fonctionner comme si ce dossier n'était pas là. |
| `js/data/` | données statiques volumineuses ou générées | Pas de logique ; ignoré par ESLint. |

Les scripts sont des `<script defer>` classiques : **l'ordre des balises dans `index.html` est l'ordre d'exécution**, indépendant des dossiers. Les itinéraires (`demo-route`, `home-route`) sont chargés à la demande par `loadScript`. Un nouveau fichier s'ajoute à `index.html` **et** à `PRECACHE` dans `sw.js` (`tests/static/sw-precache.test.js` le vérifie).

**Accès RTDB : toujours via `Db` (`js/services/db.js`)** — `Db.get(path)`, `Db.set(path, v)`, `Db.remove(path)`, `Db.on(path, cb, errCb)`, `Db.ready()`. Ne jamais écrire `window._fbSet(window._fbRef(window._fbDb, …))` à la main : la façade est la même pour Firebase, l'exemple et les voyages locaux, et rejette proprement sans backend. Storage et Auth passent encore directement par `window._fbStorage*` / `window._fbAuth`.

**Globales partagées** : les scripts ne sont pas des modules. `eslint.config.js` scanne `js/**/*.js` à chaque lint (fonctions et `var` de premier niveau, `window.Xxx =`) et `no-undef` est actif : une nouvelle fonction est reconnue d'office, une faute de frappe casse le lint.

## Modules purs (testés)

Tous les modules `*-core.js` sont purs : pas de DOM, pas d'I/O. Les plus récents (`gpx`, `plan`, `days`, `zip`) sont documentés en JSDoc dans le fichier. Ils exposent une API globale via `window.XxxCore` et, côté tests Node, via `module.exports` (double export).

### `js/core/gps-core.js` → `window.GPSCore`

| Fonction | Rôle |
|---|---|
| `snapToRoute(lat, lon, routePts, cumKm)` | Point le plus proche du tracé → `{idx, kmTotal, lat, lon}` |
| `routePointsAhead(fromIdx, distKm, routePts, cumKm)` | Points du tracé dans les N km devant (pour requêtes Overpass) |
| `ptsBbox(pts, margin)` | Bounding box `{s,n,w,e}` avec marge (pour requêtes Overpass) |
| `campingDist(fromIdx, campLat, campLon, routePts, cumKm)` | Distance POI : `{trace, detour}` en km |

`trace` = km sur le tracé (clampé à 0 si POI derrière), `detour` = vol d'oiseau snap→POI.

### `js/core/utils.js` → `window.Utils`

| Fonction/constante | Rôle |
|---|---|
| `escAttr(s)` / `escHtml(s)` | Escaping HTML — critique sécurité (utilisé dans les `onclick`) |
| `formatTime(ts)` | Timestamp → `"12 avr. à 14:30"` (locale fr-FR) |
| `summarizeExpenses(expenses, persons)` | Agrégation `{total, days, perDay, byCat, byDate, byPerson, settlements}` (`settlements` : qui doit combien à qui) |
| `validateComment(c)` | `{ok, error?}` — name ≤ 30 car., text ≤ 500 car. |
| `validateExpense(e, persons)` | `{ok, error?}` — amount, cat (liste fermée), date ISO, desc ≤ 100 |
| `validateJournal(text)` | `{ok, error?}` — vide autorisé, max 5000 car. |
| `localISODate(d?)` | Date calendaire **locale** `YYYY-MM-DD` (ne jamais utiliser `toISOString().slice(0,10)` : c'est la date UTC) |
| `computeQuotaBytes(photosTree)` | Estime taille des anciennes photos base64 RTDB → `{count, bytes}` (les meta Storage ne pèsent pas) |
| `countPhotos(photosTree)` | Nombre de photos tous formats (meta Storage + base64) |
| `formatBytes(bytes)` | `bytes → "1.2 MB"` |
| `quotaLevel(bytes, quota)` | `'ok' / 'warn' / 'high' / 'block'` (seuils 70/85/90 %) |
| `safeFetch(url, opts, cfg)` | fetch durci : timeout AbortController + retries backoff expo |
| `computeKmDay(kmTotal, stages, todayISO)` | Km du jour = kmTotal − kmTotal de l'étape précédente |
| `isOfflineable(path)` | `true` si le path peut passer par la queue offline (`current`, `stages/`, `journals/`) |
| `actionLabel(path)` | Label humain pour un path Firebase (pour toasts, queue) |
| `filterVisibleJournalDates(stages, isAdmin)` | Dates visibles dans le carnet (admin : tout sauf deleted ; visiteur : published=true) |
| `EXPENSE_CATEGORIES` | Liste fermée des catégories |
| `LIMITS` | Constantes de taille partagées client/Firebase |

**`safeFetch` est le seul wrapper fetch autorisé** — toujours l'utiliser pour les appels réseau dans `index.html`. Ne jamais appeler `fetch()` directement.

### `js/core/campings-core.js` → `window.CampingsCore`

Filtres POI Overpass : tri par distance, dedup par coord, bornage à une fenêtre km. Aucun fetch.

### `js/core/weather-core.js` → `window.WeatherCore`

Parse la réponse open-meteo en `{tempMax, tempMin, precip, wind, iconKey}`. Tolérant aux champs manquants.

### `js/core/offline-core.js` → `window.OfflineCore`

Logique de file offline : `shouldQueue(path)`, `mergeQueue(existing, newItem)`, filtrage par type. Pas d'accès `localStorage` (celui-ci vit dans `offline.js`).

### `js/core/events-core.js` → `window.Events`

Mini event-bus : `Events.on(name, fn)`, `Events.off(name, fn)`, `Events.emit(name, payload)`. Utilisé pour propager `state:stages-changed`, `state:journal-changed`, etc.

### `js/core/journal-core.js` → `window.JournalCore`

| Fonction | Rôle |
|---|---|
| `countBravos(bravosData)` | Nombre de bravos pour une date (`Object.keys(data\|\|{}).length`) |
| `hasVoted(bravosData, visitorId)` | `true` si l'identifiant visiteur figure dans les bravos |
| `buildKmInfoLabel(stage)` | `"42 km, 300 m de montée"` ou `""` si `kmDay` falsy ; `elevGain` clampé à 0 |
| `formatJournalDateLabel(dateISO, locale?)` | `"2026-04-20"` → `"lundi 20 avril"` (fr-FR par défaut, convention `T12:00:00`) |
| `mergeRemoteWithDrafts(remote, drafts, local)` | Snapshot `journals/` fusionné avec les brouillons admin en attente (le brouillon gagne toujours) |

### `js/core/stages-core.js` → `window.StagesCore`

| Fonction | Rôle |
|---|---|
| `formatStageDateLabel(dateISO)` | `"2026-04-20"` → `"lun. 20 avr."` (fr-FR, convention `T12:00:00`) |
| `computeRecapTotals(kmDone, kmLeft, nbDays, totalKm)` | `{pct, avgKmPerDay}` — pct clampé 0–100, division par zéro protégée |
| `isValidStageDate(dateISO)` / `checkNewStageDate(dateISO, stages, nowTs)` | Date d'une journée ajoutée (locale, pas de futur, pas de doublon) |
| `kmBefore(stages, dateISO)` | Kilomètre atteint avant une date |
| `collectStageStoragePaths(dateISO, photosTree, videosTree)` | Paths Storage à supprimer avec une étape |
| `dayCount(stages, tracks)` | Compteur « J » : nb d'étapes, sinon nb de jours avec tracé GPX (visiteur avant chargement de `/stages`) |

### `js/core/visitor-auth-core.js` → `window.VisitorAuthCore`

| Fonction | Rôle |
|---|---|
| `normalizeHash(v)` | `trim().toLowerCase()` + regex `/^[a-f0-9]{64}$/` ; sinon `''` |
| `extractPasswordHash(cfg)` | string → `normalizeHash(cfg)` ; objet → `normalizeHash(cfg.passwordHash)` ; autre → `''` |
| `validatePasswordChange(password, confirm, opts)` | `{ok:true}` ou `{ok:false, error}` — vérifie min/max/match dans cet ordre |

### `js/core/activity-core.js` → `window.ActivityCore`

`normalizeEntry`, `shouldIgnoreEntry` (connexions admin et des cyclistes `riders`, sans accents ni casse), `prepareEntries(tree, riders)`, `summarize(entries)`, `lastDaysSeries(entries, n, toDayISO, nowTs?)` (fonction de jour injectée : `Utils.localISODate`), `topUsers(entries, max)`, `typeLabel`. `VALID_TYPES` doit rester aligné avec `firebase/database.rules.json`.

### `js/core/comments-core.js` → `window.CommentsCore`

`normalizeAdminReplyAuthorName(value, riders)` (displayName/email → un des cyclistes ou un nom lisible) et `normalizeCommentReply(raw, riders)`.

## Points non-évidents — ne jamais casser

- **Photos** : fichiers sur Firebase Storage, meta `{url, path, ts}` dans RTDB (les anciennes entrées base64 restent valides — voir la règle `photos`). Lazy load via `IntersectionObserver`. Listeners RTDB désabonnés à chaque `renderJournal()` pour éviter les fuites mémoire.
- **Journal** : sauvegarde RTDB **immédiate** à chaque saisie (une écriture en vol par date, la dernière valeur enchaîne) ; les brouillons en attente priment sur le temps réel (`mergeRemoteWithDrafts`). Cache localStorage en debounce 500 ms (`scheduleLocalCacheSave`). `flushState()` (sauvegarde locale + `flushJournals()`) sur `beforeunload` ET `visibilitychange:hidden` (iOS Safari ne déclenche pas `beforeunload`).
- **Brouillons de saisie** : tout re-rendu `innerHTML` d'une zone contenant des `<textarea>` (carnet, commentaires) doit passer par `captureTextareaDrafts` / `restoreTextareaDrafts` (`ui.js`), sinon le texte en cours est effacé (arrivée lazy des commentaires, callback d'auth au démarrage). Vider le champ **avant** le re-rendu après un envoi.
- **Publication journal** : champ `published: boolean` dans `stages[date]`. Absence du champ = brouillon, invisible pour les visiteurs. `renderJournal()` filtre via `filterVisibleJournalDates(stages, isAdmin)`.
- **Voyages locaux** : `saveTrip()` écrit `trip` dans l'arbre ; `trip-store.js` enregistre l'ensemble après 250 ms et sur `flush()`. Il n'existe aucune copie ailleurs : ne jamais changer le schéma IndexedDB sans migration.
- **`is-owner`** sur `body` (posé par `setAdminUI`) : montre les commandes d'écriture. `hasReaders()` est faux en local : ni publication, ni bravos, ni commentaires. `canEditPlan()` est faux dans le carnet partagé.
- **Encres** : `inkClass(d)` / `inkHex(d)` donnent la couleur d'une journée ; ne jamais en choisir une à la main.
- **Boot visiteur (carnet partagé)** : charge `/current` et `/tracks`. `/stages` chargé à l'ouverture de l'onglet Carnet (d'où `StagesCore.dayCount`). Photos, commentaires, bravos et journal chargés lazy par date via `IntersectionObserver` (`loadStageContent`) : les squelettes restent sur les entrées hors écran.
- **Hors-ligne** : state dans `localStorage` + `offlineQueue`. `tryWrite` met en file commentaires, likes/réponses, dépenses ; le journal passe par `queueWrite`. Position (`updatePosition`), étapes et GPX écrivent directement (file mémoire du SDK seulement). Photos/vidéos indisponibles hors-ligne.
- **Service worker** : chemins PRECACHE **relatifs** (`'./js/…'`) — le site est sous `/petit-developpement/`, un chemin absolu vise la racine du domaine (404) et `cache.addAll` échoue : le SW ne s'installerait pas (gardé par `tests/static/sw-precache.test.js`). App shell (HTML, JS) → network-first ; CSS, images, vendor → cache-first. Firebase / open-meteo / Overpass → jamais mis en cache. **Bumper `CACHE`** à chaque changement d'asset précaché ; tout script ajouté à `index.html` doit être ajouté à `PRECACHE`.
- **Admin** : déconnexion auto après 3 min d'inactivité (carnet partagé seulement).

## Barre des journées et nouveautés (`js/features/journal-nav.js`)

- La barre collée en haut du carnet saute à une journée (`goJournalDay`, qui affiche au besoin les journées masquées). Les journées à venir (`!d.ridden`) y sont pâlies et inactives. Carnet ouvert, un clic sur un segment de la bande y mène aussi.
- « Nouveau » : lecteurs seulement (`!isAdmin && hasReaders()`). Une journée est vue après 2 s à l'écran. À la première visite, rien n'est nouveau. `ev1-journal-seen` n'est écrit que pour le carnet partagé (l'exemple reste en mémoire).

## Bandeau redimensionnable (`js/features/splitter.js`)

Grand écran : `--panel` (colonne de gauche) suit la poignée ; la part choisie est gardée dans `bt-panel`, bornée par `Utils.clampPanel`.

## Carnet partagé (facultatif)

- `ARCHIVED = SHARED_MODE && TRIP_CONFIG.archived` (`state.js`) ; `visitorWritesDisabled()` = archivé et non admin.
- En cours de voyage (`archived:false`) : prénom et mot de passe, commentaires et bravos ouverts, connexions suivies.
- Archivé : pas de formulaire de commentaire/réponse, bravos en compteur seul, aucun tracking d'`activity` (admin compris) ni de `visitorProfiles`. Gate : mot de passe seul, sans prénom. Note « Voyage terminé » en tête du carnet. L'admin garde tous ses droits (modération).
- `firebase/database.rules.json` : écriture anonyme limitée aux commentaires, réponses, bravos, profils et activité (`tests/static/security-check.js`). Tout compte connecté est propriétaire : les inscriptions Firebase doivent être fermées. ⚠️ Les règles se publient **à la main** dans la console.
- Aucun mot de passe visiteur par défaut.
- Le gate visiteur (mot de passe partagé, hash SHA-256 lisible dans `/visitorAuth`) est **cosmétique** : les données sont en lecture publique via l'API RTDB. Assumé pour un carnet familial.

## Isolation des modes

- `MemoryBackend.install()` pose des `window._fb*` en mémoire : les appelants (`Db`, photos, auth) sont inchangés. En `local`, `persist` / `saveFile` écrivent dans IndexedDB ; en `demo`, recharger réinitialise tout.
- Hors `SHARED_MODE`, ne jamais lire ni écrire les caches `ev1-*`, `offlineQueue`, `ev1_visitor_id` ni la session visiteur (`isVisitorAuthenticated()` retourne `true`, `peekVisitorId()` un identifiant constant). Guards dans `offline.js`, `state.js`, `journal.js`, `visitor-auth.js`. Ne pas les retirer : l'exemple pourrait sinon déverrouiller le carnet partagé ou corrompre sa file hors ligne.
- Photos et vidéos hors Firebase : URL `blob:` (d'où la directive CSP `media-src blob:`).
- `js/app/mode.js` et `js/core/demo-core.js` sont chargés **sans defer** (la CSP interdit l'inline).

## RGPD — ne jamais casser

Registre des traitements : `docs/rgpd.md`. Page publique : `confidentialite.html`.

- **Aucune donnée personnelle dans un nœud en lecture publique** (email, auteur, `updatedBy`…) : `tests/static/security-check.js` échoue sur toute clé `mail`/`updatedBy` sous un nœud `.read: true`.
- **Identifiant visiteur** : `getVisitorId()` (crée `ev1_visitor_id`) uniquement dans une action d'écriture (bravo, like, réponse) ; tout rendu passe par `peekVisitorId()`. Retiré au démarrage en archive (`purgeArchivedVisitorId`, `purgeArchivedVisitorName`).
- **Tiers** : hors tuiles de carte, aucun appel sans geste de l'utilisateur (météo, campings, eau et villes ont chacun leur bouton).
- **Tout nouveau tiers, nouvelle donnée ou nouvelle clé `localStorage`** → mettre à jour `confidentialite.html` et `docs/rgpd.md`.
- **Tracé** : `data/route.gpx` est public ; aucune trace réelle non masquée (domicile) ne doit entrer dans le dépôt.

## Firebase RTDB — règles d'accès

| Nœud | Lecture | Écriture |
|---|---|---|
| `current` | publique | auth + validate structure `lat/lon/kmTotal/date/ts` |
| `stages/$date` | publique | auth + validate `lat/lon/kmTotal` |
| `journals/$date` | publique | auth + validate string ≤ 5000 |
| `photos/$date/$id` | publique | auth + validate meta `{url, path, ts}` (ou legacy string base64 < 500 000 chars) |
| `videos/$date/$id` | publique | auth + validate URL Firebase Storage ≤ 500 chars |
| `tracks/$date` | publique | auth + validate `coords/kmDay/ts` |
| `comments/$date/$id` | publique | visiteurs (création) — validation name/text, étape existante |
| `bravos/$date/$visitorId` | publique | visiteurs (création) — validate `true` |
| `commentLikes/$date/$id` | publique | auth |
| `commentReplies/$date/$id` | publique | visiteurs (création), auth (modification) — réponse `{text, ts, authorName?, likes?, replies?}` |
| `visitorAuth` | publique | auth + validate hash SHA-256 + `updatedAt` |
| `visitorProfiles/$visitorId` | auth uniquement | visiteurs — `{name, ts}` |
| `activity/$id` | auth uniquement | visiteurs (création) — `{type, name, ts}`, type ∈ `ACTIVITY_VALID_TYPES` |
| `expenses` | auth uniquement | auth uniquement |

Quota gratuit : **1 Go**. Surveillé via `computeQuotaBytes` + `quotaLevel` dans `utils.js`.
`firebase/database.rules.json` est la **source de vérité** — toujours le mettre à jour avant de déployer de nouvelles règles sur la console Firebase. Les vidéos sont hébergées sur Firebase Storage (règles dans `firebase/storage.rules`, taille max 200 MB).

## Tests

```bash
npm ci                          # une seule fois
npm test                        # Vitest, run unique (CI, avant tout commit)
npm run test:watch              # mode TDD
npx playwright install chromium # une seule fois
npm run test:e2e                # Playwright (lance scripts/serve.mjs)
npm run lint
npm run security:test
npm run serve                   # http://localhost:4173/petit-developpement/#demo
```

**Règles absolues :**
- Lancer les tests avant de considérer une tâche terminée. Ne pas laisser un test cassé.
- Toute modification de `gps-core.js` ou `utils.js` → test ajouté ou mis à jour dans le fichier correspondant.
- Toute nouvelle fonction pure (calcul, validation, formatage) → test obligatoire.
- Code DOM-only → test non requis.
- **Zéro appel réseau réel dans les tests** : mocker Firebase RTDB et toute API tierce. Les tests doivent tourner hors-ligne. En E2E : aucun Firebase réel (`shared.e2e.js` sert une base en mémoire) ; tuiles OSM, open-meteo et Overpass interceptés (`page.route`).
- Parcours démo modifié ou nouvelle vue → test E2E, et la vue doit passer l'audit axe (`tests/e2e/a11y.e2e.js`).
- Dates : tests construits en heure locale (`new Date(2026, 4, 20, 12)`), jamais `Date.UTC` pour un « aujourd'hui » ; la suite doit passer quel que soit `TZ`.

Si le tracé GPX change significativement, régénérer `tests/fixtures/route-sample.js` avec le script Python documenté dans `tests/README.md`.

## Docs / specs / plans

```
docs/superpowers/specs/   — design technique détaillé de chaque feature
docs/superpowers/plans/   — plans d'implémentation step-by-step (checkbox) pour agents
```

Avant d'implémenter une feature documentée ici : **lire le spec en entier** avant d'écrire la moindre ligne de code.

## Qualité du code

**Typage**
- JSDoc (`@param`, `@returns`) sur toute fonction dont le type n'est pas évident.
- Type guard (`typeof`, `Array.isArray`, `instanceof`) avant usage d'une valeur de type inconnu.

**Erreurs**
- Toute fonction `async` / tout `.then()` → `try/catch` ou `.catch()` avec `console.error('[contexte]', err)`.
- Pas de `catch {}` vide. Pas d'`alert()` : `showToast(msg, 'warn'|'error')`.

**Accessibilité** (vérifiée par axe en CI)
- Bouton sans texte visible → `aria-label`. Image → `alt`. Overlay → `role="dialog"` + `aria-modal` + nom ; Échap le ferme (`_ESCAPE_OVERLAYS` dans `ui.js`).
- Élément cliquable non-`<button>` → `role="button" tabindex="0"` + `data-action` : la délégation gère Entrée/Espace.
- Texte en `--ink`, `--ink2` ou `--danger` seulement : les encres de journée sont des fonds. Pas d'emoji : `icon(nom)`. Ne pas rebloquer le zoom dans le viewport.
- Marqueurs Leaflet : toujours une option `title`.

## Données de référence

**Catégories dépenses** (liste fermée — `EXPENSE_CATEGORIES` dans utils.js) :
`Hébergement` · `Nourriture` · `Transport` · `Équipement` · `Loisirs` · `Autre`

**Limites** (`LIMITS` dans utils.js) :

| Champ | Max |
|---|---|
| Nom commentaire | 30 car. |
| Texte commentaire | 500 car. |
| Description dépense | 100 car. |
| Montant dépense | < 10 000 € |
| Texte journal | 5 000 car. |

## Conventions Git

**Commits atomiques** : un commit = une seule modification logique. Jamais de mélange feature/fix/refacto.

**Conventional Commits (en anglais)** :
- `feat:` nouvelle fonctionnalité
- `fix:` correction de bug
- `refactor:` réécriture sans changement de comportement
- `chore:` maintenance (deps, config)
- `docs:` documentation uniquement

**Avant chaque commit** : vérifier l'absence de `console.log()` de debug et de blocs commentés inutiles dans le diff stagé. Ne jamais utiliser `--no-verify` sans demande explicite.

## Faiblesses connues (backlog)

- Carnet partagé : photos et vidéos indisponibles hors-ligne ; position/étapes non persistées dans `offlineQueue` (file mémoire du SDK uniquement).
- Quota RTDB legacy (`computeQuotaBytes`, blocage upload à 90 %) : à retirer, aucune installation neuve n'a de photos base64.
- Gate visiteur cosmétique (lecture RTDB publique).
