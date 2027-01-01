/* MIA-04 — moteur distant Cloudflare */
"use strict";
const endpoint="https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat";
let processing=false;
const notify=(type,data={})=>self.postMessage({type,...data});
const textAnswer=value=>typeof value==="string"?value:typeof value==="number"&&Number.isFinite(value)?String(value):"";
const isNumericOnly=text=>/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text);

let localePending=null, localeCached=null, localeExpires=0;
function detectLocale(){
 if(localeCached && Date.now()<localeExpires) return Promise.resolve(localeCached);
 if(localePending) return localePending;
 localePending=(async()=>{try {
   lastTransport = Date.now();
   const r=await fetch(endpoint.replace(/\/chat$/,"/locale"),{method:"GET",cache:"no-store",signal:AbortSignal.timeout(3500)});
   if(!r.ok)return "en";
   const l=(await r.json()).language;
   if(l!=="fr"&&l!=="en")return "en";
   localeCached=l;localeExpires=Date.now()+300000;return l;
 } catch{return "en";}})().finally(()=>{localePending=null;});
 return localePending;
}
let lastTransport = 0;
const WARM_AFTER = 30_000;
function prepareTransport() {
 if (processing || localePending || (lastTransport && Date.now()-lastTransport<WARM_AFTER)) return;
 if (!localeCached || Date.now() >= localeExpires) { void detectLocale(); return; }
 lastTransport = Date.now();
 void fetch(endpoint.replace(/\/chat$/, "/locale"), {
   method: "GET", cache: "no-store", signal: AbortSignal.timeout(4000)
 }).then(r => r.arrayBuffer()).catch(()=>{});
}
self.onmessage=async ({data})=>{
 if(data.type==="prepare-transport"){prepareTransport();return;}
 if(data.type==="init"){notify("ready",{device:"cloud"});void detectLocale();return;}
 if(data.type!=="question"||processing)return;
 processing=true;
 const a=data.auth,authHeaders=typeof a?.token==='string'&&/^[A-Za-z0-9._-]{100,8192}$/.test(a.token)?{'Content-Type':'application/json',Authorization:'Bearer '+a.token,...(typeof a.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(a.adminSession)?{'X-Admin-Session':a.adminSession}:{})}:null;
 if(!authHeaders){processing=false;notify('error',{error:'Connexion requise.'});return;}

 const diagnostic=data.diagnostic===true,diagSeen=diagnostic?new Set():null;const markDiag=name=>{if(diagSeen&&!diagSeen.has(name)){diagSeen.add(name);notify('adam-diagnostic',{name,at:performance.timeOrigin+performance.now()});}};
 try{
 notify("thinking");
 const sourceMessages=(data.messages||[]).filter(m=>["user","assistant"].includes(m.role)).slice(-9);
 const imageDataUrl=typeof data.imageDataUrl==="string"?data.imageDataUrl:"";
 if(imageDataUrl && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl)||imageDataUrl.length>1_500_000)) throw Error("Image invalide ou trop volumineuse.");
 const messages=sourceMessages.map((m,index)=>({role:m.role,content:String(m.content).slice(index===sourceMessages.length-1?-6000:-3000)}));


 const last = messages.at(-1);
 if (last?.role !== "user") throw Error("Question manquante.");
 const question = String(last.content).trim();
 const chosenLanguage = data.language === "fr" || data.language === "en" ? data.language : "";
 let responseLanguage = chosenLanguage || await detectLocale();
 if (!chosenLanguage && data.serverTom && !localeCached && /^fr(?:-|$)/i.test(self.navigator.language||"")) responseLanguage="fr";
 notify("locale",{language:responseLanguage});
 if(data.mode==="image"){
   if(imageDataUrl) throw Error("Retire la photo avant de créer une image.");
   if(!question||question.length>2048) throw Error("Décris l’image en 1 à 2 048 caractères.");
   const response=await fetch(endpoint.replace(new RegExp("/chat$"), "/image", "/image"),{
     method:"POST",
     headers:authHeaders,redirect:"error",
     body:JSON.stringify({prompt:question}),
     signal:AbortSignal.timeout(120000),
     cache:"no-store"
   });
   if(!response.ok){
     let message="La génération d’image a échoué.";
     try{const error=await response.json();if(typeof error.error==="string")message=error.error;}catch{}
     throw Error(message);
   }
   const result=await response.json();
   if(typeof result.image!=="string"||!result.image) throw Error("Le modèle n’a pas renvoyé d’image.");
   notify("answer",{answer:{kind:"generated-image",dataUrl:"data:image/jpeg;base64,"+result.image,prompt:question}});
   return;
 }
 last.content=imageDataUrl?[{type:"text",text:question},{type:"image_url",image_url:{url:imageDataUrl}}]:question;
 const detailedResponse = question.length > 420 || /(?:explique(?:-moi)? en détail|détaille|développe|approfondis|étape par étape|pas à pas|longue réponse|réponse complète|réponse détaillée|en profondeur|analyse approfondie|recherche approfondie)/i.test(question);
 notify("status",{message:"Je rédige la réponse et je vérifie qu’elle se termine correctement…"});
 // Language travels in the request metadata, not inside the visitor’s message.
 const wantsMls = data.serverTom === true && !imageDataUrl;
 const longReading=responseLanguage==='en'&&a.scope==='admin'&&typeof a.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(a.adminSession);
 const send = async turns => {const ctrl=longReading?new AbortController():null;const headersTimer=ctrl?setTimeout(()=>ctrl.abort(),75000):null;try{return await fetch(endpoint, {
   method: "POST",
   headers: authHeaders,redirect:"error",
   body: JSON.stringify({messages:turns,externalConsent:a.externalConsent===true, style:detailedResponse ? "detail" : "normal", stream:true, ...(chosenLanguage ? {language:chosenLanguage} : {}), ...(wantsMls ? {voice:"pocket-bilingual-v1",language:responseLanguage} : {})}),
   signal: ctrl?ctrl.signal:AbortSignal.timeout(230000)
 });}finally{clearTimeout(headersTimer);}};
 const adamVoiceGate = data.adamVoiceGate===true;
 let audioOffered = false;
 const readStream = async (response, prefix = "", depth = 0, turnMessages = messages) => {
   if (!response.body) throw Error("Flux de réponse indisponible.");
   const audioNegotiated = wantsMls&&response.headers.get("X-Interstelliarc-Voice")==="pocket-bilingual-v1"&&response.headers.get("X-Interstelliarc-Voice-Language")===responseLanguage;
   if(audioNegotiated&&!audioOffered){audioOffered=true;notify("mls-offer",{model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});}
   if(!audioNegotiated&&audioOffered)notify("mls-failed",{model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});
   const reader = response.body.getReader();
   const decoder = new TextDecoder();
   let buffer = "";
   let answer = prefix;
   const consume = block => {
     const lines = block.split(/\r?\n/);
     const dataLines = lines.filter(line => line.startsWith("data:"));
     const data = dataLines.length
       ? dataLines.map(line => line.slice(5).trimStart()).join("\n")
       : block.trim();
     if (!data || data === "[DONE]" || data.startsWith("event:")) return;
     let item;
     try { item = JSON.parse(data); } catch { return; }
     if (item.error) throw Error(String(item.error));
     if(audioNegotiated && typeof item.audio==="string" && item.audio.length<=5500){markDiag('first_pcm');notify("mls-frame",{audio:item.audio,model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});}
     if(audioNegotiated && item.audio_error===true){markDiag('audio_error');notify("mls-failed",{model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});}
     if(audioNegotiated && item.audio_truncated===true){markDiag('audio_cap');notify("mls-truncated",{model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});}
     const part=textAnswer(item.response);
     if (part) {
       markDiag('first_text');answer += part;
       notify("partial", {text:answer});
     }
     // The upstream model publishes a finish_reason before PCM in observed SSE.
     // Only give the reader a length estimate when a complete text is signalled.
     if(adamVoiceGate && audioNegotiated && Array.isArray(item.choices) && item.choices.some(c=>c?.finish_reason==="stop")){
       const spokenText=answer.split(/\n(?:\*\*)?Sources?\s*:/i)[0].trim();
       if(/[.!?…]["”»')\]]*$/u.test(spokenText))notify("mls-text-complete",{text:spokenText});
     }
   };
   while (true) {
     let idleTimer;
     const nextRead = await Promise.race([
       reader.read(),
       new Promise((_, reject) => {
         idleTimer = setTimeout(() => {
           markDiag('network_timeout');void reader.cancel().catch(() => {});
           reject(Error("Le flux de Marc est resté sans réponse trop longtemps. Réessaie sans actualiser la page."));
         }, 75000);
       })
     ]).finally(() => clearTimeout(idleTimer));
     const {value, done} = nextRead;
     buffer += decoder.decode(value || new Uint8Array(), {stream:!done});
     const blocks = buffer.split(/\r?\n\r?\n/);
     buffer = blocks.pop() || "";
     for (const block of blocks) consume(block);
     if (done) break;
   }
   if (buffer.trim()) consume(buffer);
   const completed = answer.trim();
   const speechBody = completed.split(/\n(?:\*\*)?Sources?\s*:/i)[0].trim();
   const endingCheck = speechBody.replace(/[*_~]+$/g,"").trim();
   const completeEnding = speechBody.endsWith(String.fromCharCode(96).repeat(3)) || /[.!?…]["”»')\]]*$/u.test(endingCheck);
   const needsContinuation = Boolean(speechBody) && !completeEnding && !isNumericOnly(endingCheck);
   if (depth < 2 && needsContinuation) {
     const followup = [
       ...turnMessages.slice(-7).map((m,i,list)=>i===list.length-1&&depth===0?{role:"user",content:question}:m),
       {role:"assistant", content:completed.slice(-1000)},
       {role:"user", content:"La réponse précédente s’est arrêtée au milieu d’une phrase. Continue à partir du dernier mot de l’extrait précédent, sans répéter son texte, termine cette phrase puis conclus normalement."}
     ];
     try {
       while (followup.length>2 && new TextEncoder().encode(JSON.stringify(followup.slice(0,-1))).length>6800) {followup.shift();while(followup[0]?.role==="assistant"&&followup.length>2)followup.shift();}
       const next = await send(followup);
       if (!next.ok) throw Error("Le service n’a pas accepté la demande de continuation.");
       return await readStream(next, answer, depth + 1, followup);
     } catch {
       throw Error("La réponse s’est arrêtée avant la fin d’une phrase et n’a pas pu être complétée. Réessaie dans un instant.");
     }
   }
   if (depth >= 2 && needsContinuation) throw Error("La réponse reste incomplète après plusieurs tentatives. Réessaie dans un instant.");
   return answer;
 };
 markDiag('fetch_start');const response = await send(messages);markDiag('headers');
 if(!response.ok){if(response.status===401||response.status===403){let issue;try{issue=(await response.clone().json()).error}catch{}if(issue==='registration_required'||issue==='access_denied'){notify('error',{code:'adam_identity_denied',error:responseLanguage==='en'?'Access must be verified again.':'Accès à vérifier de nouveau.'});return;}}if(response.status===503){let issue;try{issue=(await response.clone().json()).error}catch{}if(issue==='temporarily_unavailable'){notify('error',{code:'adam_identity_unavailable',error:responseLanguage==='en'?'Connection check temporarily unavailable. Retry without signing in again.':'Contrôle de connexion momentanément indisponible. Réessaie sans te reconnecter.'});return;}}if(response.status===429){const language=responseLanguage==='en'?'en':'fr';notify('answer',{answer:language==='en'?'You have reached your daily allowance. Please come back tomorrow.':'Vous avez atteint votre quota quotidien. Revenez demain.'});return;}throw Error("Service Cloudflare indisponible (HTTP "+response.status+").");}
 const webState=response.headers.get('X-Adam-Web');
 if(webState)notify('adam-web',{webState});
 const responseLanguageHeader=response.headers.get("X-Marc-Language");
 if(!chosenLanguage&&(responseLanguageHeader==="fr"||responseLanguageHeader==="en")) { responseLanguage=responseLanguageHeader; notify("locale",{language:responseLanguage}); }
 const contentType = response.headers.get("content-type") || "";
 const result = contentType.includes("text/event-stream")
   ? {reply:await readStream(response)}
   : await response.json();
 if(audioOffered)notify("mls-end",{model:"pocket-bilingual-v1",sampleRate:24000,language:responseLanguage});
 const finalReply=textAnswer(result.reply).trim();
 if(!finalReply)throw Error("Réponse vide.");
 markDiag('first_text');markDiag('response_end');notify("answer",{answer:finalReply});
 }catch(e){notify("error",{error:e.message||"Connexion impossible."});}
 finally{processing=false;lastTransport=Date.now();}
};