// The dock is outside the scrolling view. Keep one glass selection lens alive
// as pages change, including when a drag is cancelled by the OS.
export function bindGlassDock(dock,select){
 if(!dock?.addEventListener||dock.dataset.bound)return
 dock.dataset.bound='1'
 let pointer=null,startX,startY,frame=0,index,drag=false,x=0,blocked=0
 const tabs=Array.from(dock.querySelectorAll('button'))
 function paint(){
  frame=0
  dock.style.setProperty('--dock-x',x+'px')
  tabs.forEach((b,i)=>b.classList.toggle('is-aimed',i===index))
 }
 function move(e){
  if(pointer!==e.pointerId)return
  const dx=Math.abs(e.clientX-startX)
  if(!drag&&dx<6)return
  if(!drag&&Math.abs(e.clientY-startY)>dx){end(e,false);return}
  if(!drag){drag=true;dock.setPointerCapture?.(pointer);dock.classList.add('aiming')}
  const pos=tabs[0].getBoundingClientRect(),step=pos.width
  x=Math.max(0,Math.min((tabs.length-1)*step,e.clientX-pos.left-step/2))
  index=Math.round(x/step)
  if(!frame)frame=requestAnimationFrame(paint)
 }
 function end(e,commit){
  if(e.pointerId!==pointer)return
  pointer=null
  if(frame){cancelAnimationFrame(frame);frame=0}
  if(drag){
   blocked=performance.now()+350
   const b=dock.getBoundingClientRect()
   if(commit&&e.clientY>b.top-44&&e.clientY<b.bottom+44)select(tabs[index].dataset.page)
  }
  drag=false
  dock.classList.remove('aiming','held')
  tabs.forEach(b=>b.classList.remove('is-aimed'))
  dock.style.removeProperty('--dock-x')
 }
 dock.addEventListener('pointerdown',e=>{
  if(pointer!=null||e.button!==0||!e.isPrimary)return
  blocked=0;pointer=e.pointerId;startX=e.clientX;startY=e.clientY
  dock.classList.add('held')
 })
 dock.addEventListener('pointermove',move)
 dock.addEventListener('pointerup',e=>end(e,true))
 dock.addEventListener('pointercancel',e=>end(e,false))
 dock.addEventListener('lostpointercapture',e=>{if(e.target===dock)end(e,false)})
 dock.addEventListener('pointerleave',e=>{if(!drag)end(e,false)})
 dock.addEventListener('click',e=>{if(e.detail&&performance.now()<blocked){e.preventDefault();e.stopPropagation()}},true)
}
export function bindTastePull(root){
 const panel=root?.querySelector?.('.taste-host'),button=panel?.querySelector?.('button')
 if(!button?.addEventListener||!root.style)return ()=>{}
 let gesture=null,open=false,frame=0,height=0
 const size=()=>Math.round(Math.min(222,Math.max(164,root.clientWidth*.48)))
 function paint(){
  frame=0
  root.style.setProperty('--taste-height',height+'px')
  root.style.setProperty('--taste-view',Math.min(1,height/(size()*.64)))
 }
 function settle(show){
  open=show
  if(frame)cancelAnimationFrame(frame)
  root.classList.remove('pulling')
  height=open?size():0;paint()
  panel.classList.toggle('expanded',open)
  button.setAttribute('aria-expanded',String(open))
  panel.querySelector('.taste-cloud')?.setAttribute('aria-hidden',String(!open))
 }
 function start(e){
  if(gesture||window.scrollY>1||document.body.classList.contains('modal-open')||e.touches.length!==1)return
  const t=e.touches[0]
  gesture={x:t.clientX,y:t.clientY,started:false}
 }
 function move(e){
  if(!gesture)return
  if(e.touches.length!==1||!e.cancelable){cancel();return}
  const t=e.touches[0],dy=t.clientY-gesture.y,dx=t.clientX-gesture.x
  if(!gesture.started){
   if(Math.max(Math.abs(dx),Math.abs(dy))<4)return
   if(window.scrollY>1||Math.abs(dx)>Math.abs(dy)||(!open&&dy<0)){gesture=null;return}
   gesture.started=true
   root.classList.add('pulling')
  }
  e.preventDefault()
  const range=size(),p=(open?range:0)+dy*.83
  height=Math.max(0,p<range?p:range+Math.min(27,(p-range)*.15))
  if(!frame)frame=requestAnimationFrame(paint)
 }
 function finish(){
  if(gesture?.started)settle(height>size()*(open ? .79 : .32))
  gesture=null
 }
 function cancel(){if(gesture?.started)settle(open);gesture=null}
 function resize(){if(open&&!gesture)settle(true)}
 const toggle=()=>settle(!open)
 button.addEventListener('click',toggle)
 root.addEventListener('touchstart',start,{passive:true})
 root.addEventListener('touchmove',move,{passive:false})
 root.addEventListener('touchend',finish)
 root.addEventListener('touchcancel',cancel)
 window.addEventListener('resize',resize)
 return ()=>{
  if(frame)cancelAnimationFrame(frame)
  button.removeEventListener('click',toggle)
  root.removeEventListener('touchstart',start)
  root.removeEventListener('touchmove',move)
  root.removeEventListener('touchend',finish)
  root.removeEventListener('touchcancel',cancel)
  window.removeEventListener('resize',resize)
  root.classList.remove('pulling')
  root.style.removeProperty('--taste-height')
  root.style.removeProperty('--taste-view')
 }
}
// Support Safari's nonstandard gesture events without blocking page scroll,
// normal input, OS text sizing, or keyboard zoom in the desktop browser.
export function guardTouchZoom(){
 if(!('ontouchstart' in window)&&!(navigator.maxTouchPoints>0))return
 const prevent=e=>{if(e.cancelable)e.preventDefault()}
 document.addEventListener('gesturestart',prevent,{passive:false})
 document.addEventListener('gesturechange',prevent,{passive:false})
 document.addEventListener('touchmove',e=>{if(e.touches.length>1)prevent(e)},{passive:false})
}
