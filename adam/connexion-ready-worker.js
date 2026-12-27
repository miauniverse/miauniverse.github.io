'use strict';
// Private prototype: /ready must be implemented and verified on the relay first.
const endpoint='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/ready';let used=false,controller=null;
self.onmessage=async({data})=>{
 if(data?.type==='cancel'){controller?.abort();return;}
 if(used||data?.type!=='connect'||!['fr','en'].includes(data.language))return;
 used=true;const language=data.language;controller=new AbortController();const timer=setTimeout(()=>controller.abort(),3200);
 try{const response=await fetch(endpoint+'?language='+language,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(response.status!==200||!response.headers.get('content-type')?.includes('application/json'))throw Error('not_ready');
  const ready=await response.json();if(ready?.relay!==true||ready?.voice!==true||ready?.language!==language)throw Error('not_ready');
  self.postMessage({type:'connected',language});
 }catch{self.postMessage({type:'unavailable'});}finally{clearTimeout(timer);controller=null;}
};
