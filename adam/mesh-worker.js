'use strict';
 async function data(){
  const names=['buste-01.txt','buste-02.txt','buste-03.txt','buste-04.txt'];
  const parts=await Promise.all(names.map(async name=>{const response=await fetch(name);if(!response.ok)throw Error('buste indisponible');return await response.text()}));
  if(parts.map(x=>x.length).join(',')!=='10000000,10000000,10000000,6633012')throw Error('données incomplètes');
  let i=0,k=0;
  const stream=new ReadableStream({pull(ctrl){
   while(k<parts.length&&i>=parts[k].length){parts[k]='';k++;i=0}
   if(k===parts.length){ctrl.close();return}
   const chunk=parts[k].slice(i,i+65536);i+=chunk.length;
   if(Uint8Array.fromBase64){ctrl.enqueue(Uint8Array.fromBase64(chunk));return}
   const part=atob(chunk);
   const dest=new Uint8Array(part.length);
   for(let k=0;k<part.length;k++)dest[k]=part.charCodeAt(k);
   ctrl.enqueue(dest);
  }});
  const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader();
  const raw=new Uint8Array(64381806);let offset=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   raw.set(value,offset);offset+=value.byteLength;
  }
  if(offset!==raw.length)throw Error('données incomplètes');
  return unpack(raw);
 }
 function unpack(raw){
  const v=1201505,count=5959698,start=v*32;
  const vertex=new Uint32Array(8*v);
  for(let k=0;k<8;k++){
   const a=k*4*v;
   for(let i=0;i<v;i++)vertex[8*i+k]=raw[a+i]|raw[a+v+i]<<8|raw[a+2*v+i]<<16|raw[a+3*v+i]<<24;
  }
  // Réutiliser les octets déjà décodés pour les indices.
  const indices=new Uint32Array(raw.buffer,0,count);
  let next=0;
  for(let i=0;i<count;i++){
   const a=start+i;
   const d=(raw[a]|raw[a+count]<<8|raw[a+2*count]<<16|raw[a+3*count]<<24)>>>0;
   if(d>next)throw Error('index');
   indices[i]=d===0?next++:next-d;
  }
  if(next!==v)throw Error('sommets');
  return {vertex,indices,jpeg:raw.subarray(start+count*4)};
 }

async function weights(){
 const response=await fetch('poids.js?v=20261225-original');if(!response.ok)throw Error('poids indisponibles');
 const text=await response.text();
 const match=/^window\.poidsMarc="([A-Za-z0-9+/=]+)";\s*$/.exec(text);
 if(!match)throw Error('poids invalides');
 const b64=match[1],raw=atob(b64),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 if(!bytes.length||bytes.length%32)throw Error('poids incomplets');
 return new Float32Array(bytes.buffer);
}
self.onmessage=async()=>{try{const [mesh,ctrl]=await Promise.all([data(),weights()]);mesh.ctrl=ctrl;self.postMessage({mesh},[mesh.vertex.buffer,mesh.indices.buffer,ctrl.buffer]);}catch(e){self.postMessage({error:String(e?.message||e)})}};
