import {firebaseAuth} from '../firebase-config.js';
import {onIdTokenChanged} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const KNOWN='adamWelcomeKnownAccountV1';
let closeIntro=null, firstAuthResult=false;
function showWelcome(){
  'use strict';
  const IDS={fr:'g-_1Pqxr-f4',en:'MkleoDcLH24'};
  const STORAGE='adamWelcomeVideoV4';
  try{if(localStorage.getItem(STORAGE))return;}catch{}
  if(document.getElementById('adamWelcomeVideo'))return;
  let lang=window.adamLang?.()==='en'?'en':'fr',player=null,iframe=null,generation=0,closed=false,muted=true,apiPromise=null;
  const tr=(fr,en)=>lang==='en'?en:fr;
  const panel=document.createElement('aside');panel.id='adamWelcomeVideo';panel.setAttribute('aria-label','Vidéo de bienvenue');
  panel.style.cssText='position:fixed;right:12px;bottom:clamp(112px,17vh,164px);width:min(384px,calc(100vw - 24px),86vw);max-height:calc(100dvh - 140px);overflow:auto;box-sizing:border-box;z-index:11;background:#17232d;color:#eef8f7;border:1px solid #68c9b9;border-radius:14px;padding:10px;box-shadow:0 12px 30px #0008;font:14px/1.35 system-ui,sans-serif;';
  const bar=document.createElement('div');bar.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;';
  const title=document.createElement('strong');title.style.cssText='font-size:15px;';
  const close=button('close');close.textContent='×';close.style.cssText+=';font-size:24px;padding:0 8px;min-width:40px';
  const info=document.createElement('p');info.style.cssText='margin:5px 0 8px;color:#c5d5d9;';
  const area=document.createElement('div');area.style.cssText='width:100%;aspect-ratio:16/9;min-height:200px;background:#0b141a;border-radius:8px;overflow:hidden;display:grid;place-items:center;';
  const play=button('play');play.style.cssText+=';padding:12px 18px;background:#8ce5cd;color:#102721;font-weight:700;box-shadow:0 3px 14px #000b;';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;';
  const mute=button('mute'),signup=button('signup');mute.disabled=true;
  const note=document.createElement('div');note.setAttribute('role','status');note.style.cssText='font-size:12px;color:#c5d5d9;';
  const watch=document.createElement('a');watch.target='_blank';watch.rel='noopener noreferrer';watch.style.cssText='font-size:12px;color:#94e7d5;display:inline-block;margin-top:5px;';
  bar.append(title,close);area.append(play);actions.append(mute,signup);panel.append(bar,info,area,actions,note,watch);
  function button(action){const b=document.createElement('button');b.type='button';b.dataset.introAction=action;b.style.cssText='border:1px solid #486671;border-radius:8px;background:#23343f;color:#fff;padding:6px 9px;min-height:36px;font:inherit;cursor:pointer;';return b;}
  function localize(){panel.setAttribute('aria-label',tr('Vidéo de bienvenue','Welcome video'));title.textContent=tr('Découvrez Adam','Meet Adam');info.textContent=tr('Inscription gratuite · vidéo courte','Free sign-up · short video');close.setAttribute('aria-label',tr('Fermer la vidéo','Close video'));play.textContent=tr('▶ Lire la vidéo','▶ Play video');mute.textContent=muted?tr('Activer le son','Unmute'):tr('Couper le son','Mute');signup.textContent=tr('Inscription gratuite','Free sign-up');watch.textContent=tr('Voir sur YouTube','Watch on YouTube');watch.href=`https://www.youtube.com/watch?v=${IDS[lang]}`;if(!iframe){area.style.backgroundImage=`linear-gradient(#07121955,#07121955),url(accueil-video-${lang}.webp)`;area.style.backgroundSize='cover';area.style.backgroundPosition='center';}}
  function stopPlayer(){generation++;try{player?.destroy();}catch{}player=null;iframe?.remove();iframe=null;muted=true;mute.disabled=true;play.disabled=false;area.replaceChildren(play);note.textContent='';}
  function finish(){if(closed)return;closed=true;stopPlayer();window.removeEventListener('adam-language-changed',languageChanged);document.removeEventListener('keydown',escape);window.removeEventListener('pagehide',finish);panel.remove();try{localStorage.setItem(STORAGE,'1')}catch{}}
  function escape(e){if(e.key==='Escape')finish();}
  function languageChanged(){const next=window.adamLang?.()==='en'?'en':'fr';if(next===lang)return;stopPlayer();lang=next;localize();play.onclick();}
  close.onclick=finish;
  signup.onclick=()=>{finish();document.getElementById('secureAccountPanel')?.scrollIntoView({block:'start'});const signin=[...document.querySelectorAll('#secureAccountPanel button')].find(b=>!b.hidden&&b.textContent.includes('Connexion Google'));signin?.focus();};
  mute.onclick=()=>{if(!player||closed)return;muted=!muted;try{muted?player.mute():player.unMute();localize()}catch{}};
  function loadAPI(){if(window.YT?.Player)return Promise.resolve();if(apiPromise)return apiPromise;apiPromise=new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(new Error('timeout')),10000);const old=window.onYouTubeIframeAPIReady;window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);try{old?.()}finally{resolve()}};const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;script.onerror=()=>{clearTimeout(timer);reject(new Error('api unavailable'))};document.head.append(script)}).catch(e=>{apiPromise=null;throw e});return apiPromise;}
  play.onclick=async()=>{if(closed)return;const mine=++generation;play.disabled=true;note.textContent=tr('Chargement de la vidéo…','Loading video…');try{await loadAPI();if(closed||mine!==generation)return;iframe=document.createElement('iframe');iframe.title=title.textContent;iframe.allow='autoplay; encrypted-media; picture-in-picture';iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.style.cssText='width:100%;height:100%;min-height:200px;border:0;display:block';const u=new URL(`https://www.youtube-nocookie.com/embed/${IDS[lang]}`);u.search=new URLSearchParams({enablejsapi:'1',origin:location.origin,playsinline:'1',autoplay:'1',mute:'1',cc_load_policy:'0',rel:'0',fs:'0'});iframe.src=u.href;area.replaceChildren(iframe);player=new window.YT.Player(iframe,{events:{onReady:e=>{if(closed||mine!==generation)return;try{e.target.mute();mute.disabled=false;note.textContent='';e.target.playVideo()}catch{}},onStateChange:e=>{if(!closed&&mine===generation&&e.data===window.YT.PlayerState.ENDED)finish()},onAutoplayBlocked:()=>{if(!closed&&mine===generation)note.textContent=tr('Appuyez sur Lecture pour démarrer.','Press Play to start.')},onError:()=>{if(!closed&&mine===generation)note.textContent=tr('Vidéo indisponible. Fermez ou ouvrez-la sur YouTube.','Video unavailable. Close or watch on YouTube.')}}});}catch{if(!closed&&mine===generation){note.textContent=tr('Vidéo indisponible. Réessayez ou fermez.','Video unavailable. Try again or close.');play.disabled=false;}}};
  // Autoplay muted on first visit. Browser may require interaction to enable sound.
  localize();document.body.append(panel);try{localStorage.setItem(STORAGE,'1')}catch{}
  window.addEventListener('adam-language-changed',languageChanged);document.addEventListener('keydown',escape);window.addEventListener('pagehide',finish,{once:true});play.onclick();
  // Close the guide when the visitor starts Google sign-in or opens a call.
  document.addEventListener('click',e=>{if(closed||panel.contains(e.target))return;const el=e.target.closest('button,a');if(el&&(el.closest('#secureAccountPanel')||['call','openCamera','dictate','send'].includes(el.id)))finish()},{capture:true});
  return finish;
}
// Never show or load YouTube until Firebase has resolved the initial auth state.
onIdTokenChanged(firebaseAuth,user=>{
  if(user){try{localStorage.setItem(KNOWN,'1')}catch{};closeIntro?.();closeIntro=null;firstAuthResult=true;return;}
  if(firstAuthResult)return;firstAuthResult=true;
  try{if(localStorage.getItem(KNOWN))return;}catch{}
  closeIntro=showWelcome()||null;
},()=>{firstAuthResult=true;closeIntro?.();closeIntro=null;});
