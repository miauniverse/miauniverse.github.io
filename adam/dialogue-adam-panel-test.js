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
   function consume(line){if(!line.startsWith('data:'))return;const payload=line.slice(5).trim();if(!payload||payload==='[DONE]')return;let item;try{item=JSON.parse(payload)}catch{return}if(item.error)throw Error('Le moteur signale une erreur.');if(item.audio_error)audioFailed=true;if(typeof item.response==='string')texte=(texte+item.response);if(voice&&typeof item.audio==='string'&&item.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(item.audio))trames.push(item.audio);}
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2000000)throw Error('Réponse trop volumineuse.');pendingLine+=decoder.decode(value,{stream:true});const lines=pendingLine.split(/\r?\n/);pendingLine=lines.pop();for(const line of lines)consume(line)}
   consume(pendingLine+decoder.decode());if(!texte.trim())throw Error('Réponse vide.');
   return {texte, trames:audioFailed?[]:trames};
  }finally{if(reader)try{await reader.cancel()}catch{}clearTimeout(timer);pending=null}
 },stop(){pending?.abort()}};
}
function creerDialogueWorker({WorkerCtor=globalThis.Worker,loc=globalThis.location,timeout=120000}={}){
 let pending=null;
 return {send(question,{auth=null,spoken=false,language='fr',messages=null,onOffer=null,onFrame=null,onTextComplete=null,onPartial=null,onAudioError=null}={}){language=language==='en'?'en':'fr';
  if(!loc||!ADAM_ORIGINS.has(loc.origin))return Promise.reject(Error('Conversation disponible sur le site Interstelliarc.'));
  if(pending)return Promise.reject(Error('Une réponse est déjà en cours.'));
  if(typeof question!=='string'||!question.trim()||question.length>600)return Promise.reject(Error('Question trop longue ou vide.'));
  return new Promise((resolve,reject)=>{
   const diagnostic=globalThis.adamDiagnostic;let worker;try{worker=new WorkerCtor(new URL('../moteur-marc-secure.js?v=web-status-v14'+(diagnostic?'-diag-v2':''),loc.href),{type:'module'});}catch(e){reject(Error('Moteur de dialogue indisponible.'));return;}
   const longReading=language==='en'&&auth?.scope==='admin'&&typeof auth.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(auth.adminSession);const audioSeconds=longReading?300:90,audioBase64=longReading?20000000:6000000;
   let timer,finished=false,audioFailed=false,audioLimited=false,bytes=0,pcmBytes=0;const frames=[];let webState=null;
   function finish(error,result){if(finished)return;finished=true;clearTimeout(timer);worker.terminate();pending=null;if(diagnostic)diagnostic.mark(error?'request_error':'response_end');error?reject(error):resolve(result);}
   pending={stop:()=>{diagnostic?.mark(globalThis.document?.hidden?'page_hidden':'dialogue_stop');finish(Error('Conversation interrompue.'));}};
   function armTimeout(){clearTimeout(timer);timer=setTimeout(()=>{diagnostic?.mark('dialogue_timeout');finish(Error(longReading?'Aucune progression depuis 90 secondes. Réessaie.':'Délai dépassé. Réessaie.'));},longReading?90000:timeout);}
   armTimeout();
   worker.onerror=()=>finish(Error('Le moteur de dialogue ne répond pas.'));
   worker.onmessageerror=()=>finish(Error('Réponse illisible.'));
   worker.onmessage=({data:d})=>{
    if(finished)return;
    if(longReading&&['mls-offer','mls-frame','mls-text-complete','partial','answer'].includes(d.type))armTimeout();
    if(d.type==='adam-web'){webState=d.webState;return;}
    if(d.type==='adam-diagnostic'){if(diagnostic)diagnostic.mark(d.name,d.at);return;}
    if(d.type==='mls-offer'&&d.model==='pocket-bilingual-v1'&&d.language===language)onOffer?.();
    if(d.type==='partial'&&typeof d.text==='string')onPartial?.(d.text.replace(/\S+$/u,''),{longReading});
    if(d.type==='mls-text-complete'&&typeof d.text==='string')onTextComplete?.(d.text,{longReading});
    if(d.type==='mls-failed'&&!audioFailed){audioFailed=true;diagnostic?.mark('audio_error');onAudioError?.();}
    if(d.type==='mls-truncated'&&!audioLimited){audioLimited=true;diagnostic?.mark('audio_cap');onAudioError?.();}
    if(!audioFailed&&!audioLimited&&d.type==='mls-frame'&&d.model==='pocket-bilingual-v1'&&d.language===language&&typeof d.audio==='string'&&d.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(d.audio)){const rawBytes=Math.floor(d.audio.length*3/4)-(d.audio.endsWith('==')?2:d.audio.endsWith('=')?1:0);if(!rawBytes||rawBytes%2||d.audio.length%4===1){audioFailed=true;diagnostic?.mark('audio_error');onAudioError?.();return;}if(bytes+d.audio.length>audioBase64||pcmBytes+rawBytes>24000*2*audioSeconds){audioLimited=true;diagnostic?.mark('audio_cap');onAudioError?.();return;}bytes+=d.audio.length;pcmBytes+=rawBytes;frames.push(d.audio);onFrame?.(d.audio);}
    if(d.type==='error'){const e=Error(String(d.error||'Connexion impossible.'));if(['adam_identity_unavailable','adam_identity_denied'].includes(d.code))e.code=d.code;finish(e);}
    if(d.type==='answer'){const texte=typeof d.answer==='string'?d.answer.trim():'';if(!texte)finish(Error('Réponse vide.'));else finish(null,{texte,webState,trames:frames,audioIncomplete:audioFailed||audioLimited,audioLimited,longReading});}
   };
   diagnostic?.mark('worker_start');worker.postMessage({type:'question',mode:'chat',auth,spoken:spoken===true,language,serverTom:true,adamVoiceGate:true,...(diagnostic?{diagnostic:true}:{}),messages:messages||[{role:'user',content:question.trim()}]});
  });
 },stop(){pending?.stop();}};
}
// Session-only memory: never read/save a persistent history here. Retain at most
// four recent completed turns plus the current question, never an unfinished assistant message; bound UTF-8 bytes.
const contextBytes=messages=>new TextEncoder().encode(JSON.stringify(messages)).length;
function createContext(){
 let key=null,turns=[];
 return {
  reset(){key=null;turns=[];},
  start(auth,q){
   const next=JSON.stringify([auth.contextRevision,auth.scope,auth.externalConsent===true]);
   if(key!==next){key=next;turns=[];}
   const current={role:'user',content:q.trim()};
   if(turns.at(-1)?.role==='user'&&turns.at(-1).content===current.content)turns.pop();
   turns.push(current);
   while(turns.filter(x=>x.role==='user').length>5||turns.length>9||contextBytes(turns)>5000){
    turns.shift();while(turns[0]?.role==='assistant')turns.shift();
   }
   return turns.map(x=>({...x}));
  },
  complete(text){if(turns.at(-1)?.role!=='user')return;
   const full=String(text),content=full.length>1200?full.slice(0,1160).replace(/\s*\S+$/u,'')+' … [extrait de la réponse complète]':full;
   if(contextBytes([...turns,{role:'assistant',content}])<=5000)turns.push({role:'assistant',content});
   while(turns.filter(x=>x.role==='user').length>4){turns.shift();while(turns[0]?.role==='assistant')turns.shift();}
  }
 };
}
if(typeof module!=='undefined'){module.exports=creerDialogue;module.exports.creerDialogueWorker=creerDialogueWorker;module.exports.createContext=createContext;}
else{
 const real=creerDialogueWorker(),context=createContext();let generation=0,active=false;
 window.adamDialogue={
 async send(q,opt={}){
  if(active)throw Error('Une réponse est déjà en cours.');
  if(typeof q!=='string'||!q.trim()||q.length>600)throw Error('Question trop longue ou vide.');
  active=true;const g=++generation;let saved=null,savedAtText=false;
  try{
   const auth=await window.adamAccess.credentials();if(g!==generation)throw Error('Conversation interrompue.');
   saved=window.adamAccess.historySnapshot?.()??null;
   const messages=context.start(auth,q);
   const result=await real.send(q,{...opt,auth,messages,onTextComplete:(text,meta)=>{if(g===generation&&(meta?.longReading||opt.language==='en'&&auth.scope==='admin')&&saved!==null&&!savedAtText&&text.trim()){savedAtText=true;void window.adamAccess.saveHistory(saved,q,text);}opt.onTextComplete?.(text,meta);}});
   if(g===generation){context.complete(result.texte);if(saved!==null&&!savedAtText)void window.adamAccess.saveHistory(saved,q,result.texte);}
   return result;
  }catch(e){if(g===generation&&e?.code==='adam_identity_unavailable')window.adamAccess.markIdentityUnavailable?.();if(g===generation&&e?.code==='adam_identity_denied'){context.reset();window.adamAccess.markIdentityDenied?.();}throw e;}
  finally{if(g===generation){active=false;void window.adamAccess.refresh();}}
 },
 stop(){generation++;active=false;real.stop();},
 clearContext(){this.stop();context.reset();}
 };
 window.addEventListener('adam-account-cleared',()=>window.adamDialogue.clearContext());
 window.addEventListener('pagehide',()=>window.adamDialogue.clearContext());
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!window.adamCall?.keepResponseOnHidden?.())window.adamDialogue.stop()});
}
