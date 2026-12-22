// activity.js
// Admin-only activity dashboard + connection event tracking.

// Logique pure (normalisation, filtres, séries, classement) : js/core/activity-core.js.

function _activityRandomToken(){
  if(window.crypto&&typeof window.crypto.randomUUID==='function')return window.crypto.randomUUID();
  if(window.crypto&&typeof window.crypto.getRandomValues==='function'){
    var arr=new Uint32Array(4);
    window.crypto.getRandomValues(arr);
    return Array.from(arr).map(function(v){return v.toString(16).padStart(8,'0');}).join('');
  }
  return Date.now()+'_'+Math.random().toString(36).slice(2,12);
}

function showMoreActivityEntries(){
  activityVisibleCount+=ACTIVITY_INITIAL_EVENTS;
  renderActivity();
}

function renderActivity(){
  if(!isAdmin)return;
  var summaryEl=document.getElementById('activitySummary');
  var timelineEl=document.getElementById('activityTimeline');
  var usersEl=document.getElementById('activityUsers');
  var listEl=document.getElementById('activityList');
  if(!summaryEl||!timelineEl||!usersEl||!listEl)return;

  var entries=ActivityCore.prepareEntries(activity,trip.riders);
  if(!entries.length){
    summaryEl.innerHTML='<p class="empty">Personne ne s\'est encore connecté au carnet.</p>';
    timelineEl.innerHTML=usersEl.innerHTML=listEl.innerHTML='';
    return;
  }

  var stats=ActivityCore.summarize(entries);
  summaryEl.innerHTML='<div class="activity-lead">'+[
    [stats.total,'connexions en tout'],[stats.visitors,'visites de proches'],
    [stats.uniqueUsers,'personnes différentes'],[stats.suspicious,'alertes de sécurité']
  ].map(function(x){
    return '<p class="activity-card"><b class="activity-num">'+x[0]+'</b>'+x[1]+'</p>';
  }).join('')+'</div>';

  function max(list){return list.reduce(function(m,it){return Math.max(m,it.count);},1);}
  var series=ActivityCore.lastDaysSeries(entries,7,Utils.localISODate),most=max(series);
  timelineEl.innerHTML='<div class="block"><h2>Sept derniers jours</h2><div class="bars">'+series.map(function(it){
    var label=new Date(it.date+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric'});
    return _barHtml(label,it.count,it.count/most,'activity-bar-item');
  }).join('')+'</div></div>';

  var top=ActivityCore.topUsers(entries,30),first=max(top);
  usersEl.innerHTML='<div class="block"><h2>Qui suit le voyage</h2><div class="bars">'+top.map(function(u){
    return _barHtml(u.name,u.count,u.count/first);
  }).join('')+'</div></div>';

  var recent=entries.slice(0,activityVisibleCount),remaining=entries.length-recent.length;
  listEl.innerHTML='<div class="block"><h2>Dernières connexions</h2>'+recent.map(function(e){
    return '<div class="activity-event"><b>'+escHtml(e.name)+'</b><span>'+formatTime(e.ts)+
      (e.type==='visitor_login'?'':', '+escHtml(ActivityCore.typeLabel(e.type).toLowerCase()))+'</span></div>';
  }).join('')+(remaining>0
    ?'<div class="load-more-wrap"><button class="btn-line" data-action="showMoreActivityEntries">Voir la suite ('+remaining+')</button></div>':'')+'</div>';
}

function initActivity(){
  if(!isAdmin)return;
  if(_unsubActivity){_unsubActivity();_unsubActivity=null;}
  if(!Db.ready())return;
  _unsubActivity=Db.on('activity',
    function(snap){
      activity=snap.val()||{};
      renderActivity();
    },
    function(err){
      console.error('[activity] listen failed',err);
      showToast('L\'activité n\'a pas pu se charger.','error');
    }
  );
}

function trackActivityEvent(type,payload){
  if(!Db.ready())return;
  var cleanType=ActivityCore.normalizeType(type);
  if(cleanType==='other')return;
  // Carnet archivé : la finalité du suivi (voir qui suit le voyage) a pris
  // fin — plus aucune connexion enregistrée, admin compris (RGPD, conservation).
  if(ARCHIVED)return;
  payload=payload&&typeof payload==='object'?payload:{};
  var fallback=cleanType==='admin_login'?'Admin':'Visiteur';
  var name=ActivityCore.safeString(payload.name,60,fallback);
  if(!name)return;
  var id='a_'+_activityRandomToken();
  var eventData={
    type:cleanType,
    name:name,
    ts:Date.now()
  };
  Db.set('activity/'+id,eventData).catch(function(err){
    console.error('[activity/track]',err);
  });
}
