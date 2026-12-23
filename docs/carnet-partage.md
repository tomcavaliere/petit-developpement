# Installer un carnet partagé (Firebase)

Par défaut, Petit développement fonctionne sans serveur : chaque voyage reste dans le
navigateur. Ce guide ajoute, **en option**, un carnet que tes proches suivent en direct à
l'adresse `#carnet`, avec commentaires et « bravos ». Compte une demi-heure.

## Avant de commencer : ce qu'il faut savoir

- **Tout ce que tu publies est lisible publiquement** (positions, récits, photos,
  commentaires). Le mot de passe du carnet n'est qu'une porte d'entrée : il n'empêche pas de
  lire la base de données directement. Les dépenses, elles, restent réservées à ton compte.
- **Coût.** La base de données et la connexion tiennent dans l'offre gratuite. Le stockage des
  photos et des vidéos (Cloud Storage) demande l'offre **Blaze**, à l'usage, avec une carte
  bancaire. Elle comprend un quota sans frais, variable selon la région du bucket : vérifie les
  [tarifs](https://firebase.google.com/pricing) et crée une alerte de budget. Sans Storage, le
  carnet fonctionne, sans photos ni vidéos.
- **Un seul auteur.** Les règles fournies donnent tous les droits à **n'importe quel compte
  connecté**. L'étape 3 (bloquer les inscriptions) est donc obligatoire.

Il te faut : un fork de ce dépôt, un compte Google et la trace GPX du voyage.

## 1. Créer le projet

1. Ouvre la [console Firebase](https://console.firebase.google.com) et crée un projet
   (Google Analytics est inutile).
2. Dans **Paramètres du projet → Général → Vos applications**, ajoute une application **Web**.
   La console affiche un objet `firebaseConfig` : garde-le pour l'étape 5.

## 2. Activer les services

- **Realtime Database** → Créer une base, en mode verrouillé. Choisis la région la plus proche
  (en Europe, `europe-west1`). La console affiche l'URL de la base (`databaseURL`).
- **Authentication** → Commencer → fournisseur **Adresse e-mail/Mot de passe**.
- **Storage** → Commencer (facultatif, offre Blaze), en mode verrouillé.

## 3. Créer ton compte, puis fermer les inscriptions

1. **Authentication → Users → Ajouter un utilisateur** : ton e-mail et un mot de passe solide,
   propre à ce carnet.
2. **Authentication → Settings → User actions** : **décoche « Enable create (sign-up) »** et
   enregistre.
3. Vérifie (remplace `TA_CLE` par l'`apiKey` de `firebaseConfig`) :

   ```bash
   curl -s -X POST "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=TA_CLE" \
     -H 'Content-Type: application/json' \
     -d '{"email":"essai@example.com","password":"essai-essai-123","returnSecureToken":true}'
   ```

   La réponse doit contenir `ADMIN_ONLY_OPERATION`. Si elle contient un `idToken`, les
   inscriptions sont ouvertes : supprime le compte d'essai et reviens au point 2.

## 4. Publier les règles de sécurité

Les règles ne se déploient pas toutes seules avec le site.

- **Realtime Database → Règles** : colle le contenu de
  [`firebase/database.rules.json`](../firebase/database.rules.json), puis **Publier**.
- **Storage → Règles** : colle le contenu de
  [`firebase/storage.rules`](../firebase/storage.rules), puis **Publier**.

Ces règles laissent les visiteurs lire le carnet, commenter et mettre des « bravos ». Tout le
reste demande ton compte.

## 5. Régler l'application

Dans [`js/data/trip-config.js`](../js/data/trip-config.js) :

```js
window.TRIP_CONFIG={
  name:'Brest – Menton',
  gateTitle:'Le carnet de Alex et Zoé',
  gateText:'Réservé aux proches.',
  riders:['Alex','Zoé'],          // prénoms, pour les réponses et les dépenses
  route:'data/route.gpx',
  archived:false,
  firebase:{
    apiKey:'…',
    authDomain:'mon-projet.firebaseapp.com',
    databaseURL:'https://mon-projet-default-rtdb.europe-west1.firebasedatabase.app',
    projectId:'mon-projet',
    storageBucket:'mon-projet.firebasestorage.app',
    messagingSenderId:'…',
    appId:'…'
  }
};
```

`databaseURL` est indispensable : ajoute-le s'il manque dans l'objet fourni par la console.
L'`apiKey` d'une application web Firebase n'est pas un secret : ce sont les règles de
l'étape 4 qui protègent les données. Ne commite en revanche **jamais** une clé de compte de
service (`serviceAccountKey.json`).

## 6. Ajouter la trace

Dépose ton fichier sous le nom `data/route.gpx`.

> ⚠️ Ce fichier est public, et l'historique git le garde. **Avant de le commiter, supprime les
> points proches de chez toi** (le premier et le dernier kilomètre, par exemple) et toute
> étape ou note privée.

## 7. Mettre en ligne

1. Complète [`confidentialite.html`](../confidentialite.html) : tu deviens l'éditeur du site et
   le responsable des données. Indique ton nom, ton contact, et décris le carnet (noms et
   commentaires des proches, journal des connexions, hébergement Google Firebase, journées déjà
   lues mémorisées sur l'appareil de chaque proche).
2. Pousse ton fork sur GitHub, puis **Settings → Pages → Deploy from a branch** (`main`, `/`).
3. Dans **Authentication → Settings → Authorized domains**, ajoute `ton-pseudo.github.io`.

## 8. Premier passage

1. Ouvre `https://ton-pseudo.github.io/nom-du-depot/#carnet`.
2. Choisis **Espace admin** et connecte-toi avec le compte de l'étape 3.
3. Menu **Espace admin → Profil** : définis le **mot de passe visiteur** (6 caractères
   minimum). Tant qu'il n'existe pas, personne d'autre ne peut entrer.
4. Envoie l'adresse et ce mot de passe à tes proches.

En route : **Me situer** met à jour ta position, **Étapes** ajoute la journée roulée, et une
journée du carnet n'est visible de tes proches qu'une fois **publiée**.

## À la fin du voyage

Passe `archived:true` dans `trip-config.js` : les visiteurs sont alors en lecture seule. Pour
que la base le garantisse aussi, remplace dans les règles les écritures ouvertes (`comments`,
`bravos`, `commentReplies`, `visitorProfiles`, `activity`) par `"auth != null"`, puis publie-les
à nouveau. Tu peux supprimer les nœuds `activity` et `visitorProfiles`, qui contiennent des
prénoms.

## En cas de souci

| Symptôme | À vérifier |
|---|---|
| `#carnet` renvoie à l'accueil | `firebase` vaut encore `null` dans `trip-config.js` |
| « Aucun mot de passe n'a encore été défini » | Étape 8, point 3 |
| Connexion admin refusée | Compte créé, fournisseur e-mail activé, domaine autorisé |
| « Permission denied » | Règles de l'étape 4 publiées, `databaseURL` exact |
| Photos qui ne partent pas | Storage activé (offre Blaze), règles Storage publiées |
| La carte n'affiche pas de trace | Fichier présent à `data/route.gpx` |
