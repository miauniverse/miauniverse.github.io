'use strict';
// Hands audio frames to onAudio in small batches as they arrive, so playback
// can start on the first phrase instead of waiting for the complete reply.
function creerLotAudio(onAudio){
 let lot=[],timer=null,first=true;
 function flush(){clearTimeout(timer);timer=null;if(!lot.length)return;const batch=lot;lot=[];first=false;try{onAudio?.(batch)}catch{}}
 return {push(frame){lot.push(frame);
   if(lot.length>=(first?3:8))flush();
   else if(!timer)timer=setTimeout(flush,first?300:500)},
  flush,stop(){clearTimeout(timer);timer=null;lot=[]}};
}
const ADAM_CHAT='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat';
const ADAM_ORIGINS=new Set(['https://interstelliarc.com','https://www.interstelliarc.com','https://miauniverse.github.io']);
function creerDialogue({fetcher=globalThis.fetch,loc=globalThis.location}={}){
 let pending=null;
 return {async send(question,language='fr',onAudio=null){language=language==='en'?'en':'fr';
  if(!loc||!ADAM_ORIGINS.has(loc.origin))throw Error('Conversation disponible sur le site Interstelliarc.');
  if(pending)throw Error('Une réponse est déjà en cours.');
  if(typeof question!=='string'||!question.trim()||question.length>200)throw Error('Question trop longue ou vide.');
  const c=pending=new AbortController(),timer=setTimeout(()=>c.abort(),45000);let reader;
  try{
   const r=await fetcher(ADAM_CHAT,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:question.trim()}],style:'normal',language,stream:true,voice:'pocket-bilingual-v1'}),signal:c.signal});
   if(!r.ok||!r.body)throw Error('Moteur indisponible (HTTP '+r.status+').');
   if(!r.headers.get('content-type')?.includes('text/event-stream'))throw Error('Flux inattendu.');
   const voice=r.headers.get('X-Interstelliarc-Voice')==='pocket-bilingual-v1'&&r.headers.get('X-Interstelliarc-Voice-Language')===language;
   const trames=[];let texte='',pendingLine='',bytes=0,audioFailed=false;const lot=creerLotAudio(onAudio);reader=r.body.getReader();const decoder=new TextDecoder();
   function consume(line){if(!line.startsWith('data:'))return;const payload=line.slice(5).trim();if(!payload||payload==='[DONE]')return;let item;try{item=JSON.parse(payload)}catch{return}if(item.error)throw Error('Le moteur signale une erreur.');if(item.audio_error)audioFailed=true;if(typeof item.response==='string')texte=(texte+item.response).slice(0,4000);if(voice&&typeof item.audio==='string'&&item.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(item.audio)){trames.push(item.audio);lot.push(item.audio);}}
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2000000)throw Error('Réponse trop volumineuse.');pendingLine+=decoder.decode(value,{stream:true});const lines=pendingLine.split(/\r?\n/);pendingLine=lines.pop();for(const line of lines)consume(line)}
   consume(pendingLine+decoder.decode());lot.flush();if(!texte.trim())throw Error('Réponse vide.');
   return {texte, trames:audioFailed?[]:trames};
  }finally{lot.stop();if(reader)try{await reader.cancel()}catch{}clearTimeout(timer);pending=null}
 },stop(){pending?.abort()}};
}
function creerDialogueWorker({WorkerCtor=globalThis.Worker,loc=globalThis.location,timeout=45000}={}){
 let pending=null;
 return {send(question,{spoken=false,language='fr',onAudio=null}={}){language=language==='en'?'en':'fr';
  if(!loc||!ADAM_ORIGINS.has(loc.origin))return Promise.reject(Error('Conversation disponible sur le site Interstelliarc.'));
  if(pending)return Promise.reject(Error('Une réponse est déjà en cours.'));
  if(typeof question!=='string'||!question.trim()||question.length>200)return Promise.reject(Error('Question trop longue ou vide.'));
  return new Promise((resolve,reject)=>{
   let worker;try{worker=new WorkerCtor(new URL('../moteur-marc-direct.js?v=20261226-pocket',loc.href),{type:'module'});}catch(e){reject(Error('Moteur de dialogue indisponible.'));return;}
   let timer,finished=false,audioFailed=false,bytes=0;const frames=[];const lot=creerLotAudio(onAudio);
   function finish(error,result){if(finished)return;finished=true;lot.flush();clearTimeout(timer);worker.terminate();pending=null;error?reject(error):resolve(result);}
   pending={stop:()=>finish(Error('Conversation interrompue.'))};
   timer=setTimeout(()=>finish(Error('Délai dépassé. Réessaie.')),timeout);
   worker.onerror=()=>finish(Error('Le moteur de dialogue ne répond pas.'));
   worker.onmessageerror=()=>finish(Error('Réponse illisible.'));
   worker.onmessage=({data:d})=>{
    if(d.type==='mls-failed')audioFailed=true;
    if(d.type==='mls-frame'&&d.model==='pocket-bilingual-v1'&&typeof d.audio==='string'&&d.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(d.audio)){bytes+=d.audio.length;if(bytes>2000000){finish(Error('Réponse trop volumineuse.'));return;}{frames.push(d.audio);lot.push(d.audio);}}
    if(d.type==='error')finish(Error(String(d.error||'Connexion impossible.')));
    if(d.type==='answer'){const texte=typeof d.answer==='string'?d.answer.trim().slice(0,4000):'';if(!texte)finish(Error('Réponse vide.'));else finish(null,{texte,trames:audioFailed?[]:frames});}
   };
   worker.postMessage({type:'question',mode:'chat',spoken:spoken===true,language,serverTom:true,messages:[{role:'user',content:question.trim()}]});
  });
 },stop(){pending?.stop();}};
}
if(typeof module!=='undefined'){module.exports=creerDialogue;module.exports.creerDialogueWorker=creerDialogueWorker;}else{window.adamDialogue=creerDialogueWorker();window.addEventListener('pagehide',()=>window.adamDialogue.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)window.adamDialogue.stop()})}

