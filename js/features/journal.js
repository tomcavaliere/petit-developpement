// journal.js
// Journal rendering, save/flush, Firebase subscriptions,
// text preloading, lazy media loading, bravos, and visitor ID.

// ==== JOURNAL SAVE ====
// Called via event delegation on <textarea data-event="input">.
// Signature: (arg, _arg2, el) — reads the current value from the element.
var MIN_JOURNAL_TEXTAREA_HEIGHT=70;
var COLLECTION_SNAPSHOT_TTL_MS=2*60*1000;
var STAGE_CONTENT_SNAPSHOT_TTL_MS=10*60*1000;
var STAGE_CONTENT_KEYS=['photos','videos','comments','bravos','commentLikes','commentReplies'];
var _stagesFetchedAt=0;
var _journalsFetchedAt=0;
var _stagesFetchPromise=null;
var _journalsFetchPromise=null;
var _stageContentFetchedAt={};
var _stageContentPending={};

/**
 * Autosize a journal textarea so all text stays visible without inner scrolling.
 * @param {HTMLTextAreaElement|null|undefined} ta
 * @returns {void}
 */
function resizeJournalTextarea(ta){
  if(!ta)return;
  ta.style.height='auto';
  ta.style.height=Math.max(ta.scrollHeight,MIN_JOURNAL_TEXTAREA_HEIGHT)+'px';
}

function _persistPendingJournal(date){
  if(_journalSaveInflight[date])return _journalSaveInflight[date];
  if(!Object.prototype.hasOwnProperty.call(_journalPendingDrafts,date))return Promise.resolve();
  if(!isOnline||!Db.ready())return Promise.resolve();
  var text=typeof _journalPendingDrafts[date]==='string'?_journalPendingDrafts[date]:'';
  _journalSaveInflight[date]=Db.set('journals/'+date,text)
    .catch(function(err){
      console.error('[persistJournal]',err);
      showToast('Texte non enregistré. Nouvel essai au retour du réseau.','error',6000);
      queueWrite('journals/'+date,text);
    })
    .finally(function(){
      delete _journalSaveInflight[date];
      if(_journalPendingDrafts[date]===text)delete _journalPendingDrafts[date];
      if(Object.prototype.hasOwnProperty.call(_journalPendingDrafts,date))_persistPendingJournal(date);
    });
  return _journalSaveInflight[date];
}

function onJournalInput(date, _arg2, el){
  if(!isAdmin)return;
  resizeJournalTextarea(el);
  var text=el&&typeof el.value==='string'?el.value:'';
  journals[date]=text;
  scheduleLocalCacheSave();
  _journalPendingDrafts[date]=text;
  if(!isOnline||!Db.ready())return;
  _persistPendingJournal(date);
}

function flushJournals(){
  Object.keys(_journalPendingDrafts).forEach(function(date){
    var text=typeof _journalPendingDrafts[date]==='string'?_journalPendingDrafts[date]:(journals[date]||'');
    if(!isOnline||!Db.ready()||_journalSaveInflight[date]){
      queueWrite('journals/'+date,text);
      return;
    }
    _persistPendingJournal(date);
  });
}

function _isFreshFetch(lastTs, ttlMs){
  return Number.isFinite(lastTs)&&lastTs>0&&(Date.now()-lastTs)<ttlMs;
}

function _mergeRemoteJournalsWithPendingDrafts(remoteData){
  return JournalCore.mergeRemoteWithDrafts(remoteData,_journalPendingDrafts,journals);
}

function _ensureStageContentMeta(date){
  if(!_stageContentFetchedAt[date])_stageContentFetchedAt[date]={};
  return _stageContentFetchedAt[date];
}

function _ensureStageContentPending(date){
  if(!_stageContentPending[date])_stageContentPending[date]={};
  return _stageContentPending[date];
}

function _markStageContentFetched(date, key){
  _ensureStageContentMeta(date)[key]=Date.now();
}

function _isStageContentLoaded(date, key){
  var meta=_stageContentFetchedAt[date];
  return !!(meta&&meta[key]);
}

function _isStageContentFresh(date, key){
  var meta=_stageContentFetchedAt[date];
  return !!(meta&&_isFreshFetch(meta[key],STAGE_CONTENT_SNAPSHOT_TTL_MS));
}

function _setStageContentPending(date, key, promise){
  _ensureStageContentPending(date)[key]=promise;
}

function _getStageContentPending(date, key){
  var pending=_stageContentPending[date];
  return pending?pending[key]:null;
}

function _clearStageContentPending(date, key){
  var pending=_stageContentPending[date];
  if(!pending)return;
  delete pending[key];
  if(!Object.keys(pending).length)delete _stageContentPending[date];
}

function _isStageFullyHydrated(date){
  return STAGE_CONTENT_KEYS.every(function(key){
    return _isStageContentLoaded(date,key);
  });
}

function _cleanupRemovedStageContent(){
  var knownDates=stages&&typeof stages==='object'?stages:{};
  Object.keys(_stageContentFetchedAt).forEach(function(date){
    if(Object.prototype.hasOwnProperty.call(knownDates,date))return;
    [photosUnsub, videosUnsub, commentsUnsub, bravosUnsub, commentLikesUnsub, commentRepliesUnsub].forEach(function(map){
      var unsub=map[date];
      if(typeof unsub==='function')unsub();
      delete map[date];
    });
    delete photos[date];
    delete videos[date];
    delete comments[date];
    delete commentLikes[date];
    delete commentReplies[date];
    delete bravosByDate[date];
    delete _stageContentFetchedAt[date];
    delete _stageContentPending[date];
  });
}

function teardownStageContentSubscriptions(){
  [photosUnsub, videosUnsub, commentsUnsub, bravosUnsub, commentLikesUnsub, commentRepliesUnsub].forEach(function(map){
    Object.values(map).forEach(function(unsub){
      if(typeof unsub==='function')unsub();
    });
  });
  photosUnsub={};
  videosUnsub={};
  commentsUnsub={};
  bravosUnsub={};
  commentLikesUnsub={};
  commentRepliesUnsub={};
}

function _mergePendingComments(date, incoming){
  var merged=Object.assign({},incoming&&typeof incoming==='object'?incoming:{});
  var existing=comments[date];
  if(!existing||typeof existing!=='object')return merged;
  Object.keys(existing).forEach(function(id){
    var comment=existing[id];
    if(comment&&comment._pending&&!merged[id]){
      merged[id]=comment;
    }
  });
  return merged;
}

function _fetchStagesSnapshot(force){
  if(!Db.ready())return Promise.resolve(stages);
  if(_stagesFetchPromise)return _stagesFetchPromise;
  if(!force&&Object.keys(stages||{}).length&&_isFreshFetch(_stagesFetchedAt,COLLECTION_SNAPSHOT_TTL_MS)){
    return Promise.resolve(stages);
  }
  _stagesFetchPromise=Db.get('stages')
    .then(function(snap){
      stages=snap.val()||{};
      _stagesFetchedAt=Date.now();
      saveLocalCache();
      Events.emit('state:stages-changed');
      return stages;
    })
    .catch(function(err){
      console.error('[get/stages]',err);
      showToast('Les étapes n\'ont pas pu se charger.','error');
      return stages;
    })
    .finally(function(){
      _stagesFetchPromise=null;
    });
  return _stagesFetchPromise;
}

function _fetchJournalsSnapshot(force){
  if(!Db.ready())return Promise.resolve(journals);
  if(_journalsFetchPromise)return _journalsFetchPromise;
  if(!force&&Object.keys(journals||{}).length&&_isFreshFetch(_journalsFetchedAt,COLLECTION_SNAPSHOT_TTL_MS)){
    return Promise.resolve(journals);
  }
  _journalsFetchPromise=Db.get('journals')
    .then(function(snap){
      journals=_mergeRemoteJournalsWithPendingDrafts(snap.val());
      _journalsFetchedAt=Date.now();
      saveLocalCache();
      Events.emit('state:journal-changed');
      return journals;
    })
    .catch(function(err){
      console.error('[get/journals]',err);
      showToast('Le carnet n\'a pas pu se charger.','error');
      return journals;
    })
    .finally(function(){
      _journalsFetchPromise=null;
    });
  return _journalsFetchPromise;
}

// ==== FIREBASE SUBSCRIPTIONS ====
function initFirebase(){
  if(!Db.ready())return;
  if(_unsubCurrent)_unsubCurrent();
  _unsubCurrent=Db.on('current',function(snap){
    current=snap.val();
    Events.emit('state:current-changed');
    saveLocalCache();
    setSyncDot(isOnline?'online':'offline');
  });
  // Charger /tracks dès le bootstrap pour afficher les tracés GPX
  // sur la carte sans devoir ouvrir l'onglet Carnet.
  if(_unsubTracks)_unsubTracks();
  _unsubTracks=Db.on('tracks',function(snap){
    tracks=snap.val()||{};
    Events.emit('state:tracks-changed');
  });
}

function openCarnetTab(){
  if(!Db.ready())return;
  if(isAdmin){
    if(!_unsubStages){
      _unsubStages=Db.on('stages',function(snap){
        stages=snap.val()||{};
        _stagesFetchedAt=Date.now();
        saveLocalCache();
        Events.emit('state:stages-changed');
      });
    }
    if(!_unsubJournals){
      _unsubJournals=Db.on('journals',function(snap){
        journals=_mergeRemoteJournalsWithPendingDrafts(snap.val());
        _journalsFetchedAt=Date.now();
        saveLocalCache();
        Events.emit('state:journal-changed');
      },function(err){
        console.error('[onValue/journals]',err);
        showToast('Le carnet n\'a pas pu se charger.','error');
      });
    }
    return;
  }
  if(_unsubStages){_unsubStages();_unsubStages=null;}
  if(_unsubJournals){_unsubJournals();_unsubJournals=null;}
  teardownStageContentSubscriptions();
  _fetchStagesSnapshot(false);
  _fetchJournalsSnapshot(false);
}

// ==== BRAVOS ====
// Identifiant visiteur (bravos, likes) : posé sur l'appareil uniquement quand
// le visiteur écrit, jamais au simple affichage (RGPD / art. 82 loi I&L).
var VISITOR_ID_KEY='ev1_visitor_id';
// Démo : identifiant en mémoire, jamais persisté (isolation du localStorage réel).
var DEMO_VISITOR_ID='v_demo_visitor';

/**
 * Identifiant visiteur existant, sans en créer (rendu : bravo déjà donné, like).
 * @returns {string} '' si le visiteur n'a jamais écrit.
 */
function peekVisitorId(){
  if(!window.SHARED_MODE)return DEMO_VISITOR_ID;
  return localStorage.getItem(VISITOR_ID_KEY)||'';
}

/**
 * Identifiant visiteur, créé au premier bravo / like / réponse.
 * @returns {string}
 */
function getVisitorId(){
  var id=peekVisitorId();
  if(!id){
    id=crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
    localStorage.setItem(VISITOR_ID_KEY,id);
  }
  return id;
}

/**
 * Carnet archivé : plus aucune écriture visiteur, l'identifiant n'a plus
 * d'usage — on le retire des appareils qui l'avaient reçu pendant le voyage.
 */
function purgeArchivedVisitorId(){
  if(!ARCHIVED)return;
  try{localStorage.removeItem(VISITOR_ID_KEY);}
  catch(e){console.error('[purgeArchivedVisitorId]',e);}
}

function _saveVisitorProfile(vid){
  if(visitorWritesDisabled())return;
  if(!Db.ready())return;
  if(!vid)return;
  var name=getVisitorName();
  if(!name){
    console.warn('[visitorProfiles/set] missing visitor name');
    return;
  }
  var payload={name:name,ts:Date.now()};
  visitorProfiles[vid]=payload;
  Db.set('visitorProfiles/'+vid,payload).catch(function(err){
    console.error('[visitorProfiles/set]',err);
  });
}

function _visitorIdFallbackLabel(visitorId){
  return 'ID '+String(visitorId||'').slice(0,8);
}

function _resolveVisitorNameById(visitorId){
  var known=visitorProfiles[visitorId];
  if(known&&typeof known.name==='string'&&known.name.trim()){
    return Promise.resolve(known.name.trim());
  }
  if(!Db.ready()){
    return Promise.resolve(_visitorIdFallbackLabel(visitorId));
  }
  return Db.get('visitorProfiles/'+visitorId)
    .then(function(snap){
      var data=snap&&snap.exists()?snap.val():null;
      var name=data&&typeof data.name==='string'?data.name.trim():'';
      if(name){
        visitorProfiles[visitorId]={name:name,ts:data&&data.ts?data.ts:0};
        return name;
      }
      return _visitorIdFallbackLabel(visitorId);
    })
    .catch(function(err){
      console.error('[visitorProfiles/get]',err);
      return _visitorIdFallbackLabel(visitorId);
    });
}

function addBravo(date){
  if(visitorWritesDisabled())return;
  var vid=getVisitorId();
  _saveVisitorProfile(vid);
  if(!bravosByDate[date])bravosByDate[date]={};
  if(bravosByDate[date][vid]){
    patchBravos(date,bravosByDate[date]);
    return;
  }
  bravosByDate[date][vid]=true;
  _markStageContentFetched(date,'bravos');
  patchBravos(date,bravosByDate[date]);
  Db.set('bravos/'+date+'/'+vid,true).catch(function(err){
    console.error('[addBravo]',err);
    if(bravosByDate[date])delete bravosByDate[date][vid];
    patchBravos(date,bravosByDate[date]||{});
  });
}

function showBravosList(date){
  if(!isAdmin)return;
  var bravos=bravosByDate[date]||{};
  var ids=Object.keys(bravos);
  if(!ids.length){
    showToast('Pas encore de bravo pour cette journée.','info');
    return;
  }
  Promise.all(ids.map(_resolveVisitorNameById)).then(function(names){
    showToast(names.length+' bravo'+(names.length>1?'s':'')+' : '+names.join(', '),'info',7000);
  }).catch(function(err){
    console.error('[showBravosList]',err);
    showToast('La liste des bravos n\'a pas pu se charger.','error');
  });
}

function patchBravos(date, bravosData){
  var entry=document.querySelector('#journalList .journal-entry[data-date="'+date+'"]');
  if(!entry)return;
  bravosByDate[date]=bravosData||{};
  var count=JournalCore.countBravos(bravosData);
  var voted=JournalCore.hasVoted(bravosData,peekVisitorId());
  var countEl=entry.querySelector('.j-bravo-count');
  var btn=entry.querySelector('.j-bravo-btn');
  if(countEl)countEl.innerHTML=count?_tallySvg(count)+'<span>'+count+(btn?'':' bravo'+(count>1?'s':''))+'</span>':'';
  if(btn){
    btn.disabled=voted;
    btn.textContent=voted?'Bravo envoyé':'Bravo !';
  }
}

// Bâtons comptés par cinq, tracés au surligneur de la journée (60 au plus).
function _tallySvg(count){
  var n=Math.min(count,60),x=4,out='';
  for(var i=1;i<=n;i++){
    if(i%5===0){out+='<path d="M'+(x-34)+' 27L'+(x-1)+' 7"/>';x+=9;}
    else{out+='<path d="M'+(x+i%2)+' 4L'+(x-1+i%3)+' 30"/>';x+=8;}
  }
  return '<svg class="tally" width="'+x+'" height="34" viewBox="0 0 '+x+' 34" aria-hidden="true">'+out+'</svg>';
}

function _removeSkeleton(date){
  var sk=document.querySelector('.j-skeleton[data-skeleton-for="'+date+'"]');
  if(sk&&sk.parentNode)sk.parentNode.removeChild(sk);
}

function _applyStageContentSnapshot(date, key, snap){
  var raw=snap&&snap.exists()?snap.val():null;
  if(key==='photos'){
    photos[date]=raw||{};
    patchMedia(date);
  }else if(key==='videos'){
    videos[date]=raw||{};
    patchMedia(date);
  }else if(key==='comments'){
    comments[date]=_mergePendingComments(date,raw);
    saveCommentsCache(date,comments[date]);
    patchStageComments(date);
  }else if(key==='bravos'){
    patchBravos(date,Object.assign({},raw||{},bravosByDate[date]||{}));
  }else if(key==='commentLikes'){
    commentLikes[date]=raw||{};
    patchStageComments(date);
  }else if(key==='commentReplies'){
    commentReplies[date]=raw||{};
    patchStageComments(date);
  }
  _markStageContentFetched(date,key);
  if(_isStageFullyHydrated(date))_removeSkeleton(date);
}

function _stageUnsubMap(key){
  if(key==='photos')return photosUnsub;
  if(key==='videos')return videosUnsub;
  if(key==='comments')return commentsUnsub;
  if(key==='bravos')return bravosUnsub;
  if(key==='commentLikes')return commentLikesUnsub;
  if(key==='commentReplies')return commentRepliesUnsub;
  return null;
}

function _loadStageNode(date, key, path, errContext){
  if(!Db.ready())return;
  if(isAdmin){
    var unsubMap=_stageUnsubMap(key);
    if(unsubMap&&unsubMap[date])return;
    if(unsubMap){
      unsubMap[date]=Db.on(path,function(snap){
        _applyStageContentSnapshot(date,key,snap);
      },function(err){
        console.error(errContext,err);
      });
    }
    return;
  }
  if(_isStageContentFresh(date,key))return;
  var pending=_getStageContentPending(date,key);
  if(pending)return;
  var promise=Db.get(path)
    .then(function(snap){
      _applyStageContentSnapshot(date,key,snap);
    })
    .catch(function(err){
      console.error(errContext,err);
    })
    .finally(function(){
      _clearStageContentPending(date,key);
    });
  _setStageContentPending(date,key,promise);
}

function loadStageContent(date){
  if(!Db.ready())return;
  if(_isStageFullyHydrated(date)&&STAGE_CONTENT_KEYS.every(function(key){
    return _isStageContentFresh(date,key);
  })){
    _removeSkeleton(date);
    return;
  }
  _loadStageNode(date,'photos','photos/'+date,'[get/photos]');
  _loadStageNode(date,'videos','videos/'+date,'[get/videos]');
  _loadStageNode(date,'comments','comments/'+date,'[get/comments]');
  _loadStageNode(date,'bravos','bravos/'+date,'[get/bravos]');
  _loadStageNode(date,'commentLikes','commentLikes/'+date,'[get/commentLikes]');
  _loadStageNode(date,'commentReplies','commentReplies/'+date,'[get/commentReplies]');
}

function observeJournalEntries(){
  if(!('IntersectionObserver' in window)){
    document.querySelectorAll('#journalList .journal-entry').forEach(function(entry){
      if(entry.dataset.date)loadStageContent(entry.dataset.date);
    });
    return;
  }
  photoObserver=new IntersectionObserver(function(entries){
    entries.forEach(function(obs){
      if(obs.isIntersecting){
        var date=obs.target.dataset.date;
        if(date)loadStageContent(date);
      }
    });
  },{rootMargin:'200px'});
  document.querySelectorAll('#journalList .journal-entry').forEach(function(entry){
    photoObserver.observe(entry);
  });
}

function showMoreJournalEntries(){
  journalVisibleCount=Number.MAX_SAFE_INTEGER;
  renderJournal();
}

// ==== JOURNAL RENDER ====
/** Texte du récit en paragraphes ; les sauts de ligne sont conservés. */
function _storyHtml(txt){
  return txt.trim().split(/\n{2,}/).map(function(p){
    return '<p>'+escHtml(p).replace(/\n/g,'<br>')+'</p>';
  }).join('');
}

/** Profil de la journée ; rien si l'itinéraire est plat ou sans altitude. */
function _profileHtml(d){
  if(!route.ele||d.to-d.from<1)return '';
  var a=PlanCore.indexAtKm(route,d.from),b=PlanCore.indexAtKm(route,d.to);
  var lo=Infinity,hi=-Infinity;
  for(var i=a;i<=b;i++){lo=Math.min(lo,route.ele[i]);hi=Math.max(hi,route.ele[i]);}
  if(hi-lo<120)return '';
  var pts=[],n=240,tall=84*Math.min(1,(hi-lo)/700);
  for(var k=0;k<=n;k++){
    var z=route.ele[PlanCore.indexAtKm(route,d.from+(d.to-d.from)*k/n)];
    pts.push([k/n*600,100-12-(z-lo)/(hi-lo)*tall]);
  }
  var line=_path(pts);
  return '<svg class="j-profile" viewBox="0 0 600 102" preserveAspectRatio="none" aria-hidden="true">'+
    '<path d="'+line+'L600 101L0 101Z" fill="'+inkHex(d)+'"/>'+
    '<path d="'+line+'M0 101H600" fill="none" stroke="#12161C" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
}

function syncPublishState(entry,pub){
  var badge=entry.querySelector('.j-pub-badge'),btn=entry.querySelector('.j-pub-btn');
  if(badge){badge.textContent=pub?'Publié':'Brouillon';badge.classList.toggle('is-pub',pub);}
  if(btn)btn.textContent=pub?'Repasser en brouillon':'Publier';
}

function _entryHtml(date,d){
  var ed=escAttr(date),txt=journals[date]||'',when=JournalCore.formatJournalDateLabel(date);
  var titled=(stages[date]&&stages[date].note)||DaysCore.routeLabel(d);
  var html='<h2 class="j-title"><span>'+escHtml(titled||when)+'</span>'+(isNewDay(date)?' <b class="j-new">Nouveau</b>':'')+'</h2>'+
    '<p class="j-meta">Jour '+d.n+(titled?', '+when:'')+'<br><span>'+kmLabel(d.km)+(d.up?', '+PlanCore.formatInt(d.up)+'\u00a0m de montée':'')+
    (d.top!==null&&route.up?', point haut à '+PlanCore.formatInt(d.top)+'\u00a0m':'')+'</span></p>'+_profileHtml(d);
  if(isAdmin)html+='<textarea class="j-ta" id="story-'+ed+'" placeholder="Raconte ta journée" aria-label="'+escAttr('Récit du '+when)+'" maxlength="'+Utils.LIMITS.JOURNAL_TEXT+'" data-action="onJournalInput" data-event="input" data-arg="'+ed+'">'+escHtml(txt)+'</textarea>';
  else if(txt)html+='<div class="j-text">'+_storyHtml(txt)+'</div>';
  if(!_isStageFullyHydrated(date))html+='<div class="j-skeleton" data-skeleton-for="'+ed+'"><div></div><div></div><div></div></div>';
  html+=renderMediaHtml(date);
  if(isAdmin){
    html+='<div class="j-add">'+
      '<button class="btn-line" id="photos-add-'+ed+'" data-action="uploadPhoto" data-arg="'+ed+'">'+icon('camera')+'<span>Photo</span></button>'+
      '<button class="btn-line" id="videos-add-'+ed+'" data-action="uploadVideo" data-arg="'+ed+'">'+icon('video')+'<span>Vidéo</span></button></div>';
  }
  if(hasReaders()){
    html+='<div class="j-bravos">'+(isAdmin?'<button class="j-bravo-count" data-action="showBravosList" data-arg="'+ed+'" aria-label="Voir qui a dit bravo"></button>'
      :(visitorWritesDisabled()?'':'<button class="btn j-bravo-btn" data-action="addBravo" data-arg="'+ed+'">Bravo !</button>')+'<span class="j-bravo-count"></span>')+'</div>';
  }
  if(isAdmin){
    html+='<div class="j-actions">'+
      (hasReaders()?'<span class="j-pub-badge"></span><button class="btn-line j-pub-btn" data-action="publishDay" data-arg="'+ed+'"></button>':'')+
      '<button class="link danger" data-action="deleteJournalEntry" data-arg="'+ed+'">Effacer le récit</button></div>';
  }
  return html+(hasReaders()?renderStageCommentsHtml(date):'');
}

function renderJournal(){
  if(photoObserver)photoObserver.disconnect();
  _cleanupRemovedStageContent();
  var c=document.getElementById('journalList');
  var savedDrafts=captureTextareaDrafts(c);
  // Un récit en cours d'écriture vit déjà dans journals : rien à reporter.
  Object.keys(savedDrafts.drafts).forEach(function(id){if(id.indexOf('story-')===0)delete savedDrafts.drafts[id];});
  c.innerHTML='';
  var dates=filterVisibleJournalDates(stages,isAdmin);
  var visibleDates=dates.slice(0,journalVisibleCount);
  prepareSeenDays(dates);
  renderDayStrip(dates);
  if(!visibleDates.length){
    c.innerHTML='<div class="empty"><p>'+(isAdmin
      ?'Ton carnet s\'ouvre avec ta première journée roulée. Le soir, surligne-la dans les étapes, puis raconte-la ici.'
      :'Aucune journée publiée pour le moment.')+'</p>'+
      (isAdmin?'<button class="btn" data-action="switchTab" data-arg="stages">Aller aux étapes</button>':'')+'</div>';
    return;
  }
  if(visitorWritesDisabled()){
    c.innerHTML='<p class="archive-note">Voyage terminé : le carnet se lit, il ne se modifie plus.</p>';
  }
  visibleDates.forEach(function(date){
    var d=dayByDate(date);
    if(!d)return;
    var entry=document.createElement('article');
    entry.className='journal-entry '+inkClass(d);
    entry.dataset.date=date;
    entry.innerHTML=_entryHtml(date,d);
    c.appendChild(entry);
    syncPublishState(entry,!!(stages[date]&&stages[date].published));
    patchBravos(date,bravosByDate[date]);
    _syncPhotoUploadUi(date);
  });
  c.querySelectorAll('.j-ta').forEach(resizeJournalTextarea);
  if(dates.length>visibleDates.length){
    var remaining=dates.length-visibleDates.length;
    var moreWrap=document.createElement('div');
    moreWrap.className='load-more-wrap';
    moreWrap.innerHTML='<button class="btn-line" data-action="showMoreJournalEntries">'+
      (remaining>1?'Lire les '+remaining+' journées précédentes':'Lire la journée précédente')+'</button>';
    c.appendChild(moreWrap);
  }
  restoreTextareaDrafts(c,savedDrafts);
  observeJournalEntries();
  observeSeenDays();
  syncDayStrip();
}
