// trip-config.js
// Réglages du carnet partagé (adresse #carnet), désactivé tant que `firebase`
// vaut null. Installation pas à pas : docs/carnet-partage.md.
window.TRIP_CONFIG={
  name:'Mon voyage',
  gateTitle:'Carnet de voyage',
  gateText:'Réservé aux proches.',
  riders:['Moi'],                 // prénoms, pour les réponses et les dépenses
  route:'data/route.gpx',         // ta trace GPX, à déposer à cet endroit
  archived:false,                 // true : voyage terminé, lecture seule
  // Objet « firebaseConfig » donné par la console Firebase
  firebase:null
};
