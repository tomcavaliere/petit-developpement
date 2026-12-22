// comments-core.js
// Logique pure des réponses admin aux commentaires : nom d'auteur affiché,
// normalisation d'une réponse brute RTDB.
// Pas de DOM, pas d'I/O. Double export navigateur/CommonJS pour les tests.

(function(){
  function _plain(s){
    // Comparaison sans accents ni casse.
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  /**
   * Nom d'auteur affiché pour une réponse du voyageur, à partir d'un
   * displayName, d'un email ou d'un nom déjà stocké.
   * - contient le nom d'un cycliste du voyage → ce nom, tel qu'écrit
   * - email → partie locale ; séparateurs . _ - → espaces ; Casse Des Mots
   * - vide → premier cycliste, sinon « Admin »
   * @param {*} value
   * @param {string[]} [riders]
   * @returns {string}
   */
  function normalizeAdminReplyAuthorName(value, riders){
    var names = Array.isArray(riders) ? riders.filter(Boolean) : [];
    var raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return names[0] || 'Admin';
    var lowered = _plain(raw);
    for (var i = 0; i < names.length; i++){
      if (lowered.indexOf(_plain(names[i])) !== -1) return names[i];
    }
    if (raw.indexOf('@') !== -1) raw = raw.split('@')[0];
    raw = raw.replace(/[._-]+/g, ' ').trim();
    if (!raw) return names[0] || 'Admin';
    return raw.split(/\s+/).map(function(part){
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    }).join(' ');
  }

  /**
   * Normalise une réponse admin brute RTDB ; null si absente ou sans texte.
   * @param {*} raw
   * @param {string[]} [riders]
   * @returns {{text:string, ts:number, authorName:string, likes:Object, replies:Object}|null}
   */
  function normalizeCommentReply(raw, riders){
    if (!raw || typeof raw !== 'object') return null;
    var text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) return null;
    return {
      text: text,
      ts: typeof raw.ts === 'number' ? raw.ts : 0,
      authorName: normalizeAdminReplyAuthorName(raw.authorName, riders),
      likes: (raw.likes && typeof raw.likes === 'object') ? raw.likes : {},
      replies: (raw.replies && typeof raw.replies === 'object') ? raw.replies : {}
    };
  }

  var api = {
    normalizeAdminReplyAuthorName: normalizeAdminReplyAuthorName,
    normalizeCommentReply: normalizeCommentReply
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.CommentsCore = api;
})();
