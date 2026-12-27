'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),mic=by('visioMic'),R=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,epoch=0,muted=false,wantsMic=false,busy=false,resumeTimer=null,retryCount=0,speechTimer=null,parts=[],interim="",speaking=false,cueContext=null,cue=null,cueQuietUntil=0,holdTimer=null,holdPending=false,firstQuestion=false;
 const status=s=>{by('visioStatus').textContent=s};
 const micState=()=>{mic.setAttribute('aria-pressed',String(wantsMic));mic.setAttribute('aria-label',wantsMic?'Couper le micro':'Activer le micro')};
 const unlock=()=>window.adamPCM?.unlock();
 // The cue has its own output context, unlocked by the explicit call click.
 // It never feeds the microphone; a hold pulse is allowed only after ASR onend.
 const stoppingRecognition=new Set();
 function closeCueContext(){const old=cueContext;cueContext=null;if(old)try{old.close()?.catch?.(()=>{})}catch{}}
 function stopCue(alreadyQuiet=false){const c=cue;if(!c)return false;cue=null;clearTimeout(c.timer);c.osc.onended=null;if(!alreadyQuiet)cueQuietUntil=Math.max(cueQuietUntil,performance.now()+c.guard);try{c.osc.stop()}catch{}try{c.osc.disconnect();c.gain.disconnect()}catch{}return true;}
 function stopHold(close=true){holdPending=false;clearTimeout(holdTimer);holdTimer=null;stopCue();if(close)closeCueContext();}
 function guardFor(context){const latency=(Number(context.baseLatency)||0)+(Number(context.outputLatency)||0);return latency>.06?null:latency>0?Math.max(35,Math.ceil(latency*1000)+20):55;}
 function safeHold(){return holdPending&&dialog.open&&busy&&!muted&&!rec&&stoppingRecognition.size===0&&!document.hidden&&by('dictate')?.getAttribute('aria-pressed')!=='true'&&cueContext?.state==='running';}
 function maybeHold(){if(!safeHold()||cue||holdTimer!==null)return;holdTimer=setTimeout(()=>{holdTimer=null;if(safeHold())pulse('hold')},120);}
 function pulse(kind){
  const context=cueContext;if(!context||context.state!=='running'||cue||kind==='hold'&&!safeHold())return false;
  const guard=guardFor(context);if(guard===null)return false;
  let started=false;
  try{const osc=context.createOscillator(),gain=context.createGain(),now=context.currentTime;osc.type='sine';osc.frequency.value=520;osc.connect(gain);gain.connect(context.destination);
   gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.055,now+.015);gain.gain.setValueAtTime(.055,now+.125);gain.gain.linearRampToValueAtTime(0,now+.16);
   const c=cue={osc,gain,guard,kind,timer:null};
   osc.onended=()=>{if(cue!==c)return;clearTimeout(c.timer);if(kind==='initial'){c.timer=setTimeout(()=>{if(cue!==c)return;stopCue(true);start()},guard);}else{stopCue(false);if(safeHold())holdTimer=setTimeout(()=>{holdTimer=null;if(safeHold())pulse('hold')},450);}};
   c.timer=setTimeout(()=>{if(cue!==c)return;stopCue();if(kind==='initial')schedule(guard);else stopHold()},300);
   osc.start(now);started=true;osc.stop(now+.16);return true;
  }catch{stopCue(!started);if(kind==='hold')stopHold();return false;}
 }
 function connectCue(){
  if(document.documentElement.dataset.adamAvatar==='3d'||busy||stoppingRecognition.size||by('dictate')?.getAttribute('aria-pressed')==='true'||document.hidden)return false;
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
  try{const context=cueContext=new Audio();if(context.state!=='running'){context.resume()?.catch?.(()=>{});if(context.state!=='running'){closeCueContext();return false;}}
   if(guardFor(context)===null||!pulse('initial')){closeCueContext();return false;}return true;
  }catch{closeCueContext();return false;}
 }
 function stopRecognition(){clearTimeout(resumeTimer);resumeTimer=null;const old=rec;rec=null;if(old){stoppingRecognition.add(old);const ended=old.onend;old.onend=(...args)=>{try{ended?.apply(old,args)}finally{stoppingRecognition.delete(old);maybeHold()}};try{old.abort()}catch{/* A missing end signal keeps the cue silent. */}}}
 const END_SILENCE=1200,MAX_INPUT=600;
 function clearSpeech(){clearTimeout(speechTimer);speechTimer=null;parts=[];interim="";speaking=false;}
 function armSpeech(){clearTimeout(speechTimer);speechTimer=null;if(!parts.length&&!interim)return;speechTimer=setTimeout(()=>{speechTimer=null;if(!dialog.open||!wantsMic||busy)return;if(speaking){armSpeech();return;}const phrase=[...parts,interim].join(' ').replace(/\s+/g,' ').trim();clearSpeech();if(!phrase)return;if(phrase.length>MAX_INPUT){status('Phrase trop longue : formule une question plus courte.');return;}stopRecognition();by('visioDraft').value=phrase;by('visioSend').click();},END_SILENCE);}
 function micOff(){if(holdPending)stopHold();else stopCue();wantsMic=false;retryCount=0;clearSpeech();stopRecognition();micState()}
 function schedule(delay=400){clearTimeout(resumeTimer);resumeTimer=null;if(wantsMic&&!busy&&dialog.open&&!document.hidden)resumeTimer=setTimeout(()=>{resumeTimer=null;start()},delay)}
 function start(){if(!dialog.open||!wantsMic||busy||rec||cue||document.hidden)return;const remaining=cueQuietUntil-performance.now();if(remaining>0){schedule(Math.ceil(remaining));return;}if(!R){micOff();status('Reconnaissance vocale indisponible sur ce navigateur.');return}try{const current=rec=new R();current.lang=(window.adamLang&&window.adamLang()==='en')?'en-US':'fr-FR';current.continuous=true;current.interimResults=true;const seen=new Set();current.onstart=()=>{if(rec===current){window.adamDiagnostic?.mark('asr_listen');status('Je t’écoute…')}};current.onspeechstart=()=>{if(rec===current&&wantsMic&&!busy){window.adamDiagnostic?.mark('speech_start');speaking=true;clearTimeout(speechTimer);speechTimer=null;}};current.onspeechend=()=>{if(rec===current){window.adamDiagnostic?.mark('speech_end');speaking=false;armSpeech();}};current.onresult=e=>{if(rec!==current||!wantsMic||busy)return;retryCount=0;let partial=[];for(let i=0;i<e.results.length;i++){const item=e.results[i],phrase=String(item[0]?.transcript||'').trim();if(!phrase)continue;if(item.isFinal){if(!seen.has(i)){window.adamDiagnostic?.mark('asr_final');seen.add(i);parts.push(phrase);}}else partial.push(phrase);}interim=partial.join(' ');if(!interim)speaking=false;status('Je t’écoute…');armSpeech()};current.onerror=e=>{if(rec!==current)return;if(e.error==='no-speech'){stopRecognition();status('Je reste à l’écoute…');schedule(650);return}if((e.error==='network'||e.error==='aborted')&&retryCount++<2){stopRecognition();status('Micro : reprise de l’écoute…');schedule(900*retryCount);return}micOff();const errs={'not-allowed':'Micro refusé : vérifie l’autorisation.','audio-capture':'Aucun microphone utilisable.','network':'Reconnaissance vocale du navigateur indisponible.','no-speech':'Aucune parole détectée : touche le micro pour reprendre.'};status(errs[e.error]||'Micro interrompu : touche le micro pour reprendre.')};current.onend=()=>{if(rec!==current)return;window.adamDiagnostic?.mark('asr_end');rec=null;speaking=false;if(interim){parts.push(interim);interim='';}if(parts.length&&!speechTimer)armSpeech();if(wantsMic&&!busy){status('Je reste à l’écoute…');schedule(parts.length?100:400)}};current.start()}catch{micOff();status('Impossible de démarrer le micro.')}}
 mic.onclick=()=>{if(!dialog.open)return;unlock();if(wantsMic){micOff();status('Micro coupé.');return;}wantsMic=true;retryCount=0;micState();if(!busy)start()};
 for(const id of ['replayPiper','replayAccueil'])by(id).onclick=async()=>{if(dialog.open&&muted)return;stopHold();unlock();stopRecognition();busy=true;const native=window.adamJouerNatif;const ok=native?await native():await window.adamJouerPCM?.();by('replayAccueil').dataset.needed=String(!ok);status(ok?'Réponse terminée.':'Son non confirmé : réessaie la lecture.');busy=false;if(wantsMic)schedule(400);};
 by('callSound').onclick=()=>{unlock();muted=!muted;by('callSound').setAttribute('aria-pressed',String(muted));by('callSound').setAttribute('aria-label',muted?'Rétablir le son':'Couper le son');if(muted){const wasInitial=cue?.kind==='initial';stopHold();if(wasInitial&&wantsMic&&!busy)schedule(Math.max(0,Math.ceil(cueQuietUntil-performance.now())));window.adamPCM?.stop()}};
 const halt=()=>{stopHold();micOff();busy=false;window.adamPCM?.stop();};
 by('callEnd').onclick=()=>{if(dialog.open){epoch++;halt();window.adamDialogue?.stop();dialog.close();}};
 dialog.addEventListener('close',()=>{epoch++;halt();window.adamDialogue?.stop();muted=false;by('callSound').setAttribute('aria-pressed','false');by('callSound').setAttribute('aria-label','Couper le son')});
 window.adamCall={pauseForDictation:()=>{if(dialog.open&&wantsMic){micOff();status('Micro visio en pause pour la dictée.')}},begin:()=>{stopHold();firstQuestion=false;window.adamDiagnostic?.mark('visio_open');epoch++;muted=false;wantsMic=true;retryCount=0;micState();by('callSound').setAttribute('aria-pressed','false');by('callSound').setAttribute('aria-label','Couper le son');unlock();status('Appel ouvert. Activation du micro…');if(!connectCue())start()},active:()=>dialog.open,ticket:()=>({active:dialog.open,epoch}),current:t=>!!t&&t.epoch===epoch&&dialog.open,allowAudio:t=>!muted&&(!t?.active||(dialog.open&&t.epoch===epoch)),beforeSend:()=>{const first=dialog.open&&!firstQuestion;if(dialog.open)firstQuestion=true;stopCue();if(!first)stopHold();holdPending=first&&!muted&&!!cueContext;unlock();busy=true;clearSpeech();stopRecognition();maybeHold();},stopFirstCue:t=>{if(t?.active&&t.epoch===epoch&&dialog.open)stopHold();},afterSend:t=>{stopHold();busy=false;if(t?.active&&t.epoch===epoch&&wantsMic&&dialog.open)schedule(350)}};
 window.addEventListener('adam-language-changed',()=>{stopHold();epoch++;clearSpeech();stopRecognition();busy=false;if(wantsMic&&dialog.open)schedule(350);});
 window.addEventListener('pagehide',halt);document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()});
})();

