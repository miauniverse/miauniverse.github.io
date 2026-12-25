'use strict';
(()=>{
 const by=id=>document.getElementById(id), frame=by('frame'), target=by('avatarAccueil'), dialog=by('portrait'), canvas=by('gl'), load=by('load3d');
 const marker=document.createComment('emplacement vue agrandie');
 frame.before(marker);target.append(frame);
 function place(){if(dialog.open){marker.after(frame)}else if(frame.parentNode!==target){target.append(frame)}}
 new MutationObserver(place).observe(dialog,{attributes:true,attributeFilter:['open']});dialog.addEventListener('close',place);
 let animated=false;
 const motion=()=>{if(!animated&&!canvas.hidden&&!document.hidden&&!by('intro').hidden&&!dialog.open&&!matchMedia('(prefers-reduced-motion: reduce)').matches){animated=true;by('motion').click()}};
 new MutationObserver(motion).observe(canvas,{attributes:true,attributeFilter:['hidden']});
 const begin=()=>{if(!document.hidden&&!load.disabled&&!load.hidden)load.click()};
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){if('requestIdleCallback' in window)requestIdleCallback(begin,{timeout:1500});else setTimeout(begin,500)}
})();