'use strict';
// Adaptive PCM reserve: start early on measured sound, dynamic stall budget, full-clip fallback.
// Never touch PCM bytes, the speaker, or the backend.
function createAdamAudioGate({start,now=()=>performance.now(),language='fr'}={}){
 let state='probe',first=null,seconds=0,firstSeconds=0,queued=[],stream=null,text='',lastTextAt=-Infinity,prediction=null,history=[];
 function setText(value){if(typeof value!=='string'||value===text)return;text=value.slice(0,4000);lastTextAt=now();}
 function begin(mode,rate,need){
  try{stream=start?.()}catch{stream=null;}
  if(!stream){state='buffer';queued=[];return;}
  state='stream';prediction={mode,rate,need,seconds,elapsed:(now()-first)/1000};
  for(const part of queued)stream.push(part);queued=[];
 }
 function push(data){
  if(state==='buffer'||state==='cancelled')return;
  if(state==='stream'){stream.push(data);return;}
  let size;try{size=atob(data).length}catch{state='buffer';queued=[];return;}
  if(!size||size%2){state='buffer';queued=[];return;}
  const t=now(),duration=size/48000;
  if(first===null){first=t;firstSeconds=duration;}
  seconds+=duration;queued.push(data);history.push([t,seconds]);while(history.length>1&&history[0][0]<t-750)history.shift();
  const elapsed=(t-first)/1000,rate=elapsed>0?(seconds-firstSeconds)/elapsed:Infinity;
  if(elapsed>=.35&&seconds>=.60&&rate>=1.15&&!text.trim()){begin('fast',rate,.60);return;}
  // Text arrives before audio. If text is missing or still changing, wait for the full clip.
  if(elapsed>=.6 && text.trim() && t-lastTextAt>=400){
   const words=text.trim().split(/\s+/).length;
   const estimate=Math.min(90,Math.max(1.8,text.length/(language==='en'?13:12)+.9,words*.45+.7));
   const lower=Math.min(.72,rate*.85),legacyNeed=Math.max(.6,estimate*(1-lower)+2);
   // Dynamic reserve: one second of stall, observed jitter, predicted deficit. No audio alteration.
   const rates=history.filter(([u])=>t-u>=300&&t-u<=750).map(([u,n])=>(seconds-n)/((t-u)/1000));
   if(rates.length){
    const conservative=.95*Math.min(seconds/elapsed,...rates);
    let jitter=0;for(let i=1;i<history.length;i++)jitter=Math.max(jitter,(history[i][0]-history[i-1][0])/1000);
    const remaining=Math.max(0,estimate-seconds);
    const dynamicNeed=conservative>0?Math.max(.75,1+Math.min(.3,2*jitter)+remaining*Math.max(0,1/conservative-1)):Infinity;
    if(dynamicNeed<legacyNeed&&seconds>=dynamicNeed){begin('dynamic-1s',rate,dynamicNeed);return;}
   }
   // Approved V4 fallback whenever dynamic proof is insufficient.
   if(elapsed>=1&&seconds>=legacyNeed){begin('predicted',rate,legacyNeed);return;}
  }
  // Audio-first safety net: enough PCM buffered, start even if text is still streaming.
  if(elapsed>=1.2&&seconds>=1.5){begin('audio-first',rate,Math.min(seconds,.9));return;}
  if(seconds>90||queued.length>6000){state='buffer';queued=[];}
 }
 return {push,setText,finish(){return state==='stream'?stream:null;},cancel(){state='cancelled';queued=[];stream?.cancel?.();},get mode(){return state;},get decision(){return prediction;}};
}
if(typeof module!=='undefined')module.exports=createAdamAudioGate;else window.createAdamAudioGate=createAdamAudioGate;