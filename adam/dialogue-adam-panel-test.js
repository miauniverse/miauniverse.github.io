'use strict';
const ADAM_CHAT='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat';
const ADAM_ORIGINS=new Set(['https://interstelliarc.com','https://www.interstelliarc.com','https://miauniverse.github.io']);
function creerDialogue({fetcher=globalThis.fetch,loc=globalThis.location}={}){
 let pending=null;
 return {async send(question,language='fr'){language=language==='en'?'en':'fr';
  if(!loc||!ADAM_ORIGINS.has(loc.origin))throw Error('Conversation disponible sur le site Interstelliarc.');
  if(pending)throw Error('Une réponse est déjà en cours.');
  if(typeof question!=='string'||!question.trim()||question.length>600)throw Error('Question trop longue ou vide.');
  const c=pending=new AbortController(),timer=setTimeout(()=>c.abort(),45000);let reader;
  try{
   const auth=await globalThis.adamAccess.credentials();const r=await fetcher(ADAM_CHAT,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth.token,...(auth.adminSession?{'X-Admin-Session':auth.adminSession}:{})},body:JSON.stringify({messages:[{role:'user',content:question.trim()}],style:'normal',language,stream:true,voice:'pocket-bilingual-v1'}),signal:c.signal});
   if(!r.ok||!r.body)throw Error('Moteur indisponible (HTTP '+r.status+').');
   if(!r.headers.get('content-type')?.includes('text/event-stream'))throw Error('Flux inattendu.');
   const voice=r.headers.get('X-Interstelliarc-Voice')==='pocket-bilingual-v1'&&r.headers.get('X-Interstelliarc-Voice-Language')===language;
   const trames=[];let texte='',pendingLine='',bytes=0,audioFailed=false;reader=r.body.getReader();const decoder=new TextDecoder();
   function consume(line){if(!line.startsWith('data:'))return;const payload=line.slice(5).trim();if(!payload||payload==='[DONE]')return;let item;try{item=JSON.parse(payload)}catch{return}if(item.error)throw Error('Le moteur signale une erreur.');if(item.audio_error)audioFailed=true;if(typeof item.response==='string')texte=(texte+item.response).slice(0,4000);if(voice&&typeof item.audio==='string'&&item.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(item.audio))trames.push(item.audio);}
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2000000)throw Error('Réponse trop volumineuse.');pendingLine+=decoder.decode(value,{stream:true});const lines=pendingLine.split(/\r?\n/);pendingLine=lines.pop();for(const line of lines)consume(line)}
   consume(pendingLine+decoder.decode());if(!texte.trim())throw Error('Réponse vide.');
   return {texte, trames:audioFailed?[]:trames};
  }finally{if(reader)try{await reader.cancel()}catch{}clearTimeout(timer);pending=null}
 },stop(){pending?.abort()}};
}
function creerDialogueWorker({WorkerCtor=globalThis.Worker,loc=globalThis.location,timeout=120000}={}){
 let pending=null;
 return {send(question,{auth=null,spoken=false,language='fr',onOffer=null,onFrame=null,onTextComplete=null,onAudioError=null}={}){language=language==='en'?'en':'fr';
  if(!loc||!ADAM_ORIGINS.has(loc.origin))return Promise.reject(Error('Conversation disponible sur le site Interstelliarc.'));
  if(pending)return Promise.reject(Error('Une réponse est déjà en cours.'));
  if(typeof question!=='string'||!question.trim()||question.length>600)return Promise.reject(Error('Question trop longue ou vide.'));
  return new Promise((resolve,reject)=>{
   const diagnostic=globalThis.adamDiagnostic;let worker;try{worker=new WorkerCtor(new URL('../moteur-marc-secure.js?v=private-auth-v1'+(diagnostic?'-diag-v2':''),loc.href),{type:'module'});}catch(e){reject(Error('Moteur de dialogue indisponible.'));return;}
   let timer,finished=false,audioFailed=false,audioLimited=false,bytes=0,pcmBytes=0;const frames=[];
   function finish(error,result){if(finished)return;finished=true;clearTimeout(timer);worker.terminate();pending=null;if(diagnostic)diagnostic.mark(error?'request_error':'response_end');error?reject(error):resolve(result);}
   pending={stop:()=>{diagnostic?.mark(globalThis.document?.hidden?'page_hidden':'dialogue_stop');finish(Error('Conversation interrompue.'));}};
   timer=setTimeout(()=>{diagnostic?.mark('dialogue_timeout');finish(Error('Délai dépassé. Réessaie.'));},timeout);
   worker.onerror=()=>finish(Error('Le moteur de dialogue ne répond pas.'));
   worker.onmessageerror=()=>finish(Error('Réponse illisible.'));
   worker.onmessage=({data:d})=>{
    if(finished)return;
    if(d.type==='adam-diagnostic'){if(diagnostic)diagnostic.mark(d.name,d.at);return;}
    if(d.type==='mls-offer'&&d.model==='pocket-bilingual-v1'&&d.language===language)onOffer?.();
    if(d.type==='mls-text-complete'&&typeof d.text==='string')onTextComplete?.(d.text.slice(0,4000));
    if(d.type==='mls-failed'&&!audioFailed){audioFailed=true;diagnostic?.mark('audio_error');onAudioError?.();}
    if(d.type==='mls-truncated'&&!audioLimited){audioLimited=true;diagnostic?.mark('audio_cap');onAudioError?.();}
    if(!audioFailed&&!audioLimited&&d.type==='mls-frame'&&d.model==='pocket-bilingual-v1'&&d.language===language&&typeof d.audio==='string'&&d.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(d.audio)){const rawBytes=Math.floor(d.audio.length*3/4)-(d.audio.endsWith('==')?2:d.audio.endsWith('=')?1:0);if(!rawBytes||rawBytes%2||d.audio.length%4===1){audioFailed=true;diagnostic?.mark('audio_error');onAudioError?.();return;}if(bytes+d.audio.length>6000000||pcmBytes+rawBytes>24000*2*90){audioLimited=true;diagnostic?.mark('audio_cap');onAudioError?.();return;}bytes+=d.audio.length;pcmBytes+=rawBytes;frames.push(d.audio);onFrame?.(d.audio);}
    if(d.type==='error')finish(Error(String(d.error||'Connexion impossible.')));
    if(d.type==='answer'){const texte=typeof d.answer==='string'?d.answer.trim().slice(0,4000):'';if(!texte)finish(Error('Réponse vide.'));else finish(null,{texte,trames:frames,audioIncomplete:audioFailed||audioLimited,audioLimited});}
   };
   diagnostic?.mark('worker_start');worker.postMessage({type:'question',mode:'chat',auth,spoken:spoken===true,language,serverTom:true,adamVoiceGate:true,...(diagnostic?{diagnostic:true}:{}),messages:[{role:'user',content:question.trim()}]});
  });
 },stop(){pending?.stop();}};
}
if(typeof module!=='undefined'){module.exports=creerDialogue;module.exports.creerDialogueWorker=creerDialogueWorker;}else{const real=creerDialogueWorker();let generation=0;window.adamDialogue={async send(q,opt={}){const g=++generation;const saved=window.adamAccess.historySnapshot?.()??null;const auth=await window.adamAccess.credentials();if(g!==generation)throw Error('Conversation interrompue.');try{const result=await real.send(q,{...opt,auth});if(g===generation&&saved!==null)void window.adamAccess.saveHistory(saved,q,result.texte);return result;}finally{void window.adamAccess.refresh();}},stop(){generation++;real.stop();}};window.addEventListener('pagehide',()=>window.adamDialogue.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)window.adamDialogue.stop()})}


