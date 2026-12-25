'use strict';
function lirePCM(frames){
 let parts=frames.map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));
 let size=parts.reduce((s,x)=>s+x.length,0);
 if(!size||size>22050*90||parts.some(x=>x.length%2))throw Error();
 const v=new Float32Array(size/2);let j=0;
 for(const p of parts){let d=new DataView(p.buffer);for(let i=0;i<p.length;i+=2)v[j++]=d.getInt16(i,true)/32768}
 return v
}
function ouverture(samples){
 let sum=0;for(const x of samples)sum+=x*x;
 return Math.min(1,Math.max(0,(Math.sqrt(sum/samples.length)-.012)*6))
}
function parole(el,bouche){
 let ctx,node,frame,epoch=0,frames=null;
 function stop(){
  epoch++;if(frame)cancelAnimationFrame(frame);frame=null;
  if(node){node.onended=null;try{node.stop()}catch{}node=null}
  if(ctx){ctx.close().catch(()=>{});ctx=null}bouche(0);el('audioEtat').textContent='Arrêt · bouche au repos'
 }
 async function start(engine){
  stop();const id=epoch;
  try{
   const c=ctx=new AudioContext();await c.resume();if(id!==epoch)return;
   let buffer;
   if(engine){
    let v=lirePCM(frames);buffer=c.createBuffer(1,v.length,22050);buffer.copyToChannel(v,0)
   }else{
    const file=el('wav').files[0];if(!file||file.size>8000000||!file.name.toLowerCase().endsWith('.wav'))throw Error();
    buffer=await c.decodeAudioData(await file.arrayBuffer());if(id!==epoch)return;
    if(buffer.duration>45)throw Error()
   }
   const meter=c.createAnalyser();meter.fftSize=1024;
   node=c.createBufferSource();node.buffer=buffer;node.connect(meter);meter.connect(c.destination);
   node.onended=()=>{if(id===epoch)stop()};
   let samples=new Float32Array(1024),level=0;
   function step(){if(id!==epoch)return;meter.getFloatTimeDomainData(samples);
    const target=ouverture(samples);level+=(target-level)*(target>level?.72:.42);bouche(level<.015?0:level);frame=requestAnimationFrame(step)}
   node.start();step();el('audioEtat').textContent='Lecture locale · ouverture selon le volume'
  }catch{if(id===epoch){stop();el('audioEtat').textContent='Lecture impossible · vérifier le fichier ou le navigateur'}}
 }
 el('jouer').onclick=()=>start(false);el('couper').onclick=stop;
 el('moteurAudio').onclick=()=>start(true);window.adamJouerPCM=()=>start(true);
 window.receptionMarc=x=>{frames=x;el('moteurAudio').disabled=!frames?.length};
 if(window.attentePCM){window.receptionMarc(window.attentePCM);delete window.attentePCM}
 el('portrait').addEventListener('close',stop);window.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 return stop
}
if(typeof module!=='undefined')module.exports={lirePCM,ouverture,parole};
else window.receptionMarc=x=>{window.attentePCM=x};
