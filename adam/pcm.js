'use strict';
function lirePCM(frames,maxSeconds=90){
 const parts=frames.map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));const size=parts.reduce((s,x)=>s+x.length,0);
 if(!size||size>24000*2*Math.min(300,Math.max(90,maxSeconds))||parts.some(x=>x.length%2))throw Error('Signal PCM invalide.');const v=new Float32Array(size/2);let j=0;
 for(const p of parts){let d=new DataView(p.buffer);for(let i=0;i<p.length;i+=2)v[j++]=d.getInt16(i,true)/32768}return v;
}
function ouverture(samples){let sum=0;for(const x of samples)sum+=x*x;return Math.min(1,Math.max(0,(Math.sqrt(sum/samples.length)-.012)*6))}
// One persistent audio context. Unlock on a real user gesture, never on page load.
function pcmWav(parts,maxSeconds=90){
 const samples=lirePCM(parts,maxSeconds), raw=new ArrayBuffer(44+samples.length*2),v=new DataView(raw);
 const tag=(i,t)=>{for(let j=0;j<t.length;j++)v.setUint8(i+j,t.charCodeAt(j))};
 tag(0,'RIFF');v.setUint32(4,raw.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(samples[i]*32768))),true);
 return raw;
}
function lecteurPCM({AudioCtor=globalThis.AudioContext||globalThis.webkitAudioContext,MediaCtor=globalThis.Audio,preferMedia=/iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent||''),raf=globalThis.requestAnimationFrame,caf=globalThis.cancelAnimationFrame}={}){
 let ctx,node,meter,watchdog,frame,finish=null,epoch=0,frames=null,maxSeconds=90,streamAbort=null,bouche=()=>{};
 const meterInterval=()=>globalThis.adamLang?.()==='en'&&globalThis.adamAccess?.isVerifiedAdmin?.()===true?50:0;
 let mediaRoute=null,routeElement=null,routeReady=false,routePending=null,clip=null,clipURL=null,workletReady=null;
 let mirror=null;
 function animate(level,samples){
  bouche(level);
  if(!mirror)return;
  // Approximate vowel rounding from the relative high-frequency energy.
  let power=0,diff=0;
  if(level>0)for(let i=1;i<samples.length;i++){
   power+=samples[i]**2;
   diff+=(samples[i]-samples[i-1])**2;
  }
  const brightness=Math.sqrt(diff/(power+1e-9))*(meter?ctx.sampleRate:24000)/6283;
  mirror(level,level*Math.max(0,Math.min(1,1.3-brightness)));
 }
 function unlock(){try{
  if(!ctx||ctx.state==='closed'){ctx=new AudioCtor();mediaRoute=null;routeElement=null;routeReady=false;routePending=null;workletReady=null;}
  if(ctx.audioWorklet&&!workletReady){try{workletReady=ctx.audioWorklet.addModule('./adam-pcm-worklet.js?v=20261226-continuous').then(()=>true,()=>false);}catch{workletReady=Promise.resolve(false);}}
  const resumed=ctx.state==='running'?Promise.resolve(true):ctx.resume().then(()=>ctx.state==='running',()=>false);
  // Use the browser's real media output on phones; keep direct WebAudio when unsupported.
  if(preferMedia&&MediaCtor&&typeof ctx.createMediaStreamDestination==='function'&&(!routeReady||routeElement?.paused)&&!routePending){
   try{mediaRoute=mediaRoute||ctx.createMediaStreamDestination();routeElement=routeElement||new MediaCtor();routeElement.srcObject=mediaRoute.stream;routeElement.playsInline=true;routeElement.muted=false;routeElement.volume=1;
    const started=Promise.resolve(routeElement.play()).then(()=>{routeReady=!routeElement.paused;return routeReady},()=>false);
    routePending=started.finally(()=>{routePending=null});
   }catch{routeReady=false;}
  }
  return Promise.race([resumed,new Promise(resolve=>setTimeout(()=>resolve(false),1800))]);
 }catch{return Promise.resolve(false)}}
 async function output(){if(routePending)await Promise.race([routePending,new Promise(r=>setTimeout(r,350))]);return routeReady&&!routeElement?.paused?mediaRoute:ctx.destination;}
 function releaseClip(){if(clip){clip.onended=null;clip.onerror=null;try{clip.pause();clip.removeAttribute('src');clip.load()}catch{}clip=null;}if(clipURL){URL.revokeObjectURL(clipURL);clipURL=null;}}
 let bargeOwner=null,bargeAnalyser=null;
 function clearBargeReference(){if(bargeOwner&&bargeAnalyser)try{bargeOwner.disconnect(bargeAnalyser)}catch{};bargeOwner=bargeAnalyser=null;}
 function readBargeReference(dst){if(!meter||ctx?.state!=='running'||ctx.sampleRate>96000||dst.length!==8192){clearBargeReference();return 0;}if(bargeOwner!==meter){clearBargeReference();bargeAnalyser=ctx.createAnalyser();bargeAnalyser.fftSize=8192;meter.connect(bargeAnalyser);bargeOwner=meter;return 0;}bargeAnalyser.getFloatTimeDomainData(dst);return ctx.sampleRate;}
 function stop(ok=false){clearBargeReference();epoch++;if(streamAbort){streamAbort.abort();streamAbort=null;}clearTimeout(watchdog);watchdog=null;releaseClip();if(frame!=null)caf?.(frame);frame=null;if(node){node.onended=null;try{node.stop()}catch{}try{node.disconnect()}catch{}node=null}if(meter){try{meter.disconnect()}catch{}meter=null}animate(0);const done=finish;finish=null;done?.(ok);}
 async function play(engine=true,file=null){stop();const id=epoch;if(!ctx||ctx.state!=='running'){if(!await unlock()||id!==epoch)return false;}try{let buffer;if(engine){let v=lirePCM(frames||[],maxSeconds);buffer=ctx.createBuffer(1,v.length,24000);buffer.copyToChannel(v,0);}else{if(!file||file.size>8000000||!file.name.toLowerCase().endsWith('.wav'))return false;buffer=await ctx.decodeAudioData(await file.arrayBuffer());if(buffer.duration>45)return false}if(id!==epoch)return false;
 meter=ctx.createAnalyser();meter.fftSize=1024;node=ctx.createBufferSource();node.buffer=buffer;node.connect(meter);meter.connect(await output());if(id!==epoch)return false;let samples=new Float32Array(1024),level=0;
 return await new Promise(resolve=>{finish=resolve;node.onended=()=>{if(id===epoch){globalThis.adamDiagnostic?.mark('audio_end');stop(true)}};let lastMeter=-Infinity;const interval=meterInterval();function step(t=performance.now()){if(id!==epoch)return;if(t-lastMeter>=interval){lastMeter=t;meter.getFloatTimeDomainData(samples);const target=ouverture(samples);level+=(target-level)*(target>level?.72:.42);animate(level<.015?0:level,samples);}frame=raf?.(step)};try{node.start();globalThis.adamDiagnostic?.mark('audio_start');watchdog=setTimeout(()=>{if(id===epoch)stop(false)},Math.ceil(buffer.duration*1000)+4000);step()}catch{stop(false)}});
 }catch{if(id===epoch)stop(false);return false}}
 const buffers={fr:.30,en:.30}; // compromis : départ rapide sans trop de hachage
 function beginStream(language){
  stop();const id=epoch,abort=streamAbort=new AbortController();let ctl,closed=false,started=false;
  const body=new ReadableStream({start(c){ctl=c;},cancel(){closed=true;}});
  const response=new Response(body,{headers:{'X-Audio-Format':'pcm_s16le; rate=24000; channels=1'}});
  const done=(async()=>{try{if(!ctx||ctx.state!=='running'){if(!await unlock())return false;}if(id!==epoch)return false;
   meter=ctx.createAnalyser();meter.fftSize=1024;meter.connect(await output());if(id!==epoch)return false;const samples=new Float32Array(1024);let level=0;
   let lastMeter=-Infinity;const interval=meterInterval();const step=(t=performance.now())=>{if(id!==epoch)return;if(t-lastMeter>=interval){lastMeter=t;meter.getFloatTimeDomainData(samples);const target=ouverture(samples);level+=(target-level)*(target>level?.72:.42);animate(level<.015?0:level,samples);}frame=raf?.(step)};step();
   let continuous=null;if(workletReady&&typeof globalThis.AudioWorkletNode==='function'){try{if(await workletReady)continuous=(await import('./continuous-player.mjs?v=20261227-streaming-v3')).playContinuous;}catch{}}
   if(id!==epoch)return false;let result;if(continuous){result=await continuous(response,ctx,{signal:abort.signal,bufferSeconds:buffers[language],onStart:()=>{started=true;globalThis.adamDiagnostic?.mark('audio_start');},destination:meter});}
   else{const {playPocket}=await import('./pocket-player.mjs?v=20261227-streaming-v3');if(id!==epoch)return false;result=await playPocket(response,ctx,{signal:abort.signal,bufferSeconds:buffers[language],onStart:()=>{started=true;globalThis.adamDiagnostic?.mark('audio_start');},compactPauses:false,destination:meter});}
   if(!result.stopped&&started)globalThis.adamDiagnostic?.mark('audio_end');if(result.gaps)buffers[language]=.60; // haché constaté : réserve relevée à la réponse suivante
   console.info('Adam audio:',continuous?'continuous':'compatible fallback','samples',result.totalSamples,'underruns',result.gaps);return !result.stopped;
  }catch{return false}finally{if(id===epoch)stop();}})();
  return {get started(){return started;},push(b64){if(closed||abort.signal.aborted)return;try{ctl.enqueue(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));}catch{abort.abort();}},finish(){if(!closed){closed=true;try{ctl.close()}catch{}}return done;},cancel(){abort.abort();if(!closed){closed=true;try{ctl.error(Error('Interrupted'))}catch{}}}};
 }
 function playNative(){stop();const id=epoch;if(!MediaCtor)return Promise.resolve(false);try{
   const wav=pcmWav(frames||[],maxSeconds);clipURL=URL.createObjectURL(new Blob([wav],{type:'audio/wav'}));clip=new MediaCtor();clip.playsInline=true;clip.volume=1;clip.muted=false;clip.src=clipURL;
   const samples=new Int16Array(wav,44);
   function followClip(){
    if(id!==epoch||!clip)return;
    const start=Math.floor(clip.currentTime*24000);
    const block=Float32Array.from(samples.subarray(start,start+512),v=>v/32768);
    animate(clip.paused||!block.length?0:ouverture(block),block);
    frame=raf?.(followClip);
   }
   followClip();
   return new Promise(resolve=>{finish=resolve;const done=ok=>{if(id===epoch)stop(ok)};clip.onended=()=>done(true);clip.onerror=()=>done(false);watchdog=setTimeout(()=>done(false),Math.ceil((wav.byteLength-44)/48)+5000);try{Promise.resolve(clip.play()).catch(()=>done(false));}catch{done(false)}});
  }catch{stop();return Promise.resolve(false)}}
 return {setMirror:fn=>{mirror=fn},unlock,stop,play,playNative,beginStream,readBargeReference,clearBargeReference,receive:(x,opt={})=>{frames=x;maxSeconds=opt.longReading===true?300:90},attach:fn=>{bouche=fn||(()=>{})}};
}
function parole(el,bouche){const player=window.adamPCM;player.attach(bouche);el('jouer').onclick=async()=>{await player.unlock();return player.play(false,el('wav').files[0])};el('couper').onclick=()=>player.stop();el('moteurAudio').onclick=async()=>{await player.unlock();return player.play()};return ()=>player.stop()}
if(typeof module!=='undefined')module.exports={lirePCM,ouverture,lecteurPCM,pcmWav};else{const p=window.adamPCM=lecteurPCM();window.receptionMarc=(x,opt)=>{p.receive(x,opt);document.getElementById('moteurAudio').disabled=!x?.length};window.adamJouerPCM=()=>p.play();window.adamJouerNatif=()=>p.playNative();window.addEventListener('pagehide',()=>p.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden&&!window.adamCall?.keepResponseOnHidden?.())p.stop()});}
