'use strict';
// Ajout réversible d'un bord partagé par triangle. Les UV source restent intacts.
function levres(src,idx){
 const n=src.length/8,extra=[],faces=[],fond=[],indices=idx.slice(),moves=[],seams=new Map();
 const curve=[-.111,.357,-.087,.358,-.072,.360,-.064,.362,-.052,.367,-.040,.371,-.030,.373,-.018,.373,-.004,.372,.006,.372,.018,.374,.031,.376,.042,.377,.052,.377,.064,.375,.077,.372,.105,.367];
 function line(x){for(let i=2;i<curve.length;i+=2)if(x<=curve[i])return curve[i-1]+(curve[i+1]-curve[i-1])*(x-curve[i-2])/(curve[i]-curve[i-2]);return .367}
 const width=x=>Math.max(0,1-((x+.002)/.096)**2)**1.55;
 const dist=i=>src[i*8+1]-line(src[i*8]);
 for(let i=0;i<n;i++){
 const x=src[i*8],y=src[i*8+1],z=src[i*8+2];
 if(Math.abs(x)>.1||y<.265||y>.46||z<.21)continue;
 const d=dist(i),f=width(x)*Math.max(0,1-(d/(d>0?.048:.074))**2)**2;
 if(f)moves.push([i,f*(d>=0?.002:-.010)]);
 }
 function edge(a,b){
 if(a>b)[a,b]=[b,a];let key=a*n+b;if(seams.has(key))return seams.get(key);
 let t=dist(a)/(dist(a)-dist(b)),v=Array.from({length:8},(_,k)=>src[a*8+k]*(1-t)+src[b*8+k]*t),w=width(v[0]);
 const id=n+extra.length/8;
 for(let k=0;k<5;k++){extra.push(...v);if(k>=2)extra[extra.length-2]=-1;
 moves.push([id+k,w*[.002,-.010,.002,-.010,-.004][k],k===4?-.007*w:0])}
 seams.set(key,id);return id
 }
 for(let i=0;i<idx.length;i+=3){
 let a=idx[i],x=src[a*8],y=src[a*8+1];if(Math.abs(x)>.115||y<.33||y>.41||src[a*8+2]<.22)continue;
 const ids=[a,idx[i+1],idx[i+2]],sides=[[],[]],cuts=[];
 for(let j=0;j<3;j++){let v=ids[j],u=ids[(j+1)%3],side=+(dist(v)<0);sides[side].push(v);
 if(side!==+(dist(u)<0)){let k=edge(v,u);cuts.push(k);sides[0].push(k);sides[1].push(k+1)}}
 if(cuts.length!==2)continue;
 const [l,r]=cuts;
 for(let side of sides)for(let k=2;k<side.length;k++)faces.push(side[0],side[k-1],side[k]);
 indices[i+1]=indices[i+2]=a;
 for(let k of [2,3])fond.push(l+k,r+k,l+4,l+4,r+k,r+4)
 }
 const v=new Float32Array(src.length+extra.length);v.set(src);v.set(extra,src.length);
 const ix=new Uint32Array(idx.length+faces.length+fond.length);ix.set(indices);ix.set(faces,idx.length);ix.set(fond,idx.length+faces.length);
 return {v,ix,n,body:ix.length-fond.length,moves,apply(value){
 const t=Math.max(0,Math.min(1,value));
 for(const [i,y,z=0] of moves){const k=i*8,j=k-src.length;
 v[k+1]=(j<0?src[k+1]:extra[j+1])+t*y;v[k+2]=(j<0?src[k+2]:extra[j+2])+t*z}
 }}
}
if(typeof module!=='undefined')module.exports=levres;
