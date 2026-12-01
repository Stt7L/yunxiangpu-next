// Draw from the current shared catalogue, without mutating it.
export function drawRecipePack(recipes,count=5,previous=[],random=Math.random){
 const unique=[...new Map(recipes.filter(r=>r&&typeof r.id==='string'&&r.id&&r.name).map(r=>[r.id,r])).values()];
 const n=Math.min(Math.max(0,Math.floor(count)),unique.length),last=new Set(previous);
 const fresh=unique.filter(r=>!last.has(r.id));
 const pool=(fresh.length>=n?fresh:unique).slice();
 for(let i=pool.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[pool[i],pool[j]]=[pool[j],pool[i]]}
 return pool.slice(0,n);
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
  const img=card.querySelector('.pack-card-image img');if(img){const fail=()=>{img.hidden=true};if(img.complete&&!img.naturalWidth)fail();else img.addEventListener('error',fail,{once:true})}
  const move=e=>{if(reduced())return;if(active!==card){reset(active);active=card}point={x:e.clientX,y:e.clientY};if(!raf)raf=requestAnimationFrame(paint)};
  const leave=()=>{if(active===card){active=null;point=null;if(raf){cancelAnimationFrame(raf);raf=0}}reset(card)};
  card.addEventListener('pointermove',move,{passive:true});card.addEventListener('pointerdown',move,{passive:true});card.addEventListener('pointerleave',leave,{passive:true});card.addEventListener('pointercancel',leave,{passive:true});card.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')leave()},{passive:true});
 }
 let index=-1,scrollFrame=0;
 function sync(){scrollFrame=0;const center=rail.getBoundingClientRect().left+rail.clientWidth/2;let next=0,distance=Infinity;cards.forEach((card,i)=>{const r=card.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-center);if(d<distance){distance=d;next=i}});if(next===index)return;index=next;dots.forEach((dot,i)=>dot.setAttribute('aria-current',i===index?'true':'false'));if(counter)counter.textContent=(index+1)+' / '+cards.length}
 function go(i,instant=false){const card=cards[Math.max(0,Math.min(cards.length-1,i))];if(!card)return;rail.scrollTo({left:rail.scrollLeft+card.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-card.offsetWidth)/2,behavior:instant||reduced()?'auto':'smooth'})}
 dots.forEach((dot,i)=>dot.addEventListener('click',()=>go(i)));root.querySelector('.pack-prev')?.addEventListener('click',()=>go(index-1));root.querySelector('.pack-next')?.addEventListener('click',()=>go(index+1));
 rail.addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(sync)},{passive:true});const restore=cards.findIndex(c=>c.dataset.packId===returnCard);if(restore>=0)go(restore,true);sync();
}
