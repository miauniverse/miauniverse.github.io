/* MIA-04 — moteur distant Cloudflare */
"use strict";
const endpoint="https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat";
let processing=false;
const notify=(type,data={})=>self.postMessage({type,...data});
self.onmessage=async ({data})=>{
 if(data.type==="init"){notify("ready",{device:"cloud"});return;}
 if(data.type!=="question"||processing)return;
 processing=true;
 try{
 notify("thinking");
 const messages=(data.messages||[]).filter(m=>["user","assistant"].includes(m.role)).slice(-6).map(m=>({role:m.role,content:String(m.content).slice(0,3000)}));
 const guidance = "Tu es Marc, l’assistant IA de Marc IA Universe. Si on te demande ton nom, réponds que tu t’appelles Marc. Réponds exclusivement en français naturel, avec une personnalité calme, attentive, cohérente, précise et concise. Tutoie la personne, sans répéter les salutations. Tu es un assistant généraliste : tu réponds à des questions variées, aides à la recherche, à la programmation, à la rédaction et à la compréhension de documents. Ne transforme jamais une demande d'information, d'actualité ou de recherche en suggestion de vidéo. Ne parle de scénarios ou de création vidéo que si la personne demande explicitement une vidéo. Si tu n'as pas consulté une source externe, ne prétends pas avoir effectué une recherche en ligne. Ne prétends pas avoir généré un fichier vidéo si aucun outil ne l'a fait. N'invente pas de faits récents ni de sources. Si une demande nécessite un outil externe, explique-le clairement.";
 const last = messages.at(-1);
 if (last?.role !== "user") throw Error("Question manquante.");
 last.content = [
   guidance,
   "Pour une demande de code, adapte les étapes au niveau de la personne. Donne le chemin du fichier, un exemple copiable et un test simple. Une hypothèse doit être signalée. Ne prétends pas avoir exécuté le test.",
   "Message de la personne : " + last.content
 ].join("\n\n");
 const send = turns => fetch(endpoint, {
   method: "POST",
   headers: {"Content-Type":"application/json"},
   body: JSON.stringify({messages:turns, style:"court", stream:true}),
   signal: AbortSignal.timeout(45000)
 });
 const readStream = async response => {
   if (!response.body) throw Error("Flux de réponse indisponible.");
   const reader = response.body.getReader();
   const decoder = new TextDecoder();
   let buffer = "";
   let answer = "";
   const consume = block => {
     const data = block.split(/\r?\n/)
       .filter(line => line.startsWith("data:"))
       .map(line => line.slice(5).trimStart())
       .join("\n");
     if (!data || data === "[DONE]") return;
     let item;
     try { item = JSON.parse(data); } catch { return; }
     if (item.error) throw Error(String(item.error));
     if (typeof item.response === "string" && item.response) {
       answer += item.response;
       notify("partial", {text:answer});
     }
   };
   while (true) {
     const {value, done} = await reader.read();
     buffer += decoder.decode(value || new Uint8Array(), {stream:!done});
     const blocks = buffer.split(/\r?\n\r?\n/);
     buffer = blocks.pop() || "";
     for (const block of blocks) consume(block);
     if (done) break;
   }
   if (buffer.trim()) consume(buffer);
   return answer;
 };
 let response = await send(messages);
 if ([502, 503, 504].includes(response.status)) {
   response = await send(messages);
 }
 if(!response.ok)throw Error("Service Cloudflare indisponible (HTTP "+response.status+").");
 const contentType = response.headers.get("content-type") || "";
 const result = contentType.includes("text/event-stream")
   ? {reply:await readStream(response)}
   : await response.json();
 if(typeof result.reply!=="string"||!result.reply.trim())throw Error("Réponse vide.");
 notify("answer",{answer:result.reply.trim()});
 }catch(e){notify("error",{error:e.message||"Connexion impossible."});}
 finally{processing=false;}
};