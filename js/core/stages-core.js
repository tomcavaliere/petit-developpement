(function(){
  function formatStageDateLabel(dateISO){
    return new Date(dateISO+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
  }
  function computeRecapTotals(kmDone,kmLeft,nbDays,totalKm){
    var pct=Math.max(0,Math.min(100,Math.round((kmDone/totalKm)*100)));
    var avgKmPerDay=nbDays>0?Math.round(kmDone/nbDays):0;
    return {pct:pct,avgKmPerDay:avgKmPerDay};
  }
  // Date calendaire locale YYYY-MM-DD (même règle que Utils.localISODate ;
  // dupliquée ici pour garder ce module pur autonome).
  function localISODate(ts){
    var d=new Date(ts);
    var m=d.getMonth()+1,day=d.getDate();
    return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(day<10?'0':'')+day;
  }
  function isValidStageDate(dateISO){
    if(typeof dateISO!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(dateISO))return false;
    var parts=dateISO.split('-').map(function(v){return Number(v);});
    var dt=new Date(Date.UTC(parts[0],parts[1]-1,parts[2]));
    return dt.getUTCFullYear()===parts[0]&&dt.getUTCMonth()===(parts[1]-1)&&dt.getUTCDate()===parts[2];
  }
  /**
   * Vérifie qu'une journée peut être ajoutée à cette date.
   * @param {string} dateISO
   * @param {Object<string, object>|null} stages
   * @param {number} [nowTs]
   * @returns {{ok:boolean, error?:string}}
   */
  function checkNewStageDate(dateISO,stages,nowTs){
    if(!isValidStageDate(dateISO))return {ok:false,error:'Choisis une date valide.'};
    if(stages&&stages[dateISO])return {ok:false,error:'Cette journée est déjà enregistrée.'};
    var refNow=(typeof nowTs==='number'&&isFinite(nowTs)&&nowTs>0)?nowTs:Date.now();
    if(dateISO>localISODate(refNow))return {ok:false,error:'Cette journée n\u2019a pas encore eu lieu.'};
    return {ok:true};
  }
  /**
   * Kilomètre atteint avant une date : celui de la dernière journée précédente.
   * @param {Object<string, object>|null} stages
   * @param {string} dateISO
   * @returns {number}
   */
  function kmBefore(stages,dateISO){
    var dates=Object.keys(stages||{}).filter(function(d){return d<dateISO;}).sort();
    return dates.length?Number(stages[dates[dates.length-1]].kmTotal)||0:0;
  }
  /**
   * Liste les chemins Firebase Storage rattachés à une étape (photos + vidéos),
   * pour les supprimer avec l'étape.
   * Photos : meta {url, path, ts} → path ; entrées legacy base64 ignorées (rien dans Storage).
   * Vidéos : stockées sous videos/{date}/{id} (même id que dans RTDB).
   * @param {string} dateISO
   * @param {Object<string, *>|null} photosTree  contenu de photos/{date}
   * @param {Object<string, *>|null} videosTree  contenu de videos/{date}
   * @returns {string[]}
   */
  function collectStageStoragePaths(dateISO,photosTree,videosTree){
    var paths=[];
    if(photosTree&&typeof photosTree==='object'){
      Object.keys(photosTree).forEach(function(id){
        var photo=photosTree[id];
        if(photo&&typeof photo==='object'&&typeof photo.path==='string'&&photo.path)paths.push(photo.path);
      });
    }
    if(videosTree&&typeof videosTree==='object'){
      Object.keys(videosTree).forEach(function(id){
        paths.push('videos/'+dateISO+'/'+id);
      });
    }
    return paths;
  }
  /**
   * Nombre de jours de voyage affiché (compteur « J »).
   * Les visiteurs ne chargent /stages qu'à l'ouverture du carnet, alors que
   * /tracks est chargé au démarrage : tant que les étapes sont inconnues, on
   * compte les jours ayant un tracé GPX (cohérent avec les km parcourus,
   * calculés sur ces mêmes tracés) plutôt que d'afficher J0.
   * @param {Object<string,*>|null} stages
   * @param {Object<string,*>|null} tracks
   * @returns {number}
   */
  function dayCount(stages,tracks){
    var nbStages=Object.keys(stages||{}).length;
    if(nbStages)return nbStages;
    return Object.keys(tracks||{}).length;
  }
  var api={
    dayCount:dayCount,
    formatStageDateLabel:formatStageDateLabel,
    computeRecapTotals:computeRecapTotals,
    isValidStageDate:isValidStageDate,
    checkNewStageDate:checkNewStageDate,
    kmBefore:kmBefore,
    collectStageStoragePaths:collectStageStoragePaths
  };
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(typeof window!=='undefined')window.StagesCore=api;
})();
