'use strict';
// Preserve all PCM in dialogue-adam.js. The first frames are just a speed probe.
// A slow source is played once, only when complete; a fast source keeps streaming.
function createAdamAudioGate({start,now=()=>performance.now()}={}){
 let state='probe',first=null,seconds=0,firstSeconds=0,queued=[],stream=null;
 function push(data){
  if(state==='buffer'||state==='cancelled')return;
  if(state==='stream'){stream.push(data);return;}
  let size;try{size=atob(data).length}catch{state='buffer';queued=[];return;}
  if(!size||size%2){state='buffer';queued=[];return;}
  const t=now(),duration=size/48000;
  if(first===null){first=t;firstSeconds=duration;}
  seconds+=duration;queued.push(data);
  const elapsed=(t-first)/1000,rate=elapsed>0?(seconds-firstSeconds)/elapsed:Infinity;
  // Require sustained surplus rather than deciding on a single initial burst.
  if(elapsed>=.35&&seconds>=.60&&rate>=1.15){
   try{stream=start?.()}catch{stream=null;}
   if(stream){state='stream';for(const part of queued)stream.push(part);queued=[];return;}
   state='buffer';queued=[];return;
  }
  if(elapsed>=.80||queued.length>160){state='buffer';queued=[];}
 }
 return {push,cancel(){state='cancelled';queued=[];stream?.cancel?.();},get mode(){return state;}};
}
if(typeof module!=='undefined')module.exports=createAdamAudioGate;else window.createAdamAudioGate=createAdamAudioGate;
