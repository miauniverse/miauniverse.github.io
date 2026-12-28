// Separate controls for read-only web and code proposals. Server authentication is unchanged.
export function mountStation(container,call){
 container.replaceChildren();let current=null,busy=false,closed=false;
 const make=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
 const title=make('h2','Poste de travail et navigateur privés'),status=make('p','État à vérifier'),result=make('pre');
 status.setAttribute('role','status');
 const button=t=>{const b=make('button',t);b.type='button';return b;};
 const accept=button('Accepter la proposition sans appliquer'),reject=button('Rejeter'),copy=button('Copier pour vérification'),reload=button('Actualiser');
 const group=(heading,options,buttonText)=>{
  const box=make('section'),h=make('h3',heading),select=make('select'),confirmation=make('input'),label=make('label'),info=make('p'),go=button(buttonText);
  confirmation.type='checkbox';select.setAttribute('aria-label',heading);
  for(const [id,description] of options){const o=make('option',description);o.value=id;select.append(o);}
  label.append(confirmation,document.createTextNode(' J’autorise cette demande exacte et son envoi à Gemini ou Groq si nécessaire. Aucune exécution ni publication.'));
  box.append(h,select,info,label,go);return {box,select,confirmation,info,go,options};
 };
 const code=group('1. Propositions de code',[['python','Python : positif(n), trois assertions'],['quota','Réservation atomique de quota, exercice fictif']],'Préparer une proposition de code');
 const web=group('2. Lecture web — lecture seule',[['python','Documentation Python : https://docs.python.org/3/tutorial/'],['neptune','NASA : https://science.nasa.gov/neptune/neptune-facts/']],'Lire la documentation web');
 const groups=[code,web];
 function controls(){for(const g of groups){g.go.disabled=closed||busy||!g.confirmation.checked;g.select.disabled=closed||busy;g.confirmation.disabled=closed||busy;}reload.disabled=closed||busy;accept.disabled=reject.disabled=copy.disabled=closed||busy||!current;}
 function reset(){current=null;result.textContent='';for(const g of groups){g.confirmation.checked=false;g.info.textContent=g.options[g.select.selectedIndex]?.[1]||g.options[0][1];}controls();}
 for(const g of groups){g.select.onchange=reset;g.confirmation.onchange=()=>{if(g.confirmation.checked)for(const other of groups)if(other!==g)other.confirmation.checked=false;controls();};}
 async function guarded(fn){if(busy||closed)return;busy=true;controls();try{await fn();}catch(e){if(!closed){const specific={quota_closed:'Limite quotidienne de ce service atteinte.',source_refused:'La source a refusé la lecture.',source_network:'La source web ne répond pas.',source_large:'Document web trop volumineux.',model_unavailable:'Moteur de résumé indisponible.',access_denied:'Session refusée : reconnecte-toi.'};status.textContent=(specific[e?.message]||'Service indisponible.')+' Aucun nouvel essai automatique.';}}finally{busy=false;for(const g of groups)g.confirmation.checked=false;controls();}}
 function submit(g,path){if(!g.confirmation.checked||busy||closed)return;const subject=g.select.value;return guarded(async()=>{current=null;result.textContent='';const r=await call(path,{subject,confirm:true},true);if(closed)return;current={id:r.id,sha:r.sha};result.textContent=JSON.stringify(r.item,null,2);status.textContent='Proposition en attente — SHA-256 '+r.sha;});}
 code.go.onclick=()=>submit(code,'/personal/station/propose');
 web.go.onclick=()=>submit(web,'/personal/station/read');
 reload.onclick=()=>guarded(async()=>{reset();const s=await call('/personal/station',{},true);if(!closed)status.textContent='Poste privé : '+(s.modelReady?'proposition disponible':'moteur fermé')+' ; '+(s.browserReady?'lecture disponible':'navigateur fermé')+'. Historique : '+s.proposals.length;});
 for(const [b,decision] of [[accept,'accepted'],[reject,'rejected']])b.onclick=()=>guarded(async()=>{if(!current||!window.confirm('Confirmer exactement cette proposition ? Aucune application automatique.'))return;await call('/personal/station/decide',{...current,decision,confirm:true},true);if(closed)return;status.textContent='Décision enregistrée ; rien appliqué.';current=null;});
 copy.onclick=async()=>{if(!current||busy||closed)return;try{await navigator.clipboard.writeText(result.textContent);if(!closed)status.textContent='Proposition copiée pour vérification.';}catch{if(!closed)status.textContent='Copie indisponible : sélectionner le texte.';}};
 reset();container.append(title,status,code.box,web.box,reload,result,copy,accept,reject);
 return ()=>{closed=true;reset();container.replaceChildren();};
}
