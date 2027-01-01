import {mountHistoryResume} from './history-resume-ui.mjs?v=20261229-history-relevance-v1';
import {mountOwnerInstructions} from './owner-instructions-ui.mjs?v=20261229-instructions-v1';
import {mountTraining} from './training-ui.mjs?v=20261229-fiches-appliquer-v1';
import {mountStation} from './station-prive-v3.js?v=1';
import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged,signOut,GoogleAuthProvider,reauthenticateWithPopup,signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const base='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev',link=document.getElementById('adamCompte');
const consentLabel=document.createElement('label'), consent=document.createElement('input');consent.type='checkbox';consent.checked=false;consentLabel.append(consent,document.createTextNode(' Autoriser Gemini / Groq pour les questions de cette session'));consentLabel.hidden=true;
const panel=document.getElementById('secureAccountPanel'), signin=document.createElement('button'), personal=document.createElement('section'), lab=document.createElement('section');signin.type='button';signin.textContent='Connexion Google / Login';personal.hidden=true;personal.hidden=true;lab.hidden=true;
const historyChoice=document.createElement('input'),historyLabel=document.createElement('label'),historyButton=document.createElement('button'),historyStatus=document.createElement('p'),historyList=document.createElement('div'),labButton=document.createElement('button'),labContent=document.createElement('p');
let historySaveRevision=null,historySaveMode=null,historySaveLoaded=false,historySaveLoading=false,historySaveConfirmed=false;const historySaveHelp=document.createElement('p');historySaveHelp.hidden=true;historySaveHelp.textContent='Ton choix de sauvegarde reste valable entre les sessions quand la sauvegarde durable est disponible. Reprise de mémoire et autorisation Gemini/Groq restent distinctes.';historyChoice.type='checkbox';historyChoice.checked=false;historyLabel.append(historyChoice,document.createTextNode(' Conserver mes conversations dans mon espace personnel'));historyButton.type=labButton.type='button';historyButton.textContent='Mon espace personnel / My history';labButton.textContent='Laboratoire privé / Private laboratory';personal.append(historyLabel,historySaveHelp,historyButton,historyStatus,historyList);const catalogueButton=document.createElement('button'),courseSelect=document.createElement('select'),courseButton=document.createElement('button'),courseText=document.createElement('pre');
catalogueButton.type=courseButton.type='button';catalogueButton.textContent='Ouvrir la bibliothèque';courseButton.textContent='Lire ce document';courseSelect.setAttribute('aria-label','Document de la bibliothèque');courseSelect.hidden=courseButton.hidden=true;courseText.style.whiteSpace='pre-wrap';courseText.style.overflowWrap='anywhere';const courseQuestion=document.createElement('input'),askCourse=document.createElement('button'),courseAnswer=document.createElement('p');
courseQuestion.type='text';courseQuestion.maxLength=600;courseQuestion.placeholder='Question sur ce document';courseQuestion.setAttribute('aria-label','Question sur le document');courseQuestion.autocomplete='off';askCourse.type='button';askCourse.textContent='Interroger Adam sur ce cours';courseQuestion.hidden=askCourse.hidden=true;
const stationButton=document.createElement('button'),stationPanel=document.createElement('div');stationButton.type='button';stationButton.textContent='Poste de travail et navigateur privés';let closeStation=null,trainingUI=null;const trainingButton=document.createElement('button'),trainingPanel=document.createElement('div');trainingButton.type='button';trainingButton.textContent='Formation privée : fiches texte';trainingButton.hidden=true;
const resumeButton=document.createElement('button'),resumePanel=document.createElement('div');let resumeUI=null;
resumeButton.type='button';resumeButton.textContent='Reprendre ma mémoire';resumeButton.hidden=true;personal.append(resumeButton,resumePanel);
function clearResume(){resumeUI?.destroy();resumeUI=null;resumePanel.replaceChildren();resumeButton.hidden=true;}
const instructionsButton=document.createElement('button'),instructionsPanel=document.createElement('div');let instructionsUI=null;
instructionsButton.type='button';instructionsButton.textContent='Instructions permanentes d’Adam';instructionsButton.hidden=true;personal.append(instructionsButton,instructionsPanel);
function clearInstructions(){instructionsUI?.destroy();instructionsUI=null;instructionsPanel.replaceChildren();instructionsButton.hidden=true;}
lab.append(labButton,labContent,catalogueButton,courseSelect,courseButton,courseText,courseQuestion,askCourse,courseAnswer,stationButton,stationPanel,trainingButton,trainingPanel);
function clearLibrary(){courseSelect.replaceChildren();courseSelect.hidden=courseButton.hidden=courseQuestion.hidden=askCourse.hidden=true;courseText.textContent='';courseQuestion.value='';courseAnswer.textContent='';}
function clearTraining(){if(trainingUI){trainingUI.destroy();trainingUI=null;}trainingPanel.replaceChildren();trainingButton.hidden=true;}
function clearPrivate(){clearResume();clearInstructions();clearTraining();if(closeStation){closeStation();closeStation=null;}stationPanel.replaceChildren();clearLibrary();historyChoice.checked=false;historyChoice.disabled=false;historySaveRevision=null;historySaveMode=null;historySaveLoaded=false;historySaveLoading=false;historySaveConfirmed=false;historySaveHelp.hidden=true;historyStatus.textContent='';historyList.replaceChildren();labContent.textContent='';}
function textRow(parent,text){const p=document.createElement('p');p.textContent=text;parent.append(p);}

const controls=document.createElement('div'), status=document.createElement('span'), logout=document.createElement('button'), enroll=document.createElement('button'), unlock=document.createElement('button'),key=document.createElement('input'),renew=document.createElement('button'),retryStatus=document.createElement('button');
for(const [el,text] of [[logout,'Déconnexion'],[enroll,'Activer mon espace'],[unlock,'Vérifier ma clé'],[renew,'Renouveler Google'],[retryStatus,'Réessayer la connexion']]){el.type='button';el.textContent=text;el.hidden=true;controls.append(el);}
key.type='password';key.autocomplete='off';key.maxLength=64;key.placeholder='Clé personnelle';key.setAttribute('aria-label','Clé personnelle');key.hidden=true;controls.insertBefore(key,unlock);controls.append(status,consentLabel,personal,lab);panel.append(signin,controls);
let user=null,revision=0,conversationScope=null,session=null,sessionExpiry=0,state='signed_out',timer=null,busy=false;
const manualSessionExpiry=Number.MAX_SAFE_INTEGER;let statusRequest=0,pendingStatus=null,retryTimer=null,nextStatusAt=0,retryCount=0;const STATUS_GAP=12000,MAX_STATUS_RETRIES=3;
const tr=(a,b)=>window.adamLang?.()==='en'?b:a;
function release(){identityRecheck=null;conversationScope=null;statusRequest++;pendingStatus=null;nextStatusAt=0;retryCount=0;if(retryTimer!==null)clearTimeout(retryTimer);retryTimer=null;retryStatus.hidden=true;personal.inert=lab.inert=false;clearPrivate();personal.hidden=true;lab.hidden=true;session=null;sessionExpiry=0;state='signed_out';key.value='';consent.checked=false;consentLabel.hidden=true;if(timer!==null)clearTimeout(timer);timer=null;window.adamDialogue?.stop();window.adamPCM?.stop();window.dispatchEvent(new Event('adam-account-cleared'));}
function render(r){if(retryTimer!==null)clearTimeout(retryTimer);retryTimer=null;retryCount=0;retryStatus.hidden=true;personal.inert=lab.inert=false;state=r.state;consentLabel.hidden=state!=='admin';personal.hidden=!['admin','visitor'].includes(state);lab.hidden=state!=='admin';if(personal.hidden)clearPrivate();if(lab.hidden){clearTraining();labContent.textContent='';clearLibrary();if(closeStation){closeStation();closeStation=null;}stationPanel.replaceChildren();}const ownerReady=state==='admin'&&!!session&&sessionExpiry>Date.now()&&!!user&&firebaseAuth.currentUser===user;historySaveHelp.hidden=!ownerReady;if(ownerReady||state==='visitor'){void loadSaveChoice();}trainingButton.hidden=!ownerReady;instructionsButton.hidden=!ownerReady;resumeButton.hidden=!ownerReady&&state!=='visitor';if(!ownerReady&&state!=='visitor')clearResume();if(!ownerReady){clearInstructions();clearTraining();}else{trainingUI?.refresh();}const logged=!!user;signin.hidden=logged;logout.hidden=!logged;enroll.hidden=state!=='enroll_required';renew.hidden=key.hidden=unlock.hidden=state!=='admin_lock_required';link.textContent=tr('Mon compte','My account');link.href='#secureAccountPanel';status.textContent=state==='admin'?tr('Inscrits Adam : ','Adam members: ')+r.registered+'/'+r.capacity:state==='visitor'?tr('Quota : ','Daily allowance: ')+r.used+'/'+r.quota+tr(' · restant ',' · remaining ')+r.remaining+tr(' · Renouvellement : ',' · Reset: ')+new Date(r.resetAt).toLocaleString():state==='admin_lock_required'?tr(' · Verrou personnel requis',' · Personal key required'):state==='full'?tr(' · Complet',' · Full'):state==='closed'?tr(' · Inscriptions fermées',' · Registration closed'):state==='enroll_required'?tr(' · Active ton espace',' · Activate your account'):state==='signed_out'?'':tr(' · Accès indisponible',' · Access unavailable');}
const temporaryMessage=()=>tr('Contrôle de connexion momentanément indisponible. Réessaie sans te reconnecter.','Connection check temporarily unavailable. Retry without signing in again.');
function temporaryError(){const e=Error(temporaryMessage());e.code='adam_identity_unavailable';return e;}
function markTemporary(fromStatus=false){
 if(!user)return;if(!fromStatus&&pendingStatus){statusRequest++;pendingStatus=null;}
 // Keep the opaque proof in RAM and the current visible context, but no sensitive action
 // can start until the server revalidates it. No model or action is retried automatically.
 state='unavailable';personal.inert=lab.inert=true;status.textContent=temporaryMessage();retryStatus.hidden=false;retryStatus.disabled=false;
 if(retryTimer!==null)return;
 retryCount++;const delay=Math.min(30000,2000*2**Math.min(retryCount-1,4));nextStatusAt=Math.max(nextStatusAt,Date.now()+delay);
 if(retryCount<=MAX_STATUS_RETRIES){const rev=revision,lock=session;retryTimer=setTimeout(()=>{retryTimer=null;if(rev===revision&&lock===session&&state==='unavailable'&&!document.hidden)void update();},Math.max(0,nextStatusAt-Date.now()));}
}
// A refused request is not enough to conclude that an existing admin proof was revoked.
 // Keep it only in RAM, block sensitive operations, refresh Firebase once and let the
 // authoritative access/status decision close the session. Never replay the failed action.
 let identityRecheck=null;
 function revalidateDenied(){
  if(!session||conversationScope!=='admin'||!user){revision++;release();void update({force:true});return;}
  if(identityRecheck)return;
  const rev=revision,lock=session,uid=user.uid,initial=user;
  markTemporary();
  const current=()=>rev===revision&&lock===session&&user?.uid===uid&&firebaseAuth.currentUser?.uid===uid;
  const task=(async()=>{try{await initial.getIdToken(true);}catch{}if(current())await update({force:true});})();
  identityRecheck=task;void task.finally(()=>{if(identityRecheck===task)identityRecheck=null;});
 }
function trueStatus(r){
 const wasUnavailable=state==='unavailable';
 if((conversationScope&&conversationScope!==r.state)||(session&&['admin_lock_required','registration_required','signed_out','closed'].includes(r.state))){revision++;release();}
 conversationScope=['admin','visitor'].includes(r.state)?r.state:null;render(r);if(wasUnavailable&&r.state==='admin'&&session)window.dispatchEvent(new Event('adam-account-revalidated'));
}
async function auth(){const u=user,rev=revision,s=session;if(!u||firebaseAuth.currentUser!==u)throw Error('not_signed_in');const t=await u.getIdTokenResult();if(u!==user||firebaseAuth.currentUser!==u||rev!==revision||s!==session||t.claims.email_verified!==true)throw Error('account_changed');return {token:t.token,...(s&&Date.now()<sessionExpiry?{adminSession:s}:{}),rev};}
async function api(path,body={},options={}){
 if(state==='unavailable'&&!['/access/status','/identity/logout'].includes(path))throw temporaryError();
 const startRevision=revision,startSession=session;let a,r,result;
 try{a=await auth();const headers={'Authorization':'Bearer '+a.token,'Content-Type':'application/json'};if(a.adminSession)headers['X-Admin-Session']=a.adminSession;
 r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.any([AbortSignal.timeout((path==='/personal/library/ask'||path.startsWith('/personal/station/'))?30000:8000),...(options.signal?[options.signal]:[])])});if(a.rev!==revision)throw Error('account_changed');result=await r.json();if(a.rev!==revision)throw Error('account_changed');
 }catch(e){if(path!=='/access/status'&&startRevision===revision&&startSession===session&&!options.signal?.aborted&&!['account_changed','not_signed_in'].includes(e?.message))markTemporary();throw e;}
 if(path!=='/access/status'&&r.status===503&&result?.error==='temporarily_unavailable')markTemporary();
 return {ok:r.ok,status:r.status,result};
}
async function update({force=false}={}){
 if(!user){render({state:'signed_out'});return;}
 const rev=revision,lock=session;
 if(pendingStatus?.rev===rev&&pendingStatus.lock===lock)return pendingStatus.promise;
 if(!force&&Date.now()<nextStatusAt)return;
 const request=++statusRequest;nextStatusAt=Date.now()+STATUS_GAP;
 const current=()=>rev===revision&&lock===session&&request===statusRequest;
 const entry={rev,lock,promise:null};pendingStatus=entry;
 entry.promise=(async()=>{try{const r=await api('/access/status');if(!current())return;const next=r.result?.state;if(!next||next==='unavailable'||r.status===503||(['admin','visitor'].includes(next)&&!r.ok))markTemporary(true);else if(['admin','visitor','admin_lock_required','registration_required','enroll_required','full','closed','signed_out'].includes(next)){trueStatus(r.result);}else markTemporary(true);}catch{if(current())markTemporary(true);}finally{if(pendingStatus===entry)pendingStatus=null;}})();
 return entry.promise;
}
onIdTokenChanged(firebaseAuth,async u=>{if(u!==user){const prior=user;
 // Firebase may replace the object on a token refresh. Same UID is not a new account;
 // recheck on server using the refreshed token; auth_time and revocation remain server-validated.
 if(prior&&u&&typeof u.uid==='string'&&u.uid===prior.uid){user=u;await update();return;}
 revision++;release();user=u;if(prior){location.reload();return;}await update({force:true});return;}await update();},()=>{revision++;release();user=null;render({state:'signed_out'});});
const historyAccountReady=()=>ownerSnapshot().doubleLock||state==='visitor'&&!!user&&firebaseAuth.currentUser===user;
async function loadSaveChoice(){
 if(!historyAccountReady())return;
 const rev=revision,lock=session;
 if(historySaveRevision===rev&&(historySaveLoaded||historySaveLoading))return;
 historySaveRevision=rev;historySaveMode=null;historySaveLoading=true;historyChoice.disabled=true;historySaveConfirmed=false;historyChoice.checked=false;
 try{const r=await api('/personal/history/resume',{kind:'get-save-choice'});if(rev!==revision||lock!==session||!historyAccountReady())return;
  if(state==='visitor'&&r.status===403){historySaveMode='session';historySaveLoaded=true;historyChoice.disabled=false;return;}
  if(!r.ok||typeof r.result?.saveEnabled!=='boolean')throw Error('choice_unavailable');historySaveMode='durable';
  historySaveLoaded=true;historySaveConfirmed=r.result.saveEnabled;historyChoice.checked=historySaveConfirmed;historyChoice.disabled=false;
 }catch{if(rev===revision&&lock===session){historySaveLoaded=false;historyChoice.disabled=true;historyStatus.textContent='Choix de sauvegarde durable momentanément indisponible : aucune nouvelle conversation enregistrée.';}}
 finally{if(rev===revision&&lock===session)historySaveLoading=false;}
}
historyChoice.onchange=async()=>{
 if(state==='visitor'&&historySaveMode==='session')return;
 if(!historyAccountReady()||!historySaveLoaded||historySaveLoading){historyChoice.checked=false;return;}
 const rev=revision,lock=session,wanted=historyChoice.checked;historyChoice.disabled=true;historySaveLoading=true;historySaveConfirmed=false;
 try{const r=await api('/personal/history/resume',{kind:'set-save-choice',enabled:wanted,confirm:true});if(rev!==revision||lock!==session||!historyAccountReady())return;
  if(!r.ok||r.result?.saveEnabled!==wanted)throw Error('choice_unavailable');
  historySaveConfirmed=wanted;historyChoice.checked=wanted;historyStatus.textContent=wanted?'Sauvegarde des conversations activée pour les prochaines sessions.':'Sauvegarde désactivée. Les conversations déjà sauvegardées restent privées.';
 }catch{if(rev===revision&&lock===session){historySaveConfirmed=false;historySaveLoaded=false;historyChoice.checked=false;historyStatus.textContent='Modification non confirmée. Aucune sauvegarde dans cette session tant que le choix n’est pas revérifié.';}}
 finally{if(rev===revision&&lock===session){historySaveLoading=false;historyChoice.disabled=!historySaveLoaded;}}
};
function action(el,fn){el.onclick=async()=>{if(busy)return;busy=true;try{await fn();}catch{status.textContent=state==='unavailable'?temporaryMessage():tr(' · Accès refusé ou indisponible',' · Access refused or unavailable');}finally{busy=false;}};}
retryStatus.onclick=()=>{if(state==='unavailable')void update();};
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
function updateCourseTools(){const isPrivate=String(courseSelect.value||'').startsWith('formation:');courseQuestion.hidden=askCourse.hidden=isPrivate||!courseSelect.value;courseQuestion.value='';courseAnswer.textContent='';}
courseSelect.onchange=()=>{courseText.textContent='';updateCourseTools();};
const libraryTools=['GitHub','Cloudflare','o2switch','OuiHeberg','Hugging Face','Firebase','Multi-plateformes'];
const libraryGroupOrder=['Agriculture · Jardinage ancien','Agriculture · Général',...libraryTools.map(t=>'Programmation · '+t),'Programmation · Général','Formation privée · Écoute et autres'];
function libraryGroup(item){
 const title=String(item.title||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 // Historical topic is authoritative; new unnamed themes are classified by title only.
 if(item.topic==='Jardinage ancien'||item.topic==='Agriculture')return item.topic==='Jardinage ancien'?'Agriculture · Jardinage ancien':'Agriculture · Général';
 if(libraryTools.includes(item.group))return 'Programmation · '+item.group;
 if(item.topic==='Programmation')return 'Programmation · Général';
 if(/\b(?:agriculture|agricole|agronomie|agronomique|jardinage|jardin|jardins|potager|potagers|horticulture|permaculture|tomate|tomates|semis|plante|plantes|recolte|recoltes|sol|compost|irrigation|cultures)\b/u.test(title))return /\b(?:ancien|ancienne|tradition|traditionnel|historique)\b/u.test(title)?'Agriculture · Jardinage ancien':'Agriculture · Général';
 if(/\b(?:programmation|programmer|programme|code|coder|javascript|typescript|python|html|css|sqlite|sql|api|developpement|logiciel|logiciels|algorithme|algorithmes|debug|debogage|application|applications|intelligence artificielle)\b/u.test(title))return 'Programmation · Général';
 return 'Formation privée · Écoute et autres';
}
action(catalogueButton,async()=>{
 if(state!=='admin')return; const rev=revision;clearLibrary();const r=await api('/personal/library/catalog');if(rev!==revision||state!=='admin')return;
 if(!r.ok){courseText.textContent=tr('Bibliothèque indisponible.','Library unavailable.');return;}
 const groups=new Map();
 for(const item of r.result.entries){if(!item||typeof item.id!=='string'||typeof item.title!=='string')continue;const group=libraryGroup(item);if(!groups.has(group))groups.set(group,[]);groups.get(group).push(item);}
 let firstId=null;for(const group of libraryGroupOrder.filter(group=>groups.has(group))){const holder=document.createElement('optgroup');holder.label=group;for(const item of groups.get(group)){const option=document.createElement('option');option.value=item.id;option.textContent=item.title;holder.append(option);firstId??=item.id;}courseSelect.append(holder);}
 courseSelect.hidden=courseButton.hidden=!firstId;if(!firstId){courseQuestion.hidden=askCourse.hidden=true;courseText.textContent=tr('Aucun document.','No document.');}else{courseSelect.value=firstId;updateCourseTools();}
 if(r.result.privateReferencesUnavailable)courseText.textContent=tr('Fiches privées momentanément indisponibles.','Private sheets temporarily unavailable.');
});
action(courseButton,async()=>{
 if(state!=='admin'||!courseSelect.value)return;const rev=revision;courseText.textContent='';const r=await api('/personal/library/read',{id:courseSelect.value});if(rev!==revision||state!=='admin')return;
 if(!r.ok){courseText.textContent=tr('Document indisponible.','Document unavailable.');return;}
 const d=r.result.document,parts=[d.titre,d.contenu];for(const k of ['niveau','objectif','glossaire','exercice','corrige','test','licence','source','autre_source','source_complementaire'])if(typeof d[k]==='string')parts.push(k+' : '+d[k]);
 if(Array.isArray(d.phases))for(const phase of d.phases)parts.push(phase.phase+' : '+new Date(phase.heure_france).toLocaleString('fr-FR',{timeZone:'Europe/Paris'}));
 courseText.textContent=parts.filter(Boolean).join('\n\n');
});
action(askCourse,async()=>{
 if(state!=='admin'||!courseSelect.value||String(courseSelect.value).startsWith('formation:')||!courseQuestion.value.trim())return;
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
function ownerSnapshot(){return {state,revision,expires:sessionExpiry,doubleLock:state==='admin'&&!!session&&sessionExpiry>Date.now()&&!!user&&firebaseAuth.currentUser===user};}
trainingButton.onclick=async(e)=>{if(!e.isTrusted||busy||trainingButton.hidden||!ownerSnapshot().doubleLock)return;busy=true;const rev=revision,lock=session;try{const check=await api('/access/status');if(rev!==revision||lock!==session||!ownerSnapshot().doubleLock||!check.ok||check.result.state!=='admin')return;if(trainingUI)trainingUI.destroy();let ready=false,referencesReady=false;try{const info=await api('/personal/training',{kind:'status'});ready=info.ok&&info.result.private===true&&info.result.documentReady===true;referencesReady=ready&&info.result.referencesReady===true;}catch{}if(rev!==revision||lock!==session||!ownerSnapshot().doubleLock)return;const send=async(body,{signal}={})=>{if(!['document','decide'].includes(body.kind)&&!(referencesReady&&['list-references','apply-reference','withdraw-reference'].includes(body.kind)))throw Error('Transfert interdit');if(rev!==revision||lock!==session||!ownerSnapshot().doubleLock)throw Error('Session terminée');const r=await api('/personal/training',body,{signal});if(rev!==revision||lock!==session||!ownerSnapshot().doubleLock||!r.ok)throw Error('Accès refusé ou indisponible');return r.result};trainingUI=mountTraining({root:trainingPanel,session:ownerSnapshot,transport:ready?send:null,decision:ready?send:null,listReferences:referencesReady?send:null,applyReference:referencesReady?send:null,withdrawReference:referencesReady?send:null,documentReady:()=>ready&&ownerSnapshot().doubleLock});trainingUI.refresh();}catch{status.textContent='Formation privée indisponible.';}finally{busy=false}};
link.onclick=e=>{e.preventDefault();panel.scrollIntoView({block:'start'});};
signin.onclick=async()=>{if(user)return;try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await signInWithPopup(firebaseAuth,p);}catch{status.textContent=tr('Connexion indisponible','Sign-in unavailable');}};
action(renew,async()=>{const u=user;const r=await reauthenticateWithPopup(u,new GoogleAuthProvider());if(r.user.uid!==u.uid||firebaseAuth.currentUser!==u)throw Error('changed');await u.getIdToken(true);revision++;release();await update({force:true});});
action(unlock,async()=>{const value=key.value;key.value='';const r=await api('/identity/unlock',{key:value,manualSession:true});if(!r.ok||r.result.recognized!==true||typeof r.result.session!=='string')throw Error('denied');const expires=r.result.expires,manual=r.result.sessionMode==='manual'&&expires===manualSessionExpiry,remaining=expires-Date.now();if(!Number.isSafeInteger(expires)||remaining<=0||(!manual&&remaining>2147483647))throw Error('denied');revision++;window.adamDialogue?.clearContext?.();session=r.result.session;sessionExpiry=expires;if(timer!==null)clearTimeout(timer);timer=null;if(!manual)timer=setTimeout(()=>{revision++;release();void update({force:true})},remaining);await update({force:true});});
action(enroll,async()=>{if(!confirm(tr('Activer ton espace utilisateur ?','Activate your account?')))return;const r=await api('/access/enroll');if(r.result.state)render(r.result);else await update();});
action(logout,async()=>{try{if(session)await api('/identity/logout');}finally{revision++;release();await signOut(firebaseAuth);user=null;render({state:'signed_out'});location.reload();}});
resumeButton.onclick=()=>{const permitted=()=>ownerSnapshot().doubleLock||state==='visitor'&&!!user&&firebaseAuth.currentUser===user;if(!permitted())return;const rev=revision,lock=session,scope=state;
 if(resumeUI){resumeUI.destroy();resumeUI=null;return;}
 const allowed=()=>rev===revision&&lock===session&&scope===state&&permitted();
 resumeUI=mountHistoryResume({root:resumePanel,allowed,visitor:scope==='visitor',request:async body=>{
  if(!allowed())throw Error('Session terminée');const r=await api('/personal/history/resume',body);if(!allowed())throw Error('Session terminée');return r;
 },revoked:erased=>{window.adamDialogue?.clearContext?.();historyList.replaceChildren();historyStatus.textContent='';if(erased&&historySaveMode==='durable'){historySaveConfirmed=false;historyChoice.checked=false;}}});
};
instructionsButton.onclick=()=>{if(!ownerSnapshot().doubleLock)return;const rev=revision,lock=session;
 if(instructionsUI){instructionsUI.destroy();instructionsUI=null;return;}
 const allowed=()=>rev===revision&&lock===session&&ownerSnapshot().doubleLock;
 instructionsUI=mountOwnerInstructions({root:instructionsPanel,allowed,request:async body=>{
  if(!allowed())throw Error('Session terminée');const r=await api('/personal/instructions',body);if(!allowed())throw Error('Session terminée');return r;
 }});
};
window.adamAccess=Object.freeze({credentials:async()=>{if(state==='unavailable')await update();if(state==='unavailable')throw temporaryError();if(!['admin','visitor'].includes(state))throw Error(tr('Connecte-toi et ouvre ton espace Adam.','Sign in and activate your Adam account.'));let a;try{a=await auth();}catch(e){if(!['account_changed','not_signed_in'].includes(e?.message)){markTemporary();throw temporaryError();}throw e;}if(state==='unavailable')throw temporaryError();if(state==='admin'&&!a.adminSession)throw Error(tr('Vérifie ta clé personnelle.','Verify your personal key.'));return {token:a.token,adminSession:a.adminSession,contextRevision:a.rev,scope:state,externalConsent:state==='admin'&&consent.checked===true};},isVerifiedAdmin:()=>ownerSnapshot().doubleLock,refresh:update,markIdentityUnavailable:markTemporary,markIdentityDenied:revalidateDenied,historySnapshot:()=>historyChoice.checked&&((state==='visitor'&&historySaveMode==='session')||historySaveMode==='durable'&&historySaveLoaded&&historySaveConfirmed)?revision:null,
saveHistory:async(snapshot,question,answer)=>{if(snapshot===null||snapshot!==revision||!historyChoice.checked||!['admin','visitor'].includes(state)||!(state==='visitor'&&historySaveMode==='session'||historySaveMode==='durable'&&historySaveLoaded&&historySaveConfirmed))return;try{const r=await api('/personal/history/save',{question,answer,consent:true,...(historySaveMode==='durable'?{durableConsent:true}:{})});if(snapshot===revision&&r.status===403&&state==='admin'){historySaveLoaded=false;historySaveConfirmed=false;historyChoice.checked=false;if(r.result?.error==='history_consent_required')void loadSaveChoice();else revalidateDenied();}if(snapshot===revision)historyStatus.textContent=r.ok?tr('Conversation enregistrée.','Conversation saved.'):tr('Conversation non enregistrée : limite ou accès indisponible.','Conversation not saved: limit or access unavailable.');}catch{if(snapshot===revision)historyStatus.textContent=tr('Conversation non enregistrée.','Conversation not saved.');}}});
consent.addEventListener('change',()=>window.adamDialogue?.clearContext?.());
let cachedAdminPage=false;
window.addEventListener('pagehide',event=>{
 if(event.persisted&&conversationScope==='admin'&&session&&user){cachedAdminPage=true;window.dispatchEvent(new Event('adam-account-bfcache'));markTemporary();window.adamDialogue?.stop();window.adamPCM?.stop();return;}
 cachedAdminPage=false;revision++;release();
});
window.addEventListener('pageshow',event=>{
 if(event.persisted&&cachedAdminPage){cachedAdminPage=false;revalidateDenied();}
});
