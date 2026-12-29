const enc=new TextEncoder(),limit=4096;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const valid=s=>typeof s==='string'&&enc.encode(s).length<=limit&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|[\uD800-\uDFFF]/u.test(s);
export function mountOwnerInstructions({root,request,allowed,applied=()=>{},doc=document}){
 let destroyed=false,busy=false,current=null,previous=null,preview=null;
 const el=(tag,text='')=>{const x=doc.createElement(tag);if(text)x.textContent=text;return x;};
 const h=el('h3','Instructions permanentes d’Adam'),hint=el('p','Préférences et exemples pour tes conversations administrateur. Elles ne changent pas les règles de sécurité, les droits ou les outils. Rien ne sera publié. Ne saisis aucune clé, mot de passe ni donnée personnelle sensible. Les instructions validées seront envoyées à Gemini/Groq uniquement quand tu autorises ces modèles pour ta session.');
 const info=el('p'),status=el('p'),label=el('label','Brouillon (instructions et exemples)'),draft=el('textarea'),count=el('p'),pre=el('pre'),consent=el('input'),confirmLabel=el('label',' J’approuve exactement cet aperçu et son utilisation future dans mes conversations avec les modèles externes autorisés.');
 draft.rows=8;draft.maxLength=limit;draft.setAttribute('aria-label','Instructions et exemples');draft.style.width='100%';pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';info.setAttribute('role','status');status.setAttribute('role','status');consent.type='checkbox';confirmLabel.prepend(consent);
 const btn=text=>{const b=el('button',text);b.type='button';return b;};
 const load=btn('Recharger les versions'),show=btn('Prévisualiser le brouillon'),save=btn('Enregistrer et appliquer'),restore=btn('Restaurer la version précédente dans le brouillon'),empty=btn('Désactiver les instructions (brouillon vide)'),download=btn('Télécharger les instructions actuelles (.txt)'),file=el('input');file.type='file';file.accept='.txt,text/plain';file.setAttribute('aria-label','Importer un fichier texte en brouillon');
 label.append(draft);root.replaceChildren(h,hint,load,info,label,count,file,restore,empty,download,show,pre,confirmLabel,save,status);
 const live=()=>!destroyed&&allowed();
 function render(){
  const ready=!!current&&!busy&&live();draft.disabled=file.disabled=show.disabled=empty.disabled=!ready;restore.disabled=!ready||!previous;download.disabled=!ready||!current?.text;load.disabled=busy||!live();
  count.textContent=enc.encode(draft.value).length+' / '+limit+' octets UTF-8';
  pre.hidden=confirmLabel.hidden=!preview;consent.disabled=!ready||!preview;save.disabled=!ready||!preview||!consent.checked||preview.text!==draft.value;
  info.textContent=current?'Version active : '+current.version+(current.text?' · appliquée':' · aucune instruction active'):'Aucune version chargée.';
 }
 function invalidate(){preview=null;pre.textContent='';consent.checked=false;render();}
 function setDraft(s){draft.value=s;invalidate();}
 function checkResult(r){if(!r?.ok){if(r?.status===409)throw Error('Conflit de version : recharge et relis avant de sauvegarder.');throw Error('Instructions momentanément indisponibles ou accès refusé.');}return r.result;}
 async function refresh(){if(busy||!live())return;busy=true;render();try{const result=checkResult(await request({kind:'get'}));if(!live())return;current=result.current;previous=result.previous;setDraft(current.text);status.textContent='Version chargée. Aucun changement appliqué.';}catch(e){if(live())status.textContent=e.message;}finally{busy=false;if(live())render();}}
 load.onclick=refresh;
 draft.oninput=invalidate;consent.onchange=render;
 restore.onclick=()=>{if(!live()||busy||!previous)return;setDraft(previous.text);status.textContent='Ancienne version chargée dans le brouillon uniquement. Prévisualise puis enregistre pour la restaurer.';};
 empty.onclick=()=>{if(!live()||busy||!current)return;setDraft('');status.textContent='Brouillon vide : l’enregistrer désactivera les instructions. Les versions antérieures restent privées pour restauration.';};
 show.onclick=async()=>{if(!live()||busy||!current)return;const text=draft.value,baseVersion=current.version;if(!valid(text)){status.textContent='Texte UTF-8 invalide ou trop long.';return;}const sha=await hash(text);if(!live()||busy||draft.value!==text||current?.version!==baseVersion)return;preview={text,sha,baseVersion};pre.textContent=text||'(Vide : aucune instruction active après enregistrement)';consent.checked=false;status.textContent='Prévisualisation locale : rien enregistré.';render();};
 file.onchange=async()=>{if(!live()||busy||!current)return;const f=file.files?.[0];file.value='';if(!f)return;if(!/\.txt$/i.test(f.name)||f.size>limit){status.textContent='Choisis un fichier .txt de 4096 octets maximum.';return;}busy=true;render();try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(!live())return;if(!valid(text))throw Error('Texte invalide.');setDraft(text);status.textContent='Fichier importé localement. Rien n’est envoyé avant validation.';}catch{if(live())status.textContent='Fichier texte UTF-8 illisible.';}finally{busy=false;if(live())render();}};
 download.onclick=()=>{if(!live()||busy||!current?.text)return;const url=URL.createObjectURL(new Blob([current.text],{type:'text/plain;charset=utf-8'}));try{const a=el('a');a.href=url;a.download='Instructions-permanentes-Adam-v'+current.version+'.txt';a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}};
 save.onclick=async()=>{if(!live()||busy||!preview||!consent.checked||preview.text!==draft.value||preview.baseVersion!==current?.version)return;const approved={...preview};busy=true;render();try{const result=checkResult(await request({kind:'save',baseVersion:approved.baseVersion,text:approved.text,sha:approved.sha,confirm:true,externalUseApproved:true}));if(!live())return;if(result.applied!==true||result.current?.sha!==approved.sha||result.current?.version!==approved.baseVersion+1)throw Error('Enregistrement non confirmé. Recharge les versions.');previous=current?.version?current:null;current=result.current;setDraft(current.text);status.textContent='Version '+current.version+' enregistrée et appliquée aux prochains tours administrateur.';applied();}catch(e){if(live())status.textContent=e.message;}finally{busy=false;if(live())render();}};
 render();void refresh();return {destroy(){destroyed=true;current=previous=preview=null;draft.value='';pre.textContent='';root.replaceChildren();}};
}
