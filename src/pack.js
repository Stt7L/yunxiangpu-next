import { mountPackScene, mountCardScene, packDragAttitude } from './pack-scene.js?v=38';
// Draw from the current shared catalogue, without mutating it.
export function drawRecipePack(recipes,count=5,previous=[],random=Math.random){
 const unique=[...new Map(recipes.filter(r=>r&&typeof r.id==='string'&&r.id&&r.name).map(r=>[r.id,r])).values()];
 const n=Math.min(Math.max(0,Math.floor(count)),unique.length),last=new Set(previous);
 const fresh=unique.filter(r=>!last.has(r.id));
 const pool=(fresh.length>=n?fresh:unique).slice();
 for(let i=pool.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[pool[i],pool[j]]=[pool[j],pool[i]]}
 return pool.slice(0,n);
}

// Treat the entire card as one control, never a native draggable image or selectable text.
export function guardPackCard(card){
 let start=null,blocked=false;
 const prevent=e=>e.preventDefault();
 card.addEventListener('dragstart',prevent);
 card.addEventListener('contextmenu',prevent);
 card.addEventListener('selectstart',prevent);
 const movement=e=>{if(start&&e.pointerId===start.id&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>9)blocked=true};
 card.addEventListener('pointerdown',e=>{if(e.button!==0||e.isPrimary===false)return;blocked=false;start={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}},{passive:true});
 card.addEventListener('pointermove',movement,{passive:true});
 card.addEventListener('pointerup',e=>{if(!start||e.pointerId!==start.id)return;movement(e);if(e.timeStamp-start.time>=500)blocked=true;start=null},{passive:true});
 card.addEventListener('pointercancel',e=>{if(start&&e.pointerId===start.id){blocked=true;start=null}},{passive:true});
 // A swipe or held card is a tactile interaction, not a recipe-opening tap. Keyboard clicks still work.
 card.addEventListener('click',e=>{if(e.detail!==0&&blocked){e.preventDefault();e.stopImmediatePropagation()}blocked=false;start=null},{capture:true});
}

// Tilt only the card's inner layer, so pointer coordinates and layout stay stable.
export function bindPackInteractions(root,returnCard){
 const rail=root.querySelector('.pack-rail');
 if(!rail?.addEventListener)return;
 const cards=[...rail.querySelectorAll('.pack-card')],dots=[...root.querySelectorAll('[data-pack-index]')],counter=root.querySelector('.pack-position');
 const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let raf=0,active=null,point=null;
 function reset(card){if(!card)return;card.classList.remove('is-tilting');for(const k of ['--rx','--ry','--fx','--fy'])card.style.removeProperty(k)}
 function paint(){raf=0;if(!active||!point||reduced()||!active.isConnected)return;const rect=active.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const x=Math.max(-1,Math.min(1,(point.x-rect.left)/rect.width*2-1)),y=Math.max(-1,Math.min(1,(point.y-rect.top)/rect.height*2-1));
  active.classList.add('is-tilting');active.style.setProperty('--rx',(-y*9).toFixed(2)+'deg');active.style.setProperty('--ry',(x*11).toFixed(2)+'deg');active.style.setProperty('--fx',(x*40).toFixed(1)+'%');active.style.setProperty('--fy',(y*32).toFixed(1)+'%');
 }
 for(const card of cards){
  guardPackCard(card);
  const img=card.querySelector('.pack-card-image img');if(img){const fail=()=>{img.hidden=true};if(img.complete&&!img.naturalWidth)fail();else img.addEventListener('error',fail,{once:true})}
  const move=e=>{if(reduced())return;if(active!==card){reset(active);active=card}point={x:e.clientX,y:e.clientY};if(!raf)raf=requestAnimationFrame(paint)};
  const leave=()=>{if(active===card){active=null;point=null;if(raf){cancelAnimationFrame(raf);raf=0}}reset(card)};
  card.addEventListener('pointermove',move,{passive:true});card.addEventListener('pointerdown',move,{passive:true});card.addEventListener('pointerleave',leave,{passive:true});card.addEventListener('pointercancel',leave,{passive:true});card.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')leave()},{passive:true});
 }
 let index=-1,scrollFrame=0;
 function sync(){scrollFrame=0;const center=rail.getBoundingClientRect().left+rail.clientWidth/2;let next=0,distance=Infinity;cards.forEach((card,i)=>{const r=card.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-center);if(d<distance){distance=d;next=i}});if(next===index)return;index=next;cards.forEach((c,i)=>c.classList.toggle('is-centered',i===index));dots.forEach((dot,i)=>dot.setAttribute('aria-current',i===index?'true':'false'));if(counter)counter.textContent=(index+1)+' / '+cards.length}
 function go(i,instant=false){const card=cards[Math.max(0,Math.min(cards.length-1,i))];if(!card)return;rail.scrollTo({left:rail.scrollLeft+card.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-card.offsetWidth)/2,behavior:instant||reduced()?'auto':'smooth'})}
 dots.forEach((dot,i)=>dot.addEventListener('click',()=>go(i)));root.querySelector('.pack-prev')?.addEventListener('click',()=>go(index-1));root.querySelector('.pack-next')?.addEventListener('click',()=>go(index+1));
 rail.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft'].includes(e.key)||rail.classList.contains('is-dealing'))return
  e.preventDefault()
  const current=cards.indexOf(e.target)
  const next=Math.max(0,Math.min(cards.length-1,(current<0?index:current)+(e.key==='ArrowRight'?1:-1)))
  go(next);cards[next]?.focus({preventScroll:true})
 })
 rail.addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(sync)},{passive:true});const restore=cards.findIndex(c=>c.dataset.packId===returnCard);if(restore>=0)go(restore,true);sync();
}

// Gesture math is independent of the DOM and works with either touch or mouse.
export function tearProgress(startX,currentX,width){
 return width>0?Math.max(0,Math.min(1,(currentX-startX)/(width*.82))):0;
}
// The pouch body rotates on its own pointer capture; the separate seam is the only tear control.
export function bindPackRotation(unit,track,scene,isBusy){
 let pointer=null,x=0,y=0,width=1,height=1;
 const paint=(pitch,yaw,held)=>{scene?.orient(pitch,yaw,held);unit.style.setProperty('--pack-pitch',pitch+'rad');unit.style.setProperty('--pack-yaw',yaw+'rad');unit.classList.toggle('is-orienting',held)};
 const finish=e=>{if(pointer===null||e.pointerId!==pointer)return;const id=pointer;pointer=null;paint(0,0,false);try{if(unit.hasPointerCapture(id))unit.releasePointerCapture(id)}catch{}};
 unit.addEventListener('pointerdown',e=>{if(pointer!==null||isBusy()||e.button!==0||e.isPrimary===false||track.contains(e.target))return;e.preventDefault();pointer=e.pointerId;x=e.clientX;y=e.clientY;const r=unit.getBoundingClientRect();width=r.width;height=r.height;paint(0,0,true);try{unit.setPointerCapture(pointer)}catch{}});
 unit.addEventListener('pointermove',e=>{if(e.pointerId!==pointer)return;e.preventDefault();const [pitch,yaw]=packDragAttitude(e.clientX-x,e.clientY-y,width,height);paint(pitch,yaw,true)});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])unit.addEventListener(type,finish);
 for(const type of ['dragstart','contextmenu','selectstart'])unit.addEventListener(type,e=>e.preventDefault());
 return {active:()=>pointer!==null};
}
export function bindPackTear(root,onComplete){
 const track=root.querySelector('.pack-tear-track'),unit=root.querySelector('.pack-tear-unit'),hint=root.querySelector('.pack-tear-hint');
 if(!track?.addEventListener||!unit)return;
 const scene=mountPackScene(root,unit);
 if(!scene)unit.classList.add('is-2d');
 let pointer=null,startX=0,width=track.getBoundingClientRect().width,progress=0,done=false,raf=0;
 const rotation=bindPackRotation(unit,track,scene,()=>done||pointer!==null||progress>0);
 const paint=()=>{raf=0;if(!unit.isConnected)return;scene?.progress(progress);unit.style.setProperty('--tear-progress',String(progress));unit.style.setProperty('--tear-pct',Math.round(progress*100)+'%');track.setAttribute('aria-valuenow',String(Math.round(progress*100)));track.setAttribute('aria-valuetext',Math.round(progress*100)+'% 已撕开')};
 const update=(p)=>{progress=p;if(!raf)raf=requestAnimationFrame(paint)};
 const message=t=>{if(hint){hint.textContent=t;hint.dataset.idle=t.includes('向右划到底')?'true':'false'}};
 const reset=()=>{progress=0;scene?.setTearing(false);if(raf){cancelAnimationFrame(raf);raf=0}unit.classList.remove('is-tearing');paint();message('沿着卡包封口，向右划到底')};
 const complete=()=>{if(done)return;done=true;scene?.setTearing(true);progress=1;if(raf){cancelAnimationFrame(raf);raf=0}paint();unit.classList.remove('is-tearing');unit.classList.add('is-torn');track.setAttribute('aria-disabled','true');message('正在拆包…');const launch=handoff=>{if(unit.isConnected)onComplete(handoff);else handoff?.dispose?.()};if(scene)scene.open(launch);else if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)launch();else setTimeout(launch,237)};
 track.addEventListener('pointerdown',e=>{if(done||pointer!==null||rotation.active()||e.isPrimary===false||e.button!==0||track.getAttribute('aria-disabled')==='true')return;e.preventDefault();pointer=e.pointerId;scene?.setTearing(true);startX=e.clientX;width=track.getBoundingClientRect().width;unit.classList.add('is-tearing');message('继续向右划开封口');try{track.setPointerCapture(pointer)}catch{};update(0)});
 track.addEventListener('pointermove',e=>{if(done||e.pointerId!==pointer)return;update(tearProgress(startX,e.clientX,width))});
 track.addEventListener('pointerup',e=>{if(e.pointerId!==pointer||done)return;progress=tearProgress(startX,e.clientX,width);const p=pointer;pointer=null;try{if(track.hasPointerCapture(p))track.releasePointerCapture(p)}catch{};if(progress>=.9)complete();else reset()});
 const cancel=e=>{if(e.pointerId!==pointer)return;pointer=null;if(!done)reset()};
 track.addEventListener('pointercancel',cancel);track.addEventListener('lostpointercapture',cancel);
 track.addEventListener('keydown',e=>{if(done||pointer!==null||rotation.active()||track.getAttribute('aria-disabled')==='true')return;if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();width=track.getBoundingClientRect().width;const next=e.key==='End'?1:e.key==='Home'?0:Math.max(0,Math.min(1,progress+(e.key==='ArrowRight'?.2:-.2)));if(next>0){scene?.setTearing(true);unit.classList.add('is-tearing')}update(next);if(next>=.99)complete();else if(next>0)message('继续向右划开封口');else reset()});
}

// All five cards share a single rise. On touch devices the user controls the rail.
export function playPackReveal(root,onFinish,handoff){
 const stage=root.querySelector('.pack-drawn.pack-reveal'),rail=root.querySelector('.pack-rail')
 if(!stage?.addEventListener||!rail?.addEventListener){handoff?.dispose?.();onFinish?.();return}
 const cards=[...rail.querySelectorAll('.pack-card')],draw=root.querySelector('.pack-draw-btn')
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
 let scene,finished=false
 function finish(){
  if(finished)return;finished=true
  scene?.dispose()
  if(!stage.isConnected)return
  stage.classList.remove('pack-reveal','is-webgl-deal','is-continuous-deal')
  rail.classList.remove('is-dealing')
  for(const card of cards){card.disabled=false;card.removeAttribute('aria-hidden');card.classList.remove('is-revealed')}
  stage.querySelector('.pack-burst')?.remove();stage.querySelector('.pack-opening-art')?.remove()
  const status=stage.querySelector('.pack-reveal-count')
  if(status)status.textContent='已抽取 '+cards.length+' 张食谱卡'
  const title=stage.querySelector('h3'),desc=stage.querySelector('.pack-stage-intro p')
  if(title)title.textContent='今日灵感'
  if(desc)desc.textContent='选一道喜欢的，看看怎么做'
  if(draw){draw.disabled=false;const label=draw.querySelector('span');if(label)label.textContent='再开一包'}
  onFinish?.()
 }
 if(reduced||!cards.length||!cards[0].animate){handoff?.dispose?.();finish();return}
 rail.classList.add('is-dealing')
 const mobile=rail.scrollWidth>rail.clientWidth+2,lead=mobile?0:Math.floor((cards.length-1)/2)
 const spread=()=>{
  if(!stage.isConnected||finished){scene?.dispose();return}
  const boxes=cards.map(c=>c.getBoundingClientRect()),mid=boxes[lead].left+boxes[lead].width/2
  const animations=[],ease='cubic-bezier(.22,.76,.2,1)'
  for(let i=0;i<cards.length;i++){
   const c=cards[i],b=boxes[i],d=i-lead,delta=mid-b.left-b.width/2
   c.classList.add('is-revealed')
   if(mobile&&i>1)continue
   const origin=scene&&i===lead?'none':'translate3d('+delta+'px,'+(scene?12:38)+'px,0) rotate('+d*4+'deg) scale('+(scene ? .91 : .68)+')'
   const rise=!scene&&!d
   const motion=rise?[{transform:origin},{transform:'translate3d(0,-11%,0) rotate(-5deg) scale(.84)',offset:.46},{transform:'translate3d(0,0,0) scale(1)'}]:[{opacity:!d?1:0,transform:origin},{opacity:1,offset:.33},{opacity:1,transform:'none'}]
   animations.push(c.animate(motion,{duration:rise?535:455,delay:Math.abs(d)*42,easing:ease,fill:'backwards'}))
   const inner=c.querySelector('.pack-card-flip')
   animations.push(inner.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(184deg)',offset:.16},{transform:'rotateY(-4deg)',offset:.87},{transform:'rotateY(0deg)'}],{duration:540,delay:Math.abs(d)*55+(scene?30:305),easing:'cubic-bezier(.39,0,.22,1)',fill:'backwards'}))
  }
  Promise.all(animations.map(a=>a.finished)).then(finish,finish)
 }
 if(handoff?.engine){
   scene=mountCardScene(root,stage,cards,handoff)
   if(scene){
    stage.classList.add('is-webgl-deal','is-continuous-deal')
    scene.deal(lead,spread);return
   }
 }else handoff?.dispose?.()
 spread()
}
