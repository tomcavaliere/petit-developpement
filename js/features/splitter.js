// splitter.js
// Grand écran : la bordure entre le bandeau et la carte se pousse à la souris,
// au doigt ou aux flèches. La préférence est une part de la largeur (bt-panel),
// pour rester juste quand la fenêtre change.

var PANEL_KEY='bt-panel';
var PANEL_DEFAULT=0.45;
var PANEL_STEP=24;
var _panelShare=PANEL_DEFAULT;
var _panelFrame=0;

function _applyPanel(){
  var bar=document.getElementById('splitter'),total=document.body.clientWidth;
  var px=Utils.clampPanel(_panelShare*total,total);
  document.documentElement.style.setProperty('--panel',px+'px');
  bar.setAttribute('aria-valuenow',Math.round(px/total*100));
  bar.setAttribute('aria-valuetext','Bandeau : '+Math.round(px/total*100)+' % de la largeur');
  if(_panelFrame)return;
  _panelFrame=requestAnimationFrame(function(){
    _panelFrame=0;
    if(map&&isWide())map.invalidateSize();
  });
}

function _setPanel(px){
  var total=document.body.clientWidth;
  _panelShare=Utils.clampPanel(px,total)/total;
  _applyPanel();
}

function _storePanel(){
  try{localStorage.setItem(PANEL_KEY,_panelShare.toFixed(3));}
  catch(e){console.error('[splitter]',e);}
  document.querySelectorAll('.j-ta').forEach(resizeJournalTextarea);
}

function initSplitter(){
  var bar=document.getElementById('splitter');
  try{
    var saved=parseFloat(localStorage.getItem(PANEL_KEY));
    if(saved>0&&saved<1)_panelShare=saved;
  }catch(e){console.error('[splitter]',e);}
  bar.hidden=false;
  bar.addEventListener('pointerdown',function(e){
    if(e.button!==0)return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    bar.focus();
    document.body.classList.add('resizing');
  });
  bar.addEventListener('pointermove',function(e){
    if(bar.hasPointerCapture(e.pointerId))_setPanel(e.clientX);
  });
  bar.addEventListener('lostpointercapture',function(){
    document.body.classList.remove('resizing');
    _storePanel();
  });
  bar.addEventListener('dblclick',function(){_panelShare=PANEL_DEFAULT;_applyPanel();_storePanel();});
  bar.addEventListener('keydown',function(e){
    var step={ArrowLeft:-PANEL_STEP,ArrowRight:PANEL_STEP,Home:-1e6,End:1e6}[e.key];
    if(!step)return;
    e.preventDefault();
    _setPanel(_panelShare*document.body.clientWidth+step);
    _storePanel();
  });
  window.addEventListener('resize',_applyPanel);
  _applyPanel();
}
