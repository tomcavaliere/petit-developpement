// gps-core.js
// Fonctions GPS pures, sans DOM ni état global.
// Chargé en double : <script> dans le navigateur (window.GPSCore)
// et require() dans les tests Vitest (module.exports).

(function(){
  // Snap un point lat/lon au point le plus proche du tracé.
  // routePts: Array<[lat,lon]>, cumKm: Array<number> (longueur identique)
  // Retourne {idx, kmTotal, lat, lon}
  function snapToRoute(lat, lon, routePts, cumKm){
    if(!Array.isArray(routePts) || !routePts.length || !Array.isArray(cumKm) || !cumKm.length){
      return { idx: -1, kmTotal: 0, lat: Number(lat) || 0, lon: Number(lon) || 0 };
    }
    var best = -1, bestD = Infinity;
    for (var i = 0; i < routePts.length; i++){
      var p = routePts[i];
      var dLat = p[0] - lat, dLon = p[1] - lon;
      var d = dLat * dLat + dLon * dLon;
      if (d < bestD){ bestD = d; best = i; }
    }
    if(best < 0 || !routePts[best]){
      return { idx: -1, kmTotal: 0, lat: Number(lat) || 0, lon: Number(lon) || 0 };
    }
    return { idx: best, kmTotal: cumKm[best], lat: routePts[best][0], lon: routePts[best][1] };
  }

  // Renvoie les points du tracé jusqu'à distKm devant fromIdx.
  function routePointsAhead(fromIdx, distKm, routePts, cumKm){
    if(!Array.isArray(routePts) || !routePts.length || !Array.isArray(cumKm) || !cumKm.length){
      return [];
    }
    fromIdx = Math.max(0, Math.min(routePts.length - 1, Number(fromIdx) || 0));
    distKm = Math.max(0, Number(distKm) || 0);
    var targetKm = cumKm[fromIdx] + distKm;
    var pts = [];
    for (var i = fromIdx; i < routePts.length; i++){
      pts.push(routePts[i]);
      if (cumKm[i] >= targetKm) break;
    }
    return pts;
  }

  // Bbox englobant une liste de points avec marge en degrés.
  function ptsBbox(pts, margin){
    if(!Array.isArray(pts) || !pts.length){
      return { s: 0, n: 0, w: 0, e: 0 };
    }
    margin = Number(margin) || 0;
    var minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    pts.forEach(function(p){
      if (p[0] < minLat) minLat = p[0];
      if (p[0] > maxLat) maxLat = p[0];
      if (p[1] < minLon) minLon = p[1];
      if (p[1] > maxLon) maxLon = p[1];
    });
    return { s: minLat - margin, n: maxLat + margin, w: minLon - margin, e: maxLon + margin };
  }

  // Distance jusqu'à un point d'intérêt (camping, point d'eau...) :
  // - traceKm : km à parcourir le long du tracé pour rejoindre le point snappé
  //   le plus proche du POI (0 si le POI est derrière nous)
  // - detourKm : distance à vol d'oiseau entre ce point snappé et le POI
  // fromIdx : index courant du voyageur sur le tracé (0 si inconnu).
  function campingDist(fromIdx, campLat, campLon, routePts, cumKm){
    var snap = snapToRoute(campLat, campLon, routePts, cumKm);
    if(snap.idx < 0 || !Array.isArray(cumKm) || !cumKm.length){
      return { trace: 0, detour: 0 };
    }
    fromIdx = Math.max(0, Math.min(cumKm.length - 1, Number(fromIdx) || 0));
    var traceKm = cumKm[snap.idx] - cumKm[fromIdx];
    if (traceKm < 0) traceKm = 0;
    var cosLat = Math.cos(campLat * Math.PI / 180);
    var dlat = (snap.lat - campLat) * 111.12;
    var dlon = (snap.lon - campLon) * 111.12 * cosLat;
    var detourKm = Math.sqrt(dlat*dlat + dlon*dlon);
    return { trace: Math.round(traceKm), detour: Math.round(detourKm * 10) / 10 };
  }

  // Distance en km entre deux points GPS (formule de Haversine).
  // @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2
  // @returns {number}
  function haversineKm(lat1, lon1, lat2, lon2){
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  // Somme des kmDay de tous les tracés GPX réels.
  // Ignore les entrées invalides (kmDay absent/non numérique).
  // @param {Object} tracks — { [date]: { kmDay, ... } }
  // @returns {number} Total des km GPX arrondi à 1 décimale.
  function sumTrackKm(tracks){
    if(!tracks || typeof tracks !== 'object') return 0;
    var total = 0;
    Object.keys(tracks).forEach(function(date){
      var t = tracks[date];
      if(!t || typeof t !== 'object') return;
      var kmDay = Number(t.kmDay);
      if(!isFinite(kmDay) || kmDay < 0) return;
      total += kmDay;
    });
    return Math.round(total * 10) / 10;
  }

  // Parse un fichier GPX (string XML) et retourne { coords, kmDay, elevGain } ou null si invalide.
  // Utilise DOMParser en navigateur, regex en Node.js (tests Vitest).
  // @param {string} xmlString
  // @returns {{ coords: Array<[number,number]>, kmDay: number, elevGain: number }|null}
  function parseGPX(xmlString){
    if (typeof xmlString !== 'string' || !xmlString.trim()) return null;
    var coords = [];
    var elevations = [];

    if (typeof DOMParser !== 'undefined'){
      // Navigateur : parsing XML natif
      var doc = (new DOMParser()).parseFromString(xmlString, 'text/xml');
      var trkpts = doc.getElementsByTagName('trkpt');
      for (var i = 0; i < trkpts.length; i++){
        var lat = parseFloat(trkpts[i].getAttribute('lat'));
        var lon = parseFloat(trkpts[i].getAttribute('lon'));
        if (!isNaN(lat) && !isNaN(lon)) {
          coords.push([lat, lon]);
          var eleNode = trkpts[i].getElementsByTagName('ele')[0];
          var ele = eleNode ? parseFloat(eleNode.textContent) : NaN;
          elevations.push(isNaN(ele) ? null : ele);
        }
      }
    } else {
      // Fallback regex pour Node.js / tests Vitest.
      // jsdom n'est pas utilisé dans la suite de tests (vitest run, Node pur),
      // donc DOMParser n'est pas disponible dans cet environnement.
      var trkptRe = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g;
      var m;
      while ((m = trkptRe.exec(xmlString)) !== null){
        var attrs = m[1];
        var body = m[2] || '';
        var latM = /\blat="([^"]+)"/.exec(attrs);
        var lonM = /\blon="([^"]+)"/.exec(attrs);
        if (latM && lonM){
          var lat = parseFloat(latM[1]);
          var lon = parseFloat(lonM[1]);
          if (!isNaN(lat) && !isNaN(lon)) {
            coords.push([lat, lon]);
            var eleM = /<ele>\s*([^<\s]+)\s*<\/ele>/.exec(body);
            var ele = eleM ? parseFloat(eleM[1]) : NaN;
            elevations.push(isNaN(ele) ? null : ele);
          }
        }
      }
    }

    if (!coords.length) return null;

    var total = 0;
    for (var j = 1; j < coords.length; j++){
      total += haversineKm(coords[j-1][0], coords[j-1][1], coords[j][0], coords[j][1]);
    }
    var elevGain = 0;
    for (var k = 1; k < elevations.length; k++){
      var prevEle = elevations[k-1];
      var curEle = elevations[k];
      if ((prevEle === null || prevEle === undefined) || (curEle === null || curEle === undefined)) continue;
      var delta = curEle - prevEle;
      if (delta > 0) elevGain += delta;
    }
    return {
      coords: coords,
      kmDay: Math.round(total * 10) / 10,
      elevGain: Math.round(elevGain)
    };
  }

  // Recalcule kmDay et kmTotal de toutes les étapes en tenant compte des tracés GPX réels.
  // Sans effets de bord — retourne les mises à jour à écrire dans Firebase.
  // @param {Object} stages  — { [date]: { lat, lon, kmTotal, kmDay, ... } }
  // @param {Object} tracks  — { [date]: { kmDay, elevGain, coords, ts } }
  // @param {Array}  routePts — points du tracé prévu
  // @param {Array}  cumKm   — distances cumulées du tracé
  // @returns {{ stageUpdates: Object, currentKmTotal: number }}
  function recomputeAllKm(stages, tracks, routePts, cumKm){
    stages = stages || {};
    tracks = tracks || {};
    var dates = Object.keys(stages).sort();
    var stageUpdates = {};
    var prevKmTotal = 0;

    dates.forEach(function(date){
      var d = stages[date];
      var kmDay;
      var elevGain = 0;
      if (tracks[date]){
        // Tracé GPX réel disponible : utiliser sa distance
        kmDay = tracks[date].kmDay;
        elevGain = Math.max(0, Math.round(Number(tracks[date].elevGain) || 0));
      } else {
        // Pas de GPX : snap sur le tracé prévu, différence avec l'étape précédente.
        // Vérifier que les coordonnées sont valides pour éviter un snap erroné sur (0, 0).
        var lat = Number(d.lat);
        var lon = Number(d.lon);
        if (!isFinite(lat) || !isFinite(lon) || (!lat && !lon)){
          kmDay = 0;
        } else {
          var snap = snapToRoute(lat, lon, routePts, cumKm);
          kmDay = Math.max(0, snap.kmTotal - prevKmTotal);
        }
      }
      var kmTotal = prevKmTotal + kmDay;
      stageUpdates[date] = {
        kmDay: Math.round(kmDay * 10) / 10,
        kmTotal: Math.round(kmTotal * 10) / 10,
        elevGain: elevGain
      };
      prevKmTotal = kmTotal;
    });

    return {
      stageUpdates: stageUpdates,
      currentKmTotal: Math.round(prevKmTotal * 10) / 10
    };
  }

  var api = {
    snapToRoute: snapToRoute,
    routePointsAhead: routePointsAhead,
    ptsBbox: ptsBbox,
    campingDist: campingDist,
    haversineKm: haversineKm,
    sumTrackKm: sumTrackKm,
    parseGPX: parseGPX,
    recomputeAllKm: recomputeAllKm
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GPSCore = api;
})();
