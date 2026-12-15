// Prototype privé. Attend un flux PCM authentifié produit au serveur.
export async function playPcmMls(response, context, {signal,onStart,onGap,claimStart,connectTo=context.destination}={}) {
  if (!response.ok || !response.body || response.headers.get("X-Audio-Format")!=="s16le" ||
      response.headers.get("X-Audio-Channels")!=="1") throw Error("Flux vocal indisponible");
  const hz=Number(response.headers.get("X-Audio-Sample-Rate"));
  if(![16000,22050,24000,44100,48000].includes(hz) || context.state!=="running") throw Error("Sortie audio inactive");
  const reader=response.body.getReader(), sources=new Set();
  let next=0, started=false, total=0, resolveEnd, eof=false;
  const ended=new Promise(r=>resolveEnd=r);
  const abort=()=>{ for(const source of sources) {try{source.stop();}catch{} source.disconnect();} sources.clear(); void reader.cancel().catch(()=>{}); resolveEnd(); };
  signal?.addEventListener("abort",abort,{once:true});
  try {
    signal?.throwIfAborted();
    const queue=new Uint8Array(4096);
    let used=0;
    function play(chunk) {
      const n=chunk.length>>1;
      if(!n)return;
      total+=n;
      if(total>hz*45)throw Error("Flux vocal trop long");
      const samples=new DataView(chunk.buffer,chunk.byteOffset,n*2);
      const buf=context.createBuffer(1,n,hz), dst=buf.getChannelData(0);
      for(let i=0;i<n;i++)dst[i]=samples.getInt16(i*2,true)/32768;
      const node=context.createBufferSource(); node.buffer=buf; node.connect(connectTo);
      const now=context.currentTime;
      if(started&&next<now)onGap?.((now-next)*1000);
      const start=Math.max(next,now+(started?0:0.018));
      if(!started&&claimStart&&!claimStart()){node.disconnect();throw Error("Sortie remplacée");}
      sources.add(node);
      node.onended=()=>{sources.delete(node);node.disconnect();if(eof&&!sources.size)resolveEnd();};
      node.start(start);
      next=start+buf.duration;
      if(!started){started=true;onStart?.(start,context);}
    }
    while(true) {
      const {value,done}=await reader.read();
      signal?.throwIfAborted();
      if(done)break;
      for(let offset=0;offset<(value?.length??0);) {
        const take=Math.min(queue.length-used,value.length-offset);
        queue.set(value.subarray(offset,offset+take),used);
        offset+=take;used+=take;
        if(used===queue.length){play(queue);used=0;}
      }
    }
    if(used%2)throw Error("Flux vocal incomplet");
    if(used)play(queue.subarray(0,used));
    if(!started)throw Error("Flux vocal vide");
    eof=true;
    if(sources.size)await ended;
    signal?.throwIfAborted();
  } catch(e) {abort();throw e;}
  finally{signal?.removeEventListener("abort",abort);reader.releaseLock();}
}

