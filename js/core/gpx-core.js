// gpx-core.js
// Lecture et écriture de fichiers GPX pour l'itinéraire d'un voyage.
// Logique pure (regex, pas de DOMParser) : même code en navigateur et en test.
// Double export navigateur/CommonJS.

(function(){
  /** Écart (km) à partir duquel deux segments sont séparés (ferry, train…). */
  var BREAK_KM = 3;
  /** Nombre maximal de points gardés : au-delà, la carte ralentit sans gain visible. */
  var MAX_POINTS = 6000;

  function haversineKm(a, b){
    var R = 6371, r = Math.PI / 180;
    var dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.pow(Math.sin(dLat / 2), 2) +
      Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dLon / 2), 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function _decodeXml(s){
    return String(s || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').trim();
  }

  function _encodeXml(s){
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function _attr(attrs, name){
    var m = new RegExp('\\b' + name + '\\s*=\\s*["\']([^"\']+)["\']').exec(attrs);
    return m ? parseFloat(m[1]) : NaN;
  }

  function _validPoint(lat, lon){
    return isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  }

  // Points <tag> d'un morceau de XML → [[lat, lon, ele|null], …]
  function _points(xml, tag){
    var re = new RegExp('<' + tag + '\\b([^>]*?)(?:/>|>([\\s\\S]*?)</' + tag + '>)', 'g');
    var out = [], m;
    while ((m = re.exec(xml)) !== null){
      var lat = _attr(m[1], 'lat'), lon = _attr(m[1], 'lon');
      if (!_validPoint(lat, lon)) continue;
      var e = /<ele>\s*([^<\s]+)\s*<\/ele>/.exec(m[2] || '');
      var ele = e ? parseFloat(e[1]) : NaN;
      out.push([lat, lon, isFinite(ele) ? ele : null]);
    }
    return out;
  }

  function _firstName(xml, tag){
    var block = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)(?:<trkseg|<rtept|</' + tag + '>)').exec(xml);
    var m = block && /<name>([\s\S]*?)<\/name>/.exec(block[1]);
    return m ? _decodeXml(m[1]) : '';
  }

  /**
   * Garde un point sur n, en conservant toujours les extrémités du segment.
   * Les km cumulés (p[3]) sont calculés avant : alléger la trace ne la raccourcit pas.
   */
  function _thin(seg, step){
    if (step <= 1 || seg.length <= 2) return seg;
    var out = [];
    for (var i = 0; i < seg.length - 1; i += step) out.push(seg[i]);
    out.push(seg[seg.length - 1]);
    return out;
  }

  /**
   * Lit l'itinéraire d'un fichier GPX : traces (trk) ou, à défaut, routes (rte).
   * Les segments proches sont recousus ; un écart de plus de BREAK_KM crée une
   * coupure (traversée en ferry, trajet en train).
   * Chaque point rendu vaut [lat, lon, altitude|null, km cumulés].
   * @param {string} xml
   * @returns {{ok:true, name:string, pts:Array<Array<number|null>>, breaks:number[], places:Array<{name:string,lat:number,lon:number}>}
   *   |{ok:false, error:string}}
   */
  function parseRoute(xml){
    if (typeof xml !== 'string' || !/<gpx\b/i.test(xml)) {
      return { ok: false, error: 'Ce fichier n\'est pas un GPX.' };
    }
    var segs = (xml.match(/<trkseg\b[\s\S]*?<\/trkseg>/g) || []).map(function(s){ return _points(s, 'trkpt'); });
    if (!segs.some(function(s){ return s.length > 1; })) {
      segs = (xml.match(/<rte\b[\s\S]*?<\/rte>/g) || []).map(function(s){ return _points(s, 'rtept'); });
    }
    segs = segs.filter(function(s){ return s.length > 1; });
    if (!segs.length) return { ok: false, error: 'Ce GPX ne contient pas de trace, seulement des points isolés.' };

    var total = segs.reduce(function(n, s){ return n + s.length; }, 0);
    var step = Math.ceil(total / MAX_POINTS);
    var pts = [], breaks = [], km = 0;
    segs.forEach(function(s){
      if (pts.length) {
        var gap = haversineKm(pts[pts.length - 1], s[0]);
        if (gap > BREAK_KM) breaks.push(pts.length); else km += gap;
      }
      s.forEach(function(p, i){
        if (i) km += haversineKm(s[i - 1], p);
        p[3] = Math.round(km * 1000) / 1000;
      });
      pts = pts.concat(_thin(s, step));
    });

    var places = [];
    var wptRe = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/g, w;
    while ((w = wptRe.exec(xml)) !== null){
      var lat = _attr(w[1], 'lat'), lon = _attr(w[1], 'lon');
      var nm = /<name>([\s\S]*?)<\/name>/.exec(w[2]);
      if (nm && _validPoint(lat, lon)) places.push({ name: _decodeXml(nm[1]).slice(0, 60), lat: lat, lon: lon });
    }
    return {
      ok: true,
      name: (_firstName(xml, 'metadata') || _firstName(xml, 'trk') || _firstName(xml, 'rte')).slice(0, 80),
      pts: pts,
      breaks: breaks,
      places: places
    };
  }

  /**
   * Écrit un GPX 1.1 à une trace.
   * @param {string} name
   * @param {Array<Array<number|null>>} pts [lat, lon, ele?]
   * @param {number[]} [breaks] indices où commence un nouveau segment
   * @returns {string}
   */
  function toGpx(name, pts, breaks){
    var starts = [0].concat(breaks || []);
    var body = starts.map(function(from, i){
      var to = i + 1 < starts.length ? starts[i + 1] : pts.length;
      return '  <trkseg>\n' + pts.slice(from, to).map(function(p){
        var ele = (p[2] === null || p[2] === undefined) ? '' : '<ele>' + p[2] + '</ele>';
        return '   <trkpt lat="' + p[0] + '" lon="' + p[1] + '">' + ele + '</trkpt>';
      }).join('\n') + '\n  </trkseg>';
    }).join('\n');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx version="1.1" creator="Petit développement" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      ' <trk>\n  <name>' + _encodeXml(name) + '</name>\n' + body + '\n </trk>\n</gpx>\n';
  }

  /**
   * Nom de voyage lisible à partir du nom contenu dans le GPX ou du fichier.
   * @param {string} gpxName
   * @param {string} fileName
   * @returns {string}
   */
  function tripName(gpxName, fileName){
    var base = String(fileName || '').replace(/\.gpx$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return (gpxName || base || 'Mon voyage').slice(0, 80);
  }

  var api = {
    BREAK_KM: BREAK_KM,
    MAX_POINTS: MAX_POINTS,
    haversineKm: haversineKm,
    parseRoute: parseRoute,
    toGpx: toGpx,
    tripName: tripName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GpxCore = api;
})();
