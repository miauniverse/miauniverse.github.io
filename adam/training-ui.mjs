import {createTrainingClient} from './training-client.mjs';
export function mountTraining({root,session,transport=null,decision=null,applyReference=null,withdrawReference=null,listReferences=null,documentReady=()=>false}){
 const E=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};const box=E('section');box.hidden=true;box.setAttribute('aria-label','Formation privée');const title=E('h2','Formation privée · fiches texte');const notice=E('p','Fiches texte uniquement. Aucun dépôt sans confirmation.');const input=E('input');input.type='file';input.accept='.txt,text/plain';const text=E('pre');text.style.whiteSpace='pre-wrap';const safe=E('input');safe.type='checkbox';const label=E('label','Je confirme cette fiche exacte, non sensible et autorisée. ');label.append(safe);const status=E('p');status.setAttribute('role','status');const proposal=E('pre');proposal.style.whiteSpace='pre-wrap';let digestDoc=null,lastRevision=null,lastExpiry=null,pending=null,accepted=null,applied=null,fileName=null,destroyed=false;
 const button=(label,fn)=>{const b=E('button',label);b.type='button';b.onclick=async e=>{if(!e.isTrusted||destroyed||box.hidden||b.disabled)return;try{await fn()}catch(err){if(!destroyed&&!box.hidden)status.textContent=String(err?.message||err)}};return b};
 function clearVisual(){digestDoc=null;safe.checked=false;input.value=text.textContent='';pending=accepted=applied=null;fileName=null;records=[];catalog.replaceChildren();catalog.hidden=true;proposal.textContent='';accept.disabled=reject.disabled=apply.disabled=withdraw.disabled=true;}
 const client=createTrainingClient({session,media:async()=>{throw Error('Capture désactivée')},grab:async()=>{throw Error('Capture désactivée')},transport,onChange:()=>{if(!client?.hasDoc()){text.textContent='';digestDoc=null;input.value='';safe.checked=false;docSend.disabled=true;}}});
 const docSend=button('Proposer la fiche',async()=>{if(!documentReady()||!safe.checked)throw Error('Dépôt serveur fermé ou confirmation manquante');const submitted={contentDigest:digestDoc,name:fileName};const r=await client.send('document',{digest:digestDoc,confirm:true,noSecrets:safe.checked});if(destroyed||box.hidden)return;if(r?.status!=='pending'||typeof r.id!=='string'||typeof r.sha!=='string')throw Error('Dépôt non confirmé');pending={id:r.id,sha:r.sha,...submitted};accepted=applied=null;apply.disabled=withdraw.disabled=true;proposal.textContent=JSON.stringify(r.item,null,2);accept.disabled=reject.disabled=false;status.textContent='Fiche en attente de ta validation, jamais appliquée.'});docSend.disabled=true;
 const decide=async value=>{if(!pending||!decision||!documentReady())throw Error('Décision indisponible');const current=pending;if(!window.confirm('Confirmer exactement cette fiche ? Aucune application automatique.'))return;accept.disabled=reject.disabled=true;const r=await decision({kind:'decide',id:current.id,sha:current.sha,decision:value,confirm:true});if(destroyed||box.hidden||pending!==current)return;if(r?.recorded!==true||r.applied!==false)throw Error('Décision non confirmée');pending=null;if(value==='accepted'&&Number.isSafeInteger(r.acceptedVersion)&&r.acceptedVersion>=1){accepted={...current,acceptedVersion:r.acceptedVersion};apply.disabled=!(applyReference&&documentReady());}status.textContent=accepted?'Fiche acceptée ; rien appliqué. Utilise Appliquer pour la rendre consultable.':'Décision enregistrée ; rien appliqué. Raccordement d’application non disponible.'};const accept=button('Accepter la fiche sans appliquer',()=>decide('accepted')),reject=button('Rejeter la fiche',()=>decide('rejected'));accept.disabled=reject.disabled=true;
 // PRIVATE PROTOTYPE: these callbacks are deliberately not connected to a live HTTP route.
 // The existing server does not attest an acceptedVersion in its verified frontend contract.
 const catalog=E('select');catalog.hidden=true;catalog.setAttribute('aria-label','Fiches acceptées');let records=[];
 function choose(){
  accepted=applied=null;apply.disabled=withdraw.disabled=true;const item=records.find(r=>r.id===catalog.value);if(!item)return;
  proposal.textContent=item.name+'\n'+item.text;
  const r={id:item.id,sha:item.sha,contentDigest:item.contentDigest,name:item.name,acceptedVersion:item.acceptedVersion,version:item.version};
  if(item.status==='accepted'){accepted=r;apply.disabled=!(applyReference&&documentReady());status.textContent='Fiche acceptée ; rien appliqué.';}
  else if(item.status==='applied'){applied=r;withdraw.disabled=!(withdrawReference&&documentReady());status.textContent='Fiche consultable dans ta bibliothèque privée.';}
  else status.textContent='Fiche retirée de la bibliothèque privée.';
 }
 catalog.onchange=choose;
 const list=button('Fiches acceptées',async()=>{
  if(!listReferences||!documentReady())throw Error('Consultation des fiches indisponible');
  const r=await listReferences({kind:'list-references'});if(destroyed||box.hidden)return;
  records=Array.isArray(r?.references)?r.references.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&typeof x.text==='string'&&/^[a-f0-9]{64}$/.test(x.sha)&&/^[a-f0-9]{64}$/.test(x.contentDigest)&&Number.isSafeInteger(x.version)&&Number.isSafeInteger(x.acceptedVersion)&&['accepted','applied','withdrawn'].includes(x.status)): [];
  catalog.replaceChildren();for(const item of records){const o=E('option',item.name+' — '+(item.status==='applied'?'consultable':item.status==='withdrawn'?'retirée':'acceptée'));o.value=item.id;catalog.append(o);}
  catalog.hidden=!records.length;accepted=applied=null;apply.disabled=withdraw.disabled=true;if(records.length){catalog.value=records[0].id;choose();}else status.textContent='Aucune fiche acceptée.';
 });
 list.disabled=!(listReferences&&documentReady());
 const apply=button('Appliquer',async()=>{
  if(!accepted||!applyReference||!documentReady())throw Error('Application indisponible');
  const current=accepted;
  if(!window.confirm('Rendre cette fiche exacte consultable uniquement dans ta bibliothèque privée ? '+current.name+' — empreinte '+current.contentDigest+'. Aucun code exécuté, aucune publication.'))return;
  apply.disabled=true;
  const r=await applyReference({kind:'apply-reference',id:current.id,sha:current.sha,contentDigest:current.contentDigest,acceptedVersion:current.acceptedVersion,confirm:true});
  if(destroyed||box.hidden||accepted!==current)return;
  if(r?.applied!==true||r.id!==current.id||r.sha!==current.sha||r.contentDigest!==current.contentDigest||!Number.isSafeInteger(r.version)||r.version!==current.acceptedVersion+1){apply.disabled=false;throw Error('Application non confirmée');}
  applied={...current,version:r.version};accepted=null;records=[];catalog.hidden=true;withdraw.disabled=!(withdrawReference&&documentReady());status.textContent='Fiche consultable dans ta bibliothèque privée. Aucun code exécuté.';
 });
 const withdraw=button('Retirer de la bibliothèque',async()=>{
  if(!applied||!withdrawReference||!documentReady())throw Error('Retrait indisponible');
  const current=applied;
  if(!window.confirm('Retirer exactement cette fiche de la consultation privée ? '+current.name))return;
  withdraw.disabled=true;
  const r=await withdrawReference({kind:'withdraw-reference',id:current.id,sha:current.sha,contentDigest:current.contentDigest,version:current.version,confirm:true});
  if(destroyed||box.hidden||applied!==current)return;
  if(r?.withdrawn!==true||r.id!==current.id||r.version!==current.version+1){withdraw.disabled=false;throw Error('Retrait non confirmé');}
  applied=null;records=[];catalog.hidden=true;status.textContent='Fiche retirée de la bibliothèque privée.';
 });
 apply.disabled=withdraw.disabled=true;
 input.onchange=async e=>{if(!e.isTrusted||destroyed||box.hidden)return;try{const f=input.files?.[0];if(!f)return;const d=await client.selectFile(f);fileName=f.name;if(destroyed||box.hidden)return;digestDoc=d.digest;text.textContent=d.text;safe.checked=false;docSend.disabled=true;status.textContent='Aperçu de la fiche uniquement.'}catch(err){digestDoc=null;safe.checked=false;docSend.disabled=true;text.textContent='';if(!destroyed&&!box.hidden)status.textContent=String(err.message)}};safe.onchange=()=>{docSend.disabled=!(safe.checked&&digestDoc&&documentReady())};
 // Reuse the same text-only file input and existing proposal controls; no new
 // route, consent, upload or application is triggered simply by opening the form.
 const formArea=E('section');formArea.setAttribute('aria-label','Ajouter une fiche texte');
 formArea.append(E('h3','Fiche texte (.txt UTF-8, max 4 Kio)'),input,text,label,docSend);
 const add=button('Ajouter une fiche',async()=>{formArea.hidden=false;formArea.scrollIntoView?.({block:'start'});input.focus?.();input.click?.();});
 const close=()=>{client.clear();clearVisual();box.hidden=true;lastRevision=lastExpiry=null};const refresh=()=>{if(destroyed)return;const s=session();if(s?.state!=='admin'||s.doubleLock!==true||s.expires<=Date.now()){close();return}if(lastRevision!==null&&(lastRevision!==s.revision||lastExpiry!==s.expires))close();lastRevision=s.revision;lastExpiry=s.expires;box.hidden=false;docSend.disabled=!(safe.checked&&digestDoc&&documentReady());apply.disabled=!(accepted&&applyReference&&documentReady());withdraw.disabled=!(applied&&withdrawReference&&documentReady());list.disabled=!(listReferences&&documentReady());};box.append(title,notice,formArea,proposal,accept,reject,list,catalog,apply,withdraw,add,status,button('Fermer la formation',close));root.append(box);const hidden=()=>{if(document.hidden)close()};window.addEventListener('adam-account-cleared',close);window.addEventListener('pagehide',close);document.addEventListener('visibilitychange',hidden);const destroy=()=>{close();destroyed=true;window.removeEventListener('adam-account-cleared',close);window.removeEventListener('pagehide',close);document.removeEventListener('visibilitychange',hidden);box.remove()};return {refresh,close,destroy};
}
