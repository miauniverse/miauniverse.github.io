import {validateStoryboard} from './video-engine-storyboard.js';
// Backend must authenticate the owner, enforce quotas and validate model output.
// No provider API keys belong in this public repository.
export async function requestStoryboard({endpoint,token,prompt,signal}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)throw Error('Demande invalide');
 if(typeof token!=='string'||!token)throw Error('Authentification requise');
 const url=new URL(endpoint);
 if(url.protocol!=='https:')throw Error('HTTPS requis');
 const response=await fetch(url,{method:'POST',redirect:'error',cache:'no-store',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({task:'video_storyboard',language:'fr',prompt,limits:{maxScenes:20,maxSeconds:120,uniformDuration:true,allowedDurations:[3,5,10]}})});
 if(!response.ok)throw Error('Assistant vidéo : HTTP '+response.status);
 const raw=await response.text();
 if(raw.length>32000)throw Error('Réponse trop longue');
 const plan=validateStoryboard(JSON.parse(raw));
 if(!plan.scenes.every(s=>s.duration===plan.scenes[0].duration))throw Error('Durées incompatibles');
 return plan;
}
// Returned plans are data only. Never execute generated JavaScript or HTML.
// The studio must show the plan to the owner before applying or exporting it.
