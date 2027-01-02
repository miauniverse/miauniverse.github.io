(() => {
  'use strict';
  if(document.getElementById('landingGlobeOpen')) return;
  const assetBase=document.currentScript?.src||location.href;
  const root=document.querySelector('#head .identity'), portrait=document.getElementById('portrait');
  if(!root || !portrait) return;
  const T=(fr,en)=>document.documentElement.lang==='en'||window.adamLang?.()==='en'?en:fr;
  const make=(tag,attrs={},text='')=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);el.textContent=text;return el};
  const btn=(text,action)=>{const b=make('button',{type:'button',class:'border'},text);b.addEventListener('click',action);return b};
  const dialog=make('dialog',{id:'landingGlobePanel','aria-labelledby':'landingGlobeTitle'});
  const close=btn('',()=>dialog.close()), title=make('h2',{id:'landingGlobeTitle'});
  const top=make('div',{class:'lg-row'});top.append(title,close);
  const privacy=make('p',{class:'lg-note'});
  const gps=btn('',requestGPS), manual=btn('',()=>{invalidate(); inputWrap.hidden=false; status.textContent=T('Choisis une destination sans géolocalisation.','Choose a destination without geolocation.');});
  const actions=make('div',{class:'lg-row'});actions.append(gps);
  const status=make('p',{role:'status','aria-live':'polite',class:'lg-status'});
  const output=make('output',{class:'lg-output','aria-live':'polite'});
  const canvas=make('canvas',{width:380,height:380,role:'img','aria-label':'Globe terrestre'});
  const inputWrap=make('div',{class:'lg-manual',hidden:''});
  const lat=make('input',{type:'number',step:'any',min:'-90',max:'90',inputmode:'decimal','aria-label':'Latitude'});
  const lon=make('input',{type:'number',step:'any',min:'-180',max:'180',inputmode:'decimal','aria-label':'Longitude'});
  const apply=btn('',()=>{const a=Number(lat.value),b=Number(lon.value);if(!lat.value.trim()||!lon.value.trim()||!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180){status.textContent=T('Coordonnées invalides.','Invalid coordinates.');return;}show(a,b,null);});
  inputWrap.append(lat,lon,apply);
  const credit=make('small',{},'Cartographie : Natural Earth (domaine public) — WGS84');
  dialog.append(top,privacy,actions,status,output,canvas,inputWrap,credit);
  document.body.append(dialog);
  const style=make('style');style.textContent=`
    #landingGlobeOpen,#landingGlobeCall{width:auto!important;max-width:100%;color:#bbf6ed;border-color:#65a9ae;font-size:12px;padding:5px 9px;min-height:32px}
    #portrait.floating-call #landingGlobeCall{position:absolute;bottom:8px;left:8px;z-index:5;background:#0b1525e8}
    #landingGlobePanel{box-sizing:border-box;width:min(94vw,455px);max-height:92dvh;overflow:auto;padding:14px;background:#0b1525;color:#e3f7fa;border:1px solid #6aa9b9;border-radius:16px;text-align:left;margin:auto}
    #landingGlobePanel::backdrop{background:#010a16aa}
    #landingGlobePanel h2{font-size:20px;margin:0}
    #landingGlobePanel .lg-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
    #landingGlobePanel button{font-size:13px;min-height:36px;padding:7px 10px;color:#dcfcff}
    #landingGlobePanel .lg-note,#landingGlobePanel .lg-status{font-size:13px;line-height:1.35;margin:8px 0}
    #landingGlobePanel .lg-output{display:block;color:#9ff8df;font-size:15px;white-space:pre-line;font-variant-numeric:tabular-nums;min-height:20px}
    #landingGlobePanel canvas{display:block;width:min(100%,36dvh,380px);height:auto;margin:8px auto;background:#050b18;border-radius:12px}
    #landingGlobePanel .lg-manual{display:flex;gap:5px;flex-wrap:wrap}
    #landingGlobePanel .lg-manual[hidden]{display:none}
    #landingGlobePanel input{min-width:0;width:calc(50% - 5px);color:white;background:#162941;border:1px solid #668899;border-radius:6px;padding:6px}
    #landingGlobePanel small{display:block;margin-top:8px;color:#9eb1c5;font-size:10px}
  `;document.head.append(style);
  const launcher=btn('',open);launcher.id='landingGlobeOpen';root.append(launcher);
  const callLauncher=btn('',open);callLauncher.id='landingGlobeCall';portrait.append(callLauncher);
  let generation=0,texture=null,loading=null,center=[20,0],target=null;
  const translate=()=>{const label=T('Carte GPS','GPS map');launcher.textContent=callLauncher.textContent=label;title.textContent=T('Navigation terrestre','Earth navigation');close.textContent=T('Fermer','Close');privacy.textContent=T('Autorise ta position uniquement pour la destination dans le jeu. Elle est arrondie, reste sur cet appareil et n’est pas conservée. Autoriser termine la partie : Adam atterrit. Refuser aussi : il dérive vers le trou noir.','Allow your location only for the game destination. It is rounded, stays on this device and is not saved. Allowing it ends the game: Adam lands. Refusing ends it too: he drifts into the black hole.');gps.textContent=T('Autoriser mon GPS','Allow my location');manual.textContent=T('Sans GPS','Without GPS');apply.textContent=T('Afficher le point','Show point');lat.placeholder=T('Latitude','Latitude');lon.placeholder=T('Longitude','Longitude');};
  function invalidate(){generation++;gps.disabled=false;output.textContent='';target=null;}
  function open(){translate();invalidate();center=[20,0];inputWrap.hidden=true;lat.value=lon.value='';status.textContent=T('Aucune localisation activée.','Location is off.');if(!dialog.open)dialog.showModal();draw();load();}
  dialog.addEventListener('close',()=>{invalidate();lat.value=lon.value='';inputWrap.hidden=true;center=[20,0];draw();});
  dialog.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dialog.close();});
  window.addEventListener('adam-language-changed',translate);
  window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();invalidate();});
  window.addEventListener('adam-account-cleared',()=>{if(dialog.open)dialog.close();invalidate();});
  function requestGPS(){
    invalidate();inputWrap.hidden=true;let n=generation;
    if(!window.isSecureContext||!navigator.geolocation){denied(n,false);return;}
    gps.disabled=true;status.textContent=T('Recherche de position…','Finding position…');
    navigator.geolocation.getCurrentPosition(p=>{if(n!==generation||!dialog.open)return;gps.disabled=false;const c=p.coords;if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)){denied(n,false);return;}show(Math.round(c.latitude*10)/10,Math.round(c.longitude*10)/10,0);setTimeout(()=>finish(n,'terre'),5000);},
      e=>denied(n,e.code===1),{enableHighAccuracy:false,maximumAge:0,timeout:18000});
  }
  function denied(n,refusal){if(n!==generation||!dialog.open)return;gps.disabled=false;output.textContent='';target=null;draw();status.textContent=refusal?T('GPS refusé : guidage GPS impossible. Dans la fiction, Adam dérive vers le trou noir.','GPS denied: GPS guidance failed. In the fiction, Adam drifts into the black hole.'):T('Position indisponible. Réessaie.','Location unavailable. Retry.');if(refusal)setTimeout(()=>finish(n,'trounoir'),5000);}
  function finish(n,type){if(n!==generation||!dialog.open)return;dialog.close();window.adamFin?.(type);}
  function show(a,b,accuracy){center=[a,b];target=[a,b];status.textContent=accuracy===null?T('Destination manuelle, non GPS.','Manual destination, not GPS.'):T('Position GPS détectée par cet appareil.','Position detected by this device.');output.textContent='Latitude : '+a.toFixed(1)+'°\nLongitude : '+b.toFixed(1)+'°'+(accuracy===null?'':'\n'+T('Zone approximative (environ 10 km)','Approximate area (about 10 km)'));draw();}
  async function load(){if(texture||loading)return;loading=fetch(new URL('landing-globe-land.json',assetBase)).then(r=>{if(!r.ok)throw Error('map');return r.json();}).then(polys=>{
    const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#15394e';x.fillRect(0,0,c.width,c.height);x.fillStyle='#40856d';x.strokeStyle='#7db397';x.lineWidth=.6;
    for(const poly of polys){x.beginPath();poly.forEach(([lon,lat],i)=>{const px=(lon+180)/360*c.width,py=(90-lat)/180*c.height;i?x.lineTo(px,py):x.moveTo(px,py);});x.closePath();x.fill();x.stroke();}
    texture=x.getImageData(0,0,c.width,c.height);if(dialog.open)draw();
  }).catch(()=>{if(dialog.open&&!target)status.textContent=T('Fond cartographique indisponible ; le GPS reste utilisable.','Map background unavailable; GPS still works.');}).finally(()=>{loading=null;});}
  function draw(){
    const x=canvas.getContext('2d');if(!x)return;const w=canvas.width,h=canvas.height,r=170,cx=w/2,cy=h/2,rad=Math.PI/180,phi=center[0]*rad,lam=center[1]*rad;
    x.clearRect(0,0,w,h);x.fillStyle='#050b18';x.fillRect(0,0,w,h);
    const img=x.getImageData(0,0,w,h);
    for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
      const xx=u/r,yy=-v/r,q=xx*xx+yy*yy;if(q>1)continue;const z=Math.sqrt(1-q),lat=Math.asin(Math.max(-1,Math.min(1,z*Math.sin(phi)+yy*Math.cos(phi)))),lon=lam+Math.atan2(xx,z*Math.cos(phi)-yy*Math.sin(phi));
      let rr=26,gg=67,bb=92;if(texture){const tx=Math.floor(((lon/rad+180)%360+360)%360/360*texture.width),ty=Math.max(0,Math.min(texture.height-1,Math.floor((90-lat/rad)/180*texture.height)));const k=4*(ty*texture.width+tx);[rr,gg,bb]=[texture.data[k],texture.data[k+1],texture.data[k+2]];}
      const shade=.55+.45*z,idx=4*((cy+v)*w+cx+u);img.data[idx]=rr*shade;img.data[idx+1]=gg*shade;img.data[idx+2]=bb*shade;img.data[idx+3]=255;
    }
    x.putImageData(img,0,0);x.beginPath();x.arc(cx,cy,r,0,2*Math.PI);x.strokeStyle='#87dbfa';x.lineWidth=1.5;x.stroke();
    if(target){x.strokeStyle='#d9fff3';x.lineWidth=1.5;x.beginPath();x.arc(cx,cy,12,0,2*Math.PI);x.moveTo(cx-19,cy);x.lineTo(cx+19,cy);x.moveTo(cx,cy-19);x.lineTo(cx,cy+19);x.stroke();x.fillStyle='#fff';x.font='12px sans-serif';x.fillText(T('Destination','Destination'),cx+22,cy-13);}
  }
  translate();
})();