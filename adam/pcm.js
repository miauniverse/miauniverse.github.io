'use strict';
function lirePCM(frames){
 const parts=frames.map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));const size=parts.reduce((s,x)=>s+x.length,0);
 if(!size||size>22050*90||parts.some(x=>x.length%2))throw Error('Signal PCM invalide.');const v=new Float32Array(size/2);let j=0;
 for(const p of parts){let d=new DataView(p.buffer);for(let i=0;i<p.length;i+=2)v[j++]=d.getInt16(i,true)/32768}return v;
}
function ouverture(samples){let sum=0;for(const x of samples)sum+=x*x;return Math.min(1,Math.max(0,(Math.sqrt(sum/samples.length)-.012)*6))}
// One persistent audio context. Unlock on a real user gesture, never on page load.
function lecteurPCM({AudioCtor=globalThis.AudioContext||globalThis.webkitAudioContext,raf=globalThis.requestAnimationFrame,caf=globalThis.cancelAnimationFrame}={}){
 let ctx,node,meter,watchdog,frame,finish=null,epoch=0,frames=null,bouche=()=>{};
 function unlock(){try{if(!ctx||ctx.state==='closed')ctx=new AudioCtor();return ctx.state==='running'?Promise.resolve(true):ctx.resume().then(()=>ctx.state==='running',()=>false)}catch{return Promise.resolve(false)}}
 function stop(ok=false){epoch++;clearTimeout(watchdog);watchdog=null;if(frame!=null)caf?.(frame);frame=null;if(node){node.onended=null;try{node.stop()}catch{}try{node.disconnect()}catch{}node=null}if(meter){try{meter.disconnect()}catch{}meter=null}bouche(0);const done=finish;finish=null;done?.(ok);}
 async function play(engine=true,file=null){stop();const id=epoch;if(!ctx||ctx.state!=='running'){if(!await unlock()||id!==epoch)return false;}try{let buffer;if(engine){let v=lirePCM(frames||[]);buffer=ctx.createBuffer(1,v.length,22050);buffer.copyToChannel(v,0);}else{if(!file||file.size>8000000||!file.name.toLowerCase().endsWith('.wav'))return false;buffer=await ctx.decodeAudioData(await file.arrayBuffer());if(buffer.duration>45)return false}if(id!==epoch)return false;
 meter=ctx.createAnalyser();meter.fftSize=1024;node=ctx.createBufferSource();node.buffer=buffer;node.connect(meter);meter.connect(ctx.destination);let samples=new Float32Array(1024),level=0;
 return await new Promise(resolve=>{finish=resolve;node.onended=()=>{if(id===epoch)stop(true)};function step(){if(id!==epoch)return;meter.getFloatTimeDomainData(samples);const target=ouverture(samples);level+=(target-level)*(target>level?.72:.42);bouche(level<.015?0:level);frame=raf?.(step)};try{node.start();watchdog=setTimeout(()=>{if(id===epoch)stop(false)},Math.ceil(buffer.duration*1000)+4000);step()}catch{stop(false)}});
 }catch{if(id===epoch)stop(false);return false}}
 return {unlock,stop,play,receive:x=>{frames=x},attach:fn=>{bouche=fn||(()=>{})}};
}
function parole(el,bouche){const player=window.adamPCM;player.attach(bouche);el('jouer').onclick=async()=>{await player.unlock();return player.play(false,el('wav').files[0])};el('couper').onclick=()=>player.stop();el('moteurAudio').onclick=async()=>{await player.unlock();return player.play()};return ()=>player.stop()}
if(typeof module!=='undefined')module.exports={lirePCM,ouverture,lecteurPCM};else{const p=window.adamPCM=lecteurPCM();window.receptionMarc=x=>{p.receive(x);document.getElementById('moteurAudio').disabled=!x?.length};window.adamJouerPCM=()=>p.play();window.addEventListener('pagehide',()=>p.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)p.stop()});}
