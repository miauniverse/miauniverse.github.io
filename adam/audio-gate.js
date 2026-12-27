'use strict';
// Streaming démarrage quasi immédiat (essai 2026-12-27, copie seulement).
// Réserve minimale = 0,15 s d'audio reçu (environ 2 trames Pocket) : la lecture
// démarre dès les premières trames, sans attendre une phrase ni la réponse
// entière, et les trames suivantes sont enchaînées au fil de l'eau.
// Risque assumé : si le serveur fournit durablement plus lentement que le
// temps réel, cette petite réserve se vide et la voix peut hacher ; le lecteur
// augmente alors sa réserve pour la réponse suivante (voir pcm.js).
// Si la réponse est courte (réserve jamais atteinte), finish() lance la lecture
// du son complet déjà reçu. Si le démarrage du flux échoue, mode 'buffer' :
// l'appelant joue le son complet (repli), jamais de silence sans recours.
const ADAM_RESERVE_SECONDS=0.15;
function createAdamAudioGate({start,reserveSeconds=ADAM_RESERVE_SECONDS}={}){
 let state='reserve',seconds=0,queued=[],stream=null;
 function launch(){
  try{stream=start?.()}catch{stream=null;}
  if(!stream){state='buffer';queued=[];return null;}
  state='stream';
  for(const part of queued)stream.push(part);
  queued=[];
  return stream;
 }
 function push(data){
  if(state==='buffer'||state==='cancelled')return;
  if(state==='stream'){stream.push(data);return;}
  let size;try{size=atob(data).length}catch{state='buffer';queued=[];return;}
  if(!size||size%2){state='buffer';queued=[];return;}
  seconds+=size/48000;queued.push(data);
  if(seconds>=reserveSeconds)launch();
 }
 function finish(){
  if(state==='stream')return stream;
  if(state!=='reserve'||!queued.length)return null;
  return launch();
 }
 return {push,finish,cancel(){state='cancelled';queued=[];stream?.cancel?.();},get mode(){return state;},get reserveSeconds(){return seconds;}};
}
if(typeof module!=='undefined')module.exports=createAdamAudioGate;else window.createAdamAudioGate=createAdamAudioGate;
