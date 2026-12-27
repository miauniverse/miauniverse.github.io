// Private candidate: the caller supplies an authenticated same-origin fetch.
// This module never sends the local Pocket service token to a browser.
export const SAMPLE_RATE=24000;
export const FAST_BUFFER=0.15; // démarrage quasi immédiat (essai 2026-12-27)
export const PRIMARY_BUFFER=0.45;
export const FALLBACK_BUFFER=0.70;
// FR-only experimental pause compaction: never alters voiced samples.
export class QuietReducer{
 constructor(){this.pending=new Uint8Array(0);this.heard=false;this.quiet=0;this.removed=0;this.runRemoved=0;}
 push(raw,lead=0){
  const joined=new Uint8Array(this.pending.length+raw.length);joined.set(this.pending);joined.set(raw,this.pending.length);
  const bytes=480,limit=joined.length-joined.length%bytes,kept=[];
  let keptBytes=0;
  for(let i=0;i<limit;i+=bytes){
   const f=joined.subarray(i,i+bytes),v=new DataView(f.buffer,f.byteOffset,f.byteLength);
   let energy=0,peak=0;for(let j=0;j<bytes;j+=2){const n=v.getInt16(j,true);energy+=n*n;peak=Math.max(peak,Math.abs(n));}
   const quiet=energy/240<=625&&peak<=100;
   if(!quiet){this.heard=true;this.quiet=0;this.runRemoved=0;}
   else this.quiet+=240;
   const safeEdges=Math.abs(v.getInt16(0,true))<=30&&Math.abs(v.getInt16(bytes-2,true))<=30;
   // Keep at least 120ms of continuous quiet, limit each shortening to 220ms,
   // and do not cut unless the already scheduled audio has a 250ms lead.
   if(quiet&&this.heard&&this.quiet>2880&&safeEdges&&this.runRemoved<5280&&lead+keptBytes/48000>=.25){
    this.removed+=240;this.runRemoved+=240;
   }else{kept.push(f);keptBytes+=bytes;}
  }
  this.pending=joined.slice(limit);
  const out=new Uint8Array(keptBytes);let offset=0;for(const f of kept){out.set(f,offset);offset+=f.length;}return out;
 }
 finish(){const tail=this.pending;this.pending=new Uint8Array(0);return tail;}
}

// Keep packet boundaries out of the audio clock: 40 ms / 960 samples.
export class PCMBlocks {
 constructor(){this.buf=new Uint8Array(1920);this.used=0;}
 push(raw,emit){for(let i=0;i<raw.length;){const n=Math.min(raw.length-i,this.buf.length-this.used);this.buf.set(raw.subarray(i,i+n),this.used);this.used+=n;i+=n;if(this.used===this.buf.length){emit(this.buf);this.buf=new Uint8Array(1920);this.used=0;}}}
 finish(emit){if(this.used)emit(this.buf.slice(0,this.used));this.used=0;}
}
export async function playPocket(response,context,{signal,bufferSeconds=PRIMARY_BUFFER,onStart,onGap,compactPauses=false,destination=context.destination}={}){
 if(![FAST_BUFFER,PRIMARY_BUFFER,FALLBACK_BUFFER].includes(bufferSeconds)) throw new Error('Choisir 150, 450 ou 700 ms');
 if(!response.ok||!response.body||response.headers.get('X-Audio-Format')!=='pcm_s16le; rate=24000; channels=1') throw new Error('Flux PCM incompatible');
 if(context.state!=='running') throw new Error('Activer le son par un geste utilisateur');
 const reader=response.body.getReader(), sources=new Set(), reducer=compactPauses?new QuietReducer():null,blocks=new PCMBlocks();
 let pieces=[], pendingSamples=0, tail=null, cursor=null, first=null, gaps=0, total=0, stopped=false, drain, rebuffer=false, maxGap=0, gapStart=null,anchor=null,scheduledSamples=0;
 const finished=new Promise(resolve=>{drain=resolve;});
 const stop=()=>{stopped=true;void reader.cancel().catch(()=>{});for(const node of sources){try{node.stop();}catch{}try{node.disconnect();}catch{}}sources.clear();drain();};
 signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted)stop();
 const enqueue=(raw)=>{
  const n=raw.length/2, data=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  const audio=context.createBuffer(1,n,SAMPLE_RATE);const dst=audio.getChannelData(0);
  for(let i=0;i<n;i++)dst[i]=data.getInt16(i*2,true)/32768;
  const node=context.createBufferSource();node.buffer=audio;node.connect(destination);
  const now=context.currentTime;
  const isFirst=cursor===null;
  if(isFirst){anchor=now+.015;scheduledSamples=0;cursor=anchor;first=cursor;}
  else if(cursor<now){const gap=now-cursor;maxGap=Math.max(maxGap,gap);if(!rebuffer){gaps++;onGap?.(gap);}anchor=now+.015;scheduledSamples=0;cursor=anchor;}
  sources.add(node);node.onended=()=>{sources.delete(node);try{node.disconnect();}catch{}if(!sources.size&&ended)drain();};
  node.start(anchor+scheduledSamples/SAMPLE_RATE);if(isFirst)onStart?.(first);scheduledSamples+=n;cursor=anchor+scheduledSamples/SAMPLE_RATE;
 };
 let ended=false;
 const flush=()=>{if(!pendingSamples||stopped)return;const batch=new Uint8Array(pendingSamples*2);let i=0;for(const p of pieces){batch.set(p,i);i+=p.length;}enqueue(batch);pieces=[];pendingSamples=0;rebuffer=false;};
 const queue=raw=>{if(!raw.length)return;pieces.push(raw.slice());pendingSamples+=raw.length/2;const now=context.currentTime;
  if(cursor===null){if(pendingSamples>=bufferSeconds*SAMPLE_RATE)flush();return;}
  // Refill after a genuine underrun instead of playing isolated tiny fragments.
  if(!rebuffer&&cursor<now){rebuffer=true;gaps++;gapStart=cursor;onGap?.(now-cursor);}
  if(rebuffer){if(pendingSamples>=FALLBACK_BUFFER*SAMPLE_RATE){maxGap=Math.max(maxGap,now-gapStart);flush();}return;}
  // Coalesce the received frames, while keeping enough ahead of the playback clock.
  if(pendingSamples>=.10*SAMPLE_RATE||cursor-now<.14)flush();
 };
 try{
  while(!stopped){
   const {value,done}=await reader.read();if(done)break;
   if(!value?.length)continue;let raw=value;
   if(tail!==null){const joined=new Uint8Array(value.length+1);joined[0]=tail;joined.set(value,1);raw=joined;tail=null;}
   if(raw.length%2){tail=raw[raw.length-1];raw=raw.subarray(0,raw.length-1);}
   if(reducer)raw=reducer.push(raw,cursor===null?0:Math.max(0,cursor-context.currentTime));
   if(!raw.length)continue;
   total+=raw.length/2;
   blocks.push(raw,queue);
  }
  if(stopped)return {stopped:true,gaps,totalSamples:total};
  if(tail!==null)throw new Error('Flux PCM tronqué');
  if(reducer){const rest=reducer.finish();if(rest.length){total+=rest.length/2;blocks.push(rest,queue);}}
  blocks.finish(queue);
  if(!total)throw new Error('Aucun audio');
  flush();ended=true;if(!sources.size)drain();await finished;
  return {stopped,gaps,maxGap,totalSamples:total,firstScheduled:first,bufferSeconds,trimmedSeconds:(reducer?.removed||0)/SAMPLE_RATE,recommendedNextBuffer:gaps?FALLBACK_BUFFER:bufferSeconds};
 }catch(error){stop();throw error;}
 finally{signal?.removeEventListener('abort',stop);try{reader.releaseLock();}catch{}}
}
