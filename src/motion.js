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
let marqueeCleanup=null;
export function startMarquee(root){
 marqueeCleanup?.();marqueeCleanup=null;
 const rail=root?.querySelector?.('.featured-marquee'),group=rail?.querySelector?.('.marquee-group'),track=rail?.querySelector?.('.marquee-track');
 if(!rail||!group||!track?.animate||!motionAllowed()||typeof IntersectionObserver==='undefined')return;
 let animation=null,span=0,duration=0,visible=false,hold=false,hover=false,focus=false,timer=0;
 const listeners=[];const on=(target,event,cb,opts)=>{target.addEventListener(event,cb,opts);listeners.push([target,event,cb,opts])};
 const sync=()=>{if(!animation)return;if(visible&&!document.hidden&&!hold&&!hover&&!focus)animation.play();else animation.pause()};
 const resume=()=>{clearTimeout(timer);timer=setTimeout(()=>{hold=false;foldScroll();sync()},1900)};
 const foldScroll=()=>{if(!animation||!span||!rail.scrollLeft)return;animation.currentTime=((Number(animation.currentTime)||0)+rail.scrollLeft*duration/span)%duration;rail.scrollLeft=0};
 const measure=()=>{const n=group.getBoundingClientRect().width+12;if(!n||rail.scrollWidth<=rail.clientWidth)return;const prev=span&&animation?((Number(animation.currentTime)||0)%duration)/duration:0;animation?.cancel();span=n;duration=n/.040;animation=track.animate([{transform:'translate3d(0,0,0)'},{transform:'translate3d(-'+span+'px,0,0)'}],{duration,easing:'linear',iterations:Infinity});animation.currentTime=prev*duration;sync()};
 const observer=new IntersectionObserver(entries=>{visible=!!entries[0]?.isIntersecting;sync()});observer.observe(rail);
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;resize?.observe(group);measure();
 on(rail,'pointerenter',e=>{if(e.pointerType==='mouse'){hover=true;sync()}});on(rail,'pointerleave',()=>{hover=false;sync()});
 on(rail,'pointerdown',()=>{hold=true;sync()});on(rail,'pointerup',resume);on(rail,'pointercancel',resume);on(rail,'touchend',resume,{passive:true});
 on(rail,'focusin',()=>{focus=true;sync()});on(rail,'focusout',()=>{focus=false;resume()});
 on(rail,'wheel',()=>{hold=true;sync();resume()},{passive:true});on(document,'visibilitychange',sync);
 marqueeCleanup=()=>{clearTimeout(timer);animation?.cancel();observer.disconnect();resize?.disconnect();for(const [t,e,c,o] of listeners)t.removeEventListener(e,c,o)};
}
