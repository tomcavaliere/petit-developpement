(function(){
  function countBravos(bravosData){
    return Object.keys(bravosData||{}).length;
  }
  function hasVoted(bravosData,visitorId){
    return !!(bravosData&&bravosData[visitorId]);
  }
  function buildKmInfoLabel(stage){
    if(!stage||!stage.kmDay)return '';
    var elevGain=Math.max(0,Math.round(Number(stage.elevGain)||0));
    return Math.round(stage.kmDay)+'\u00a0km'+(elevGain?', '+elevGain+'\u00a0m de mont\u00e9e':'');
  }
  function formatJournalDateLabel(dateISO,locale){
    return new Date(dateISO+'T12:00:00').toLocaleDateString(locale||'fr-FR',{weekday:'long',day:'numeric',month:'long'});
  }
  /**
   * Fusionne un snapshot distant des journaux avec les brouillons admin pas
   * encore confirmés par Firebase : un brouillon en attente gagne toujours sur
   * la valeur distante (sinon le listener temps réel écraserait la saisie).
   * Brouillon non-string → repli sur la valeur locale, sinon ''.
   * @param {Object<string,string>|null} remote   snapshot journals/ (peut être null)
   * @param {Object<string,*>|null} drafts        brouillons en attente par date
   * @param {Object<string,string>|null} local    journaux locaux courants
   * @returns {Object<string,string>} nouvel objet (aucune entrée n'est mutée)
   */
  function mergeRemoteWithDrafts(remote,drafts,local){
    var merged=Object.assign({},(remote&&typeof remote==='object')?remote:{});
    var pending=(drafts&&typeof drafts==='object')?drafts:{};
    var current=(local&&typeof local==='object')?local:{};
    Object.keys(pending).forEach(function(date){
      merged[date]=typeof pending[date]==='string'
        ?pending[date]
        :(typeof current[date]==='string'?current[date]:'');
    });
    return merged;
  }
  /**
   * @param {string[]} dates
   * @param {string[]|null} seen journées déjà vues ; null (première visite) → rien de neuf
   * @returns {string[]} les dates jamais vues
   */
  function unseenDates(dates,seen){
    if(!Array.isArray(seen))return [];
    return dates.filter(function(d){return seen.indexOf(d)===-1;});
  }
  /** @returns {string[]} la liste avec la date, sans doublon (nouvel objet si ajout). */
  function addSeen(seen,date){
    return seen.indexOf(date)===-1?seen.concat(date):seen;
  }
  /**
   * Journée en cours de lecture.
   * @param {{date:string,top:number}[]} entries dans l'ordre de la page
   * @param {number} line hauteur sous laquelle une entrée n'est pas encore atteinte
   * @param {boolean} atBottom fin de page : la dernière entrée ne montera pas plus haut
   * @returns {string}
   */
  function currentDay(entries,line,atBottom){
    if(!entries.length)return '';
    if(atBottom)return entries[entries.length-1].date;
    var date=entries[0].date;
    entries.forEach(function(e){if(e.top<=line)date=e.date;});
    return date;
  }
  var api={
    unseenDates:unseenDates,
    addSeen:addSeen,
    currentDay:currentDay,
    countBravos:countBravos,
    hasVoted:hasVoted,
    buildKmInfoLabel:buildKmInfoLabel,
    formatJournalDateLabel:formatJournalDateLabel,
    mergeRemoteWithDrafts:mergeRemoteWithDrafts
  };
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(typeof window!=='undefined')window.JournalCore=api;
})();
