'use strict';
// Local opt-in only: references to already received, validated PCM frames. No upload or storage.
function createReceivedPCMDiagnostic({allowed=()=>false,onChange=()=>{}}={}){
 let enabled=false,record=null,generation=0;const max=6000000;
 const clear=()=>{generation++;record=null;onChange();};
 return {setEnabled(value){enabled=value===true&&allowed();if(!enabled)clear();else onChange();},get enabled(){return enabled&&allowed();},get available(){return enabled&&allowed()&&!!record?.parts.length;},begin(){if(!enabled||!allowed())return null;record={id:++generation,parts:[],chars:0,complete:false,limited:false};onChange();return record.id;},
 push(id,data){if(!enabled||!allowed()||!record||id!==record.id||record.limited||typeof data!=='string')return;if(record.chars+data.length>max){record.limited=true;return;}record.parts.push(data);record.chars+=data.length;},
 finish(id,complete){if(record&&id===record.id&&enabled&&allowed()){record.complete=complete===true&&!record.limited;onChange();}},
 take(){if(!enabled||!allowed()||!record?.parts.length)return null;return {parts:record.parts.slice(),complete:record.complete,limited:record.limited};},clear(){enabled=false;clear();}};
}
function receivedPCMWav(parts){
 const decoded=parts.map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));const size=decoded.reduce((n,x)=>n+x.length,0);if(!size||size%2||size>4500000)throw Error('PCM invalide');
 const wav=new Uint8Array(44+size),v=new DataView(wav.buffer),tag=(i,s)=>[...s].forEach((c,j)=>wav[i+j]=c.charCodeAt(0));tag(0,'RIFF');v.setUint32(4,size+36,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,size,true);let offset=44;for(const x of decoded){wav.set(x,offset);offset+=x.length;}return wav;
}
if(typeof module!=='undefined')module.exports={createReceivedPCMDiagnostic,receivedPCMWav};
else(()=>{
 const query=new URLSearchParams(location.search);if(!['1','2'].includes(query.get('barge'))&&query.get('audioDiag')!=='1')return;
 const dialog=document.getElementById('portrait'),status=document.getElementById('visioStatus');if(!dialog||!status)return;
 const allowed=()=>dialog.open&&window.adamAccess?.isVerifiedAdmin?.()===true,box=document.createElement('div'),label=document.createElement('label'),check=document.createElement('input'),download=document.createElement('button');check.type='checkbox';label.append(check,document.createTextNode(' Diagnostic privé : conserver uniquement le dernier son reçu en RAM'));download.type='button';download.className='border';download.textContent='Télécharger le dernier PCM reçu (.wav)';box.append(label,download);status.insertAdjacentElement('afterend',box);
 let diagnostic;const refresh=()=>{box.hidden=!allowed();download.disabled=!diagnostic?.available;check.checked=diagnostic?.enabled===true;};diagnostic=createReceivedPCMDiagnostic({allowed,onChange:refresh});
 check.onchange=()=>diagnostic.setEnabled(check.checked);download.onclick=()=>{const r=diagnostic.take();if(!r)return;try{const url=URL.createObjectURL(new Blob([receivedPCMWav(r.parts)],{type:'audio/wav'}));const a=document.createElement('a');a.href=url;a.download='Adam-PCM-recu-'+(r.complete?'complet':'partiel')+'.wav';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{}};
 window.adamPCMDiagnostic=diagnostic;new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']});dialog.addEventListener('close',()=>diagnostic.clear());window.addEventListener('adam-account-cleared',()=>diagnostic.clear());window.addEventListener('adam-account-revalidated',refresh);window.addEventListener('pagehide',()=>diagnostic.clear());refresh();
})();
