// plan-core.js
// Découpage d'un itinéraire en journées : effort, nuits, bande de l'itinéraire.
// Logique pure, double export navigateur/CommonJS.
//
// Un itinéraire (« route ») : { pts:[[lat,lon]], ele:[m]|null, cum:[km], breaks:[idx], km, up }
// Une nuit (« cut »)        : { km:number, name?:string, bed?:{name,lat,lon}, rest?:true },
// position sur l'itinéraire ; rest ajoute un jour de repos après cette nuit.

(function(){
  var KMH = 16;              // vitesse moyenne chargé, sur le plat
  var CLIMB_MH = 600;        // mètres de montée par heure
  var DAY_HOURS = 5.5;       // journée de selle proposée par défaut
  var PLAN_MAX_DAYS = 10;    // au-delà, on propose plutôt d'avancer au fil de la route
  var MAX_DAYS = 60;
  var MIN_DAY_KM = 1;
  var ELE_NOISE_M = 5;       // les écarts plus petits sont du bruit de GPS
  var FULL_RELIEF_M = 700;   // amplitude d'altitude qui occupe toute la hauteur de la bande
  var HILLY_M_PER_KM = 7;    // montée par km à partir de laquelle le relief s'affiche en entier
  var PLACE_RADIUS_KM = 6;
  var INKS = ['rose', 'vert', 'orange', 'bleu', 'violet'];

  function _hav(a, b){
    var R = 6371, r = Math.PI / 180;
    var x = (b[0] - a[0]) * r, y = (b[1] - a[1]) * r;
    var h = Math.pow(Math.sin(x / 2), 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(y / 2), 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function _round1(n){ return Math.round(n * 10) / 10; }

  /**
   * Prépare un itinéraire à partir de points bruts.
   * L'altitude n'est retenue que si au moins 90 % des points en ont une.
   * Les coupures (ferry, train) ne comptent pas dans la distance.
   * @param {Array<Array<number|null>>} raw [lat, lon, ele?, km cumulés?]
   * @param {number[]} [breaks]
   */
  function buildRoute(raw, breaks){
    var pts = raw.map(function(p){ return [p[0], p[1]]; });
    var brk = Array.isArray(breaks) ? breaks : [];
    var measured = raw.length > 0 && raw.every(function(p){ return typeof p[3] === 'number'; });
    var cum = measured ? raw.map(function(p){ return p[3]; }) : [0];
    if (!measured) {
      for (var i = 1; i < pts.length; i++) {
        cum[i] = cum[i - 1] + (brk.indexOf(i) === -1 ? _hav(pts[i - 1], pts[i]) : 0);
      }
    }
    var known = raw.filter(function(p){ return typeof p[2] === 'number' && isFinite(p[2]); }).length;
    var ele = null;
    if (raw.length && known / raw.length >= 0.9) {
      var last = 0;
      for (var k = 0; k < raw.length; k++) if (typeof raw[k][2] === 'number') { last = raw[k][2]; break; }
      ele = raw.map(function(p){ if (typeof p[2] === 'number') last = p[2]; return last; });
    }
    var route = { pts: pts, ele: ele, cum: cum, breaks: brk, km: cum[cum.length - 1] || 0, up: 0 };
    route.up = climb(route, 0, pts.length - 1);
    return route;
  }

  /** Montée cumulée (m) entre deux indices, bruit de GPS filtré. */
  function climb(route, a, b){
    if (!route.ele) return 0;
    var up = 0, ref = route.ele[a];
    for (var i = a + 1; i <= b; i++) {
      var z = route.ele[i];
      if (z > ref + ELE_NOISE_M) { up += z - ref; ref = z; }
      else if (z < ref - ELE_NOISE_M) ref = z;
    }
    return Math.round(up);
  }

  /** Index du point le plus proche d'une distance (recherche dichotomique). */
  function indexAtKm(route, km){
    var lo = 0, hi = route.cum.length - 1;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (route.cum[mid] < km) lo = mid + 1; else hi = mid;
    }
    if (lo > 0 && Math.abs(route.cum[lo - 1] - km) < Math.abs(route.cum[lo] - km)) return lo - 1;
    return lo;
  }

  /** Temps de selle estimé, en heures. */
  function rideHours(km, up){ return km / KMH + (up || 0) / CLIMB_MH; }

  /** Nombre de journées proposé pour un itinéraire. */
  function suggestDays(route){
    return Math.max(1, Math.min(MAX_DAYS, Math.ceil(rideHours(route.km, route.up) / DAY_HOURS - 0.15)));
  }

  /** Façon de voyager proposée : planifié si c'est assez court, sinon au fil de la route. */
  function suggestMode(route){ return suggestDays(route) <= PLAN_MAX_DAYS ? 'plan' : 'road'; }

  /**
   * Nuits qui répartissent l'effort (distance et montée) également.
   * @param {object} route
   * @param {number} days
   * @param {number} [fromKm] départ du découpage (0 par défaut)
   * @returns {Array<{km:number}>} days - 1 nuits
   */
  function splitDays(route, days, fromKm){
    var start = Math.max(0, fromKm || 0);
    var n = Math.max(1, Math.min(MAX_DAYS, Math.round(days) || 1, Math.max(1, Math.floor((route.km - start) / MIN_DAY_KM))));
    var effort = [0], ref = route.ele ? route.ele[0] : 0;
    for (var i = 1; i < route.pts.length; i++) {
      var up = 0;
      if (route.ele) {
        var z = route.ele[i];
        if (z > ref + ELE_NOISE_M) { up = z - ref; ref = z; }
        else if (z < ref - ELE_NOISE_M) ref = z;
      }
      effort[i] = effort[i - 1] + rideHours(route.cum[i] - route.cum[i - 1], up);
    }
    var at = start ? indexAtKm(route, start) : 0, done = effort[at], cuts = [];
    var total = effort[effort.length - 1] - done;
    for (var d = 1; d < n; d++) {
      var goal = done + total * d / n;
      while (at < effort.length - 1 && effort[at] < goal) at++;
      cuts.push({ km: _round1(route.cum[at]) });
    }
    return cuts;
  }

  /** Date ISO décalée de n jours, sans piège de fuseau. */
  function addDays(dateISO, n){
    var p = String(dateISO).split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return d.toISOString().slice(0, 10);
  }

  /**
   * Journées décrites par les nuits.
   * @param {object} route
   * @param {Array<{km:number, bed?:object}>} cuts
   * @param {string} [startISO]
   */
  function daysFromCuts(route, cuts, startISO){
    var marks = [0].concat((cuts || []).map(function(c){ return c.km; }), [route.km]);
    var out = [], rests = 0;
    for (var i = 0; i < marks.length - 1; i++) {
      if (i && cuts[i - 1].rest) rests++;
      var a = indexAtKm(route, marks[i]), b = indexAtKm(route, marks[i + 1]);
      var up = climb(route, a, b), km = marks[i + 1] - marks[i], top = null;
      if (route.ele) for (var k = a; k <= b; k++) if (top === null || route.ele[k] > top) top = route.ele[k];
      out.push({
        n: i + 1, a: a, b: b, from: marks[i], to: marks[i + 1], km: _round1(km), up: up,
        hours: rideHours(km, up), top: top === null ? null : Math.round(top),
        date: startISO ? addDays(startISO, i + rests) : '',
        bed: cuts && cuts[i] && cuts[i].bed ? cuts[i].bed : null
      });
    }
    return out;
  }

  /**
   * Déplace une nuit ; elle reste entre ses voisines. Le couchage choisi est oublié.
   * @returns {Array<{km:number}>} nouvelle liste
   */
  function moveCut(cuts, i, km, totalKm){
    if (!cuts[i]) return cuts;
    var lo = (i ? cuts[i - 1].km : 0) + MIN_DAY_KM;
    var hi = (i < cuts.length - 1 ? cuts[i + 1].km : totalKm) - MIN_DAY_KM;
    var next = cuts.slice();
    var at = _round1(Math.max(lo, Math.min(hi, km)));
    if (at !== cuts[i].km) next[i] = cuts[i].rest ? { km: at, rest: true } : { km: at };
    return next;
  }

  /**
   * Déplace légèrement les nuits calculées pour qu'elles tombent dans une
   * ville : au plus 12 % d'une journée moyenne, et jamais plus de 10 km.
   * Les nuits nommées ou déjà choisies ne bougent pas.
   * @param {object} route
   * @param {Array<{km:number}>} cuts
   * @param {Array<{name:string,km:number,rank?:number}>} places
   * @returns {Array<{km:number}>} nouvelle liste
   */
  function snapCuts(route, cuts, places){
    var reach = Math.min(10, route.km / (cuts.length + 1) * 0.12);
    return cuts.reduce(function(list, c, i){
      if (c.name || c.bed) return list;
      var best = null, bestD = Infinity;
      (places || []).forEach(function(p){
        var gap = Math.abs(p.km - c.km), d = gap - (p.rank || 0) * 2;
        if (gap <= reach && d < bestD) { best = p; bestD = d; }
      });
      return best ? moveCut(list, i, best.km, route.km) : list;
    }, cuts);
  }

  /**
   * Cale une nuit sur l'endroit réellement atteint. Si la journée est allée
   * plus loin que la nuit suivante, le reste est réparti à nouveau.
   * @returns {Array<{km:number}>} nouvelle liste
   */
  function settleCut(route, cuts, i, km){
    if (!cuts[i]) return cuts;
    var next = cuts[i + 1], limit = next ? next.km : route.km;
    if (km < limit - MIN_DAY_KM) return moveCut(cuts, i, km, route.km);
    var at = _round1(Math.min(km, route.km - MIN_DAY_KM));
    return cuts.slice(0, i).concat([{ km: at }], splitDays(route, cuts.length - i, at));
  }

  /**
   * Distance sur l'itinéraire du point le plus proche. Quand la trace repasse
   * au même endroit (boucle, aller-retour), le kilomètre attendu départage.
   * @param {object} route
   * @param {number} lat
   * @param {number} lon
   * @param {number} [expectedKm]
   */
  function kmNear(route, lat, lon, expectedKm){
    var best = Infinity, at = 0, c = Math.cos(lat * Math.PI / 180);
    for (var i = 0; i < route.pts.length; i++) {
      var x = (route.pts[i][0] - lat) * 111.2, y = (route.pts[i][1] - lon) * 111.2 * c;
      var d = Math.sqrt(x * x + y * y);
      if (typeof expectedKm === 'number') d += Math.abs(route.cum[i] - expectedKm) * 0.02;
      if (d < best) { best = d; at = i; }
    }
    return route.cum[at];
  }

  /** Point [lat, lon] de l'itinéraire à une distance donnée. */
  function pointAtKm(route, km){ return route.pts[indexAtKm(route, km)]; }

  /**
   * Ville la plus proche d'un point de l'itinéraire, '' si aucune n'est assez près.
   * @param {Array<{name:string, km:number}>} places
   * @param {number} km
   */
  function placeAt(places, km){
    var best = null, bestD = PLACE_RADIUS_KM;
    (places || []).forEach(function(p){
      var d = Math.abs(p.km - km) - (p.rank || 0) * 0.8;
      if (Math.abs(p.km - km) <= PLACE_RADIUS_KM && d < bestD) { bestD = d; best = p; }
    });
    return best ? best.name : '';
  }

  /**
   * Projette des lieux géolocalisés sur l'itinéraire et écarte les plus éloignés.
   * @param {object} route
   * @param {Array<{name:string,lat:number,lon:number,rank?:number}>} raw
   * @param {number} [maxKm]
   */
  function projectPlaces(route, raw, maxKm){
    var max = maxKm || 3, seen = {}, out = [];
    (raw || []).forEach(function(p){
      if (!p || !p.name || seen[p.name]) return;
      var best = 1e9, at = 0, c = Math.cos(p.lat * Math.PI / 180);
      for (var i = 0; i < route.pts.length; i++) {
        var x = route.pts[i][0] - p.lat, y = (route.pts[i][1] - p.lon) * c, d = x * x + y * y;
        if (d < best) { best = d; at = i; }
      }
      if (Math.sqrt(best) * 111.2 > max) return;
      seen[p.name] = true;
      out.push({ name: p.name, km: _round1(route.cum[at]), rank: p.rank || 0 });
    });
    return out.sort(function(a, b){ return a.km - b.km; });
  }

  /**
   * Requête Overpass des lieux traversés : villes et bourgs le long de
   * l'itinéraire (par petites boîtes), villages autour des seules nuits.
   * @param {object} route
   * @param {number[]} nightsKm
   */
  function placesQuery(route, nightsKm){
    var n = Math.max(1, Math.min(40, Math.ceil(route.km / 40))), q = '';
    for (var i = 0; i < n; i++) {
      var a = indexAtKm(route, route.km * i / n), b = indexAtKm(route, route.km * (i + 1) / n);
      var s = 90, w = 180, no = -90, e = -180;
      for (var k = a; k <= b; k++) {
        var p = route.pts[k];
        s = Math.min(s, p[0]); no = Math.max(no, p[0]); w = Math.min(w, p[1]); e = Math.max(e, p[1]);
      }
      q += 'node[place~"^(city|town)$"](' + [s - 0.02, w - 0.03, no + 0.02, e + 0.03].map(function(v){ return v.toFixed(3); }).join(',') + ');';
    }
    [0].concat(nightsKm || [], [route.km]).forEach(function(km){
      var c = pointAtKm(route, km);
      q += 'node[place=village](around:4000,' + c[0].toFixed(3) + ',' + c[1].toFixed(3) + ');';
    });
    return '[out:json][timeout:25];(' + q + ');out body;';
  }

  /**
   * Journée roulée sans GPS : tronçon d'itinéraire à la suite du précédent.
   * @returns {{stage:object, track:object}}
   */
  function rideFrom(route, fromKm, km, ts){
    var from = Math.max(0, Math.min(route.km, fromKm)), to = Math.min(route.km, from + Math.max(0, km));
    var a = indexAtKm(route, from), b = Math.max(a, indexAtKm(route, to)), end = route.pts[b];
    var up = climb(route, a, b), done = _round1(to - from);
    var pts = route.pts.slice(a, b + 1), step = Math.ceil(pts.length / 600);
    var coords = pts.filter(function(_p, i){ return i % step === 0 || i === pts.length - 1; });
    return {
      stage: { lat: end[0], lon: end[1], kmTotal: _round1(to), kmDay: done, elevGain: up, note: '', published: false, ts: ts },
      track: { coords: coords, kmDay: done, elevGain: up, ts: ts }
    };
  }

  /**
   * Hauteur (0 à 1) de la bande en chaque point. Sans altitude, ou sur un
   * itinéraire plat, la bande est un simple trait de surligneur : le relief ne
   * prend de la place que s'il existe.
   * @param {object} route
   * @param {number} samples
   * @returns {{pts:Array<{km:number,h:number}>, relief:number}}
   */
  function ribbon(route, samples){
    var n = Math.max(2, samples), out = [], lo = 0, range = 0;
    if (route.ele) {
      lo = Math.min.apply(null, route.ele);
      range = Math.max.apply(null, route.ele) - lo;
    }
    // Une pente douce de la source à la mer n'est pas du relief : il faut des montées.
    var hilly = route.km ? route.up / route.km / HILLY_M_PER_KM : 0;
    var relief = Math.min(1, range / FULL_RELIEF_M) * Math.min(1, hilly);
    if (relief < 0.12) relief = 0;
    for (var i = 0; i < n; i++) {
      var km = route.km * i / (n - 1);
      out.push({ km: km, h: relief ? (route.ele[indexAtKm(route, km)] - lo) / range * relief : 0 });
    }
    return { pts: out, relief: relief };
  }

  /**
   * Lieux à écrire sous la bande : les plus importants, sans chevauchement.
   * @param {Array<{name:string,km:number,rank?:number}>} places
   * @param {number} totalKm
   * @param {number} width largeur en px
   * @param {number[]} [handles] abscisses des poignées : le nom passe à côté
   */
  function ribbonLabels(places, totalKm, width, handles){
    var taken = [];
    (places || []).slice().sort(function(a, b){ return (b.rank || 0) - (a.rank || 0); }).forEach(function(p){
      var x = p.km / totalKm * width, half = p.name.length * 3.7 + 7;
      var hit = (handles || []).filter(function(hx){ return Math.abs(hx - x) < half + 12; });
      if (hit.length) x = hit[0] + half + 12;
      if ((handles || []).some(function(hx){ return Math.abs(hx - x) < half + 11; })) return;
      if (x - half < 0 || x + half > width) return;
      if (taken.some(function(t){ return Math.abs(t.x - x) < t.half + half; })) return;
      taken.push({ name: p.name, x: x, half: half });
    });
    return taken.sort(function(a, b){ return a.x - b.x; });
  }

  /** « 7 h 20 » */
  function formatHours(h){
    var m = Math.max(10, Math.round(h * 6) * 10), hh = Math.floor(m / 60), mm = m % 60;
    if (!hh) return mm + ' min';
    return hh + ' h' + (mm ? ' ' + (mm < 10 ? '0' : '') + mm : '');
  }
  /** « 18 130 » (espace insécable) */
  function formatInt(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0'); }
  /** Encre de la journée n (1, 2, 3…). */
  function inkOf(n){ return INKS[(Math.max(1, n) - 1) % INKS.length]; }

  var api = {
    INKS: INKS, MAX_DAYS: MAX_DAYS, PLAN_MAX_DAYS: PLAN_MAX_DAYS,
    buildRoute: buildRoute, climb: climb, indexAtKm: indexAtKm, pointAtKm: pointAtKm,
    rideHours: rideHours, suggestDays: suggestDays, suggestMode: suggestMode,
    splitDays: splitDays, daysFromCuts: daysFromCuts, moveCut: moveCut, snapCuts: snapCuts, settleCut: settleCut, kmNear: kmNear, addDays: addDays,
    placeAt: placeAt, projectPlaces: projectPlaces, placesQuery: placesQuery,
    rideFrom: rideFrom, ribbon: ribbon, ribbonLabels: ribbonLabels,
    formatHours: formatHours, formatInt: formatInt, inkOf: inkOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.PlanCore = api;
})();
