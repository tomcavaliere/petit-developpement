// settings.js
// Onglet Voyage : nom, cyclistes, sauvegardes, installation, suppression.

var _installPrompt=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();_installPrompt=e;});

function _ridersHtml(){
  return trip.riders.map(function(name,i){
    return '<div class="rider"><input type="text" id="rider-'+i+'" value="'+escAttr(name)+'" maxlength="30" aria-label="Cycliste '+(i+1)+'" data-action="renameRider" data-event="change" data-arg="'+i+'">'+
      (trip.riders.length>1?'<button class="btn-icon" data-action="removeRider" data-arg="'+i+'" aria-label="Retirer '+escAttr(name)+'">'+icon('x')+'</button>':'')+'</div>';
  }).join('');
}

function renderSettings(){
  var box=document.getElementById('settingsBox');
  if(!box)return;
  var edit=canEditPlan(),html='';
  if(edit){
    html+='<div class="set"><label for="tripName">Nom du voyage</label>'+
      '<input type="text" id="tripName" value="'+escAttr(trip.name)+'" maxlength="80" data-action="renameTrip" data-event="change"></div>'+
      '<div class="set"><h2>Qui roule</h2><p class="muted">Ces prénoms servent aux dépenses et aux réponses du carnet.</p>'+_ridersHtml()+
      '<button class="btn-line" data-action="addRider">'+icon('plus')+'Ajouter un cycliste</button></div>';
  }else{
    html+='<div class="set"><h2>'+escHtml(trip.name)+'</h2><p>'+escHtml(trip.riders.join(' et '))+', '+kmLabel(route.km)+'.</p></div>';
  }
  html+='<div class="set"><h2>Emporter</h2><p class="muted">Les GPX vont dans ton compteur ou ton appli de navigation. Le carnet se garde en texte.</p><div class="set-row">'+
    '<button class="btn-line" data-action="exportAllGpx">'+icon('download')+'Un GPX par jour</button>'+
    '<button class="btn-line" data-action="exportJournal" data-arg="md">'+icon('download')+'Carnet en texte</button>'+
    '<button class="btn-line" data-action="exportJournal" data-arg="json">'+icon('download')+'Données en JSON</button></div></div>';
  if(window.LOCAL_MODE){
    html+='<div class="set"><h2>Où est ce voyage</h2><p>Uniquement dans ce navigateur, sur cet appareil. Si tu effaces les données du site, il disparaît : télécharge ton carnet de temps en temps.</p>'+
      '<div class="set-row"><button class="btn-line" data-action="goHome">Mes voyages</button>'+
      '<button class="link danger" data-action="deleteTrip">Supprimer ce voyage</button></div></div>';
  }
  html+='<div class="set"><h2>Sur ton téléphone</h2><p>Sur iPhone : ouvre cette page dans Safari, touche Partager, puis « Sur l\'écran d\'accueil ». Sur Android : menu du navigateur, puis « Installer l\'application ». Une fois ouverte, elle marche hors ligne, sauf le fond de carte.</p></div>';
  box.innerHTML=html;
}

function _saveSettings(){
  saveTrip();
  renderSettings();
}
function renameTrip(value){
  var name=String(value).trim().slice(0,80);
  if(name&&canEditPlan())trip.name=name;
  _saveSettings();
}

/** Un prénom renommé l'est aussi dans les dépenses déjà notées. */
function renameRider(i,value){
  var name=String(value).trim().slice(0,30),k=Number(i),before=trip.riders[k];
  if(!canEditPlan()||before===undefined)return;
  if(!name||(name!==before&&trip.riders.indexOf(name)!==-1)){
    showToast(name?'Ce prénom est déjà pris.':'Un cycliste a besoin d\'un prénom.','warn');
    renderSettings();
    return;
  }
  trip.riders=trip.riders.map(function(r,j){return j===k?name:r;});
  Object.keys(expenses).forEach(function(id){
    if(expenses[id].paidBy===before)tryWrite('set','expenses/'+id+'/paidBy',name);
  });
  _saveSettings();
}
function addRider(){
  if(!canEditPlan())return;
  var n=trip.riders.length+1;
  while(trip.riders.indexOf('Cycliste '+n)!==-1)n++;
  trip.riders=trip.riders.concat('Cycliste '+n);
  _saveSettings();
  var input=document.getElementById('rider-'+(trip.riders.length-1));
  if(input){input.focus();input.select();}
}
function removeRider(i){
  if(!canEditPlan()||trip.riders.length<2)return;
  var name=trip.riders[Number(i)];
  if(Object.keys(expenses).some(function(id){return expenses[id].paidBy===name;})){
    showToast(name+' a des dépenses à son nom : supprime-les d\'abord.','warn',5000);
    return;
  }
  trip.riders=trip.riders.filter(function(r){return r!==name;});
  _saveSettings();
}

function deleteTrip(){
  if(!window.LOCAL_MODE)return;
  confirmDialog({title:'Supprimer « '+trip.name+' » ?',message:'L\'itinéraire, le carnet, les photos et les dépenses seront effacés de cet appareil. Il n\'existe pas de copie ailleurs.',okLabel:'Supprimer'})
    .then(function(ok){
      if(!ok)return;
      var id=TripStore.openId();
      TripStore.flush().then(function(){return TripStore.remove(id);}).then(function(){location.hash='#accueil';})
        .catch(function(err){
          console.error('[deleteTrip]',err);
          showToast('Le voyage n\'a pas pu être supprimé.','error');
        });
    });
}
