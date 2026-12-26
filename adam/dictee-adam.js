'use strict';
(()=>{
 const button=document.getElementById('dictate'),draft=document.getElementById('draft'),send=document.getElementById('send'),notice=document.getElementById('notice');if(!button||!draft||!send)return;
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,base='',applying=false;
 const en=()=>window.adamLang?.()==='en';const label=on=>en()?(on?'Stop dictation':'Dictate a message'):(on?'Arrêter la dictée':'Dicter un message');
 function state(on){button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',label(on));button.title=label(on);}
 function message(fr,eng){if(notice)notice.textContent=en()?eng:fr;}
 function cancel(){const old=rec;rec=null;state(false);if(old)try{old.abort()}catch{}}
 function stop(){if(!rec)return;try{rec.stop()}catch{cancel()}}
 function start(){if(rec){stop();return;}if(!R){message('Dictée indisponible sur ce navigateur.','Dictation is unavailable in this browser.');return;}
  window.adamCall?.pauseForDictation?.();base=draft.value.trim();let r;try{r=rec=new R();r.lang=en()?'en-US':'fr-FR';r.continuous=true;r.interimResults=true;r.onstart=()=>{if(rec===r){state(true);message('Dicte ton message…','Dictate your message…')}};
   r.onresult=e=>{if(rec!==r)return;const words=[];for(let i=0;i<e.results.length;i++){const t=String(e.results[i][0]?.transcript||'').trim();if(t)words.push(t);}const value=[base,...words].filter(Boolean).join(' ').replace(/\s+/g,' ');const max=draft.maxLength>0?draft.maxLength:600;if(value.length>max){message('Message trop long : la dictée est arrêtée.','Message too long: dictation stopped.');cancel();return;}applying=true;try{draft.value=value;draft.dispatchEvent(new Event('input',{bubbles:true}));}finally{applying=false;}};
   r.onerror=e=>{if(rec!==r)return;rec=null;state(false);if(e.error==='not-allowed'||e.error==='service-not-allowed')message('Micro refusé : autorise-le pour ce site.','Microphone denied: allow it for this site.');else if(e.error!=='aborted')message('Dictée interrompue.','Dictation interrupted.');};
   r.onend=()=>{if(rec!==r)return;rec=null;state(false);message('Tu peux relire puis envoyer.','Review your message, then send.');};state(true);r.start();
  }catch{cancel();message('Impossible d’activer la dictée.','Unable to start dictation.');}}
 button.addEventListener('click',start);draft.addEventListener('input',()=>{if(!applying&&rec)cancel()});send.addEventListener('click',cancel,{capture:true});draft.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&rec)cancel()},{capture:true});
 window.addEventListener('adam-language-changed',()=>{cancel();state(false);});window.addEventListener('pagehide',cancel);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});state(false);
})();
