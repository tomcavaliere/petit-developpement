// days-core.js
// Une seule liste de journées pour toute l'interface (liste, bande, carte,
// carnet), que le voyage soit planifié à l'avance ou écrit au fil de la route.
// Logique pure, double export navigateur/CommonJS. Dépend de PlanCore, injecté.

(function(){
  function _num(v){ var n = Number(v); return isFinite(n) ? n : 0; }

  // Journée roulée : chiffres réels, position d'arrivée recalée sur l'itinéraire.
  function _ridden(Plan, route, date, from, stage, track){
    var s = stage || {}, t = track || {};
    var coords = Array.isArray(t.coords) && t.coords.length ? t.coords : null;
    var km = _num(t.kmDay) || _num(s.kmDay);
    var end = coords ? coords[coords.length - 1] : (_num(s.lat) || _num(s.lon) ? [_num(s.lat), _num(s.lon)] : null);
    var to = end ? Plan.kmNear(route, end[0], end[1], from + km) : from + km;
    to = Math.max(from, Math.min(route.km, to));
    var up = Math.max(0, Math.round(_num(t.elevGain) || _num(s.elevGain)));
    return { date: date, from: from, to: to, km: Math.round(km * 10) / 10, up: up,
      hours: Plan.rideHours(km, up), coords: coords, ridden: true, cut: -1 };
  }

  function _top(Plan, route, d){
    if (!route.ele || d.to <= d.from) return null;
    var a = Plan.indexAtKm(route, d.from), b = Plan.indexAtKm(route, d.to), top = -Infinity;
    for (var i = a; i <= b; i++) if (route.ele[i] > top) top = route.ele[i];
    return Math.round(top);
  }

  /**
   * Journées du voyage, dans l'ordre.
   * - mode « plan » : les nuits prévues, remplacées par le réel dès qu'une
   *   journée est roulée ; les jours roulés hors plan s'intercalent à leur date.
   * - mode « road » : uniquement les journées roulées.
   * cut : indice de la nuit prévue qui termine la journée, -1 sinon.
   * @param {object} Plan PlanCore
   * @param {{route:object, trip:object, stages:object, tracks:object}} ctx
   * @returns {Array<{n:number,date:string,from:number,to:number,km:number,up:number,hours:number,top:number|null,
   *   ridden:boolean,coords:Array|null,cut:number,start:string,end:string,bed:object|null,rest:boolean}>}
   */
  function build(Plan, ctx){
    var route = ctx.route, trip = ctx.trip, stages = ctx.stages || {}, tracks = ctx.tracks || {};
    var plan = trip.plan || {}, cuts = plan.cuts || [];
    var dates = Object.keys(stages).length ? Object.keys(stages) : Object.keys(tracks);
    var list = [];
    if (plan.mode === 'plan') {
      list = Plan.daysFromCuts(route, cuts, plan.start).map(function(d, i){
        return { date: d.date, from: d.from, to: d.to, km: d.km, up: d.up, hours: d.hours,
          coords: null, ridden: false, cut: i < cuts.length ? i : -1 };
      });
    }
    var planned = {};
    list.forEach(function(d){ planned[d.date] = true; });
    dates.forEach(function(date){ if (!planned[date]) list.push({ date: date, cut: -1 }); });
    list.sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var from = 0;
    var places = trip.places || [];
    function nameAt(km, cut){
      return (cut >= 0 && cuts[cut] && cuts[cut].name) || Plan.placeAt(places, km);
    }
    var prevEnd = '';
    return list.map(function(d, i){
      if (stages[d.date] || tracks[d.date]) {
        var cut = d.cut;
        d = _ridden(Plan, route, d.date, from, stages[d.date], tracks[d.date]);
        d.cut = cut;
      } else if (d.from < from && d.to > from) {
        // La veille s'est arrêtée plus loin que prévu : la journée en repart.
        d.from = from;
        d.km = Math.round((d.to - from) * 10) / 10;
        d.up = Plan.climb(route, Plan.indexAtKm(route, from), Plan.indexAtKm(route, d.to));
        d.hours = Plan.rideHours(d.km, d.up);
      }
      from = Math.max(from, d.to);
      d.n = i + 1;
      d.top = _top(Plan, route, d);
      d.start = i ? prevEnd : nameAt(d.from, -1);
      d.end = nameAt(d.to, d.cut);
      d.bed = d.cut >= 0 && cuts[d.cut].bed ? cuts[d.cut].bed : null;
      d.rest = d.cut >= 0 && !!cuts[d.cut].rest;
      prevEnd = d.end;
      return d;
    });
  }

  /**
   * Chiffres du voyage : journées roulées, distance faite, distance à venir.
   * @param {Array<object>} days
   * @param {number} totalKm longueur de l'itinéraire
   * @returns {{ridden:number, km:number, up:number, at:number, left:number, avg:number}}
   */
  function totals(days, totalKm){
    var r = days.filter(function(d){ return d.ridden; });
    var km = r.reduce(function(s, d){ return s + d.km; }, 0);
    var at = r.reduce(function(m, d){ return Math.max(m, d.to); }, 0);
    return {
      ridden: r.length,
      km: Math.round(km),
      up: r.reduce(function(s, d){ return s + d.up; }, 0),
      at: at,
      left: Math.round(Math.max(0, totalKm - at)),
      avg: r.length ? Math.round(km / r.length) : 0
    };
  }

  /**
   * « Cluses – Flumet », ou '' si une des deux villes est inconnue.
   * @param {{start:string,end:string}} d
   */
  function route(d){
    if (!d.start && !d.end) return '';
    if (!d.start) return 'Jusqu\'à ' + d.end;
    if (!d.end) return 'Depuis ' + d.start;
    return d.start === d.end ? 'Autour de ' + d.end : d.start + ' – ' + d.end;
  }

  var api = { build: build, totals: totals, routeLabel: route };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.DaysCore = api;
})();
