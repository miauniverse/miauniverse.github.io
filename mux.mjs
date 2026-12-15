const headers={"X-Audio-Format":"s16le","X-Audio-Channels":"1","X-Audio-Sample-Rate":"22050"};
export async function* readMux(reply,signal,onFrame) {
 if(!reply.ok||!reply.body)throw Error("Réponse indisponible");
 const reader=reply.body.getReader(), d=new TextDecoder();
 let pending="", done=false, seenText=false, byteCount=0;
 const stop=()=>void reader.cancel().catch(()=>{});
 signal?.addEventListener("abort",stop,{once:true});
 try {
  while(!done) {
   signal?.throwIfAborted();
   const part=await reader.read();
   signal?.throwIfAborted();
   if(part.done)break;
   pending+=d.decode(part.value,{stream:true});
   const lines=pending.split("\n"); pending=lines.pop();
   if(pending.length>16000)throw Error("Trame vocale trop longue");
   for(const line of lines) {
    if(!line)continue;
    if(done||line.length>16000)throw Error("Trame imprévue");
    const e=JSON.parse(line);
    if(Number.isFinite(e.stage_ms))onFrame?.(e.kind,e.stage_ms);
    if(e.kind==='text'&&typeof e.text==='string'&&e.text.length<=8000){seenText=true;yield e;continue;}
    if(e.kind==='pcm'&&seenText&&typeof e.data==='string'&&e.data.length<=6000){
     const pcm=Uint8Array.from(atob(e.data),x=>x.charCodeAt(0));
     byteCount+=pcm.length;
     if(!pcm.length||pcm.length%2||byteCount>22050*2*45)throw Error("Audio invalide");
     yield {kind:'pcm',pcm};
    } else if(e.kind==='done'&&seenText)done=true;
    else if(e.kind==='voice_error'&&seenText)yield {kind:'voice_error'};
    else throw Error("Trame invalide");
   }
  }
  if(!done||pending.length)throw Error("Réponse interrompue");
 } finally {signal?.removeEventListener("abort",stop);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function audioResponse(stream){return new Response(stream,{headers});}
export function openMux(reply,{signal,onText,onVoiceError,onFrame}={}) {
 let accepting=true, voice, hasAudio=false;
 const audio=new ReadableStream({start(c){voice=c;},cancel(){accepting=false;}});
 function failAudio(error) {
  if(!accepting)return;
  accepting=false;
  voice.error(error);
 }
 const done=(async()=>{
  try{
   for await (const event of readMux(reply,signal,onFrame)) {
    if(event.kind==="text"){onText?.(event.text);continue;}
    if(event.kind==="voice_error"){
     const error=Error("Synthèse indisponible");
     failAudio(error);
     onVoiceError?.(error);
    }else if(accepting){hasAudio=true;voice.enqueue(event.pcm);}
   }
   if(accepting){accepting=false;voice.close();}
   return {hasAudio};
  }catch(e){failAudio(e);throw e;}
 })();
 return {audio:audioResponse(audio),done};
}
