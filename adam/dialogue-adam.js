'use strict';
const ADAM_CHAT='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat';
const ADAM_ORIGINS=new Set(['https://interstelliarc.com','https://www.interstelliarc.com','https://miauniverse.github.io']);
function creerDialogue({fetcher=globalThis.fetch,loc=globalThis.location}={}){
 let pending=null;
 return {async send(question){
  if(!loc||!ADAM_ORIGINS.has(loc.origin))throw Error('Conversation disponible sur le site Interstelliarc.');
  if(pending)throw Error('Une réponse est déjà en cours.');
  if(typeof question!=='string'||!question.trim()||question.length>200)throw Error('Question trop longue ou vide.');
  const c=pending=new AbortController(),timer=setTimeout(()=>c.abort(),45000);let reader;
  try{
   const r=await fetcher(ADAM_CHAT,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'user',content:question.trim()}],style:'normal',language:'fr',stream:true,voice:'piper-tom-stream-v1'}),signal:c.signal});
   if(!r.ok||!r.body)throw Error('Moteur indisponible (HTTP '+r.status+').');
   if(!r.headers.get('content-type')?.includes('text/event-stream'))throw Error('Flux inattendu.');
   const voice=r.headers.get('X-Interstelliarc-Voice')==='piper-tom-stream-v1';
   const trames=[];let texte='',pendingLine='',bytes=0,audioFailed=false;reader=r.body.getReader();const decoder=new TextDecoder();
   function consume(line){if(!line.startsWith('data:'))return;const payload=line.slice(5).trim();if(!payload||payload==='[DONE]')return;let item;try{item=JSON.parse(payload)}catch{return}if(item.error)throw Error('Le moteur signale une erreur.');if(item.audio_error)audioFailed=true;if(typeof item.response==='string')texte=(texte+item.response).slice(0,4000);if(voice&&typeof item.audio==='string'&&item.audio.length<=5500&&/^[A-Za-z0-9+/]+={0,2}$/.test(item.audio))trames.push(item.audio);}
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2000000)throw Error('Réponse trop volumineuse.');pendingLine+=decoder.decode(value,{stream:true});const lines=pendingLine.split(/\r?\n/);pendingLine=lines.pop();for(const line of lines)consume(line)}
   consume(pendingLine+decoder.decode());if(!texte.trim())throw Error('Réponse vide.');
   return {texte, trames:audioFailed?[]:trames};
  }finally{if(reader)try{await reader.cancel()}catch{}clearTimeout(timer);pending=null}
 },stop(){pending?.abort()}};
}
if(typeof module!=='undefined')module.exports=creerDialogue;else{window.adamDialogue=creerDialogue();window.addEventListener('pagehide',()=>window.adamDialogue.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)window.adamDialogue.stop()})}
