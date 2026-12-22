// demo-mode.js
// Entrée, sortie et bandeau du voyage d'exemple. Le stockage en mémoire vit
// dans js/services/memory-backend.js, le contenu dans demo-data.js.

// Entrée dans l'exemple : appelée depuis l'accueil, donc définie dans tous les modes.
function enterDemoMode(){
  try{localStorage.setItem('ev1-demo','1');}catch(e){console.error('[demo/enter]',e);}
  location.hash='#demo';
  location.reload();
}

// Sortie : retire le flag et revient à l'accueil.
function exitDemoMode(){
  try{localStorage.removeItem('ev1-demo');}catch(e){console.error('[demo/exit]',e);}
  goHome();
}

// Bascule entre le voyageur (tout est modifiable) et un proche (lecture, bravos, commentaires).
function demoToggleAdmin(){
  if(!window.DEMO_MODE)return;
  if(isAdmin){logoutAdmin();return;}
  window._fbSignIn().catch(function(err){console.error('[demo/admin]',err);});
}

function _updateDemoBtn(){
  var btn=document.getElementById('demoAdminBtn');
  if(btn)btn.textContent=isAdmin?'Voir comme un proche':'Revenir à mon voyage';
}

function initDemoBanner(){
  if(!window.DEMO_MODE)return;
  var banner=document.getElementById('demoBanner');
  banner.hidden=false;
  _updateDemoBtn();
  Events.on('admin:toggled',_updateDemoBtn);
}
