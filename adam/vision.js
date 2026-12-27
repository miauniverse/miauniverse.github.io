'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const c=el('gl'),info=el('info3d'),slider=el('yaw');
 function fallback(){
  c.hidden=true;el('avatarLoading').hidden=true;const still=el('still');if(!still.getAttribute('src'))still.src='portrait.png';still.hidden=false;el('rotate').hidden=true;
  el('load3d').hidden=true;
  info.textContent='Vue 3D indisponible sur cet appareil. Rendu Blender affiché. Recharger la page pour réessayer.';
 }
 c.addEventListener('webglcontextlost',fallback);
 function data(){
  return new Promise((resolve,reject)=>{
   if(typeof Worker!=='function'){Promise.all([dataLocal(),weightsLocal()]).then(([mesh,ctrl])=>resolve({...mesh,ctrl}),reject);return;}
   let worker;try{worker=new Worker('./mesh-worker.js?v=20261227-lazy-v2');}catch(e){reject(e);return}
   let done=false;const finish=(error,mesh)=>{if(done)return;done=true;clearTimeout(timer);worker.terminate();error?reject(error):resolve(mesh)};
   const timer=setTimeout(()=>finish(Error('Chargement du buste trop long')),120000);
   worker.onmessage=({data})=>{if(data?.error)finish(Error(data.error));else if(data?.mesh)finish(null,data.mesh);else finish(Error('Buste illisible'))};
   worker.onerror=()=>finish(Error('Chargement du buste interrompu'));
   worker.onmessageerror=()=>finish(Error('Buste illisible'));
   worker.postMessage({type:'load'});
  });
 }
 async function dataLocal(){
  const parts=[];
  for(const name of ['buste-01.txt','buste-02.txt','buste-03.txt','buste-04.txt']){
   const response=await fetch(name);if(!response.ok)throw Error('buste indisponible');
   parts.push(await response.text());
  }
  const str=parts.join('');if(str.length!==36633012)throw Error('données incomplètes');
  let i=0;
  const stream=new ReadableStream({pull(ctrl){
   if(i>=str.length){ctrl.close();return}
   const chunk=str.slice(i,i+65536);i+=65536;
   if(Uint8Array.fromBase64){ctrl.enqueue(Uint8Array.fromBase64(chunk));return}
   const part=atob(chunk);
   const dest=new Uint8Array(part.length);
   for(let k=0;k<part.length;k++)dest[k]=part.charCodeAt(k);
   ctrl.enqueue(dest);
  }});
  const reader=stream.pipeThrough(new DecompressionStream('gzip')).getReader();
  const raw=new Uint8Array(64381806);let offset=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   raw.set(value,offset);offset+=value.byteLength;
  }
  if(offset!==raw.length)throw Error('données incomplètes');
  return unpack(raw);
 }
 function unpack(raw){
  const v=1201505,count=5959698,start=v*32;
  const vertex=new Uint32Array(8*v);
  for(let k=0;k<8;k++){
   const a=k*4*v;
   for(let i=0;i<v;i++)vertex[8*i+k]=raw[a+i]|raw[a+v+i]<<8|raw[a+2*v+i]<<16|raw[a+3*v+i]<<24;
  }
  // Réutiliser les octets déjà décodés pour les indices.
  const indices=new Uint32Array(raw.buffer,0,count);
  let next=0;
  for(let i=0;i<count;i++){
   const a=start+i;
   const d=(raw[a]|raw[a+count]<<8|raw[a+2*count]<<16|raw[a+3*count]<<24)>>>0;
   if(d>next)throw Error('index');
   indices[i]=d===0?next++:next-d;
  }
  if(next!==v)throw Error('sommets');
  return {vertex,indices,jpeg:raw.subarray(start+count*4)};
 }
 async function weightsLocal(){
  const response=await fetch('poids.js?v=20261225-original');if(!response.ok)throw Error('poids indisponibles');
  const match=/^window\.poidsMarc="([A-Za-z0-9+/=]+)";\s*$/.exec(await response.text());
  if(!match)throw Error('poids invalides');
  const raw=atob(match[1]),bytes=Uint8Array.from(raw,x=>x.charCodeAt(0));
  if(!bytes.length||bytes.length%32)throw Error('poids incomplets');
  return new Float32Array(bytes.buffer);
 }
 function program(gl){
  const prog=gl.createProgram();
  function add(type,src){
   const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('shader');
   gl.attachShader(prog,shader);gl.deleteShader(shader);
  }
  add(gl.VERTEX_SHADER,`#version 300 es
   layout(location=0) in vec3 position;
   layout(location=1) in vec3 normal;
   layout(location=2) in vec2 uv;
   layout(location=3) in vec2 delta; uniform float amplitude; uniform vec2 yaw;
   uniform vec2 rigid;
   uniform float head;
   out vec3 n;
   out vec2 tex;
   out vec3 sourcePoint;
   vec3 rotateView(vec3 p){
    float ca=yaw.x,sa=yaw.y;
    float z=-sa*p.x+ca*p.z;
    return vec3(ca*p.x+sa*p.z,0.990268*p.y+0.139173*z,-0.139173*p.y+0.990268*z);
   }
   void main(){
    vec2 cs=rigid;
    if(head!=0.0 && position.y<0.401){
     float front=smoothstep(-0.02,0.25,position.z);
     float low=mix(0.30,0.095,front);
     float a=head*smoothstep(low,low+0.10,position.y);
     cs=vec2(cos(a),sin(a));
    }
    mat3 R=mat3(cs.x,0.,-cs.y,0.,1.,0.,cs.y,0.,cs.x);
    vec3 v=rotateView(R*(position+vec3(0.,delta*amplitude))-vec3(0.,0.565,0.));
    gl_Position=vec4(v.xy/0.4325,-v.z,1.);
    n=rotateView(R*normal);tex=uv;sourcePoint=position;
   }`);
  add(gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;
   in vec3 n;in vec2 tex;
   in vec3 sourcePoint;
   uniform sampler2D albedo;
   out vec4 color;
   float cloth(vec3 pos,float r){
    return 1.-smoothstep(.8*r,1.35*r,distance(sourcePoint,pos));
   }
   void main(){
    if(tex.x<-.5){color=vec4(.19,.064,.071,1.);return;} vec3 N=normalize(n);
    vec3 C=texture(albedo,tex).rgb;
    float mask=cloth(vec3(-.1984,.2162,-.004),.0064)
              +cloth(vec3(-.1897,.1988,.0119),.0042)
              +cloth(vec3(-.1941,.1814,.0236),.0063);
    C=mix(C,texture(albedo,tex+vec2(11.,-19.)/4096.).rgb,clamp(mask,0.,1.));
    float key=max(0.,dot(N,normalize(vec3(-0.55,0.72,1.))));
    float fill=max(0.,dot(N,normalize(vec3(0.75,0.35,0.65))));
    float rim=max(0.,dot(N,normalize(vec3(0.7,0.5,-0.65))));
    vec3 lit=C*(vec3(.59)+key*vec3(.40,.37,.35)+fill*vec3(.18,.21,.23))+vec3(.07,.17,.16)*rim;
    color=vec4(lit,1.);
   }`);
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('link');
  gl.useProgram(prog);return prog;
 }
 async function setup(){
  const gl=c.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl||!globalThis.DecompressionStream)throw Error('capacité');
  const pr=program(gl);
  const mesh=await data(),count=mesh.indices.length;


 const surface=levres(new Float32Array(mesh.vertex.buffer),mesh.indices),amp=gl.getUniformLocation(pr,'amplitude');
 const original=gl.createBuffer(),alternate=gl.createBuffer();
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,alternate);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,surface.ix,gl.STATIC_DRAW);
 const delta=new Float32Array(surface.v.length/4);
 for(const [i,y,z=0] of surface.moves){delta[i*2]=y;delta[i*2+1]=z}
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,delta,gl.STATIC_DRAW);
 gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,2,gl.FLOAT,false,0,0);
 let amount=0;
 function ouvertureGPU(t){amount=t;gl.uniform1f(amp,t);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,t?alternate:original);draw()}
 const vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,surface.v,gl.DYNAMIC_DRAW);
 const ctrl=mesh.ctrl;mesh.ctrl=null;
 const positions=new Float32Array(mesh.vertex.buffer),base=new Float32Array(ctrl.length/8*3);
 for(let i=0;i<ctrl.length;i+=8){let j=ctrl[i]*8;base.set(positions.subarray(j,j+3),i/8*3)}
 function pose(angle,round,stretch){
  for(let i=0;i<ctrl.length;i+=8){
   const j=8*ctrl[i],a=ctrl[i+1]*angle,c=Math.cos(a),s=Math.sin(a);
   for(let k=0;k<3;k++)positions[j+k]=base[i/8*3+k]+round*ctrl[i+2+k]+stretch*ctrl[i+5+k];
   if(angle){const y=positions[j+1]-.44,z=positions[j+2]+.025;
   positions[j+1]=.44+c*y-s*z;positions[j+2]=-.025+s*y+c*z}
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);draw()
 }
 el('rond').onclick=()=>pose(.033,.16,0);el('tendu').onclick=()=>pose(.018,0,.2);el('repos').onclick=()=>pose(0,0,0);
 el('portrait').addEventListener('close',el('repos').onclick);

  for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,32,i*12)}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,original);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  const blob=new Blob([mesh.jpeg],{type:'image/jpeg'});
  mesh.vertex=mesh.indices=mesh.jpeg=null;
  const bitmap=await createImageBitmap(blob,{imageOrientation:'none'});
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
  bitmap.close();gl.generateMipmap(gl.TEXTURE_2D);
  gl.enable(gl.DEPTH_TEST);gl.viewport(0,0,c.width,c.height);
  const angle=gl.getUniformLocation(pr,'yaw'),rigid=gl.getUniformLocation(pr,'rigid');
  const head=gl.getUniformLocation(pr,'head');
  function draw(turn=0){
   gl.uniform1f(head,turn);
   const y=Number(slider.value)*Math.PI/180;
   gl.uniform2f(angle,Math.cos(y),Math.sin(y));
   gl.uniform2f(rigid,Math.cos(turn),Math.sin(turn));
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.drawElements(gl.TRIANGLES,amount?surface.ix.length:count,gl.UNSIGNED_INT,0);
   el('angle').textContent=slider.value+'°';return true;
  }
  let wait=false;
  let raf=null;
  const stop=()=>{
   if(raf!==null)cancelAnimationFrame(raf);
   raf=null;el('motion').textContent='Essai de tête · 6 s';draw();
  };
  slider.oninput=()=>{if(raf!==null)stop();if(!wait){wait=true;requestAnimationFrame(()=>{wait=false;draw()})}};
  el('centre').onclick=()=>{slider.value='0';stop()};
  el('portrait').addEventListener('close',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  el('motion').onclick=()=>{
   if(raf!==null){stop();return}
   slider.value='0';el('motion').textContent='Arrêter';
   const start=performance.now();let last=-Infinity;
   function step(now){
    const u=Math.min(1,Math.max(0,(now-start)/6000));
    if(u>=1||(!el('portrait').open&&el('intro').hidden)||document.hidden){stop();return}
    if(now-last<32){raf=requestAnimationFrame(step);return}
    last=now;
    const sine=Math.sin(2*Math.PI*u);
    if(!draw(2*Math.PI/180*sine*Math.abs(sine))){cancelAnimationFrame(raf);raf=null;return}
    raf=requestAnimationFrame(step);
   }
   raf=requestAnimationFrame(step);
  };

  const stopSon=parole(el,ouvertureGPU);
  for(const name of ['rond','tendu','repos']){const fn=el(name).onclick;el(name).onclick=()=>{stopSon();fn()}}
  el('ouvrirBouche').onclick=()=>{el('repos').onclick();ouvertureGPU(1)};
  for(const name of ['jouer','moteurAudio']){const fn=el(name).onclick;el(name).onclick=()=>{el('repos').onclick();return fn()}}
  draw();if(gl.getError()!==gl.NO_ERROR){fallback();return}
  el('still').hidden=true;el('avatarLoading').hidden=true;c.hidden=false;el('load3d').hidden=true;el('rotate').hidden=false;
  info.textContent='Buste original · éclairage WebGL simplifié. Vue et essai de tête à la demande.';
 }
 el('load3d').onclick=async()=>{
  el('load3d').disabled=true;info.textContent='Lecture du buste sur cet appareil…';
  try{await setup()}catch{fallback()}
 };
})();
