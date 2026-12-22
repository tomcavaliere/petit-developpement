// demo-data.js
// Voyage d'exemple : contenu 100 % fictif, posé sur l'itinéraire de
// demo-route.js. Les dates sont calées sur aujourd'hui : le voyage est toujours
// en cours (six journées roulées, quatre à venir).

var DEMO_RIDDEN=6;
// Villes où l'on dort, dans l'ordre de l'itinéraire.
var DEMO_NIGHTS=['Cluses','Flumet','Bourg-Saint-Maurice','Lanslebourg','Valloire','Briançon','Barcelonnette','Guillaumes','Saint-Martin-Vésubie'];

var DEMO_DAYS=[
  {text:'Premier coup de pédale au bord du lac, sacoches trop pleines et grand sourire. La montée vers Morzine remet les idées en place : on roulera moins vite que prévu. Soir calme à Cluses, tente montée avant la nuit.',
    photos:['lac','village'],bravos:7,
    comments:[['Jeanne','C\'est parti ! On suit chaque kilomètre depuis la cuisine.'],['Marc','Pensez à boire.']],reply:'Promis, deux bidons par col.'},
  {text:'Deux cols dans la journée. Le premier se grimpe à la fraîche, le second au soleil, et ce n\'est pas du tout la même histoire. Pause tarte aux myrtilles à La Clusaz, parfaitement indispensable.',
    photos:['lacets','cafe'],bravos:5,comments:[['Léo','La tarte compte comme ravitaillement technique.']]},
  {text:'La route monte en lacets au-dessus du barrage et il n\'y a plus un bruit. Orage en vue au sommet : descente prudente, vestes fermées, mains gelées. Arrivés à Bourg-Saint-Maurice cinq minutes avant les grosses gouttes.',
    photos:['orage','lacets'],bravos:9,comments:[['Jeanne','Le ciel de la photo fait peur.'],['Paul','Belle étape, bravo !']]},
  {text:'Partis à 6 h pour passer le col avant les nuages. Les derniers kilomètres se font à 7 km/h, sans croiser personne. Tout en haut, un café et une demi-heure à regarder la Maurienne. La descente jusqu\'à Bonneval nous a gelé les doigts.',
    photos:['col','marmotte','tunnel'],bravos:12,
    comments:[['Marc','2 764 m avec les sacoches, chapeau. Vous dormez où demain ?']],reply:'Valloire, si les jambes suivent.'},
  {text:'Journée plus courte : lessive, crevaison réparée en douze minutes, long repas. La remontée vers Valloire se fait tranquillement, à l\'ombre.',
    photos:['village','cafe'],bravos:4,comments:[]},
  {text:'Le col qu\'on attendait depuis le départ. On a compté les bornes une par une, puis on ne les a plus comptées du tout. En haut, tout le monde se prend en photo avec le même panneau, nous aussi. Longue descente vers Briançon.',
    photos:['col','lac'],bravos:8,comments:[['Léo','Le panneau ! Enfin !'],['Jeanne','Plus que quatre jours, déjà.']]}
];

var DEMO_EXPENSES=[
  [0,'Hébergement',18.4,'Camping de Cluses',0],[0,'Nourriture',32.6,'Courses du départ',1],
  [1,'Nourriture',14.2,'Deux tartes aux myrtilles',0],[1,'Hébergement',21,'Camping de Flumet',1],
  [2,'Hébergement',64,'Chambre, vêtements trempés',0],[3,'Nourriture',9.8,'Cafés au col',1],
  [3,'Hébergement',19.5,'Camping de Lanslebourg',0],[4,'Équipement',12.9,'Chambre à air et rustines',1],
  [4,'Nourriture',38.5,'Restaurant à Valloire',0],[5,'Hébergement',23,'Camping de Briançon',1],[5,'Loisirs',11,'Glaces',1]
];

/**
 * Construit le contenu du voyage d'exemple, calé sur une date du jour.
 * @param {string} todayISO
 * @param {object} demoRoute itinéraire (PlanCore.buildRoute)
 * @returns {object} arbre au format RTDB
 */
function buildDemoTree(todayISO,demoRoute){
  var places=PlanCore.projectPlaces(demoRoute,window.DEMO_PLACES,3);
  var kmOf={};places.forEach(function(p){kmOf[p.name]=p.km;});
  var start=PlanCore.addDays(todayISO,-DEMO_RIDDEN);
  var cuts=DEMO_NIGHTS.map(function(n){return {km:kmOf[n]};});
  var tree={
    trip:{name:'Du Léman à la Méditerranée',riders:['Nadia','Sam'],places:places,plan:{mode:'plan',start:start,cuts:cuts}},
    stages:{},tracks:{},journals:{},photos:{},comments:{},commentReplies:{},commentLikes:{},bravos:{},expenses:{},activity:{}
  };
  function at(day,h,m){return new Date(PlanCore.addDays(start,day)+'T'+(h<10?'0':'')+h+':'+(m<10?'0':'')+m+':00').getTime();}
  var days=PlanCore.daysFromCuts(demoRoute,cuts,start);
  DEMO_DAYS.forEach(function(d,i){
    var date=days[i].date,ride=PlanCore.rideFrom(demoRoute,days[i].from,days[i].km,at(i,18,20));
    ride.stage.published=true;
    tree.stages[date]=ride.stage;
    tree.tracks[date]=ride.track;
    tree.journals[date]=d.text;
    tree.photos[date]={};
    d.photos.forEach(function(scene,k){
      tree.photos[date]['p'+k]={url:demoPhoto(scene),path:'demo/'+i+k,ts:at(i,12,k)};
    });
    tree.bravos[date]={};
    for(var b=0;b<d.bravos;b++)tree.bravos[date]['v'+b]=true;
    if(d.comments.length)tree.comments[date]={};
    d.comments.forEach(function(c,k){
      tree.comments[date]['c'+k]={name:c[0],text:c[1],ts:at(i,20,10+k*13)};
    });
    if(d.reply){
      tree.commentReplies[date]={};
      tree.commentReplies[date]['c'+(d.comments.length-1)]={text:d.reply,ts:at(i,21,5),authorName:'Nadia'};
      tree.commentLikes[date]={c0:true};
    }
  });
  var last=days[DEMO_RIDDEN-1],end=demoRoute.pts[last.b];
  tree.current={lat:end[0],lon:end[1],kmTotal:last.to,date:last.date,ts:at(DEMO_RIDDEN-1,18,20)};
  DEMO_EXPENSES.forEach(function(e,i){
    tree.expenses['d'+i]={date:days[e[0]].date,cat:e[1],amount:e[2],desc:e[3],paidBy:tree.trip.riders[e[4]],ts:at(e[0],19,i)};
  });
  ['Jeanne','Marc','Léo','Paul','Jeanne','Marc','Jeanne','Léo','Jeanne','Marc','Paul','Jeanne'].forEach(function(name,i){
    tree.activity['a'+i]={type:'visitor_login',name:name,ts:at(i%7,8+i,i*4)};
  });
  return tree;
}
