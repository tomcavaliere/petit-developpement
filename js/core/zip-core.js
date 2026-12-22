// zip-core.js
// Archive ZIP sans compression (méthode « store »), pour télécharger un GPX
// par jour en un seul fichier. Logique pure, double export navigateur/CommonJS.

(function(){
  var TABLE = null;
  function _table(){
    if (TABLE) return TABLE;
    TABLE = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      TABLE[n] = c >>> 0;
    }
    return TABLE;
  }

  /** @param {Uint8Array} bytes @returns {number} CRC-32 non signé */
  function crc32(bytes){
    var t = _table(), c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // Champs d'en-tête : [taille en octets, valeur], petit-boutiste.
  function _header(fields){
    var out = [];
    fields.forEach(function(f){
      for (var i = 0; i < f[0]; i++) out.push(Math.floor(f[1] / Math.pow(256, i)) & 0xFF);
    });
    return new Uint8Array(out);
  }

  /**
   * @param {Array<{name:string, text:string}>} files noms uniques, contenu texte
   * @param {Date} [now]
   * @returns {Uint8Array}
   */
  function zip(files, now){
    var d = now || new Date(), enc = new TextEncoder();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var parts = [], central = [], offset = 0;
    files.forEach(function(f){
      var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      // 0x0800 : noms de fichiers en UTF-8
      var common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
      var local = _header([[4, 0x04034B50]].concat(common));
      central.push(_header([[4, 0x02014B50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])), name);
      parts.push(local, name, data);
      offset += local.length + name.length + data.length;
    });
    var size = central.reduce(function(s, c){ return s + c.length; }, 0);
    var end = _header([[4, 0x06054B50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]]);
    var all = parts.concat(central, [end]);
    var out = new Uint8Array(all.reduce(function(s, c){ return s + c.length; }, 0)), at = 0;
    all.forEach(function(c){ out.set(c, at); at += c.length; });
    return out;
  }

  var api = { crc32: crc32, zip: zip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.ZipCore = api;
})();
