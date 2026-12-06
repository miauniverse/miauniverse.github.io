// Speech preview is not recordable through standard browser speechSynthesis.
// Export requires an actual audio file from an authenticated TTS backend.
export function previewFrenchVoice(text) {
  if (!globalThis.speechSynthesis || !globalThis.SpeechSynthesisUtterance) throw new Error('Synthèse vocale indisponible');
  if(typeof text!=='string'||!text.trim()||text.length>2000) throw new Error('Texte invalide');
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang='fr-FR';
  const voices=speechSynthesis.getVoices();
  const voice=voices.find(v=>v.lang.toLowerCase()==='fr-fr')||voices.find(v=>v.lang.toLowerCase().startsWith('fr'));
  if(!voice) throw new Error('Aucune voix française disponible ; réessayez après chargement des voix.');
  utterance.voice=voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}
export function stopVoicePreview(){globalThis.speechSynthesis?.cancel()}
export async function generateNarration({endpoint,token,text,signal}){
  if(typeof text!=='string'||!text.trim()||text.length>2000)throw new Error('Texte invalide');
  if(!token)throw new Error('Authentification requise');
  const url=new URL(endpoint);
  if(url.protocol!=='https:')throw new Error('HTTPS requis');
  const response=await fetch(url,{method:'POST',redirect:'error',cache:'no-store',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({text,language:'fr-FR'})});
  if(!response.ok)throw new Error('Narration : HTTP '+response.status);
  if(!/^audio\//i.test(response.headers.get('content-type')||''))throw new Error('Réponse audio invalide');
  const blob=await response.blob();
  if(!blob.size||blob.size>30*1024*1024)throw new Error('Taille audio invalide');
  return blob;
}
