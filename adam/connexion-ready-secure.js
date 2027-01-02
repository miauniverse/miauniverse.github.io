'use strict';
// Private prototype: /ready must be implemented and verified on the relay first.
const endpoint='https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/ready';let used=false,controller=null;
self.onmessage=async({data})=>{
 if(data?.type==='cancel'){controller?.abort();return;}
 if(used||data?.type!=='connect'||!['fr','en'].includes(data.language))return;
 const a=data.auth;if(typeof a?.token!=='string'||!/^[A-Za-z0-9._-]{100,8192}$/.test(a.token)){self.postMessage({type:'unavailable'});return;}const headers={'Content-Type':'application/json',Authorization:'Bearer '+a.token,...(typeof a.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(a.adminSession)?{'X-Admin-Session':a.adminSession}:{})};used=true;const language=data.language;controller=new AbortController();const timer=setTimeout(()=>controller.abort(),language==='fr'&&data.retry===true?9000:3200);
 try{const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';const response=await fetch(endpoint+'?language='+language,{method:'POST',headers,body:JSON.stringify({action:'greeting-claim',timezone,audible:data.audible!==false}),cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(language==='fr'&&response.status!==200){
   self.postMessage({type:'unavailable',status:response.status});return;
  }
  if(response.status!==200||!response.headers.get('content-type')?.includes('application/json'))throw Error('not_ready');
  const ready=await response.json();if(ready?.relay!==true||ready?.voice!==true||ready?.language!==language)throw Error('not_ready');
  if(!['full','return','none'].includes(ready.greeting))throw Error('greeting_not_ready');const marcIntro=ready.marcIntro===true&&language==='fr'&&a.scope==='admin'&&typeof a.adminSession==='string'&&/^[a-f0-9]{64}$/i.test(a.adminSession);self.postMessage({type:'connected',language,greeting:ready.greeting,marcIntro,...(ready.greeting==='return'&&typeof ready.greetingAudio==='string'&&ready.greetingAudio.length<=(marcIntro?666668:533336)?{greetingAudio:ready.greetingAudio}:{})});
 }catch(e){self.postMessage({type:'unavailable',reason:controller.signal.aborted?'timeout':e instanceof TypeError?'network':'invalid'});}finally{clearTimeout(timer);controller=null;}
};
