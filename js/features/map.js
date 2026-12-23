// map.js
// Carte Leaflet : la trace en noir, les journées surlignées par-dessus,
// une borne numérotée à chaque arrivée. Calculs GPS délégués à GPSCore.

// Le tracé est statique : un snap (parcours des ~5 000 points) ne dépend que de
// lat/lon. Mémoïsé car appelé pour chaque marqueur camping/eau affiché.
var SNAP_CACHE_MAX=500;
var _snapCache=new Map();
function snapToRoute(lat,lon){
  var key=lat+','+lon;
  var hit=_snapCache.get(key);
  if(hit)return hit;
  var snapped=GPSCore.snapToRoute(lat,lon,route.pts,route.cum);
  if(_snapCache.size>=SNAP_CACHE_MAX)_snapCache.clear();
  _snapCache.set(key,snapped);
  return snapped;
}
function routePointsAhead(fromIdx,distKm){ return GPSCore.routePointsAhead(fromIdx,distKm,route.pts,route.cum); }
function ptsBbox(pts,margin){ return GPSCore.ptsBbox(pts,margin); }

// Distance jusqu'à un camping : trace GPX + détour vol d'oiseau
function campingDist(campLat,campLon){
  var pos=getCurrentPos();
  return GPSCore.campingDist(pos?pos.idx:0,campLat,campLon,route.pts,route.cum);
}
function campingDistText(campLat,campLon){
  var d=campingDist(campLat,campLon);
  return 'Dans '+d.trace+'\u00a0km sur la trace'+(d.detour>0.2?', à '+String(d.detour).replace('.',',')+'\u00a0km d\'écart':'');
}

/**
 * Tronçon de l'itinéraire entre deux points, coupé aux traversées.
 * @param {number} a premier indice
 * @param {number} b dernier indice
 * @returns {Array<Array<[number,number]>>}
 */
function routeLines(a,b){
  var starts=[a].concat(route.breaks.filter(function(k){return k>a&&k<=b;}));
  return starts.map(function(from,i){
    return route.pts.slice(from,i+1<starts.length?starts[i+1]:b+1);
  }).filter(function(l){return l.length>1;});
}

function _weight(){return isWide()?14:11;}

function initMap(opts){
  opts=opts||{};
  map=L.map('map',{zoomControl:false,zoomSnap:.25,attributionControl:true,
    dragging:!opts.still,scrollWheelZoom:!opts.still,touchZoom:!opts.still,doubleClickZoom:!opts.still,boxZoom:!opts.still,keyboard:!opts.still});
  if(!opts.still)L.control.zoom({position:'bottomright',zoomInTitle:'Zoomer',zoomOutTitle:'Dézoomer'}).addTo(map);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:18
  }).addTo(map);
  map.attributionControl.addAttribution('<a href="confidentialite.html">Confidentialité</a>');

  // Surlignage sous la ligne : le noir de la trace reste lisible.
  map.createPane('days').style.zIndex=410;
  map.createPane('route').style.zIndex=420;
  map.getPane('route').style.pointerEvents='none';
  tracksLayer=L.layerGroup().addTo(map);

  routeLines(0,route.pts.length-1).forEach(function(line){
    L.polyline(line,{color:'#12161C',weight:isWide()?2.3:1.9,lineJoin:'round',pane:'route',interactive:false}).addTo(map);
  });
  _drawCrossings();
  if(opts.still){fitRoute();return;}

  var end=route.pts[route.pts.length-1],places=trip.places||[];
  L.marker(end,{title:'Arrivée'+(PlanCore.placeAt(places,route.km)?' : '+PlanCore.placeAt(places,route.km):''),
    icon:L.divIcon({className:'',iconSize:[16,16],html:'<div class="end-dot"></div>'})}).addTo(map);
  map.on('zoomend',declutterNights);
  fitRoute();
}

// Traversées (ferry, train) : pointillé entre deux segments de la trace.
function _drawCrossings(){
  route.breaks.forEach(function(k){
    L.polyline([route.pts[k-1],route.pts[k]],{color:'#12161C',weight:2,dashArray:'2 8',lineCap:'round',pane:'route',interactive:false}).addTo(map);
  });
}

/** Cadre toute la trace. */
function fitRoute(){
  if(!map)return;
  var home=window.HOME_MODE,wide=isWide();
  map.fitBounds(L.latLngBounds(route.pts),{animate:false,
    paddingTopLeft:[wide?50:24,home?20:wide?60:20],paddingBottomRight:[wide?70:40,wide?50:24]});
}

/** À appeler quand la taille du conteneur a changé (onglet, rotation). */
function refreshMapSize(){
  if(!map)return;
  // Mini-carte des étapes sur mobile : un doigt doit faire défiler la page.
  var mini=activeTab()==='stages'&&!isWide();
  if(mini)map.dragging.disable();else map.dragging.enable();
  requestAnimationFrame(function(){
    map.invalidateSize({animate:false});
    if(selectedDay)focusDayOnMap();else fitRoute();
  });
}

function _dayLines(d){
  if(d.coords)return [d.coords];
  return routeLines(PlanCore.indexAtKm(route,d.from),PlanCore.indexAtKm(route,d.to));
}

function _nightIcon(d){
  return L.divIcon({className:'marker-stage-end',iconSize:[24,24],iconAnchor:[0,0],
    html:'<div class="night '+inkClass(d)+'" data-date="'+escAttr(d.date)+'"><i></i><b>'+d.n+'</b></div>'});
}

/** Surligne les journées ; une journée à venir est plus pâle. */
function renderDayLayers(){
  if(!map||!tracksLayer)return;
  tracksLayer.clearLayers();
  days.forEach(function(d){
    var lines=_dayLines(d);
    lines.forEach(function(line){
      L.polyline(line,{color:inkHex(d),weight:_weight(),opacity:isAhead(d)?.22:1,lineCap:'butt',lineJoin:'round',pane:'days',className:'day-line'})
        .on('click',function(e){openDayPopup(d.date,e.latlng);}).addTo(tracksLayer);
    });
    var last=lines[lines.length-1];
    if(!last)return;
    var end=last[last.length-1];
    L.marker(end,{icon:_nightIcon(d),title:'Fin du jour '+d.n+(d.end?' : '+d.end:'')})
      .on('click',function(){openDayPopup(d.date,end);}).addTo(tracksLayer);
  });
  declutterNights();
}

/** Masque les numéros qui se recouvriraient ; la journée choisie reste visible. */
function declutterNights(){
  if(!map)return;
  var taken=[];
  var marks=Array.from(document.querySelectorAll('.night'));
  // En cas de chevauchement, la journée choisie puis la dernière roulée gardent leur numéro.
  var last=days.reduce(function(m,d){return d.ridden?d.date:m;},'');
  function rank(el){return el.dataset.date===selectedDay?2:el.dataset.date===last?1:0;}
  marks.sort(function(a,b){return rank(b)-rank(a);});
  marks.forEach(function(el){
    var r=el.parentNode.getBoundingClientRect();
    var hide=taken.some(function(t){return Math.abs(t[0]-r.left)<32&&Math.abs(t[1]-r.top)<22;});
    el.classList.toggle('quiet',hide);
    if(!hide)taken.push([r.left,r.top]);
  });
}

function renderDaySelection(){
  document.querySelectorAll('.night').forEach(function(el){
    el.classList.toggle('sel',el.dataset.date===selectedDay);
  });
  declutterNights();
}

/** Cadre la journée choisie, ou toute la trace si aucune ne l'est. */
function focusDayOnMap(){
  if(!map)return;
  var d=dayByDate(selectedDay);
  if(!d){fitRoute();return;}
  var pts=[].concat.apply([],_dayLines(d));
  if(pts.length)map.fitBounds(L.latLngBounds(pts),{padding:[50,50],maxZoom:12});
}

function renderPosition(){
  if(!map)return;
  if(posMarker){map.removeLayer(posMarker);posMarker=null;}
  var pos=getCurrentPos();
  if(!pos)return;
  posMarker=L.marker([pos.lat,pos.lon],{title:'Position actuelle',zIndexOffset:-100,
    icon:L.divIcon({className:'',iconSize:[24,24],html:'<div class="here"></div>'})}).addTo(map);
}

// Position réelle (non recalée) + indice et km de l'itinéraire au plus proche.
function getCurrentPos(){
  if(!current)return null;
  var snapped=snapToRoute(current.lat,current.lon);
  return {idx:snapped.idx,kmTotal:snapped.kmTotal,lat:current.lat,lon:current.lon};
}

function _dayPopupHtml(d){
  var meta='Jour '+d.n+', '+JournalCore.formatJournalDateLabel(d.date);
  var figures=kmLabel(d.km)+(d.up?', '+PlanCore.formatInt(d.up)+'\u00a0m de montée':'');
  var s=stages[d.date];
  // Visiteur : la lecture n'est proposée que si la journée est publiée.
  var canRead=!!s&&(isAdmin||s.published===true);
  var action=canRead
    ?'<button class="btn" data-action="navigateToJournalEntry" data-arg="'+escAttr(d.date)+'">Lire la journée</button>'
    :isAdmin?'<button class="btn-line" data-action="navigateToStage" data-arg="'+escAttr(d.date)+'">Voir l\'étape</button>':'';
  return '<div class="pop"><h3>'+escHtml(dayTitle(d))+'</h3><p>'+meta+'</p><p><b>'+figures+'</b></p>'+
    (d.ridden?'':'<p>Pas encore roulée</p>')+action+'</div>';
}

function openDayPopup(date,latlng){
  var d=dayByDate(date);
  if(!d)return;
  selectDay(date,{keep:true,fromMap:true});
  L.popup({maxWidth:290,offset:[0,-4]}).setLatLng(latlng).setContent(_dayPopupHtml(d)).openOn(map);
}

function navigateToJournalEntry(date){
  if(map)map.closePopup();
  switchTab('journal');
  // Laisse le rendu du carnet se terminer avant de défiler.
  setTimeout(function(){
    var entry=document.querySelector('#journalList .journal-entry[data-date="'+escAttr(date)+'"]');
    if(!entry&&journalVisibleCount!==Number.MAX_SAFE_INTEGER){
      showMoreJournalEntries();
      entry=document.querySelector('#journalList .journal-entry[data-date="'+escAttr(date)+'"]');
    }
    if(entry)entry.scrollIntoView({behavior:'smooth',block:'start'});
  },200);
}

function navigateToStage(date){
  if(map)map.closePopup();
  selectedDay=date;
  switchTab('stages');
  scrollToDay(date);
}

/** Après un import : les journées se surlignent l'une après l'autre sur la carte. */
function playImport(){
  if(!map||window.matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var i=0;
  tracksLayer.eachLayer(function(l){
    var el=l.getElement&&l.getElement();
    if(!(l instanceof L.Polyline)||!el||!el.getTotalLength)return;
    el.style.setProperty('--len',Math.ceil(el.getTotalLength())+1);
    el.style.setProperty('--i',i++);
    el.classList.add('drawing');
    el.addEventListener('animationend',function(){el.classList.remove('drawing');},{once:true});
  });
}
