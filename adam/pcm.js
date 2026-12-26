'use strict';
function lirePCM(frames){
 const parts=frames.map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));const size=parts.reduce((s,x)=>s+x.length,0);
 if(!size||size>24000*90||parts.some(x=>x.length%2))throw Error('Signal PCM invalide.');const v=new Float32Array(size/2);let j=0;
 for(const p of parts){let d=new DataView(p.buffer);for(let i=0;i<p.length;i+=2)v[j++]=d.getInt16(i,true)/32768}return v;
}
function ouverture(samples){let sum=0;for(const x of samples)sum+=x*x;return Math.min(1,Math.max(0,(Math.sqrt(sum/samples.length)-.012)*6))}
// One persistent audio context. Unlock on a real user gesture, never on page load.
// Streaming: enqueue() schedules each batch right after the previous one, so
// Adam starts speaking on the first frames instead of waiting for the whole reply.
function lecteurPCM({AudioCtor=globalThis.AudioContext||globalThis.webkitAudioContext,raf=globalThis.requestAnimationFrame,caf=globalThis.cancelAnimationFrame}={}){
 let ctx,meter,frame=null,epoch=0,frames=null,bouche=()=>{};
 let nodes=new Set(),nextStart=0,pending=0,drainWaiters=[];
 function unlock(){try{if(!ctx||ctx.state==='closed'){ctx=new AudioCtor();meter=null;nextStart=0}return ctx.state==='running'?Promise.resolve(true):ctx.resume().then(()=>ctx.state==='running',()=>false)}catch{return Promise.resolve(false)}}
 function ensureMeter(){if(!meter){meter=ctx.createAnalyser();meter.fftSize=1024;meter.connect(ctx.destination)}return meter}
 function meterLoop(id){if(frame!=null||!raf)return;const samples=new Float32Array(1024);let level=0;
  const step=()=>{frame=null;if(id!==epoch||!nodes.size){bouche(0);return}
   meter.getFloatTimeDomainData(samples);const target=ouverture(samples);
   level+=(target-level)*(target>level?.72:.42);bouche(level<.015?0:level);frame=raf(step)};
  frame=raf(step)}
 function settleDrain(){if(pending>0)return;const waiters=drainWaiters;drainWaiters=[];for(const w of waiters)w(true)}
 function stop(){epoch++;nextStart=0;pending=0;
  if(frame!=null)caf?.(frame);frame=null;
  for(const node of nodes){node.onended=null;try{node.stop()}catch{}try{node.disconnect()}catch{}node._resolve?.(false)}
  nodes.clear();bouche(0);
  const waiters=drainWaiters;drainWaiters=[];for(const w of waiters)w(false)}
 function schedule(buffer,id){
  const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ensureMeter());
  const startAt=Math.max(ctx.currentTime+.02,nextStart);nextStart=startAt+buffer.duration;
  nodes.add(node);pending++;
  const done=new Promise(resolve=>{node._resolve=resolve;node.onended=()=>{nodes.delete(node);try{node.disconnect()}catch{}
   if(id===epoch){pending--;settleDrain()}resolve(id===epoch)}});
  try{node.start(startAt)}catch{nodes.delete(node);if(id===epoch){pending--;settleDrain()}return Promise.resolve(false)}
  meterLoop(id);return done}
 async function play(engine=true,file=null){stop();const id=epoch;
  if(!ctx||ctx.state!=='running'){if(!await unlock()||id!==epoch)return false}
  try{let buffer;
   if(engine){const v=lirePCM(frames||[]);buffer=ctx.createBuffer(1,v.length,24000);buffer.copyToChannel(v,0)}
   else{if(!file||file.size>8000000||!file.name.toLowerCase().endsWith('.wav'))return false;
    buffer=await ctx.decodeAudioData(await file.arrayBuffer());if(buffer.duration>45)return false}
   if(id!==epoch)return false;
   return await schedule(buffer,id);
  }catch{if(id===epoch)stop();return false}}
 // Begin a streamed reply: clears anything still playing, keeps the context unlocked.
 function begin(){stop();return unlock()}
 // Queue one batch of PCM frames. Resolves true when this batch has finished.
 async function enqueue(batch){const id=epoch;
  if(!batch?.length)return false;
  if(!ctx||ctx.state!=='running'){if(!await unlock()||id!==epoch)return false}
  try{const v=lirePCM(batch);const buffer=ctx.createBuffer(1,v.length,24000);buffer.copyToChannel(v,0);
   if(id!==epoch)return false;return await schedule(buffer,id)}
  catch{return false}}
 // Resolves true once every queued batch has been heard.
 function drain(){if(!pending)return Promise.resolve(true);return new Promise(r=>drainWaiters.push(r))}
 return {unlock,stop,play,begin,enqueue,drain,receive:x=>{frames=x},attach:fn=>{bouche=fn||(()=>{})}};
}
function parole(el,bouche){const player=window.adamPCM;player.attach(bouche);el('jouer').onclick=async()=>{await player.unlock();return player.play(false,el('wav').files[0])};el('couper').onclick=()=>player.stop();el('moteurAudio').onclick=async()=>{await player.unlock();return player.play()};return ()=>player.stop()}
if(typeof module!=='undefined')module.exports={lirePCM,ouverture,lecteurPCM};else{const p=window.adamPCM=lecteurPCM();window.receptionMarc=x=>{p.receive(x);document.getElementById('moteurAudio').disabled=!x?.length};window.adamJouerPCM=()=>p.play();window.addEventListener('pagehide',()=>p.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)p.stop()});}
