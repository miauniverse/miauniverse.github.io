// Pick a single audible route per answer, and never retry the chat request here.
// The current site voice is allowed as a fallback only before server audio starts.
export function firstReplyGuard({startServer,stopServer=()=>{},startExisting,stopExisting=()=>{},waitMs=500,timers={set:(fn,ms)=>setTimeout(fn,ms),clear:id=>clearTimeout(id)}}) {
 if(!Number.isFinite(waitMs)||waitMs<0)throw new TypeError('Invalid playback deadline');
 let state='pending', words='', timer=null;
 function clear(){if(timer!==null){timers.clear(timer);timer=null;}}
 function chooseExisting(){
  if(state!=='pending')return;
  clear();
  state='existing';
  stopServer();
  if(words)startExisting(words);
 }
 function claimServer(){
  if(state!=='pending')return false;
  clear();state='server';stopExisting();
  return true;
 }
 return {
  // Only actual generated answer text, never interim microphone data.
  answerText(text){
   if(state==='stopped')return;
   const had=Boolean(words);
   words=typeof text==='string'?text.trim():'';
   if(!had&&words&&state==='pending'){
    // Start the fallback timer only once we have something meaningful to read.
    timer=timers.set(chooseExisting,waitMs);
   } else if(!had&&words&&state==='existing')startExisting(words);
  },
  offerAudio(block){
   if((state==='pending'||state==='server')&&block?.byteLength)startServer(block,{claim:()=>state==='server'||claimServer()});
  },
  serverFailed(){if(state==='pending')chooseExisting();},
  stop(){
   if(state==='stopped')return;
   clear();state='stopped';words='';
   stopServer();stopExisting();
  },
  get route(){return state;}
 };
}
