import test from 'node:test';
import assert from 'node:assert/strict';
import { SEEDS, STORAGE_KEY, defaultState, readState, writeState, freshRecipe, normalizeRecipe, normalizePrice, lookupPrice, itemUnitPrice, parseRecipeText, recipeCosts, qty, addToShopping, parseBackup, mergeBackup, backupState } from '../src/core.js';
import {ALIASES} from '../src/seed-data.js';
const p=(name,unit,unitPrice,yuanPerKg=null)=>normalizePrice({name,unit,unitPrice,yuanPerKg,kind:unit==='个'?'piece':'weight'});
const recipe=()=>normalizeRecipe({name:'测试芝士蛋糕',category:'蛋糕',ingredients:[{name:'面粉',amount:200,unit:'g'},{name:'牛奶',amount:100,unit:'ml'},{name:'鸡蛋',amount:2,unit:'个'}],steps:['混匀','烤制'],yieldCount:4,packaging:2,loss:10,sellingPrice:8});
const prices=[p('面粉','kg',20),p('牛奶','L',10),p('鸡蛋','个',.6,9.84)];
test('独立初始数据：58 份精选、216 项价格、空白个人空间',()=>{
 const s=defaultState();assert.equal(s.recipes.length,0);assert.equal(s.prices.length,216);assert.equal(SEEDS.length,58);assert.equal(Object.keys(ALIASES).length,187);assert.equal(new Set(SEEDS.map(r=>r.id)).size,58);
 assert.equal(new Set(s.prices.map(r=>r.name)).size,216);
 for(const r of SEEDS){assert.ok(r.name);assert.ok(r.ingredients.length||r.steps.length);assert.ok(r.ingredients.every(i=>i.name));assert.ok(Number.isFinite(recipeCosts(r,s.prices).total))}
 assert.ok(s.prices.every(x=>Number.isFinite(x.unitPrice)&&x.unitPrice>=0));
});
test('原料单位和精确份量、分数、零、无效输入',()=>{
 assert.equal(qty('1/2'),.5);assert.equal(qty('¾'),.75);assert.equal(qty('0'),0);for(let x of ['适量','abc','-1','1/0',''])assert.equal(qty(x),null)
 assert.equal(itemUnitPrice({unit:'克',override:null},prices[0]).value,.02);assert.equal(itemUnitPrice({unit:'毫升',override:null},prices[1]).value,.01);assert.equal(itemUnitPrice({unit:'个',override:0},prices[2]).value,0);
 assert.equal(itemUnitPrice({unit:'毫升'},prices[0]),null);assert.equal(itemUnitPrice({unit:'g'},prices[2]).value,.00984);
});
test('报价别名真实映射',()=>{const s=defaultState();let count=0;for(const [a,b] of Object.entries(ALIASES)){if(s.prices.some(p=>p.name===b)){assert.ok(lookupPrice(a,s.prices));count++}}assert.ok(count>150)});
test('用量换算、包装损耗、单份成本、毛利与动态采购价',()=>{
 const r=recipe(),c=recipeCosts(r,prices);assert.equal(c.complete,true);assert.ok(Math.abs(c.raw-6.2)<1e-8);assert.ok(Math.abs(c.total-8.82)<1e-8);assert.ok(Math.abs(c.perUnit-2.205)<1e-8);assert.ok(Math.abs(c.margin-72.4375)<1e-8);
 const d=recipeCosts(r,prices,2);assert.ok(Math.abs(d.total-17.64)<1e-8);assert.equal(d.units,8);assert.equal(d.perUnit,c.perUnit);
 const updated=[p('面粉','kg',30),...prices.slice(1)];assert.ok(recipeCosts(r,updated).total>c.total)
});
test('缺失、单位不兼容、适量及手动单价不被误当作零成本',()=>{
 const r=recipe();r.ingredients.push({name:'无报价原料',amount:'5',unit:'g'},{name:'适量食材',amount:'',unit:'适量'},{name:'面粉',amount:'1',unit:'ml'});
 const c=recipeCosts(r,prices);assert.equal(c.complete,false);assert.equal(c.missing.length,3);assert.ok(c.missing.every(r=>r.cost===null));assert.equal(recipeCosts(freshRecipe(),prices).complete,false);
 r.ingredients.at(-1).override=.01;assert.equal(recipeCosts(r,prices).missing.length,2)
});
test('中文食谱解析、分类、步骤、引用与草稿核对',()=>{
 const r=parseRecipeText('巴斯克芝士蛋糕\n食材\n奶油奶酪 250克\n鸡蛋 3个\n盐 少许\n1/2 茶匙 香草精\n制作步骤\n1. 混合\n2. 烤熟\n备注：冷藏\nhttps://example.com/r');
 assert.equal(r.name,'巴斯克芝士蛋糕');assert.equal(r.category,'蛋糕');assert.equal(r.ingredients.length,4);assert.equal(r.ingredients[0].amount,'250');assert.equal(r.ingredients[2].unit,'适量');assert.equal(r.ingredients[3].amount,'1/2');assert.deepEqual(r.steps,['混合','烤熟']);assert.equal(r.note,'冷藏');assert.equal(r.source,'https://example.com/r');
});
test('本地存储独立、正确持久化并安全降级',()=>{
 const map=new Map([['old_demo_key','do not touch']]);const store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const s=defaultState();s.recipes.push(recipe());assert.equal(writeState(s,store),true);assert.equal(readState(store).recipes[0].name,'测试芝士蛋糕');assert.equal(map.get('old_demo_key'),'do not touch');assert.ok(map.has(STORAGE_KEY));
 assert.equal(readState({getItem(){throw Error('blocked')}}).prices.length,216);assert.equal(writeState(s,{setItem(){throw Error('quota')}}),false)
});
test('备份全量合并、复制映射、重复导入不重复、价格可选',()=>{
 const s=defaultState(),r=recipe();s.recipes=[r];s.favorites=[r.id,SEEDS[0].id];s.profile.name='测试';s.plans=[{id:'p_1',recipeId:r.id,factor:1.5}];s.categories=['测试类别'];s.priceHistory=[{name:'面粉',at:'2026-01-01',before:10,after:20,unit:'kg'}];addToShopping(s,r,2);s.prices[0].unitPrice=100;
 const b=parseBackup(JSON.stringify(backupState(s)));const target=defaultState();let m=mergeBackup(target,b,false);
 assert.equal(m.imported,1);assert.equal(m.state.prices[0].unitPrice,target.prices[0].unitPrice);assert.equal(m.state.favorites.length,2);assert.equal(m.state.plans[0].recipeId,m.state.recipes[0].id);assert.equal(m.state.shopping.length,3);assert.equal(m.state.profile.name,'测试');assert.equal(m.state.priceHistory.length,0);assert.ok(m.state.categories.includes('测试类别'));
 m=mergeBackup(m.state,b,true);assert.equal(m.imported,0);assert.equal(m.state.recipes.length,1);assert.equal(m.state.plans.length,1);assert.equal(m.state.shopping.length,3);assert.equal(m.state.prices[0].unitPrice,100);assert.equal(m.state.priceHistory.length,1);
 assert.throws(()=>parseBackup('{}'));assert.equal(parseBackup({recipe:r}).recipes.length,1);
});
test('采购清单仅聚合同名同单位未完成项',()=>{
 const s=defaultState(),r=recipe();addToShopping(s,r,2);addToShopping(s,r,.5);assert.equal(s.shopping.length,3);assert.equal(s.shopping[0].amount,500);s.shopping[0].done=true;addToShopping(s,r,1);assert.equal(s.shopping.length,4)
});
test('导入内容安全规范化，非法 id 不进入 HTML 属性',()=>{
 const r=normalizeRecipe({id:'"><script>alert(1)</script>',name:'样品',cover:'javascript:alert(1)',ingredients:[{name:'鸡蛋',amount:1,unit:'个'}]});assert.match(r.id,/^[a-zA-Z0-9_-]+$/);assert.equal(r.cover,'');assert.equal(r.ingredients.length,1)
});

test('新价格匹配和半成品动态核算；不编造包装净重或夹心价格',()=>{const state=defaultState(),p=state.prices;assert.equal(lookupPrice('糖霜',p).name,'糖霜/糖粉');assert.equal(lookupPrice('大豆油',p).yuanPerKg,10);assert.ok(lookupPrice('面糊',p).unitPrice>0);const missing=SEEDS.flatMap(r=>recipeCosts(r,p).missing.map(x=>x.name));assert.deepEqual(missing.sort(),['有夹心','面粉'].sort());const old=backupState(state);old.prices=old.prices.filter(x=>x.name!=='食水');old.prices[0].unitPrice=123;const upgraded=readState({getItem(){return JSON.stringify(old)}});assert.equal(upgraded.prices[0].unitPrice,123);assert.ok(upgraded.prices.some(x=>x.name==='食水'));});
