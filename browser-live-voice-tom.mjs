import {firstReplyGuard} from './first-reply-guard-tom.mjs';
import {playPcmMls} from './pcm-player.mjs';
import {audioResponse} from './mux.mjs?v=20261226-pocket';

// The page creates exactly one instance per answer. Current speech remains the fallback.
export function liveVoiceSession({context,onPlaybackStarted,onPlaybackDone,onPlaybackError,onGap,existingSpeech,stopExisting,waitMs=500}) {
 const stop=new AbortController();
 let controller=null,playing=null,ready=false,ending=false,received=0;
 const queue=new ReadableStream({start(c){controller=c;},cancel(){controller=null;}});
 const guard=firstReplyGuard({
  waitMs,startExisting:existingSpeech,stopExisting,stopServer:()=>{
   stop.abort();
   if(controller){try{controller.close();}catch{}controller=null;}
  },
  startServer:(block,{claim})=>{
   if(!controller||ending)return;
   if(!playing){
    // Claim only at the instant a nonempty audio block is scheduled, not when headers arrive.
    const dest=context.createAnalyser();
    dest.connect(context.destination);
    playing=playPcmMls(audioResponse(queue),context,{
     signal:stop.signal,connectTo:dest,onGap,
     claimStart:claim,onStart:(_t,ctx)=>{ready=true;onPlaybackStarted?.(dest,ctx);}
    }).catch(()=>{if(!stop.signal.aborted){if(guard.route==="server")onPlaybackError?.();else guard.serverFailed();}}).finally(()=>{
     dest.disconnect();if(ready)onPlaybackDone?.();
    });
   }
   received+=block.byteLength;
   if(received>24000*2*45){guard.serverFailed();return;}
   controller.enqueue(block);
  }
 });
 return {
  answerText:guard.answerText,
  audio(base64){
   if(typeof base64!=='string'||base64.length>5500)return;
   try{const b=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));if(b.length&&b.length%2===0)guard.offerAudio(b);}catch{guard.serverFailed();}
  },
  audioError(){if(guard.route==="server")onPlaybackError?.();else guard.serverFailed();},
  end(){
   ending=true;if(controller){try{controller.close();}catch{}controller=null;}
   if(!playing)guard.serverFailed();
   return playing??Promise.resolve();
  },
  stop:guard.stop,
  get route(){return guard.route;}
 };
}
