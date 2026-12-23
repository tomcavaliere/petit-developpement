// journal-nav.js
// Barre des journées du carnet et repère « Nouveau » pour les proches.
// Une journée est « vue » quand son titre reste SEEN_DWELL_MS à l'écran ;
// la liste n'est écrite sur l'appareil que pour un carnet partagé.

var JOURNAL_SEEN_KEY='ev1-journal-seen';
var SEEN_DWELL_MS=2000;
var _demoSeen=null;        // exemple : en mémoire, jamais persisté
var _newAtOpen={};         // journées nouvelles à cette visite (le titre garde sa mention)
var _seenObserver=null;
var _seenTimers={};
var _pinnedDay='';         // journée visée par la barre, tant qu'on ne défile pas soi-même
var _stripFrame=0;
var _jumpObserver=null;
var _jumpTimer=0;

/** Seuls les lecteurs (pas l'auteur) ont des nouveautés. */
function _isJournalReader(){return !isAdmin&&hasReaders();}

/** @returns {string[]|null} journées déjà vues, null à la première visite. */
function _loadSeen(){
  if(!window.SHARED_MODE)return _demoSeen;
  try{
    var v=JSON.parse(localStorage.getItem(JOURNAL_SEEN_KEY)||'null');
    return Array.isArray(v)?v:null;
  }catch(e){console.error('[journal/seen]',e);return null;}
}

function _storeSeen(list){
  if(!window.SHARED_MODE){_demoSeen=list;return;}
  try{localStorage.setItem(JOURNAL_SEEN_KEY,JSON.stringify(list));}
  catch(e){console.error('[journal/seen]',e);}
}

/**
 * À appeler avant le rendu des journées : à la première visite tout est tenu
 * pour vu, une fois les journées réellement chargées.
 * @param {string[]} dates journées visibles
 */
function prepareSeenDays(dates){
  if(!_isJournalReader()||!_stagesFetchedAt)return;
  var seen=_loadSeen();
  if(!seen){
    // L'exemple laisse les deux dernières journées à découvrir.
    seen=window.DEMO_MODE?dates.slice(2):dates.slice();
    _storeSeen(seen);
  }
}

function isNewDay(date){
  if(!_isJournalReader())return false;
  if(JournalCore.unseenDates([date],_loadSeen()).length)_newAtOpen[date]=true;
  return !!_newAtOpen[date];
}

function observeSeenDays(){
  if(_seenObserver)_seenObserver.disconnect();
  Object.keys(_seenTimers).forEach(function(d){clearTimeout(_seenTimers[d]);});
  _seenTimers={};
  if(!_isJournalReader()||!('IntersectionObserver' in window))return;
  _seenObserver=new IntersectionObserver(function(list){
    list.forEach(function(o){
      var date=o.target.closest('.journal-entry').dataset.date;
      clearTimeout(_seenTimers[date]);
      if(o.isIntersecting)_seenTimers[date]=setTimeout(function(){_markDaySeen(date);},SEEN_DWELL_MS);
    });
  },{threshold:1});
  var seen=_loadSeen();
  document.querySelectorAll('#journalList .journal-entry').forEach(function(entry){
    if(JournalCore.unseenDates([entry.dataset.date],seen).length)_seenObserver.observe(entry.querySelector('.j-title'));
  });
}

function _markDaySeen(date){
  var seen=_loadSeen();
  // Onglet caché ou carnet derrière le mot de passe : personne ne lit.
  if(!seen||document.visibilityState!=='visible'||activeTab()!=='journal'||!isVisitorAuthenticated())return;
  _storeSeen(JournalCore.addSeen(seen,date));
  var chip=document.querySelector('#dayStrip .ds-day[data-arg="'+escAttr(date)+'"]');
  if(!chip)return;
  chip.classList.remove('unseen');
  chip.setAttribute('aria-label',chip.dataset.label);
}

/** @param {string[]} dates journées visibles, de la plus récente à la plus ancienne. */
function renderDayStrip(dates){
  var nav=document.getElementById('dayStrip');
  // Les journées racontées, puis celles à venir pour situer le voyage.
  var list=days.filter(function(d){return !d.ridden||dates.indexOf(d.date)!==-1;}).map(function(d){return d.date;});
  nav.hidden=!dates.length||list.length<2;
  if(nav.hidden){nav.innerHTML='';return;}
  var focused=nav.contains(document.activeElement)?document.activeElement.dataset.arg:null;
  var reader=_isJournalReader(),seen=_loadSeen();
  nav.innerHTML='<button class="ds-arrow" data-action="stepJournalDay" data-arg="-1" aria-label="Journée précédente">'+icon('left')+'</button>'+
    '<div class="ds-days">'+list.map(function(date){
      var d=dayByDate(date),label='Jour '+d.n+', '+JournalCore.formatJournalDateLabel(date);
      var ahead=!d.ridden;
      var unseen=!ahead&&reader&&JournalCore.unseenDates([date],seen).length>0;
      if(ahead)label+=', à venir';
      return '<button class="ds-day '+inkClass(d)+(unseen?' unseen':'')+(ahead?' ahead" aria-disabled="true':'')+'" data-action="goJournalDay" data-arg="'+escAttr(date)+'" data-label="'+escAttr(label)+'" aria-label="'+escAttr(label+(unseen?', nouveau':''))+'"><span>'+d.n+'</span></button>';
    }).join('')+'</div>'+
    '<button class="ds-arrow" data-action="stepJournalDay" data-arg="1" aria-label="Journée suivante">'+icon('right')+'</button>';
  if(focused){
    var again=nav.querySelector('[data-arg="'+escAttr(focused)+'"]');
    if(again)again.focus({preventScroll:true});
  }
}

function _setCurrentChip(date){
  var box=document.querySelector('#dayStrip .ds-days');
  if(!box)return;
  box.querySelectorAll('.ds-day').forEach(function(chip){
    if(chip.dataset.arg!==date){chip.removeAttribute('aria-current');return;}
    chip.setAttribute('aria-current','true');
    // Défilement de la barre seule : scrollIntoView déplacerait aussi la page.
    box.scrollLeft=chip.offsetLeft-(box.clientWidth-chip.offsetWidth)/2;
  });
}

/** Journée en cours de lecture, d'après la position des entrées sous la barre. */
function syncDayStrip(){
  var nav=document.getElementById('dayStrip');
  if(nav.hidden||activeTab()!=='journal')return;
  var entries=Array.from(document.querySelectorAll('#journalList .journal-entry'));
  if(!entries.length)return;
  var scroller=_journalScroller();
  var atBottom=scroller.scrollTop>0&&scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-2;
  var line=nav.getBoundingClientRect().bottom+40;
  var date=_pinnedDay||JournalCore.currentDay(entries.map(function(e){
    return {date:e.dataset.date,top:e.getBoundingClientRect().top};
  }),line,atBottom);
  var chip=nav.querySelector('.ds-day[aria-current]');
  if(!chip||chip.dataset.arg!==date)_setCurrentChip(date);
}

/** La page défile sur grand écran, le contenu entier sur téléphone. */
function _journalScroller(){
  return isWide()?document.getElementById('page-journal'):document.getElementById('content');
}

function _stopJump(){
  if(_jumpObserver){_jumpObserver.disconnect();_jumpObserver=null;}
  clearTimeout(_jumpTimer);
}

/** Amène à une journée, même pas encore affichée. */
function goJournalDay(date){
  var day=dayByDate(date);
  if(day&&!day.ridden){showToast('Jour '+day.n+' : pas encore roulé.');return;}
  var selector='#journalList .journal-entry[data-date="'+escAttr(date)+'"]';
  if(!document.querySelector(selector)&&journalVisibleCount!==Number.MAX_SAFE_INTEGER)showMoreJournalEntries();
  var entry=document.querySelector(selector);
  if(!entry){if(day)showToast('Jour '+day.n+' : pas encore de récit.');return;}
  _stopJump();
  _pinnedDay=date;
  var align=function(){entry.scrollIntoView({block:'start',behavior:'auto'});};
  align();
  _setCurrentChip(date);
  // Les photos des journées traversées arrivent après : on recale un instant.
  if('ResizeObserver' in window){
    _jumpObserver=new ResizeObserver(align);
    _jumpObserver.observe(document.getElementById('journalList'));
    _jumpTimer=setTimeout(_stopJump,1500);
  }
}

/** @param {string} step '-1' journée d'avant, '1' journée d'après. */
function stepJournalDay(step){
  var chips=Array.from(document.querySelectorAll('#dayStrip .ds-day:not(.ahead)'));
  var i=chips.findIndex(function(c){return c.hasAttribute('aria-current');});
  var next=chips[i+Number(step)];
  if(next)goJournalDay(next.dataset.arg);
}

function _releaseDayPin(e){
  if(e.target&&e.target.closest&&e.target.closest('#dayStrip'))return;
  _pinnedDay='';
  _stopJump();
}

['wheel','touchstart','pointerdown','keydown'].forEach(function(type){
  document.addEventListener(type,_releaseDayPin,{capture:true,passive:true});
});
document.addEventListener('scroll',function(){
  if(_stripFrame)return;
  _stripFrame=requestAnimationFrame(function(){_stripFrame=0;syncDayStrip();});
},{capture:true,passive:true});
