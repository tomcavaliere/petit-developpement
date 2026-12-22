// weather.js
// Météo à trois jours (Open-Meteo), demandée explicitement : aucun appel
// tiers tant que le voyageur n'a pas appuyé sur le bouton.

var _weatherHtml='';

function renderWeatherEntry(){
  var box=document.getElementById('weatherBox');
  if(!box)return;
  box.innerHTML=!isAdmin?'':_weatherHtml||
    '<button class="link" data-action="fetchWeather">Voir la météo des trois prochains jours</button>';
}

function _weatherPlace(){
  var pos=getCurrentPos();
  var km=pos?pos.kmTotal:0,name=PlanCore.placeAt(trip.places||[],km);
  return {lat:pos?pos.lat:route.pts[0][0],lon:pos?pos.lon:route.pts[0][1],
    label:name?'à '+name:(pos?'à ta position':'au départ')};
}

function fetchWeather(){
  var at=_weatherPlace();
  var url='https://api.open-meteo.com/v1/forecast?latitude='+at.lat.toFixed(3)+'&longitude='+at.lon.toFixed(3)+
    '&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum,windspeed_10m_max'+
    '&timezone=auto&forecast_days=3';
  _weatherHtml='<p class="muted block">Chargement de la météo…</p>';
  renderWeatherEntry();
  Utils.safeFetch(url,{},{retries:2,timeout:10000}).then(function(r){return r.json();}).then(function(d){
    var list=WeatherCore.buildWeatherDays(d.daily);
    if(!list.length)throw new Error('Réponse météo invalide');
    _weatherHtml='<div class="block"><h2>Météo '+escHtml(at.label)+'</h2><div class="weather">'+list.map(function(w){
      return '<div><b>'+escHtml(w.label)+'</b>'+icon(w.icon)+'<span>'+escHtml(w.desc)+'</span>'+
        '<span><b>'+w.tmax+'°</b> <span class="muted">'+w.tmin+'°</span></span>'+
        '<span class="muted">'+(w.hasRain?w.rain.toFixed(1).replace('.',',')+' mm':'pas de pluie')+'</span>'+
        '<span class="muted">vent '+w.wind+' km/h</span></div>';
    }).join('')+'</div></div>';
    renderWeatherEntry();
  }).catch(function(e){
    console.warn('[weather]',e);
    _weatherHtml='';
    renderWeatherEntry();
    showToast('Météo indisponible. Vérifie ta connexion.','warn');
  });
}
