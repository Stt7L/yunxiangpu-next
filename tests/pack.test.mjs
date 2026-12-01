import test from 'node:test';
import assert from 'node:assert/strict';
import {drawRecipePack,tearProgress} from '../src/pack.js';
import {packSealPose,packTearLift,PACK_CARD_THICKNESS} from '../src/pack-scene.js';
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
