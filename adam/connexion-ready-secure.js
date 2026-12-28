'use strict';
// Private prototype: /ready must be implemented and verified on the relay first.
const endpoint='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/ready';let used=false,controller=null;
self.onmessage=async({data})=>{
 if(data?.type==='cancel'){controller?.abort();return;}
 if(used||data?.type!=='connect'||!['fr','en'].includes(data.language))return;
 const a=data.auth;if(typeof a?.token!=='string'||!/^[A-Za-z0-9._-]{100,8192}$/.test(a.token)){self.postMessage({type:'unavailable'});return;}const headers={Authorization:'Bearer '+a.token,...(typeof a.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(a.adminSession)?{'X-Admin-Session':a.adminSession}:{})};used=true;const language=data.language;controller=new AbortController();const timer=setTimeout(()=>controller.abort(),3200);
 try{const response=await fetch(endpoint+'?language='+language,{method:'GET',headers,cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(response.status!==200||!response.headers.get('content-type')?.includes('application/json'))throw Error('not_ready');
  const ready=await response.json();if(ready?.relay!==true||ready?.voice!==true||ready?.language!==language)throw Error('not_ready');
  self.postMessage({type:'connected',language});
 }catch{self.postMessage({type:'unavailable'});}finally{clearTimeout(timer);controller=null;}
};
