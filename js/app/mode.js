// mode.js
// Choisit le mode de l'application. Chargé SANS defer (la CSP interdit les
// scripts inline) : évalué au parse, avant tout script différé.
// Nécessite js/core/demo-core.js chargé juste avant (lui aussi sans defer).
(function(){
  function read(key){
    try{return localStorage.getItem(key);}catch(e){console.error('[mode]',e);return null;}
  }
  var mode=window.DemoCore.resolveMode({
    hash:location.hash,
    demoFlag:read('ev1-demo'),
    openTrip:read('bt-open'),
    authed:read('ev1-visitor-auth')==='1'
  });
  window.APP_MODE=mode;
  window.DEMO_MODE=mode==='demo';
  window.LOCAL_MODE=mode==='local';
  window.HOME_MODE=mode==='home';
  // Seul le carnet partagé parle à Firebase et lit les caches ev1-*.
  window.SHARED_MODE=mode==='trip';
  document.documentElement.dataset.mode=mode;
  // Suivre un lien #carnet / #demo / #accueil depuis l'application change de mode.
  window.addEventListener('hashchange',function(){
    if(/^#(demo|carnet|accueil)$/.test(location.hash))location.reload();
  });
})();
