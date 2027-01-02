(() => {
  'use strict';
  const LINES=[["T", "INTERSTELLIARC"], ["t", "L’histoire d’Adam"], ["t", "Présenté pour le Twilio Voice AI Hackathon 2027"], ["-", ""], ["H", "Création"], ["t", "Concept et direction créative : Marc Maureau — Interstelliarc, créateur autodidacte accompagné par des outils d’intelligence artificielle."], ["t", "Scénario interactif, logique de dialogue, effets radio et transitions développés dans le cadre du projet."], ["H", "Code"], ["t", "Codé avec Codex (ChatGPT, OpenAI) et Claude (Anthropic)"], ["H", "Musique"], ["t", "Générique : « Interstellar » — quentingaming"], ["H", "Voix et technologies"], ["t", "Pocket TTS — Kyutai (code MIT, poids CC BY 4.0)"], ["t", "Références de voix des essais du 27 décembre 2026 :"], ["t", "Victor, CML-TTS français, locuteur 4724 (CC BY 4.0), échantillon 4724_3731_000031-0001_enhanced.wav, traitement Kyutai/ai-coustics"], ["t", "Bill, bill_boerst, corpus Voice-Zero/LibriVox (CC0)"], ["t", "GPT-OSS 20B — OpenAI (Apache 2.0), via GroqCloud"], ["t", "Firebase SDK — Google (Apache 2.0)"], ["t", "Cloudflare Workers et Twilio : services externes soumis à leurs conditions. Twilio : intégration en préparation."], ["t", "Effets radio : NumPy et SciPy (BSD). Aperçus audio : FFmpeg (licence selon la compilation)."], ["t", "Google Gemini et Meta Llama (secours ou parcours public distinct), sous leurs propres conditions et licences."], ["H", "CML-TTS"], ["t", "Frederico S. Oliveira, Edresson Casanova, Arnaldo Candido Junior, Anderson S. Soares et Arlindo R. Galvão Filho. Licence CC BY 4.0."], ["H", "Services du site (hors moteur PNJ)"], ["t", "GitHub Pages, OuiHeberg, YouTube, Formspree et PayPal, soumis à leurs propres conditions."], ["H", "Licences"], ["t", "Apache License 2.0 : code d’orchestration original explicitement placé sous cette licence lors de la publication."], ["t", "Creative Commons Attribution 4.0 : scénario, textes et créations originales que le titulaire choisit de placer sous CC BY 4.0 ; attribution requise."], ["t", "Les éléments tiers gardent leurs propres licences. Aucune licence ne couvre automatiquement les éléments non identifiés ou appartenant à des tiers."], ["-", ""], ["H", "Credits and licences"], ["t", "Concept and creative direction: Marc Maureau — Interstelliarc, a self-taught creator assisted by AI tools."], ["t", "Interactive story, dialogue logic, radio effects and transitions developed as part of the project."], ["t", "Pocket TTS — Kyutai (MIT code, CC BY 4.0 weights)"], ["t", "Voice references from the 27 December 2026 tests: Victor, French CML-TTS, speaker 4724 (CC BY 4.0, enhanced by Kyutai/ai-coustics); Bill, bill_boerst, Voice-Zero/LibriVox (CC0)"], ["t", "GPT-OSS 20B — OpenAI (Apache 2.0), via GroqCloud. Firebase SDK — Google (Apache 2.0)"], ["t", "Cloudflare Workers and Twilio: external services under their own terms. Twilio integration is in preparation."], ["t", "Radio effects: NumPy and SciPy (BSD). Audio previews: FFmpeg (licence depends on build)."], ["t", "Google Gemini et Meta Llama (fallback or separate public route), under their own terms."], ["t", "Website: GitHub Pages, OuiHeberg, YouTube, Formspree, PayPal."], ["t", "Apache License 2.0 for original orchestration code expressly released at publication. CC BY 4.0 for original story, text and creations the rights holder chooses to release. Third-party material remains under its own licence."], ["-", ""], ["T", "FIN"]];
  const music=new URL('fin.mp3',document.currentScript.src).href;
  let open=false,context;
  // Le clic GPS permet de préparer Web Audio avant la réponse asynchrone.
  window.adamPrepareFin=()=>{
    try{
      context ||= new (window.AudioContext||window.webkitAudioContext)();
      context.resume().catch(()=>{});
    }catch{}
  };
  window.adamFin=type=>{
    if(open) return; open=true;
    if(window.adamCall?.active())window.adamCall.pauseForDictation();
    window.adamPCM?.stopForCredits();
    const d=document.createElement('dialog');
    d.style.cssText='box-sizing:border-box;position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#040610;color:#e6e6eb;text-align:center;font-family:sans-serif';
    const roll=document.createElement('div');roll.style.cssText='position:absolute;top:100%;left:0;right:0;margin:auto;max-width:700px;padding:0 20px';
    const add=(k,t)=>{const p=document.createElement('p');p.textContent=t;p.style.cssText=k==='T'?'font-size:32px;font-weight:bold;color:#fff':k==='H'?'font-size:22px;font-weight:bold;color:#96beff;margin-top:40px':'font-size:16px;line-height:1.4';if(k==='-')p.style.height='60px';roll.append(p);};
    add('T',type==='trounoir'?'Adam disparaît dans le trou noir.':'Adam a atterri sur Terre.');add('-','');
    LINES.forEach(([k,t])=>add(k,t));
    const audio=new Audio(music);
    const button=(text,side,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='position:absolute;bottom:16px;'+side+':16px;z-index:2;padding:8px 14px;background:#0b1525;color:#dcfcff;border:1px solid #65a9ae;border-radius:8px';b.onclick=action;d.append(b);return b;};
    d.append(roll);button('Fermer','right',()=>d.close());
    let source;
    document.body.append(d);d.showModal();
    const anim=roll.animate([{transform:'translateY(0)'},{transform:'translateY(calc(-100% - 60dvh))'}],{duration:150000,fill:'forwards',easing:'linear'});
    anim.pause();
    async function playMusic(){
      try{await audio.play();return;}catch{}
      if(!d.open)return;
      try{
        if(context?.state!=='running')throw Error('Audio indisponible');
        const response=await fetch(music,{signal:controller.signal});
        const buffer=await context.decodeAudioData(await response.arrayBuffer());
        if(!d.open)return;
        source=context.createBufferSource();
        source.buffer=buffer;
        source.connect(context.destination);
        source.start();
        anim.play();
      }catch{if(d.open)anim.play();}
    }
    const controller=new AbortController();
    audio.onplaying=()=>{if(d.open){anim.currentTime=audio.currentTime*1000;anim.play();}};
    audio.onwaiting=()=>{if(!source)anim.pause();};
    d.addEventListener('close',()=>{
      controller.abort();
      audio.pause();
      source?.stop();
      source?.disconnect();
      anim.cancel();
      d.remove();
      open=false;
    });
    playMusic();
  };
})();
