import {mountStation} from './station-prive-v3.js?v=1';
import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged,signOut,GoogleAuthProvider,reauthenticateWithPopup,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const base='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev',link=document.getElementById('adamCompte');
const consentLabel=document.createElement('label'), consent=document.createElement('input');consent.type='checkbox';consent.checked=false;consentLabel.append(consent,document.createTextNode(' Autoriser Gemini / Groq pour les questions de cette session'));consentLabel.hidden=true;
const panel=document.getElementById('secureAccountPanel'), signin=document.createElement('button'), personal=document.createElement('section'), lab=document.createElement('section');signin.type='button';signin.textContent='Connexion Google / Login';personal.hidden=true;personal.hidden=true;lab.hidden=true;
const historyChoice=document.createElement('input'),historyLabel=document.createElement('label'),historyButton=document.createElement('button'),historyStatus=document.createElement('p'),historyList=document.createElement('div'),labButton=document.createElement('button'),labContent=document.createElement('p');
historyChoice.type='checkbox';historyChoice.checked=false;historyLabel.append(historyChoice,document.createTextNode(' Conserver mes conversations dans mon espace personnel'));historyButton.type=labButton.type='button';historyButton.textContent='Mon espace personnel / My history';labButton.textContent='Laboratoire privé / Private laboratory';personal.append(historyLabel,historyButton,historyStatus,historyList);const catalogueButton=document.createElement('button'),courseSelect=document.createElement('select'),courseButton=document.createElement('button'),courseText=document.createElement('pre');
catalogueButton.type=courseButton.type='button';catalogueButton.textContent='Ouvrir la bibliothèque';courseButton.textContent='Lire ce document';courseSelect.setAttribute('aria-label','Document de la bibliothèque');courseSelect.hidden=courseButton.hidden=true;courseText.style.whiteSpace='pre-wrap';courseText.style.overflowWrap='anywhere';const courseQuestion=document.createElement('input'),askCourse=document.createElement('button'),courseAnswer=document.createElement('p');
courseQuestion.type='text';courseQuestion.maxLength=600;courseQuestion.placeholder='Question sur ce document';courseQuestion.setAttribute('aria-label','Question sur le document');courseQuestion.autocomplete='off';askCourse.type='button';askCourse.textContent='Interroger Adam sur ce cours';courseQuestion.hidden=askCourse.hidden=true;
const stationButton=document.createElement('button'),stationPanel=document.createElement('div');stationButton.type='button';stationButton.textContent='Poste de travail et navigateur privés';let closeStation=null;
lab.append(labButton,labContent,catalogueButton,courseSelect,courseButton,courseText,courseQuestion,askCourse,courseAnswer,stationButton,stationPanel);
function clearLibrary(){courseSelect.replaceChildren();courseSelect.hidden=courseButton.hidden=courseQuestion.hidden=askCourse.hidden=true;courseText.textContent='';courseQuestion.value='';courseAnswer.textContent='';}
function clearPrivate(){if(closeStation){closeStation();closeStation=null;}stationPanel.replaceChildren();clearLibrary();historyChoice.checked=false;historyStatus.textContent='';historyList.replaceChildren();labContent.textContent='';}
function textRow(parent,text){const p=document.createElement('p');p.textContent=text;parent.append(p);}

const controls=document.createElement('div'), status=document.createElement('span'), logout=document.createElement('button'), enroll=document.createElement('button'), unlock=document.createElement('button'),key=document.createElement('input'),renew=document.createElement('button');
for(const [el,text] of [[logout,'Déconnexion'],[enroll,'Activer mon espace'],[unlock,'Vérifier ma clé'],[renew,'Renouveler Google']]){el.type='button';el.textContent=text;el.hidden=true;controls.append(el);}
key.type='password';key.autocomplete='off';key.maxLength=64;key.placeholder='Clé personnelle';key.setAttribute('aria-label','Clé personnelle');key.hidden=true;controls.insertBefore(key,unlock);controls.append(status,consentLabel,personal,lab);panel.append(signin,controls);
let user=null,revision=0,session=null,sessionExpiry=0,state='signed_out',timer=null,busy=false;
const tr=(a,b)=>window.adamLang?.()==='en'?b:a;
function release(){clearPrivate();personal.hidden=true;lab.hidden=true;session=null;sessionExpiry=0;state='signed_out';key.value='';consent.checked=false;consentLabel.hidden=true;if(timer!==null)clearTimeout(timer);timer=null;window.adamDialogue?.stop();window.adamPCM?.stop();window.dispatchEvent(new Event('adam-account-cleared'));}
function render(r){state=r.state;consentLabel.hidden=state!=='admin';personal.hidden=!['admin','visitor'].includes(state);lab.hidden=state!=='admin';if(personal.hidden)clearPrivate();if(lab.hidden){labContent.textContent='';clearLibrary();if(closeStation){closeStation();closeStation=null;}stationPanel.replaceChildren();}const logged=!!user;signin.hidden=logged;logout.hidden=!logged;enroll.hidden=state!=='enroll_required';renew.hidden=key.hidden=unlock.hidden=state!=='admin_lock_required';link.textContent=tr('Mon compte','My account');link.href='#secureAccountPanel';status.textContent=state==='admin'?tr('Inscrits Adam : ','Adam members: ')+r.registered+'/'+r.capacity:state==='visitor'?tr('Quota : ','Daily allowance: ')+r.used+'/'+r.quota+tr(' · restant ',' · remaining ')+r.remaining+tr(' · Renouvellement : ',' · Reset: ')+new Date(r.resetAt).toLocaleString():state==='admin_lock_required'?tr(' · Verrou personnel requis',' · Personal key required'):state==='full'?tr(' · Complet',' · Full'):state==='closed'?tr(' · Inscriptions fermées',' · Registration closed'):state==='enroll_required'?tr(' · Active ton espace',' · Activate your account'):state==='signed_out'?'':tr(' · Accès indisponible',' · Access unavailable');}
async function auth(){const u=user,rev=revision,s=session;if(!u||firebaseAuth.currentUser!==u)throw Error('not_signed_in');const t=await u.getIdTokenResult();if(u!==user||firebaseAuth.currentUser!==u||rev!==revision||s!==session||t.claims.email_verified!==true)throw Error('account_changed');return {token:t.token,...(s&&Date.now()<sessionExpiry?{adminSession:s}:{}),rev};}
async function api(path,body={}){const a=await auth(),headers={'Authorization':'Bearer '+a.token,'Content-Type':'application/json'};if(a.adminSession)headers['X-Admin-Session']=a.adminSession;const r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout((path==='/personal/library/ask'||path.startsWith('/personal/station/'))?30000:8000)});if(a.rev!==revision)throw Error('account_changed');const result=await r.json();if(a.rev!==revision)throw Error('account_changed');return {ok:r.ok,result};}
async function update(){const rev=revision;if(!user){render({state:'signed_out'});return;}try{const r=await api('/access/status');if(rev===revision)render(r.result.state?r.result:{state:'unavailable'});}catch{if(rev===revision)render({state:'unavailable'});}}
onIdTokenChanged(firebaseAuth,async u=>{if(u!==user){const prior=user;revision++;release();user=u;if(prior){location.reload();return;}}await update();},()=>{revision++;release();user=null;render({state:'signed_out'});});
function action(el,fn){el.onclick=async()=>{if(busy)return;busy=true;try{await fn();}catch{status.textContent=tr(' · Accès refusé ou indisponible',' · Access refused or unavailable');}finally{busy=false;}};}
action(historyButton,async()=>{
 const rev=revision;const info=await api('/personal/account');const history=await api('/personal/history');
 if(rev!==revision||!['admin','visitor'].includes(state))return;
 if(!info.ok||!history.ok){historyStatus.textContent=tr('Historique indisponible','History unavailable');return;}
 const data=info.result, h=history.result;historyList.replaceChildren();
 const date=h.nextExpiry?new Date(h.nextExpiry).toLocaleString():tr('Aucun effacement prévu','No upcoming deletion');
 historyStatus.textContent=tr('Mémoire : ','Storage: ')+data.used.notes+'/'+data.cap.notes+tr(' notes · ',' notes · ')+data.used.bytes+'/'+data.cap.bytes+tr(' octets · Prochaine expiration : ',' bytes · Next expiry: ')+date;
 if(!h.history.length)textRow(historyList,tr('Aucune discussion enregistrée.','No saved discussions.'));
 for(const note of h.history){textRow(historyList,new Date(note.created).toLocaleString()+(note.expires?tr(' · Effacement : ',' · Deletes: ')+new Date(note.expires).toLocaleString():''));textRow(historyList,tr('Question : ','Question: ')+note.question);textRow(historyList,'Adam : '+note.answer);}
});
action(labButton,async()=>{
 if(state!=='admin')return; const rev=revision;const r=await api('/personal/lab');if(rev!==revision||state!=='admin')return;
 if(!r.ok){labContent.textContent=tr('Laboratoire fermé ou indisponible.','Laboratory closed or unavailable.');return;}
 labContent.textContent=tr('Bibliothèque : ','Library: ')+(r.result.library.length?r.result.library.map(x=>x.topic+' ('+x.count+')').join(', '):tr('aucun document raccordé','no connected documents'))+tr(' · Ouvre le poste de travail pour vérifier son état. Exécution et publication désactivées.',' · Open the workstation to check its status. Execution and publishing disabled.');
});
action(catalogueButton,async()=>{
 if(state!=='admin')return; const rev=revision;clearLibrary();const r=await api('/personal/library/catalog');if(rev!==revision||state!=='admin')return;
 if(!r.ok){courseText.textContent=tr('Bibliothèque indisponible.','Library unavailable.');return;}
 for(const item of r.result.entries){const option=document.createElement('option');option.value=item.id;option.textContent=item.topic+' — '+item.title;courseSelect.append(option);}
 courseSelect.hidden=courseButton.hidden=courseQuestion.hidden=askCourse.hidden=!r.result.entries.length;if(!r.result.entries.length)courseText.textContent=tr('Aucun document.','No document.');else courseSelect.value=r.result.entries[0].id;
});
action(courseButton,async()=>{
 if(state!=='admin'||!courseSelect.value)return;const rev=revision;courseText.textContent='';const r=await api('/personal/library/read',{id:courseSelect.value});if(rev!==revision||state!=='admin')return;
 if(!r.ok){courseText.textContent=tr('Document indisponible.','Document unavailable.');return;}
 const d=r.result.document,parts=[d.titre,d.contenu];for(const k of ['niveau','objectif','glossaire','exercice','corrige','test','licence','source','autre_source','source_complementaire'])if(typeof d[k]==='string')parts.push(k+' : '+d[k]);
 if(Array.isArray(d.phases))for(const phase of d.phases)parts.push(phase.phase+' : '+new Date(phase.heure_france).toLocaleString('fr-FR',{timeZone:'Europe/Paris'}));
 courseText.textContent=parts.filter(Boolean).join('\n\n');
});
action(askCourse,async()=>{
 if(state!=='admin'||!courseSelect.value||!courseQuestion.value.trim())return;
 const id=courseSelect.value,question=courseQuestion.value.trim(),rev=revision;
 if(!confirm(tr('Autoriser l’envoi de ce document sélectionné et de ta question à Gemini ou Groq pour cette réponse uniquement ?','Allow sending this selected document and your question to Gemini or Groq for this answer only?')))return;
 courseAnswer.textContent=tr('Adam consulte le document…','Adam is consulting the document…');
 try{const r=await api('/personal/library/ask',{id,question,externalConsent:true,language:window.adamLang?.()==='en'?'en':'fr'});if(rev!==revision||state!=='admin')return;if(!r.ok){courseAnswer.textContent=tr('Réponse indisponible ou quota atteint.','Answer unavailable or quota reached.');return;}courseAnswer.textContent='Adam : '+r.result.answer+'\n'+tr('Document consulté : ','Document consulted: ')+r.result.document.title+' · '+r.result.document.source;}catch{if(rev===revision&&state==='admin')courseAnswer.textContent=tr('Réponse indisponible.','Answer unavailable.');}
});
action(stationButton,async()=>{
 if(state!=='admin')return;
 if(closeStation){closeStation();closeStation=null;}
 const rev=revision;closeStation=mountStation(stationPanel,async(path,body)=>{if(rev!==revision||state!=='admin')throw Error('access_denied');const r=await api(path,body);if(rev!==revision||state!=='admin')throw Error('access_denied');if(!r.ok)throw Error(typeof r.result?.error==='string'?r.result.error:'unavailable');return r.result;});
});
link.onclick=e=>{e.preventDefault();panel.scrollIntoView({block:'start'});};
signin.onclick=async()=>{if(user)return;try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await signInWithPopup(firebaseAuth,p);}catch{status.textContent=tr('Connexion indisponible','Sign-in unavailable');}};
action(renew,async()=>{const u=user;const r=await reauthenticateWithPopup(u,new GoogleAuthProvider());if(r.user.uid!==u.uid||firebaseAuth.currentUser!==u)throw Error('changed');await u.getIdToken(true);revision++;release();await update();});
action(unlock,async()=>{const value=key.value;key.value='';const r=await api('/identity/unlock',{key:value});if(!r.ok||r.result.recognized!==true||typeof r.result.session!=='string')throw Error('denied');session=r.result.session;sessionExpiry=r.result.expires;timer=setTimeout(()=>{revision++;release();void update()},Math.max(0,sessionExpiry-Date.now()));await update();});
action(enroll,async()=>{if(!confirm(tr('Activer ton espace utilisateur ?','Activate your account?')))return;const r=await api('/access/enroll');if(r.result.state)render(r.result);else await update();});
action(logout,async()=>{try{if(session)await api('/identity/logout');}finally{revision++;release();await signOut(firebaseAuth);user=null;render({state:'signed_out'});location.reload();}});
window.adamAccess=Object.freeze({credentials:async()=>{if(!['admin','visitor'].includes(state))throw Error(tr('Connecte-toi et ouvre ton espace Adam.','Sign in and activate your Adam account.'));const a=await auth();if(state==='admin'&&!a.adminSession)throw Error(tr('Vérifie ta clé personnelle.','Verify your personal key.'));return {token:a.token,adminSession:a.adminSession,externalConsent:state==='admin'&&consent.checked===true};},refresh:update,historySnapshot:()=>historyChoice.checked&&['admin','visitor'].includes(state)?revision:null,
saveHistory:async(snapshot,question,answer)=>{if(snapshot===null||snapshot!==revision||!historyChoice.checked||!['admin','visitor'].includes(state))return;try{const r=await api('/personal/history/save',{question,answer,consent:true});if(snapshot===revision)historyStatus.textContent=r.ok?tr('Conversation enregistrée.','Conversation saved.'):tr('Conversation non enregistrée : limite ou accès indisponible.','Conversation not saved: limit or access unavailable.');}catch{if(snapshot===revision)historyStatus.textContent=tr('Conversation non enregistrée.','Conversation not saved.');}}});
window.addEventListener('pagehide',()=>{revision++;release();});
