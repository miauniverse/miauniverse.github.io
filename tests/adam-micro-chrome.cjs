// Simulation locale de Web Speech API : aucun accès au micro, aucune requête réelle.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2]||__dirname+'/../adam/public-visio-secure.js','utf8');
let passed=0;
async function setup({ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',lang='fr',owner=true,legacy=false,abortEnds=true}={}){
 let now=0,id=0,greetings=0,questions=[],marks=[],instances=[],timers=new Map(),events={},docEvents={};
 const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const setTimeout=(fn,delay)=>{timers.set(++id,{fn,at:now+Number(delay||0)});return id};
 const clearTimeout=key=>timers.delete(key);
 async function advance(ms){const end=now+ms;await flush();let guard=0;while(true){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];if(!next)break;if(++guard>10000)throw Error('timer loop');now=next[1].at;timers.delete(next[0]);next[1].fn();await flush()}now=end;await flush()}
 const elements={};const by=name=>elements[name]??=( {dataset:{},attrs:{},value:'',textContent:'',open:false,setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},addEventListener(k,f){this[k+'Listener']=f},click(){this.onclick?.()},close(){this.open=false;this.closeListener?.()}} );
 const dialog=by('portrait'),mic=by('visioMic'),status=()=>by('visioStatus').textContent;
 dialog.open=true;
 class Recognition{
  constructor(){this.onaudiostart=null;this.onaudioend=null;instances.push(this)}
  start(){this.onstart?.()}
  abort(){this.aborted=true;if(abortEnds)setTimeout(()=>this.onend?.(),0)}
  audio(){this.onaudiostart?.()}
  audioEnd(){this.onaudioend?.()}
  end(){this.onend?.()}
  error(error){this.onerror?.({error})}
  result(text,final=true){const item=[{transcript:text,confidence:.95}];item.isFinal=final;this.onresult?.({results:[item]})}
 }
 const wav=new ArrayBuffer(46),v=new DataView(wav);
 function tag(i,s){for(const [j,c] of [...s].entries())v.setUint8(i+j,c.charCodeAt(0))}
 tag(0,'RIFF');v.setUint32(4,38,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,2,true);
 class Worker{postMessage(m){if(m.type==='connect')setTimeout(()=>this.onmessage?.({data:{type:'connected',language:m.language}}),0)} terminate(){}}
 const document={hidden:false,documentElement:{dataset:{adamAvatar:legacy?'3d':'orb'}},getElementById:by,addEventListener:(k,f)=>docEvents[k]=f};
 const window={SpeechRecognition:Recognition,adamLang:()=>lang,adamAccess:{credentials:async()=>({token:'fake'}),isVerifiedAdmin:()=>owner},adamPCM:{unlock(){},stop(){},play:async()=>{greetings++;return true}},adamDialogue:{stop(){}},adamDiagnostic:{mark:x=>marks.push(x)},addEventListener:(k,f)=>events[k]=f};
 const context={window,document,navigator:{userAgent:ua},location:{href:'https://example.test/adam/'},performance:{now:()=>now},setTimeout,clearTimeout,Worker,AbortController,URL,URLSearchParams,fetch:async()=>({ok:true,arrayBuffer:async()=>wav})};
 vm.runInNewContext(source,context);
 by('visioSend').onclick=()=>{questions.push(by('visioDraft').value);window.adamCall.beforeSend()};
 window.adamCall.begin();
 await advance(200);
 const current=()=>instances.at(-1), listening=()=>status().includes('écoute')&&(!/reprise|nouvelle|fin de|Reprise|Nouvelle/i.test(status()));
 return {by,mic,status,window,document,dialog,instances,current,advance,questions,marks,listening,greetings:()=>greetings,hide:()=>{document.hidden=true;docEvents.visibilitychange()},show:()=>{document.hidden=false;docEvents.visibilitychange()},finish:()=>window.adamCall.afterSend(window.adamCall.ticket())}
}
async function test(name,fn){try{await fn();passed++;console.log('PASS',name)}catch(e){console.error('FAIL',name,e.message);process.exitCode=1}}
(async()=>{
 await test('salutation : onstart ne confirme pas la capture, onaudiostart oui',async()=>{const h=await setup();assert.equal(h.greetings(),1);assert.equal(h.instances.length,1);assert.match(h.status(),/Ouverture/);assert.notEqual(h.mic.dataset.audioActive,'true');assert(!h.marks.includes('asr_listen'));h.current().audio();assert.equal(h.mic.dataset.audioActive,'true');assert.equal(h.status(),'Je t’écoute…');assert(h.marks.includes('asr_listen'))});
 await test('question, réponse et reprise sur le même appel',async()=>{const h=await setup(),first=h.current(),ticket=h.window.adamCall.ticket();first.audio();first.result('Quelle est la capitale de la France ?');await h.advance(1199);assert.equal(h.questions.length,0);await h.advance(1);assert.equal(h.questions.length,1);assert.equal(h.mic.dataset.audioActive,'false');h.finish();await h.advance(349);assert.equal(h.instances.length,1);await h.advance(1);assert.equal(h.instances.length,2);assert.equal(h.mic.dataset.audioActive,'false');first.audio();assert.notEqual(h.status(),'Je t’écoute…');h.current().audio();assert.equal(h.status(),'Je t’écoute…');assert(h.window.adamCall.current(ticket));assert.equal(h.greetings(),1)});
 await test('audioend + onend normal, sans écoute affichée pendant la transition',async()=>{const h=await setup();h.current().audio();h.current().audioEnd();assert.equal(h.mic.dataset.audioActive,'false');assert.match(h.status(),/Micro interrompu/);h.current().end();assert.match(h.status(),/Reprise/);await h.advance(400);assert.equal(h.instances.length,2);assert.match(h.status(),/Ouverture/);h.current().audio();assert.equal(h.status(),'Je t’écoute…');assert.equal(h.greetings(),1)});
 await test('onaudiostart absent : deux nouvelles tentatives puis arrêt honnête',async()=>{const h=await setup();await h.advance(8000*3+400*2);assert.equal(h.instances.length,3);assert.equal(h.mic.attrs['aria-pressed'],'false');assert.match(h.status(),/Micro non confirmé/);await h.advance(20000);assert.equal(h.instances.length,3);h.mic.click();await h.advance(0);assert.equal(h.instances.length,4);h.current().audio();assert.equal(h.status(),'Je t’écoute…');assert.equal(h.greetings(),1)});
 await test('audioend sans onend : reprise automatique sans nouvel accueil',async()=>{const h=await setup();h.current().audio();h.current().audioEnd();await h.advance(2499);assert.equal(h.instances.length,1);await h.advance(401);assert.equal(h.instances.length,2);h.current().audio();assert.equal(h.greetings(),1);assert.equal(h.status(),'Je t’écoute…')});
 await test('résultat final tardif après audioend conservé et envoyé une seule fois',async()=>{const h=await setup();h.current().audio();h.current().audioEnd();await h.advance(100);h.current().result('Quelle heure est-il ?');assert.notEqual(h.status(),'Je t’écoute…');await h.advance(1200);assert.deepEqual(h.questions,['Quelle heure est-il ?']);await h.advance(5000);assert.equal(h.questions.length,1)});
 await test('arrêt volontaire pendant ouverture : aucun redémarrage',async()=>{const h=await setup();h.mic.click();await h.advance(30000);assert.equal(h.instances.length,1);assert.equal(h.status(),'Micro coupé.');assert.equal(h.mic.dataset.audioActive,'false')});
 await test('permission refusée : pas de relance automatique',async()=>{const h=await setup();h.current().error('not-allowed');await h.advance(30000);assert.equal(h.instances.length,1);assert.match(h.status(),/Micro refusé/);assert.equal(h.mic.attrs['aria-pressed'],'false')});
 await test('propriétaire : pas de capture en arrière-plan, reprise au retour sans accueil',async()=>{const h=await setup();h.current().audio();h.hide();await h.advance(20000);assert.equal(h.instances.length,1);assert.equal(h.mic.dataset.audioActive,'false');h.show();await h.advance(350);assert.equal(h.instances.length,2);h.current().audio();assert.equal(h.greetings(),1);assert.equal(h.status(),'Je t’écoute…')});
 await test('micro volontairement coupé avant le changement de fenêtre',async()=>{const h=await setup();h.current().audio();h.mic.click();h.hide();h.show();await h.advance(20000);assert.equal(h.instances.length,1);assert.equal(h.mic.attrs['aria-pressed'],'false');h.mic.click();await h.advance(0);assert.equal(h.instances.length,2);h.current().audio();assert.equal(h.greetings(),1)});
 await test('visiteur : la page masquée ne réactive pas le micro',async()=>{const h=await setup({owner:false});h.current().audio();h.hide();h.show();await h.advance(20000);assert.equal(h.instances.length,1);assert.equal(h.mic.attrs['aria-pressed'],'false')});
 await test('raccrochage : aucun timer ne réouvre le micro',async()=>{const h=await setup();h.by('callEnd').click();await h.advance(20000);assert.equal(h.dialog.open,false);assert.equal(h.instances.length,1);assert.equal(h.mic.dataset.audioActive,'false')});
 await test('fins prématurées sans capture : limite de deux reprises',async()=>{const h=await setup();h.current().end();await h.advance(400);h.current().end();await h.advance(400);h.current().end();await h.advance(20000);assert.equal(h.instances.length,3);assert.equal(h.mic.attrs['aria-pressed'],'false');assert.match(h.status(),/Micro non confirmé/)});
 await test('ancienne instance bloquée : ne jamais ouvrir deux micros',async()=>{const h=await setup({abortEnds:false});await h.advance(15000);assert.equal(h.instances.length,1);assert.match(h.status(),/Reprise du micro indisponible/);assert.equal(h.mic.attrs['aria-pressed'],'false')});
 await test('Chrome Android : comportement actuel préservé',async()=>{const h=await setup({ua:'Mozilla/5.0 (Linux; Android 13) Chrome/131.0.0.0 Mobile Safari/537.36'});assert.equal(h.status(),'Je t’écoute…');await h.advance(30000);assert.equal(h.instances.length,1);assert.equal(h.mic.dataset.audioActive,undefined)});
 await test('réponse propriétaire masquée : ticket préservé, micro arrêté, reprise à la fin',async()=>{const h=await setup();h.current().audio();const ticket=h.window.adamCall.ticket();h.window.adamCall.beforeSend();assert(h.window.adamCall.keepResponseOnHidden());h.hide();await h.advance(5000);assert(h.window.adamCall.current(ticket));assert(h.window.adamCall.keepResponseOnHidden());assert.equal(h.mic.attrs['aria-pressed'],'false');assert.equal(h.instances.length,1);h.show();await h.advance(5000);assert.equal(h.instances.length,1);h.window.adamCall.afterSend(ticket);await h.advance(350);assert.equal(h.instances.length,2);h.current().audio();assert.equal(h.greetings(),1);assert.equal(h.status(),'Je t’écoute…')});
 await test('réponse terminée masquée : aucune écoute avant retour',async()=>{const h=await setup();h.current().audio();const ticket=h.window.adamCall.ticket();h.window.adamCall.beforeSend();h.hide();h.window.adamCall.afterSend(ticket);await h.advance(30000);assert.equal(h.instances.length,1);assert.equal(h.mic.attrs['aria-pressed'],'false');assert(!h.window.adamCall.keepResponseOnHidden());h.show();await h.advance(350);assert.equal(h.instances.length,2);h.current().audio();assert.equal(h.greetings(),1)});
 await test('raccrocher pendant réponse masquée invalide le ticket',async()=>{const h=await setup();h.current().audio();const ticket=h.window.adamCall.ticket();h.window.adamCall.beforeSend();h.hide();h.by('callEnd').click();h.show();h.window.adamCall.afterSend(ticket);await h.advance(30000);assert.equal(h.instances.length,1);assert(!h.window.adamCall.current(ticket));assert(!h.window.adamCall.keepResponseOnHidden());assert.equal(h.mic.attrs['aria-pressed'],'false')});
 await test('visiteur : la réponse est annulée quand page masquée',async()=>{const h=await setup({owner:false});const ticket=h.window.adamCall.ticket();h.window.adamCall.beforeSend();assert(!h.window.adamCall.keepResponseOnHidden());h.hide();assert(!h.window.adamCall.current(ticket));assert.equal(h.mic.attrs['aria-pressed'],'false')});
 console.log(passed+'/19 tests réussis');
})();
