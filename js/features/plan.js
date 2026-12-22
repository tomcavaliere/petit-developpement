// plan.js
// Façon de voyager : tout prévoir (date de départ, nombre de jours, nuits) ou
// avancer au fil de la route. Phrase modifiable en tête des étapes.

function _editable(text,control){
  return '<span class="edit"><span aria-hidden="true">'+text+'</span>'+control+'</span>';
}
function _dateWords(iso){
  return new Date(iso+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long'}).replace(/^1 /,'1er ');
}
function _we(){return (trip.riders||[]).length>1;}

function _figures(){
  return kmLabel(route.km)+(route.up?' et '+PlanCore.formatInt(route.up)+'\u00a0m de montée':'');
}

function _planSentence(){
  var plan=trip.plan,n=plan.cuts.length+1,edit=canEditPlan();
  var hours=PlanCore.rideHours(route.km,route.up)/n;
  var maxDays=Math.max(n,Math.min(PlanCore.MAX_DAYS,Math.max(1,Math.floor(route.km/5))));
  var start=_dateWords(plan.start),count=n+(n>1?' jours':' jour'),pace=PlanCore.formatHours(hours);
  if(edit){
    var opts='';
    for(var i=1;i<=maxDays;i++)opts+='<option value="'+i+'"'+(i===n?' selected':'')+'>'+i+(i>1?' jours':' jour')+'</option>';
    var paces='<option value="" selected>'+pace+'</option>';
    [2,3,4,5,6,7,8,9,10].forEach(function(h){paces+='<option value="'+h+'">'+h+' h maximum</option>';});
    start=_editable(start,'<input type="date" value="'+escAttr(plan.start)+'" aria-label="Date de départ" data-action="setPlanStart" data-event="change">');
    count=_editable(count,'<select aria-label="Nombre de jours" data-action="setPlanDays" data-event="change">'+opts+'</select>');
    pace=_editable(pace,'<select aria-label="Heures de selle par jour" data-action="setPlanHours" data-event="change">'+paces+'</select>');
  }
  return _figures()+'. '+(_we()?'On part le ':'Je pars le ')+start+', '+(_we()?'on roule ':'je roule ')+count+
    ', soit environ '+pace+' de selle par jour.';
}

function _roadSentence(){
  var t=DaysCore.totals(days,route.km);
  if(!t.ridden)return _figures()+'. Rien n\'est prévu à l\'avance : ajoute chaque journée le soir, elle se surligne sur la trace.';
  return kmLabel(t.km)+' roulés en '+t.ridden+(t.ridden>1?' journées':' journée')+', '+kmLabel(t.avg)+' par jour en moyenne'+
    (t.up?', '+PlanCore.formatInt(t.up)+'\u00a0m de montée':'')+'. '+
    (t.left>1?'Encore '+kmLabel(t.left)+' jusqu\'à l\'arrivée.':'La trace est bouclée.');
}

/** Phrase du voyage et changement de façon de voyager. */
function renderPlan(){
  var box=document.getElementById('planBox');
  if(!box)return;
  if(_nightDrag)return;
  var more=document.getElementById('planMore'),at=document.activeElement;
  var focused=at&&(box.contains(at)||more.contains(at))?document.activeElement.dataset.action:'';
  var plan=trip.plan,isPlan=plan.mode==='plan',links='';
  if(canEditPlan()){
    links=isPlan
      ?'<button class="link" data-action="setPlanMode" data-arg="road">Avancer sans rien prévoir</button>'
      :'<button class="link" data-action="setPlanMode" data-arg="plan">Tout prévoir à l\'avance</button>';
    if(!(trip.places||[]).length)links+='<button class="link" id="townsBtn" data-action="findTowns">Trouver les villes d\'étape</button>';
  }
  box.innerHTML='<div class="plan"><h1>'+escHtml(trip.name)+'</h1><p class="plan-text">'+
    (isPlan?_planSentence():_roadSentence())+'</p></div>';
  more.innerHTML=links;
  if(focused){
    var el=document.getElementById('page-stages').querySelector('[data-action="'+focused+'"]');
    if(el)el.focus();
  }
}

// Un clic n'ouvre pas toujours le calendrier d'un champ date invisible.
function openDatePicker(el){
  if(typeof el.showPicker!=='function')return;
  try{el.showPicker();}catch(e){console.warn('[plan/date]',e);}
}
document.addEventListener('click',function(e){
  if(e.target.matches&&e.target.matches('.edit>input[type=date]'))openDatePicker(e.target);
});

function _hasRidden(){return days.some(function(d){return d.ridden;});}

function setPlanStart(iso){
  if(!canEditPlan()||!StagesCore.isValidStageDate(iso)){renderPlan();return;}
  trip.plan.start=iso;
  selectedDay='';
  saveTrip();
}

/** Répartit l'effort sur n journées ; ce qui est déjà roulé ne bouge pas. */
function _splitInto(n){
  var ridden=days.filter(function(d){return d.ridden&&d.cut>=0;});
  var kept=trip.plan.cuts.slice(0,ridden.length);
  if(!kept.length)return PlanCore.snapCuts(route,PlanCore.splitDays(route,n),trip.places);
  return kept.concat(PlanCore.snapCuts(route,PlanCore.splitDays(route,Math.max(1,n-kept.length),kept[kept.length-1].km),trip.places));
}

function setPlanDays(value){
  var n=Math.max(1,Math.min(PlanCore.MAX_DAYS,Math.round(Number(value))||1));
  if(!canEditPlan()||n===trip.plan.cuts.length+1)return;
  var ask=trip.plan.edited
    ?confirmDialog({title:'Répartir sur '+n+(n>1?' jours':' jour')+' ?',message:'Les nuits que tu as déplacées ou nommées seront remplacées.',okLabel:'Répartir'})
    :Promise.resolve(true);
  ask.then(function(ok){
    if(!ok){renderPlan();return;}
    trip.plan.cuts=_splitInto(n);
    trip.plan.edited=false;
    selectedDay='';
    saveTrip();
  });
}

function setPlanHours(value){
  var h=Number(value);
  if(!h)return;
  var n=Math.ceil(PlanCore.rideHours(route.km,route.up)/h-0.05);
  if(n>PlanCore.MAX_DAYS)showToast('Cela dépasse '+PlanCore.MAX_DAYS+' jours : le découpage s\'arrête là.','warn');
  if(Math.min(n,PlanCore.MAX_DAYS)===trip.plan.cuts.length+1){renderPlan();return;}
  setPlanDays(n);
}

function setPlanMode(mode){
  if(!canEditPlan())return;
  var plan=trip.plan;
  if(mode==='plan'&&!plan.cuts.length){
    plan.start=plan.start||(days.length?days[0].date:Utils.localISODate());
    plan.cuts=PlanCore.splitDays(route,PlanCore.suggestDays(route));
  }
  plan.mode=mode==='plan'?'plan':'road';
  selectedDay='';
  saveTrip();
  showToast(mode==='plan'
    ?'Les journées sont prévues : déplace les nuits sur la bande.'
    :'Plus rien n\'est prévu. Tes nuits restent en réserve si tu changes d\'avis.','info');
}

/** Avance ou recule une nuit de quelques kilomètres. */
function nudgeNight(cut,km){
  var i=Number(cut);
  if(!canEditPlan()||!trip.plan.cuts[i])return;
  trip.plan.cuts=PlanCore.moveCut(trip.plan.cuts,i,trip.plan.cuts[i].km+Number(km),route.km);
  trip.plan.edited=true;
  saveTrip();
}

function _patchNight(cut,change){
  var i=Number(cut),cuts=trip.plan.cuts.slice();
  if(!canEditPlan()||!cuts[i])return;
  cuts[i]=Object.assign({},cuts[i]);
  change(cuts[i]);
  trip.plan.cuts=cuts;
  trip.plan.edited=true;
  saveTrip();
}

function renameNight(cut,value){
  var name=String(value).trim().slice(0,60);
  _patchNight(cut,function(c){if(name)c.name=name;else delete c.name;});
}
function toggleRest(cut){
  _patchNight(cut,function(c){if(c.rest)delete c.rest;else c.rest=true;});
}

/** Villes traversées (Overpass), à la demande : leurs noms remplacent les dates. */
function findTowns(){
  if(!canEditPlan())return;
  var btn=document.getElementById('townsBtn');
  if(btn){btn.disabled=true;btn.textContent='Recherche des villes…';}
  var nights=days.map(function(d){return d.to;}).slice(0,-1);
  var url='https://overpass-api.de/api/interpreter?data='+encodeURIComponent(PlanCore.placesQuery(route,nights));
  Utils.safeFetch(url,{},{retries:1,timeout:30000})
    .then(function(r){return r.json();})
    .then(function(d){
      var rank={city:2,town:1,village:0};
      var found=(d.elements||[]).map(function(el){
        var t=el.tags||{};
        return {name:t['name:fr']||t.name,lat:el.lat,lon:el.lon,rank:rank[t.place]||0};
      });
      trip.places=PlanCore.projectPlaces(route,found,4);
      if(!trip.places.length)throw new Error('aucune ville trouvée');
      if(!trip.plan.edited&&!_hasRidden())trip.plan.cuts=PlanCore.snapCuts(route,trip.plan.cuts,trip.places);
      saveTrip();
    })
    .catch(function(err){
      console.error('[findTowns]',err);
      showToast('Le service de cartographie ne répond pas. Réessaie plus tard, ou nomme tes nuits à la main.','warn',6000);
      renderPlan();
    });
}

// ==== OÙ DORMIR ====
var _bedsFor='';       // date de la journée dont les campings sont affichés
var _bedsFound=null;   // null : recherche en cours

function bedsHtml(d){
  if(_bedsFor!==d.date)return '';
  if(!_bedsFound)return '<p class="muted beds">Recherche des campings…</p>';
  if(!_bedsFound.length)return '<p class="beds">Aucun camping à moins de 12 km. Avance ou recule la nuit de quelques kilomètres.</p>';
  return '<ul class="beds">'+_bedsFound.map(function(b,i){
    return '<li><div><b>'+escHtml(b.name)+'</b><span class="muted">à '+String(b.dist).replace('.',',')+'\u00a0km de l\'arrivée</span></div>'+
      '<button class="btn-line" data-action="chooseBed" data-arg="'+d.cut+'" data-arg2="'+i+'">Dormir ici</button></li>';
  }).join('')+'</ul>';
}

function findBeds(date){
  var d=dayByDate(date);
  if(!d)return;
  _bedsFor=date;_bedsFound=null;
  renderStages();
  var at=PlanCore.pointAtKm(route,d.to),dLon=.16/Math.cos(at[0]*Math.PI/180);
  fetchCampings({s:at[0]-.11,n:at[0]+.11,w:at[1]-dLon,e:at[1]+dLon}).then(function(list){
    if(_bedsFor!==date)return;
    _bedsFound=list.map(function(c){
      return {name:c.name||'Camping',lat:c.lat,lon:c.lon,dist:Math.round(GpxCore.haversineKm(at,[c.lat,c.lon])*10)/10};
    }).filter(function(c){return c.dist<=12;}).sort(function(a,b){return a.dist-b.dist;}).slice(0,6);
    renderStages();
  }).catch(function(err){
    console.error('[findBeds]',err);
    _bedsFor='';
    renderStages();
    showToast('Campings indisponibles pour le moment. Vérifie ta connexion.','warn');
  });
}

function chooseBed(cut,i){
  var bed=_bedsFound&&_bedsFound[Number(i)];
  if(!bed)return;
  _bedsFor='';
  _patchNight(cut,function(c){c.bed={name:bed.name,lat:bed.lat,lon:bed.lon};});
}
function removeBed(cut){
  _patchNight(cut,function(c){delete c.bed;});
}
