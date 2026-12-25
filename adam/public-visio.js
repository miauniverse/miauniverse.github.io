'use strict';
(()=>{
 const by=id=>document.getElementById(id),dialog=by('portrait'),mic=by('visioMic'),R=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,epoch=0,muted=false,wantsMic=false,busy=false,resumeTimer=null;
 const status=s=>{by('visioStatus').textContent=s};
 const micState=()=>{mic.setAttribute('aria-pressed',String(wantsMic));mic.setAttribute('aria-label',wantsMic?'Couper le micro':'Activer le micro')};
 const unlock=()=>window.adamPCM?.unlock();
 function stopRecognition(){clearTimeout(resumeTimer);resumeTimer=null;const old=rec;rec=null;if(old)try{old.abort()}catch{}}
 function micOff(){wantsMic=false;stopRecognition();micState()}
 function start(){if(!dialog.open||!wantsMic||busy||rec||document.hidden)return;if(!R){micOff();status('Reconnaissance vocale indisponible sur ce navigateur.');return}try{const current=rec=new R();current.lang='fr-FR';current.continuous=false;current.interimResults=false;current.onstart=()=>{if(rec===current)status('Je t’écoute…')};current.onresult=e=>{if(rec!==current||!wantsMic||busy)return;const phrase=String(e.results[0][0].transcript).slice(0,200).trim();if(!phrase)return;stopRecognition();by('visioDraft').value=phrase;by('visioSend').click()};current.onerror=e=>{if(rec!==current)return;micOff();const errs={'not-allowed':'Micro refusé : vérifie l’autorisation.','audio-capture':'Aucun microphone utilisable.','network':'Reconnaissance vocale du navigateur indisponible.','no-speech':'Aucune parole détectée : touche le micro pour reprendre.'};status(errs[e.error]||'Micro interrompu : touche le micro pour reprendre.')};current.onend=()=>{if(rec!==current)return;rec=null;if(wantsMic&&!busy){micOff();status('Micro arrêté : touche le micro pour reprendre.')}};current.start()}catch{micOff();status('Impossible de démarrer le micro.')}}
 mic.onclick=()=>{if(!dialog.open)return;unlock();if(wantsMic){micOff();status('Micro coupé.');return;}wantsMic=true;micState();if(!busy)start()};
 for(const id of ['replayPiper','replayAccueil'])by(id).onclick=async()=>{await unlock();if(dialog.open&&muted)return;stopRecognition();busy=true;const ok=await window.adamJouerPCM?.();by('replayAccueil').dataset.needed=String(!ok);busy=false;if(wantsMic&&ok)start();};
 by('callSound').onclick=()=>{unlock();muted=!muted;by('callSound').setAttribute('aria-pressed',String(muted));by('callSound').setAttribute('aria-label',muted?'Rétablir le son':'Couper le son');if(muted)window.adamPCM?.stop()};
 const halt=()=>{micOff();busy=false;window.adamPCM?.stop();};
 by('callEnd').onclick=()=>{if(dialog.open){epoch++;halt();window.adamDialogue?.stop();dialog.close();}};
 dialog.addEventListener('close',()=>{epoch++;halt();muted=false;by('callSound').setAttribute('aria-pressed','false');by('callSound').setAttribute('aria-label','Couper le son')});
 window.adamCall={begin:()=>{epoch++;muted=false;unlock();status('Appel ouvert. Touche le micro pour parler.');},active:()=>dialog.open,ticket:()=>({active:dialog.open,epoch}),current:t=>!!t&&t.epoch===epoch&&dialog.open,allowAudio:t=>!muted&&(!t?.active||(dialog.open&&t.epoch===epoch)),beforeSend:()=>{unlock();busy=true;stopRecognition();},afterSend:t=>{busy=false;if(t?.active&&t.epoch===epoch&&wantsMic&&dialog.open){resumeTimer=setTimeout(start,250)}}};
 window.addEventListener('pagehide',halt);document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()});
})();
