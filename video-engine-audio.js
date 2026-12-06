// Browser-side audio mixing for the private video studio.
// User-supplied audio only; no external service or network requests.
export async function createAudioMix(tracks, duration, sampleRate=48000) {
  if (!Number.isFinite(duration)||duration<=0||duration>300) throw new Error('Durée invalide (maximum 300 s)');
  if (!Array.isArray(tracks)||tracks.length>8) throw new Error('Maximum 8 pistes');
  const ctx=new OfflineAudioContext(2,Math.ceil(duration*sampleRate),sampleRate);
  const limiter=ctx.createDynamicsCompressor();
  limiter.connect(ctx.destination);
  for(const track of tracks){
    const {file,start=0,offset=0,volume=1}=track;
    if (!(file instanceof Blob)||file.size>30*1024*1024) throw new Error('Fichier audio invalide ou trop volumineux');
    if (![start,offset,volume].every(Number.isFinite)||start<0||offset<0||volume<0||volume>1) throw new Error('Paramètres audio invalides');
    const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
    const length=Math.min(duration-start,buffer.duration-offset);
    if(length<=0) continue;
    const source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=buffer; gain.gain.value=volume;
    source.connect(gain);gain.connect(limiter);
    source.start(start,offset,length);
  }
  return ctx.startRendering();
}
export function audioBufferToWav(buffer){
  const channels=buffer.numberOfChannels, frames=buffer.length, bytes=frames*channels*2;
  const out=new ArrayBuffer(44+bytes), v=new DataView(out);
  const str=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))};
  str(0,'RIFF');v.setUint32(4,36+bytes,true);str(8,'WAVE');str(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);
  v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);
  v.setUint16(32,channels*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){
    const s=Math.max(-1,Math.min(1,data[c][i]));
    v.setInt16(44+2*(i*channels+c),s<0?s*32768:s*32767,true);
  }
  return new Blob([out],{type:'audio/wav'});
}
