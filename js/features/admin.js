// admin.js
// Admin authentication, inactivity timeout, profile modal,
// RTDB quota management, journal export.

var FALLBACK_ADMIN_UID='admin';

function refreshQuotaState(callback){
  if(!Db.ready()){if(callback)callback();return;}
  Db.get('photos')
    .then(function(snap){
      var photosTree=snap.exists()?snap.val():{};
      var r=Utils.computeQuotaBytes(photosTree);
      var lvl=Utils.quotaLevel(r.bytes);
      _quotaState={count:r.count,bytes:r.bytes,level:lvl,photoCount:Utils.countPhotos(photosTree)};
      if(callback)callback();
    })
    .catch(function(err){
      console.error('[quota] refresh failed',err);
      if(callback)callback();
    });
}

function setAdminUI(on){
  document.body.classList.toggle('is-owner',on);
  document.getElementById('adminBtn').innerHTML=icon(on?'user':'lock')+(on?'Admin':'Espace admin');
  document.getElementById('mapAdminBar').hidden=!on;
  if(on&&window.SHARED_MODE){
    refreshQuotaState(function(){
      if(_quotaState.level==='block'){
        showToast('Stockage presque plein : l\'envoi de photos est bloqué. Supprime des photos.','error',8000);
      } else if(_quotaState.level==='high'||_quotaState.level==='warn'){
        showToast('Stockage bien rempli ('+Utils.formatBytes(_quotaState.bytes)+'). Pense à supprimer d\'anciennes photos.','warn',6000);
      }
    });
  }
  if(!on){
    if(campingsVisible)toggleCampings();
    if(waterVisible)toggleWater();
  }
}
function exportJournal(fmt){
  try{
    var stamp=Utils.localISODate();
    if(fmt==='json'){
      var payload={exportedAt:new Date().toISOString(),trip:trip,stages:stages,journals:journals,comments:comments,expenses:expenses};
      downloadFile('carnet-'+stamp+'.json',JSON.stringify(payload,null,2),'application/json');
      return;
    }
    var lines=['# '+trip.name,'','_Exporté le '+stamp+'_',''];
    days.filter(function(d){return d.ridden;}).forEach(function(d){
      lines.push('## Jour '+d.n+', '+JournalCore.formatJournalDateLabel(d.date),'',
        (DaysCore.routeLabel(d)?DaysCore.routeLabel(d)+'. ':'')+kmLabel(d.km)+(d.up?', '+PlanCore.formatInt(d.up)+'\u00a0m de montée':'')+'.','');
      if(journals[d.date])lines.push(journals[d.date],'');
    });
    downloadFile('carnet-'+stamp+'.md',lines.join('\n'),'text/markdown');
  }catch(err){console.error('[export]',err);}
}
function logoutAdmin(){
  clearTimeout(inactivityTimer);
  clearTimeout(inactivityWarnTimer);
  closeAdminDropdown();
  flushJournals();
  saveExpensesCache();
  if(_unsubStages){_unsubStages();_unsubStages=null;}
  if(_unsubJournals){_unsubJournals();_unsubJournals=null;}
  if(typeof teardownStageContentSubscriptions==='function')teardownStageContentSubscriptions();
  if(_unsubExpenses){_unsubExpenses();_unsubExpenses=null;}
  if(_unsubActivity){_unsubActivity();_unsubActivity=null;}
  expenses={};
  activity={};
  _adminActivitySessionUid='';
  _adminActivityTracked=false;
  if(window._fbAuth)window._fbSignOut(window._fbAuth);
}
function resetInactivity(){
  _lastActivity=Date.now();
  // Déconnexion automatique : carnet partagé seulement (compte Firebase).
  if(!isAdmin||!window.SHARED_MODE)return;
  clearTimeout(inactivityTimer);
  clearTimeout(inactivityWarnTimer);
  inactivityTimer=setTimeout(logoutAdmin,INACTIVITY_MS);
  if(INACTIVITY_MS>INACTIVITY_WARN_BEFORE_MS){
    inactivityWarnTimer=setTimeout(function(){
      if(isAdmin)showToast('Déconnexion dans '+Math.round(INACTIVITY_WARN_BEFORE_MS/1000)+' secondes. Touche l\'écran pour rester connecté.','warn',INACTIVITY_WARN_BEFORE_MS);
    }, INACTIVITY_MS-INACTIVITY_WARN_BEFORE_MS);
  }
}
function toggleAdmin(){
  if(isAdmin){
    var dd=document.getElementById('adminDropdown');
    if(dd.classList.contains('vis')){dd.classList.remove('vis');return;}
    dd.classList.add('vis');
    setTimeout(function(){
      document.addEventListener('click',closeAdminDropdown,{capture:true});
    },0);
    return;
  }
  document.getElementById('pwEmail').value='';
  document.getElementById('pwInput').value='';
  document.getElementById('pwErr').classList.remove('vis');
  document.getElementById('pwModal').classList.add('vis');
  setTimeout(function(){document.getElementById('pwEmail').focus();},100);
}
function closeAdminDropdown(e){
  if(e&&document.getElementById('adminDropdown').contains(e.target))return;
  document.removeEventListener('click',closeAdminDropdown,{capture:true});
  var dd=document.getElementById('adminDropdown');
  if(dd)dd.classList.remove('vis');
}

function openProfileModal(){
  closeAdminDropdown();
  var u=window._fbAuth&&window._fbAuth.currentUser;
  document.getElementById('profileEmail').textContent=u?u.email:'';
  document.getElementById('profileStatStages').textContent=Object.keys(stages).length;
  var published=Object.values(stages).filter(function(d){return d.published===true;}).length;
  document.getElementById('profileStatJournal').textContent=published;
  document.getElementById('profileStatComments').textContent='…';
  if(Db.ready()){
    Db.get('comments')
      .then(function(snap){
        var count=0;
        if(snap.exists()){
          var commentsData=snap.val();
          Object.values(commentsData).forEach(function(dateComments){
            if(dateComments)count+=Object.keys(dateComments).length;
          });
        }
        document.getElementById('profileStatComments').textContent=count;
      })
      .catch(function(err){console.error('[profile] comments count failed',err);});
  }
  refreshProfileQuota();
  var authErrEl=document.getElementById('profileVisitorPwErr');
  if(authErrEl)authErrEl.classList.remove('vis');
  var authPw=document.getElementById('profileVisitorPwNew');
  var authPw2=document.getElementById('profileVisitorPwConfirm');
  if(authPw)authPw.value='';
  if(authPw2)authPw2.value='';
  _sessionCountdown=setInterval(function(){
    var el=document.getElementById('profileSession');
    if(!el){clearInterval(_sessionCountdown);return;}
    var elapsed=Date.now()-(_lastActivity||Date.now());
    var remaining=Math.max(0,INACTIVITY_MS-elapsed);
    var m=Math.floor(remaining/60000);
    var s=Math.floor((remaining%60000)/1000);
    el.textContent=m+':'+(s<10?'0':'')+s;
  },1000);
  document.getElementById('profileModal').classList.add('vis');
}

function closeProfileModal(){
  document.getElementById('profileModal').classList.remove('vis');
  clearInterval(_sessionCountdown);
  _sessionCountdown=null;
}

function closePwModal(){
  document.getElementById('pwModal').classList.remove('vis');
}

function refreshProfileQuota(){
  document.getElementById('profileQuotaText').textContent='Mesure en cours…';
  refreshQuotaState(function(){
    var r=_quotaState;
    var pct=(r.bytes/Utils.RTDB_QUOTA_BYTES*100);
    var pctStr=pct.toFixed(1);
    var fill=document.getElementById('profileQuotaFill');
    fill.style.width=Math.min(pct,100)+'%';
    fill.className='quota-progress-fill'+(r.level!=='ok'?' '+r.level:'');
    document.getElementById('profileQuotaText').textContent=
      r.photoCount+' photo'+(r.photoCount>1?'s':'')+'. '+Utils.formatBytes(r.bytes)+' dans la base, soit '+pctStr.replace('.',',')+' % de 1 Go.';
  });
}
function checkPw(){
  var email=document.getElementById('pwEmail').value.trim();
  var password=document.getElementById('pwInput').value;
  var errEl=document.getElementById('pwErr');
  errEl.classList.remove('vis');
  if(!email||!password)return;
  if(!window._fbAuth){errEl.textContent='Connexion impossible : le service ne répond pas.';errEl.classList.add('vis');return;}
  window._fbSignIn(window._fbAuth,email,password)
    .then(function(){
      document.getElementById('pwModal').classList.remove('vis');
      document.getElementById('pwInput').value='';
    })
    .catch(function(){
      errEl.textContent='Email ou mot de passe incorrect.';
      errEl.classList.add('vis');
      document.getElementById('pwInput').value='';
    });
}
// Réinitialise le timer sur toute interaction
['touchstart','mousedown','keydown'].forEach(function(ev){
  document.addEventListener(ev,resetInactivity,{passive:true});
});

// Raccourcis clavier du modal de login admin (Enter pour valider / naviguer)
function _initPwModalKeys(){
  var emailEl=document.getElementById('pwEmail');
  var pwEl=document.getElementById('pwInput');
  if(emailEl)emailEl.addEventListener('keydown',function(e){
    if(e.key==='Enter'&&pwEl)pwEl.focus();
  });
  if(pwEl)pwEl.addEventListener('keydown',function(e){
    if(e.key==='Enter')checkPw();
  });
}
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',_initPwModalKeys);
}else{
  _initPwModalKeys();
}
// Observer l'état d'authentification Firebase
function initAuth(){
  if(!window._fbOnAuth||!window._fbAuth)return;
  window._fbOnAuth(window._fbAuth,function(user){
    var wasAdmin=isAdmin;
    isAdmin=!!user;
    setAdminUI(isAdmin);
    if(isAdmin){
      openCarnetTab();
      resetInactivity();
      initExpenses();
      initActivity();
      var adminSessionId=user&&typeof user.uid==='string'?user.uid:FALLBACK_ADMIN_UID;
      if(!_adminActivityTracked||_adminActivitySessionUid!==adminSessionId){
        _adminActivitySessionUid=adminSessionId;
        _adminActivityTracked=true;
        trackActivityEvent('admin_login',{
          name:user&&user.email?user.email:'Admin'
        });
      }
    }
    else{
      clearTimeout(inactivityTimer);
      if(_unsubStages){_unsubStages();_unsubStages=null;}
      if(_unsubJournals){_unsubJournals();_unsubJournals=null;}
      if(typeof teardownStageContentSubscriptions==='function')teardownStageContentSubscriptions();
      _adminActivitySessionUid='';
      _adminActivityTracked=false;
    }
    // Le premier callback d'un visiteur (null → false) ne change rien :
    // pas de re-rendu complet carte + étapes + journal au démarrage.
    if(isAdmin!==wasAdmin)Events.emit('admin:toggled');
  });
}

// ==== POSITION GPS ====
/**
 * Construit un message utilisateur à partir d'une erreur Geolocation API.
 * @param {GeolocationPositionError|null|undefined} err
 * @returns {string} cause et remède, selon le code d'erreur.
 * La branche Safari est appliquée uniquement sur un refus (code 1), car ce
 * navigateur nécessite souvent une activation manuelle côté réglages du site.
 */
function geoErrorMessage(err){
  var code=err&&typeof err.code==='number'?err.code:0;
  if(code===1){
    var ua=navigator.userAgent||'';
    var isSafari=/Safari/i.test(ua)&&!/Chrome|CriOS|Edg|OPR|FxiOS/i.test(ua);
    if(isSafari){
      return 'Safari bloque la localisation : autorise-la pour ce site, puis réessaie.';
    }
    return 'Localisation refusée. Autorise-la pour ce site, puis réessaie.';
  }
  if(code===2)return 'Position introuvable. Réessaie à découvert.';
  if(code===3)return 'Le GPS met trop de temps à répondre. Réessaie à découvert.';
  return 'La localisation a échoué. Réessaie.';
}

function _posLabel(text){
  document.getElementById('posBtn').querySelector('span').textContent=text;
}

function updatePosition(){
  if(!isAdmin)return;
  if(!window.isSecureContext||!navigator.geolocation){
    showToast('La localisation n\'est pas disponible sur cet appareil.','warn');
    return;
  }
  _posLabel('Localisation…');
  navigator.geolocation.getCurrentPosition(function(pos){
    var lat=pos.coords.latitude,lon=pos.coords.longitude;
    var accuracy=Math.round(pos.coords.accuracy);
    var todayISO=Utils.localISODate();
    // Le kilomètre atteint la veille départage une trace qui repasse au même endroit.
    var before=days.reduce(function(m,d){return d.ridden&&d.date<todayISO?Math.max(m,d.to):m;},0);
    var kmTotal=Math.round(PlanCore.kmNear(route,lat,lon,before));
    var kmDay=computeKmDay(kmTotal,stages,todayISO);
    var nowTs=Date.now();

    // Écriture 1 : /current (pointeur live)
    var currentData={lat:lat,lon:lon,kmTotal:kmTotal,kmDay:kmDay,date:todayISO,ts:nowTs};

    // Écriture 2 : /stages/{today} — préserve les champs existants
    // et recrée l'entrée du jour si elle n'existe plus (ex: suppression admin).
    var existingStage=stages[todayISO]||{};
    var stageData=Object.assign({},existingStage,{
      lat:lat,lon:lon,kmTotal:kmTotal,kmDay:kmDay,
      note:typeof existingStage.note==='string'?existingStage.note:'',
      published:typeof existingStage.published==='boolean'?existingStage.published:false,
      ts:nowTs
    });
    if(stageData.journalDeleted===true)delete stageData.journalDeleted;

    // Optimistic local state to keep the GPS button flow responsive,
    // even if /stages is lazy-loaded or has just been deleted/recreated.
    current=currentData;
    stages=Object.assign({},stages,{[todayISO]:Object.assign({},stageData)});

    Db.set('current',currentData)
      .catch(function(err){ console.error('[updatePosition/current]',err); });

    Db.set('stages/'+todayISO,stageData)
      .catch(function(err){ console.error('[updatePosition/stage]',err); });

    Events.emit('state:current-changed');
    selectedDay='';
    Events.emit('state:stages-changed');
    if(campingsVisible)loadCampings();
    if(waterVisible)loadWater();
    _posLabel('Me situer');
    showToast('Position enregistrée, à '+accuracy+'\u00a0m près : km '+kmTotal+' de la trace.','success');
    if(map)map.setView([lat,lon],12);
  },function(err){
    var msg=geoErrorMessage(err);
    if(err&&err.message)console.error('[updatePosition/geolocation]',err.message);
    _posLabel('Me situer');
    showToast(msg,'warn',6000);
  },{enableHighAccuracy:true,timeout:15000});
}
