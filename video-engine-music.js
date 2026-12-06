import {audioBufferToWav} from './video-engine-audio.js';
// Original procedural instrumental soundtrack, no samples or network.
export async function generateMusic({duration=30,mood='calm',volume=.25}={}){
 if(!Number.isFinite(duration)||duration<1||duration>120)throw new Error('Durée : 1 à 120 secondes');
 if(!['calm','cinematic','dynamic'].includes(mood)||!Number.isFinite(volume)||volume<0||volume>1)throw new Error('Paramètres invalides');
 const rate=44100,ctx=new OfflineAudioContext(2,Math.ceil(duration*rate),rate);
 const master=ctx.createGain();master.gain.value=volume;master.connect(ctx.destination);
 const beat=60/({calm:72,cinematic:90,dynamic:120}[mood]);
 const chords=[[48,55,60,64],[45,52,57,60],[41,48,53,57],[43,50,55,59]];
 function note(midi,start,len,level,type){
  if(start>=duration)return;
  len=Math.min(len,duration-start);if(len<.02)return;
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.value=440*2**((midi-69)/12);
  gain.gain.setValueAtTime(0,start);
  gain.gain.linearRampToValueAtTime(level,start+Math.min(.08,len/3));
  gain.gain.linearRampToValueAtTime(0,start+len);
  osc.connect(gain);gain.connect(master);osc.start(start);osc.stop(start+len);
 }
 for(let bar=0;bar*4*beat<duration;bar++){
  const t=bar*4*beat,chord=chords[bar%4];
  chord.forEach(n=>note(n,t,4*beat,.12,'sine'));
  for(let k=0;k<8;k++)note(chord[(k+bar)%4]+12,t+k*beat/2,beat*.48,.12,'triangle');
  if(mood!=='calm')for(let k=0;k<4;k++)note(chord[0]-12,t+k*beat,beat*.4,.15,'sine');
 }
 return audioBufferToWav(await ctx.startRendering());
}
