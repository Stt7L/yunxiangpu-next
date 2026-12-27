import test from 'node:test';
import assert from 'node:assert/strict';
import {drawRecipePack,tearProgress,guardPackCard} from '../src/pack.js';
import {foilDust,packSealPose,packTearLift,PACK_CARD_THICKNESS,packFirstFlight,packSealLight,packFlashVisibility,packPouchAttitude,packGuideBounds,packDragAttitude,packIdleLift,packLightProjection,packLightSample} from '../src/pack-scene.js';
const recipes=Array.from({length:58},(_,i)=>({id:'r'+i,name:'Recipe '+i}));
test('card pack draws five distinct recipes without changing the source',()=>{
 const original=JSON.stringify(recipes),cards=drawRecipePack(recipes,5,[],()=>.4);
 assert.equal(cards.length,5);assert.equal(new Set(cards.map(r=>r.id)).size,5);assert.equal(JSON.stringify(recipes),original);
 const next=drawRecipePack(recipes,5,cards.map(r=>r.id),()=>.4);assert.ok(next.every(r=>!cards.includes(r)));
});
test('card pack safely handles a depleted pool and duplicate ids',()=>{
 const pool=[recipes[0],recipes[0],null,{},recipes[1],recipes[2]];
 assert.equal(drawRecipePack(pool).length,3);assert.equal(drawRecipePack([]).length,0);assert.equal(drawRecipePack(recipes,0).length,0);
 assert.equal(new Set(drawRecipePack(pool,5,['r0','r1']).map(r=>r.id)).size,3);
});

test('seal gesture progress is bounded and only real horizontal travel opens it',()=>{
 assert.equal(tearProgress(10,10,200),0);assert.equal(tearProgress(10,0,200),0);assert.equal(tearProgress(10,10,0),0);
 assert.ok(tearProgress(10,80,200)<.9);assert.ok(tearProgress(10,165,200)>=.9);assert.equal(tearProgress(10,300,200),1);
});
test('foil has a continuous tangent, stays anchored on the right and curls towards it',()=>{assert.equal(packTearLift(.5,0),0);assert.equal(packTearLift(.5,.5),0);assert.ok(packTearLift(.49,.5)<.003);assert.ok(packTearLift(.25,.5)>.10);assert.equal(packTearLift(.9,.5),0);const tip=packSealPose(0,1),right=packSealPose(1,1);assert.ok(tip.x>right.x&&tip.y>0&&tip.z>0);assert.ok(Math.abs(packSealPose(.499,.5).x-packSealPose(.5,.5).x)<.003);assert.ok(Math.abs(right.x-1.06)<1e-9);assert.ok(PACK_CARD_THICKNESS/2.12<.005);});
test('card artwork never invokes native dragging or selection; tap and keyboard activation still work',()=>{
 const card=new EventTarget();guardPackCard(card);let opened=0;card.addEventListener('click',()=>opened++);
 const fire=(type,fields={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(fields))Object.defineProperty(e,k,{value:v});card.dispatchEvent(e);return e};
 for(const type of ['dragstart','contextmenu','selectstart'])assert.equal(fire(type).defaultPrevented,true);
 const point=(x,timeStamp)=>({pointerId:1,button:0,isPrimary:true,clientX:x,clientY:0,timeStamp});
 fire('pointerdown',point(0,0));fire('pointermove',point(24,80));fire('pointerup',point(24,120));assert.equal(fire('click',{detail:1}).defaultPrevented,true);assert.equal(opened,0);
 fire('pointerdown',point(0,0));fire('pointerup',point(0,700));assert.equal(fire('click',{detail:1}).defaultPrevented,true);assert.equal(opened,0);
 fire('pointerdown',point(0,0));fire('pointerup',point(2,90));assert.equal(fire('click',{detail:1}).defaultPrevented,false);assert.equal(opened,1);
 fire('pointerdown',point(0,0));fire('pointercancel',point(24,90));assert.equal(fire('click',{detail:0}).defaultPrevented,false);assert.equal(opened,2);
});
test('first card starts inside pouch, lifts through the seam and lands exactly on its slot',()=>{const o={x:200,y:420,mouthY:286,width:211,scale:100},target={x:120,y:360,width:250};const start=packFirstFlight(0,o,target),rise=packFirstFlight(.24,o,target),mid=packFirstFlight(.5,o,target),end=packFirstFlight(1,o,target);assert.equal(start.x,o.x);assert.ok(Math.abs(start.y-start.width*.7-o.mouthY)<1e-8);assert.ok(rise.y<start.y&&rise.fade===1);assert.ok(mid.y<start.y&&mid.turn<Math.PI);assert.equal(end.x,target.x);assert.equal(end.y,target.y);assert.equal(end.width,target.width);assert.equal(end.turn,0);assert.equal(end.fade,0);});
test('tear aperture radiance and width increase continuously with the actual tear and decay on handoff',()=>{
 const zero=packSealLight(0);assert.equal(zero.width,0);assert.equal(zero.power,0);
 let last=zero;
 for(let i=1;i<=100;i++){const next=packSealLight(i/100);assert.ok(next.width>last.width&&next.power>last.power&&next.height>last.height);assert.ok(Math.abs(next.center-next.width*.5+1.0075)<1e-9);last=next;}
 assert.equal(last.power,1);assert.equal(last.width,2.015);assert.equal(packSealLight(1,0).power,0);assert.equal(packSealLight(.75,.5).power,packSealLight(.75).power*.5);assert.equal(packSealLight(NaN).power,0);
});
test('sealed pouch has a stable attitude and the projected guide is inset on phone and desktop',()=>{
 assert.deepEqual(packPouchAttitude(0),{rot:[-.035,0],roll:0});
 assert.ok(Math.abs(packPouchAttitude(.6).rot[1])<.10);
 for(const width of [174,212,236,250]){const h=width*1160/768,g=packGuideBounds(width,h);assert.ok(g.left>=width*.085&&g.right>=width*.085);assert.ok(g.left<width*.17&&g.right<width*.17);assert.ok(Math.abs(g.dy)<h*.025);assert.ok(Math.abs(g.tilt)<3);}
});
test('opening light peaks during the tear and smoothly subsides when the seal detaches',()=>{
 assert.equal(packFlashVisibility(0),1);assert.equal(packFlashVisibility(.32),1);
 let prior=1;for(let i=33;i<=100;i++){const val=packFlashVisibility(i/100);assert.ok(val<=prior&&val>=0);prior=val;}
 assert.ok(packFlashVisibility(.62)<.35);assert.ok(packFlashVisibility(1)<.05);
 assert.equal(packSealLight(1,packFlashVisibility(.62)).power,packFlashVisibility(.62));
});
test('sealed pouch hovers vertically by a few pixels, user drag has bounded pitch and yaw',()=>{
 assert.equal(packIdleLift(0),0);assert.ok(Math.abs(packIdleLift(1.2)-.024)<1e-8);assert.ok(Math.abs(packIdleLift(3.6)+.024)<1e-8);assert.deepEqual(packDragAttitude(0,0,212,320),[-0,0]);
 const [pitch,yaw]=packDragAttitude(80,-60,212,320);assert.ok(pitch>0&&yaw>0);assert.deepEqual(packDragAttitude(1000,1000,212,320),[-.24,.39]);
 for(const dir of [-1,1]){const g=packGuideBounds(212,320,{rot:[.2*dir,.39*dir],roll:0,move:[0,.024,.02]});assert.ok(g.left>=212*.085&&g.right>=212*.085);assert.ok(Math.abs(g.dy)<30&&Math.abs(g.tilt)<15)}
});
test('transparent mobile light projection follows open seal and continuous pose',()=>{const pose={rot:[0,0],roll:0,move:[0,0,0]};const a=packLightProjection(packSealLight(.2),pose,100,[0,0],390,800),b=packLightProjection(packSealLight(.8),pose,100,[0,0],390,800);assert.ok(b.span>a.span&&b.x>a.x);assert.equal(a.y,b.y);assert.ok(a.y>0&&a.y<400);const moved=packLightProjection(packSealLight(.8),{...pose,move:[0,.1,0]},100,[0,0],390,800);assert.ok(moved.y<b.y);});
test('restored v20 optical field keeps saturated vertical bloom, bright seam and transparent edges',()=>{
 const l=packSealLight(.8),span=l.width;const bell=x=>Math.exp(-x*x),clamp=x=>Math.max(0,Math.min(1,x)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
 function reference(x,y,fade,pass){
  const half=span*.5,radiance=l.power*.965;let alpha,g,b;
  if(!pass){const rise=Math.max(0,y),core=bell((x-.04*span)/(.047+half*.59+rise*.080))*bell(rise/(l.height*.65))*(1-smooth(l.height*.73,l.height*1.26,rise))*smooth(-.17,.035,y),halo=bell((x-.015*span)/(.16+half*1.04+rise*.12))*bell((y-.13)/(l.height*.74))*(1-smooth(l.height*.68,l.height*1.28,rise))*smooth(-.58,.07,y),base=bell(x/(.10+half*1.05))*bell(y/(.17+.06*l.power)),energy=radiance*(1.53*core+.40*halo+.40*base),tint=clamp(core*.82+base*.25);alpha=Math.min(.96,(1-Math.exp(-energy*1.72))*fade);g=.79+.18*tint;b=.025+.455*tint;}
  else{const edge=bell(Math.max(Math.abs(x)-half,0)/(.045+span*.025)),seam=edge*bell(y/.020),contact=edge*bell(y/(.065+span*.026))*.55,tip=x-half,focus=bell(tip/(.080+span*.035))*bell(y/.080),streak=bell(tip/(.22+span*.37))*bell(y/.025),bloom=bell(tip/(.21+span*.12))*bell(y/(.17+span*.055)),energy=radiance*(1.28*seam+.49*contact+1.25*focus+.47*streak+.29*bloom),tint=clamp(.80*seam+.67*focus+.22*streak);alpha=Math.min(.98,(1-Math.exp(-energy*1.65))*fade);g=.82+.18*tint;b=.10+.68*tint;}
  return Array.from(new Uint8ClampedArray(alpha<.002?[0,0,0,0]:[255,g*255,b*255,alpha*255]));
 }
 for(const pass of [0,1])for(const x of [-2,-.6,0,.35,.8,1.6,4])for(const y of [-.7,-.2,-.02,0,.02,.08,.25,.7,1.6,3])for(const fade of [0,.4,1]){
  const actual=packLightSample(l,span,x,y,fade,pass),old=reference(x,y,fade,pass);
  assert.ok(actual.every((v,i)=>Math.abs(v-old[i])<=1),JSON.stringify({x,y,fade,pass,actual,old}));
 }
 assert.ok(packLightSample(l,span,0,.35)[3]>200);assert.ok(packLightSample(l,span,span/2,0,1,1)[3]>230);
 assert.deepEqual(packLightSample(l,span,0,0,0,1),[0,0,0,0]);assert.deepEqual(packLightSample(packSealLight(0),0,0,0),[0,0,0,0]);
});

test('封口金色粒子由实际撕开距离触发，爆发一次，消退并复位',()=>{
 let fills=0
 const ctx={save(){},restore(){},translate(){},beginPath(){},arc(){},lineTo(){},fill(){fills++;assert.ok(this.globalAlpha>=0&&this.globalAlpha<=1)}}
 const dust=foilDust()
 const paint=(span,power,time,depart=0)=>{fills=0;dust.draw(ctx,span,power,time,depart);assert.ok(fills<=68);return fills}
 assert.equal(paint(0,0,0),0)
 const a=paint(.5,1,.02)
 assert.ok(a>0)
 assert.ok(paint(1,1,.04)>a)
 assert.ok(paint(1,1,.06,.1)>35)
 for(let i=1;i<=60;i++)paint(1,1,.06+i*.02,.3)
 assert.equal(fills,0)
 assert.equal(paint(0,0,2),0)
 assert.ok(paint(.5,1,2.02)>0)
})
