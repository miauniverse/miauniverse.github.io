'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),mic=by('visioMic'),R=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,epoch=0,muted=false,wantsMic=false,busy=false,visibilityPaused=false,visibilityResumeMic=false,resumeTimer=null,retryCount=0,speechTimer=null,parts=[],interim="",speaking=false,connection=null,connected=false,quietUntil=0,tone=null,toneUrl=null,tonePlayed=false,toneActive=false;
 const status=s=>{by('visioStatus').textContent=s};
 let lessonLock=null, requestingLock=false;
 const lessonVisible=()=>connected && dialog.open && !document.hidden && window.adamAccess?.isVerifiedAdmin?.()===true;
 async function syncLessonScreen(){
  if(!lessonVisible()){
   const old=lessonLock;lessonLock=null;
   if(old)await old.release().catch(()=>{});
   return;
  }
  if(requestingLock||lessonLock||!navigator.wakeLock)return;
  requestingLock=true;
  try{
   const lock=await navigator.wakeLock.request('screen');
   if(!lessonVisible()){await lock.release();return;}
   lessonLock=lock;
   lock.addEventListener('release',()=>{if(lessonLock===lock)lessonLock=null;},{once:true});
  }catch{}finally{requestingLock=false;}
 }
 document.addEventListener('visibilitychange',syncLessonScreen);
 window.addEventListener('focus',syncLessonScreen);
 const micState=()=>{void syncLessonScreen();mic.setAttribute('aria-pressed',String(wantsMic));mic.setAttribute('aria-label',wantsMic?'Couper le micro':'Activer le micro')};
 const unlock=()=>window.adamPCM?.unlock();
 // Private prototype: readiness is relay AND selected Pocket voice, not Llama inference.
 const stoppingRecognition=new Set(),GUARD=65;let stoppingDeadline=0,doubtful=false;
 const en=()=>window.adamLang?.()==='en';const local=(fr,english)=>en()?english:fr;
 // Owner-only opt-in. V2 detects acoustically distinct speech; no second ASR service.
 const bargeTrial=new URLSearchParams(location.search).get('barge')!=='0';
 const acousticReady=()=>!!(navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&R);
 let bargeRequested=false;
 function greetingBargeAllowed(){return !!(connection?.phase==='greeting'&&connection.bargeGreeting);}
 function bargeAllowed(){return bargeTrial&&window.adamAccess?.isVerifiedAdmin?.()===true&&acousticReady()&&(busy&&connected||greetingBargeAllowed())&&wantsMic&&!muted&&dialog.open&&!document.hidden;}
 const barge=bargeTrial&&window.createAdamAcousticBarge?.({allowed:bargeAllowed,reference:a=>window.adamPCM?.readBargeReference?.(a)||0,clearReference:()=>window.adamPCM?.clearBargeReference?.(),onState:mark=>{window.adamDiagnostic?.mark(mark);if(!bargeAllowed())return;if(mark==='barge_vad_capture_ready')status(local('Adam parle · interruption à l’écoute','Adam speaking · interruption listening'));else if(mark==='barge_vad_aec_unavailable')status(local('Interruption indisponible sur ce micro','Interruption unavailable on this microphone'));},onConfirmed:()=>{
  if(!bargeAllowed())return;
  if(greetingBargeAllowed()){const c=connection;stopBarge();window.adamPCM?.stop();quietUntil=Math.max(quietUntil,performance.now()+GUARD);window.adamDiagnostic?.mark('barge_greeting_stop');finishGreeting(c);return;}
  epoch++;busy=false;stopBarge();clearSpeech();window.dispatchEvent(new Event('adam-barge-in'));
  window.adamDiagnostic?.mark('barge_vad_stop');console.info('Adam interruption : parole distincte confirmée, réponse arrêtée');
  status(local('Je t’écoute…','I’m listening…'));schedule(0);
 },mediaDevices:navigator.mediaDevices});
 function stopBarge(){if(!bargeTrial)return;barge?.end?.();bargeRequested=false;}
 function tryBarge(){if(bargeRequested||stoppingRecognition.size||!bargeAllowed())return;bargeRequested=true;if(!barge?.start?.()){console.info('Adam interruption : VAD indisponible');status(local('Interruption indisponible sur ce navigateur','Interruption unavailable in this browser'));}}
 function setBargeReference(){if(bargeTrial&&busy)tryBarge();}

 const legacy=()=>document.documentElement.dataset.adamAvatar==='3d';
 // Original 440 Hz telephone ringback: 1.5 s tone, 3.5 s silence, loop until actually ready.
 function ringback(){const rate=8000,n=rate*5,bytes=new Uint8Array(44+n*2),view=new DataView(bytes.buffer);const tag=(i,t)=>{for(let j=0;j<t.length;j++)bytes[i+j]=t.charCodeAt(j)};tag(0,'RIFF');view.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,n*2,true);for(let i=0;i<rate*1.5;i++){const t=i/rate,fade=Math.min(1,t/.015,(1.5-t)/.03);view.setInt16(44+2*i,Math.round(32767*.24*fade*Math.sin(2*Math.PI*440*t)),true)}return new Blob([bytes],{type:'audio/wav'});}
 try{if(typeof window.Audio==='function'&&!legacy()){toneUrl=URL.createObjectURL(ringback());tone=new window.Audio();tone.src=toneUrl;tone.preload='auto';tone.playsInline=true;tone.loop=true;tone.volume=.85;tone.load();}}catch{tone=null;}
 function stopTone(){if(tone&&toneActive){toneActive=false;if(tonePlayed||!tone.paused)quietUntil=Math.max(quietUntil,performance.now()+GUARD);tonePlayed=false;tone.onplaying=null;tone.onerror=null;try{tone.pause();tone.currentTime=0}catch{}}}
 function playTone(c){if(!tone||muted||busy||stoppingRecognition.size||by('dictate')?.getAttribute('aria-pressed')==='true'||document.hidden||connection!==c||c.phase!=='probe')return;
  try{toneActive=true;tone.onplaying=()=>{if(connection===c&&c.phase==='probe')tonePlayed=true;else stopTone()};tone.onerror=()=>{if(connection===c)stopTone()};const played=tone.play();played?.then?.(()=>{if(connection!==c)return;if(c.phase==='probe'&&!tone.paused)tonePlayed=true;else stopTone()},()=>{if(connection===c)stopTone()});}catch{stopTone();}
 }
 function disposeProbe(c){clearTimeout(c.timer);c.timer=null;if(c.worker){try{c.worker.postMessage({type:'cancel'});c.worker.terminate()}catch{}c.worker=null;}try{c.fetchAbort?.abort()}catch{}c.fetchAbort=null;}
 function cancelConnection(){const c=connection;connection=null;if(c){disposeProbe(c);if(c.phase==='greeting'){stopBarge();window.adamPCM?.stop();}}stopTone();if(c)connected=false;}
 let retrySlow=false,removePrompt=null;
 function clearPrompt(){
  removePrompt?.();removePrompt=null;
 }
 dialog.addEventListener('close',()=>{retrySlow=false;clearPrompt()});
 window.addEventListener('adam-language-changed',clearPrompt);
 window.addEventListener('adam-account-cleared',clearPrompt);
 function failConnection(c,reason='',code=0){
  if(connection!==c)return;
  cancelConnection();connected=false;wantsMic=false;micState();
  if(c.language==='en'){status('Connection or voice greeting unavailable. Tap the microphone to retry.');return;}
  retrySlow=reason==='timeout'||reason==='network';
  const panel=by('secureAccountPanel');
  const key=panel?.querySelector('input[type=password]');
  if(reason==='login'&&key?.getClientRects().length)reason='key';
  if(panel&&(['login','key','account'].includes(reason)||code===401||code===403)){
   const action=document.createElement('button');
   action.type='button';action.className='border';
   action.textContent='Voir mon compte';
   action.onclick=()=>panel.scrollIntoView({block:'start'});
   by('callRecovery').replaceChildren(action);
   removePrompt=()=>action.remove();
   dialog.scrollIntoView({block:'center'});
  }
  const messages={
   login:'Connecte-toi puis ouvre ton espace Adam.',
   key:'Vérifie ta clé personnelle dans Mon compte.',
   account:'Compte indisponible. Vérifie la connexion dans Mon compte.',
   timeout:'Accueil trop lent. Touche le micro pour réessayer avec un délai plus long.',
   network:'Connexion au service vocal interrompue. Touche le micro pour réessayer.',
   invalid:'Accueil vocal incomplet. Touche le micro pour réessayer.',
   consent:'Micro en attente de ton choix.',
   worker:'Chargement du service vocal impossible. Touche le micro pour réessayer.'
  };
  if(code===401||code===403)status('Accès refusé ('+code+'). Vérifie ta connexion et ta clé dans Mon compte.');
  else if(code===429)status('Quota atteint. Vérifie ton compte.');
  else if(code)status('Accueil indisponible (HTTP '+code+'). Touche le micro pour réessayer.');
  else status(messages[reason]||'Connexion interrompue. Touche le micro pour réessayer.');
 }
 function requestConsent(c){
  failConnection(c,'consent');
  const box=by('callRecovery');
  const input=Array.from(document.querySelectorAll('#secureAccountPanel label')).find(el=>el.textContent.trim().startsWith('Autoriser Gemini / Groq pour les questions de cette session'))?.querySelector('input[type=checkbox]');
  if(!box||!input||input.disabled||input.closest('[hidden]')){
   status('Vérifie l’autorisation Gemini / Groq dans Mon compte puis touche le micro.');return;
  }
  const action=document.createElement('label');
  if(!input.id)input.id='adamExternalSessionConsent';
  action.htmlFor=input.id;
  action.textContent='Autoriser Gemini / Groq pour les questions de cette session et démarrer l’appel';
  action.tabIndex=0;
  action.setAttribute('role','button');
  action.style.cssText='display:block;cursor:pointer;background:#9be7da;color:#10242c;border-radius:8px;padding:7px;font-weight:600';
  action.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action.click()}};
  box.replaceChildren(action);
  let requested=false;
  action.onclick=()=>{requested=true;setTimeout(()=>{requested=false},0)};
  const resume=()=>{
   if(!requested||!input.checked||!dialog.open||!action.isConnected||document.hidden||en())return;
   clearPrompt();dialog.scrollIntoView({block:'center'});connectReady();
  };
  input.addEventListener('change',resume);
  removePrompt=()=>{input.removeEventListener('change',resume);action.remove()};
  dialog.scrollIntoView({block:'center'});
 }
 function finishGreeting(c){if(connection!==c||!dialog.open||document.hidden)return;stopBarge();const resume=c.bargeGreeting?wantsMic:true;connection=null;connected=true;wantsMic=resume;micState();status(resume?local('Appel ouvert. Activation du micro…','Call connected. Activating microphone…'):local('Appel ouvert. Micro coupé.','Call connected. Microphone off.'));if(resume)start();}
 async function playGreeting(c){
  if(connection!==c||!dialog.open||document.hidden)return;
  if(muted||!c.greeting){finishGreeting(c);return;}
  c.phase='greeting';c.bargeGreeting=bargeTrial&&window.adamAccess?.isVerifiedAdmin?.()===true&&acousticReady();if(c.bargeGreeting){wantsMic=true;micState();status(local('Adam vous accueille · préparation interruption…','Adam is greeting you · preparing interruption…'));tryBarge();}else status(local('Adam vous accueille…','Adam is greeting you…'));
  let played=false;try{played=await window.adamPCM?.play(false,c.greeting)}catch{}
  if(connection!==c||!dialog.open||document.hidden)return;
  if(!played&&!muted){finishGreeting(c);return;}
  // The actual PCM player has finished (or mute explicitly stopped it). Leave a short acoustic tail before ASR.
  c.phase='echo_guard';c.timer=setTimeout(()=>finishGreeting(c),200);
 }
 function tryReady(c){
  if(connection!==c||c.phase!=='probe'||!c.health||!c.greetingReady||stoppingRecognition.size||!dialog.open||document.hidden)return;
  if(busy||by('dictate')?.getAttribute('aria-pressed')==='true'){failConnection(c);return;}
  disposeProbe(c);stopTone();c.phase='guard';const delay=Math.max(0,Math.ceil(quietUntil-performance.now()));if(delay)c.timer=setTimeout(()=>playGreeting(c),delay);else void playGreeting(c);
 }
 // Full greeting is the existing static asset; the authenticated relay supplies
 // the short generic Pocket clip from a shared voice-language cache (no new LLM call).
 function greetingFile(bytes,name,maxBytes=400000){
  if(bytes.byteLength<44||bytes.byteLength>maxBytes)throw Error('greeting');const v=new DataView(bytes);const tag=(i,t)=>[...t].every((ch,j)=>v.getUint8(i+j)===ch.charCodeAt(0));if(!tag(0,'RIFF')||!tag(8,'WAVE')||!tag(12,'fmt ')||!tag(36,'data')||v.getUint32(4,true)!==bytes.byteLength-8||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==24000||v.getUint16(34,true)!==16||v.getUint32(40,true)!==bytes.byteLength-44||(bytes.byteLength-44)%2)throw Error('greeting');return {name,size:bytes.byteLength,arrayBuffer:async()=>bytes};
 }
 async function selectGreeting(c,kind,audio,marcIntro=false){
  if(connection!==c||c.phase!=='probe')return;
  let greeting=null;

  const privateIntro=marcIntro===true&&c.language==='fr'&&window.adamAccess?.isVerifiedAdmin?.()===true;
  if(!muted&&kind==='return')try{if(typeof audio==='string'&&audio.length<=(privateIntro?666668:533336)){const bytes=Uint8Array.from(atob(audio),ch=>ch.charCodeAt(0));greeting=greetingFile(bytes.buffer,'accueil-retour-'+c.language+'.wav',privateIntro?500000:400000);}}catch{}
  if(connection!==c||c.phase!=='probe'||c.greetingReady)return;
  c.greeting=greeting;c.greetingReady=true;tryReady(c);
 }
 async function connectReady(){
  if(!dialog.open||connection||document.hidden)return;connected=false;wantsMic=false;micState();
  if(busy||by('dictate')?.getAttribute('aria-pressed')==='true'){status(local('Une écoute ou réponse est déjà en cours. Touche le micro pour réessayer ensuite.','A recording or reply is already active. Tap the microphone to retry afterwards.'));return;}
  clearPrompt();status(local('Connexion en cours…','Connecting…'));unlock();
  const c=connection={worker:null,timer:null,phase:'probe',language:en()?'en':'fr',health:false,greeting:null,greetingReady:false,clips:{},fetchAbort:new AbortController()};
  playTone(c);

  let auth;
  try{auth=await window.adamAccess.credentials()}
  catch(e){
   failConnection(c,e?.message?.includes('clé personnelle')?'key':e?.message?.includes('Connecte-toi')?'login':'account');return;
  }
  if(connection!==c||c.phase!=='probe')return;
  if(c.language==='fr'&&auth.scope==='admin'&&auth.externalConsent!==true){
   requestConsent(c);return;
  }
  const retry=c.language==='fr'&&retrySlow;
  try{
   const w=c.worker=new Worker(new URL('connexion-ready-secure.js?v=20270102-fr-reprise-v2',location.href),{type:'module'});w.onmessage=({data})=>{if(connection!==c||c.phase!=='probe')return;if(data?.type==='connected'&&data.language===c.language&&['full','return','none'].includes(data.greeting)){retrySlow=false;c.health=true;void selectGreeting(c,data.greeting,data.greetingAudio,data.marcIntro===true)}else failConnection(c,data?.reason||'invalid',data?.status)};
   w.onerror=()=>failConnection(c,'worker');w.onmessageerror=()=>failConnection(c,'invalid');
   c.timer=setTimeout(()=>{if(connection===c&&c.phase==='probe'&&c.health){c.greeting=null;c.greetingReady=true;tryReady(c)}else failConnection(c,'timeout')},retry?9500:3500);
   w.postMessage({retry,type:'connect',language:c.language,auth,audible:!muted});}
  catch{failConnection(c,'worker');}
 }
 // Optional browser-provided audio-only processing for the verified English owner.
 // No recorder, no new destination: pass the processed microphone track to the same recognizer.
 let filteredUnavailable=false,pendingMic=null;
 // Chrome desktop: a requested microphone and an active capture are different states.
 const desktopChrome=()=>/\bChrome\/\d+/.test(navigator.userAgent||'')&&!/\b(?:Mobile|Android|Edg|OPR|SamsungBrowser|Electron)\b/.test(navigator.userAgent||'');
 let captureTimer=null,captureRetries=0;
 function clearCaptureTimer(){clearTimeout(captureTimer);captureTimer=null;}
 function setCaptureActive(active){if(desktopChrome())mic.dataset.audioActive=String(active);}
 function retryCapture(current,alreadyEnded=false){
  if(rec!==current||!dialog.open||!wantsMic||busy||document.hidden)return;
  // A stalled recognizer cannot prove a complete utterance; retain the draft, never submit it.
  if(parts.length||interim)askRepeat();
  if(alreadyEnded){rec=null;clearCaptureTimer();setCaptureActive(false);}
  if(captureRetries>=2){micOff();status(local('Micro non confirmé. Touche le micro pour reprendre.','Microphone not confirmed. Tap to resume.'));return;}
  captureRetries++;
  stopRecognition();
  status(local('Micro non confirmé. Nouvelle tentative d’écoute…','Microphone not confirmed. Retrying…'));
  schedule(400);
 }
 function armCaptureTimer(current,delay){
  clearCaptureTimer();
  captureTimer=setTimeout(()=>{captureTimer=null;retryCapture(current);},delay);
 }
 const filteredInputs=new WeakMap();
 function releaseInput(current){
  const stream=filteredInputs.get(current);
  if(stream){filteredInputs.delete(current);for(const track of stream.getTracks())try{track.stop()}catch{}}
 }
 function filteredCaptureSupported(){
  if(!verifiedEnglish()||filteredUnavailable||!navigator.mediaDevices?.getUserMedia||new URLSearchParams(location.search).get('noise')!=='1')return false;
  const brands=navigator.userAgentData?.brands||[];
  const chrome=brands.find(x=>x.brand==='Google Chrome');
  if(chrome)return Number(chrome.version)>=135;
  const ua=navigator.userAgent||'';
  const major=Number(ua.match(/\bChrome\/(\d+)/)?.[1]||0);
  return major>=135&&!/\b(?:Edg|OPR|SamsungBrowser|Electron)\//.test(ua);
 }
 async function startRecognition(current){
  if(!filteredCaptureSupported()){current.start();return;}
  pendingMic=current;status('Opening microphone with noise reduction…');
  let stream=null;
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
   // A delayed permission response must never reopen a closed, muted or changed call.
   if(rec!==current||pendingMic!==current||!dialog.open||!wantsMic||busy||document.hidden){
    for(const track of stream.getTracks())try{track.stop()}catch{};return;
   }
   pendingMic=null;
   const track=stream.getAudioTracks()[0],settings=track?.getSettings?.()||{};
   if(!track||track.readyState!=='live'||!(settings.echoCancellation===true||settings.noiseSuppression===true)){
    for(const t of stream.getTracks())try{t.stop()}catch{};filteredUnavailable=true;current.start();return;
   }
   filteredInputs.set(current,stream);
   try{current.start(track);window.adamDiagnostic?.mark('asr_filtered_track');}catch{
    releaseInput(current);filteredUnavailable=true;current.start();
   }
  }catch(e){
   if(stream)for(const track of stream.getTracks())try{track.stop()}catch{};
   if(rec!==current||!dialog.open||!wantsMic||busy||document.hidden)return;
   pendingMic=null;
   if(e?.name==='NotAllowedError'||e?.name==='SecurityError'){micOff();status('Microphone permission denied.');return;}
   filteredUnavailable=true;
   try{current.start()}catch{micOff();status('Unable to start the microphone.');}
  }
 }
 function stopRecognition(){clearCaptureTimer();setCaptureActive(false);clearTimeout(resumeTimer);resumeTimer=null;const old=rec;rec=null;if(old){if(pendingMic===old){pendingMic=null;releaseInput(old);return;}releaseInput(old);stoppingRecognition.add(old);stoppingDeadline=performance.now()+2500;const ended=old.onend;old.onend=(...args)=>{try{ended?.apply(old,args)}finally{stoppingRecognition.delete(old);if(bargeTrial)tryBarge();const c=connection;if(c?.phase==='probe'){if(!toneActive)playTone(c);tryReady(c)}}};try{old.abort()}catch{stoppingRecognition.delete(old)}}}
 let englishHintsUnavailable=false,frenchHintsUnavailable=false,callTurns=0;
 const verifiedEnglish=()=>window.adamLang?.()==='en'&&window.adamAccess?.isVerifiedAdmin?.()===true;
 // Only a new call with output-format modifiers and no subject: do not infer a past topic.
 function incompleteEnglishOpening(raw){
  const n=String(raw||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  if(!n||!/(?:all the way|to the end|then stop|and stop|without asking|do not stop|don t stop)/.test(n))return false;
  const remainder=n.replace(/\b(?:in english|english|all the way to the end|all the way|to the end|until the end|then stop|and stop|stop|without asking (?:a )?question|without questions|then|and|please|do not stop|don t stop)\b/g,' ').replace(/\s+/g,' ').trim();
  return remainder.length===0;
 }

 function configureFrenchHints(current){if(frenchHintsUnavailable||current.lang!=='fr-FR'||current.processLocally!==true||!('phrases' in current)||typeof window.SpeechRecognitionPhrase!=='function')return false;try{current.phrases=[['Adam',3],['Bonjour Adam',2],['Salut Adam',2],['Bonsoir Adam',2],['Merci Adam',2]].map(([term,boost])=>new window.SpeechRecognitionPhrase(term,boost));return true;}catch{frenchHintsUnavailable=true;return false;}}
 // Correct only an actual, equally plausible ASR alternative in a direct address to Adam.
 function chooseFrenchAddress(item,original){const normalize=t=>String(t||'').normalize('NFC').toLocaleLowerCase('fr-FR').replace(/[^\p{L}\p{N}]+/gu,' ').trim();const m=normalize(original).match(/^(bonjour|salut|bonsoir|merci|écoute) madame(?: (.+))?$/u);const suffix=m?.[2]||'';if(!m||!['','comment tu vas','comment vas tu','tu vas bien','ça va','comment ça va','est ce que tu vas bien','peux tu m aider','peux tu répondre','réponds moi','dis moi'].includes(suffix))return original;const top=item[0]?.confidence;if(!Number.isFinite(top)||top<.65||top>1)return original;const expected=m[1]+' adam'+(suffix?' '+suffix:'');for(let i=1;i<Math.min(item.length||0,3);i++){const alt=item[i],score=alt?.confidence;if(normalize(alt?.transcript)===expected&&Number.isFinite(score)&&score>=.65&&score<=1&&Math.abs(top-score)<=.02+Number.EPSILON)return String(alt.transcript).trim();}return original;}
 function configureEnglishHints(current){
  if(englishHintsUnavailable||current.lang!=='en-US'||!('phrases' in current)||typeof window.SpeechRecognitionPhrase!=='function')return false;
  const vocabulary=['Git','GitHub','merge conflict','repository','commit','branch','version control','pull request','Python','JavaScript','TypeScript','Cloudflare','Firebase','Twilio','API','HTTP','database','webhook','function','variable'];
  const precise=new Set(),acronyms=new Set();
  if(verifiedEnglish()){
   vocabulary.push('programming','software development','application development','programming language','HTML','CSS','SQL','debugging','deployment','source code','library','lesson','technical reference','gardening','HTTPS','JSON','SQLite','PostgreSQL','MySQL','MongoDB','NoSQL','framework','React','Django','Flask','Node.js','Express','Kotlin','Android Studio','type narrowing');
   vocabulary.push('asynchronous programming','discriminated union','idempotency','pagination','atomic transaction','dependency injection','observability','rollback','GitHub Pages','Cloudflare Workers','DNS records','TLS certificate','cPanel','o2switch','continuous integration','staging environment','virtual private server','VPS','virtual environment','Python package','Hugging Face','Linux Bash','API endpoint','JSON object','data structure','compiler','refactoring','unit test');
   for(const term of ['webhook','web hook','REST API','API key','primary key','foreign key','rate limit','vector database','retrieval augmented generation','RAG','embedding','merge conflict','pull request','SQL query','HTTP status']){if(!vocabulary.includes(term))vocabulary.push(term);precise.add(term);}
   for(const term of ['API','API key','A P I','A P I key','A.P.I. key','REST API','application programming interface','RAG','R A G','SQL','S Q L','HTTP','H T T P']){if(!vocabulary.includes(term))vocabulary.push(term);acronyms.add(term);}
  }
  // Native contextual bias only; never replace the transcript with a preset answer or homophone.
  try{current.phrases=vocabulary.map(term=>new window.SpeechRecognitionPhrase(term,acronyms.has(term)?3.8:precise.has(term)?2.8:1.5));return true;}catch{return false;}
 }
 const END_SILENCE=1200,MAX_INPUT=600;
 // Confirmed end of speech (onspeechend), reset at each recognition start and whenever speech resumes.
 let speechEndAt=0;
 function clearSpeech(){clearTimeout(speechTimer);speechTimer=null;parts=[];interim="";speaking=false;doubtful=false;speechEndAt=0;}
 function askRepeat(){const heard=[...parts,interim].join(' ').replace(/\s+/g,' ').trim();clearSpeech();if(heard.length&&heard.length<=MAX_INPUT)by('visioDraft').value=heard;status(local('Peux-tu répéter ta question ?','Could you repeat your question?'));}
 function armSpeech(delay=END_SILENCE){clearTimeout(speechTimer);speechTimer=null;if(!parts.length&&!interim)return;speechTimer=setTimeout(()=>{speechTimer=null;if(!dialog.open||!wantsMic||busy)return;if(speaking){armSpeech();return;}if(interim||doubtful){askRepeat();return;}const phrase=parts.join(' ').replace(/\s+/g,' ').trim();if(verifiedEnglish()&&callTurns===0&&incompleteEnglishOpening(phrase)){window.adamDiagnostic?.mark('asr_incomplete_opening');askRepeat();return;}clearSpeech();if(!phrase)return;if(phrase.length>MAX_INPUT){status('Phrase trop longue : formule une question plus courte.');return;}stopRecognition();by('visioDraft').value=phrase;by('visioSend').click();},delay);}
 function micOff(){stopBarge();wantsMic=false;retryCount=0;captureRetries=0;clearSpeech();stopRecognition();micState()}
 function schedule(delay=400){clearTimeout(resumeTimer);resumeTimer=null;if(wantsMic&&!busy&&dialog.open&&!document.hidden)resumeTimer=setTimeout(()=>{resumeTimer=null;start()},delay)}
 function start(){if(!busy&&bargeTrial)stopBarge();if(!dialog.open||!wantsMic||busy||rec||connection||!connected||document.hidden)return;if(stoppingRecognition.size){if(performance.now()<stoppingDeadline){status(local('Reprise de l’écoute…','Resuming microphone…'));schedule(100);return;}for(const old of stoppingRecognition)try{old.abort()}catch{}micOff();status(local('Reprise du micro indisponible : raccroche et recharge la page.','Microphone restart unavailable: hang up and reload the page.'));return;}const remaining=quietUntil-performance.now();if(remaining>0){schedule(Math.ceil(remaining));return;}if(!R){micOff();status('Reconnaissance vocale indisponible sur ce navigateur.');return}try{const current=rec=new R();speechEndAt=0;current.lang=(window.adamLang&&window.adamLang()==='en')?'en-US':'fr-FR';current.continuous=true;current.interimResults=true;current.maxAlternatives=3;const hintsEnabled=current.lang==='fr-FR'?configureFrenchHints(current):configureEnglishHints(current);const seen=new Set();const confirmCapture=desktopChrome(),waitForAudio=confirmCapture||(verifiedEnglish()&&'onaudiostart' in current);let audioReady=false,hadAudio=false;
 const listeningReady=()=>{if(rec===current&&wantsMic&&!busy&&!document.hidden){audioReady=true;hadAudio=true;if(confirmCapture){clearCaptureTimer();setCaptureActive(true);}window.adamDiagnostic?.mark('asr_listen');status(filteredInputs.has(current)?'I’m listening… (filtered input)':local('Je t’écoute…','I’m listening…'));}};
 if(waitForAudio)current.onaudiostart=listeningReady;
 if(confirmCapture){
  setCaptureActive(false);
  status(local('Ouverture du microphone…','Opening microphone…'));
  current.onaudioend=()=>{
   if(rec!==current)return;
   audioReady=false;setCaptureActive(false);
   if(wantsMic&&!busy&&!document.hidden){
    status(local('Micro interrompu. Finalisation de la reconnaissance…','Microphone interrupted. Finishing recognition…'));
    // Keep late final results and the normal onend path intact; recover only if onend never arrives.
    armCaptureTimer(current,2500);
   }
  };
 }
 current.onstart=()=>{if(rec===current){if(!waitForAudio)listeningReady();else if(!audioReady)status(local('Ouverture du microphone…','Opening microphone…'));}};current.onspeechstart=()=>{if(rec===current&&wantsMic&&!busy){window.adamDiagnostic?.mark('speech_start');speaking=true;speechEndAt=0;clearTimeout(speechTimer);speechTimer=null;}};current.onspeechend=()=>{if(rec===current){window.adamDiagnostic?.mark('speech_end');speaking=false;speechEndAt=performance.now();armSpeech();}};current.onresult=e=>{if(rec!==current||!wantsMic||busy)return;retryCount=0;captureRetries=0;let partial=[];for(let i=0;i<e.results.length;i++){const item=e.results[i],rawPhrase=String(item[0]?.transcript||'').trim(),phrase=item.isFinal&&current.lang==='fr-FR'&&window.adamAccess?.isVerifiedAdmin?.()===true?chooseFrenchAddress(item,rawPhrase):rawPhrase;if(!phrase)continue;if(item.isFinal){if(!seen.has(i)){if(!seen.size)window.adamDiagnostic?.mark('asr_first_final');window.adamDiagnostic?.mark('asr_final');seen.add(i);parts.push(phrase);const confidence=item[0]?.confidence;if(Number.isFinite(confidence)&&confidence>0&&confidence<0.5)doubtful=true;const normalize=t=>String(t||'').normalize('NFC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();const best=normalize(phrase);for(let a=1;a<Math.min(item.length||0,3);a++){const alternative=item[a],score=alternative?.confidence,text=normalize(alternative?.transcript);if(text&&text!==best&&Number.isFinite(confidence)&&Number.isFinite(score)&&confidence>0&&confidence<0.65&&score>0&&Math.abs(confidence-score)<=0.08){doubtful=true;break;}}}}else partial.push(phrase);}if(partial.length)speechEndAt=0;interim=partial.join(' ');if(!interim)speaking=false;if(!confirmCapture||audioReady)status(filteredInputs.has(current)?'I’m listening… (filtered input)':local('Je t’écoute…','I’m listening…'));armSpeech()};current.onerror=e=>{if(rec!==current)return;if(hintsEnabled&&e.error==='phrases-not-supported'){if(current.lang==='fr-FR'){frenchHintsUnavailable=true;clearSpeech();window.adamDiagnostic?.mark('asr_fr_hints_unavailable');}else englishHintsUnavailable=true;stopRecognition();status(local('Reprise de l’écoute…','Resuming microphone…'));schedule(400);return;}if(filteredInputs.has(current)&&['audio-capture','network','language-not-supported'].includes(e.error)){filteredUnavailable=true;stopRecognition();status('Resuming standard microphone recognition…');schedule(400);return;}if(e.error==='no-speech'){if(confirmCapture&&!hadAudio){retryCapture(current);return;}if(confirmCapture)captureRetries=0;stopRecognition();status(confirmCapture?local('Reprise de l’écoute…','Resuming microphone…'):'Je reste à l’écoute…');schedule(650);return}if((e.error==='network'||e.error==='aborted')&&retryCount++<2){stopRecognition();status('Micro : reprise de l’écoute…');schedule(900*retryCount);return}micOff();const errs={'not-allowed':'Micro refusé : vérifie l’autorisation.','audio-capture':'Aucun microphone utilisable.','network':'Reconnaissance vocale du navigateur indisponible.','no-speech':'Aucune parole détectée : touche le micro pour reprendre.'};status(errs[e.error]||'Micro interrompu : touche le micro pour reprendre.')};current.onend=()=>{releaseInput(current);if(rec!==current)return;clearCaptureTimer();setCaptureActive(false);audioReady=false;window.adamDiagnostic?.mark('asr_end');if(confirmCapture&&!hadAudio&&wantsMic&&!busy&&!document.hidden){retryCapture(current,true);return;}if(confirmCapture&&hadAudio)captureRetries=0;rec=null;speaking=false;if(interim||doubtful)askRepeat();else if(parts.length){if(speechEndAt)armSpeech(Math.max(0,END_SILENCE-(performance.now()-speechEndAt)));else if(!speechTimer)armSpeech();}if(wantsMic&&!busy){status(confirmCapture?local('Reprise de l’écoute…','Resuming microphone…'):'Je reste à l’écoute…');schedule(parts.length?100:400)}};void startRecognition(current).then(()=>{if(confirmCapture&&rec===current&&!audioReady&&captureTimer===null)armCaptureTimer(current,8000);}).catch(()=>{if(rec===current){micOff();status('Impossible de démarrer le micro.')}})}catch{micOff();status('Impossible de démarrer le micro.')}}
 mic.onclick=()=>{if(!dialog.open||document.hidden)return;if(connection){if(greetingBargeAllowed()){wantsMic=!wantsMic;micState();if(wantsMic)tryBarge();else stopBarge();status(wantsMic?local('Adam vous accueille · préparation interruption…','Adam is greeting you · preparing interruption…'):local('Adam vous accueille · micro coupé','Adam is greeting you · microphone off'));}return;}if(visibilityPaused){if(window.adamAccess?.isVerifiedAdmin?.()!==true){status(local('Vérification du compte en cours…','Checking account…'));return;}visibilityPaused=false;visibilityResumeMic=false;connected=true;wantsMic=true;retryCount=0;micState();unlock();status(local('Reprise de l’écoute…','Resuming microphone…'));start();return;}if(!connected&&!legacy()){connectReady();return;}unlock();if(wantsMic){micOff();status('Micro coupé.');return;}wantsMic=true;retryCount=0;micState();if(!busy)start();else tryBarge()};
 for(const id of ['replayPiper','replayAccueil'])by(id).onclick=async()=>{if(dialog.open&&muted)return;cancelConnection();unlock();stopRecognition();busy=true;const native=window.adamJouerNatif;const ok=native?await native():await window.adamJouerPCM?.();by('replayAccueil').dataset.needed=String(!ok);status(!ok?'Son non confirmé : réessaie la lecture.':by(id).dataset.partialAudio==='true'?local('Extrait reçu : audio incomplet.','Received excerpt: incomplete audio.'):'Réponse terminée.');busy=false;if(wantsMic)schedule(400);};
 by('callSound').onclick=()=>{unlock();muted=!muted;by('callSound').setAttribute('aria-pressed',String(muted));by('callSound').setAttribute('aria-label',muted?'Rétablir le son':'Couper le son');if(muted){stopBarge();window.adamDiagnostic?.mark('user_stop');stopTone();window.adamPCM?.stop()}else if(connection?.phase==='probe')playTone(connection)};
 const keepResponseOnHidden=()=>window.adamAccess?.isVerifiedAdmin?.()===true&&dialog.open&&connected&&busy;
 const halt=()=>{visibilityPaused=false;visibilityResumeMic=false;cancelConnection();connected=false;micOff();busy=false;window.adamPCM?.stop();};
 by('callEnd').onclick=()=>{if(dialog.open){epoch++;halt();window.adamDialogue?.stop();dialog.close();}};
 dialog.addEventListener('close',()=>{epoch++;halt();window.adamDialogue?.stop();muted=false;by('callSound').setAttribute('aria-pressed','false');by('callSound').setAttribute('aria-label','Couper le son')});
 window.adamCall={setBargeReference,pauseForDictation:()=>{if(connection){cancelConnection();status(local('Connexion annulée pour la dictée.','Connection cancelled for dictation.'));}if(dialog.open&&wantsMic){micOff();status('Micro visio en pause pour la dictée.')}},begin:()=>{visibilityPaused=false;visibilityResumeMic=false;callTurns=0;cancelConnection();connected=legacy();window.adamDiagnostic?.mark('visio_open');epoch++;muted=false;wantsMic=legacy();retryCount=0;micState();by('callSound').setAttribute('aria-pressed','false');by('callSound').setAttribute('aria-label','Couper le son');if(legacy()){unlock();status('Appel ouvert. Activation du micro…');start()}else connectReady()},active:()=>dialog.open,keepResponseOnHidden,ticket:()=>({active:dialog.open,epoch}),current:t=>!!t&&t.epoch===epoch&&dialog.open,allowAudio:t=>!muted&&(!t?.active||(dialog.open&&t.epoch===epoch)),beforeSend:()=>{stopBarge();if(dialog.open)callTurns++;cancelConnection();unlock();busy=true;clearSpeech();stopRecognition();if(bargeTrial)tryBarge();},afterSend:t=>{if(t?.active&&t.epoch!==epoch)return;stopBarge();busy=false;if(t?.active&&t.epoch===epoch&&dialog.open){if(document.hidden&&visibilityPaused){status(local('Réponse terminée. Micro en pause jusqu’au retour.','Reply finished. Microphone paused until return.'));}else if(wantsMic){status(local('Réponse terminée. Reprise de l’écoute…','Reply finished. Resuming microphone…'));schedule(350)}else status(local('Réponse terminée. Micro coupé. Touche le micro pour reprendre.','Reply finished. Microphone off. Tap to resume.'))}}};
 window.addEventListener('adam-language-changed',()=>{stopBarge();visibilityPaused=false;visibilityResumeMic=false;const pending=!!connection;cancelConnection();epoch++;clearSpeech();stopRecognition();busy=false;if(pending&&dialog.open){wantsMic=false;micState();status(local('Langue modifiée. Touche le micro pour reconnecter.','Language changed. Tap the microphone to reconnect.'));}else if(wantsMic&&dialog.open)schedule(350);});
 window.addEventListener('pagehide',event=>{const keep=event.persisted&&dialog.open&&(visibilityPaused||window.adamAccess?.isVerifiedAdmin?.()===true&&connected),resume=keep&&(wantsMic||visibilityResumeMic);epoch++;halt();if(keep){visibilityPaused=true;visibilityResumeMic=resume;}if(!event.persisted&&toneUrl){URL.revokeObjectURL(toneUrl);toneUrl=null;}});document.addEventListener('visibilitychange',()=>{const owner=window.adamAccess?.isVerifiedAdmin?.()===true;if(document.hidden){stopBarge();const canResume=owner&&dialog.open&&(connected||visibilityPaused),resumeMic=canResume&&(wantsMic||visibilityResumeMic);if(canResume&&keepResponseOnHidden()){visibilityPaused=true;visibilityResumeMic=resumeMic;wantsMic=false;clearSpeech();stopRecognition();micState();status(local('Réponse en cours. Micro en pause.','Reply in progress. Microphone paused.'));return;}epoch++;halt();visibilityPaused=canResume;visibilityResumeMic=resumeMic;if(owner&&dialog.open)status(canResume?local('Micro en pause pendant le changement de fenêtre.','Microphone paused while switching windows.'):local('Appel interrompu : touche le micro pour reconnecter.','Call interrupted: tap to reconnect.'));return;}resumeVisible();});
 function resumeVisible(){if(document.hidden||!visibilityPaused||!dialog.open||window.adamAccess?.isVerifiedAdmin?.()!==true)return;const resume=visibilityResumeMic;visibilityPaused=false;visibilityResumeMic=false;connected=true;wantsMic=resume;retryCount=0;captureRetries=0;micState();if(busy){status(local('Adam répond…','Adam is replying…'));return;}if(resume){status(local('Reprise de l’écoute…','Resuming microphone…'));schedule(350);}else status(local('Micro coupé. Touche le micro pour reprendre.','Microphone off. Tap to resume.'));}
 window.addEventListener('adam-account-bfcache',()=>{if(dialog.open&&(connected||visibilityPaused)){visibilityResumeMic=wantsMic||visibilityResumeMic;visibilityPaused=true;}});window.addEventListener('adam-account-revalidated',resumeVisible);window.addEventListener('pageshow',event=>{if(event.persisted)resumeVisible();});window.addEventListener('adam-account-cleared',()=>{epoch++;halt();if(dialog.open)dialog.close();});
})();


// Explicit admin-only preparation; absent during normal visits and calls.
(()=>{
 if(new URLSearchParams(location.search).get('preparer-accueil')!=='1')return;
 const panel=document.createElement('section'),button=document.createElement('button'),status=document.createElement('p');panel.setAttribute('aria-label','Préparation des accueils vocaux');panel.style.cssText='position:fixed;bottom:1rem;left:1rem;right:1rem;z-index:2147483647;padding:1rem;color:#fff;background:#172333;border:1px solid #6f859c;border-radius:12px;max-width:560px;margin:0 auto';button.type='button';button.textContent='Préparer les deux accueils vocaux';status.textContent='Administrateur uniquement. Ferme Adam avant de préparer les voix.';panel.append(button,status);document.body.append(panel);
 let clips=[];
 button.addEventListener('click',async()=>{
  if(button.disabled)return;
  if(document.getElementById('portrait')?.open||window.adamCall?.active?.()){status.textContent='Raccroche avant cette préparation.';return;}
  if(!window.adamAccess?.isVerifiedAdmin?.()){status.textContent='Connecte-toi au compte administrateur et déverrouille ton espace.';return;}
  button.disabled=true;for(const x of clips){URL.revokeObjectURL(x.src);x.remove()}clips=[];
  try{const a=await window.adamAccess.credentials();if(a.scope!=='admin'||typeof a.token!=='string'||typeof a.adminSession!=='string')throw Error('Compte administrateur requis');
   for(const language of ['fr','en']){status.textContent=language==='fr'?'Préparation de Victor…':'Préparation de Bill…';const response=await fetch('https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/ready?language='+language,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+a.token,'X-Admin-Session':a.adminSession},body:JSON.stringify({action:'greeting-warm'}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('Préparation indisponible');const r=await response.json();if(!r.warmed||typeof r.greetingAudio!=='string'||r.greetingAudio.length>533336)throw Error('Audio incomplet');const b=Uint8Array.from(atob(r.greetingAudio),c=>c.charCodeAt(0));if(b.length<44||String.fromCharCode(...b.subarray(0,4))!=='RIFF'||String.fromCharCode(...b.subarray(8,12))!=='WAVE')throw Error('Audio invalide');const audio=document.createElement('audio');audio.controls=true;audio.setAttribute('aria-label',language==='fr'?'Victor : Ravi de vous revoir':'Bill : Glad to see you again');audio.src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));audio.style.display='block';clips.push(audio);panel.append(audio);}
   status.textContent='Les deux accueils sont prêts. Écoute Victor puis Bill pour vérifier leur prononciation.';
  }catch{status.textContent='Préparation incomplète. Réessaie seulement lorsque Adam est fermé.';}finally{button.disabled=false;}
 });
})();
