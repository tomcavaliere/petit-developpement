// firebase-init.js
// Firebase n'est chargé QUE pour le carnet partagé (mode « trip ») : l'accueil,
// l'exemple et les voyages locaux n'envoient aucune requête à Google.
// La configuration vient de js/data/trip-config.js.
// window.FB_READY se résout quand les globales window._fb* sont posées, ou
// quand le chargement a échoué (hors ligne) : init.js l'attend.
async function loadFirebase() {
  try {
    const [appMod, dbMod, authMod, storageMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js")
    ]);
    const app = appMod.initializeApp(window.TRIP_CONFIG.firebase);
    window._fbDb = dbMod.getDatabase(app);
    window._fbRef = dbMod.ref;
    window._fbSet = dbMod.set;
    window._fbRemove = dbMod.remove;
    window._fbOnValue = dbMod.onValue;
    window._fbGet = dbMod.get;
    window._fbAuth = authMod.getAuth(app);
    window._fbSignIn = authMod.signInWithEmailAndPassword;
    window._fbSignOut = authMod.signOut;
    window._fbOnAuth = authMod.onAuthStateChanged;
    window._fbStorage = storageMod.getStorage(app);
    window._fbStorageRef = storageMod.ref;
    window._fbUploadResumable = storageMod.uploadBytesResumable;
    window._fbGetDownloadURL = storageMod.getDownloadURL;
    window._fbDeleteObject = storageMod.deleteObject;
  } catch (err) {
    console.error('[firebase-init]', err);
  }
}

window.FB_READY = window.SHARED_MODE && window.TRIP_CONFIG.firebase ? loadFirebase() : Promise.resolve();
