'use strict';
// Streaming démarrage rapide (essai 2026-12-27, branche essai-reserve-300ms).
// Réserve minimale = 0,30 s d'audio reçu : compromis entre le départ quasi
// immédiat (150 ms, qui hachait) et l'attente trop longue (450 ms).
// Si la voix hache malgré tout, le lecteur relève sa réserve à 0,60 s pour
// la réponse suivante (voir pcm.js).
// Si la réponse est courte (réserve jamais atteinte), finish() lance la lecture
// du son complet déjà reçu. Si le démarrage du flux échoue, mode 'buffer' :
// l'appelant joue le son complet (repli), jamais de silence sans recours.
const ADAM_RESERVE_SECONDS=0.30;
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
