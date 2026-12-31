'use strict';
// Adaptive PCM reserve: only start on enough measured sound; retain complete-audio fallback.
// Never touch PCM bytes, the speaker, or the backend.
function createAdamAudioGateTrial({start,now=()=>performance.now(),language='fr'}={}){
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
  seconds+=duration;queued.push(data);history.push([t,seconds]);while(history.length>1&&history[0][0]<t-900)history.shift();
  const elapsed=(t-first)/1000,rate=elapsed>0?(seconds-firstSeconds)/elapsed:Infinity;
  if(elapsed>=.35&&seconds>=.60&&rate>=1.15&&!text.trim()){begin('fast',rate,.60);return;}
  // Text is delivered before audio in the three captured production responses.
  // If text is missing or still changing, wait for the full clip.
  if(elapsed>=1 && text.trim() && t-lastTextAt>=400){
   const words=text.trim().split(/\s+/).length;
   const estimate=Math.min(90,Math.max(1.8,text.length/(language==='en'?13:12)+.9,words*.45+.7));
   const lower=Math.min(.72,rate*.85),need=Math.max(.6,estimate*(1-lower)+2);
   // With sustained fast delivery, keep a two-second stall reserve, but stop treating every stream as slower than speech.
   const rates=history.filter(([u])=>t-u>=400&&t-u<=900).map(([u,n])=>(seconds-n)/((t-u)/1000));
   if(elapsed>=1 && rates.length>=3){const safe=Math.min(rate,...rates)*.85;const revised=Math.max(2.3,estimate*(1-Math.min(1,safe))+2.3);if(safe>.85&&revised<need&&seconds>=revised){begin('fast-sustained-2s',safe,revised);return;}}
   if(seconds>=need){begin('predicted',rate,need);return;}
  }
  if(seconds>90||queued.length>6000){state='buffer';queued=[];}
 }
 return {push,setText,finish(){return state==='stream'?stream:null;},cancel(){state='cancelled';queued=[];stream?.cancel?.();},get mode(){return state;},get decision(){return prediction;}};
}
if(typeof module!=='undefined')module.exports=createAdamAudioGateTrial;else window.createAdamAudioGateTrial=createAdamAudioGateTrial;

