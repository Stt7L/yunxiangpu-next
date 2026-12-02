import { PRICE_SEEDS, RAW_RECIPES, ALIASES } from './seed-data.js';

export const STORAGE_KEY = 'yunxiangpu.next.v1';
export const CATEGORIES = ['蛋糕','饼干','面包','慕斯','塔类','酱料','饮品','布丁','冰淇淋','其他'];
export const UNITS = ['克(g)','千克(kg)','毫升(ml)','升(L)','个','枚','只','块','片','包','袋','盒','瓶','杯','汤匙','茶匙','勺','根','颗','滴','适量'];
const PIECES = new Set(['个','枚','只','颗']);
export const clone = x => JSON.parse(JSON.stringify(x));
export const id = () => 'yx_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10);
const safeId = v => typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v)?v:id();
export const norm = val => String(val??'').trim().toLowerCase().replace(/\s+/g,'').replace(/[（]/g,'(').replace(/[）]/g,')');
export const num = (val, fallback=0) => val==='' || val==null || !Number.isFinite(Number(val)) ? fallback : Number(val);
export function qty(val) {
  const s=String(val??'').trim().replace(/½/g,'0.5').replace(/¼/g,'0.25').replace(/¾/g,'0.75');
  if(!s) return null;
  if(/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  const f=s.match(/^(\d+)\s*\/\s*(\d+)$/);return f&&+f[2]>0?+f[1]/+f[2]:null;
}
export function unitName(val) {
  const u=norm(val);
  if(['g','克','克(g)','克g','公克'].includes(u))return '克(g)';
  if(['kg','千克','千克(kg)','千克kg','公斤'].includes(u))return '千克(kg)';
  if(['ml','毫升','毫升(ml)','毫升ml'].includes(u))return '毫升(ml)';
  if(['l','升','升(l)','升l','公升'].includes(u))return '升(L)';
  if(u==='适量'||u==='少许')return '适量';
  return String(val||'克(g)').trim();
}
export const money = val => '¥'+Math.max(0,Number(val)||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const displayQty = val => Number.isFinite(val)?Number(val.toFixed(3)).toString():'—';
export const freshIngredient = () => ({id:id(),name:'',amount:'',unit:'克(g)',group:'食材',override:null});
export const freshRecipe = () => ({id:id(),name:'',category:'其他',cover:'',ingredients:[freshIngredient()],steps:[],note:'',source:'',yieldCount:'',yieldUnit:'份',packaging:0,loss:0,sellingPrice:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
function normalizeIngredient(item, group='食材'){
  if(Array.isArray(item)) item={name:item[0],amount:item[1],unit:item[2]};
  if(!item||typeof item!=='object') return null;
  return {id:id(),name:String(item.name??item.n??'').trim(),amount:String(item.amount??item.qty??item.quantity??''),unit:unitName(item.unit),group:String(item.group??group),override:qty(item.override??item.overrideUnitPrice??item.unitPrice)};
}
export function normalizeRecipe(raw, opts={}){
  if(!raw||typeof raw!=='object')return null;
  const name=String(raw.name??raw.n??raw.title??'').trim().slice(0,120);if(!name)return null;
  let list=[];
  if(Array.isArray(raw.ingredients)) {
    for(const item of raw.ingredients){if(item&&(Array.isArray(item.items)||Array.isArray(item.ingredients))){list.push(...(item.items||item.ingredients).map(x=>normalizeIngredient(x,item.name||item.title||'食材')))}else list.push(normalizeIngredient(item))}
  }else if(Array.isArray(raw.ingredientGroups||raw.groups)){
    for(const g of raw.ingredientGroups||raw.groups){if(!g)continue;list.push(...(g.items||g.ingredients||g.ings||[]).map(x=>normalizeIngredient(x,g.name??g.title??'食材')))}
  }else if(Array.isArray(raw.ings))list=raw.ings.map(x=>normalizeIngredient(x));
  const steps=Array.isArray(raw.steps)?raw.steps.map(s=>typeof s==='string'?s:String(s?.text||s?.description||'')).filter(Boolean):String(raw.steps||'').split(/\r?\n/).filter(Boolean);
  const safeCover=String(raw.cover??raw.image??'');
  return {id:safeId(opts.id||raw.id),name,category:String(raw.category??raw.c??'其他').slice(0,28),cover:opts.seed?'seed:'+raw.coverId:(/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(safeCover)||/^seed:\d+$/.test(safeCover)?safeCover:''),ingredients:list.filter(x=>x&&x.name),steps,note:String(raw.note??raw.notes??''),source:String(raw.source??raw.sourceUrl??''),yieldCount:qty(raw.yieldCount??raw.servings??raw.yield)||'',yieldUnit:String(raw.yieldUnit||'份').slice(0,10),packaging:Math.max(0,num(raw.packaging)),loss:Math.min(100,Math.max(0,num(raw.loss))),sellingPrice:qty(raw.sellingPrice)??'',createdAt:String(raw.createdAt||new Date().toISOString()),updatedAt:String(raw.updatedAt||new Date().toISOString()),...(opts.seed?{seed:true}:{})};
}
export const SEEDS=RAW_RECIPES.map(r=>normalizeRecipe(r,{id:r.id,seed:true})).filter(Boolean);
// Additional exact equivalents, using existing, editable reference prices.
const EXTRA_ALIASES={'咸蛋黄':'咸蛋黄（生腌）','糖霜':'糖霜/糖粉','酸奶':'酸奶（安慕希）','芝士片':'芝士片（安佳）','咖啡粉':'咖啡粉（速溶）','抹茶粉':'抹茶粉（烘焙级）','巧克力':'巧克力（烘焙）','花生油':'花生油（一级压榨）','大豆油':'大豆油（一级）','南瓜粉':'南瓜粉（烘焙）','核桃':'核桃仁','奶粉':'全脂奶粉'};
const ALL_PRICE_ALIASES={...ALIASES,...EXTRA_ALIASES};
const REFERENCE_PRICE_ADDITIONS=[{name:'食水',group:'其他',kind:'weight',unit:'千克(kg)',unitPrice:.00275,yuanPerKg:.00275,spec:'自来水 1立方米约1000kg',source:'参考估算：佛发改价格〔2026〕13号，2027-01-01起非居民用水2.75元/m³，不含其他费用',origin:'佛山',updatedAt:'2026-11-27'}];
export function lookupPrice(name,prices,recipe){
  const key=norm(name);if(!key)return null;
  const exact=prices.find(p=>norm(p.name)===key);if(exact)return exact;
  if(key==='面糊'){
    const base=SEEDS.find(r=>r.name==='面糊');
    if(base){const c=recipeCosts(base,prices),grams=base.ingredients.reduce((sum,i)=>sum+(unitName(i.unit)==='克(g)'?(qty(i.amount)||0):0),0);
      if(c.complete&&grams>0)return {name:'面糊（配方成本估算）',group:'半成品',kind:'weight',unit:'千克(kg)',unitPrice:c.total/grams*1000,yuanPerKg:c.total/grams*1000,source:'按精选库「面糊」配方原料总重及当前采购价换算，未计加工损耗'};
    }
  }
  const aliasKey=Object.keys(ALL_PRICE_ALIASES).find(x=>norm(x)===key);
  const target=key==='预拌粉'&&/麻薯/.test(recipe?.name||'')?'麻薯预拌粉':aliasKey?ALL_PRICE_ALIASES[aliasKey]:null;
  return target?prices.find(p=>norm(p.name)===norm(target))||null:null;
}
export function itemUnitPrice(item,price){
  const override=qty(item.override);
  if(override!==null)return {value:override,mode:'manual'};
  if(!price)return null;
  const u=unitName(item.unit),pu=unitName(price.unit);
  const direct=qty(price.unitPrice), perKg=qty(price.yuanPerKg);
  if(u===pu&&direct!==null)return {value:direct,mode:'reference'};
  if(price.kind==='piece'&&PIECES.has(u)&&PIECES.has(pu)&&direct!==null)return {value:direct,mode:'reference'};
  if(u==='克(g)'||u==='千克(kg)'){
    const basis=perKg??(pu==='千克(kg)'?direct:pu==='克(g)'&&direct!==null?direct*1000:null);
    return basis===null?null:{value:u==='克(g)'?basis/1000:basis,mode:'reference'};
  }
  if(u==='毫升(ml)'||u==='升(L)'){
    if(pu==='毫升(ml)'&&direct!==null)return {value:u==='升(L)'?direct*1000:direct,mode:'reference'};
    if(pu==='升(L)'&&direct!==null)return {value:u==='毫升(ml)'?direct/1000:direct,mode:'reference'};
    // Density is not assumed: avoid silently converting arbitrary mass prices to volume.
    return null;
  }
  return null;
}
export function recipeCosts(recipe,prices,factor=1){
  factor=Number.isFinite(Number(factor))&&factor>0?Number(factor):1;
  let raw=0;const rows=(recipe.ingredients||[]).filter(x=>String(x.name||'').trim()).map(item=>{
    const q=qty(item.amount),price=lookupPrice(item.name,prices,recipe),u=itemUnitPrice(item,price);
    const cost=q===null||!u?null:q*u.value*factor;if(cost!==null)raw+=cost;
    return {...item,scaled:q===null?null:q*factor,cost,price,mode:u?.mode??null,unitPrice:u?.value??null};
  });
  const missing=rows.filter(x=>x.cost===null);
  const loss=raw*Math.min(100,Math.max(0,num(recipe.loss)))/100;
  const packaging=Math.max(0,num(recipe.packaging))*factor;
  const total=raw+loss+packaging;
  const count=qty(recipe.yieldCount);const units=count&&count>0?count*factor:null;
  const perUnit=units?total/units:null;const selling=qty(recipe.sellingPrice);
  return {rows,missing,raw,loss,packaging,total,units,perUnit,complete:missing.length===0&&rows.length>0,margin:perUnit!==null&&selling>0?(selling-perUnit)/selling*100:null,profit:perUnit!==null&&selling!==null?selling-perUnit:null};
}
// Recipe text accepts ordinary baking shorthand as well as headed or numbered lists.
// A quantity range is kept as a range, not silently rounded to a guessed amount.
const IMPORT_NUMBER=String.raw`(?:\d+(?:\.\d+)?(?:\s*[/⁄]\s*\d+)?|[½¼¾])`;
const IMPORT_RANGE_SEP=String.raw`[-–—−~～至到]`;
const IMPORT_AMOUNT=IMPORT_NUMBER+String.raw`(?:\s*${IMPORT_RANGE_SEP}\s*${IMPORT_NUMBER})?`;
const IMPORT_UNIT=String.raw`千克\(kg\)|毫升\(ml\)|克\(g\)|升\(l\)|千克|公斤|公克|毫升|毫克|茶匙|汤匙|大勺|小勺|kg|ml|mg|克|升|g|l|斤|两|个|只|枚|勺|滴|片|块|根|包|袋|盒|瓶|颗|杯|份|撮`;
const importSuffix=new RegExp(String.raw`^(.+?)[\s:：=]*(${IMPORT_AMOUNT})\s*(${IMPORT_UNIT})?\s*(?:[（(][^()（）]*[)）])?$`,'i');
const importRepeatedRange=new RegExp(String.raw`^(.+?)[\s:：=]*(${IMPORT_NUMBER})\s*(${IMPORT_UNIT})\s*${IMPORT_RANGE_SEP}\s*(${IMPORT_NUMBER})\s*(${IMPORT_UNIT})?\s*$`,'i');
const importPrefix=new RegExp(String.raw`^(${IMPORT_AMOUNT})\s*(${IMPORT_UNIT})\s*(.+)$`,'i');
const importRangeRe=new RegExp(String.raw`^(${IMPORT_NUMBER})\s*${IMPORT_RANGE_SEP}\s*(${IMPORT_NUMBER})$`);
const importNormalize=s=>String(s??'').normalize('NFKC').replace(/⁄/g,'/');
const importKnownNames=new Set([...PRICE_SEEDS.map(p=>p.name),...Object.keys(ALL_PRICE_ALIASES)].map(norm));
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
export function parseRecipeText(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n').map(l=>l.trim().replace(/^[\s•·*—\-]+/,'').trim()).filter(Boolean);
 const result=freshRecipe();result.ingredients=[];let title='',mode='auto',group='食材',seenContent=false,steps=[],unrecognized=[];
 for(let raw of lines){
  // Explicit blocks are authoritative but a recipe need not contain any headings.
  const section=raw.match(importSection);
  if(section){const kind=section[1],content=(section[2]||'').trim();
   mode=/^(?:备注|小贴士|提示|注意事项|温馨提示|tips?)/i.test(kind)?'notes':/^(?:制作|做法|步骤|烹饪|操作)/.test(kind)?'steps':'ingredients';
   if(mode==='ingredients')group='食材';if(!content||mode==='notes')continue;raw=content;
  }
  const url=raw.match(/https?:\/\/[^\s，。；]+/i);if(url){
   result.source=url[0];raw=raw.replace(url[0],'').replace(/^(?:来源|链接|参考|原文|食谱链接)\s*[:：]?\s*$/,'').trim();if(!raw)continue;
  }
  if(/^(?:备注|小贴士|注意事项|温馨提示|提示|tips?\b)/i.test(raw)){mode='notes';continue}
  if(mode==='notes')continue;
  const explicitTitle=raw.match(/^(?:配方名称|食谱名称|配方名|食谱名|食谱|标题|菜名)\s*[:：]\s*(.+)$/);
  if(explicitTitle){title=explicitTitle[1].trim().slice(0,120);continue}
  const numbered=importNumbered.test(raw);
  const line=raw.replace(importNumbered,'').trim();if(!line)continue;
  const normalized=importNormalize(line);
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
  if(importSimpleName(normalized)&&(mode==='ingredients'||importKnownNames.has(norm(normalized)))){
   result.ingredients.push({...freshIngredient(),name:normalized,group});seenContent=true;continue;
  }
  if(!title&&!seenContent&&mode==='auto'&&normalized.length<=48&&importSimpleName(normalized)&&!/[，,。！？!?]/.test(normalized)){
   title=line.slice(0,120);continue;
  }
  // Preserve ambiguous input for review, but never write to the user's notes.
  unrecognized.push(raw);
 }
 result.name=title;result.steps=steps;result.note='';result.unrecognized=unrecognized;
 result.category=/曲奇|桃酥|饼干/.test(title)?'饼干':/慕斯/.test(title)?'慕斯':/蛋糕|布朗尼|芝士|戚风|巴斯克/.test(title)?'蛋糕':/面包|吐司|可颂/.test(title)?'面包':/奶茶|咖啡|饮品/.test(title)?'饮品':'其他';
 if(!result.ingredients.length)result.ingredients=[freshIngredient()];
 return result;
}
export function normalizePrice(p){
  const name=String(p?.name||'').trim();const v=qty(p?.unitPrice);
  if(!name||v===null)return null;const unit=unitName(p.unit);
  return {name,group:String(p.group||'自定义'),kind:p.kind==='piece'?'piece':'weight',unit,unitPrice:v,yuanPerKg:qty(p.yuanPerKg)??(unit==='千克(kg)'?v:unit==='克(g)'?v*1000:null),source:String(p.source||'自定义采购价格'),updatedAt:String(p.updatedAt||new Date().toISOString().slice(0,10)),origin:String(p.origin||''),spec:String(p.spec||'')};
}
function normalizeMilestones(value){
 return (Array.isArray(value)?value:[]).filter(x=>x&&typeof x.name==='string'&&typeof x.recipeId==='string'&&Number.isFinite(Date.parse(x.at))&&(x.mode==='ingredients'?num(x.ingredientCount)>0:num(x.stepCount)>0)).map(x=>({id:safeId(x.id),recipeId:safeId(x.recipeId),name:x.name.slice(0,180),factor:Math.min(20,Math.max(.5,num(x.factor,1))),mode:x.mode==='ingredients'?'ingredients':'steps',stepCount:x.mode==='ingredients'?0:Math.max(1,Math.floor(num(x.stepCount))),ingredientCount:x.mode==='ingredients'?Math.max(1,Math.floor(num(x.ingredientCount))):0,at:x.at})).slice(0,200)
}
export const validAvatar=value=>typeof value==='string'&&(
 ['yunzai','hero','explore','launch','initial'].includes(value)||
 /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value)&&value.length<140000
)?value:'yunzai';
export function defaultState(){
  return {version:1,recipes:[],prices:clone([...PRICE_SEEDS,...REFERENCE_PRICE_ADDITIONS]),priceCatalogRevision:2,favorites:[],recent:[],shopping:[],plans:[],milestones:[],categories:[],priceHistory:[],profile:{name:'',avatar:'yunzai'},draft:null};
}
export function sanitizeState(raw){
  const base=defaultState();if(!raw||typeof raw!=='object')return base;
  const recipes=Array.isArray(raw.recipes)?raw.recipes.map(x=>normalizeRecipe(x)).filter(Boolean):[];
  const ps=Array.isArray(raw.prices)?raw.prices.map(normalizePrice).filter(Boolean):[];
  if(ps.length&&num(raw.priceCatalogRevision,1)<2)for(const p of REFERENCE_PRICE_ADDITIONS)if(!ps.some(x=>norm(x.name)===norm(p.name)))ps.push(clone(p));
  return {...base,recipes,milestones:normalizeMilestones(raw.milestones),prices:ps.length?ps:base.prices,favorites:Array.isArray(raw.favorites)?raw.favorites.filter(x=>typeof x==='string'):[],recent:Array.isArray(raw.recent)?raw.recent.filter(x=>typeof x==='string').slice(0,20):[],shopping:Array.isArray(raw.shopping)?raw.shopping.filter(x=>x&&x.name).map(x=>({id:safeId(x.id),name:String(x.name),unit:unitName(x.unit),amount:Math.max(0,num(x.amount)),done:!!x.done})):[],plans:Array.isArray(raw.plans)?raw.plans.filter(x=>x&&typeof x.recipeId==='string').map(x=>({id:safeId(x.id),recipeId:safeId(x.recipeId),factor:Math.min(20,Math.max(.5,num(x.factor,1)))})):[],categories:Array.isArray(raw.categories)?raw.categories.filter(x=>typeof x==='string'):[],priceHistory:Array.isArray(raw.priceHistory)?raw.priceHistory.slice(0,200):[],profile:{name:String(raw.profile?.name||'').slice(0,30),avatar:validAvatar(raw.profile?.avatar)},draft:raw.draft&&typeof raw.draft==='object'?raw.draft:null};
}
export function readState(storage){try{storage??=globalThis.localStorage;const v=storage.getItem(STORAGE_KEY);return v?sanitizeState(JSON.parse(v)):defaultState()}catch{return defaultState()}}
export function writeState(state,storage){try{storage??=globalThis.localStorage;storage.setItem(STORAGE_KEY,JSON.stringify(state));return true}catch{return false}}
export function backupState(state){return {app:'YunXiangPu Next',schema:1,exportedAt:new Date().toISOString(),recipes:state.recipes,prices:state.prices,favorites:state.favorites,shopping:state.shopping,plans:state.plans,milestones:state.milestones,categories:state.categories,priceHistory:state.priceHistory,profile:state.profile}}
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
