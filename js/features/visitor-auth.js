// visitor-auth.js
// Visitor authentication gate: shared password + username.
// Password hash is resolved from Firebase (/visitorAuth/passwordHash).
// Sans valeur dans Firebase, aucun mot de passe n'est accepté.
// Aucun mot de passe par défaut : le propriétaire le choisit dans « Espace admin ».
var VISITOR_DEFAULT_PASSWORD_HASH = '';
var VISITOR_AUTH_CONFIG_PATH = 'visitorAuth';
var MIN_VISITOR_PASSWORD_LENGTH = 6;
var MAX_VISITOR_PASSWORD_LENGTH = 128;

var VISITOR_AUTH_KEY  = 'ev1-visitor-auth';
var VISITOR_NAME_KEY  = 'ev1-visitor-name';
// Détection anti-bot:
// - fenêtre glissante de 2 min
// - alerte à partir de 4 échecs
// - cooldown de 60 s entre alertes
// Ces valeurs limitent le bruit (typos humaines) tout en remontant les rafales.
var VISITOR_SUSPICIOUS_WINDOW_MS = 2 * 60 * 1000;
var VISITOR_SUSPICIOUS_THRESHOLD = 4;
var VISITOR_SUSPICIOUS_COOLDOWN_MS = 60 * 1000;
var VISITOR_SUSPICIOUS_NAME_MAX_LENGTH = 18;
var VISITOR_SUSPICIOUS_NAME_ELLIPSIS = '…';
var VISITOR_SUSPICIOUS_REASON_LABELS = {
  invalid_name:'nom invalide',
  bad_password:'mot de passe invalide'
};
var _visitorPasswordHashCache = VISITOR_DEFAULT_PASSWORD_HASH;
var _visitorPasswordHashLoaded = false;
var _visitorPasswordHashRevision = 0;
var _visitorGateHardLock = false;
var _visitorActivityTracked = false;
var _visitorFailedAttempts = [];
var _visitorLastSuspiciousTrackTs = 0;

function isVisitorAuthenticated(){
  // Seul le carnet partagé a un gate. Ailleurs : accès direct, sans jamais
  // poser le flag réel (sinon l'exemple déverrouillerait le carnet).
  if(!window.SHARED_MODE)return true;
  return localStorage.getItem(VISITOR_AUTH_KEY)==='1';
}

function getVisitorName(){
  if(!window.SHARED_MODE)return 'Camille';
  return localStorage.getItem(VISITOR_NAME_KEY)||'';
}

function _setVisitorSession(name){
  if(!window.SHARED_MODE)return;
  localStorage.setItem(VISITOR_AUTH_KEY,'1');
  if(name)localStorage.setItem(VISITOR_NAME_KEY,name);
}

/**
 * Carnet archivé : le prénom saisi au gate pendant le voyage ne sert plus
 * (plus de commentaires ni de suivi) — on le retire des appareils.
 */
function purgeArchivedVisitorName(){
  if(!ARCHIVED)return;
  try{localStorage.removeItem(VISITOR_NAME_KEY);}
  catch(e){console.error('[purgeArchivedVisitorName]',e);}
}

function clearVisitorSession(){
  localStorage.removeItem(VISITOR_AUTH_KEY);
  localStorage.removeItem(VISITOR_NAME_KEY);
}

function _extractVisitorPasswordHash(cfg){
  return VisitorAuthCore.extractPasswordHash(cfg);
}

function _loadVisitorPasswordHash(force){
  if(!force&&_visitorPasswordHashLoaded)return Promise.resolve(_visitorPasswordHashCache);
  if(!Db.ready()){
    return Promise.resolve(_visitorPasswordHashCache||VISITOR_DEFAULT_PASSWORD_HASH);
  }
  var revision=++_visitorPasswordHashRevision;
  return Db.get(VISITOR_AUTH_CONFIG_PATH)
    .then(function(snap){
      if(revision!==_visitorPasswordHashRevision){
        return _visitorPasswordHashCache||VISITOR_DEFAULT_PASSWORD_HASH;
      }
      var hash=_extractVisitorPasswordHash(snap&&snap.exists()?snap.val():null);
      if(hash)_visitorPasswordHashCache=hash;
      _visitorPasswordHashLoaded=true;
      return _visitorPasswordHashCache||VISITOR_DEFAULT_PASSWORD_HASH;
    })
    .catch(function(err){
      console.error('[visitor-auth/load-hash]',err);
      return _visitorPasswordHashCache||VISITOR_DEFAULT_PASSWORD_HASH;
    });
}

// Calcule le hash SHA-256 d'un mot de passe (retourne une Promise<string>).
function _hashPassword(password){
  var encoder=new TextEncoder();
  var data=encoder.encode(password);
  return crypto.subtle.digest('SHA-256',data).then(function(hash){
    return Array.from(new Uint8Array(hash))
      .map(function(b){return b.toString(16).padStart(2,'0');})
      .join('');
  });
}

function showVisitorGate(opts){
  opts=opts||{};
  _visitorGateHardLock=!!opts.hardLock;
  document.body.classList.toggle('visitor-lock',_visitorGateHardLock);
  var gate=document.getElementById('visitorGate');
  if(!gate)return;
  // Afficher le bouton de fermeture uniquement si déjà authentifié (changement de profil)
  var alreadyAuth=isVisitorAuthenticated()||isAdmin;
  gate.classList.toggle('can-close',!!alreadyAuth);
  // Carnet archivé : mot de passe seul, le prénom n'a plus d'usage (minimisation).
  var nameEl=document.getElementById('visitorNameInput');
  var nameField=nameEl?nameEl.closest('.visitor-field'):null;
  if(nameField)nameField.hidden=ARCHIVED;
  if(ARCHIVED)nameEl=null;
  // Pré-remplir le nom si déjà connu
  if(nameEl&&getVisitorName())nameEl.value=getVisitorName();
  var pwEl=document.getElementById('visitorPwInput');
  if(pwEl)pwEl.value='';
  var errEl=document.getElementById('visitorGateErr');
  if(errEl)errEl.classList.remove('vis');
  var cfg=window.TRIP_CONFIG||{};
  document.getElementById('visitorGateTitle').textContent=cfg.gateTitle||'Carnet de voyage';
  document.getElementById('visitorGateText').textContent=cfg.gateText||'';
  gate.classList.add('vis');
  _loadVisitorPasswordHash(false);
  setTimeout(function(){
    if(nameEl&&!nameEl.value)nameEl.focus();
    else if(pwEl)pwEl.focus();
  },100);
}

function closeVisitorGate(){
  if(_visitorGateHardLock&&!isVisitorAuthenticated()&&!isAdmin)return;
  var gate=document.getElementById('visitorGate');
  if(gate)gate.classList.remove('vis');
  _visitorGateHardLock=false;
  document.body.classList.remove('visitor-lock');
}

function _formatSuspiciousAlertMessage(attemptCount,reasonLabel,cleanName){
  return 'Alerte '+attemptCount+' essais · '+reasonLabel+' · '+cleanName;
}

function _trackSuspiciousVisitorAttempt(reason,name){
  var nowTs = Date.now();
  _visitorFailedAttempts = _visitorFailedAttempts.filter(function(ts){
    return Number.isFinite(ts) && (nowTs-ts) <= VISITOR_SUSPICIOUS_WINDOW_MS;
  });
  _visitorFailedAttempts.push(nowTs);
  if(_visitorFailedAttempts.length < VISITOR_SUSPICIOUS_THRESHOLD)return;
  if((nowTs-_visitorLastSuspiciousTrackTs) < VISITOR_SUSPICIOUS_COOLDOWN_MS)return;
  _visitorLastSuspiciousTrackTs = nowTs;
  var cleanName = typeof name==='string' ? name.trim() : '';
  if(cleanName.length>VISITOR_SUSPICIOUS_NAME_MAX_LENGTH){
    cleanName=cleanName.slice(0,VISITOR_SUSPICIOUS_NAME_MAX_LENGTH)+VISITOR_SUSPICIOUS_NAME_ELLIPSIS;
  }
  if(!cleanName)cleanName='inconnu';
  var reasonLabel = VISITOR_SUSPICIOUS_REASON_LABELS[reason] || 'activité suspecte';
  trackActivityEvent('visitor_suspicious',{
    name:_formatSuspiciousAlertMessage(_visitorFailedAttempts.length,reasonLabel,cleanName)
  });
}

function checkVisitorPw(){
  var nameEl=document.getElementById('visitorNameInput');
  var pwEl=document.getElementById('visitorPwInput');
  var errEl=document.getElementById('visitorGateErr');
  var name=nameEl&&!ARCHIVED?nameEl.value.trim():'';
  var password=pwEl?pwEl.value:'';

  if(errEl)errEl.classList.remove('vis');

  // Valider le nom en premier (sauf carnet archivé : mot de passe seul)
  var nameV=ARCHIVED?{ok:true}:Utils.validateVisitorName(name);
  if(!nameV.ok){
    _trackSuspiciousVisitorAttempt('invalid_name',name);
    if(errEl){errEl.textContent=nameV.error;errEl.classList.add('vis');}
    if(nameEl)nameEl.focus();
    return;
  }

  if(!password){
    if(pwEl)pwEl.focus();
    return;
  }

  Promise.all([_loadVisitorPasswordHash(true),_hashPassword(password)]).then(function(r){
    var expectedHash=r[0];
    var actualHash=r[1];
    if(!expectedHash){
      if(errEl){errEl.textContent='Aucun mot de passe n\'a encore été défini. Le propriétaire le choisit dans « Espace admin ».';errEl.classList.add('vis');}
      return;
    }
    if(actualHash===expectedHash){
      _visitorFailedAttempts=[];
      _visitorLastSuspiciousTrackTs=0;
      _setVisitorSession(name);
      _visitorActivityTracked=true;
      trackActivityEvent('visitor_login',{
        name:name
      });
      var gate=document.getElementById('visitorGate');
      if(gate)gate.classList.remove('vis');
      _visitorGateHardLock=false;
      document.body.classList.remove('visitor-lock');
      showToast(name?'Bienvenue, '+name+'.':'Bienvenue dans le carnet.','success');
      // Rafraîchir les formulaires de commentaire ouverts
      if(typeof patchStageComments==='function'){
        document.querySelectorAll('.comment-form-visitor').forEach(function(form){
          var dateEl=form.closest('[data-stage-date]');
          if(dateEl)patchStageComments(dateEl.dataset.stageDate);
        });
      }
    }else{
      _trackSuspiciousVisitorAttempt('bad_password',name);
      if(errEl){errEl.textContent='Mot de passe incorrect.';errEl.classList.add('vis');}
      if(pwEl){pwEl.value='';pwEl.focus();}
    }
  }).catch(function(err){
    console.error('[visitor-auth]',err);
    if(errEl){errEl.textContent='La vérification a échoué. Réessaie.';errEl.classList.add('vis');}
  });
}

function updateVisitorPassword(){
  if(!isAdmin)return;
  var pwEl=document.getElementById('profileVisitorPwNew');
  var confirmEl=document.getElementById('profileVisitorPwConfirm');
  var errEl=document.getElementById('profileVisitorPwErr');
  var saveBtn=document.getElementById('profileVisitorPwSave');
  var password=pwEl?pwEl.value:'';
  var passwordConfirm=confirmEl?confirmEl.value:'';
  if(errEl)errEl.classList.remove('vis');

  var validation=VisitorAuthCore.validatePasswordChange(password,passwordConfirm,{min:MIN_VISITOR_PASSWORD_LENGTH,max:MAX_VISITOR_PASSWORD_LENGTH});
  if(!validation.ok){
    if(errEl){errEl.textContent=validation.error;errEl.classList.add('vis');}
    if(validation.error.indexOf('correspondent pas')!==-1){if(confirmEl)confirmEl.focus();}
    else{if(pwEl)pwEl.focus();}
    return;
  }
  if(!Db.ready()){
    if(errEl){
      errEl.textContent='Le service ne répond pas. Réessaie plus tard.';
      errEl.classList.add('vis');
    }
    return;
  }

  if(saveBtn)saveBtn.disabled=true;
  _hashPassword(password).then(function(hash){
    // visitorAuth est en lecture publique : n'y écrire aucune donnée
    // personnelle (hash et date uniquement).
    var payload={
      passwordHash:hash,
      updatedAt:Date.now()
    };
    return Db.set(VISITOR_AUTH_CONFIG_PATH,payload).then(function(){
      _visitorPasswordHashRevision++;
      _visitorPasswordHashCache=hash;
      _visitorPasswordHashLoaded=true;
      if(pwEl)pwEl.value='';
      if(confirmEl)confirmEl.value='';
      showToast('Mot de passe visiteur mis à jour.','success');
    });
  }).catch(function(err){
    console.error('[visitor-auth/update]',err);
    if(errEl){
      errEl.textContent='Impossible de mettre à jour le mot de passe.';
      errEl.classList.add('vis');
    }
  }).finally(function(){
    if(saveBtn)saveBtn.disabled=false;
  });
}

// Enregistre un événement d'activité pour un visiteur déjà authentifié (retour sur l'app).
// Appelée une seule fois par chargement de page depuis init.js, après initialisation Firebase.
function trackReturningVisitor(){
  if(_visitorActivityTracked)return;
  if(!isVisitorAuthenticated())return;
  var name=getVisitorName();
  if(!name)return;
  _visitorActivityTracked=true;
  trackActivityEvent('visitor_login',{name:name});
}

// Raccourcis clavier dans le modal visiteur
function _initVisitorGateKeys(){
  var nameEl=document.getElementById('visitorNameInput');
  var pwEl=document.getElementById('visitorPwInput');
  if(nameEl){
    nameEl.addEventListener('keydown',function(e){
      if(e.key==='Enter'&&pwEl)pwEl.focus();
    });
  }
  if(pwEl){
    pwEl.addEventListener('keydown',function(e){
      if(e.key==='Enter')checkVisitorPw();
    });
  }
}
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',_initVisitorGateKeys);
}else{
  _initVisitorGateKeys();
}
