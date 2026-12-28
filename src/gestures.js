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
// Fixed-time steps in CSS pixels. Radius reflects the ink inside each transparent tile.
export function tasteBodies(count,width,height){
 const result=[],main=Math.min(width*.17,height*.405)
 for(let i=0;i<count;i++){
  const k=i-1,side=k%2===0?-1:1,row=Math.floor(k/6)
  const r=i?Math.min(width*.058,height*.154)*[1,.97,.85,1.12,.95,.86,1.12,.9][k%8]:main
  const x=i?width*(.5+side*(.215+(Math.floor(k/2)%3)*.107+(row%2)*.03)):width*.5
  result.push({x,y:i?-r-2*row*r*1.35-((i*19)%33):-main,r,inv:1/(r*r),vx:i?side*(16+Math.sin(i*1.4)*52):4,vy:i?0:width*.67,angle:i?Math.sin(i*2.3)*.86:-.24,spin:i?Math.sin(i*4)*2:.3})
 }
 return result
}
export function stepTaste(bodies,w,h,held=null){
 const dt=1/120
 for(const b of bodies){
  if(held===b)continue
  b.vy+=dt*1850
  b.y+=b.vy*dt;b.x+=b.vx*dt
  b.angle+=b.spin*dt;b.spin*=.98
  // The lead sticker can rock on impact, but its count should settle upright.
  if(b===bodies[0])b.angle+=(-.17-b.angle)*9*dt
 }
 for(let k=0;k<5;k++){
  for(let i=0;i<bodies.length;i++){
   const a=bodies[i]
   for(let j=0;j<i;j++){
    const b=bodies[j],dx=b.x-a.x,dy=b.y-a.y,sum=a.r+b.r
    if(dx*dx+dy*dy>=sum*sum)continue
    const dist=Math.hypot(dx,dy),nx=dist?dx/dist:1,ny=dist?dy/dist:0
    const ma=a===held?0:a.inv,mb=b===held?0:b.inv,f=ma/(ma+mb),penetration=sum-dist
    a.x-=nx*penetration*f;a.y-=ny*penetration*f
    b.x+=nx*penetration*(1-f);b.y+=ny*penetration*(1-f)
    const speed=nx*(b.vx-a.vx)+ny*(b.vy-a.vy)
    if(speed<0){
     const impulse=Math.min(900,-speed*(speed<-95?1.34:1))
     a.vx-=nx*impulse*f;a.vy-=ny*impulse*f
     b.vx+=nx*impulse*(1-f);b.vy+=ny*impulse*(1-f)
     if(speed<-70){a.spin+=nx*impulse*f*.006;b.spin-=nx*impulse*(1-f)*.006}
     else {a.vx*=.976;b.vx*=.976}
    }
   }
  }
  for(const b of bodies){
   if(held===b)continue
   if(b.x<b.r||b.x>w-b.r){
    b.x=Math.max(b.r,Math.min(w-b.r,b.x))
    b.vx=(b.x<=b.r?1:-1)*Math.abs(b.vx)*.42
   }
   if(b.y>h-b.r){
    b.y=h-b.r;b.vy=b.vy>92?-b.vy*.35:0
    b.vx*=.85;b.spin=b.vx/b.r*.72
   }
  }
 }
}
function tastePlayground(stage){
 if(!stage?.children?.length)return {}
 const pieces=[stage.lastElementChild,...[...stage.children].slice(0,-1)],reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 let width=0,height=0,bodies=[],raf=0,last=0,acc=0,elapsed=0,still=0,drag=null,shown=false
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
 function paint(){
  bodies.forEach((b,i)=>{
   const el=pieces[i],r=b.r*1.22
   el.style.transform='translate3d('+(b.x-r).toFixed(2)+'px,'+(b.y-r).toFixed(2)+'px,0) rotate('+b.angle.toFixed(3)+'rad)'
  })
 }
 function frame(now){
  raf=0
  if(!stage.isConnected||!shown)return
  const dt=Math.min(100,Math.max(0,now-last));acc+=dt;elapsed+=dt;last=now
  while(acc>=1000/120){stepTaste(bodies,width,height,drag?.body);acc-=1000/120}
  paint()
  still=!drag&&Math.abs(bodies[0].angle+.17)<.02&&bodies.every(b=>Math.abs(b.vy)<21&&Math.abs(b.vx)<4&&Math.abs(b.spin)<.25)?still+1:0
  if(still<16&&(drag||elapsed<3000))raf=requestAnimationFrame(frame)
 }
 function wake(){
  still=0;elapsed=0
  if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}
 }
 function show(visible){
  if(!visible){shown=false;drag=null;cancelAnimationFrame(raf);raf=0;return}
  const w=stage.clientWidth,h=stage.clientHeight
  if(w<20||h<10||shown&&w===width&&h===height)return
  shown=true;width=w;height=h;drag=null;acc=0
  bodies=tasteBodies(pieces.length,w,h)
  bodies.forEach((b,i)=>pieces[i].style.width=pieces[i].style.height=b.r*2.44+'px')
  if(reduced.matches)for(let i=0;i<340;i++)stepTaste(bodies,w,h)
  else wake()
  paint()
 }
 function grab(e){
  if(!shown||drag||!e.isPrimary||e.button!==0||reduced.matches)return
  const index=pieces.indexOf(e.target.closest('.taste-dot,.taste-main'))
  if(index<0)return
  e.preventDefault()
  const body=bodies[index]
  stage.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,body,dx:body.x-e.clientX,dy:body.y-e.clientY,time:e.timeStamp}
  body.vx=body.vy=body.spin=0;wake()
 }
 function move(e){
  if(drag?.id!==e.pointerId)return
  const b=drag.body,dt=Math.max(.012,(e.timeStamp-drag.time)/1000)
  const x=clamp(e.clientX+drag.dx,b.r,width-b.r),y=clamp(e.clientY+drag.dy,b.r,height-b.r)
  b.vx=clamp((x-b.x)/dt,-745,745);b.vy=clamp((y-b.y)/dt,-560,630)
  b.angle+=(x-b.x)/b.r*.18
  b.x=x;b.y=y;drag.time=e.timeStamp
 }
 function drop(e){
  if(drag?.id!==e.pointerId)return
  const b=drag.body
  if(e.timeStamp-drag.time>72||e.type!=='pointerup')b.vx=b.vy=0
  b.spin=b.vx*.007;drag=null;wake()
 }
 const events={pointerdown:grab,pointermove:move,pointerup:drop,pointercancel:drop,lostpointercapture:drop}
 for(const [name,fn] of Object.entries(events))stage.addEventListener(name,fn)
 return {show,destroy(){show(false);for(const [name,fn] of Object.entries(events))stage.removeEventListener(name,fn)}}
}


export function bindTastePull(root){
 const panel=root?.querySelector?.('.taste-host'),button=panel?.querySelector?.('button')
 if(!button?.addEventListener||!root.style)return ()=>{}
 const playground=tastePlayground(panel.querySelector('.taste-parade'))
 let gesture=null,open=false,frame=0,height=0
 const size=()=>Math.round(Math.min(222,Math.max(164,root.clientWidth*.48)))
 function paint(){
  frame=0
  root.style.setProperty('--taste-height',height+'px')
  root.style.setProperty('--taste-size',size()+'px')
  if(height>6)playground.show?.(true)
  root.style.setProperty('--taste-view',Math.min(1,height/(size()*.64)))
 }
 function settle(show){
  open=show
  if(frame)cancelAnimationFrame(frame)
  root.classList.remove('pulling')
  height=open?size():0;paint()
  if(!open)playground.show?.(false)
  panel.classList.toggle('expanded',open)
  button.setAttribute('aria-expanded',String(open))
  panel.querySelector('.taste-cloud')?.setAttribute('aria-hidden',String(!open))
 }
 function start(e){
  if(e.target?.closest?.('.taste-dot,.taste-main')||gesture||window.scrollY>1||document.body.classList.contains('modal-open')||e.touches.length!==1)return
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
  root.style.removeProperty('--taste-size')
  playground.destroy?.()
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
