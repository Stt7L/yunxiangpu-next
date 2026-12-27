import test from 'node:test';
import assert from 'node:assert/strict';
import { SEEDS, STORAGE_KEY, defaultState, readState, writeState, freshRecipe, groupIngredients, normalizeRecipe, normalizePrice, lookupPrice, itemUnitPrice, parseRecipeText, quantityRange, normalizeOCRText, normalizeOCRRecipeText, formatIngredientAmount, moneyRange, recipeCosts, qty, addToShopping, parseBackup, mergeBackup, backupState } from '../src/core.js';
import {ALIASES} from '../src/seed-data.js';
const p=(name,unit,unitPrice,yuanPerKg=null)=>normalizePrice({name,unit,unitPrice,yuanPerKg,kind:unit==='个'?'piece':'weight'});
const recipe=()=>normalizeRecipe({name:'测试芝士蛋糕',category:'蛋糕',ingredients:[{name:'面粉',amount:200,unit:'g'},{name:'牛奶',amount:100,unit:'ml'},{name:'鸡蛋',amount:2,unit:'个'}],steps:['混匀','烤制'],yieldCount:4,packaging:2,loss:10,sellingPrice:8});
const prices=[p('面粉','kg',20),p('牛奶','L',10),p('鸡蛋','个',.6,9.84)];
test('独立初始数据：94 份精选、438 项价格、空白个人空间',()=>{
 const s=defaultState();assert.equal(s.recipes.length,0);assert.equal(s.prices.length,438);assert.equal(SEEDS.length,94);assert.equal(Object.keys(ALIASES).length,187);assert.equal(new Set(SEEDS.map(r=>r.id)).size,94);
 assert.equal(new Set(s.prices.map(r=>r.name)).size,438);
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
 assert.equal(r.name,'巴斯克芝士蛋糕');assert.equal(r.category,'蛋糕');assert.equal(r.ingredients.length,4);assert.equal(r.ingredients[0].amount,'250');assert.equal(r.ingredients[2].unit,'适量');assert.equal(r.ingredients[3].amount,'1/2');assert.deepEqual(r.steps,['混合','烤熟']);assert.equal(r.note,'');assert.equal(r.source,'https://example.com/r');
});

test('无标题无分区的真实配方正确区分食材与烤箱步骤，备注留空',()=>{
 const r=parseRecipeText("奶油奶酪125\n黄油 30\n开心果酱20\n牛奶 50\n鸡蛋 3个\n低粉 25\n糖 40-45\n柠檬汁2滴\n开心果碎 30克\n150度 20-25分钟\n130度5分钟\n放烤箱里30分钟拿出来");
 assert.equal(r.name,'');assert.equal(r.note,'');assert.deepEqual(r.unrecognized,[]);
 assert.deepEqual(r.ingredients.map(i=>[i.name,i.amount,i.unit]),[['奶油奶酪','125','克(g)'],['黄油','30','克(g)'],['开心果酱','20','克(g)'],['牛奶','50','克(g)'],['鸡蛋','3','个'],['低粉','25','克(g)'],['糖','40-45','克(g)'],['柠檬汁','2','滴'],['开心果碎','30','克(g)']]);
 assert.deepEqual(r.steps,['150度 20-25分钟','130度5分钟','放烤箱里30分钟拿出来']);
 assert.deepEqual(quantityRange('40-45'),[40,45]);assert.equal(formatIngredientAmount('40-45','克(g)',1.5),'60–67.5 克(g)');assert.equal(qty('40-45'),null);
 const c=recipeCosts(r,defaultState().prices);assert.equal(c.complete,true);assert.equal(c.missing.length,0);const sugar=c.rows.find(i=>i.name==='糖');assert.ok(Math.abs(sugar.cost-.208)<1e-10);assert.ok(Math.abs(sugar.costMax-.234)<1e-10);assert.equal(c.rows.find(i=>i.name==='柠檬汁').approx,true);assert.ok(Math.abs(c.total-17.0245)<1e-9);assert.ok(Math.abs(c.totalMax-17.0505)<1e-9);
});
test('混合格式、无标题的含量和操作、全角单位、编号及备注区均独立处理',()=>{
 const r=parseRecipeText('开心果巴斯克\n【用料】\n1、奶油奶酪 １２５ｇ\n2. 黄油 30\n2个鸡蛋\n1/2茶匙香草精\n盐少许\n面粉25克，糖40～45克\n加入牛奶50克\n搅拌至顺滑\n烤箱预热180℃\n20-25 min\n备注：不要自动填写\n冷藏食用');
 assert.equal(r.name,'开心果巴斯克');assert.equal(r.category,'蛋糕');assert.equal(r.note,'');
 assert.deepEqual(r.ingredients.map(i=>[i.name,i.amount,i.unit]),[['奶油奶酪','125','克(g)'],['黄油','30','克(g)'],['鸡蛋','2','个'],['香草精','1/2','茶匙'],['盐','','适量'],['面粉','25','克(g)'],['糖','40-45','克(g)']]);
 assert.deepEqual(r.steps,['加入牛奶50克','搅拌至顺滑','烤箱预热180℃','20-25 min']);
 const noName=parseRecipeText('黄油30克\n这是未明确归类的文字。\n150度5分钟');assert.equal(noName.name,'');assert.deepEqual(noName.unrecognized,['这是未明确归类的文字。']);assert.equal(noName.note,'');
 const more=parseRecipeText('糖40克-45克\n少许盐\n黄油30g，低粉25克，混匀\n烤20分');assert.deepEqual(more.ingredients.map(i=>[i.name,i.amount,i.unit]),[['糖','40-45','克(g)'],['盐','','适量'],['黄油','30','克(g)'],['低粉','25','克(g)']]);assert.deepEqual(more.steps,['混匀','烤20分']);
});

test('本地存储独立、正确持久化并安全降级',()=>{
 const map=new Map([['old_demo_key','do not touch']]);const store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const s=defaultState();s.recipes.push(recipe());assert.equal(writeState(s,store),true);assert.equal(readState(store).recipes[0].name,'测试芝士蛋糕');assert.equal(map.get('old_demo_key'),'do not touch');assert.ok(map.has(STORAGE_KEY));
 assert.equal(readState({getItem(){throw Error('blocked')}}).prices.length,438);assert.equal(writeState(s,{setItem(){throw Error('quota')}}),false)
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

test('新价格匹配和半成品动态核算；不编造包装净重或夹心价格',()=>{const state=defaultState(),p=state.prices;assert.equal(lookupPrice('糖霜',p).name,'糖霜/糖粉');assert.equal(lookupPrice('大豆油',p).yuanPerKg,10);assert.ok(lookupPrice('面糊',p).unitPrice>0);const missing=SEEDS.slice(0,58).flatMap(r=>recipeCosts(r,p).missing.map(x=>x.name));assert.deepEqual(missing.sort(),['有夹心','面粉'].sort());const old=backupState(state);old.priceCatalogRevision=1;old.prices=old.prices.filter(x=>x.name!=='食水');old.prices[0].unitPrice=123;const upgraded=readState({getItem(){return JSON.stringify(old)}});assert.equal(upgraded.prices[0].unitPrice,123);assert.ok(upgraded.prices.some(x=>x.name==='食水'));});
test('价格通用匹配、单位换算、区间、近似换算以及用户价格迁移',()=>{
 const s=defaultState(),p=s.prices;
 assert.equal(lookupPrice('开 心 果 仁 碎（烘焙用）',p).name,'开心果碎');
 assert.equal(lookupPrice('糖（烘焙用）',p).name,'白砂糖');
 assert.equal(lookupPrice('开心果粉',p),null);assert.equal(lookupPrice('低筋全麦面粉',p),null);
 assert.equal(itemUnitPrice({unit:'ml'},lookupPrice('牛奶',p)).approx,true);
 assert.equal(itemUnitPrice({unit:'滴'},lookupPrice('柠檬汁',p)).value,.002);
 assert.equal(itemUnitPrice({unit:'滴'},lookupPrice('黄油',p)),null);
 assert.equal(itemUnitPrice({unit:'斤'},lookupPrice('糖',p)).value,2.6);
 assert.equal(itemUnitPrice({unit:'毫克'},lookupPrice('糖',p)).value,.0000052);
 assert.equal(moneyRange(.004,.004),'＜¥0.01');
 const r=normalizeRecipe({name:'区间',ingredients:[['糖','40-45','g']],yieldCount:2,loss:10,packaging:1,sellingPrice:4});
 const c=recipeCosts(r,p,2);assert.equal(c.complete,true);assert.ok(c.totalMax>c.total);assert.ok(c.margin<c.marginMax);assert.ok(c.perUnitMax>c.perUnit);
 const old=backupState(s);old.priceCatalogRevision=2;old.prices=old.prices.filter(x=>!['开心果酱','开心果碎','柠檬汁'].includes(x.name));old.prices.push({...lookupPrice('开心果碎',p),name:'开心果仁碎',unitPrice:77,yuanPerKg:77});const upgraded=readState({getItem(){return JSON.stringify(old)}});
 assert.equal(lookupPrice('开心果碎',upgraded.prices).unitPrice,77);assert.ok(lookupPrice('开心果酱',upgraded.prices));assert.ok(lookupPrice('柠檬汁',upgraded.prices));assert.equal(upgraded.priceCatalogRevision,5);
 assert.equal(normalizeOCRText('奶 油 奶 酪 125 g\nChicken breast 20g\n糖 40-45'), '奶油奶酪 125 g\nChicken breast 20g\n糖 40-45');
});
test('截图原文包含两套独立食材与产量，重复糖保留且采购自动合并',()=>{
 const text='15:03\n大家都在搜：雪山包详细做法和配方教程\n共 42 条评论\n小来来来了 作者\n雪山奶酪包 | 奶香浓郁口感丰富 | 附教程\n🏔️ 雪山奶酪包：（可做6个）\n高粉300g\n糖30g\n酵母3g\n炼乳30g\n牛奶190g\n黄油20g\n盐3g\n🍞 奶酪酱：（6个的量）\n奶油奶酪 120g\n糖 15g\n淡奶油 110g\n#烘焙 #美食日常\n编辑于 2024-12-05 19:27 河南';
 const r=parseRecipeText(text);assert.equal(r.name,'雪山奶酪包');assert.equal(r.category,'面包');assert.equal(r.yieldCount,6);assert.equal(r.yieldUnit,'个');assert.equal(r.note,'');
 const groups=groupIngredients(r.ingredients);assert.deepEqual(groups.map(g=>[g.name,g.entries.length]),[['雪山奶酪包',7],['奶酪酱',3]]);
 assert.deepEqual(groups.map(g=>g.entries.map(({row})=>[row.name,row.amount])),[[['高粉','300'],['糖','30'],['酵母','3'],['炼乳','30'],['牛奶','190'],['黄油','20'],['盐','3']],[['奶油奶酪','120'],['糖','15'],['淡奶油','110']]]);
 const s=defaultState(),c=recipeCosts(r,s.prices,2);assert.equal(c.groups.length,2);assert.equal(c.units,12);assert.ok(Math.abs(c.groups.reduce((a,g)=>a+g.raw,0)-c.raw)<1e-8);assert.equal(c.complete,true);assert.deepEqual(c.missing,[]);assert.ok(Math.abs(c.rows.find(x=>x.name==='酵母').cost-.3216)<1e-10);assert.equal(lookupPrice('高粉',s.prices).name,'高筋面粉');
 addToShopping(s,r,2);assert.equal(s.shopping.find(x=>x.name==='糖').amount,90);assert.equal(s.shopping.length,9);
 s.recipes=[normalizeRecipe(r)];const reloaded=readState({getItem:()=>JSON.stringify(s)});assert.deepEqual(groupIngredients(reloaded.recipes[0].ingredients).map(g=>[g.name,g.entries.length]),[['雪山奶酪包',7],['奶酪酱',3]]);
 const backup=parseBackup(backupState(s));assert.deepEqual(backup.recipes[0].ingredients.map(x=>x.group),s.recipes[0].ingredients.map(x=>x.group));
 assert.equal(mergeBackup(mergeBackup(defaultState(),backup).state,backup).imported,0);
});
test('通用分组标题、行内清单、OCR中文间隙、含步骤和备注均独立',()=>{
 const r=parseRecipeText(normalizeOCRText('巧 克 力 蛋 糕\n食 材 清 单 一：蛋 糕 体\n鸡蛋2个\n低 粉80g\n【夹 心】\n巧克力60g\n糖15g\n淋面：淡奶油100g，糖10g\n制作步骤\n1. 混合均匀\n2. 150度25分钟\n备注：冷藏'));
 assert.equal(r.name,'巧克力蛋糕');assert.deepEqual(groupIngredients(r.ingredients).map(g=>[g.name,g.entries.length]),[['蛋糕体',2],['夹心',2],['淋面',2]]);assert.deepEqual(r.steps,['混合均匀','150度25分钟']);assert.equal(r.note,'');
 const noTitle=parseRecipeText('面团\n高粉300g\n糖30g\n馅料\n黄油20g\n糖15g\n烤箱预热180℃');assert.equal(noTitle.name,'');assert.deepEqual(groupIngredients(noTitle.ingredients).map(g=>g.name),['面团','馅料']);assert.deepEqual(noTitle.steps,['烤箱预热180℃']);
 const explicit=parseRecipeText('雪山奶酪包\n食材清单一：雪山奶酪包\n高粉300g\n食材清单二：奶酪酱\n奶油奶酪120g');assert.deepEqual(groupIngredients(explicit.ingredients).map(g=>g.name),['雪山奶酪包','奶酪酱']);
 const flat=parseRecipeText('巴斯克芝士蛋糕\n食材\n奶油奶酪125\n糖30\n150度20分钟');assert.deepEqual(groupIngredients(flat.ingredients).map(g=>g.name),['食材']);assert.deepEqual(flat.steps,['150度20分钟']);
});
test('旧版结构、嵌套备份和无效分组名兼容；组间相同材料按独立行计价',()=>{
 const nested=normalizeRecipe({name:'分组配方',ingredientGroups:[{name:'面团',items:[['糖',30,'g'],['高粉',300,'g']]},{name:'奶酪酱',items:[['糖',15,'g'],['奶油奶酪',120,'g']]}]});
 assert.deepEqual(groupIngredients(nested.ingredients).map(g=>[g.name,g.entries.length]),[['面团',2],['奶酪酱',2]]);
 const legacy=normalizeRecipe({name:'旧配方',ingredients:[['糖',30,'g'],{name:'高粉',amount:'40',group:' '}]});assert.equal(groupIngredients(legacy.ingredients)[0].name,'食材');
 const unknown=normalizeRecipe({name:'待补',ingredients:[{name:'新材料',amount:1,group:'装饰'},{name:'糖',amount:'10-20',group:'主体'}]});const c=recipeCosts(unknown,defaultState().prices);assert.equal(c.groups[0].missing,1);assert.ok(c.groups[1].rawMax>c.groups[1].raw);
});

test('OCR词形校正保持数字原样，分组标题仍可识别',()=>{
 const o=normalizeOCRRecipeText('雪山奶酷包 : (可做 6 个 )\n高粉 300g\n奶酷着 : (6 个的量 )\n奶油奶酷 120g\n糖 15g\n炼乳 309g');
 assert.match(o,/雪山奶酪包/);assert.match(o,/奶酪酱/);assert.match(o,/奶油奶酪 120g/);assert.match(o,/炼乳 309g/);
 const r=parseRecipeText(o);assert.deepEqual(groupIngredients(r.ingredients).map(g=>g.name),['雪山奶酪包','奶酪酱']);assert.equal(r.ingredients.at(-1).amount,'309');
 const plain=parseRecipeText('测试面包\n可做6个\n高粉300g\n糖30g');assert.equal(plain.yieldCount,6);assert.equal(plain.ingredients.length,2);
});

test('新增 36 道精选都有独立封面、出处、可缩放食材和可执行步骤',()=>{
 const rows=SEEDS.slice(58),prices=defaultState().prices
 assert.equal(rows.length,36)
 assert.equal(new Set(rows.map(r=>r.name)).size,36)
 assert.equal(rows.filter(r=>r.category==='甜品').length,12)
 const pending=new Set()
 for(const [i,r] of rows.entries()){
  assert.equal(r.id,'seed_'+(61+i))
  assert.equal(r.cover,'seed:'+(61+i))
  assert.equal(new URL(r.source).protocol,'https:')
  assert.ok(r.yieldCount>0&&r.ingredients.length>=2&&r.steps.length>=3,r.name)
  assert.ok(r.ingredients.every(x=>qty(x.amount)>0&&x.group&&x.unit),r.name)
  const cost=recipeCosts(r,prices)
  assert.ok(cost.total>0,r.name)
  assert.ok(Math.abs(recipeCosts(r,prices,2).total-cost.total*2)<.02,r.name)
  for(const item of cost.missing)pending.add(item.name)
 }
 assert.deepEqual([...pending],[])
 assert.equal(rows.filter(r=>recipeCosts(r,prices).complete).length,36)
 assert.equal(groupIngredients(rows.find(r=>r.name==='芋泥雪媚娘').ingredients).length,3)
})
test('价格库升级只补缺项，保留用户自定义规格、别名和已删除项',()=>{
 const old=backupState(defaultState())
 old.priceCatalogRevision=3
 old.prices=old.prices.slice(0,219)
 old.prices.push(p('圣女果','kg',17),p('椰浆','L',55))
 const read=s=>readState({getItem:()=>JSON.stringify(s)})
 const updated=read(old)
 assert.equal(updated.prices.length,438)
 assert.equal(lookupPrice('小番茄',updated.prices).unitPrice,17)
 assert.equal(lookupPrice('椰浆',updated.prices).unitPrice,55)
 assert.equal(lookupPrice('牛腱子肉',updated.prices).unitPrice,108.1)
 assert.equal(lookupPrice('皮蛋',updated.prices).unit,'个')
 assert.equal(lookupPrice('糯米粉',updated.prices).unitPrice,15)
 updated.prices=updated.prices.filter(x=>x.name!=='糯米粉')
 const next=read(backupState(updated))
 assert.equal(next.prices.length,437)
 assert.equal(lookupPrice('糯米粉',next.prices),null)
})

import {PANTRY_ALIASES,PANTRY_PRICES} from '../src/table.js';

test('价格目录全量检查，所有参考价和别名都能按原单位回算',()=>{
 const state=defaultState(), prices=state.prices;
 assert.equal(state.priceCatalogRevision,5);
 assert.equal(PANTRY_PRICES.length,191);
 for(const p of PANTRY_PRICES){
  assert.ok(p.spec && p.origin && p.updatedAt && p.source.includes('https://'),p.name);
  assert.ok(Number.isFinite(p.unitPrice)&&p.unitPrice>0,p.name);
  const one=recipeCosts({ingredients:[{name:p.name,unit:p.unit,amount:1}]},prices);
  assert.ok(one.complete,p.name);
  assert.equal(one.total,p.unitPrice,p.name);
 }
 for(const [name,target] of Object.entries(PANTRY_ALIASES)){
  assert.equal(lookupPrice(name,prices)?.name,target,name);
 }
 const checked=SEEDS.map(r=>recipeCosts(r,prices));
 assert.equal(checked.filter(c=>c.complete).length,89);
 assert.equal(checked.filter(c=>!c.rows.length).length,3);
 assert.equal(checked.flatMap(c=>c.rows).filter(x=>x.cost>0).length,555);
 assert.deepEqual(checked.flatMap(c=>c.missing.map(x=>[x.name,x.amount,x.unit])),[['面粉','4','包'],['有夹心','2400','克(g)']]);
});

test('六道缺价食谱逐项对账，单份成本和倍数使用未舍入金额',()=>{
 const prices=defaultState().prices;
 const cases=[
  ['蒜香肉末四季豆',6.284165,{'红葱头':15*3.93/500}],
  ['香草牛乳冰淇淋',8.1666,{'香草荚':11}],
  ['桂花酒酿椰奶冻',10.6344,{'酒酿':160*13/900,'桂花蜜':16*15/300}],
  ['鱼香肉丝',9.03092925,{'熟冬笋':90*5/450}],
  ['香葱麻油拌面',1.3351,{'鲜面条':300*3/500,'红葱头':35*3.93/500}],
  ['无花果雪梨糖水',4.571825,{'无花果干':24*25/500}]
 ];
 for(const [name,known,items] of cases){
  const r=SEEDS.find(r=>r.name===name);
  for(const factor of [.5,1,2]){
   const c=recipeCosts(r,prices,factor);
   assert.ok(c.complete,name);
   for(const [ingredient,expected] of Object.entries(items)){
    const row=c.rows.find(x=>x.name===ingredient);
    assert.ok(row.cost>0 && Math.abs(row.cost-expected*factor)<.00001,ingredient);
   }
   assert.ok(Math.abs(c.total-(known+Object.values(items).reduce((a,b)=>a+b,0))*factor)<.00001,name);
   assert.ok(Math.abs(c.perUnit*c.units-c.total)<1e-9,name);
  }
 }
});

test('旧价格库增量迁移和再次打开保留自定义价、别名、手动单价与删除操作',()=>{
 const old=backupState(defaultState()),read=x=>readState({getItem:()=>JSON.stringify(x)});
 old.priceCatalogRevision=4;
 old.prices=old.prices.slice(0,247).filter(x=>x.name!=='椰浆');
 old.prices.push(p('醪糟','斤',8),p('香草豆荚','支',7),p('桂花蜜','kg',35));
 old.recipes=[normalizeRecipe({name:'个人甜品',ingredients:[['酒酿',100,'g'],['香草荚',1,'根'],{name:'桂花蜜',amount:15,unit:'g',override:.1}]})];
 const next=read(old);
 assert.equal(next.prices.length,437);
 assert.equal(next.prices.some(x=>x.name==='酒酿'||x.name==='香草荚'||x.name==='椰浆'),false);
 assert.equal(lookupPrice('桂花蜜',next.prices).unitPrice,35);
 assert.equal(recipeCosts(next.recipes[0],next.prices).total,10.1);
 next.prices=next.prices.filter(x=>x.name!=='熟冬笋');
 const restored=read(backupState(next));
 assert.deepEqual(restored.prices,next.prices);
 assert.equal(lookupPrice('熟冬笋',restored.prices),null);
 assert.equal(recipeCosts(restored.recipes[0],restored.prices).total,10.1);
});

test('半根、支、斤、匙和明确包装规格可以换算，未知规格不套用',()=>{
 const p=defaultState().prices;
 const parsed=parseRecipeText('食材\n香草豆荚半支\n醪糟100克\n干葱头半斤\n香草精1/2茶匙\n酵母3克\n耐高糖干酵母2g');
 const c=recipeCosts(parsed,p);
 assert.ok(c.complete);
 assert.deepEqual(c.rows.map(x=>x.price.name),['香草荚','酒酿','红葱头','香草精','干酵母','耐高糖酵母']);
 assert.equal(c.rows[0].cost,5.5);
 assert.equal(c.rows[2].cost,1.965);
 assert.ok(c.rows[3].approx);
 assert.ok(Math.abs(c.rows[3].cost-11.8/28*2.5)<1e-6);
 const packed=normalizePrice({name:'干酵母',unit:'袋',unitPrice:4,spec:'10 克 / 袋'});
 assert.equal(itemUnitPrice({unit:'克'},packed).value,.4);
 assert.equal(itemUnitPrice({unit:'袋'},packed).value,4);
 assert.equal(itemUnitPrice({unit:'ml'},{name:'香草精',unit:'瓶',spec:'20ml/瓶',unitPrice:6}).value,.3);
 for(const spec of ['袋装','10克/包','10克×2/袋','0g/袋'])assert.equal(itemUnitPrice({unit:'克'},{...packed,spec}),null);
 assert.equal(itemUnitPrice({unit:'根'},lookupPrice('鸡蛋',p)),null);
 assert.equal(itemUnitPrice({unit:'克'},lookupPrice('香草棒',p)),null);
 assert.notEqual(lookupPrice('香草精',p).name,lookupPrice('香草棒',p).name);
 assert.notEqual(lookupPrice('米酒',p).name,lookupPrice('酒酿',p).name);
 assert.notEqual(lookupPrice('鱼胶片',p).name,lookupPrice('鱼胶粉',p).name);
 for(const name of ['鲜酵母','野桂花蜂蜜','鲜冬笋','干面条','鲜无花果','干葱酥'])assert.equal(lookupPrice(name,p),null);
 const partial=recipeCosts(normalizeRecipe({name:'测试',yieldCount:1,sellingPrice:10,ingredients:[['干酵母',5,'g'],['未定夹心',5,'g']]}),p);
 assert.equal(partial.complete,false);
 for(const key of ['perUnit','profit','margin'])assert.equal(partial[key],null);
});
