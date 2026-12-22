// ribbon.js
// La bande : tout l'itinéraire déroulé de gauche à droite, surligné journée
// par journée. Le relief ne prend de la place que s'il y en a ; sur un
// itinéraire plat la bande est un simple trait de surligneur.

var _ribbonSize=null;    // { w, bandTop, base } du dernier rendu
var _nightDrag=null;     // { i, cuts, el } pendant un déplacement

function initRibbon(){
  var box=document.getElementById('ribbon');
  box.innerHTML='<div id="ribbonDraw"></div><div id="ribbonHandles"></div>';
  box.hidden=false;
  box.addEventListener('pointerdown',_startNightDrag);
  box.addEventListener('pointermove',_moveNightDrag);
  box.addEventListener('pointerup',_endNightDrag);
  box.addEventListener('pointercancel',_endNightDrag);
  box.addEventListener('keydown',_onNightKey);
  var width=0;
  new ResizeObserver(function(){
    if(box.clientWidth===width)return;
    width=box.clientWidth;
    renderRibbon();
  }).observe(box);
}

function _path(pts){
  return pts.map(function(p,i){return (i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1);}).join('');
}

function _rulerStep(totalKm,w){
  var steps=[5,10,20,50,100,200,500,1000];
  for(var i=0;i<steps.length;i++)if(steps[i]/totalKm*w>=62)return steps[i];
  return 2000;
}

function renderRibbon(){
  var box=document.getElementById('ribbon'),draw=document.getElementById('ribbonDraw');
  if(!draw||!box.clientWidth)return;
  var w=box.clientWidth,wide=isWide(),total=route.km||1;
  var data=PlanCore.ribbon(route,Math.min(900,Math.round(w/1.5)));
  var flags=25,band=26,relief=Math.round((wide?92:58)*data.relief);
  var base=flags+relief+band,h=base+24;
  function x(km){return km/total*w;}
  function y(v){return base-band-v/(data.relief||1)*relief;}
  var step=total/(data.pts.length-1);
  function slice(a,b){
    var i=Math.max(0,Math.ceil(a/step)),j=Math.min(data.pts.length-1,Math.floor(b/step));
    var out=[[x(a),y(_heightAt(data.pts,step,a))]];
    for(;i<=j;i++)out.push([x(data.pts[i].km),y(data.pts[i].h)]);
    out.push([x(b),y(_heightAt(data.pts,step,b))]);
    return out;
  }
  function area(a,b){return _path(slice(a,b))+'L'+x(b).toFixed(1)+' '+base+'L'+x(a).toFixed(1)+' '+base+'Z';}

  var svg='<svg height="'+h+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">';
  var done=days.reduce(function(m,d){return Math.max(m,d.to);},0);
  if(done<total-.5)svg+='<path fill="#E9EDEF" d="'+area(done,total)+'"/>';
  days.forEach(function(d){
    if(d.to<=d.from)return;
    svg+='<path class="rb-day" data-action="selectDay" data-arg="'+escAttr(d.date)+'" fill="'+inkHex(d)+'" fill-opacity="'+(isAhead(d)?.42:1)+'" d="'+area(d.from,d.to)+'"/>';
  });
  svg+='<path fill="none" stroke="#12161C" stroke-width="2" stroke-linejoin="round" d="'+_path(slice(0,total))+'"/>';
  // Coupures (ferry, train)
  route.breaks.forEach(function(k){
    var X=x(route.cum[k]);
    svg+='<path stroke="#fff" stroke-width="5" d="M'+X+' '+(base-band-relief)+'V'+base+'"/>';
  });
  var handles=_movableNights(w,total);
  PlanCore.ribbonLabels(trip.places||[],total,w,handles.map(function(d){return x(d.to);})).forEach(function(l){
    svg+='<text class="rb-place" x="'+l.x.toFixed(1)+'" y="'+(base-8)+'">'+escHtml(l.name)+'</text>';
  });
  // Bornes des nuits : numéro de la journée qui s'achève
  var lastX=-99;
  days.forEach(function(d){
    var X=x(d.to),Y=y(_heightAt(data.pts,step,d.to)),sel=d.date===selectedDay;
    if(d.to>=total-.5&&!sel)return;
    if(X-lastX<26&&!sel)return;
    lastX=X;
    var left=X+24>w;
    svg+='<path stroke="#12161C" stroke-width="1.8" d="M'+X.toFixed(1)+' '+(Y-22)+'V'+(base-band)+'"/>'+
      '<g class="rb-flag"><rect x="'+(left?X-23:X).toFixed(1)+'" y="'+(Y-22)+'" width="23" height="18" fill="'+inkHex(d)+'"'+(sel?' stroke="#12161C" stroke-width="2"':'')+'/>'+
      '<text x="'+(left?X-11.5:X+11.5).toFixed(1)+'" y="'+(Y-8.5)+'">'+d.n+'</text></g>';
  });
  var s=dayByDate(selectedDay);
  if(s)svg+='<path stroke="#12161C" stroke-width="5" d="M'+x(s.from).toFixed(1)+' '+(base+1)+'H'+x(s.to).toFixed(1)+'"/>';
  // Règle kilométrique
  svg+='<path stroke="#12161C" stroke-width="1.6" d="M0 '+base+'H'+w+'"/>';
  var big=_rulerStep(total,w);
  for(var k=big;k<total;k+=big){
    svg+='<path stroke="#12161C" stroke-width="1.4" d="M'+x(k).toFixed(1)+' '+base+'v7"/>';
    if(x(k)<w-24)svg+='<text class="rb-km" x="'+x(k).toFixed(1)+'" y="'+(base+20)+'">'+PlanCore.formatInt(k)+(k===big?' km':'')+'</text>';
  }
  draw.innerHTML=svg+'</svg>';
  _ribbonSize={w:w};
  if(!_nightDrag)_renderHandles(handles,total);
}

function _heightAt(pts,step,km){
  var f=Math.max(0,Math.min(pts.length-1,km/step)),i=Math.floor(f),j=Math.min(pts.length-1,i+1);
  return pts[i].h+(pts[j].h-pts[i].h)*(f-i);
}

// Poignées : une par nuit à venir s'il y a la place, sinon seulement celle de
// la journée choisie (cible tactile de 44 px).
function _movableNights(w,total){
  if(!canEditPlan()||trip.plan.mode!=='plan')return [];
  var movable=days.filter(function(d){return d.cut>=0&&!d.ridden;});
  var tight=movable.some(function(d,i){return i&&(d.to-movable[i-1].to)/total*w<48;});
  return tight?movable.filter(function(d){return d.date===selectedDay;}):movable;
}

function _renderHandles(movable,total){
  var box=document.getElementById('ribbonHandles');
  var focused=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.night:undefined;
  box.innerHTML='';
  movable.forEach(function(d){
    var el=document.createElement('div');
    el.className='rb-handle';
    el.style.left=(d.to/total*100)+'%';
    el.tabIndex=0;
    el.dataset.night=d.cut;
    el.setAttribute('role','slider');
    el.setAttribute('aria-label','Nuit après le jour '+d.n);
    el.setAttribute('aria-valuemin','0');
    el.setAttribute('aria-valuemax',Math.round(total));
    _labelHandle(el,d);
    box.appendChild(el);
    if(focused===String(d.cut))el.focus();
  });
}

function _labelHandle(el,d){
  el.setAttribute('aria-valuenow',Math.round(d.to));
  el.setAttribute('aria-valuetext','km '+Math.round(d.to)+(d.end?', '+d.end:'')+', journée de '+Math.round(d.km)+'\u00a0km');
}

function _startNightDrag(e){
  var el=e.target.closest('.rb-handle');
  if(!el)return;
  e.preventDefault();
  el.setPointerCapture(e.pointerId);
  el.focus();
  el.classList.add('drag');
  var tip=document.createElement('div');
  tip.className='rb-tip';
  _nightDrag={i:Number(el.dataset.night),before:trip.plan.cuts,el:el,tip:tip,moved:false};
}

function _moveNightDrag(e){
  if(!_nightDrag||!_ribbonSize)return;
  var left=document.getElementById('ribbon').getBoundingClientRect().left;
  var km=(e.clientX-left)/_ribbonSize.w*route.km;
  // Aimant : la nuit s'arrête volontiers dans une ville.
  var reach=7/_ribbonSize.w*route.km;
  (trip.places||[]).forEach(function(p){if(Math.abs(p.km-km)<reach){km=p.km;reach=Math.abs(p.km-km);}});
  trip.plan.cuts=PlanCore.moveCut(_nightDrag.before,_nightDrag.i,km,route.km);
  _nightDrag.moved=true;
  if(_nightDrag.frame)return;
  _nightDrag.frame=requestAnimationFrame(function(){
    if(!_nightDrag)return;
    _nightDrag.frame=0;
    refreshDays();
    renderRibbon();
    if(activeTab()==='stages')renderStages();
    var d=days.find(function(x){return x.cut===_nightDrag.i;});
    var pct=d.to/route.km*100;
    _nightDrag.el.style.left=pct+'%';
    _labelHandle(_nightDrag.el,d);
    _nightDrag.tip.textContent=(d.end||'km '+Math.round(d.to))+', '+Math.round(d.km)+'\u00a0km';
    _nightDrag.tip.style.left=Math.max(14,Math.min(86,pct))+'%';
    if(!_nightDrag.tip.isConnected)document.getElementById('ribbon').appendChild(_nightDrag.tip);
  });
}

function _endNightDrag(e){
  if(!_nightDrag)return;
  var drag=_nightDrag;
  _nightDrag=null;
  if(drag.frame)cancelAnimationFrame(drag.frame);
  drag.tip.remove();
  drag.el.classList.remove('drag');
  if(e.type==='pointercancel'){trip.plan.cuts=drag.before;refreshDays();renderRibbon();return;}
  if(!drag.moved)return;
  trip.plan.edited=true;
  saveTrip();
}

function _onNightKey(e){
  var el=e.target.closest('.rb-handle');
  if(!el)return;
  var step={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10}[e.key];
  if(!step)return;
  e.preventDefault();
  nudgeNight(el.dataset.night,step);
}
