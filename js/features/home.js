// home.js
// Accueil : importer un GPX (bouton ou glisser-déposer), rouvrir un voyage
// enregistré, voir l'exemple, suivre un carnet partagé.

var GPX_MAX_BYTES=60*1024*1024;

function initHome(){
  document.body.dataset.tab='home';
  loadScript('js/data/home-route.js').then(function(){
    route=PlanCore.buildRoute(window.HOME_ROUTE);
    trip.places=[];
    // Six journées déjà surlignées sur dix : le principe se comprend sans texte.
    days=PlanCore.daysFromCuts(route,PlanCore.splitDays(route,10)).slice(0,6);
    days[5].to-=days[5].km*.4;
    days.forEach(function(d){d.ridden=true;d.date=String(d.n);d.coords=null;});
    initMap({still:true});
    days.forEach(function(d){
      _dayLines(d).forEach(function(line){
        L.polyline(line,{color:inkHex(d),weight:isWide()?20:16,lineCap:'butt',lineJoin:'round',pane:'days',interactive:false,className:'day-line'}).addTo(tracksLayer);
      });
    });
    new ResizeObserver(function(){map.invalidateSize({animate:false});fitRoute();}).observe(document.getElementById('map'));
    playImport();
  }).catch(function(err){console.error('[home]',err);});
  document.getElementById('sharedLink').hidden=!window.TRIP_CONFIG.firebase;
  renderSavedTrips();
  _initDrop();
}

function renderSavedTrips(){
  TripStore.list().then(function(list){
    var box=document.getElementById('homeTrips');
    box.innerHTML=!list.length?'':'<h2>Mes voyages</h2>'+list.map(function(t){
      var id=escAttr(t.id);
      return '<div class="trip-row"><button class="open" data-action="openSavedTrip" data-arg="'+id+'"><b>'+escHtml(t.name)+'</b>'+
        '<span>'+PlanCore.formatInt(t.km)+'\u00a0km'+(t.days?', '+t.days+(t.days>1?' journées roulées':' journée roulée'):'')+'</span></button>'+
        '<button class="btn-icon" data-action="removeSavedTrip" data-arg="'+id+'" aria-label="Supprimer '+escAttr(t.name)+'">'+icon('trash')+'</button></div>';
    }).join('');
  }).catch(function(err){console.error('[home/list]',err);});
}

function openSavedTrip(id){
  TripStore.setOpen(id);
  reloadIntoTrip();
}

function removeSavedTrip(id){
  confirmDialog({title:'Supprimer ce voyage ?',message:'L\'itinéraire, le carnet et les photos seront effacés de cet appareil. Il n\'existe pas de copie ailleurs.',okLabel:'Supprimer'})
    .then(function(ok){
      if(!ok)return;
      return TripStore.remove(id).then(renderSavedTrips);
    }).catch(function(err){
      console.error('[home/remove]',err);
      showToast('Le voyage n\'a pas pu être supprimé.','error');
    });
}

function openSharedTrip(){
  if(location.hash==='#carnet')location.reload();else location.hash='#carnet';
}

// ==== IMPORT ====
function pickGpx(){
  _pickFile('.gpx,application/gpx+xml',importGpx);
}

function _importError(msg){
  var el=document.getElementById('homeErr');
  el.textContent=msg;
  el.classList.toggle('vis',!!msg);
}

/**
 * Lit un GPX, propose un découpage et ouvre le nouveau voyage.
 * @param {File} file
 * @returns {Promise<void>}
 */
function importGpx(file){
  _importError('');
  if(file.size>GPX_MAX_BYTES){_importError('Ce fichier est trop lourd (60 Mo au plus).');return Promise.resolve();}
  return file.text().then(function(xml){
    var gpx=GpxCore.parseRoute(xml);
    if(!gpx.ok){_importError(gpx.error);return;}
    var r=PlanCore.buildRoute(gpx.pts,gpx.breaks);
    if(r.km<1){_importError('Cette trace fait moins d\'un kilomètre : rien à découper.');return;}
    var mode=PlanCore.suggestMode(r);
    var places=PlanCore.projectPlaces(r,gpx.places,3);
    var tree={trip:{
      name:GpxCore.tripName(gpx.name,file.name),riders:['Moi'],
      places:places,
      plan:{mode:mode,start:Utils.localISODate(),cuts:PlanCore.snapCuts(r,PlanCore.splitDays(r,PlanCore.suggestDays(r)),places)}
    }};
    return TripStore.create({pts:gpx.pts,breaks:gpx.breaks},tree).then(function(){
      // Demande au navigateur de ne pas purger les voyages quand la place manque.
      if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(e){console.warn('[home/persist]',e);});
      reloadIntoTrip('#nouveau');
    });
  }).catch(function(err){
    console.error('[import]',err);
    _importError('Ce navigateur refuse d\'enregistrer le voyage. En navigation privée, essaie une fenêtre normale.');
  });
}

function _initDrop(){
  var zone=document.getElementById('dropZone');
  function hasFile(e){return e.dataTransfer&&Array.from(e.dataTransfer.types).indexOf('Files')!==-1;}
  document.addEventListener('dragover',function(e){if(hasFile(e)){e.preventDefault();zone.hidden=false;}});
  document.addEventListener('dragleave',function(e){if(!e.relatedTarget)zone.hidden=true;});
  document.addEventListener('drop',function(e){
    if(!hasFile(e))return;
    e.preventDefault();
    zone.hidden=true;
    if(e.dataTransfer.files[0])importGpx(e.dataTransfer.files[0]);
  });
}
