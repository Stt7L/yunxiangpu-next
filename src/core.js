import { TABLE_RECIPES, TABLE_PRICES, PANTRY_PRICES, PANTRY_ALIASES } from './table.js?v=39';
import { PRICE_SEEDS, RAW_RECIPES, ALIASES } from './seed-data.js';

export const STORAGE_KEY = 'yunxiangpu.next.v1';
export const CATEGORIES = ['家常菜','主食','汤羹','甜品','蛋糕','饼干','面包','慕斯','塔类','酱料','饮品','布丁','冰淇淋','其他'];
export const UNITS = ['克(g)','千克(kg)','毫升(ml)','升(L)','个','枚','只','块','片','包','袋','盒','瓶','杯','汤匙','茶匙','勺','根','支','条','颗','罐','滴','斤','两','毫克','适量'];
const PIECES = new Set(['个','枚','只','颗']);
export const clone = x => JSON.parse(JSON.stringify(x));
export const id = () => 'yx_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10);
const safeId = v => typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v)?v:id();
export const norm = val => String(val??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
export const num = (val, fallback=0) => val==='' || val==null || !Number.isFinite(Number(val)) ? fallback : Number(val);
export function qty(val) {
  const s=String(val??'').normalize('NFKC').trim().replace(/⁄/g,'/');
  if(!s) return null;
  if(s==='半')return .5;
  if(/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  const f=s.match(/^(\d+)\s*\/\s*(\d+)$/);return f&&+f[2]>0?+f[1]/+f[2]:null;
}
export function unitName(val) {
  const u=norm(val);
  if(['g','克','克(g)','克g','公克'].includes(u))return '克(g)';
  if(['kg','千克','千克(kg)','千克kg','公斤'].includes(u))return '千克(kg)';
  if(['ml','毫升','毫升(ml)','毫升ml'].includes(u))return '毫升(ml)';
  if(['l','升','升(l)','升l','公升'].includes(u))return '升(L)';
  if(u==='市斤')return '斤';
  if(u==='市两')return '两';
  if(['mg','毫克'].includes(u))return '毫克';
  if(['tsp','茶匙','小勺'].includes(u))return '茶匙';
  if(['tbsp','汤匙','大勺'].includes(u))return '汤匙';
  if(u==='适量'||u==='少许')return '适量';
  return String(val||'克(g)').trim();
}
export const money = val => '¥'+Math.max(0,Number(val)||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
// Nonzero sub-cent amounts should not look like free ingredients.
export const moneyRange=(min,max=min)=>min===null||min===undefined?'—':min===max||money(min)===money(max)?(min>0&&min<.005?'＜¥0.01':money(min)):money(min)+'–'+money(max).slice(1);
export const displayQty = val => Number.isFinite(val)?Number(val.toFixed(3)).toString():'—';
export const ingredientGroupName = value => String(value??'').normalize('NFKC').trim().slice(0,60)||'食材';
// Keep the existing flat row representation (and legacy backups) while grouping
// by label in source order. Each occurrence of the same ingredient stays separate.
export function groupIngredients(rows=[]){
 const groups=new Map();for(const [index,row] of rows.entries()){
  if(!row||typeof row!=='object')continue;
  const name=ingredientGroupName(row.group);
  if(!groups.has(name))groups.set(name,{name,entries:[]});
  groups.get(name).entries.push({row,index});
 }
 return [...groups.values()];
}
export const freshIngredient = (group='食材') => ({id:id(),name:'',amount:'',unit:'克(g)',group:ingredientGroupName(group),override:null});
export const freshRecipe = () => ({id:id(),name:'',category:'其他',cover:'',ingredients:[freshIngredient()],steps:[],note:'',source:'',yieldCount:'',yieldUnit:'份',packaging:0,loss:0,sellingPrice:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
function normalizeIngredient(item, group='食材'){
  if(Array.isArray(item)) item={name:item[0],amount:item[1],unit:item[2]};
  if(!item||typeof item!=='object') return null;
  return {id:id(),name:String(item.name??item.n??'').trim(),amount:String(item.amount??item.qty??item.quantity??''),unit:unitName(item.unit),group:ingredientGroupName(item.group??group),override:qty(item.override??item.overrideUnitPrice??item.unitPrice)};
}
export function normalizeRecipe(raw, opts={}){
  if(!raw||typeof raw!=='object')return null;
  const name=String(raw.name??raw.n??raw.title??'').trim().slice(0,120);if(!name)return null;
  let list=[];
  if(Array.isArray(raw.ingredients)) {
    for(const item of raw.ingredients){if(item&&(Array.isArray(item.items)||Array.isArray(item.ingredients))){list.push(...(item.items||item.ingredients).map(x=>normalizeIngredient(x,item.name||item.title||'食材')))}else list.push(normalizeIngredient(item))}
  }else if(Array.isArray(raw.ingredientGroups||raw.groups)){
    for(const g of raw.ingredientGroups||raw.groups){if(!g)continue;const items=g.items||g.ingredients||g.ings;if(Array.isArray(items))list.push(...items.map(x=>normalizeIngredient(x,g.name??g.title??'食材')))}
  }else if(Array.isArray(raw.ings))list=raw.ings.map(x=>normalizeIngredient(x));
  const steps=Array.isArray(raw.steps)?raw.steps.map(s=>typeof s==='string'?s:String(s?.text||s?.description||'')).filter(Boolean):String(raw.steps||'').split(/\r?\n/).filter(Boolean);
  const safeCover=String(raw.cover??raw.image??'');
  return {id:safeId(opts.id||raw.id),name,category:String(raw.category??raw.c??'其他').slice(0,28),cover:opts.seed?'seed:'+raw.coverId:(/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(safeCover)||/^seed:\d+$/.test(safeCover)?safeCover:''),ingredients:groupIngredients(list.filter(x=>x&&x.name)).flatMap(g=>g.entries.map(e=>e.row)),steps,note:String(raw.note??raw.notes??''),source:String(raw.source??raw.sourceUrl??''),yieldCount:qty(raw.yieldCount??raw.servings??raw.yield)||'',yieldUnit:String(raw.yieldUnit||'份').slice(0,10),packaging:Math.max(0,num(raw.packaging)),loss:Math.min(100,Math.max(0,num(raw.loss))),sellingPrice:qty(raw.sellingPrice)??'',createdAt:String(raw.createdAt||new Date().toISOString()),updatedAt:String(raw.updatedAt||new Date().toISOString()),...(opts.seed?{seed:true}:{})};
}
export const SEEDS=[...RAW_RECIPES,...TABLE_RECIPES].map(r=>normalizeRecipe(r,{id:r.id,seed:true})).filter(Boolean);
// Additional exact equivalents, using existing, editable reference prices.
const EXTRA_ALIASES={'牛腱子肉':'牛腱','圣女果':'小番茄','樱桃番茄':'小番茄','瑶柱':'干贝','松花蛋':'皮蛋','香芋':'芋头','泡椒':'泡辣椒','板栗仁':'栗子仁','去骨去皮鸡腿肉':'去骨鸡腿肉','阳江豆豉':'豆豉','饮用水':'食水','猪里脊':'猪肉（里脊）','牛里脊':'牛肉（牛里脊）','干木耳':'黑木耳（干）','四季豆':'豆角（四季豆）','蒜蓉辣椒酱':'辣椒酱（蒜蓉）','速溶咖啡粉':'咖啡粉（速溶）','高粉':'高筋面粉','高筋粉':'高筋面粉','低筋粉':'低筋面粉','中筋粉':'中筋面粉','咸蛋黄':'咸蛋黄（生腌）','糖霜':'糖霜/糖粉','酸奶':'酸奶（安慕希）','芝士片':'芝士片（安佳）','咖啡粉':'咖啡粉（速溶）','抹茶粉':'抹茶粉（烘焙级）','巧克力':'巧克力（烘焙）','花生油':'花生油（一级压榨）','大豆油':'大豆油（一级）','南瓜粉':'南瓜粉（烘焙）','核桃':'核桃仁','奶粉':'全脂奶粉','纯开心果酱':'开心果酱','开心果膏':'开心果酱','开心果仁碎':'开心果碎','碎开心果仁':'开心果碎','开心果碎仁':'开心果碎','黄柠檬汁':'柠檬汁','浓缩柠檬汁':'柠檬汁','西西里柠檬汁':'柠檬汁'};
const ALL_PRICE_ALIASES={...ALIASES,...EXTRA_ALIASES,...PANTRY_ALIASES};
const PRICE_ALIAS_KEYS=new Map(Object.entries(ALL_PRICE_ALIASES).map(([alias,target])=>[norm(alias),norm(target)]));
const priceNameKey=name=>norm(name).replace(/(?:\(烘焙用\)|\(烘焙专用\)|\(食用\))$/,'');
const LIQUID_DENSITY=new Map([['纯牛奶',1.03],['牛奶',1.03],['柠檬汁',1.04],['食水',1],['水',1]].map(([name,density])=>[norm(name),density]));
const CATALOG_V2_ADDITIONS=[{name:'食水',group:'其他',kind:'weight',unit:'千克(kg)',unitPrice:.00275,yuanPerKg:.00275,spec:'自来水 1立方米约1000kg',source:'参考估算：佛发改价格〔2026〕13号，2027-01-01起非居民用水2.75元/m³，不含其他费用',origin:'佛山',updatedAt:'2026-11-27'}];
// Verified supplier listings serve as editable reference prices, not live quotes.
const CATALOG_V3_ADDITIONS=[
 {name:'开心果酱',group:'酱料调味',kind:'weight',unit:'千克(kg)',unitPrice:240,yuanPerKg:240,spec:'纯开心果酱，20kg 桶装参考',source:'上海众腾贸易供应商报价 https://www.sh-zhongteng.com/products/show22460725.html （纯酱，参考非实时）',origin:'美国原料',updatedAt:'2026-12-02'},
 {name:'开心果碎',group:'坚果果干',kind:'weight',unit:'千克(kg)',unitPrice:100,yuanPerKg:100,spec:'去壳果仁碎，批发参考',source:'惠农网供应商挂牌价（伊朗开心果仁半片/碎）https://www.cnhnb.com/homepage/183785666/ （参考非实时）',origin:'伊朗',updatedAt:'2026-12-02'},
 {name:'柠檬汁',group:'酱料调味',kind:'weight',unit:'升(L)',unitPrice:40,yuanPerKg:null,spec:'瓶装200ml/8元；滴量估算1滴≈0.05ml',source:'广联晶晶烘焙原料店挂牌价 https://detail.youzan.com/show/goods?alias=26u9dqfqic5vh （参考非实时）',origin:'意大利',updatedAt:'2026-12-02'}
];
// Versioned batches keep upgrades additive. Do not reinsert previously
// removed entries or shadow an existing purchase under a known synonym.
const CATALOG_UPDATES=[
  [2,CATALOG_V2_ADDITIONS], [3,CATALOG_V3_ADDITIONS], [4,TABLE_PRICES], [5,PANTRY_PRICES]
];
const PRICE_CATALOG_REVISION=CATALOG_UPDATES.at(-1)[0];
const REFERENCE_PRICE_ADDITIONS=CATALOG_UPDATES.flatMap(([,items])=>items);
// The index owns positions, never prices. Reuse it when the names are unchanged,
// including after a user edits an amount or replaces a product at the same position.
const catalogCache=new WeakMap()
function priceIndex(prices){
 const old=catalogCache.get(prices)
 if(old&&old.keys.length===prices.length&&old.keys.every((name,i)=>name===prices[i].name))return old
 const keys=[],exact=new Map(),simple=new Map(),aliases=new Map()
 function unique(map,key,i){if(key)map.set(key,map.has(key)?-1:i)}
 prices.forEach((p,i)=>{
  const k=norm(p.name),alias=priceNameKey(p.name)
  keys.push(p.name);if(!exact.has(k))exact.set(k,i)
  unique(simple,alias,i);unique(aliases,PRICE_ALIAS_KEYS.get(alias),i)
 })
 const index={keys,exact,simple,aliases}
 catalogCache.set(prices,index)
 return index
}

export function lookupPrice(name,prices,recipe){
  const key=norm(name);if(!key)return null;
  const idx=priceIndex(prices),exact=idx.exact.get(key);if(exact!=null)return prices[exact];
  const canonicalKey=priceNameKey(name);
  const first=idx.simple.get(canonicalKey);if(first>=0)return prices[first];
  if(key==='面糊'){
    const base=SEEDS.find(r=>r.name==='面糊');
    if(base){const c=recipeCosts(base,prices),grams=base.ingredients.reduce((sum,i)=>sum+(unitName(i.unit)==='克(g)'?(qty(i.amount)||0):0),0);
      if(c.complete&&grams>0)return {name:'面糊（配方成本估算）',group:'半成品',kind:'weight',unit:'千克(kg)',unitPrice:c.total/grams*1000,yuanPerKg:c.total/grams*1000,source:'按精选库「面糊」配方原料总重及当前采购价换算，未计加工损耗'};
    }
  }
  const target=key==='预拌粉'&&/麻薯/.test(recipe?.name||'')?'麻薯预拌粉':PRICE_ALIAS_KEYS.get(canonicalKey)||null;
  if(target){const dest=norm(target),pos=idx.exact.get(dest)??idx.simple.get(dest);if(pos>=0)return prices[pos]}
  // A uniquely identified synonym in a user's own catalog is also valid.
  const found=idx.aliases.get(norm(target||canonicalKey));
  return found>=0?prices[found]:null;
}
// Only use an explicit, single-pack ratio supplied with a purchase price.
// A generic "bag" in a recipe has no implied weight.
const massKg={'克(g)':.001,'千克(kg)':1,'毫克':.000001,'斤':.5,'两':.05};
const volumeMl={'毫升(ml)':1,'升(L)':1000,'茶匙':5,'汤匙':15,'滴':.05};
const vanillaUnits=new Set(['根','支','条','个']);
const packageUnits=new Set(['包','袋','盒','瓶','罐']);
function unpackPrice(price){
  const unit=unitName(price.unit);
  if(!packageUnits.has(unit))return null;
  const match=norm(price.spec).match(/^(\d+(?:\.\d+)?)(kg|g|mg|ml|l|克|千克|公斤|斤|两|毫克|毫升|升)\/(包|袋|盒|瓶|罐)$/);
  if(!match||match[3]!==unit||!(Number(match[1])>0))return null;
  return {unit:unitName(match[2]),amount:Number(match[1])};
}
export function itemUnitPrice(item,price){
  const override=qty(item.override);
  if(override!==null)return {value:override,mode:'manual'};
  if(!price)return null;
  const u=unitName(item.unit),purchase=unitName(price.unit);
  const value=qty(price.unitPrice),perKg=qty(price.yuanPerKg);
  if(u===purchase&&value!==null)return {value,mode:'reference'};
  const name=PRICE_ALIAS_KEYS.get(priceNameKey(price.name))||priceNameKey(price.name);
  if(value!==null&&((price.kind==='piece'&&PIECES.has(u)&&PIECES.has(purchase))||
    (name==='香草荚'&&vanillaUnits.has(u)&&vanillaUnits.has(purchase))))return {value,mode:'reference'};
  const pack=unpackPrice(price),pu=pack?.unit??purchase;
  const direct=pack&&value!==null?value/pack.amount:value;
  const density=LIQUID_DENSITY.get(name);
  const basis=Object.hasOwn(massKg,pu)&&direct!==null?direct/massKg[pu]:perKg;
  if(Object.hasOwn(massKg,u)){
    if(basis!==null)return {value:basis*massKg[u],mode:'reference'};
    const liter=pu==='升(L)'?direct:pu==='毫升(ml)'&&direct!==null?direct*1000:null;
    return density&&liter!==null?{value:liter/density*massKg[u],mode:'reference',approx:true}:null;
  }
  if(Object.hasOwn(volumeMl,u)){
    // Drops are approximate and only supported for known liquids.
    const approx=!['毫升(ml)','升(L)'].includes(u)||!['毫升(ml)','升(L)'].includes(pu);
    if(u==='滴'&&!density&&name!=='香草精')return null;
    if(['毫升(ml)','升(L)'].includes(pu)&&direct!==null)return {value:direct*volumeMl[u]/volumeMl[pu],mode:'reference',approx};
    return density&&basis!==null?{value:basis*density*volumeMl[u]/1000,mode:'reference',approx:true}:null;
  }
  return null;
}
export function ingredientCost(item,prices,recipe,factor=1){
  const q=qty(item.amount),range=quantityRange(item.amount),price=lookupPrice(item.name,prices,recipe),u=itemUnitPrice(item,price);
  const lower=q??range?.[0]??null,upper=q??range?.[1]??null;
  const cost=lower===null||!u?null:lower*u.value*factor,costMax=upper===null||!u?null:upper*u.value*factor;
  return {...item,scaled:q===null?null:q*factor,cost,costMax,range,price,mode:u?.mode??null,unitPrice:u?.value??null,approx:!!u?.approx};
}
export function recipeCosts(recipe,prices,factor=1){
  factor=Number.isFinite(Number(factor))&&factor>0?Number(factor):1;
  const rows=groupIngredients((recipe.ingredients||[]).filter(x=>String(x.name||'').trim())).flatMap(g=>g.entries.map(({row})=>ingredientCost(row,prices,recipe,factor)));
  const raw=rows.reduce((sum,x)=>sum+(x.cost??0),0),rawMax=rows.reduce((sum,x)=>sum+(x.costMax??0),0);
  const missing=rows.filter(x=>x.cost===null),lossRate=Math.min(100,Math.max(0,num(recipe.loss)))/100;
  const loss=raw*lossRate,lossMax=rawMax*lossRate,packaging=Math.max(0,num(recipe.packaging))*factor;
  const total=raw+loss+packaging,totalMax=rawMax+lossMax+packaging;
  const count=qty(recipe.yieldCount),units=count&&count>0?count*factor:null;
  const complete=missing.length===0&&rows.length>0;
  const perUnit=complete&&units?total/units:null,perUnitMax=complete&&units?totalMax/units:null,selling=qty(recipe.sellingPrice);
  const groups=groupIngredients(rows).map(g=>({...g,raw:g.entries.reduce((s,{row})=>s+(row.cost??0),0),rawMax:g.entries.reduce((s,{row})=>s+(row.costMax??0),0),missing:g.entries.filter(({row})=>row.cost===null).length}));
  return {rows,groups,missing,raw,rawMax,loss,lossMax,packaging,total,totalMax,units,perUnit,perUnitMax,hasRange:totalMax>total,approximate:rows.some(x=>x.approx&&x.cost!==null),complete,margin:perUnit!==null&&selling>0?(selling-perUnitMax)/selling*100:null,marginMax:perUnit!==null&&selling>0?(selling-perUnit)/selling*100:null,profit:perUnit!==null&&selling!==null?selling-perUnitMax:null,profitMax:perUnit!==null&&selling!==null?selling-perUnit:null};
}
// Recipe text accepts ordinary baking shorthand as well as headed or numbered lists.
// A quantity range is kept as a range, not silently rounded to a guessed amount.
const IMPORT_NUMBER=String.raw`(?:\d+(?:\.\d+)?(?:\s*[/⁄]\s*\d+)?|[½¼¾半])`;
const IMPORT_RANGE_SEP=String.raw`[-–—−~～至到]`;
const IMPORT_AMOUNT=IMPORT_NUMBER+String.raw`(?:\s*${IMPORT_RANGE_SEP}\s*${IMPORT_NUMBER})?`;
const IMPORT_UNIT=String.raw`千克\(kg\)|毫升\(ml\)|克\(g\)|升\(l\)|千克|公斤|公克|毫升|毫克|茶匙|汤匙|大勺|小勺|kg|ml|mg|克|升|g|l|斤|两|个|只|枚|勺|滴|片|块|根|支|条|包|袋|盒|瓶|罐|颗|杯|份|撮|市斤|市两|tsp|tbsp`;
const importSuffix=new RegExp(String.raw`^(.+?)[\s:：=]*(${IMPORT_AMOUNT})\s*(${IMPORT_UNIT})?\s*(?:[（(][^()（）]*[)）])?$`,'i');
const importRepeatedRange=new RegExp(String.raw`^(.+?)[\s:：=]*(${IMPORT_NUMBER})\s*(${IMPORT_UNIT})\s*${IMPORT_RANGE_SEP}\s*(${IMPORT_NUMBER})\s*(${IMPORT_UNIT})?\s*$`,'i');
const importPrefix=new RegExp(String.raw`^(${IMPORT_AMOUNT})\s*(${IMPORT_UNIT})\s*(.+)$`,'i');
const importRangeRe=new RegExp(String.raw`^(${IMPORT_NUMBER})\s*${IMPORT_RANGE_SEP}\s*(${IMPORT_NUMBER})$`);
const importNormalize=s=>String(s??'').normalize('NFKC').replace(/⁄/g,'/');
export function normalizeOCRText(value){
 // OCR engines insert spaces between Chinese characters. Preserve English words,
 // line breaks, decimals and all source quantities for the user's verification.
 return String(value??'').replace(/\r\n?/g,'\n').replace(/[\u200B\uFEFF]/g,'').replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu,'$1').split('\n').map(s=>s.trim()).join('\n').trim();
}
// Only normalise well-established OCR character confusions in food terms.
// Never silently "correct" a number, decimal or unit from an image.
export function normalizeOCRRecipeText(value){
 return normalizeOCRText(value)
  .replace(/奶酷(?=包|酱|着|桨|[：:（(\s\d]|$)/gm,'奶酪')
  .replace(/奶酪[着桨](?=\s*[:：(\[（]|$)/gm,'奶酪酱');
}
const importKnownNames=new Set([...PRICE_SEEDS.map(p=>p.name),...REFERENCE_PRICE_ADDITIONS.map(p=>p.name),...Object.keys(ALL_PRICE_ALIASES)].map(norm));
const importTimeOrTemp=/(?:\d+(?:\.\d+)?\s*(?:℃|°(?:[CF])?|摄氏度|华氏度|度|分钟|小时|秒钟|秒|mins?\b|hrs?\b|h\b|s\b)|^(?:上下火|上火|下火|烤箱预热|预热烤箱))/i;
const importActionLead=/^(?:将|把|再加入|加入|倒入|放入|放进|放到|放烤箱|放冰箱|放冷藏|放凉|放冷却|搅拌|混合|混匀|拌匀|翻拌|打发|打散|打至|打匀|筛入|过筛|过滤|烘烤|烤制|烤至|烤箱|入炉|进炉|预热|准备|冷藏|冷冻|静置|醒发|发酵|加热|煮沸|煮至|取出|拿出|出炉|脱模|装入|盖上|切成|切碎|揉匀|揉成|按压|倒出|刷上|涂抹|(?:煮|烤|蒸|炸|炒|焖|炖|煎)(?=\s*\d|至|到|熟|一下)|继续|然后|接着|最后|先将|先把|先加入|至表面)/;
const importActionBody=/(?:搅拌均匀|混合均匀|打发至|烤至|打散|拌匀|混匀|搅匀|搅拌|打发|倒入|放入|放进|放烤箱|拿出来|取出来|出炉|冷却|脱模|静置|发酵|冷藏|冷冻|融化|过筛|呈现|变成)/;
function importSimpleName(name){return name.length>0&&name.length<=60&&/[\p{L}]/u.test(name)&&!/[，,、。！？!?；;：:\n]/.test(name)&&!importActionLead.test(name)&&!/[-–—−~～]$|[0-9]\s*[至到]$/.test(name)}
export function quantityRange(value){
 const m=importNormalize(value).trim().match(importRangeRe);if(!m)return null;
 const min=qty(m[1]),max=qty(m[2]);return min!==null&&max!==null&&min<=max?[min,max]:null;
}
export function formatIngredientAmount(amount,unit,factor=1){
 const range=quantityRange(amount),q=qty(amount),suffix=unit?' '+unit:'';
 if(range)return range.map(v=>displayQty(v*factor)).join('–')+suffix;
 if(q!==null)return displayQty(q*factor)+suffix;
 return amount?String(amount)+(unit&&unit!=='适量'?suffix:''):String(unit||'');
}
function importIngredientLine(raw,group='食材'){
 const line=importNormalize(raw).trim();
 if(importTimeOrTemp.test(line)||importActionLead.test(line))return null;
 let n='',a='',u='',m=line.match(importSuffix),rev=line.match(importPrefix),repeated=line.match(importRepeatedRange);
 // A leading quantity with an explicit unit has priority over a name ending in a digit.
 if(repeated){n=repeated[1];a=repeated[2]+'-'+repeated[4];u=repeated[3];if(repeated[5]&&unitName(u)!==unitName(repeated[5]))return null}
 else if(rev){a=rev[1];u=rev[2];n=rev[3]}else if(m){n=m[1];a=m[2];u=m[3]||'克(g)'}
 else if((m=line.match(/^(.+?)\s*(?:适量|少许)$/))||(m=line.match(/^(?:适量|少许)\s*(.+)$/))){n=m[1];u='适量'}else return null;
 n=n.trim().replace(/[\s:：=]+$/,'');a=a.trim().replace(/\s+/g,'').replace(/⁄/g,'/');
 const range=quantityRange(a);if(range)a=a.replace(/[-–—−~～至到]/,'-');
 if(!importSimpleName(n)||a&&qty(a)===null&&!range)return null;
 return {...freshIngredient(),name:n,amount:a,unit:unitName(u),group};
}
const importSection=/^(?:[【\[]\s*)?(食材(?:清单|列表)?|原料(?:清单|列表)?|材料(?:清单|列表)?|配料(?:表)?|配方|用料|制作(?:过程|步骤|方法)?|做法|步骤|烹饪(?:步骤)?|操作(?:步骤)?|备注|小贴士|提示|注意事项|温馨提示|tips?)\s*(?:[】\]])?(?:\s*[:：]\s*(.*))?$/i;
const importNumbered=/^(?:(?:步骤\s*)?\d+(?:[、)）]|[.．](?!\d))|第[一二三四五六七八九十\d]+步[:：]?|[①②③④⑤⑥⑦⑧⑨⑩])\s*/;
// Named component headings can be short (面团 / 馅料 / A组), bracketed,
// prefixed with 食材清单一, or carry an output hint such as （可做6个）.
// A look-ahead to actual ingredient rows prevents arbitrary prose from becoming a group.
const importGroupPrefix=/^(?:食材(?:清单|列表)?|原料(?:清单|列表)?|材料(?:清单|列表)?|配料(?:表)?|用料|分组)(?:\s*[一二三四五六七八九十\dA-Z]+)?\s*[:：]\s*(.+)$/i;
const importComponent=/(?:面团|面糊|面包体|蛋糕体|蛋糕胚|蛋糕坯|饼底|塔底|塔皮|酥皮|饼皮|派皮|外皮|内馅|馅料|夹心|馅|酱|酱料|乳霜|奶油霜|卡仕达|糖浆|糖液|淋面|镜面|装饰|表面|撒面|裱花|辅料|主料|调料|蘸料|材料|原料|用料|食材|配料|部分|组|液种|中种|汤种|烫种|老面|预拌粉|酥粒|酥顶)$/;
const importGenericComponent=/^(?:面团|面糊|面包体|蛋糕体|蛋糕胚|蛋糕坯|饼底|塔底|塔皮|酥皮|饼皮|派皮|外皮|内馅|馅料|夹心|馅|酱料|糖浆|淋面|装饰|表面|辅料|主料|调料|材料|原料|食材|配料|[A-Z\d一二三四五六七八九十]+组)$/i;
const importNoise=/^(?:#|＃|大家都在搜|共\s*\d+\s*条评论|展开(?:全文|更多|评论)|收起(?:全文|评论)|编辑于|发布于|点赞|不喜欢|让大家听到你的声音|回复(?:\s|$)|作者\s*$|[\d:：%.\s]+$)/;
const stripImportDecoration=value=>String(value).trim().replace(/^(?:[\s•·*—\-]+|[\p{Extended_Pictographic}\uFE0F\u200D]+)+/u,'').trim();
const importList=line=>{const parts=line.split(/[，,、；;]/).map(s=>s.trim()).filter(Boolean);return parts.length&&parts.every(s=>importIngredientLine(s))?parts:null};
function importYield(raw){
 const line=importNormalize(raw);
 const m=line.match(/^(.*?)(?:\s*[（(]\s*)((?:(?:可做|可制作|可出|出品|约|共)\s*)?(\d+)\s*(个|份|块|杯|条|盒|盘)(?:\s*(?:的?量|份量|用量|左右))?)\s*[）)]\s*$/);
 const plain=line.match(/^(?:可做|可制作|可出|出品|份量|产量)\s*[:：]?\s*(\d+)\s*(个|份|块|杯|条|盒|盘)(?:左右)?$/);
 return m?{head:m[1].trim(),count:+m[3],unit:m[4]}:plain?{head:'',count:+plain[1],unit:plain[2]}:null;
}
function importGroupHeading(raw,next,seenContent,title,mode){
 const line=stripImportDecoration(importNormalize(raw)).replace(importNumbered,'').trim();
 if(!line||importTimeOrTemp.test(line)||importActionLead.test(line)||importNoise.test(line)||importIngredientLine(line))return null;
 const y=importYield(line),base=(y?.head??line).trim(),bracket=/^[【\[][^】\]]+[】\]]\s*[:：]?$/.test(base);
 let value=base.replace(/^[【\[]|[】\]](?=\s*[:：]?$)/g,'').trim();
 const pref=value.match(importGroupPrefix);
 if(pref)value=pref[1].trim();
 let inline='',colon=value.match(/^(.+?)\s*[:：]\s*(.*)$/);
 if(colon){value=colon[1].trim();inline=colon[2].trim()}
 else value=value.replace(/[:：]$/,'').trim();
 const rest=inline&&importList(inline);
 if(inline&&!rest)return null;
 const hasRows=!!rest||!!next;
 const explicit=!!pref||bracket||!!colon||!!y;
 if(!hasRows||!importSimpleName(value)||value.length>36||/[|｜#]/.test(value)||(!explicit&&(!importComponent.test(value)||importKnownNames.has(norm(value)))))return null;
 if(mode==='steps'&&!explicit)return null;
 // A plain first recipe title is not a component. Strong headings may introduce
 // a named first list; the recipe name is inferred separately.
 if(!explicit&&!seenContent&&!title&&!importGenericComponent.test(value))return null;
 return {name:ingredientGroupName(value),inline:rest||[],yield:y};
}
export function parseRecipeText(text){
 const lines=normalizeOCRText(text).split('\n').map(stripImportDecoration).filter(Boolean);
 const result=freshRecipe();result.ingredients=[];let title='',mode='auto',group='食材',seenContent=false,steps=[],unrecognized=[],namedGroup=false;
 const hasFollowingRows=i=>{
  for(let j=i+1;j<Math.min(lines.length,i+4);j++){
   const next=lines[j].replace(importNumbered,'').trim();
   if(importNoise.test(next))continue;
   if(importList(next))return true;
   const s=next.match(importSection);if(s&&/^(?:食材|原料|材料|配料|用料)/.test(s[1])&&!s[2])continue;
   return false;
  }return false;
 };
 for(let i=0;i<lines.length;i++){
  let raw=lines[i];
  if(importNoise.test(raw)||/[\s（(]作者[）)]?$/.test(raw)||/^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|[\u2000-\u206F]*\d+\s*分钟前)/.test(raw))continue;
  const url=raw.match(/https?:\/\/[^\s，。；]+/i);if(url){
   result.source=url[0];raw=raw.replace(url[0],'').replace(/^(?:来源|链接|参考|原文|食谱链接)\s*[:：]?\s*$/,'').trim();if(!raw)continue;
  }
  const explicitTitle=raw.match(/^(?:配方名称|食谱名称|配方名|食谱名|食谱|标题|菜名)\s*[:：]\s*(.+)$/);
  if(explicitTitle){title=explicitTitle[1].trim().slice(0,120);continue}
  const section=raw.match(importSection);
  if(section){const kind=section[1],content=(section[2]||'').trim();
   mode=/^(?:备注|小贴士|提示|注意事项|温馨提示|tips?)/i.test(kind)?'notes':/^(?:制作|做法|步骤|烹饪|操作)/.test(kind)?'steps':'ingredients';
   if(mode==='notes')continue;
   // Generic headers can appear inside a named subsection without clearing it.
   if(!content)continue;
   // "食材：面团" is a heading; "食材：鸡蛋2个" remains a normal list.
   if(mode==='steps'||importList(content)){raw=content}else if(mode==='ingredients'&&!hasFollowingRows(i)){raw=content}
  }
  if(/^(?:备注|小贴士|注意事项|温馨提示|提示|tips?\b)/i.test(raw)){mode='notes';continue}
  if(mode==='notes')continue;
  // Common recipe captions: title | short description | tutorial. Never treat
  // the entire social-media caption as an ingredient or as a group name.
  if(!result.ingredients.length&&/[|｜]/.test(raw)){
   const head=raw.split(/[|｜]/)[0].trim();
   if(importSimpleName(head)&&!importIngredientLine(head)){title=head.slice(0,120);continue}
  }
  const heading=importGroupHeading(raw,hasFollowingRows(i),seenContent,title,mode);
  if(heading){
   if(!namedGroup&&result.ingredients.length&&title&&group==='食材'&&heading.name!==title)
    for(const row of result.ingredients)if(row.group==='食材')row.group=ingredientGroupName(title);
   group=heading.name;namedGroup=true;mode='ingredients';
   if(!result.ingredients.length&&(!title||heading.yield&&!importGenericComponent.test(group)&&!title.includes(group))&&!importGenericComponent.test(group))title=group;
   if(heading.yield&&!result.ingredients.length&&!result.yieldCount){result.yieldCount=heading.yield.count;result.yieldUnit=heading.yield.unit}
   if(heading.inline.length){result.ingredients.push(...heading.inline.map(s=>importIngredientLine(s,group)));seenContent=true}
   continue;
  }
  const numbered=importNumbered.test(raw);
  const line=raw.replace(importNumbered,'').trim();if(!line)continue;
  const normalized=importNormalize(line),yieldInfo=importYield(normalized);
  if(yieldInfo&&!yieldInfo.head){if(!result.yieldCount){result.yieldCount=yieldInfo.count;result.yieldUnit=yieldInfo.unit}continue}
  if(yieldInfo&&!result.ingredients.length&&!result.yieldCount&&!importIngredientLine(normalized)){
   if(yieldInfo.head&&!title&&importSimpleName(yieldInfo.head))title=yieldInfo.head;
   result.yieldCount=yieldInfo.count;result.yieldUnit=yieldInfo.unit;continue;
  }
  if(mode==='steps'||importTimeOrTemp.test(normalized)||importActionLead.test(normalized)){
   steps.push(line);seenContent=true;if(mode==='ingredients')mode='auto';continue;
  }
  // Split a list only when each item is clearly an ingredient, or a clear action follows the list.
  const parts=line.split(/[，,、；;]/).map(s=>s.trim()).filter(Boolean);
  if(parts.length>1){const rows=parts.map(s=>importIngredientLine(s,group)),firstNon=rows.findIndex(r=>!r);
   if(firstNon<0){result.ingredients.push(...rows);seenContent=true;continue}
   if(firstNon>0){const rest=parts.slice(firstNon).join('，');if(importActionLead.test(rest)||importActionBody.test(rest)||importTimeOrTemp.test(rest)){result.ingredients.push(...rows.slice(0,firstNon));steps.push(rest);seenContent=true;if(mode==='ingredients')mode='auto';continue}}
  }
  const ingredient=importIngredientLine(line,group);
  if(ingredient){result.ingredients.push(ingredient);seenContent=true;continue}
  if(numbered||importActionBody.test(normalized)){steps.push(line);seenContent=true;if(mode==='ingredients')mode='auto';continue}
  // A line with no quantity is accepted only if it is a known ingredient.
  // Uncertain headings / social metadata are reviewed rather than turned into food.
  if(importSimpleName(normalized)&&importKnownNames.has(norm(normalized))){
   result.ingredients.push({...freshIngredient(group),name:normalized});seenContent=true;continue;
  }
  if(!title&&!result.ingredients.length&&mode==='auto'&&normalized.length<=48&&importSimpleName(normalized)&&!/[，,。！？!?]/.test(normalized)){
   title=line.slice(0,120);continue;
  }
  unrecognized.push(raw);
 }
 result.name=title;result.steps=steps;result.note='';result.unrecognized=unrecognized;
 result.category=/曲奇|桃酥|饼干/.test(title)?'饼干':/慕斯/.test(title)?'慕斯':/面包|吐司|可颂|奶酪包|餐包|甜包|排包|贝果|菠萝包/.test(title)?'面包':/蛋糕|布朗尼|芝士|戚风|巴斯克/.test(title)?'蛋糕':/奶茶|咖啡|饮品/.test(title)?'饮品':'其他';
 if(!result.ingredients.length)result.ingredients=[freshIngredient()];
 return result;
}
export function normalizePrice(p){
  const name=String(p?.name||'').trim();const v=qty(p?.unitPrice);
  if(!name||v===null)return null;const unit=unitName(p.unit);
  return {name,group:String(p.group||'自定义'),kind:p.kind==='piece'?'piece':'weight',unit,unitPrice:v,yuanPerKg:qty(p.yuanPerKg)??(unit==='千克(kg)'?v:unit==='克(g)'?v*1000:null),source:String(p.source||'自定义采购价格'),updatedAt:String(p.updatedAt||new Date().toISOString().slice(0,10)),origin:String(p.origin||''),spec:String(p.spec||'')};
}
function normalizeMilestones(value){
 return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.name==='string'&&typeof x.recipeId==='string'&&Number.isFinite(Date.parse(x.at))&&(x.mode==='ingredients'?num(x.ingredientCount)>0:num(x.stepCount)>0)).map(x=>({id:safeId(x.id),recipeId:safeId(x.recipeId),...(Number.isInteger(x.badge)&&x.badge>=0&&x.badge<=8?{badge:x.badge}:{}),name:x.name.slice(0,180),factor:Math.min(20,Math.max(.5,num(x.factor,1))),mode:x.mode==='ingredients'?'ingredients':'steps',stepCount:x.mode==='ingredients'?0:Math.max(1,Math.floor(num(x.stepCount))),ingredientCount:x.mode==='ingredients'?Math.max(1,Math.floor(num(x.ingredientCount))):0,at:x.at})).slice(0,200)
}
export const validAvatar=value=>typeof value==='string'&&(
 ['yunzai','hero','explore','launch','initial'].includes(value)||
 /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value)&&value.length<140000
)?value:'yunzai';
export function defaultState(){
  return {version:1,recipes:[],prices:clone([...PRICE_SEEDS,...REFERENCE_PRICE_ADDITIONS]),priceCatalogRevision:PRICE_CATALOG_REVISION,favorites:[],recent:[],shopping:[],plans:[],milestones:[],categories:[],priceHistory:[],profile:{name:'',avatar:'yunzai'},draft:null};
}
export function sanitizeState(raw){
  const base=defaultState();if(!raw||typeof raw!=='object')return base;
  const recipes=Array.isArray(raw.recipes)?raw.recipes.map(x=>normalizeRecipe(x)).filter(Boolean):[];
  const ps=Array.isArray(raw.prices)?raw.prices.map(normalizePrice).filter(Boolean):[];
  if(ps.length){
    const revision=num(raw.priceCatalogRevision,1);
    for(const [version,items] of CATALOG_UPDATES){
      if(revision>=version)continue;
      const missing=items.filter(p=>!lookupPrice(p.name,ps));
      ps.push(...clone(missing));
    }
  }
  return {...base,recipes,milestones:normalizeMilestones(raw.milestones),prices:ps.length?ps:base.prices,favorites:Array.isArray(raw.favorites)?raw.favorites.filter(x=>typeof x==='string'):[],recent:Array.isArray(raw.recent)?raw.recent.filter(x=>typeof x==='string').slice(0,20):[],shopping:Array.isArray(raw.shopping)?raw.shopping.filter(x=>x&&x.name).map(x=>({id:safeId(x.id),name:String(x.name),unit:unitName(x.unit),amount:Math.max(0,num(x.amount)),done:!!x.done})):[],plans:Array.isArray(raw.plans)?raw.plans.filter(x=>x&&typeof x.recipeId==='string').map(x=>({id:safeId(x.id),recipeId:safeId(x.recipeId),factor:Math.min(20,Math.max(.5,num(x.factor,1)))})):[],categories:Array.isArray(raw.categories)?raw.categories.filter(x=>typeof x==='string'):[],priceHistory:Array.isArray(raw.priceHistory)?raw.priceHistory.slice(0,200):[],profile:{name:String(raw.profile?.name||'').slice(0,30),avatar:validAvatar(raw.profile?.avatar)},draft:raw.draft&&typeof raw.draft==='object'?raw.draft:null};
}
export function readState(storage){try{storage??=globalThis.localStorage;const v=storage.getItem(STORAGE_KEY);return v?sanitizeState(JSON.parse(v)):defaultState()}catch{return defaultState()}}
export function writeState(state,storage){try{storage??=globalThis.localStorage;storage.setItem(STORAGE_KEY,JSON.stringify(state));return true}catch{return false}}
export function backupState(state){return {app:'YunXiangPu Next',schema:1,priceCatalogRevision:state.priceCatalogRevision,exportedAt:new Date().toISOString(),recipes:state.recipes,prices:state.prices,favorites:state.favorites,shopping:state.shopping,plans:state.plans,milestones:state.milestones,categories:state.categories,priceHistory:state.priceHistory,profile:state.profile}}
export function parseBackup(input){
  const raw=typeof input==='string'?JSON.parse(input):input;
  const list=Array.isArray(raw)?raw:Array.isArray(raw?.recipes)?raw.recipes:raw?.recipe?[raw.recipe]:raw?.name?[raw]:null;
  if(!list&&!Array.isArray(raw?.prices))throw Error('无法识别备份格式。请导入云享谱 JSON 文件。');
  return {milestones:normalizeMilestones(raw?.milestones),recipes:(list||[]).map(r=>normalizeRecipe(r)).filter(Boolean),prices:(Array.isArray(raw?.prices)?raw.prices:[]).map(normalizePrice).filter(Boolean),categories:(Array.isArray(raw?.categories)?raw.categories:[]).filter(x=>typeof x==='string'),favorites:Array.isArray(raw?.favorites)?raw.favorites.filter(x=>typeof x==='string'):[],shopping:Array.isArray(raw?.shopping)?raw.shopping.filter(x=>x&&typeof x.name==='string'&&qty(x.amount)!==null).map(x=>({id:safeId(x.id),name:x.name,amount:qty(x.amount),unit:unitName(x.unit),done:!!x.done})):[],plans:Array.isArray(raw?.plans)?raw.plans.filter(x=>x&&typeof x.recipeId==='string').map(x=>({id:safeId(x.id),recipeId:x.recipeId,factor:Math.min(20,Math.max(.5,num(x.factor,1)))})):[],priceHistory:Array.isArray(raw?.priceHistory)?raw.priceHistory.filter(x=>x&&typeof x.name==='string'&&typeof x.at==='string'&&qty(x.after)!==null).map(x=>({name:x.name,at:x.at,before:qty(x.before),after:qty(x.after),unit:unitName(x.unit)})):[],profile:{name:String(raw?.profile?.name||'').slice(0,30),avatar:validAvatar(raw?.profile?.avatar)}};
}
export function mergeBackup(state,backup,includePrices=true){
  const next=clone(state),imported=[],mapping=new Map();
  const signature=r=>JSON.stringify([r.name,r.category,r.ingredients.map(i=>[i.name,i.amount,i.unit,i.group,i.override]),r.steps,r.note,r.packaging,r.loss,r.sellingPrice,r.yieldCount,r.yieldUnit,r.cover]);
  for(const r of backup.recipes){const match=next.recipes.find(x=>signature(x)===signature(r));if(match){mapping.set(r.id,match.id);continue}const newR={...r,id:next.recipes.some(x=>x.id===r.id)||SEEDS.some(x=>x.id===r.id)?id():r.id,updatedAt:new Date().toISOString()};delete newR.seed;mapping.set(r.id,newR.id);next.recipes.unshift(newR);imported.push(newR.id)}
  if(includePrices)for(const p of backup.prices){const i=next.prices.findIndex(x=>norm(x.name)===norm(p.name));if(i===-1)next.prices.push(p);else next.prices[i]=p}
  next.categories=[...new Set([...next.categories,...backup.categories])];
  const resolve=rid=>mapping.get(rid)||rid, exists=rid=>next.recipes.some(x=>x.id===rid)||SEEDS.some(x=>x.id===rid);
  next.favorites=[...new Set([...next.favorites,...(backup.favorites||[]).map(resolve).filter(exists)])];
  for(const p of backup.plans||[]){const recipeId=resolve(p.recipeId);if(exists(recipeId)&&!next.plans.some(x=>x.id===p.id||x.recipeId===recipeId&&x.factor===p.factor))next.plans.push({...p,recipeId})}
  next.milestones=normalizeMilestones([...(next.milestones||[]),...(backup.milestones||[]).filter(m=>!(next.milestones||[]).some(x=>x.id===m.id)).map(m=>({...m,recipeId:resolve(m.recipeId)}))].sort((a,b)=>String(b.at).localeCompare(String(a.at))));
  for(const item of backup.shopping||[]){if(!next.shopping.some(x=>x.id===item.id||norm(x.name)===norm(item.name)&&x.unit===item.unit&&x.amount===item.amount&&x.done===item.done))next.shopping.push(item)}
  if(includePrices){for(const h of backup.priceHistory||[])if(!next.priceHistory.some(x=>x.name===h.name&&x.at===h.at))next.priceHistory.push(h);next.priceHistory.sort((a,b)=>String(b.at).localeCompare(String(a.at)));next.priceHistory=next.priceHistory.slice(0,200)}
  if(!next.profile.name&&backup.profile?.name)next.profile.name=backup.profile.name;
  if(next.profile.avatar==='yunzai'&&backup.profile?.avatar)next.profile.avatar=validAvatar(backup.profile.avatar);
  return {state:next,imported:imported.length};
}
export function addToShopping(state,recipe,factor=1){
  for(const row of recipe.ingredients||[]){if(!row.name)continue;const q=qty(row.amount);if(q===null)continue;
    const found=state.shopping.find(x=>norm(x.name)===norm(row.name)&&unitName(x.unit)===unitName(row.unit)&&!x.done);
    if(found)found.amount+=q*factor;else state.shopping.push({id:id(),name:row.name,amount:q*factor,unit:unitName(row.unit),done:false});
  }
}
