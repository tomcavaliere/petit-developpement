// state.js
// Shared mutable application state and convenience wrappers.
// Loaded early — all other modules read/write these globals.

// ==== VOYAGE ====
// Itinéraire affiché : { pts, ele, cum, breaks, km, up } (PlanCore.buildRoute).
// Renseigné par loadTrip() avant initMap ; vide sur l'accueil.
var route = PlanCore.buildRoute([[46.5, 2.5], [46.5, 2.5]]);
// { name, riders:[noms], places:[{name,km,rank}], plan:{mode:'plan'|'road', start, cuts:[{km,bed?}]} }
var trip = { name: 'Petit développement', riders: ['Moi'], places: [], plan: { mode: 'road', cuts: [] } };
var days = [];               // journées calculées (DaysCore.build), voir features/trip.js
var selectedDay = '';        // date de la journée sélectionnée (liste, bande, carte)

// ==== STATE ====
// Position live
var current = null;          // { lat, lon, kmTotal, kmDay, date, ts } ou null

// Cache des métadonnées d'étapes — chargé à l'ouverture de Carnet
var stages = {};             // { [date]: { lat, lon, kmTotal, kmDay, elevGain, note, ts, published, journalDeleted } }

// Caches lazy par date (peuplés à la demande)
var journals = {};           // { [date]: "texte" }

// ==== ARCHIVE ====
// Le carnet partagé (Firebase) est terminé : lecture seule pour les visiteurs
// (les règles RTDB refusent toute écriture non authentifiée).
// L'exemple et les voyages locaux restent entièrement modifiables.
var ARCHIVED = !!(window.SHARED_MODE && window.TRIP_CONFIG.archived);

// ==== ADMIN ====
var isAdmin = false;
var inactivityTimer = null;
var inactivityWarnTimer = null;
var INACTIVITY_MS = 3 * 60 * 1000;
var INACTIVITY_WARN_BEFORE_MS = 45 * 1000; // avertissement 45s avant la déconnexion

// ==== QUOTA RTDB ====
// Dernière mesure connue du quota photos. Rafraîchie à chaque login admin,
// après chaque upload réussi et après chaque suppression.
var _quotaState = { count: 0, bytes: 0, level: 'ok', photoCount: 0 };

var _lastActivity = Date.now();
var _sessionCountdown = null;

// ==== JOURNAL SAVE ====
var _journalPendingDrafts = {}; // { [date]: latestPendingText }
var _journalSaveInflight = {}; // { [date]: Promise }
var JOURNAL_INITIAL_DAYS = 3;
var journalVisibleCount = JOURNAL_INITIAL_DAYS;

// ==== FIREBASE SUBSCRIPTIONS ====
var fbInitialized = false;
var lastCompletedCount = 0;
var journalDirty = false;
var _unsubCurrent = null, _unsubStages = null, _unsubJournals = null, _unsubExpenses = null;
var _unsubActivity = null;

// ==== MAP ====
var map, posMarker, campingLayer = null, waterLayer = null;
var campingsVisible = false, waterVisible = false;
var campingsCache = null; // cache {bbox_key: [features]}

// ==== WATER ====
var waterCacheKey = '';
var waterCacheData = [];
var waterLoading = false;

// ==== CONFIRM DIALOG ====
var _confirmResolve = null;

// ==== PHOTOS ====
var photos = {};  // { [date]: { [id]: base64 } }

// ==== VIDEOS ====
var videos = {};  // { [date]: { [id]: url } }

// ==== TRACKS GPX ====
var tracks = {};             // { [date]: { coords, kmDay, elevGain, ts } }
var _unsubTracks = null;     // unsub Firebase listener /tracks
var tracksLayer = null;      // L.layerGroup des journées surlignées

// ==== COMMENTAIRES ====
var comments = {};        // { [date]: { [id]: {name, text, ts} } }
var commentLikes = {};    // { [date]: { [id]: true } }  — admin only
var commentReplies = {};  // { [date]: { [id]: {text, ts, authorName?, likes?, replies?} } }
var commentLikesUnsub = {};
var commentRepliesUnsub = {};

// ==== DÉPENSES ====
var expenses = {};

// ==== ACTIVITÉ ====
var activity = {};
var _adminActivitySessionUid = '';
var _adminActivityTracked = false;
var ACTIVITY_INITIAL_EVENTS = 20;
var activityVisibleCount = ACTIVITY_INITIAL_EVENTS;

// ==== JOURNAL LAZY LISTENERS ====
var commentsUnsub = {};      // { [date]: fn }
var bravosUnsub = {};        // { [date]: fn }
var bravosByDate = {};       // { [date]: { [visitorId]: true } }
var visitorProfiles = {};    // { [visitorId]: {name, ts} }
var photosUnsub = {};        // { [date]: fn }
var videosUnsub = {};        // { [date]: fn }
// (commentLikesUnsub / commentRepliesUnsub declared above with commentLikes/commentReplies)
var photoObserver = null;

// ==== OFFLINE ====
// Hors carnet partagé : queue vierge, la vraie reste intacte dans localStorage.
// Lecture protégée : une valeur corrompue ne doit pas interrompre state.js
// (les globales déclarées plus bas deviendraient indéfinies).
function _readStoredOfflineQueue(){
  if(!window.SHARED_MODE)return [];
  try{
    var parsed=JSON.parse(localStorage.getItem('offlineQueue')||'[]');
    return Array.isArray(parsed)?parsed:[];
  }catch(e){
    console.error('[state] offlineQueue illisible, file réinitialisée',e);
    return [];
  }
}
var offlineQueue = _readStoredOfflineQueue();
// Exemple et voyages locaux s'écrivent sur l'appareil : le réseau n'y change rien.
var isOnline = window.SHARED_MODE ? navigator.onLine : true;

// ==== CONVENIENCE WRAPPERS ====
// Delegates to Utils — keeps onclick handlers short.
function escAttr(s) { return Utils.escAttr(s); }
function escHtml(s) { return Utils.escHtml(s); }
function formatTime(ts) { return Utils.formatTime(ts); }
function computeKmDay(kmTotal, stg, todayISO) { return Utils.computeKmDay(kmTotal, stg, todayISO); }
function isOfflineable(path) { return Utils.isOfflineable(path); }
function actionLabel(path) { return Utils.actionLabel(path); }
function filterVisibleJournalDates(stg, admin) { return Utils.filterVisibleJournalDates(stg, admin); }

/**
 * Vrai si les écritures visiteur (commentaires, bravos, likes, profils,
 * activité) sont désactivées : carnet archivé et utilisateur non admin.
 * @returns {boolean}
 */
function visitorWritesDisabled(){
  return ARCHIVED && !isAdmin;
}

/**
 * Returns the effective tracks map used for map/counter rendering.
 * Filters out orphan tracks when stage dates are available.
 * @returns {Object<string, {coords:Array,kmDay:number,elevGain?:number,ts:number}>}
 */
function getEffectiveTracks(){
  return Utils.filterTracksByStages(tracks, stages);
}
