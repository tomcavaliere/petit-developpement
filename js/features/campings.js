// campings.js
// Campings (OpenCampingMap) et points d'eau (Overpass).
// All POI layers displayed on the Leaflet map.

// Retourne true si le point (lat, lon) est à moins de radiusKm km d'un point du tableau ptSet.
// ptSet : tableau de [lat, lon, ...], sous-échantillonné tous les 3 éléments.
function nearTrace(lat, lon, ptSet, radiusKm){
  return CampingsCore.nearTrace(lat, lon, ptSet, radiusKm);
}

// ==== CAMPINGS ====
var POI_LABELS={campToggle:'Campings',waterToggle:'Eau'};
function _setTool(id,text,on){
  var btn=document.getElementById(id);
  btn.querySelector('span').textContent=text||POI_LABELS[id];
  if(on!==undefined)btn.setAttribute('aria-pressed',on?'true':'false');
}
function _poiIcon(name){
  return L.divIcon({className:'',iconSize:[28,28],html:'<div class="poi">'+icon(name)+'</div>'});
}

function toggleCampings(){
  campingsVisible=!campingsVisible;
  _setTool('campToggle','',campingsVisible);
  if(!campingsVisible){
    if(campingLayer){map.removeLayer(campingLayer);campingLayer=null;}
    return;
  }
  loadCampings();
}

function onCampRangeChange(){
  if(campingsVisible)loadCampings();
  if(waterVisible)loadWater();
}

function loadCampings(){
  var pos=getCurrentPos();
  var rangeKm=parseInt(document.getElementById('campRange').value)||100;
  var aheadPts=routePointsAhead(pos?pos.idx:0,rangeKm);
  if(!aheadPts.length){console.warn('[Campings] Aucun point ahead');return;}
  _setTool('campToggle','Recherche…');
  fetchCampings(ptsBbox(aheadPts,0.1))
    .then(function(list){if(campingsVisible)renderCampings(list,aheadPts);})
    .catch(function(e){
      console.warn('[Campings]',e);
      _setTool('campToggle','');
      showToast('Campings indisponibles pour le moment. Vérifie ta connexion.','warn');
    });
}

/**
 * Campings d'une zone : OpenCampingMap, sinon Overpass.
 * @param {{s:number,n:number,w:number,e:number}} bbox
 * @returns {Promise<Array<object>>} campings normalisés par CampingsCore
 */
function fetchCampings(bbox){
  var body='bbox='+[bbox.w,bbox.s,bbox.e,bbox.n].map(function(v){return v.toFixed(4);}).join(',');
  // Requête OpenCampingMap (x-www-form-urlencoded requis)
  return Utils.safeFetch('https://opencampingmap.org/getcampsites',{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:body
  },{retries:1,timeout:15000})
    .then(function(r){return r.json();})
    .catch(function(e){
      console.warn('[Campings] OpenCampingMap indisponible :',e);
      return _fetchCampingsOverpass(bbox);
    })
    .then(function(geojson){
      return ((geojson&&geojson.features)||[]).map(function(f){return CampingsCore.mapCampingFeature(f);}).filter(Boolean);
    });
}

function _fetchCampingsOverpass(bbox){
  var q='[out:json][timeout:20];(node[tourism=camp_site]('+bbox.s+','+bbox.w+','+bbox.n+','+bbox.e+'););out body;';
  return Utils.safeFetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q),{},{retries:2,timeout:20000})
    .then(function(r){return r.json();})
    .then(function(d){
      return {features:(d.elements||[]).map(function(el){
        return {type:'Feature',geometry:{type:'Point',coordinates:[el.lon,el.lat]},properties:el.tags||{}};
      })};
    });
}

function renderCampings(list,aheadPts){
  if(campingLayer){map.removeLayer(campingLayer);campingLayer=null;}
  // Uniquement les campings proches de la trace (5 km)
  var markers=list.filter(function(c){return nearTrace(c.lat,c.lon,aheadPts,5);}).map(function(c){
    var tags=c.tags||[];
    return L.marker([c.lat,c.lon],{icon:_poiIcon('tent'),title:c.name||'Camping'}).bindPopup(
      '<div class="pop"><h3>'+escHtml(c.name||'Camping')+'</h3>'+
      (c.operator?'<p class="muted">'+escHtml(c.operator)+'</p>':'')+
      (tags.length?'<p>'+tags.map(escHtml).join(', ')+'</p>':'')+
      '<p>'+campingDistText(c.lat,c.lon)+'</p>'+
      (c.website?'<a class="link" href="'+escAttr(c.website)+'" target="_blank" rel="noopener">Site web</a>':'')+'</div>');
  });
  campingLayer=L.layerGroup(markers).addTo(map);
  _setTool('campToggle',markers.length+(markers.length>1?' campings':' camping'));
}

// ==== POINTS D'EAU (Overpass API) ====
function toggleWater(){
  waterVisible=!waterVisible;
  _setTool('waterToggle','',waterVisible);
  if(!waterVisible){
    if(waterLayer){map.removeLayer(waterLayer);waterLayer=null;}
    return;
  }
  loadWater();
}

function loadWater(){
  if(waterLoading)return;
  var pos=getCurrentPos();
  var rangeKm=parseInt(document.getElementById('campRange').value)||100;
  var aheadPts=routePointsAhead(pos?pos.idx:0,rangeKm);
  if(!aheadPts.length)return;
  var bbox=ptsBbox(aheadPts,0.02);
  var key=bbox.s.toFixed(1)+','+bbox.w.toFixed(1)+','+bbox.n.toFixed(1)+','+bbox.e.toFixed(1);

  // Cache hit
  if(key===waterCacheKey&&waterCacheData.length){
    renderWater(waterCacheData,aheadPts);
    return;
  }

  _setTool('waterToggle','Recherche…');
  waterLoading=true;

  var q='[out:json][timeout:60];(node[amenity=drinking_water]('+bbox.s+','+bbox.w+','+bbox.n+','+bbox.e+');'+
    'node[amenity=water_point]('+bbox.s+','+bbox.w+','+bbox.n+','+bbox.e+');'+
    'node[natural=spring][drinking_water=yes]('+bbox.s+','+bbox.w+','+bbox.n+','+bbox.e+'););out body;';

  var fetchOpts={method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)};
  Utils.safeFetch('https://overpass-api.de/api/interpreter',fetchOpts,{retries:2,timeout:25000,backoff:1000})
    .then(function(r){return r.json();})
    .then(function(d){
      waterLoading=false;
      waterCacheKey=key;
      waterCacheData=d.elements||[];
      if(waterVisible)renderWater(waterCacheData,aheadPts);
    })
    .catch(function(e){
      console.error('[Water] échec total:',e.message);
      waterLoading=false;
      _setTool('waterToggle','');
      showToast('Points d\'eau indisponibles pour le moment.','warn');
    });
}

function renderWater(elements,aheadPts){
  if(waterLayer){map.removeLayer(waterLayer);waterLayer=null;}
  var waterIcon=_poiIcon('drop');

  var markers=[];
  elements.forEach(function(el){
    if(!el.lat||!el.lon)return;
    if(!nearTrace(el.lat,el.lon,aheadPts,1))return;
    var t=el.tags||{};
    var name=t.name||t.description||'';
    var type=t.natural==='spring'?'Source':t.amenity==='water_point'?'Point d\'eau':'Fontaine';
    var tags=[];
    if(t.drinking_water==='yes'||t.amenity==='drinking_water')tags.push('Potable');
    if(t.bottle==='yes')tags.push('Remplissage');
    if(t.seasonal==='yes')tags.push('Saisonnier');
    if(t.access==='private')tags.push('Privé');
    var popup='<div class="pop"><h3>'+escHtml(name||type)+'</h3>'+
      (name?'<p class="muted">'+escHtml(type)+'</p>':'')+
      (tags.length?'<p>'+tags.join(', ')+'</p>':'')+
      '<p>'+campingDistText(el.lat,el.lon)+'</p></div>';
    markers.push(L.marker([el.lat,el.lon],{icon:waterIcon,title:name||type}).bindPopup(popup));
  });

  waterLayer=L.layerGroup(markers).addTo(map);
  _setTool('waterToggle',markers.length+(markers.length>1?' points d\'eau':' point d\'eau'));
}
