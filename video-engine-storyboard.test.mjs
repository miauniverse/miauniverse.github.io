import assert from 'node:assert/strict';
import {planLocal,validateStoryboard,applyStoryboard} from './video-engine-storyboard.js';
import {requestStoryboard} from './video-engine-agent.js';
const p=planLocal('Bonjour. Bienvenue.',3);
assert.equal(p.scenes.length,2);
assert.throws(()=>planLocal(''));
assert.throws(()=>validateStoryboard({scenes:[{title:'x',duration:7}]}));
assert.throws(()=>validateStoryboard({scenes:Array.from({length:20},()=>({title:'x',duration:10}))}));
const controls={script:{},duration:{},music:{}};
applyStoryboard(p,controls);
assert.equal(controls.script.value,'Bonjour.\nBienvenue.');
await assert.rejects(requestStoryboard({endpoint:'http://example.org',token:'test',prompt:'test'}));
const original=globalThis.fetch;
try{
 globalThis.fetch=async()=>new Response(JSON.stringify(p),{status:200});
 assert.deepEqual(await requestStoryboard({endpoint:'https://example.org',token:'test',prompt:'test'}),p);
 globalThis.fetch=async()=>new Response(JSON.stringify({scenes:[]}),{status:200});
 await assert.rejects(requestStoryboard({endpoint:'https://example.org',token:'test',prompt:'test'}));
}finally{globalThis.fetch=original}
console.log('8 assertions réussies');
