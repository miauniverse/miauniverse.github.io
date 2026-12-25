'use strict';
(()=>{const el=id=>document.getElementById(id),d=el('portrait');
el('openCamera').onclick=()=>{if(d.open)return;d.classList.add('floating-call');el('visioNotice').hidden=false;d.show();el('openCamera').setAttribute('aria-expanded','true');window.adamCall?.begin();};
el('portrait').addEventListener('close',()=>{d.classList.remove('large','floating-call');el('visioNotice').hidden=true;el('openCamera').setAttribute('aria-expanded','false');});
})();
