/* One continuous sample clock. PCM from Pocket, 24 kHz mono. */
class AdamPCMProcessor extends AudioWorkletProcessor {
 constructor(options){super();const p=options.processorOptions||{};this.initial=Math.round(24000*(p.bufferSeconds||.45));this.refill=16800;this.ring=new Float32Array(24000*90+4096);this.read=0;this.write=0;this.available=0;this.phase=0;this.ratio=24000/sampleRate;this.playing=false;this.started=false;this.ended=false;this.stopped=false;this.reported=false;this.gaps=0;this.received=0;this.consumed=0;this.rendered=0;
  this.port.onmessage=({data})=>{if(this.stopped)return;if(data?.type==='pcm'){const a=data.samples;if(!(a instanceof Float32Array)||a.length>this.ring.length-this.available){this.stopped=true;this.port.postMessage({type:'error',message:'File audio saturée'});return;}for(let i=0;i<a.length;i++){this.ring[this.write]=a[i];this.write=(this.write+1)%this.ring.length;}this.available+=a.length;this.received+=a.length;}else if(data?.type==='end'){this.ended=true;}else if(data?.type==='stop'){this.stopped=true;}};
 }
 finish(){if(!this.reported){this.reported=true;this.port.postMessage({type:'ended',gaps:this.gaps,totalSamples:this.consumed,received:this.received,rendered:this.rendered});}}
 process(_inputs,outputs){const output=outputs[0];if(!output?.length)return !this.stopped;for(const c of output)c.fill(0);if(this.stopped)return false;const channel=output[0];
  for(let i=0;i<channel.length;i++){
   if(!this.playing){const need=this.started?this.refill:this.initial;if(!this.ended&&this.available<need)break;if(!this.available){if(this.ended)this.finish();break;}this.playing=true;if(!this.started){this.started=true;this.port.postMessage({type:'started'});}}
   if(!this.available){if(this.ended)this.finish();else{this.playing=false;this.gaps++;}break;}
   const consume=Math.floor(this.phase+this.ratio);if(!this.ended&&this.available<Math.max(2,consume+1)){this.playing=false;this.gaps++;break;}
   const x=this.ring[this.read],y=this.available>1?this.ring[(this.read+1)%this.ring.length]:x;channel[i]=x+(y-x)*this.phase;this.rendered++;
   const step=Math.min(this.available,consume);this.phase+=this.ratio-consume;this.read=(this.read+step)%this.ring.length;this.available-=step;this.consumed+=step;
   if(this.ended&&!this.available){this.finish();break;}
  }
  for(let c=1;c<output.length;c++)output[c].set(channel);return !this.reported;
 }
}
registerProcessor('adam-pcm-continuous',AdamPCMProcessor);
