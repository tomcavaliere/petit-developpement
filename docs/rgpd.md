# RGPD — registre des traitements

Responsable du traitement : Tom Cavaliere (personne physique, site personnel non
commercial), tomcavaliere66@gmail.com. Information des personnes :
[`confidentialite.html`](../confidentialite.html), liée depuis l'accueil, le
mot de passe du carnet partagé, l'attribution de la carte et le bandeau de chaque page.

Ce document est la source de vérité interne ; la page publique doit rester alignée
avec lui.

## Voyages importés (mode local)

Aucun traitement par l'éditeur : itinéraire, carnet, photos et dépenses restent dans
l'IndexedDB `petit-developpement` du navigateur (`js/services/trip-store.js`). Firebase n'est ni
chargé ni contacté. Seules sorties réseau : les tuiles de carte (OpenStreetMap) et, sur
action de l'utilisateur, Overpass API, OpenCampingMap et Open-Meteo.

## Instance publique

| Traitement | Personnes | Données | Base légale | Destinataires | Conservation |
|---|---|---|---|---|---|
| Consultation du site | Tout visiteur | Adresse IP, navigateur | Intérêt légitime | GitHub (hébergement), OpenStreetMap (tuiles) | Selon chaque prestataire |

Exemple (`#demo`) : aucune donnée envoyée à un serveur (arbre en mémoire). Seuls `ev1-demo` et
les délais anti-spam (`ev1-*-last-*`) sont écrits dans le `localStorage`.

**Sous-traitants et transferts** : GitHub, Inc. (États-Unis, DPF), OpenStreetMap Foundation
(Royaume-Uni, adéquation). Appelés seulement à la demande de l'utilisateur : Open-Meteo,
Overpass API, OpenCampingMap.

**Stockage local** : aucun cookie, aucune mesure d'audience. `bt-panel` garde la largeur choisie
pour le bandeau (tous les modes). La base IndexedDB et les clés
`localStorage` sont listées dans `confidentialite.html` ; toutes sont strictement nécessaires
(exemptées de consentement, délibération CNIL n° 2020-091).

## Carnet partagé (désactivé sur l'instance publique)

Qui l'active (voir [`carnet-partage.md`](carnet-partage.md)) devient responsable des
traitements suivants et doit les décrire dans sa page de confidentialité.

| Traitement | Personnes | Données | Destinataires |
|---|---|---|---|
| Commentaires et réponses | Proches | Nom saisi, texte, date | Public (lecture RTDB ouverte), Firebase |
| Bravos, likes | Proches | Identifiant aléatoire | Public, Firebase |
| Journal de connexions et profils | Proches, auteurs | Prénom (email pour l'auteur), date | Auteurs, Firebase |
| Contenus du voyage | Auteurs, personnes photographiées | Positions, traces, récits, photos, vidéos | Public, Firebase |
| Dépenses | Auteurs | Montant, catégorie, payeur | Auteurs, Firebase |

Clés `localStorage` propres au carnet : `ev1-visitor-auth`, `ev1-visitor-name`,
`ev1_visitor_id`, `ev1-journal-seen` (journées déjà lues, reste sur l'appareil), `ev1-current-cache`, `ev1-stages-cache`, `ev1-journals-cache`, `ev1-cmts-*`,
`ev1-expenses-cache`, `offlineQueue`.

## Règles pour les évolutions

- Aucun email ni identifiant nominatif dans un nœud RTDB en lecture publique
  (vérifié par `npm run security:test`).
- Tout nouveau tiers contacté, toute nouvelle donnée ou nouvelle clé `localStorage` :
  mettre à jour `confidentialite.html` et ce registre.
- Un identifiant sur l'appareil n'est posé qu'au moment où l'utilisateur agit
  (`getVisitorId()` pour écrire, `peekVisitorId()` pour afficher).
