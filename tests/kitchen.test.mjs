import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync,existsSync } from 'node:fs'
import { clockSeconds,clockText,clockLimit,stepClocks,kitchenFlavor,tasteSummary,collectionNames,earnedSeal } from '../src/kitchen.js'
import { defaultState,backupState,parseBackup,sanitizeState } from '../src/core.js'
import { bindTastePull,bindGlassDock,tasteBodies,stepTaste } from '../src/gestures.js'

test('计时精确到秒，支持跨小时、前导零和无效区间检查',()=>{
 assert.equal(clockSeconds(['01','12','09']),4329)
 assert.equal(clockText(4329),'01:12:09')
 assert.equal(clockText(0),'00:00')
 assert.equal(clockText(59.2),'01:00')
 assert.equal(clockText(3599),'59:59')
 assert.equal(clockText(3600),'01:00:00')
 assert.equal(clockSeconds([99,59,59]),clockLimit)
 for(const fields of [[100,0,0],[-1,1,0],[0,60,0],[1,2,'60'],[1,'-3',0],[0,1.5,0],[1,2]])assert.equal(clockSeconds(fields),null)
})
test('同一步里的温度、份数与分钟区间没有混在一起',()=>{
 assert.deepEqual(stepClocks('150度 20-25分钟'),[1200,1500])
 assert.deepEqual(stepClocks('上火180，下火160，20转10'),[])
 assert.deepEqual(stepClocks('炖 1 小时 15 分钟，再焖 20 秒'),[4500,20])
 assert.deepEqual(stepClocks('醒发半小时，烤 １０ 分钟'),[1800,600])
 assert.deepEqual(stepClocks('5min 30s, 2 hours'),[330,7200])
 assert.deepEqual(stepClocks('30克，倒入 2 个碗'),[])
 assert.deepEqual(stepClocks('打到8分发，牛排煎到5分熟'),[])
})
test('口味统计只取传入的配方，保留自定义分类；无分类时按菜名判断',()=>{
 assert.deepEqual(tasteSummary([]),[])
 const recipes=[{category:'面包',name:'咖啡蛋糕'},{name:'红烧排骨',category:'其他'},{name:'吐司'},{category:'妈妈的菜',name:'西红柿炒鸡蛋'}]
 const summary=tasteSummary(recipes)
 assert.deepEqual(summary[0],{name:'面包',count:2,food:0})
 assert.equal(summary[1].food,3)
 assert.equal(summary[2].name,'妈妈的菜')
 assert.equal(kitchenFlavor({name:'芝士蛋糕'}).badge,1)
 assert.equal(kitchenFlavor({name:'南瓜浓汤'}).badge,4)
 assert.equal(kitchenFlavor({name:'奶茶'}).badge,5)
 assert.equal(tasteSummary(recipes.slice(1))[0].name,'家常菜')
})
test('同一食谱第五次达成主厨，徽章备份可恢复，旧版记录不丢失',()=>{
 const rec={id:'bread01',category:'面包',name:'吐司'}
 const record={id:'test1',name:'吐司',recipeId:'bread01',stepCount:3,mode:'steps',factor:1,at:'2026-12-26T03:00:00Z'}
 const previous=[record,record,record,{...record,recipeId:'bread02'}]
 assert.equal(earnedSeal(rec,previous),0)
 assert.equal(earnedSeal(rec,[...previous,record]),8)
 const state=defaultState()
 state.milestones=[record,{...record,id:'test2',badge:0},{...record,id:'test3',badge:8},{...record,id:'test4',badge:27}]
 for(const recovered of [parseBackup(backupState(state)),sanitizeState(state)]){
  assert.deepEqual(recovered.milestones.map(m=>m.badge),[undefined,0,8,undefined])
 }
 assert.equal(new Set(collectionNames).size,9)
})
test('手机按下拉距离展开和收起，普通滚动不拦截，离开页面时注销监听',()=>{
 const fake=()=>({handlers:{},style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){this.handlers[k]=f},removeEventListener(k){delete this.handlers[k]},setAttribute(k,v){this[k]=v}})
 const old=[globalThis.window,globalThis.document,globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]
 try{
  globalThis.window={...fake(),scrollY:0}
  globalThis.document={body:{classList:{contains:()=>false}}}
  globalThis.requestAnimationFrame=f=>{f();return 1}
  globalThis.cancelAnimationFrame=()=>{}
  const button=fake(),panel={...fake(),querySelector:()=>button},root={...fake(),clientWidth:390,querySelector:()=>panel}
  const remove=bindTastePull(root)
  const pull=dy=>{
   let prevented=false
   root.handlers.touchstart({touches:[{clientX:150,clientY:120}]})
   root.handlers.touchmove({touches:[{clientX:150,clientY:120+dy}],cancelable:true,preventDefault(){prevented=true}})
   root.handlers.touchend()
   return prevented
  }
  assert.equal(pull(-90),false)
  assert.equal(pull(144),true)
  assert.equal(button['aria-expanded'],'true')
  assert.equal(pull(-120),true)
  assert.equal(button['aria-expanded'],'false')
  window.scrollY=56
  assert.equal(pull(130),false)
  remove()
  assert.deepEqual(Object.keys(root.handlers),[])
  assert.deepEqual(Object.keys(window.handlers),[])
 }finally{
  ;[globalThis.window,globalThis.document,globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=old
 }
})
test('导航镜片支持滑动选择，取消手势不改变页面',()=>{
 const events={},pages=[]
 const controls=['home','recipes','discover','me'].map(page=>({dataset:{page},getBoundingClientRect:()=>({left:10,width:90}),classList:{remove(){},toggle(){}}}))
 const dock={dataset:{},querySelectorAll:()=>controls,getBoundingClientRect:()=>({top:700,bottom:765}),addEventListener:(k,f)=>{events[k]=f},style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){}}}
 const old=[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]
 try{
  globalThis.requestAnimationFrame=f=>{f();return 1}
  globalThis.cancelAnimationFrame=()=>{}
  bindGlassDock(dock,p=>pages.push(p))
  for(const action of ['pointercancel','pointerup']){
   const event={pointerId:1,isPrimary:true,button:0,clientY:730,clientX:45}
   events.pointerdown(event)
   events.pointermove({...event,clientX:340})
   events[action](event)
  }
  assert.deepEqual(pages,['me'])
 }finally{[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=old}
})
test('新版入口、离线缓存与九枚实际贴图配套',()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
 const core=JSON.parse(read('sw.js').match(/const CORE=(\[.*?\]);/)[1].replaceAll("'",'"'))
 for(const file of core)assert.ok(existsSync(new URL('../'+file.split('?')[0],import.meta.url)),file)
 assert.ok(core.includes('./src/table.js?v=39'))
 for(let i=61;i<=96;i++)assert.ok(core.includes('./public/covers/RecipeCover'+i+'.webp'))
 assert.ok(core.includes('./src/gestures.js?v=40'))
 assert.ok(core.includes('./src/kitchen.js?v=38'))
 assert.ok(core.includes('./src/pearl.css?v=40'))
 for(const name of ['foil-azure','orbit','orbit-wide','orbit-back','atelier',...Array.from({length:6},(_,i)=>'cloud-'+i),...Array.from({length:9},(_,i)=>'utensil-'+i)])
   assert.ok(core.includes('./public/brand/'+name+'.webp'),name)
 for(const entry of ['studio.css','app.js','assets.js']){
   const url='./src/'+entry+'?v='+(entry==='assets.js'?38:40)
   assert.ok(core.includes(url))
   assert.ok(entry==='assets.js'?read('src/app.js').includes('./assets.js?v=38'):read('index.html').includes(url))
 }
 for(let i=0;i<9;i++)assert.ok(core.includes('./public/brand/honor-'+i+'.webp'))
 assert.match(read('index.html'),/maximum-scale=1, user-scalable=no/)
 assert.doesNotMatch(read('dist/云享谱-Next-浏览器预览.html'),/<link rel="stylesheet"/)
})

test('口味食物有重力、反弹和支撑，拖住不动，松手后重新落稳',()=>{
 for(const [w,h] of [[288,138],[338,146],[432,192],[716,200]]){
  const bodies=tasteBodies(17,w,h),main=bodies[0]
  assert.ok(main.y<0&&bodies.slice(1).every(b=>main.r>b.r*2))
  let bounced=false
  for(let n=0;n<360;n++){stepTaste(bodies,w,h);if(main.vy<0)bounced=true}
  assert.ok(bounced)
  for(const b of bodies){
   assert.ok(b.x>=b.r-.1&&b.x<=w-b.r+.1&&b.y>0&&b.y<=h-b.r+.1)
   assert.ok(h-b.y-b.r<2||bodies.some(o=>o.y>b.y&&Math.hypot(b.x-o.x,b.y-o.y)<b.r+o.r+2))
  }
  main.y=main.r;main.vx=main.vy=0;main.angle=2.3
  for(let n=0;n<25;n++)stepTaste(bodies,w,h,main)
  assert.equal(main.y,main.r)
  assert.equal(main.angle,2.3)
  for(let n=0;n<320;n++)stepTaste(bodies,w,h)
  assert.ok(main.y>main.r+5)
  assert.ok(Math.abs(main.angle+.17)<.02,'松手后主图上的倍数恢复可读角度')
 }
})
