// Motion is deliberately opt-in: content remains visible when APIs or motion are disabled.
export const motionAllowed=()=>!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const activeMotion=new WeakMap(), observers=new WeakMap(), numericFrames=new WeakMap();
export function playMotion(el,frames,options={}){
  if(!el?.animate||!motionAllowed())return null;
  activeMotion.get(el)?.cancel();
  const anim=el.animate(frames,{duration:240,easing:'cubic-bezier(.2,.75,.25,1)',fill:'none',...options});
  activeMotion.set(el,anim);return anim;
}
export function cancelMotion(el){if(el)activeMotion.get(el)?.cancel()}
export function spring(el){return playMotion(el,[{transform:'scale(.94)'},{transform:'scale(1.045)',offset:.58},{transform:'scale(1)'}],{duration:220})}
export function revealIn(root,scroll=null){
  if(!root?.querySelectorAll)return;
  observers.get(root)?.disconnect();
  // A visible page already crossfades as a whole. Do not simultaneously move its children.
  const list=[...root.querySelectorAll('.recipe-card,.recipe-row,.price-card,.settings-card,.detail-section,.cost-panel,.cook-step')].filter(e=>!e.closest('.marquee-copy,.featured-marquee'));
  if(!motionAllowed()||typeof IntersectionObserver==='undefined')return;
  const view=scroll?.getBoundingClientRect?.(),bottom=view?.bottom??globalThis.innerHeight,top=view?.top??0;
  const pending=list.filter(e=>{const b=e.getBoundingClientRect();return b.top>=bottom||b.bottom<=top});
  const observer=new IntersectionObserver(entries=>{
    let i=0;for(const {target,isIntersecting} of entries){if(!isIntersecting)continue;observer.unobserve(target);playMotion(target,[{opacity:.82,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,delay:Math.min(i++*18,54)})}
  },{root:scroll,threshold:.05,rootMargin:'0px 0px 28px 0px'});
  observers.set(root,observer);pending.forEach(e=>observer.observe(e));
}
export function stopReveal(root){observers.get(root)?.disconnect()}
export function prepareImages(root){
  for(const img of root?.querySelectorAll?.('.recipe-cover img,.detail-cover img,.hero-art img')||[]){
    const box=img.parentElement;if(!box)continue;
    const done=()=>{box.classList.remove('image-pending');if(img.naturalWidth)playMotion(img,[{opacity:.7},{opacity:1}],{duration:200})};
    const fail=()=>{box.classList.remove('image-pending');box.classList.add('image-failed');img.hidden=true};
    if(img.complete){if(!img.naturalWidth)fail();continue}
    box.classList.add('image-pending');img.addEventListener('load',done,{once:true});img.addEventListener('error',fail,{once:true});
  }
}
export function numberSnapshot(root){
  return new Map([...root?.querySelectorAll?.('[data-num-key]')||[]].map(e=>[e.dataset.numKey,Number(e.dataset.currentValue??e.dataset.number)]));
}
export function animateValue(el,to,format,from){
  if(!el||!Number.isFinite(to))return;
  const old=Number(el.dataset.currentValue);const start=Number.isFinite(from)?from:Number.isFinite(old)?old:to;
  const run={};numericFrames.set(el,run);
  const set=v=>{el.dataset.currentValue=String(v);el.textContent=format(v)};
  if(!motionAllowed()||typeof performance==='undefined'||typeof requestAnimationFrame==='undefined'||Math.abs(start-to)<.00001){set(to);return}
  const t=performance.now();set(start);
  function tick(now){if(numericFrames.get(el)!==run||el.isConnected===false)return;const p=Math.min(1,Math.max(0,(now-t)/320));set(p===1?to:start+(to-start)*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
}
export function animateNumbers(root,previous,formats,initial=false){
  for(const el of root?.querySelectorAll?.('[data-number]')||[]){
    if(!['total','footer-total'].includes(el.dataset.numKey))continue;
    const to=Number(el.dataset.number),format=formats[el.dataset.numFormat];if(!format)continue;
    animateValue(el,to,format,previous?.get(el.dataset.numKey)??(initial?0:to));
  }
}
export function startMarquee(root){
  const rail=root?.querySelector?.('.featured-marquee'),group=rail?.querySelector?.('.marquee-group');
  if(!rail||!group||!rail.addEventListener||!motionAllowed()||typeof IntersectionObserver==='undefined')return;
  let visible=false,paused=false,hold=0,last=0,frame=0,remainder=0;
  const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;last=0};
  const tick=t=>{frame=0;if(!rail.isConnected){observer.disconnect();return}if(!visible||document.hidden){last=0;return}
    if(!paused&&t>hold&&last){const span=group.offsetWidth+12;if(span>0&&rail.scrollWidth>rail.clientWidth){remainder+=Math.min(t-last,40)*.024;const dx=Math.floor(remainder);if(dx){rail.scrollLeft+=dx;remainder-=dx}if(rail.scrollLeft>=span)rail.scrollLeft-=span}}
    last=t;frame=requestAnimationFrame(tick)};
  const run=()=>{if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(tick)};
  const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting;if(visible)run();else stop()});
  observer.observe(rail);
  rail.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')paused=true});
  rail.addEventListener('pointerleave',()=>{paused=false;hold=performance.now()+1400});
  rail.addEventListener('pointerdown',()=>{paused=true});rail.addEventListener('pointerup',()=>{paused=false;hold=performance.now()+3500});rail.addEventListener('pointercancel',()=>{paused=false;hold=performance.now()+3500});
  rail.addEventListener('focusin',()=>paused=true);rail.addEventListener('focusout',()=>{paused=false;hold=performance.now()+1600});
  rail.addEventListener('wheel',()=>{hold=performance.now()+3000},{passive:true});
  const vis=()=>{if(!rail.isConnected){document.removeEventListener('visibilitychange',vis);observer.disconnect();stop();return}if(document.hidden)stop();else run()};document.addEventListener('visibilitychange',vis);
}
