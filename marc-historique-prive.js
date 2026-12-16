(()=>{
  "use strict";
  if(/Mia(?:AndroidApp|NativeVoice|LiveVoice)\//.test(navigator.userAgent))return;
  const panel=document.getElementById("marc-private-history"), save=document.getElementById("marc-private-history-optin"), list=document.getElementById("marc-private-history-list"), download=document.getElementById("marc-private-history-export"), clear=document.getElementById("marc-private-history-delete"), notice=document.getElementById("marc-private-history-status");
  if(!panel||!save||!list||!download||!clear||!notice)return;
  const MAX=40, TTL=7*86400000;
  let db, scope=null, paint=0, busy=false, channel, identity=0, loadedScope=null, loadedEpoch="";
  const forget=()=>{loadedScope=null;loadedEpoch="";};
  function open(){
    return db||=(new Promise((resolve,reject)=>{
      const op=indexedDB.open("interstelliarc-private-history-v1",1);
      op.onupgradeneeded=()=>op.result.createObjectStore("scopes");
      op.onerror=()=>reject(op.error);
      op.onsuccess=()=>{op.result.onversionchange=()=>{op.result.close();db=null;};resolve(op.result);};
    })).catch(e=>{db=null;throw e;});
  }
  function tx(conn,key,mutate){
    return new Promise((resolve,reject)=>{
      const t=conn.transaction("scopes","readwrite"), store=t.objectStore("scopes"), get=store.get(key);
      let result;
      get.onsuccess=()=>{
        const raw=get.result||{}, original=Array.isArray(raw.rows)?raw.rows:[];
        const rows=original.filter(x=>x&&Number.isFinite(x.at)&&x.at>=Date.now()-TTL&&typeof x.q==="string"&&typeof x.a==="string").slice(-MAX);
        const record={enabled:raw.enabled===true,epoch:typeof raw.epoch==="string"?raw.epoch:"",rows};
        try {
          const saveChanges=mutate&&mutate(record);
          if(saveChanges||rows.length!==original.length)store.put(record,key);
          result=record;
        }catch(e){reject(e);t.abort();}
      };
      t.oncomplete=()=>resolve(result); t.onabort=t.onerror=()=>reject(t.error||Error("stockage indisponible"));
    });
  }
  const epoch=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join("-");
  async function render(){
    const n=++paint,key=scope;
    if(!key){forget();save.checked=false;save.disabled=true;download.disabled=clear.disabled=true;list.replaceChildren();return;}
    try {
      const conn=await open(), data=await tx(conn,key);
      if(n!==paint||key!==scope)return;
      if(!busy){loadedScope=key;loadedEpoch=data.enabled?data.epoch:"";}
      save.checked=data.enabled;save.disabled=busy;
      download.disabled=busy||!data.rows.length;clear.disabled=busy||(!data.enabled&&!data.rows.length);
      list.replaceChildren(...data.rows.slice().reverse().map(({q,a,at})=>{
        const item=document.createElement("li"), answer=document.createElement("details"), title=document.createElement("summary"), body=document.createElement("p");
        title.textContent=new Date(at).toLocaleString("fr-FR")+" · "+q.slice(0,100);body.textContent="Toi : "+q+"\n\nMarc : "+a;body.style.whiteSpace="pre-wrap";
        answer.append(title,body);item.append(answer);return item;
      }));
    } catch {if(n===paint&&key===scope){forget();save.disabled=download.disabled=clear.disabled=true;notice.textContent="Le stockage privé de ce navigateur est indisponible.";}}
  }
  function changed(){try{channel?.postMessage("maj");}catch{}void render();}
  try{channel=new BroadcastChannel("interstelliarc-private-history-v1");channel.onmessage=()=>{forget();void render();};}catch{}
  async function update(mutate,message){
    const key=scope;if(!key||busy)return;
    forget();busy=true;save.disabled=download.disabled=clear.disabled=true;
    try{const c=await open();await tx(c,key,mutate);if(key===scope)notice.textContent=message;}
    catch{if(key===scope)notice.textContent="Impossible de modifier l’historique local.";}
    finally{busy=false;changed();}
  }
  save.addEventListener("change",()=>{
    const choice=save.checked;
    void update(data=>{data.enabled=choice;data.epoch=epoch();return true;},choice?"Enregistrement local activé pour tes prochaines réponses.":"Enregistrement arrêté. Tu peux effacer les échanges déjà enregistrés.");
  });
  clear.addEventListener("click",()=>{
    if(!window.confirm("Effacer définitivement l’historique enregistré dans ce navigateur ?"))return;
    void update(data=>{data.rows=[];data.epoch=epoch();return true;},"Historique enregistré effacé. Les fichiers déjà exportés ne sont pas supprimés.");
  });
  download.addEventListener("click",async()=>{
    const key=scope;if(!key)return;
    try{
      const c=await open(), data=await tx(c,key);if(key!==scope||!data.rows.length)return;
      const text=data.rows.map(({q,a,at})=>new Date(at).toLocaleString("fr-FR")+"\nToi : "+q+"\nMarc : "+a).join("\n\n---\n\n");
      const url=URL.createObjectURL(new Blob(["\ufeff",text],{type:"text/plain;charset=utf-8"}));
      const link=document.createElement("a");link.href=url;link.download="interstelliarc-historique.txt";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }catch{if(key===scope)notice.textContent="Le téléchargement a échoué.";}
  });
  window.addEventListener("mia-auth-ready",event=>{
    const uid=String(event.detail?.user?.uid||""), key=uid?"compte:"+uid:"visiteur";
    if(key!==scope){scope=key;identity++;forget();notice.textContent="";list.replaceChildren();save.checked=false;save.disabled=download.disabled=clear.disabled=true;}
    panel.hidden=false;void render();
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)void render();});
  window.marcPrivateHistory=Object.freeze({
    begin(){return scope&&loadedScope===scope&&loadedEpoch?{key:scope,epoch:loadedEpoch,id:identity}:null;},
    async finish(prior,q,a){
      try{
        if(!prior||prior.key!==scope||prior.id!==identity||typeof q!=="string"||typeof a!=="string"||!a.trim())return;
        const c=await open();let written=false;
        await tx(c,prior.key,data=>{
          if(scope!==prior.key||prior.id!==identity||!data.enabled||data.epoch!==prior.epoch)return false;
          data.rows=[...data.rows.slice(-(MAX-1)),{at:Date.now(),q:q.slice(0,4000),a:a.slice(0,16000)}];written=true;return true;
        });
        if(written)changed();
      }catch{if(scope)notice.textContent="La réponse n’a pas pu être enregistrée dans ce navigateur.";}
    }
  });
})();
