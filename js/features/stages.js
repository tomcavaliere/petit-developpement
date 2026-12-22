// stages.js
// Liste des journées (longueur du trait = distance), détail d'une journée,
// ajout, trace réelle, suppression et publication.

function renderStages(){
  var c=document.getElementById('stagesList');
  if(!c)return;
  var focused=document.activeElement&&c.contains(document.activeElement)?document.activeElement:null;
  // Le nom d'une nuit est en cours de saisie : ne pas effacer le champ.
  if(focused&&focused.tagName==='INPUT'&&!_nightDrag)return;
  var focusKey=focused?[focused.dataset.action,focused.dataset.arg||'',focused.dataset.arg2||'']:null;
  var road=trip.plan.mode!=='plan',html='';
  if(isAdmin&&road)html+='<div class="day-tools"><button class="btn" data-action="openManualStageModal">'+icon('plus')+'Ajouter une journée</button></div>';
  if(days.length){
    var longest=days.reduce(function(m,d){return Math.max(m,d.km);},1);
    html+='<ol class="day-list'+(days.some(function(d){return d.up;})?'':' no-ele')+'">'+days.map(function(d){return _dayHtml(d,longest);}).join('')+'</ol>';
  }
  if(isAdmin&&!road)html+='<button class="link" data-action="openManualStageModal">Ajouter une journée hors plan</button>';
  c.innerHTML=html;
  if(focusKey){
    var again=Array.from(c.querySelectorAll('[data-action="'+focusKey[0]+'"]')).find(function(el){
      return (el.dataset.arg||'')===focusKey[1]&&(el.dataset.arg2||'')===focusKey[2];
    });
    if(again)again.focus();
  }
  renderWeatherEntry();
}

function _dayHtml(d,longest){
  var open=d.date===selectedDay,ed=escAttr(d.date);
  return '<li class="day '+inkClass(d)+(isAhead(d)?' is-ahead':'')+'" id="day-'+ed+'">'+
    '<button class="day-row" data-action="selectDay" data-arg="'+ed+'" aria-expanded="'+open+'">'+
      '<i class="day-hl" style="--w:'+Math.max(.09,d.km/longest).toFixed(3)+'"></i>'+
      '<span class="day-n">'+d.n+'</span><span class="day-t">'+escHtml(dayTitle(d))+'</span>'+
      '<span class="day-km">'+kmLabel(d.km)+'</span>'+
      (d.up?'<span class="day-up">'+PlanCore.formatInt(d.up)+'\u00a0m</span>':'<span class="day-up"></span>')+
    '</button>'+(open?_dayDetailHtml(d):'')+'</li>';
}

function _dayDetailHtml(d){
  var ed=escAttr(d.date),plan=canEditPlan()&&d.cut>=0&&!d.ridden;
  var html='<div class="day-body"><p>'+JournalCore.formatJournalDateLabel(d.date)+(d.ridden?', roulée':', environ '+PlanCore.formatHours(d.hours)+' de selle')+
    (d.top!==null&&route.up?', point haut à '+PlanCore.formatInt(d.top)+'\u00a0m':'')+'</p>';
  if(d.bed)html+='<p class="night-name">'+icon('tent')+'<b>'+escHtml(d.bed.name)+'</b>'+(plan?'<button class="link" data-action="removeBed" data-arg="'+d.cut+'">Retirer</button>':'')+'</p>';
  if(d.rest)html+='<p>Repos le lendemain</p>';
  if(!isAdmin)return html+'</div>';
  if(plan){
    html+='<div class="stepper"><button class="btn-line" data-action="nudgeNight" data-arg="'+d.cut+'" data-arg2="-5" aria-label="Raccourcir la journée de 5 km">'+icon('minus')+'</button>5 km'+
      '<button class="btn-line" data-action="nudgeNight" data-arg="'+d.cut+'" data-arg2="5" aria-label="Allonger la journée de 5 km">'+icon('plus')+'</button></div>'+
      '<div class="night-name">'+icon('moon')+'<input type="text" value="'+escAttr(d.end)+'" placeholder="Nom de l\'étape" aria-label="Nom de l\'étape du jour '+d.n+'" maxlength="60" data-action="renameNight" data-event="change" data-arg="'+d.cut+'"></div>'+
      bedsHtml(d);
  }
  var today=Utils.localISODate();
  html+='<div class="day-tools">';
  if(d.ridden)html+='<button class="btn" data-action="openJournalEntry" data-arg="'+ed+'">'+icon('pencil')+'Écrire</button>';
  else if(d.date<=today)html+='<button class="btn" data-action="openManualStageModal" data-arg="'+ed+'">'+icon('check')+'Journée roulée</button>';
  if(plan&&_bedsFor!==d.date)html+='<button class="btn-line" data-action="findBeds" data-arg="'+ed+'">'+icon('tent')+'Où dormir</button>';
  html+='<button class="btn-line" data-action="exportDayGpx" data-arg="'+ed+'">'+icon('download')+'GPX du jour</button></div>';
  html+='<div class="day-links">';
  if(d.ridden){
    html+='<button class="link s-gpx" data-action="uploadGPX" data-arg="'+ed+'">'+(tracks[d.date]?'Remplacer la trace':'Ajouter la trace roulée')+'</button>'+
      (tracks[d.date]?'<button class="link" data-action="deleteGPX" data-arg="'+ed+'">Retirer la trace</button>':'')+
      '<button class="link danger" data-action="deleteStage" data-arg="'+ed+'">Effacer la journée</button>';
  }else if(plan){
    html+='<button class="link" data-action="toggleRest" data-arg="'+d.cut+'">'+(d.rest?'Retirer le jour de repos':'Ajouter un jour de repos')+'</button>';
  }
  return html+'</div></div>';
}

function scrollToDay(date){
  var el=document.getElementById('day-'+date);
  if(el)el.scrollIntoView({behavior:'smooth',block:'nearest'});
}

// ==== AJOUT D'UNE JOURNÉE ====
/** Fenêtre d'ajout. Avec une date : confirme la journée prévue à cette date. */
function openManualStageModal(date){
  if(!isAdmin)return;
  var planned=date?dayByDate(date):null,today=Utils.localISODate();
  var t=DaysCore.totals(days,route.km),left=Math.round(route.km-t.at);
  var km=planned?planned.km:Math.max(1,Math.min(left,t.avg||PlanCore.splitDays(route,PlanCore.suggestDays(route)).concat([{km:route.km}])[0].km));
  document.getElementById('modalBody').innerHTML=
    '<div class="box-head"><h2 id="stageModalTitle">'+(planned?'Jour '+planned.n+', c\'est fait':'Ajouter une journée')+'</h2>'+
      '<button class="btn-icon" data-action="closeModal" aria-label="Fermer">'+icon('x')+'</button></div>'+
    '<label for="manualStageDate">Date</label>'+
    '<input type="date" id="manualStageDate" max="'+today+'" value="'+escAttr(planned?date:(stages[today]?'':today))+'"'+(planned?' readonly':'')+' aria-describedby="manualStageErr">'+
    '<label for="manualStageKm">Kilomètres roulés sur la trace</label>'+
    '<input type="number" id="manualStageKm" inputmode="decimal" min="0" step="0.1" value="'+(Math.round(km*10)/10)+'" aria-describedby="manualStageErr">'+
    '<p class="field-err" id="manualStageErr" role="alert"></p>'+
    '<button class="btn" data-action="createManualStage">Surligner la journée</button>'+
    '<button class="link" id="manualStageGpx" data-action="uploadManualGpx">Importer plutôt la trace de mon GPS</button>';
  document.getElementById('stageModal').classList.add('vis');
}

function _manualError(msg){
  var el=document.getElementById('manualStageErr');
  el.textContent=msg;
  el.classList.toggle('vis',!!msg);
}

function _manualDate(){
  var dateISO=document.getElementById('manualStageDate').value.trim();
  var check=StagesCore.checkNewStageDate(dateISO,stages);
  _manualError(check.ok?'':check.error);
  return check.ok?dateISO:'';
}

function uploadManualGpx(){
  var date=_manualDate();
  if(!date)return;
  _pickFile('.gpx',function(file){closeModal();_processGPXFile(date,file);});
}

function createManualStage(){
  if(!isAdmin)return;
  var date=_manualDate();
  if(!date)return;
  var km=Number(document.getElementById('manualStageKm').value);
  if(!isFinite(km)||km<=0){_manualError('Indique combien de kilomètres tu as roulés.');return;}
  var ride=PlanCore.rideFrom(route,_kmReachedBefore(date),km,Date.now());
  if(ride.stage.kmDay<=0){_manualError('Tu es déjà au bout de la trace.');return;}
  _saveRide(date,ride.stage,ride.track).then(function(){
    closeModal();
    showToast('Jour surligné : '+kmLabel(ride.stage.kmDay)+'.','success');
  }).catch(function(err){
    console.error('[createManualStage]',err);
    _manualError('L\'enregistrement a échoué. Réessaie.');
  });
}

// Kilomètre de l'itinéraire où la journée commence (fin de la précédente roulée).
function _kmReachedBefore(date){
  return days.reduce(function(m,d){return d.ridden&&d.date<date?Math.max(m,d.to):m;},0);
}

// Écrit la journée, cale la nuit prévue sur l'arrivée réelle, recalcule les cumuls.
function _saveRide(date,stage,track){
  stages=Object.assign({},stages,{[date]:stage});
  tracks=_nextTracksSnapshot(date,track);
  return Promise.all([Db.set('stages/'+date,stage),Db.set('tracks/'+date,track)]).then(function(){
    refreshDays();
    var d=dayByDate(date),latest=days.every(function(x){return !x.ridden||x.date<=date;});
    if(d&&d.cut>=0&&canEditPlan()){
      trip.plan.cuts=PlanCore.settleCut(route,trip.plan.cuts,d.cut,d.to);
      saveTrip();
    }
    if(latest){
      var end=track.coords[track.coords.length-1];
      current={lat:end[0],lon:end[1],kmTotal:stage.kmTotal,kmDay:stage.kmDay,date:date,ts:Date.now()};
      Db.set('current',current).catch(function(err){console.error('[saveRide/current]',err);});
      Events.emit('state:current-changed');
    }
    selectedDay=date;
    Events.emit('state:stages-changed');
    return _applyKmRecompute(tracks);
  });
}

// ==== TRACE RÉELLE ====
function _pickFile(accept,cb){
  var input=document.createElement('input');
  input.type='file';
  input.accept=accept;
  input.addEventListener('change',function(){
    var file=input.files&&input.files[0];
    if(file)cb(file);
  });
  input.click();
}

// Ouvre le sélecteur de fichier GPX pour la date donnée.
function uploadGPX(date){
  if(!isAdmin)return;
  _pickFile('.gpx',function(file){_processGPXFile(date,file);});
}

// Lit, parse et enregistre la trace réelle d'une journée.
function _processGPXFile(date,file){
  file.text().then(function(xml){
    var gpx=GPSCore.parseGPX(xml);
    if(!gpx){showToast('Ce fichier ne contient pas de trace GPX lisible.','error');return null;}
    var track={coords:gpx.coords,kmDay:gpx.kmDay,elevGain:gpx.elevGain,ts:Date.now()};
    var end=gpx.coords[gpx.coords.length-1];
    var stage=Object.assign({note:'',published:false},stages[date]||{},
      {lat:end[0],lon:end[1],kmDay:gpx.kmDay,elevGain:gpx.elevGain,ts:Date.now()});
    stage.kmTotal=Math.round((StagesCore.kmBefore(stages,date)+gpx.kmDay)*10)/10;
    return _saveRide(date,stage,track).then(function(){
      showToast('Trace ajoutée : '+kmLabel(gpx.kmDay)+(gpx.elevGain?', '+PlanCore.formatInt(gpx.elevGain)+'\u00a0m de montée':'')+'.','success');
    });
  }).catch(function(err){
    console.error('[uploadGPX]',err);
    showToast('La trace n\'a pas pu être enregistrée.','error');
  });
}

// Retire la trace réelle d'une journée ; la position d'arrivée est conservée.
function deleteGPX(date){
  if(!isAdmin)return;
  Db.remove('tracks/'+date)
    .then(function(){
      tracks=_nextTracksSnapshot(date,null);
      return _applyKmRecompute(tracks);
    })
    .then(function(){showToast('Trace retirée. La journée suit maintenant l\'itinéraire prévu.','success');})
    .catch(function(err){
      console.error('[deleteGPX]',err);
      showToast('La trace n\'a pas pu être retirée.','error');
    });
}

// Recalcule kmDay/kmTotal de toutes les étapes et écrit les mises à jour
// dans /stages/{date} et /current.
function _applyKmRecompute(tracksSnapshot){
  var effectiveTracks=Utils.filterTracksByStages(tracksSnapshot||tracks,stages);
  var result=GPSCore.recomputeAllKm(stages,effectiveTracks,route.pts,route.cum);
  var writes=[];
  Object.keys(result.stageUpdates).forEach(function(d){
    var upd=result.stageUpdates[d];
    writes.push(
      Db.set('stages/'+d+'/kmDay',upd.kmDay),
      Db.set('stages/'+d+'/kmTotal',upd.kmTotal),
      Db.set('stages/'+d+'/elevGain',upd.elevGain)
    );
  });
  if(current)writes.push(Db.set('current/kmTotal',result.currentKmTotal));
  return Promise.all(writes);
}

function _nextTracksSnapshot(date,trackData){
  var next=Object.assign({},tracks||{});
  if(trackData)next[date]=trackData;else delete next[date];
  return next;
}

// ==== SUPPRESSION ====
function deleteStage(date){
  if(!isAdmin)return;
  confirmDialog({
    title:'Effacer cette journée ?',
    message:'Sa trace, son récit, ses photos et ses commentaires seront supprimés définitivement.',
    okLabel:'Effacer'
  }).then(function(ok){
    if(!ok)return;
    // Lire les meta médias AVANT de supprimer les nœuds RTDB : elles portent
    // les paths des fichiers Storage, sinon orphelins définitivement.
    _fetchStageStoragePaths(date)
      .then(function(storagePaths){
        _deleteStorageFiles(storagePaths);
        return Promise.all(STAGE_RTDB_NODES.map(function(node){
          return Db.remove(node+'/'+date);
        }));
      })
      .then(function(){
        stages=Object.assign({},stages);delete stages[date];
        tracks=_nextTracksSnapshot(date,null);
        return _currentFromLastDay(date);
      })
      .then(function(){
        Events.emit('state:stages-changed');
        Events.emit('state:journal-changed');
        Events.emit('state:current-changed');
      })
      .catch(function(err){
        console.error('[deleteStage]',err);
        showToast('La journée n\'a pas pu être effacée.','error');
      });
  });
}

// La position suit la dernière journée restante quand on efface la plus récente.
function _currentFromLastDay(deleted){
  if(!current||current.date!==deleted)return Promise.resolve();
  var last=Object.keys(stages).sort().pop(),s=last&&stages[last];
  current=s?{lat:s.lat,lon:s.lon,kmTotal:s.kmTotal||0,kmDay:s.kmDay||0,date:last,ts:Date.now()}:null;
  return current?Db.set('current',current):Db.remove('current');
}

// Nœuds RTDB indexés par date à supprimer avec une étape.
var STAGE_RTDB_NODES=['stages','journals','tracks','photos','videos','comments','bravos','commentLikes','commentReplies'];

function _fetchStageStoragePaths(date){
  return Promise.all([
    Db.get('photos/'+date),
    Db.get('videos/'+date)
  ]).then(function(snaps){
    var photosTree=snaps[0]&&snaps[0].exists()?snaps[0].val():null;
    var videosTree=snaps[1]&&snaps[1].exists()?snaps[1].val():null;
    return StagesCore.collectStageStoragePaths(date,photosTree,videosTree);
  });
}

// Best effort : un échec Storage ne bloque pas la suppression RTDB.
function _deleteStorageFiles(paths){
  paths.forEach(function(p){
    window._fbDeleteObject(window._fbStorageRef(window._fbStorage,p))
      .catch(function(err){
        console.error('[deleteStage] storage delete failed '+p,err);
        showToast('Un fichier média n\'a pas pu être supprimé du stockage.','warn');
      });
  });
}

// ==== CARNET ====
function openJournalEntry(date){
  if(!isAdmin)return;
  if(stages[date]&&stages[date].journalDeleted){
    delete stages[date].journalDeleted;
    Db.remove('stages/'+date+'/journalDeleted')
      .catch(function(err){ console.error('[openJournalEntry]',err); });
  }
  journalDirty=true;
  navigateToJournalEntry(date);
}
function publishDay(date){
  if(!isAdmin)return;
  var pub=!(stages[date]&&stages[date].published);
  Db.set('stages/'+date+'/published',pub)
    .catch(function(err){
      console.error('[publishDay]',err);
      showToast('La publication a échoué.','error');
    });
  // Optimistic UI
  if(stages[date])stages[date].published=pub;
  var entry=document.querySelector('#journalList .journal-entry[data-date="'+date+'"]');
  if(entry)syncPublishState(entry,pub);
}
function deleteJournalEntry(date){
  if(!isAdmin)return;
  confirmDialog({
    title:'Effacer le récit ?',
    message:'Le texte de cette journée sera supprimé. La trace et les kilomètres restent.',
    okLabel:'Effacer'
  }).then(function(ok){
    if(!ok)return;
    Promise.all([
      Db.remove('journals/'+date),
      Db.set('stages/'+date+'/journalDeleted',true)
    ]).then(function(){
      if(stages[date])stages[date].journalDeleted=true;
      Events.emit('state:journal-changed');
    }).catch(function(err){ console.error('[deleteJournalEntry]',err); });
  });
}
