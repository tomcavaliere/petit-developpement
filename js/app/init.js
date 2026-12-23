// init.js
// Démarrage : service worker, choix du voyage selon le mode, cache local,
// Firebase (carnet partagé seulement) et abonnements des rendus aux événements.

function flushState(){
  saveLocalCache();
  if(isAdmin&&window.SHARED_MODE)flushJournals();
  if(window.LOCAL_MODE)TripStore.flush().catch(function(err){console.error('[flushState]',err);});
}

// Les rendus s'abonnent aux événements : c'est le SEUL endroit qui décide quel
// rendu tourne et quand. Tout nouvel appel de rendu se place ici.
function _renderDays(){
  refreshDays();
  renderDayLayers();
  updateTripStatus();
  renderRibbon();
  if(activeTab()==='stages'){renderPlan();renderStages();}
}

function _subscribeEvents(){
  Events.on('state:current-changed',renderPosition);
  Events.on('state:stages-changed',function(){
    var newCount=Object.keys(stages||{}).length;
    var countChanged=newCount!==lastCompletedCount;
    lastCompletedCount=newCount;
    _renderDays();
    if(!fbInitialized||countChanged){
      fbInitialized=true;
      if(activeTab()==='journal'){renderJournal();journalDirty=false;}
      else journalDirty=true;
    }
  });
  Events.on('state:tracks-changed',_renderDays);
  Events.on('state:trip-changed',function(){
    _renderDays();
    updateTripName();
    journalDirty=true;
  });
  Events.on('day:selected',function(e){
    renderDaySelection();
    renderRibbon();
    if(activeTab()==='stages')renderStages();
    if(!e||!e.fromMap)focusDayOnMap();
    // Panneau à côté de la carte : la journée choisie doit y être visible.
    if(selectedDay&&isWide()&&activeTab()==='stages')scrollToDay(selectedDay);
  });
  Events.on('state:journal-changed',function(){
    if(activeTab()==='journal'){renderJournal();journalDirty=false;}
    else journalDirty=true;
  });
  Events.on('state:expenses-changed',function(){
    if(activeTab()==='depenses')renderExpenses();
  });
  Events.on('admin:toggled',function(){
    if(isAdmin)closeVisitorGate();
    journalDirty=true;
    _renderDays();
    switchTab(isAdmin&&window.SHARED_MODE?activeTab():defaultTab());
  });
}
// beforeunload : fonctionne sur desktop et Android
window.addEventListener('beforeunload',flushState);
// visibilitychange : fonctionne sur iOS Safari (beforeunload ignoré)
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='hidden')flushState();
});

function _startTrip(){
  if(window.SHARED_MODE){
    purgeArchivedVisitorId();
    purgeArchivedVisitorName();
    loadLocalCache();
    loadExpensesCache();
    loadAllCommentsCache();
    setSyncDot(isOnline?'online':'offline');
    document.getElementById('adminBtn').hidden=false;
  }
  setAdminUI(false);
  updateTripName();
  initMap();
  refreshDays();
  updateTripStatus();
  initRibbon();
  initSplitter();
  switchTab(defaultTab());
  Events.emit('state:stages-changed');
  // Carnet partagé : le gate précède tout (l'admin le lève via admin:toggled).
  if(!isVisitorAuthenticated())showVisitorGate({hardLock:true});
  return Promise.resolve(window.FB_READY).then(function(){
    initAuth();
    initFirebase();
    if(isOnline)flushQueue();
    trackReturningVisitor();
    if(location.hash==='#nouveau'){
      history.replaceState(null,'',location.pathname);
      playImport();
    }
  });
}

document.addEventListener('DOMContentLoaded',function(){
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js').catch(function(err){console.error('[sw]',err);});
  }
  initEventDelegation();
  if(window.HOME_MODE){initHome();return;}
  // Lien #carnet sur un site où le partage n'est pas configuré : accueil.
  if(window.SHARED_MODE&&!window.TRIP_CONFIG.firebase){location.hash='#accueil';return;}
  _subscribeEvents();
  loadTrip().then(_startTrip).catch(function(err){
    console.error('[init]',err);
    showToast('Ce voyage n\'a pas pu s\'ouvrir. Retour à l\'accueil.','error',5000);
    setTimeout(goHome,2500);
  });
});
