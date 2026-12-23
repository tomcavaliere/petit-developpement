// ui.js
// UI utilities: toast notifications, confirm dialog, lightbox,
// modal, sync dot/popover, tab switching.
//
// Also hosts the event-delegation layer : a single set of document-level
// listeners dispatches click / change / input events to functions declared
// via `data-action="fnName"` (with optional `data-event="change|input"`,
// `data-arg`, `data-arg2`, `data-stop`). Only functions listed in
// ACTION_NAMES are invocable — this is a whitelist, any other name logs a
// warning and is ignored (defence in depth against XSS pivots).
//
// Overlays use `data-close-on-self="fnName"` : the close action fires only
// when the overlay backdrop itself is the click target (not a descendant).

var ACTIONS={
  enterDemoMode:function(){enterDemoMode();},
  exitDemoMode:function(){exitDemoMode();},
  demoToggleAdmin:function(){demoToggleAdmin();},
  goJournalDay:function(date){goJournalDay(date);},
  stepJournalDay:function(step){stepJournalDay(step);},
  toggleSyncPopover:function(){toggleSyncPopover();},
  toggleAdmin:function(){toggleAdmin();},
  openProfileModal:function(){openProfileModal();},
  closeProfileModal:function(){closeProfileModal();},
  closePwModal:function(){closePwModal();},
  logoutAdmin:function(){logoutAdmin();},
  refreshProfileQuota:function(){refreshProfileQuota();},
  exportJournal:function(a){exportJournal(a);},
  updateVisitorPassword:function(){updateVisitorPassword();},
  confirmAccept:function(){confirmAccept();},
  confirmCancel:function(){confirmCancel();},
  checkPw:function(){checkPw();},
  toggleCampings:function(){toggleCampings();},
  toggleWater:function(){toggleWater();},
  onCampRangeChange:function(dataArg,dataArg2,dataArg3,el,e){onCampRangeChange(dataArg,dataArg2,dataArg3,el,e);},
  updatePosition:function(){updatePosition();},
  addExpense:function(){addExpense();},
  switchTab:function(a){switchTab(a);},
  closeLightbox:function(){closeLightbox();},
  closeModal:function(){closeModal();},
  publishDay:function(a){publishDay(a);},
  deleteJournalEntry:function(a){deleteJournalEntry(a);},
  onJournalInput:function(date,unusedArg2,unusedArg3,el,e){onJournalInput(date,unusedArg2,el,e);},
  addBravo:function(a){addBravo(a);},
  showBravosList:function(a){showBravosList(a);},
  showMoreJournalEntries:function(){showMoreJournalEntries();},
  deleteExpense:function(a){deleteExpense(a);},
  postComment:function(a){postComment(a);},
  deleteComment:function(a,b){deleteComment(a,b);},
  likeComment:function(a,b){likeComment(a,b);},
  toggleReplyForm:function(a,b){toggleReplyForm(a,b);},
  postReply:function(a,b){postReply(a,b);},
  deleteReply:function(a,b){deleteReply(a,b);},
  likeReply:function(a,b){likeReply(a,b);},
  goHome:function(){goHome();},
  openSharedTrip:function(){openSharedTrip();},
  pickGpx:function(){pickGpx();},
  openSavedTrip:function(a){openSavedTrip(a);},
  removeSavedTrip:function(a){removeSavedTrip(a);},
  exportAllGpx:function(){exportAllGpx();},
  exportDayGpx:function(a){exportDayGpx(a);},
  selectDay:function(a){
    // Carnet ouvert (la bande reste visible sur grand écran) : on va à la page du jour.
    if(activeTab()==='journal'){selectDay(a,{keep:true});goJournalDay(a);return;}
    selectDay(a);
  },
  navigateToStage:function(a){navigateToStage(a);},
  uploadManualGpx:function(){uploadManualGpx();},
  setPlanStart:function(a,b,c,el){setPlanStart(el.value);},
  setPlanDays:function(a,b,c,el){setPlanDays(el.value);},
  setPlanHours:function(a,b,c,el){setPlanHours(el.value);},
  setPlanMode:function(a){setPlanMode(a);},
  openDatePicker:function(a,b,c,el){openDatePicker(el);},
  nudgeNight:function(a,b){nudgeNight(a,b);},
  renameNight:function(a,b,c,el){renameNight(a,el.value);},
  toggleRest:function(a){toggleRest(a);},
  findTowns:function(){findTowns();},
  findBeds:function(a){findBeds(a);},
  chooseBed:function(a,b){chooseBed(a,b);},
  removeBed:function(a){removeBed(a);},
  fetchWeather:function(){fetchWeather();},
  renameTrip:function(a,b,c,el){renameTrip(el.value);},
  renameRider:function(a,b,c,el){renameRider(a,el.value);},
  addRider:function(){addRider();},
  removeRider:function(a){removeRider(a);},
  deleteTrip:function(){deleteTrip();},
  prevMedia:function(){_navigateLightbox(-1);},
  nextMedia:function(){_navigateLightbox(1);},
  toggleReplyThreadForm:function(a,b){toggleReplyThreadForm(a,b);},
  postReplyThread:function(a,b){postReplyThread(a,b);},
  deleteReplyThreadItem:function(a,b,c){deleteReplyThreadItem(a,b,c);},
  openLightbox:function(a,b){openLightbox(a,b);},
  deletePhoto:function(a,b){deletePhoto(a,b);},
  uploadPhoto:function(a){uploadPhoto(a);},
  uploadVideo:function(a){uploadVideo(a);},
  deleteVideo:function(a,b){deleteVideo(a,b);},
  deleteStage:function(a){deleteStage(a);},
  openJournalEntry:function(a){openJournalEntry(a);},
  openManualStageModal:function(a){openManualStageModal(a);},
  createManualStage:function(){createManualStage();},
  cancelAllUploads:function(){cancelAllUploads();},
  uploadGPX:function(a){uploadGPX(a);},
  deleteGPX:function(a){deleteGPX(a);},
  checkVisitorPw:function(){checkVisitorPw();},
  showVisitorGate:function(){showVisitorGate();},
  closeVisitorGate:function(){closeVisitorGate();},
  navigateToJournalEntry:function(a){navigateToJournalEntry(a);},
  showMoreActivityEntries:function(){showMoreActivityEntries();}
};

function invokeAction(name, args){
  var fn=ACTIONS[name];
  if(typeof fn!=='function'){
    console.warn('[ui] unknown action',name);
    return;
  }
  return fn.apply(null,args||[]);
}

function _delegateEvent(e){
  if(e.type==='click'){
    var ov=e.target.closest('[data-close-on-self]');
    if(ov&&e.target===ov){
      invokeAction(ov.dataset.closeOnSelf,[]);
      return;
    }
  }
  var el=e.target.closest('[data-action]');
  if(!el)return;
  var wanted=el.dataset.event||'click';
  if(wanted!==e.type)return;
  if(el.dataset.stop)e.stopPropagation();
  invokeAction(el.dataset.action,[el.dataset.arg,el.dataset.arg2,el.dataset.arg3,el,e]);
}

// Éléments non-<button> déclarés role="button" (vignettes photo, pastille de
// synchro…) : Entrée / Espace déclenchent la même action qu'un clic.
function _delegateKeyActivation(e){
  if(e.key!=='Enter'&&e.key!==' ')return;
  var el=e.target.closest('[role="button"][data-action]');
  if(!el||el.tagName==='BUTTON'||(el.dataset.event&&el.dataset.event!=='click'))return;
  e.preventDefault();
  if(el.dataset.stop)e.stopPropagation();
  invokeAction(el.dataset.action,[el.dataset.arg,el.dataset.arg2,el.dataset.arg3,el,e]);
}

// Échap ferme la couche la plus haute (la lightbox gère sa propre touche).
var _ESCAPE_OVERLAYS=[
  {id:'confirmModal',close:function(){confirmCancel();}},
  {id:'stageModal',close:function(){closeModal();}},
  {id:'profileModal',close:function(){closeProfileModal();}},
  {id:'pwModal',close:function(){closePwModal();}},
  {id:'visitorGate',close:function(){closeVisitorGate();}}
];
function _onEscapeKey(e){
  if(e.key!=='Escape')return;
  var lb=document.getElementById('lightbox');
  if(lb&&lb.classList.contains('vis'))return;
  for(var i=0;i<_ESCAPE_OVERLAYS.length;i++){
    var el=document.getElementById(_ESCAPE_OVERLAYS[i].id);
    if(el&&el.classList.contains('vis')){_ESCAPE_OVERLAYS[i].close();return;}
  }
}

function initEventDelegation(){
  ['click','change','input'].forEach(function(ev){
    document.addEventListener(ev,_delegateEvent);
  });
  document.addEventListener('keydown',_delegateKeyActivation);
  document.addEventListener('keydown',_onEscapeKey);
  initLightboxNavigation();
  initOverlayFocus();
  _wideScreen.addEventListener('change',function(){switchTab(activeTab());});
}

// ==== FOCUS DES FENÊTRES ====
// À l'ouverture le focus entre dans la fenêtre, Tab y reste, et il revient à
// son point de départ à la fermeture.
var _FOCUSABLE='button:not([disabled]),a[href],input:not([disabled]),select,textarea,video[controls]';
function _focusableIn(el){
  return Array.from(el.querySelectorAll(_FOCUSABLE)).filter(function(e){return e.offsetParent!==null&&getComputedStyle(e).visibility!=='hidden';});
}
function initOverlayFocus(){
  var opened=[];
  document.querySelectorAll('.overlay,.lightbox').forEach(function(ov){
    new MutationObserver(function(){
      var at=opened.findIndex(function(o){return o.el===ov;});
      if(ov.classList.contains('vis')){
        if(at!==-1)return;
        opened.push({el:ov,from:document.activeElement});
        if(!ov.contains(document.activeElement)){
          var first=_focusableIn(ov)[0];
          if(first)first.focus();
        }
      }else if(at!==-1){
        var from=opened.splice(at,1)[0].from;
        if(from&&from.isConnected)from.focus();
      }
    }).observe(ov,{attributes:true,attributeFilter:['class']});
  });
  document.addEventListener('keydown',function(e){
    if(e.key!=='Tab'||!opened.length)return;
    var ov=opened[opened.length-1].el,items=_focusableIn(ov);
    if(!items.length)return;
    var first=items[0],last=items[items.length-1],cur=document.activeElement;
    if(!ov.contains(cur)||(e.shiftKey&&cur===first)){e.preventDefault();(e.shiftKey?last:first).focus();}
    else if(!e.shiftKey&&cur===last){e.preventDefault();first.focus();}
  });
}

// Grand écran : la carte reste affichée à côté du panneau, l'onglet Carte n'existe pas.
var _wideScreen=window.matchMedia('(min-width:1024px)');
function isWide(){return _wideScreen.matches;}

function activeTab(){return document.body.dataset.tab||'';}

// Les onglets réservés au voyageur sont déclarés une seule fois dans le HTML
// (classe .tab-admin-only sur le bouton d'onglet).
function isAdminOnlyPage(page){
  return !!document.querySelector('.tab.tab-admin-only[data-page="'+page+'"]');
}

/** Premier onglet utile selon qui regarde et sur quel écran. */
function defaultTab(){
  if(isAdmin)return 'stages';
  return isWide()?'journal':'map';
}

var _tabScroll={};
function switchTab(t){
  var prev=activeTab();
  if(window.HOME_MODE)return;
  if(!isAdmin&&isAdminOnlyPage(t))t=defaultTab();
  if(t==='map'&&isWide())t=defaultTab();
  var content=document.getElementById('content');
  if(prev!==t)_tabScroll[prev]=content.scrollTop;
  document.body.dataset.tab=t;
  document.querySelectorAll('.tab').forEach(function(e){
    var on=e.dataset.page===t;
    e.classList.toggle('active',on);
    if(on)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');
  });
  document.querySelectorAll('.page').forEach(function(e){e.classList.toggle('active',e.id==='page-'+t);});
  if(prev!==t)content.scrollTop=_tabScroll[t]||0;
  if(t==='journal'&&prev!=='journal')journalVisibleCount=JOURNAL_INITIAL_DAYS;
  if(t==='activity'&&prev!=='activity')activityVisibleCount=ACTIVITY_INITIAL_EVENTS;
  if(t==='journal'||t==='stages')openCarnetTab();
  if(t==='map'||t==='stages')refreshMapSize();
  if(t==='journal'&&(prev!=='journal'||journalDirty)){renderJournal();journalDirty=false;}
  if(t==='stages'){renderPlan();renderStages();}
  if(t==='map'||t==='stages')renderRibbon();
  if(t==='depenses')renderExpenses();
  if(t==='info')renderSettings();
  if(t==='activity')renderActivity();
}

// ==== CONFIRM DIALOG ====
// Modal de confirmation custom (évite confirm() natif qui bloque l'UI iOS).
// Usage : confirmDialog({title, message, okLabel?}).then(ok => { if(ok) ... }).
function confirmDialog(opts){
  opts=opts||{};
  document.getElementById('confirmTitle').textContent=opts.title||'Confirmer';
  document.getElementById('confirmMsg').textContent=opts.message||'Action irréversible.';
  document.getElementById('confirmOk').textContent=opts.okLabel||'Supprimer';
  document.getElementById('confirmModal').classList.add('vis');
  return new Promise(function(resolve){_confirmResolve=resolve;});
}
function confirmAccept(){
  document.getElementById('confirmModal').classList.remove('vis');
  if(_confirmResolve){var r=_confirmResolve;_confirmResolve=null;r(true);}
}
function confirmCancel(){
  document.getElementById('confirmModal').classList.remove('vis');
  if(_confirmResolve){var r=_confirmResolve;_confirmResolve=null;r(false);}
}

// ==== MODAL ====
function closeModal(){document.getElementById('stageModal').classList.remove('vis');}

// ==== LIGHTBOX ====
var _lightboxDate='';
var _lightboxItems=[];
var _lightboxIndex=-1;
var _minSwipeDistancePx=40;
var _lightboxKeyHandler=function(e){
  if(e.key==='ArrowLeft')_navigateLightbox(-1);
  else if(e.key==='ArrowRight')_navigateLightbox(1);
  else if(e.key==='Escape')closeLightbox();
};
var _lightboxKeyBound=false;

function _buildLightboxItems(date){
  var stagePhotos=photos[date]||{};
  var stageVideos=videos[date]||{};
  var items=[];
  Object.keys(stagePhotos).forEach(function(id){
    var src=Utils.getPhotoUrl(stagePhotos[id]);
    if(src)items.push({id:id,type:'photo',src:src});
  });
  Object.keys(stageVideos).forEach(function(id){
    items.push({id:id,type:'video',src:stageVideos[id]});
  });
  items.sort(function(a,b){return a.id.localeCompare(b.id);});
  return items;
}

function _findLightboxIndex(id){
  return _lightboxItems.findIndex(function(item){return item.id===id;});
}

function _renderLightboxCurrent(){
  if(_lightboxIndex<0||_lightboxIndex>=_lightboxItems.length)return;
  var item=_lightboxItems[_lightboxIndex];
  var lb=document.getElementById('lightbox');
  var img=document.getElementById('lightboxImg');
  var vid=document.getElementById('lightboxVideo');
  if(item.type==='video'){
    vid.src=item.src||'';
    img.classList.add('hidden');
    vid.classList.remove('hidden');
  }else{
    img.src=item.src||item.id;
    img.alt=_lightboxDate?'Photo du '+JournalCore.formatJournalDateLabel(_lightboxDate):'Photo';
    img.classList.remove('hidden');
    vid.classList.add('hidden');
    if(vid){vid.pause();vid.src='';}
  }
  lb.classList.toggle('single',_lightboxItems.length<2);
  lb.classList.add('vis');
}

function _navigateLightbox(delta){
  if(_lightboxItems.length<2)return;
  var len=_lightboxItems.length;
  _lightboxIndex=(_lightboxIndex+delta+len)%len;
  _renderLightboxCurrent();
}

function openLightbox(id,i){
  var isVideo=id&&id.charAt(0)==='v';
  _lightboxDate=i||'';
  _lightboxItems=_buildLightboxItems(_lightboxDate);
  _lightboxIndex=_findLightboxIndex(id);
  if(_lightboxIndex<0){
    _lightboxItems=[{
      id:id,
      type:isVideo?'video':'photo',
      src:isVideo?((videos[i]&&videos[i][id])||''):Utils.getPhotoUrl(photos[i]&&photos[i][id])
    }];
    _lightboxIndex=0;
  }
  _renderLightboxCurrent();
  if(!_lightboxKeyBound){
    document.addEventListener('keydown',_lightboxKeyHandler);
    _lightboxKeyBound=true;
  }
}
function closeLightbox(){
  _lightboxDate='';
  _lightboxItems=[];
  _lightboxIndex=-1;
  var vid=document.getElementById('lightboxVideo');
  if(vid){vid.pause();vid.src='';}
  document.getElementById('lightbox').classList.remove('vis');
  if(_lightboxKeyHandler&&_lightboxKeyBound){
    document.removeEventListener('keydown',_lightboxKeyHandler);
    _lightboxKeyBound=false;
  }
}

function initLightboxNavigation(){
  var lb=document.getElementById('lightbox');
  if(!lb||lb.dataset.navBound==='true')return;
  lb.dataset.navBound='true';
  var startX=0;
  var startY=0;
  lb.addEventListener('touchstart',function(e){
    if(!lb.classList.contains('vis'))return;
    if(!e.touches||e.touches.length!==1)return;
    startX=e.touches[0].clientX;
    startY=e.touches[0].clientY;
  },{passive:true});
  lb.addEventListener('touchend',function(e){
    if(!lb.classList.contains('vis'))return;
    if(!e.changedTouches||!e.changedTouches.length)return;
    var endX=e.changedTouches[0].clientX;
    var endY=e.changedTouches[0].clientY;
    var dx=endX-startX;
    var dy=endY-startY;
    if(Math.abs(dx)<_minSwipeDistancePx)return;
    if(Math.abs(dx)<=Math.abs(dy))return;
    if(dx<0)_navigateLightbox(1);
    else _navigateLightbox(-1);
  },{passive:true});
}

// ==== TEXTAREA DRAFTS ====
// Les rendus par innerHTML recréent les champs : sans report, un texte en
// cours de saisie (commentaire, réponse) disparaît sans avertissement.
// Seuls les <textarea> avec un id sont suivis (id stable d'un rendu à l'autre).

/**
 * Relève les brouillons non vides et le champ focus d'un conteneur.
 * @param {Element} container
 * @returns {{drafts:Object<string,string>, focusId:string}}
 */
function captureTextareaDrafts(container){
  var drafts={};
  container.querySelectorAll('textarea[id]').forEach(function(ta){
    if(ta.value)drafts[ta.id]=ta.value;
  });
  var active=document.activeElement;
  return {
    drafts:drafts,
    focusId:active&&container.contains(active)&&active.id?active.id:''
  };
}

/**
 * Réinjecte les brouillons relevés par captureTextareaDrafts.
 * @param {Element} container
 * @param {{drafts:Object<string,string>, focusId:string}} saved
 */
function restoreTextareaDrafts(container,saved){
  Object.keys(saved.drafts).forEach(function(id){
    var ta=document.getElementById(id);
    if(ta&&container.contains(ta))ta.value=saved.drafts[id];
  });
  if(saved.focusId){
    var el=document.getElementById(saved.focusId);
    if(el&&container.contains(el))el.focus();
  }
}

// ==== SYNC DOT ====
function setSyncDot(mode){
  // mode: 'online' | 'offline' | 'syncing' | 'queued'
  var dot=document.getElementById('syncDot');
  if(!dot)return;
  dot.hidden=!window.SHARED_MODE;
  dot.classList.toggle('offline', mode==='offline');
  dot.classList.toggle('syncing', mode==='syncing');
  dot.classList.toggle('queued', mode==='queued');
  var banner=document.getElementById('offlineBanner');
  if(banner)banner.hidden=(mode!=='offline');
}

// Affiche une notification temporaire non-bloquante.
// type : 'info' (défaut) | 'warn' | 'error' | 'success'
// durationMs : durée d'affichage en ms (défaut 4000).
function showToast(msg, type, durationMs){
  var container=document.getElementById('toastContainer');
  if(!container)return;
  var el=document.createElement('div');
  el.className='toast'+(type&&type!=='info'?' '+type:'');
  el.textContent=msg;
  container.appendChild(el);
  // Forcer un reflow avant d'ajouter .vis pour déclencher la transition CSS
  el.getBoundingClientRect();
  el.classList.add('vis');
  var dur=(durationMs!==null&&durationMs!==undefined)?durationMs:4000;
  setTimeout(function(){
    el.classList.remove('vis');
    setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el);},300);
  },dur);
}

function _queueSummary(){
  if(!offlineQueue.length) return null;
  var counts={};
  offlineQueue.forEach(function(item){
    var t=item.type||'élément';
    counts[t]=(counts[t]||0)+1;
  });
  var lines=Object.keys(counts).map(function(t){return counts[t]+' '+t+(counts[t]>1?'s':'');});
  return {total:offlineQueue.length, lines:lines};
}

function toggleSyncPopover(){
  var pop=document.getElementById('syncPopover');
  if(!pop)return;
  if(pop.classList.contains('visible')){pop.classList.remove('visible');return;}
  var summary=_queueSummary();
  if(!isOnline){
    pop.innerHTML='<strong>Hors ligne</strong>Les changements partiront au retour du réseau.';
  } else if(summary){
    pop.innerHTML='<strong>'+summary.total+' élément'+(summary.total>1?'s':'')+' en attente</strong>'+summary.lines.join('<br>');
  } else {
    pop.innerHTML='<strong>Synchronisé</strong>Tout est à jour.';
  }
  pop.classList.add('visible');
  setTimeout(function(){pop.classList.remove('visible');},4000);
}
document.addEventListener('click',function(e){
  if(e.target.closest('#syncDot'))return;
  var pop=document.getElementById('syncPopover');
  if(pop)pop.classList.remove('visible');
});
