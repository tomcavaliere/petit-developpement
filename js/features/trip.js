// trip.js
// Voyage affiché : chargement selon le mode, liste des journées, sélection,
// enregistrement et téléchargements. Les calculs vivent dans PlanCore et DaysCore.

var _localTrip=null;   // { id, route, tree } en mode local

/**
 * Charge un script à la demande (itinéraires volumineux, propres à un mode).
 * @param {string} src
 * @returns {Promise<void>}
 */
function loadScript(src){
  return new Promise(function(resolve,reject){
    var el=document.createElement('script');
    el.src=src;
    el.onload=function(){resolve();};
    el.onerror=function(){el.remove();reject(new Error(src+' non chargé'));};
    document.head.appendChild(el);
  });
}

/** Retour à l'accueil depuis n'importe quel mode (mode.js recharge la page). */
function goHome(){
  if(window.HOME_MODE)return;
  try{localStorage.removeItem('ev1-demo');}catch(e){console.error('[goHome]',e);}
  TripStore.flush().catch(function(err){console.error('[goHome]',err);}).then(function(){
    if(location.hash==='#accueil')location.reload();else location.hash='#accueil';
  });
}

/** Rouvre la page sans adresse particulière : le voyage marqué ouvert s'affiche. */
function reloadIntoTrip(hash){
  try{localStorage.removeItem('ev1-demo');}catch(e){console.error('[trip/open]',e);}
  history.replaceState(null,'',location.pathname+(hash||''));
  location.reload();
}

var _MEMORY_USER={uid:'local',displayName:'',email:''};

function _loadDemoTrip(){
  return loadScript('js/demo/demo-route.js').then(function(){
    route=PlanCore.buildRoute(window.DEMO_ROUTE);
    var tree=buildDemoTree(Utils.localISODate(),route);
    trip=tree.trip;
    MemoryBackend.install(tree,{user:_MEMORY_USER});
    initDemoBanner();
  });
}

function _loadLocalTrip(){
  return TripStore.load(TripStore.openId()).then(function(found){
    if(!found){TripStore.setOpen('');throw new Error('voyage introuvable');}
    _localTrip=found;
    route=PlanCore.buildRoute(found.route.pts,found.route.breaks);
    trip=found.tree.trip;
    TripStore.onError=function(){showToast('Enregistrement impossible : stockage plein ou bloqué par le navigateur.','error',8000);};
    MemoryBackend.install(found.tree,{
      user:_MEMORY_USER,
      persist:function(tree){_localTrip.tree=tree;TripStore.saveSoon(_localTrip);},
      saveFile:function(path,blob){return TripStore.saveFile(_localTrip.id,path,blob);},
      deleteFile:function(path){return TripStore.deleteFile(_localTrip.id,path);}
    });
  });
}

function _loadSharedTrip(){
  var cfg=window.TRIP_CONFIG;
  return Utils.safeFetch(cfg.route,{},{retries:1,timeout:30000})
    .then(function(r){return r.text();})
    .then(function(xml){
      var gpx=GpxCore.parseRoute(xml);
      if(!gpx.ok)throw new Error(gpx.error);
      route=PlanCore.buildRoute(gpx.pts,gpx.breaks);
      trip={name:cfg.name,riders:cfg.riders,places:PlanCore.projectPlaces(route,gpx.places,3),plan:{mode:'road',cuts:[]}};
    });
}

/** Charge l'itinéraire et le contenu du voyage à afficher. @returns {Promise<void>} */
function loadTrip(){
  if(window.DEMO_MODE)return _loadDemoTrip();
  if(window.LOCAL_MODE)return _loadLocalTrip();
  return _loadSharedTrip();
}

/** Le voyage a-t-il des lecteurs ? (bravos, commentaires, publication) */
function hasReaders(){return !window.LOCAL_MODE;}

/** Le plan se modifie dans l'exemple et les voyages locaux, pas dans le carnet partagé. */
function canEditPlan(){return isAdmin&&!window.SHARED_MODE;}

function saveTrip(){
  Events.emit('state:trip-changed');
  Db.set('trip',trip).catch(function(err){
    console.error('[saveTrip]',err);
    showToast('Le voyage n\'a pas pu être enregistré.','error');
  });
}

// ==== JOURNÉES ====
function refreshDays(){
  days=DaysCore.build(PlanCore,{route:route,trip:trip,stages:stages,tracks:getEffectiveTracks()});
}

function dayByDate(date){
  return days.find(function(d){return d.date===date;})||null;
}

/** Classe d'encre d'une journée : la même couleur dans la liste, la bande, la carte et le carnet. */
function inkClass(d){return 'ink-'+PlanCore.inkOf(d?d.n:1);}
var INK_HEX={rose:'#FF9CCB',vert:'#8FEE7C',orange:'#FFB95C',bleu:'#86D8FF',violet:'#CDB0FF'};
function inkHex(d){return INK_HEX[PlanCore.inkOf(d.n)];}

/** Une journée à venir est plus pâle, mais seulement une fois le voyage commencé. */
function isAhead(d){return !d.ridden&&days.some(function(x){return x.ridden;});}

/** Titre d'une journée : note, « A – B », sinon la date. */
function dayTitle(d){
  var note=stages[d.date]&&stages[d.date].note;
  return note||DaysCore.routeLabel(d)||StagesCore.formatStageDateLabel(d.date);
}

function kmLabel(km){return PlanCore.formatInt(km)+'\u00a0km';}

function updateTripStatus(){
  var t=DaysCore.totals(days,route.km);
  document.getElementById('mapDays').textContent=t.ridden?'Jour '+t.ridden+' :':'';
  document.getElementById('mapKmD').textContent=t.ridden?kmLabel(t.km)+' roulés,':kmLabel(route.km);
  document.getElementById('mapKmL').textContent=t.ridden?kmLabel(t.left)+' à venir':'à rouler';
}

function updateTripName(){
  document.getElementById('headerTitle').textContent=trip.name;
  document.querySelectorAll('.trip-name').forEach(function(el){el.textContent=trip.name;});
  document.title=trip.name+', Petit développement';
}

/**
 * Sélectionne une journée partout (ou la désélectionne si elle l'était déjà).
 * @param {string} date
 * @param {{keep?:boolean, fromMap?:boolean}} [opts]
 */
function selectDay(date,opts){
  opts=opts||{};
  selectedDay=(selectedDay===date&&!opts.keep)?'':date;
  Events.emit('day:selected',{fromMap:!!opts.fromMap});
}

// ==== TÉLÉCHARGEMENTS ====
function downloadFile(filename,data,type){
  var url=URL.createObjectURL(new Blob([data],{type:type}));
  var a=document.createElement('a');
  a.href=url;a.download=filename;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(url);},10000);
}

function _slug(s){
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'voyage';
}

function _dayGpx(d){
  var name='Jour '+d.n+(DaysCore.routeLabel(d)?' : '+DaysCore.routeLabel(d):'');
  if(d.coords)return {name:name,text:GpxCore.toGpx(name,d.coords)};
  var a=PlanCore.indexAtKm(route,d.from),b=PlanCore.indexAtKm(route,d.to);
  var pts=route.pts.slice(a,b+1).map(function(p,i){return [p[0],p[1],route.ele?route.ele[a+i]:null];});
  var breaks=route.breaks.filter(function(k){return k>a&&k<=b;}).map(function(k){return k-a;});
  return {name:name,text:GpxCore.toGpx(name,pts,breaks)};
}

function exportDayGpx(date){
  var d=dayByDate(date);
  if(!d)return;
  downloadFile(_slug(trip.name)+'-jour-'+(d.n<10?'0':'')+d.n+'.gpx',_dayGpx(d).text,'application/gpx+xml');
}

/** Un fichier GPX par journée, dans une archive .zip. */
function exportAllGpx(){
  if(!days.length){showToast('Aucune journée à télécharger pour le moment.','warn');return;}
  var files=days.map(function(d){
    var g=_dayGpx(d);
    return {name:'jour-'+(d.n<10?'0':'')+d.n+'-'+_slug(DaysCore.routeLabel(d)||d.date)+'.gpx',text:g.text};
  });
  downloadFile(_slug(trip.name)+'.zip',ZipCore.zip(files),'application/zip');
  showToast(files.length+' GPX dans une archive, à ouvrir dans ton GPS ou ton appli.','success');
}
