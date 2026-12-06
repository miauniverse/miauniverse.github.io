// Structured storyboard contract for Mia. Local fallback is deterministic, not an LLM.
export function validateStoryboard(input){
 if(!input||!Array.isArray(input.scenes)||input.scenes.length<1||input.scenes.length>20)throw Error('Storyboard : 1 à 20 scènes');
 const scenes=input.scenes.map(s=>{
  if(!s||typeof s.title!=='string'||!s.title.trim()||s.title.length>240)throw Error('Titre invalide');
  if(![3,5,10].includes(s.duration))throw Error('Durée invalide');
  return {title:s.title.trim(),duration:s.duration};
 });
 if(scenes.reduce((n,s)=>n+s.duration,0)>120)throw Error('Maximum 120 secondes');
 const mood=input.mood||'';
 if(!['','calm','cinematic','dynamic'].includes(mood))throw Error('Ambiance invalide');
 return {version:1,scenes,mood};
}
export function planLocal(text,duration=3,mood='cinematic'){
 if(typeof text!=='string'||text.length>4000)throw Error('Texte invalide');
 const lines=text.split(/\n+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean);
 return validateStoryboard({scenes:lines.map(title=>({title,duration})),mood});
}
export function applyStoryboard(plan,controls){
 const p=validateStoryboard(plan);
 if(!p.scenes.every(s=>s.duration===p.scenes[0].duration))throw Error('Le moteur actuel exige une durée uniforme');
 controls.script.value=p.scenes.map(s=>s.title).join('\n');
 controls.duration.value=String(p.scenes[0].duration);
 controls.music.value=p.mood;
 return p;
}
