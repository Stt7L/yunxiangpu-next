import { kitchenFlavor,tasteSummary,collectionNames,earnedSeal,clockLimit,clockSeconds,clockText,stepClocks } from './kitchen.js?v=38';
import { bindGlassDock,bindTastePull,guardTouchZoom } from './gestures.js?v=40';
import { ASSETS } from './assets.js?v=38';
import { ICON_PATHS, INGREDIENT_ICON_PATHS } from './icons.js?v=19';
import { motionAllowed, playMotion, cancelMotion, spring, revealIn, stopReveal, prepareImages, numberSnapshot, animateNumbers, animateValue } from './motion.js';
import { CloudWorkspace, createCloudClient, supabaseTransport, chooseSessionPersistence, sessionPersistence, sharedTransport, mergeSharedCatalog } from './cloud.js?v=39';
import { drawRecipePack, bindPackInteractions, bindPackTear, playPackReveal } from './pack.js?v=38';
import { NEXT_SITE_URL, SUPABASE_URL } from './cloud-config.js';
import { SEEDS, CATEGORIES, UNITS, defaultState, validAvatar, clone, id, norm, num, qty, unitName, money, moneyRange, displayQty, freshRecipe, freshIngredient, groupIngredients, ingredientGroupName, normalizeRecipe, lookupPrice, itemUnitPrice, ingredientCost, recipeCosts, parseRecipeText, quantityRange, normalizeOCRRecipeText, formatIngredientAmount, normalizePrice, readState, writeState, backupState, parseBackup, mergeBackup, addToShopping } from './core.js?v=39';

const $ = (s,ctx=document)=>ctx.querySelector(s);
const app=$('#app'), modal=$('#overlay'), toastEl=$('#toast');
const esc = x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths=ICON_PATHS;
const svgIcon=(content,size=21,extra='')=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" shape-rendering="geometricPrecision" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${content}</svg>`;
const I=(name,size=21,extra='')=>svgIcon(paths[name]||paths.info,size,extra);
const iconBtn=(icon,action,label,extra='')=>`<button class="icon-btn" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${I(icon)}</button>`;
const btn=(label,action,icon='',style='primary',extra='')=>`<button class="btn ${style}" data-action="${action}" ${extra}>${icon?I(icon,18):''}<span>${esc(label)}</span></button>`;
// Small, stable URLs keep embedded artwork out of repeated innerHTML parses.
const localArt=new Map()
function asset(key){
 const url=ASSETS[key]||''
 if(!url.startsWith('data:')||!globalThis.URL?.createObjectURL||!globalThis.atob||!globalThis.Blob)return url
 if(localArt.has(key))return localArt.get(key)
 try{
  const raw=atob(url.slice(url.indexOf(',')+1)),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const src=URL.createObjectURL(new Blob([bytes],{type:url.slice(5,url.indexOf(';'))}))
  localArt.set(key,src);return src
 }catch{return url}
}
const artURL=key=>{const src=asset(key);return src?`url('${esc(src.startsWith('data:')?src:new URL(src,document.baseURI).href)}')`:'none'};


const brand=()=>asset('brand/atelier')?`<img src="${asset('brand/atelier')}" alt="" width="42" height="42">`:`<span class="brand-fallback">${I('bowl',25)}</span>`;
const brandIcon=asset('brand/atelier');
const objects={book:0,spark:1,basket:2,coins:3,file:4,award:5,create:6,cloud:7,like:8}
const scenes={kitchen:0,read:1,world:2,shop:3,find:4,timer:5}
const scene=key=>`<img class="scene scene-${key}" src="${asset('brand/cloud-'+scenes[key])}" draggable="false" alt="">`
function toolArt(key){
 const art=key in scenes?'cloud-'+scenes[key]:'utensil-'+objects[key]
 return `<i class="yx-art yx-art-${key}" aria-hidden="true" style="--yx-art:${artURL('brand/'+art)}"></i>`
}
document.documentElement?.style?.setProperty('--chef-food',artURL('brand/taste'))

guardTouchZoom()
document.documentElement?.style?.setProperty('--aq-food',artURL('brand/pantry'))
let state=readState(), page='home', overlay=null, draft=null, filter={recipes:'全部',discover:'全部',prices:'全部'}, query={recipes:'',discover:'',prices:''}, listMode='grid', recipeSort='recent', recipeTab='all', priceEditIndex=-1, toastTimer, draftTimer, installPrompt=null, activeTimer=null, timerRemaining=0, timerEnd=0, cookIndex=0, lastFocus=null;
let renderedPage=null,renderedOverlay=null,cookDone=new Set(),cookCompleting=false;
let cloudClient=null,cloudSync=null,activeUser=null,authInit=null,authBusy=false,authProblem='',profileAvatarDraft='yunzai';
function yxCatalogueRecipe(r){
 const steps=[],summary=[];
 for(const line of r.steps){
   if(/^(总量|合计|总重)\s*[:：]?\s*\d+(?:\.\d+)?\s*(克|g|kg|千克)$/i.test(line.trim())) summary.push(line.trim())
   else steps.push(line.replace(/^\s*\d{1,2}[、.．]\s*(?!\d)/,''))
 }
 const note=r.note?.replace(/^第\d+图(?:\s*·\s*|$)/,'')||'';
 return {...r,steps,note:[...summary,note].filter(Boolean).join('\n')}
}
let sharedRecipes=SEEDS.map(yxCatalogueRecipe),sharedReady=false,sharedAdmin=false,sharedEpoch=0,sharedBusy=false,sharedEditor=false;
const mayManageShared=()=>!!(sharedReady&&sharedAdmin&&activeUser);
async function refreshShared(){if(!cloudClient)return;const epoch=++sharedEpoch,uid=activeUser?.id||null,transport=sharedTransport(cloudClient);sharedAdmin=false;try{const [rows,admin]=await Promise.all([transport.read(),uid?transport.isAdmin():false]);if(epoch!==sharedEpoch||uid!==(activeUser?.id||null))return;sharedRecipes=mergeSharedCatalog(SEEDS.map(yxCatalogueRecipe),rows);sharedReady=true;sharedAdmin=admin===true;}catch{if(epoch===sharedEpoch){sharedReady=false;sharedAdmin=false}}if(epoch===sharedEpoch&&!overlay)renderMain()}
async function writeShared(recipe,deleted=false){if(!mayManageShared()||sharedBusy){toast('共享库管理权限尚不可用','warn');return false}const uid=activeUser.id;sharedBusy=true;try{await sharedTransport(cloudClient).write(recipe,deleted);if(activeUser?.id!==uid)return false;await refreshShared();if(!sharedReady){toast('已保存，暂时无法刷新共享库','warn');return false}return true}catch{toast('共享库更新失败，请检查权限与网络','warn');return false}finally{sharedBusy=false}}
const accountPhase=()=>cloudSync?.phase||'guest';
const phaseText=()=>({guest:'访客模式',loading:'正在读取云端',synced:'云端已同步',pending:'等待同步',syncing:'同步中',offline:'离线 · 待同步',setup:'云端表待启用',conflict:'需要处理同步冲突','cache-error':'本机缓存写入失败'}[accountPhase()]||'访客模式');
const userName=()=>state.profile.name||activeUser?.user_metadata?.display_name||activeUser?.email?.split('@')[0]||'云享谱访客';
const avatarSrc=()=>{const avatar=validAvatar(state.profile?.avatar);return avatar.startsWith('data:')?avatar:asset(({yunzai:'brand/atelier',hero:'brand/cloud-1',explore:'brand/cloud-2',launch:'brand/cloud-4'})[avatar]||'')};
const avatarHTML=()=>!activeUser&&!state.profile.name&&state.profile.avatar==='yunzai'?`<span class="guest-avatar-art yx-art yx-art-me"><img src="${asset('brand/atelier')}" alt=""></span>`:avatarSrc()?`<img src="${esc(avatarSrc())}" alt="" decoding="async">`:`<span class="avatar-initial">${esc(Array.from(userName()).slice(0,1).join('').toUpperCase())}</span>`;
const accountDot=()=>`<span class="sync-dot ${accountPhase()==='synced'?'success':activeUser?'warning':''}"></span>`;
// Account presence is independent of cloud data synchronization.
const identityDot=()=>`<span class="identity-dot ${activeUser?'signed-in':'guest'}" aria-hidden="true"></span>`;
function updateAccountChrome(){yxUpdateBar();
 const badge=app.querySelector?.('.online-label');if(badge)badge.innerHTML=accountDot()+esc(phaseText());
 const a=app.querySelector?.('.rail-profile');if(a)a.innerHTML=avatarHTML();
 const n=app.querySelector?.('.rail-user-name');if(n)n.textContent=activeUser?userName():state.profile.name||'访客';
 const sync=app.querySelector?.('.sync-state-text');if(sync)sync.textContent=phaseText();
}
function accountRender(){updateAccountChrome();if(page==='me'&&!overlay)renderMain()}
function adoptWorkspace(snapshot){state=snapshot;yxRestoreRecent();draft=null;renderMain()}
async function ensureCloud(){
 if(!SUPABASE_URL||location.protocol==='file:')return null;
 if(cloudClient)return cloudClient;
 if(!authInit)authInit=(async()=>{try{
   cloudClient=await createCloudClient();if(!cloudClient)return null;
   cloudSync=new CloudWorkspace({storage:globalThis.localStorage,transport:supabaseTransport(cloudClient),onState:adoptWorkspace,onStatus:accountRender});
   cloudClient.auth.onAuthStateChange((event,session)=>{if(['SIGNED_IN','SIGNED_OUT','INITIAL_SESSION','TOKEN_REFRESHED','USER_UPDATED'].includes(event))setTimeout(()=>{void adoptSession(session)},0)});
   const {data,error}=await cloudClient.auth.getSession();if(!error&&data.session)await adoptSession(data.session);else void refreshShared();
   return cloudClient;
 }catch{authProblem='暂时无法连接账号服务，请联网重试';cloudClient=null;return null}})();
 const result=await authInit;if(!result)authInit=null;return result;
}
async function adoptSession(session){
 const u=session?.user;
 if(u&&activeUser?.id===u.id){activeUser=u;updateAccountChrome();return}
 if(!u&&!activeUser)return;
 closeOverlay(false);if(activeUser)cloudSync?.detach();
 activeUser=u||null;draft=null;sharedAdmin=false;sharedEpoch++;sharedEditor=false;void refreshShared();
 if(!u){state=readState();yxRestoreRecent();renderMain();return}
 state=defaultState();renderMain();await cloudSync.attach(u);
}
const guestHasData=()=>{const g=readState();return !!(g.recipes.length||g.milestones.length||g.favorites.length||g.shopping.length||g.priceHistory.length||g.profile.name||g.profile.avatar!=='yunzai')};

const numberFormats={money,qty:displayQty,percent:v=>v.toFixed(1)+'%',price:v=>'¥'+displayQty(v)};
const nspan=(v,format,key)=>!['total','footer-total'].includes(key)?numberFormats[format](v):`<span data-number="${v}" data-num-format="${format}" data-num-key="${esc(key)}">${numberFormats[format](v)}</span>`;
const hasPricedCost=c=>c.packaging>0||c.rows.length>c.missing.length;
const costText=c=>hasPricedCost(c)?moneyRange(c.total,c.totalMax):'—';
const unitCostText=c=>!c.complete||c.perUnit===null?'—':moneyRange(c.perUnit,c.perUnitMax);
const percentRange=c=>c.margin===null||!c.complete?'—':c.margin===c.marginMax?numberFormats.percent(c.margin):c.margin.toFixed(1)+'–'+numberFormats.percent(c.marginMax);
const totalCostHTML=(c,key)=>!hasPricedCost(c)?'—':c.hasRange||c.total>0&&c.total<.005?costText(c):nspan(c.total,'money',key);
const costExplanation=c=>c.missing.length?c.missing.length+' 项待补价格或用量 · 仅统计已知成本':c.hasRange||c.approximate?'按'+(c.hasRange?'用量区间':'价格库')+'估算'+(c.approximate?' · 含近似单位换算':''):'随配方自动更新';
function missingReason(row){
 if(row.name==='有夹心'&&!row.price&&row.mode!=='manual')return '请确认夹心材料';
 if(!row.price&&row.mode!=='manual')return '待补采购价';
 if(row.unitPrice===null)return ['包','袋','瓶','盒','罐'].includes(row.unit)?'每'+row.unit+'净含量待确认':'单位不兼容';
 return '请确认用量';
}
function ingredientStatus(item,recipe){
 const r=ingredientCost(item,state.prices,recipe),ok=r.cost!==null;
 const label=!item.name?'录入食材后自动匹配':ok?(r.mode==='manual'?'手动单价':r.price&&norm(r.price.name)!==norm(item.name)?'已匹配 · '+r.price.name:'价格库已匹配')+(r.range?' · 区间估算':'')+(r.approx?' · 近似换算':''):missingReason(r);
 return `<span class="${ok?'status-good':'status-warn'}">${I(ok?'checkCircle':'info',14)} ${esc(label)}</span><strong>${ok?moneyRange(r.cost,r.costMax):'—'}</strong>`;
}
const allRecipes=()=>[...state.recipes,...sharedRecipes];
const findRecipe=rid=>sharedRecipes.find(r=>r.id===rid)||state.recipes.find(r=>r.id===rid);
const dateText=()=>new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
const categoryList=()=>[...new Set([...CATEGORIES,...state.categories,...state.recipes.map(r=>r.category)])];
const favored=rid=>state.favorites.includes(rid);
const favoriteCount=()=>state.favorites.filter(r=>findRecipe(r)).length;
const activePriceCount=()=>state.prices.length;
// A cover is only valid for the recipe explicitly storing it. Never borrow a photo from another recipe.
const getCover=r=>/^seed:\d+$/.test(r.cover||'')?asset('covers/RecipeCover'+String(Number(r.cover.split(':')[1])).padStart(2,'0')):/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(r.cover||'')?r.cover:'';
// Typography is a display-only fallback. Never assign a generated or unrelated recipe photo.
function recipeTitleHTML(value){
 const name=String(value||'未命名配方').trim()||'未命名配方';
 const parts=name.match(/^(.+?)\s*([（(][^（）()]{1,30}[）)])$/u);
 return parts?`<span class="recipe-title-main">${esc(parts[1].trim())}</span><span class="recipe-title-qualifier">${esc(parts[2])}</span>`:`<span class="recipe-title-main">${esc(name)}</span>`;
}
const coverNameSize=name=>{const units=Array.from(String(name||'')).reduce((n,c)=>n+(/[\x00-\xFF]/.test(c)?.55:1),0);return units>21?'name-size-xl':units>11?'name-size-long':'name-size-regular'};
const coverPlaceholder=r=>`<div class="cover-art cover-empty name-cover ${coverNameSize(r.name)}" style="--cover-art:${artURL('brand/utensil-0')}" aria-hidden="true"><div class="name-cover-inner"><strong class="name-cover-title">${recipeTitleHTML(r.name)}</strong></div></div>`;
const catTone=c=>({'蛋糕':'pink','饼干':'gold','面包':'gold','慕斯':'pink','酱料':'mint','饮品':'mint','塔类':'pink','其他':'soft'}[c]||'mint');
function persist(show=true){const ok=activeUser?cloudSync?.edit(state)===true:writeState(state);if(!ok&&show)toast('存储空间不足或浏览器已禁用本地存储。请尽快导出备份。','warn');return ok}
function toast(message,type='ok'){
  clearTimeout(toastTimer);toastEl.className='shown '+type;toastEl.innerHTML=`<span class="toast-icon">${I(type==='warn'?'info':'check',18)}</span><span>${esc(message)}</span>`;toastTimer=setTimeout(()=>{toastEl.className=''},3000)
}
const openPage=(p)=>{page=p;renderMain();closeOverlay(false)};
const navs=[{id:'home',name:'首页',icon:'home'},{id:'recipes',name:'我的厨房',icon:'kitchen'},{id:'discover',name:'共享库',icon:'compass'},{id:'me',name:'我的',icon:'user'}];
const navPage=()=>page==='prices'?'home':page;const navIndex=()=>navs.findIndex(n=>n.id===navPage());
function navHTML(desktop){return '<i class="nav-indicator" aria-hidden="true"></i>'+navs.map(n=>`<button class="nav-item ${navPage()===n.id?'active':''}" data-action="navigate" data-page="${n.id}" aria-current="${navPage()===n.id?'page':'false'}" aria-label="${n.name}">${I(n.icon,desktop?23:22)}<span>${n.name}</span></button>`).join('')}

// Top bar, service icons and kitchen summary use the same actions as the library views.
function yxPackLink(){
 return `<button class="mint-pack" data-action="pack-open"><span>灵感卡包</span><img class="pack-home-mascot" src="${asset('brand/foil-azure')}" draggable="false" alt=""></button>`
}
function shell(content) {
 return `<div class="app-shell">
  <div class="workspace">
  <header class="topbar"><div class="yx-top">
    <button class="brand-button" data-action="navigate" data-page="home" aria-label="云享谱首页">${brand()}<span><strong>云享谱</strong></span></button>
    <nav class="yx-links" aria-label="主导航">${navHTML(true)}</nav>
    <div class="topbar-actions">
      <button class="yx-search" data-action="global-search" aria-label="全局搜索"><b>${I('search',15)}</b><strong>云享谱</strong><span>搜索食谱或食材</span></button>
      ${yxPackLink()}
      <button class="yx-cart" data-action="shopping" aria-label="采购清单">${I('shopping',22)}<i hidden></i></button>
      <button class="yx-create" data-action="create" aria-label="新建配方">${I('plus',20)}<span>新建</span></button>
    </div>
  </div></header>
  <main id="main" class="page page-${page}">${content}</main>
  </div><nav class="mobile-nav" style="--nav-index:${navIndex()}" aria-label="主导航">${navHTML(false)}</nav></div>`
}
function yxHeaderPosition(){
 const top=app.querySelector('header.topbar')
 if(top?.classList?.toggle)top.classList.toggle('yx-scrolled',(window.scrollY||0)>14)
}
window.addEventListener('scroll',yxHeaderPosition,{passive:true})
function yxUpdateBar(){
 yxHeaderPosition()
 const badge = app.querySelector('.yx-cart i')
 if(badge)badge.hidden=!state.shopping.some(row=>!row.done)
}

function sectionTitle(title,desc='',action='',label='全部'){
  return `<div class="section-head"><div><h2>${esc(title)}</h2>${desc?`<p>${esc(desc)}</p>`:''}</div>${action?`<button class="text-link" data-action="${action}">${esc(label)} ${I('chevron',15)}</button>`:''}</div>`
}
function coverHTML(r,klass=''){const src=getCover(r);return `<div class="recipe-cover tone-${catTone(r.category)}${src?'':' name-cover-shell'} ${klass}">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`:coverPlaceholder(r)}<span class="cover-category">${esc(r.category)}</span></div>`}
function recipeBlurb(r,c){
 const count=r.ingredients.length, steps=r.steps.length;
 const detail = !count ? steps+' 条工艺记录' : !steps ? count+' 项食材' : count+' 项食材 · '+steps+' 步';
 const amount= !count?'查阅': !c.complete?c.missing.length+' 项待补':costText(c);
 return `<span class="yx-spec">${detail}</span><span class="product-cost ${c.complete?'':'is-pending'}">${amount}</span>`
}
function recipeCard(r,c){
 if(!c||!Array.isArray(c.rows))c=recipeCosts(r,state.prices)
 const noImage=!getCover(r),tag = !r.ingredients.length?'工艺参考':!r.steps.length?'备料配方':r.category
 return `<article class="recipe-card">
   <button class="card-main" data-action="detail" data-id="${r.id}" aria-label="${esc(r.name)}，${esc(tag)}">
    ${coverHTML(r)}
    <div class="recipe-card-body">
     <h3 title="${esc(r.name)}">${noImage?esc(r.yieldCount?'可做 '+r.yieldCount+r.yieldUnit+' · '+r.category:r.category+' · '+(r.steps.length?'制作配方':'备料清单')):recipeTitleHTML(r.name)}</h3>
     <div class="recipe-meta">${recipeBlurb(r,c)}</div>
    </div>
   </button>
   <button class="favorite-mini ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'} ${esc(r.name)}" aria-pressed="${favored(r.id)}">${I('heart',19)}</button>
  </article>`
}

function recipeRow(r,cache){const c=cache?.rows?cache:recipeCosts(r,state.prices);return `<div class="recipe-row"><button class="row-main" data-action="detail" data-id="${r.id}">${coverHTML(r,'small-cover')}<span class="row-description"><strong title="${esc(r.name)}">${esc(r.name)}</strong><small>${esc(r.category)} · ${r.ingredients.length} 项食材</small></span><span class="row-price">${c.rows.length?costText(c):'—'}${c.missing.length?'<small>待确认</small>':''}</span>${I('chevron',17)}</button><button class="icon-btn favorite-row ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'}" aria-pressed="${favored(r.id)}">${I('heart',19)}</button></div>`}
function statCard(label,value,caption,icon,tone,action){return `<button class="stat-card ${tone}" data-action="${action}"><span class="stat-top"><span class="stat-icon">${I(icon,20)}</span>${I('upRight',15)}</span><strong>${value}</strong><span class="stat-label">${label}</span><small>${caption}</small></button>`}
const canCook=r=>!!(r&&(r.steps.length||r.ingredients.length));
const ingredientMode=r=>!r.steps.length;
const cookCount=r=>r.steps.length||r.ingredients.length;
const cookStatus=(r,i,done)=>done?(ingredientMode(r)?'已备齐':'已完成'):(ingredientMode(r)?'待备料':i===cookIndex?'当前步骤':'');
const cookButton=(r,done)=>ingredientMode(r)?(done?'取消备料':'标记备齐'):(done?'取消完成':'完成这一步');
const cookNextLabel=(r,done)=>done===cookCount(r)?'完成制作':ingredientMode(r)?'标记备齐并继续':cookIndex===cookCount(r)-1?'完成制作':'完成并继续';
const cookNote=(r,done)=>ingredientMode(r)?(done===cookCount(r)?'食材已备齐。按自己的工艺完成制作后，点「完成制作」。':'按清单称量备料，制作方法由你掌握。'):(done===cookCount(r)?'所有步骤已完成，记录你的成果。':'逐步完成，享受制作过程。');
const milestoneLabel=m=>m.mode==='ingredients'?m.ingredientCount+' 项食材已备齐':m.stepCount+' 步全部完成';
let packDeckIds=[],packRound=0;
const packDeck=()=>packDeckIds.map(id=>sharedRecipes.find(r=>r.id===id)).filter(Boolean);
function packPacket(){
 const src=asset('brand/foil-azure');
 return `<span class="pack-packet" aria-hidden="true"><img class="pack-packet-body" src="${esc(src)}" alt="" draggable="false" decoding="async" fetchpriority="high"><img class="pack-seal-top" src="${esc(src)}" alt="" draggable="false" decoding="async"></span>`
}

function packCard(r,i){
 const src=getCover(r),number=String(i+1).padStart(2,'0'),tone=['jade','lilac','amber','rose','ocean'][i%5];
 return `<button class="pack-card pack-tone-${tone}${src?'':' pack-name-card'}" draggable="false" data-pack-card data-pack-id="${esc(r.id)}" data-action="pack-detail" data-id="${esc(r.id)}" aria-label="查看食谱：${esc(r.name)}" style="--card-i:${i}${src?'':';--pack-paper:'+artURL('brand/utensil-0')}" ${src?'':`data-name-art="${esc(asset('brand/utensil-0'))}"`} ${overlay.reveal?'disabled aria-hidden="true"':''}><span class="pack-card-tilt"><span class="pack-card-flip"><span class="pack-card-back" aria-hidden="true"></span><span class="pack-card-front"><span class="pack-card-image"><span class="pack-card-placeholder ${coverNameSize(r.name)}" aria-hidden="true"><strong class="pack-name-title">${recipeTitleHTML(r.name)}</strong></span>${src?`<img src="${esc(src)}" alt="" draggable="false" decoding="async" loading="eager">`:''}</span><span class="pack-card-gradient"></span><span class="pack-card-top"><span class="pack-card-category">${esc(r.category||'食谱')}</span><span class="pack-card-num">${number}</span></span><span class="pack-card-copy">${src?`<strong title="${esc(r.name)}">${esc(r.name)}</strong>`:''}<span class="pack-card-footer"><span>${r.ingredients.length} 项食材 · ${r.steps.length} 步</span>${I('chevron',17)}</span></span><span class="pack-foil" aria-hidden="true"></span><span class="pack-card-edge" aria-hidden="true"></span></span></span></span></button>`
}
function packBurst(){
 return '<div class="pack-burst" aria-hidden="true"><span class="pack-burst-halo"></span></div>'
}
function packDialog(){
 const cards=packDeck(),drawn=cards.length>0&&!overlay.sealed,n=Math.min(5,new Set(yxPackCandidates().map(r=>r.id)).size),revealing=Boolean(overlay.reveal);
 const stageArt='--aq-back:'+artURL('brand/orbit-back')+';--pack-stage-art-mobile:'+artURL('brand/orbit')+';--pack-stage-art:'+artURL('brand/orbit-wide');
 const meter=`<div class="pack-reveal-meter" role="status" aria-live="polite"><span class="pack-reveal-count">${revealing?'00':String(cards.length).padStart(2,'0')} / ${String(cards.length).padStart(2,'0')}</span><span class="pack-reveal-pips" aria-hidden="true">${cards.map(()=>`<i class="pack-reveal-pip ${revealing?'':'is-revealed'}"></i>`).join('')}</span></div>`;
 const body=drawn?`<div class="pack-stage pack-drawn ${revealing?'pack-reveal':''}" style="${stageArt}"><div class="pack-stage-intro"><h3>今日灵感</h3><p>${revealing?'':'选一道喜欢的，看看怎么做'}</p>${meter}</div><div class="pack-cards-stage">${revealing?`<canvas class="pack-card-webgl" aria-hidden="true"></canvas>${overlay.packHandoff?.engine?'':`<div class="pack-opening-art" aria-hidden="true">${packPacket()}</div>`}${packBurst()}`:''}<div class="pack-rail" style="--card-count:${cards.length}" aria-label="本次抽出的 ${cards.length} 张食谱卡">${cards.map(packCard).join('')}</div></div><div class="pack-pagination"><button class="pack-prev" aria-label="上一张卡片">${I('arrow',20)}</button><div class="pack-dots">${cards.map((r,i)=>`<button data-pack-index="${i}" aria-label="第 ${i+1} 张：${esc(r.name)}" aria-current="${i===0?'true':'false'}"><span></span></button>`).join('')}</div><span class="pack-position">1 / ${cards.length}</span><button class="pack-next" aria-label="下一张卡片">${I('chevron',20)}</button></div></div>`:`<div class="pack-stage pack-sealed" style="${stageArt}"><canvas data-card-back="${esc(asset('brand/orbit-back'))}" class="pack-sealed-webgl" aria-hidden="true"></canvas><div class="pack-stage-intro"><h3>今天吃什么？</h3><p>一次拆出 ${n} 张食谱卡</p></div><div class="pack-sealed-art"><div class="pack-tear-unit">${packPacket()}<img class="pack-torn-preview" src="${esc(asset('brand/foil-azure'))}" alt="" aria-hidden="true" draggable="false" decoding="async"><span class="pack-tear-glow" aria-hidden="true"></span><div class="pack-tear-track" role="slider" tabindex="0" aria-label="划开卡包封口，向右拖动或按方向键" aria-describedby="pack-tear-hint" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="0% 已撕开" aria-disabled="${n?'false':'true'}"><span class="pack-tear-guide" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.2 8.2 21 21M8.2 15.8 21 3M14 14l1.5 1.5"/></svg><i></i></span></div></div></div><p class="pack-tear-hint" data-idle="${!!n}" id="pack-tear-hint">${n?'沿封口向右划到底':'暂无可抽取的食谱'}</p></div>`;
 const foot=drawn?`<button class="pack-draw-btn" data-action="pack-again" ${!n||revealing?'disabled':''}>${I('spark',19)}<span>${revealing?'正在揭晓…':'再开一包'}</span></button>`:'';
 return dialogFrame('灵感卡包','',body,foot,'screen pack-dialog')
}


function homeGreeting(hour){
 if(hour>=23||hour<5)return '<h1 class="yx-late">夜深了，<span>来点夜宵吗？</span></h1>'
 const name=state.profile?.name||activeUser?.user_metadata?.display_name||(activeUser?'朋友':'')
 if(!name)return '<h1>今天，吃点什么？</h1>'
 const greeting=hour<11?'早上好':hour<14?'中午好':hour<18?'下午好':'晚上好'
 return '<h1 class="yx-hello">'+greeting+'，<span>'+esc(name)+'</span></h1>'
}

const yxLocal='yunxiangpu.next.ui33.'
const yxStoreKey=name=>yxLocal+(activeUser?.id?'account.'+activeUser.id+'.':'')+name
function yxRestoreRecent(){
 try{
   const rows=JSON.parse(localStorage.getItem(yxStoreKey('recent'))||'null')
   if(Array.isArray(rows))state.recent=[...new Set([...rows,...state.recent].filter(k=>typeof k==='string'))].slice(0,20)
 }catch{}
}
yxRestoreRecent()
function yxRemember(rid){
 state.recent=[rid,...state.recent.filter(x=>x!==rid)].slice(0,20)
 try {localStorage.setItem(yxStoreKey('recent'),JSON.stringify(state.recent))} catch{}
}
function yxSignature(r){return JSON.stringify([r.name,r.ingredients.map(x=>[x.name,x.unit,x.amount,x.group]),r.steps])}
function yxLoad(){
 try{
  const v=JSON.parse(localStorage.getItem(yxStoreKey('cook'))||'null')
  const r=findRecipe(v?.id)
  return r&&yxSignature(r)===v.sig&&Array.isArray(v.done)&&v.done.every(i=>Number.isInteger(i)&&i>=0&&i<cookCount(r))&&Number.isInteger(v.index)&&v.index>=0&&v.index<cookCount(r)&&Number.isFinite(v.factor)&&v.factor>=.5&&v.factor<=20&&Number.isFinite(v.sec)&&Number.isFinite(v.end)?v:null
 }catch{return null}
}
function yxStoreCook(){
 if(overlay?.type!=='cook'||cookCompleting)return
 const r=findRecipe(overlay.id)
 if(!r)return
 if(!cookDone.size&&!cookIndex&&!timerRemaining&&!activeTimer){
   if(yxLoad()?.id===r.id)yxForget()
   return
 }
 const v={id:r.id,sig:yxSignature(r),factor:overlay.factor||1,done:Array.from(cookDone),index:cookIndex,sec:timerRemaining,total:clockTotal,end:activeTimer?timerEnd:0}
 try{localStorage.setItem(yxStoreKey('cook'),JSON.stringify(v))}catch{toast('无法在本机保存制作进度','warn')}
}
function yxForget(){try{localStorage.removeItem(yxStoreKey('cook'))}catch{}}
function yxResumeRow(){
 const v=yxLoad()
 if(!v)return ''
 const r=findRecipe(v.id)
 return `<div class="yx-resume"><button data-action="yx-resume">${coverHTML(r,'small-cover')}<span><small>已完成 ${v.done.length}/${cookCount(r)} ${ingredientMode(r)?'项':'步'} · ${v.factor}×</small><strong>${esc(r.name)}</strong></span><span class="yx-progress" aria-hidden="true"><i style="width:${Math.min(100,v.done.length/cookCount(r)*100)}%"></i></span><b>继续制作 ${I('chevron',15)}</b></button>${iconBtn('close','yx-forget','放弃本次制作进度')}</div>`
}
function yxContinue(){
 const v=yxLoad()
 if(!v){renderMain();toast('制作记录已更新，请重新选择','warn');return}
 const r=findRecipe(v.id)
 stopTimer();cookIndex=v.index;cookDone=new Set(v.done);cookCompleting=false
 timerRemaining=v.end?Math.max(0,Math.ceil((v.end-Date.now())/1000)):v.sec
 clockTotal=Math.max(timerRemaining,Math.min(clockLimit,Number(v.total)||v.sec));clockFinished=!!v.end&&!timerRemaining
 makeOverlay('cook',{id:r.id,factor:v.factor})
 if(v.index>0)requestAnimationFrame(()=>{modal.querySelector('[data-cook-index="'+v.index+'"]')?.scrollIntoView?.({behavior:'instant',block:'center'})})
 if(v.end&&timerRemaining>0)startTimer()
 else if(v.end)toast('上一次计时已结束')
}
function yxRegister(){if(overlay?.type==='cook')yxStoreCook()}
window.addEventListener('pagehide',yxRegister)
document.addEventListener('visibilitychange',yxRegister)


function yxDraftReady(d=state.draft){
 return !!(d&&(d.name?.trim()||d.ingredients?.some(x=>x.name?.trim())||d.steps?.length||d.note||d.cover||d.source||d.review?.length))
}
function rememberEditor(){
 if(sharedEditor||!draft||overlay?.type!=='editor')return
 // Opening an empty editor must not replace a recoverable draft.
 if(!yxDraftReady(draft)&&state.draft?.id!==draft.id)return
 state.draft=clone(draft)
 persist(false)
}
function draftRow(body){
 return `<div class="draft-row">${body}<button class="discard-draft" type="button" data-action="discard-draft" aria-label="删除草稿" title="删除草稿">${I('trash',18)}</button></div>`
}
function discardDraft(){
 if(sharedEditor)return
 const editing=overlay?.type==='editor',creating=overlay?.type==='create'
 const editingDraft=editing?draft:state.draft
 if(!editingDraft)return
 const returnTo=editing||creating?{...overlay,offset:modal.querySelector('.dialog-scroll')?.scrollTop}:null
 clearTimeout(draftTimer)
 const before=state.draft
 if(editing&&(!before||before.id===editingDraft.id))rememberEditor()
 const target=state.draft
 confirmAction('删除草稿？','将丢弃「'+(editingDraft.name||'未命名配方')+'」的未保存内容，已保存的配方会保留。',()=>{
  if(state.draft!==target){toast('草稿已变化，请重新确认','warn');closeOverlay();renderMain();return}
  if(!editing||target?.id===editingDraft.id){
   state.draft=null
   if(!persist()){state.draft=target;return}
  }
  clearTimeout(draftTimer);draft=null
  renderMain()
  if(creating)makeOverlay('create');else closeOverlay()
  toast('草稿已删除')
 },'删除草稿',true)
 overlay.returnTo=returnTo
}
function yxDraft(){
 if(!yxDraftReady())return ''
 const d=state.draft,ct=(d.ingredients||[]).filter(i=>i.name).length
 return draftRow(`<button class="yx-draft" data-action="resume-draft">${I('edit',19)}<span><strong>${esc(d.name||'未命名配方')}</strong><small>草稿 · ${ct} 项食材</small></span><b>继续编辑</b>${I('chevron',16)}</button>`)
}
function yxGroup(r){
 if(!r.ingredients.length)return '工艺表'
 if(!r.steps.length||/面糊|配比|比例|时间表|用料|塔皮|蛋液|表面|奶油$|酱$/.test(r.name))return '配比'
 return '食谱'
}
const yxOrder=[48,61,82,71,79,74,83,73,18,70,94,67,80,62,55,88,86,76,69,72,46,95,77,63,39,84,89,75,85,66,15,68,87,64,81,65,78,96,90,91,92,93,43,21,60,23,24,19,28,44,45,22,58,16,42,47];
const yxShared=()=>{
 const at=r=>{const rank=r.id.startsWith('seed_')?yxOrder.indexOf(Number(r.id.split('_')[1])):-1;return rank<0?yxOrder.length:rank}
 return sharedRecipes.slice().sort((a,b)=>at(a)-at(b))
}
let yxHeroIndex=0,yxFilter='全部';
function yxPackCandidates(){
 return sharedRecipes.filter(r=>yxGroup(r)==='食谱')
}
function yxSlideList(){return yxShared().filter(r=>yxGroup(r)==='食谱'&&getCover(r)).slice(0,5)}
function dailyMeta(r){return r.category+' · '+r.ingredients.length+' 项食材 · '+r.steps.length+' 步'}
function yxHero(){
 const arr=yxSlideList(),n=arr.length
 if(!n)return `<button class="yx-draft" data-action="open-text-import">${I('book',22)}导入一份食谱</button>`
 yxHeroIndex=(yxHeroIndex%n+n)%n
 const current=arr[yxHeroIndex]
 return `<div class="daily-title"><h2>今日推荐</h2><button class="mint-next" data-action="yx-next">换一份 ${I('chevron',14)}</button></div>
   <button type="button" class="daily-window yx-story" data-action="detail" data-id="${esc(current.id)}" aria-label="查看${esc(current.name)}">
    <span class="daily-reel" aria-hidden="true">${arr.map((r,index)=>{
     const pos=(index-yxHeroIndex+n)%n
     return `<span class="recipe-cover story-photo" ${pos?'':'data-current'} style="left:${(pos>n/2?pos-n:pos)*100}%"><img src="${esc(getCover(r))}" alt="" fetchpriority="${pos?'auto':'high'}" draggable="false"></span>`
    }).join('')}</span>
    <span class="story-info"><strong>${esc(current.name)}</strong>
    <small>${esc(dailyMeta(current))}</small>
    <b>查看做法 ${I('chevron',13)}</b></span>
   </button>
   <div class="daily-dots" aria-label="切换推荐">
    ${arr.map((k,i)=>`<button aria-label="第 ${i+1} 份，${esc(k.name)}" data-action="yx-slide" data-index="${i}" aria-pressed="${i===yxHeroIndex}"><i></i></button>`).join('')}
   </div>`
}
function yxChangeSlide(i){
 const n=yxSlideList().length
 if(n<2)return
 yxHeroIndex=(i+n)%n
 app.querySelector('.daily-window')?.slideTo?.(yxHeroIndex)
}
// A single stationary button owns the gesture, caption and detail action.
// Only the photo strip moves. Reposition decoded photos outside the crop.
function bindDaily(root){
 const box=root?.querySelector?.('.daily-window'),track=box?.querySelector?.('.daily-reel')
 if(!track?.children?.length||track.children.length<2)return
 const photos=[...track.children],n=photos.length,dots=root.querySelectorAll('.daily-dots button')
 const recipes=yxSlideList(),title=box.querySelector('strong'),meta=box.querySelector('small')
 let active=yxHeroIndex,destination=active,touch=null,anim=null,offset=0,block=0
 const shift=x=>'translate3d('+x+'%,0,0)'
 function arrange(){
  track.style.transform='none'
  photos.forEach((el,i)=>{
   const p=(i-active+n)%n
   el.style.left=100*(p>n/2?p-n:p)+'%'
   el.toggleAttribute('data-current',!p)
  })
 }
 function commit(){
  anim?.cancel();anim=null
  active=destination;offset=0;arrange()
  const r=recipes[active]
  if(box.dataset.id!==r.id){
   box.dataset.id=r.id
   box.setAttribute('aria-label','查看'+r.name)
   title.textContent=r.name
   meta.textContent=dailyMeta(r)
  }
 }
 function placeNear(i,dir){
  const neighbor=photos.find(el=>parseFloat(el.style.left)===dir*100)
  if(neighbor)neighbor.style.left=photos[i].style.left
  photos[i].style.left=dir*100+'%'
 }
 box.slideTo=i=>{
  // Consecutive dot presses only queue the final request.
  if(anim||touch)return
  destination=i
  let dir=i===active?0:((i-active+n)%n<=n/2?1:-1)
  if(n===2&&dir&&offset)dir=-Math.sign(offset)
  if(dir)placeNear(i,dir)
  dots.forEach((el,j)=>el.setAttribute('aria-pressed',String(j===i)))
  if(!motionAllowed()||!track.animate||(!dir&&!offset)){commit();return}
  const from=offset;offset=0
  anim=track.animate([{transform:shift(from)},{transform:shift(-dir*100)}],{duration:Math.min(350,165+Math.abs(dir*100+from)*1.82),easing:'cubic-bezier(.2,.75,.22,1)',fill:'forwards'})
  const a=anim
  a.onfinish=()=>{
   if(anim!==a||!box.isConnected)return
   commit()
   if(active!==yxHeroIndex)box.slideTo(yxHeroIndex)
  }
 }
 function interrupt(){
  if(!anim)return
  const pos=(track.getBoundingClientRect().left-box.getBoundingClientRect().left)/box.clientWidth*100
  const w=parseFloat(photos[destination].style.left),old=active
  yxHeroIndex=destination
  commit()
  offset=pos+w
  if(w)placeNear(old,-Math.sign(w))
  track.style.transform=shift(offset)
 }
 box.addEventListener('pointerdown',e=>{
  if(touch||e.button!==0||!e.isPrimary||!box.clientWidth)return
  block=0
  touch={id:e.pointerId,x:e.clientX,y:e.clientY,width:box.clientWidth,at:e.timeStamp}
  // Capture before the first move, on the same node that was hit. A child
  // losing implicit touch capture must never terminate a horizontal swipe.
  box.setPointerCapture?.(e.pointerId)
 })
 function move(e){
  if(touch?.id!==e.pointerId)return
  const dx=e.clientX-touch.x,dy=e.clientY-touch.y
  if(!touch.drag){
   if(Math.max(Math.abs(dx),Math.abs(dy))<6)return
   if(Math.abs(dx)<=Math.abs(dy)){touch=null;block=performance.now()+350;return}
   interrupt()
   touch.drag=true;touch.start=offset
   box.classList.add('sliding')
  }
  offset=Math.min(100,Math.max(-100,touch.start+dx/touch.width*100))
  if(n===2)photos[1-active].style.left=offset>0?'-100%':'100%'
  track.style.transform=shift(offset)
 }
 function end(e,cancel=false){
  if(touch?.id!==e.pointerId)return
  if(!cancel)move(e)
  if(!touch)return
  const t=touch;touch=null
  box.classList.remove('sliding')
  if(!t.drag){if(active!==yxHeroIndex)box.slideTo(yxHeroIndex);return}
  block=performance.now()+350
  const fast=Math.abs(e.clientX-t.x)>18&&e.timeStamp-t.at<225
  const next=!cancel&&(Math.abs(offset)*t.width/100>=Math.min(84,t.width*.18)||fast)
  const neighbor=next&&photos.findIndex(el=>parseFloat(el.style.left)===-Math.sign(offset)*100)
  yxChangeSlide(next&&neighbor>=0?neighbor:active)
 }
 box.addEventListener('pointermove',move)
 box.addEventListener('pointerup',e=>end(e))
 box.addEventListener('pointercancel',e=>end(e,true))
 box.addEventListener('lostpointercapture',e=>{if(e.target===box)end(e,true)})
 box.addEventListener('pointerleave',e=>{if(!box.hasPointerCapture?.(e.pointerId))end(e,true)})
 box.addEventListener('click',e=>{if(anim||e.detail&&performance.now()<block){e.preventDefault();e.stopPropagation()}},true)
 box.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  if(!touch)yxChangeSlide(yxHeroIndex+(e.key==='ArrowRight'?1:-1))
 })
 // Horizontal trackpad gestures switch once per flick. Leave page scrolling alone.
 let wheelAt=-Infinity,wheelX=0,wheelFired=false
 box.addEventListener('wheel',e=>{
  if(touch||e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return
  if(e.cancelable)e.preventDefault()
  if(e.timeStamp-wheelAt>160){wheelX=0;wheelFired=false}
  wheelAt=e.timeStamp
  if(wheelFired)return
  wheelX+=e.deltaX*(e.deltaMode===1?16:e.deltaMode===2?box.clientWidth:1)
  if(Math.abs(wheelX)<32)return
  wheelFired=true;yxChangeSlide(yxHeroIndex+Math.sign(wheelX))
 },{passive:false})
}

function yxTools(){
 const tools=[['create','新建配方','create'],['spark','智能导入','open-text-import'],['coins','价格库','go-prices'],['basket','采购清单','shopping']]
 return `<div class="shortcuts" role="group" aria-label="常用工具">${tools.map(([ic,name,act])=>`<button data-action="${act}">${toolArt(ic)}<span>${name}</span>${act==='shopping'&&state.shopping.some(row=>!row.done)?'<b aria-label="有待买食材"></b>':''}</button>`).join('')}</div>`
}
// Use local calendar dates to avoid treating an evening cooking session as the next day.
function mintWeek(now=new Date()){
 const days=Array.from({length:7},(_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7+i))
 const cooked=new Set(state.milestones.map(m=>new Date(m.at).toDateString()))
 return days.map(d=>cooked.has(d.toDateString()))
}
function mintArchive(recent){
 const week=mintWeek(),count=week.filter(Boolean).length
 const values=[['go-recipes',state.recipes.length,'我的配方'],['go-favorites',favoriteCount(),'我的收藏'],['go-discover',yxShared().length,'共享精选']]
 const last=recent[0],pending=state.shopping.filter(x=>!x.done).length
 const line=pending?['shopping','shopping','采购清单还有 '+pending+' 项食材待买']:last?['clock','detail','上次看过 · '+last.name]:['spark','open-text-import','粘贴文字或识别图片食材和步骤']
 return `<section class="mint-file notebook" aria-label="我的厨房档案">
   <div class="log-title"><button data-action="go-recipes">我的厨房档案 ${I('chevron',17)}</button>
    <button class="mint-week" data-action="milestone-all" aria-label="本周下厨 ${count} 天，查看制作记录">
     <span>本周下厨 ${count} 天</span>
     <i aria-hidden="true">${week.map(done=>`<b class="${done?'on':''}"></b>`).join('')}</i>
    </button>
   </div>
   <div class="log-paper">
     <div class="mint-numbers">${values.map(([action,n,label])=>`<button data-action="${action}"><strong>${n}</strong><span>${label}</span></button>`).join('')}</div>
     <button class="mint-line" data-action="${line[1]}"${line[1]==='detail'?` data-id="${esc(last.id)}"`:''}>${I(line[0],16)}<span>${esc(line[2])}</span>${I('chevron',15)}</button>
   </div>
  </section>`
}
function homeRecent(recent){return `${recent.length?`<section class="yx-section">${sectionTitle('最近打开','','yx-recent','查看全部')}<div class="yx-history">${recent.map(r=>`<button data-action="detail" data-id="${r.id}">${coverHTML(r,'small-cover')}<span><strong>${esc(r.name)}</strong><small>${esc(r.category)} · ${r.steps.length?r.steps.length+' 步':r.ingredients.length+' 项食材'}</small></span></button>`).join('')}</div></section>`:''}`}
function home(hour=new Date().getHours()){
 const recent=state.recent.map(findRecipe).filter(Boolean).slice(0,4)
 const story=yxHero()
 const recommended=new Set(yxSlideList().map(r=>r.id))
 const featured=yxShared().filter(r=>!recommended.has(r.id)&&yxGroup(r)==='食谱')
 const more=featured.filter(r=>getCover(r)).slice(0,8)
 return `<div class="mint-dashboard start">
   <div class="start-stack"><section class="salute">${homeGreeting(hour)}
    <button data-action="go-discover">逛逛共享库 ${I('chevron',15)}</button>${scene('kitchen')}
   </section>
   ${yxResumeRow()}${yxDraft()}
   ${yxTools()}
   ${mintArchive(recent)}</div>
   <section class="yx-spotlight today" aria-label="今日推荐" aria-roledescription="轮播图">${story}</section>
  </div>
  ${homeRecent(recent)}
  <section class="yx-section">${sectionTitle('共享精选','','go-discover','查看更多')}<div class="recipe-grid">${more.map(r=>recipeCard(r)).join('')}</div></section>`
}


function mintPicks(){
 const candidates=yxShared().filter(r=>yxGroup(r)==='食谱'&&getCover(r))
 const offset=candidates.length>=8?5:0
 return candidates.slice(offset,offset+3)
}
function mintShelf(){
 const picks=mintPicks()
 if(!picks.length)return ''
 return `<section class="weekly"><header class="weekly-head"><h2>灵感推荐</h2><button data-action="go-favorites">我的收藏 <i>${I('chevron',13)}</i></button></header>
 <div class="weekly-grid">${picks.map(r=>`<article><button data-action="detail" data-id="${esc(r.id)}">${coverHTML(r)}<strong>${esc(r.name)}</strong><small>${esc(r.category)} · ${r.steps.length} 步</small></button>
 <button class="mint-save" data-action="favorite" data-id="${esc(r.id)}" aria-label="${favored(r.id)?'取消收藏':'收藏'} ${esc(r.name)}" aria-pressed="${favored(r.id)}">${I(favored(r.id)?'check':'plus',14)}${favored(r.id)?'已收藏':'收藏'}</button></article>`).join('')}</div></section>`
}
function searchBar(pageKey,placeholder){return `<div class="search-field">${I('search',20)}<input id="search-${pageKey}" data-query="${pageKey}" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(query[pageKey])}">${query[pageKey]?iconBtn('close','clear-search','清除搜索','data-key="'+pageKey+'"'):''}</div>`}
function pills(items,value,key){return `<div class="pills" role="list" aria-label="分类筛选">${items.map(x=>`<button class="chip ${x===value?'active':''}" data-action="filter" data-key="${key}" data-value="${esc(x)}" aria-pressed="${x===value}">${esc(x)}</button>`).join('')}</div>`}
const matches=(r,s)=>!s||norm([r.name,r.category,r.note,...r.ingredients.map(i=>i.name)].join(' ')).includes(norm(s));
function yxEmptyKitchen(){
 const hasTabs=favoriteCount()||state.recent.some(findRecipe)
 return `<div class="page-heading empty-heading"><h1>我的厨房</h1>${iconBtn("plus","create","新建配方")}<button class="text-link yx-backup" data-action="import-json">${I('upload',16)}导入备份</button></div>
 ${yxDraft()}${hasTabs?`<div class="yx-jump"><button data-action="yx-recent">${I('clock',17)} 最近打开</button><button data-action="go-favorites">${I('heart',17)} 我的收藏</button></div>`:''}<section class="yx-welcome"><div>
  <img src="${asset('brand/cloud-1')}" width="184" height="172" alt="" draggable="false">
  <h2>记下第一道拿手菜</h2>
  <p>粘贴一段做法，自动整理食材和步骤。</p>
  <div class="button-group">${btn('智能导入','open-text-import','spark','dark')}${btn('手动填写','manual-create','edit','secondary')}</div>
 </div></section><section class="yx-section">${sectionTitle('从精选食谱开始','','go-discover','查看更多')}<div class="recipe-grid">${yxSlideList().slice(0,4).map(r=>recipeCard(r)).join('')}</div></section>`
}
function recipesPage(){
  if(recipeTab==='all'&&!state.recipes.length)return yxEmptyKitchen();
  let source=recipeTab==='favorites'?state.favorites.map(findRecipe).filter(Boolean):state.recipes;
  if(recipeTab==='recent')source=state.recent.map(findRecipe).filter(Boolean);
  const cat=filter.recipes, q=query.recipes;
  const memo=new Map();const value=r=>{if(!memo.has(r))memo.set(r,recipeCosts(r,state.prices));return memo.get(r)};let results=source.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
  if(recipeSort==='name')results.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  else if(recipeSort==='cost')results.sort((a,b)=>Number(value(b).complete)-Number(value(a).complete)||value(a).total-value(b).total);
  else results.sort((a,b)=>state.recent.indexOf(a.id)===-1?state.recent.indexOf(b.id)===-1?b.updatedAt.localeCompare(a.updatedAt):1:state.recent.indexOf(b.id)===-1?-1:state.recent.indexOf(a.id)-state.recent.indexOf(b.id));
  return `<div class="page-heading deck-heading"><div><h1>我的厨房</h1><p>已收录 ${state.recipes.length} 份配方</p></div>${scene('read')}<div class="mint-k-actions"><button class="yx-draw" data-action="open-text-import">${I('spark',17)} 智能导入</button>${iconBtn('plus','create','新建配方')}</div></div>${yxDraft()}<div class="control-panel"><div class="tab-switch" style="--segment-index:${['all','recent','favorites'].indexOf(recipeTab)}"><i class="segment-indicator" aria-hidden="true"></i>${[{id:'all',n:'全部'},{id:'recent',n:'最近'},{id:'favorites',n:'收藏'}].map(t=>`<button class="${recipeTab===t.id?'active':''}" data-action="recipe-tab" data-tab="${t.id}" aria-pressed="${recipeTab===t.id}">${t.n}</button>`).join('')}</div><div class="search-controls">${searchBar('recipes','搜索配方或食材')}${iconBtn(listMode==='grid'?'list':'grid','toggle-layout',listMode==='grid'?'切换列表':'切换卡片')}<details class="sort-menu"><summary class="icon-btn" aria-label="配方排序">${I('filter',20)}</summary><div class="sort-pop" role="group" aria-label="排序方式">${[['recent','最近更新','clock'],['name','名称排序','list'],['cost','成本排序','coins']].map(([v,label,icon])=>`<button data-action="sort-recipes" data-sort-value="${v}" aria-pressed="${recipeSort===v}">${I(icon,19)}<span>${label}</span>${recipeSort===v?I('check',17):''}</button>`).join('')}</div></details></div>${pills(['全部',...categoryList()],cat,'recipes')}</div><div class="results-head"><span>${results.length} 份配方</span><button class="text-link" data-action="import-json">${I('upload',15)} 导入备份</button></div>${results.length?`<div class="${listMode==='grid'?'recipe-grid':'stack-rows'}">${results.map(r=>(listMode==='grid'?recipeCard:recipeRow)(r,value(r))).join('')}</div>`:`<div class="empty-card large-empty">${q||cat!=='全部'?scene('find'):toolArt(recipeTab==='favorites'?'like':'book')}<h2>${q||cat!=='全部'?'没有匹配的配方':recipeTab==='recent'?'还没有浏览记录':recipeTab==='favorites'?'还没有收藏':'还没有自己的配方'}</h2><p>${q||cat!=='全部'?'试试其他分类、菜名或食材':recipeTab==='favorites'?'在共享精选或个人配方中收藏喜欢的食谱。':'从一份手动配方或智能导入开始。'}</p><div class="button-group">${btn(q||cat!=='全部'?'重置筛选':recipeTab==='favorites'?'浏览精选':'新建配方',q||cat!=='全部'?'yx-reset':recipeTab==='favorites'?'go-discover':'create',q?'close':recipeTab==='favorites'?'compass':'plus','dark',q||cat!=='全部'?'data-key="recipes"':'')}${!q&&cat==='全部'&&recipeTab==='all'?btn('浏览精选','go-discover','compass','secondary'):''}</div></div>`}`
}
const categoryArt={
 '蛋奶类':['egg','egg'],'乳酪黄油':['cheese','butter'],'糖类':['cubes','sugar'],'粉类':['wheat','flour'],'油脂类':['drop','oil'],'坚果果干':['nut','nut'],'调味辅料':['seasoning','seasoning'],'香辛料':['spice','spice'],'酱料调味':['bottle','sauce'],'粮油干货':['grain','grain'],'肉禽蛋':['protein','protein'],'蔬菜菌菇':['leaf','vegetable'],'水果鲜果':['apple','fruit'],'其他':['box','other']
};
const pantrySlot={'蛋奶类':0,'乳酪黄油':4,'糖类':5,'粉类':6,'油脂类':7,'坚果果干':8,'调味辅料':9,'香辛料':10,'酱料调味':11,'粮油干货':12,'肉禽蛋':13,'蔬菜菌菇':14,'水果鲜果':15}
function priceSlot(group,name=''){
 if(group==='蛋奶类'||group==='乳酪黄油'||group==='肉禽蛋'){
  if(/鸡蛋|咸蛋|蛋黄|蛋白|鸭蛋|鹌鹑蛋|皮蛋/.test(name))return 0
  if(/酸奶|发酵乳/.test(name))return 2
  if(/黄油|牛油/.test(name))return 3
  if(/奶酪|乳酪|芝士/.test(name))return 4
  if(/奶粉|乳粉/.test(name))return 6
  if(/奶|乳/.test(name))return 1
 }
 return pantrySlot[group]??-1
}
function priceArt(group,size=26,name=''){
 const [icon,tone]=categoryArt[group]||['box','other'],slot=priceSlot(group,name)
 const art=slot>=0?`<i aria-hidden="true" class="aq-food" style="background-position:${slot%4*100/3}% ${Math.floor(slot/4)*100/3}%"></i>`:toolArt('basket')
 return `<span class="price-icon ingredient-icon cat-${tone}" data-category-icon="${icon}">${asset('brand/pantry')?art:svgIcon(INGREDIENT_ICON_PATHS[icon]||INGREDIENT_ICON_PATHS.box,size)}</span>`
}
let ownPrices=false
function priceRows(){
 const q=norm(query.prices),matched=q&&lookupPrice(q,state.prices),cat=filter.prices,edits=new Set(state.priceHistory.map(row=>row.name))
 return state.prices.map((p,i)=>({p,i,own:p.source==='自定义采购价格'||edits.has(p.name)})).filter(({p,own})=>(!ownPrices||own)&&(cat==='全部'||p.group===cat)&&(!q||p===matched||norm([p.name,p.group,p.spec].join(' ')).includes(q)))
}
function priceResults(){
 const list=priceRows()
 return `<div class="results-head"><span>${query.prices||filter.prices!=='全部'||ownPrices?'找到 '+list.length+' 种材料':'全部材料'}</span><button class="aq-mine" data-action="aq-own" aria-pressed="${ownPrices}"><i></i>只看自定义</button></div>
 <div class="price-grid">${list.map(({p,i,own})=>`<button class="price-card" data-action="price-detail" data-index="${i}">${priceArt(p.group,28,p.name)}
 <span class="price-info"><strong>${esc(p.name)}${own?'<b>自定义</b>':''}</strong><small>${esc(p.spec||p.group||'自定义规格')}</small></span>
 <span class="price-value"><strong><em>¥</em>${displayQty(p.unitPrice)}</strong><small>/ ${esc(p.unit)}</small></span>${I('chevron',16)}</button>`).join('')}
 ${!list.length?`<div class="empty-card">${toolArt('basket')}<strong>${ownPrices?'没有符合条件的自定义价格':'没有找到这种材料'}</strong><p>可以录入采购价，或清除筛选查看全部材料。</p>${btn('清除筛选','aq-all','','secondary compact')}</div>`:''}</div>`
}
function pricesPage(){
 const groups=[...new Set(state.prices.map(p=>p.group))]
 return `<div class="page-heading"><div class="mint-price-title">${iconBtn('arrow','go-home','返回首页')}<h1>原材料价格库</h1></div>${btn('添加材料','new-price','plus','dark')}</div>
 <div class="aq-ledger"><div class="aq-wallet">${toolArt('coins')}<div><strong>${state.prices.length} 种材料</strong><small>内置价格仅供参考</small></div><button class="text-link" data-action="price-history">${I('clock',16)}变动记录</button></div>
 ${searchBar('prices','搜索材料、分类或规格')}</div>
 <div class="aq-cats">${pills(['全部',...groups],filter.prices,'prices')}</div>
 <section id="aqPriceRows">${priceResults()}</section>`
}
function syncPrices(reset=false){
 const host=$('#aqPriceRows'),main=$('#main')
 if(!host?.replaceChildren||page!=='prices'){renderMain(true);return}
 const bar=main.querySelector('.aq-cats')
 const wasPinned=bar.getBoundingClientRect().top<=parseFloat(getComputedStyle(bar).top)+1
 for(const b of bar.querySelectorAll('.chip')){
  const on=b.dataset.value===filter.prices;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))
  if(on){const row=b.parentElement;row.scrollTo({left:row.scrollLeft+b.getBoundingClientRect().left-row.getBoundingClientRect().left-(row.clientWidth-b.offsetWidth)/2,behavior:motionAllowed()?'smooth':'auto'})}
 }
 host.innerHTML=priceResults()
 if(reset)$('#search-prices').value=''
 if(wasPinned)bar.scrollIntoView({block:'start',behavior:'instant'})
}
function discoverPage(){
 const q=query.discover,cat=filter.discover,rows=yxShared().filter(r=>yxFilter==='全部'||yxFilter===yxGroup(r)),list=rows.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
 return `<div class="page-heading deck-heading"><div><h1>共享精选</h1><p>${yxShared().length} 份灵感，挑一道试试</p></div>${scene('world')}${mayManageShared()?btn('添加共享配方','shared-create','plus','dark'):''}</div>
<div class="mint-find">${searchBar('discover','搜索菜名或食材')}${yxPackLink()}</div>
  ${!q&&cat==='全部'&&yxFilter==='全部'?mintShelf():''}
  <div class="yx-collection">${['全部','食谱','配比','工艺表'].map(k=>`<button data-action="yx-filter" data-kind="${k}" aria-pressed="${k===yxFilter}">${k==='全部'?'全部精选':k}</button>`).join('')}</div>
  <div class="control-panel">${pills(['全部',...new Set(rows.map(r=>r.category))],cat,'discover')}</div>
  <div class="results-head"><span>${list.length} 条结果</span><span>${sharedReady?'在线共享库':'内置精选'}</span></div>
  ${list.length?`<div class="recipe-grid discover-grid">${list.map(r=>recipeCard(r)).join('')}</div>`:`<div class="empty-card large-empty">${scene('find')}<h2>没有匹配的内容</h2>${btn('重置筛选','yx-reset','close','secondary','data-key="discover"')}</div>`}`
}


function settingRow(icon,title,desc,action,extra=''){return `<button class="setting-row" data-action="${action}" ${extra}><span class="setting-icon">${I(icon,21)}</span><span><strong>${esc(title)}</strong><small>${esc(desc)}</small></span>${I('chevron',17)}</button>`}

function accountSyncCard(){
 if(!activeUser)return '';
 const phase=accountPhase(),pending=cloudSync?.record?.dirty;
 const detail=phase==='setup'?'账号已连接，独立云数据表等待管理员启用。当前改动保存在此账号的本机缓存。':phase==='conflict'?'另一台设备有更新。请先备份，再选择要保留的版本。':phase==='synced'?'你的配方、收藏、价格和成就在同账号设备间同步。':phase==='cache-error'?'缓存空间不足，请导出备份。':'本机修改会在恢复连接后同步。';
 return `<section class="account-sync"><div class="account-sync-heading">${toolArt('cloud')}<div>${accountDot()}<h3 class="sync-state-text">${esc(phaseText())}</h3></div>${phase!=='loading'?btn('同步','sync-now','cloud','secondary compact'):''}</div><p>${detail}</p>${phase==='conflict'?`<div class="sync-actions">${btn('使用云端','sync-remote','download','secondary compact')}${btn('以本机为准','sync-local','upload','secondary compact')}${btn('导出备份','backup','download','secondary compact')}</div>`:''}${guestHasData()?`<button class="text-link" data-action="migrate-guest">${I('upload',16)} 迁移本机访客数据</button>`:''}</section>`
}
let releasePull=null
function profileTaste(){
 const summary=tasteSummary(state.recipes),winner=summary[0]
 // Prefer a personal category. Every remaining item is decoration, not an invented count.
 const secondary=[...new Set([...summary.slice(1).map(row=>row.food),1,3,5,0,6,2,4,7,11,8,9,10])].filter(slot=>slot!==winner?.food)
 const sticker=slot=>`<i class="taste-piece" aria-hidden="true" style="background-position:${slot%3*50}% ${Math.floor(slot/3)*100/3}%"></i>`
 const tied=summary.filter(r=>r.count===winner?.count)
 const label=tied.map(r=>r.name+' '+r.count+' 份').join('、')
 const count=winner?`<span class="taste-count${winner.count>=100?' compact':''}">×${winner.count}</span>`:''
 return `<div class="taste-host">
 <button type="button" class="taste-switch" aria-expanded="false" aria-controls="taste-cloud" aria-label="展开或收起我的口味">
 <span>我的口味</span>${I('chevron',13)}</button>
 <div class="taste-cloud" id="taste-cloud" aria-hidden="true"${winner?' role="img" aria-label="'+esc(label)+'"':''}>
 <div class="taste-parade" aria-hidden="true">
 ${[...secondary,...secondary.slice(0,5)].slice(0,16).map((slot,i)=>`<span class="taste-dot taste-${i}">${sticker(slot)}</span>`).join('')}
 <div class="taste-main" data-food="${winner?.food??''}">${winner?sticker(winner.food)+count:`<img src="${asset('brand/cloud-1')}" alt="">`}</div>
 </div>${winner?'':'<strong>从第一份配方开始</strong>'}</div>
 </div>`
}
function bindWorkspace(main){
 document.documentElement?.classList?.toggle('profile-top',page==='me')
 document.querySelector('meta[name="theme-color"]')?.setAttribute?.('content',page==='me'?'#90caff':'#b5d8ff')
 if(page==='home')bindDaily(main)
 if(page==='me')releasePull=bindTastePull(main)
 bindGlassDock(app.querySelector('.mobile-nav'),p=>{if(p!==page)openPage(p)})
}

function mePage(){return `${profileTaste()}<div class="page-heading personal-heading"><div><h1>我的空间</h1></div></div><section class="personal-hero"><div class="personal-identity"><span class="profile-avatar" aria-hidden="true">${avatarHTML()}</span><div class="personal-name"><div class="personal-tag">${identityDot()}${activeUser?(mayManageShared()?'管理员':'云享谱会员'):'访客空间'}</div><h2>${esc(activeUser||state.profile.name?userName():'你好，美食家')}</h2><p>${activeUser?esc(activeUser.email||'已登录'): '配方保存在当前浏览器。'}</p></div></div><div class="personal-hero-actions">${!activeUser?btn('登录 / 注册','auth-open','','dark'):''}${btn('编辑资料','edit-profile','edit','secondary')}</div></section><div class="yx-account-links">
   <button data-action="shopping">${toolArt('basket')}<span><strong>采购清单</strong><small>${state.shopping.some(x=>!x.done)?state.shopping.filter(x=>!x.done).length+' 项待买':'暂无待买'}</small></span>${I('chevron',16)}</button>
   <button data-action="go-prices">${toolArt('coins')}<span><strong>价格库</strong><small>${state.prices.length} 种食材</small></span>${I('chevron',16)}</button>
 </div><div class="personal-layout"><div class="personal-left">${accountSyncCard()}${milestoneHistory()}</div><div class="personal-right"><section class="settings-card personal-settings"><div class="section-head"><div><h2>我的工具</h2></div></div>${settingRow('book','我的配方',state.recipes.length+' 份','go-recipes')}${settingRow('heart','我的收藏',favoriteCount()+' 份','go-favorites')}${settingRow('clock','最近打开',state.recent.filter(findRecipe).length+' 份','yx-recent')}${settingRow('medal','荣誉收藏',state.milestones.length+' 次','milestone-all')}${settingRow('spark','智能导入','粘贴食谱','open-text-import')}${settingRow('coins','价格变动',state.priceHistory.length+' 条采购记录','price-history')}</section><section class="settings-card personal-settings"><div class="section-head"><div><h2>数据管理</h2></div></div>${activeUser?settingRow('user','账号管理','查看邮箱与同步状态','account-menu'):''}${settingRow('download','导出备份','保留配方、价格及成就','backup')}${settingRow('upload','导入备份','导入云享谱 JSON 备份','import-json')}${settingRow('file','添加到主屏幕','安装应用与离线使用','install')}${settingRow('info','关于云享谱','记录配方 · 算清成本','about')}${activeUser?settingRow('logout','退出登录','回到本机访客空间','auth-logout'):''}</section></div></div><div class="privacy-note"><span class="setting-icon">${I('checkCircle',22)}</span><div><strong>你的数据，由你掌控</strong><p>${activeUser?'云端数据按账号保存；本机缓存仅在当前账号下展示。':'访客配方只保存在本机，清理浏览器前请导出备份。'}</p></div></div>`}

function renderMain(keep=false){
  releasePull?.();releasePull=null
  const focus=keep?document.activeElement:null,fid=focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd,changed=page!==renderedPage;
  const html=({home,recipes:recipesPage,prices:pricesPage,discover:discoverPage,me:mePage}[page]||home)();
  let main=app.querySelector('#main');const mounted=main?.matches?.('main');
  if(mounted){
    stopReveal(main);cancelMotion(main);main.className='page page-'+page;
    // Preserve the segmented control itself, so the selection pill travels across a single live node.
    const tabs=!changed&&page==='recipes'&&!yxDraftReady()&&!main.querySelector('.yx-draft')?main.querySelector('.tab-switch'):null;
    if(tabs&&document.createElement){
      const template=document.createElement('template');template.innerHTML=html;const incoming=template.content.querySelector('.tab-switch');
      if(incoming){const index=['all','recent','favorites'].indexOf(recipeTab);tabs.style.setProperty('--segment-index',String(index));for(const b of tabs.querySelectorAll('button')){const selected=b.dataset.tab===recipeTab;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))}incoming.remove();const nextPanel=template.content.querySelector('.control-panel'),panel=tabs.parentElement;
        if(panel&&nextPanel){for(const child of [...panel.children])if(child!==tabs)child.remove();panel.append(...nextPanel.children);const head=main.querySelector('.page-heading');const nextHead=template.content.querySelector('.page-heading');head?.replaceWith(nextHead);while(panel.nextSibling)panel.nextSibling.remove();const nextTail=[...template.content.children].filter(x=>x!==nextPanel&&x!==nextHead);main.append(...nextTail)}else main.innerHTML=html
      }else main.innerHTML=html;
    }else main.innerHTML=html;
    for(const nav of app.querySelectorAll('.mobile-nav,.rail-nav'))nav.style.setProperty('--nav-index',String(navIndex()));

    for(const nav of app.querySelectorAll('.nav-item')){const selected=nav.dataset.page===navPage();nav.classList.toggle('active',selected);nav.setAttribute('aria-current',selected?'page':'false')}
    const createButton=app.querySelector('.topbar-actions [data-action=create]');if(createButton)createButton.hidden=false;
  }else{app.innerHTML=shell(html);main=app.querySelector('#main')}
  bindWorkspace(main);app.removeAttribute?.('aria-busy');renderedPage=page;
  if(changed)window.scrollTo({top:0,behavior:'instant'});prepareImages(main);
  if(changed)playMotion(main,[{opacity:.82},{opacity:1}],{duration:215,easing:'ease-out'});if(page!=='prices')revealIn(main)
  updateAccountChrome();
  if(fid){const el=document.getElementById(fid);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(start,end)}catch{}}}
}
function makeOverlay(type,params={}){aqFinishFlight();if(type!=='detail'||aqOrigin?.rid!==params.id)aqOrigin=null;if(ocrTask)cancelOCR();if(!overlay)lastFocus=document.activeElement;app.inert=true;overlay={type,...params};renderOverlay(true);const scroll=modal.querySelector('.dialog-scroll');if(scroll)scroll.scrollTop=params.offset||0;requestAnimationFrame(()=>{if(type==='globalSearch'||overlay?.type!==type)return;(modal.querySelector('.dialog-heading')||modal.querySelector('.award-card'))?.focus({preventScroll:true})})}
function closeOverlay(restore=true){
  const inFlight=restore&&overlay?.type==='detail'&&aqFlight?.back
  if(!inFlight)aqFinishFlight()
  if(ocrTask)cancelOCR();
  if(!overlay)return;rememberEditor();if(overlay.type==='editor'){clearTimeout(draftTimer);sharedEditor=false}const refreshHome=(page==='home'||page==='recipes')&&['detail','cook','editor','milestone','shopping','pack'].includes(overlay.type);if(overlay.type==='cook'){unbindClock?.();yxStoreCook();stopTimer()}
  const closing=modal.querySelector('.overlay-backdrop'),dialog=modal.querySelector('.dialog,.award-card')
  const search=overlay.type==='globalSearch',wasDetail=overlay.type==='detail'||search
  const mark=overlay.type==='detail'&&restore&&aqOrigin&&aqOrigin.rid===overlay.id&&!aqOrigin.fromPack?aqOrigin:null
  const reverse=mark&&aqBounds(mark.cover)&&(modal.querySelector('.dialog-scroll')?.scrollTop||0)<6
  const focus=lastFocus,priorTop=mark?.anchorTop??mark?.button.getBoundingClientRect().top
  lastFocus=null;aqOrigin=null;overlay=null;renderedOverlay=null;stopReveal(modal)
  const clear=()=>{
   if(overlay)return
   modal.innerHTML='';document.body.classList.remove('modal-open');app.inert=false
   if(wasDetail&&page==='home')aqReturnHome(mark,priorTop)
   else if((!wasDetail&&refreshHome)||page==='me'||(wasDetail&&page==='recipes'&&recipeTab==='favorites'&&mark&&!favored(mark.rid)))renderMain()
   yxUpdateBar()
   if(restore&&focus&&document.contains(focus))focus.focus({preventScroll:true})
   else if(mark&&reverse)aqRestoreTile(mark,priorTop)
  }
  if(closing?.style)closing.style.pointerEvents='none'
  if(search&&restore&&searchTransition(true,clear))return
  if(reverse&&inFlight){inFlight(clear);return}
  if(inFlight)aqFinishFlight()
  if(reverse&&aqMorph(mark.cover,true,clear))return
  const animation=playMotion(closing,[{opacity:1},{opacity:0}],{duration:wasDetail?245:165,fill:'forwards'})
  if(mark&&!reverse&&dialog){
   const a=aqBounds(mark.cover),p=aqBounds(dialog)
   if(a&&p){dialog.style.transformOrigin=(a.left+a.width/2-p.left)+'px '+(a.top+a.height/2-p.top)+'px'
    playMotion(dialog,[{transform:'scale(1)'},{transform:'scale(.9)'}],{duration:245,fill:'forwards'})}
  }
  if(animation){if(dialog?.matches?.('.sheet'))playMotion(dialog,[{transform:'none'},{transform:'translateY(22px)'}],{duration:165});animation.finished.then(clear,()=>{})}else clear()
}
function dialogFrame(title,sub,body,foot='',mode='sheet',right='',extra=''){
  return `<div class="overlay-backdrop" data-action="dismiss"><section class="dialog ${mode} view-${overlay.type}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><header class="dialog-top"><button class="icon-btn dialog-close" data-action="close" aria-label="关闭">${I(mode.startsWith('screen')&&!mode.includes('pack-dialog')?'arrow':'close',22)}</button><div class="dialog-heading" tabindex="-1"><h2 id="dialog-title">${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>${right||'<span class="dialog-header-end"></span>'}</header><div class="dialog-scroll">${body}</div>${foot?`<footer class="dialog-footer">${foot}</footer>`:''}${extra}</section></div>`
}
function choice(icon,title,desc,action,tone='mint'){return `<button class="choice-row" data-action="${action}"><span class="choice-icon tone-${tone}">${I(icon,26)}</span><span><strong>${title}</strong><small>${desc}</small></span>${I('chevron',20)}</button>`}
const canReadPhotos=()=>location.protocol!=='file:'
function createDialog(){
 const resume=yxDraftReady()?draftRow(`<button class="aq-restore" data-action="resume-draft">${toolArt('create')}<span><small>继续上次草稿</small><strong>${esc(state.draft.name||'未命名配方')}</strong></span>${I('chevron',18)}</button>`):''
 return dialogFrame('新建配方','',`${resume}<div class="aq-ways">
 <button data-action="open-text-import">${toolArt('spark')}<strong>智能导入</strong><small>${canReadPhotos()?'粘贴文字或识别图片':'粘贴文字，自动整理'}</small>${I('upRight',18)}</button>
 <button data-action="manual-create">${toolArt('create')}<strong>手动创建</strong><small>从空白配方开始</small>${I('upRight',18)}</button>
 </div><button class="aq-restore aq-backup" data-action="import-json">${toolArt('file')}<span><strong>导入 JSON</strong><small>从备份文件恢复配方</small></span>${I('chevron',18)}</button>`,'','sheet aq-create')
}
const yxSample='雪山奶酪包（可做6个）\n雪山奶酪包：\n高粉300g\n糖30g\n酵母3g\n炼乳30g\n牛奶190g\n黄油20g\n盐3g\n奶酪酱：\n奶油奶酪120g\n糖15g\n淡奶油110g'
function textImportDialog(){
 const scan=canReadPhotos()?`<button data-action="ocr-pick" id="ocrPick" aria-label="智能识别图片">${I('image',20)}<span>图片识别</span></button>`:`<a href="${NEXT_SITE_URL}" target="_blank" rel="noopener">${I('image',19)}图片识别 · 打开在线版 ${I('upRight',14)}</a>`
 return dialogFrame('智能导入','',`<div class="aq-import-body">
  <div class="aq-intro">${scene('read')}<div><h2>把食谱交给云仔</h2><p>自动区分食材、分组和制作步骤</p></div></div>
  <div class="aq-paper">
   <div class="aq-sources"><button data-action="aq-paste">${I('copy',18)}粘贴文字</button>${scan}</div>
   <input id="ocrImage" type="file" accept="image/*" hidden>
   <div class="ocr-feedback" id="ocrFeedback" hidden><div><span id="ocrStatus" role="status" aria-live="polite">准备识别…</span><button class="text-link" data-action="ocr-cancel" id="ocrCancel">取消</button></div><progress id="ocrProgress" max="100" value="0"></progress></div>
   <div class="aq-input-head"><label for="pasteInput">食谱原文</label><button class="text-link" data-action="yx-sample">${I('file',16)}填入示例</button><button class="text-link" data-action="aq-clear" hidden>清空</button><button class="text-link" data-action="aq-undo" hidden>撤销清空</button></div>
   <textarea id="pasteInput" rows="8" spellcheck="false" placeholder="粘贴食谱，请保留原换行。&#10;&#10;番茄炒蛋&#10;番茄 2个&#10;鸡蛋 3个&#10;&#10;炒熟鸡蛋，盛出备用。"></textarea>
   <div class="aq-linecount"><span>未写单位的用量默认按克计算</span><span id="aqLines">0 行</span></div>
  </div>
  <section class="aq-summary" aria-live="polite" aria-atomic="true" id="aqPreview">${importPreview('')}</section>
  </div>`,btn('解析并编辑','parse-text','spark','dark wide'),'screen aq-import')
}
function importPreview(text){
 if(!text.trim())return `<div class="aq-intro-hint">${I('info',17)}<span>多组食材可以分段写。把「面团」「奶酪酱」这样的组名单独放一行。</span></div>`
 if(text.length>12000)return '<p>原文较长，点击「解析并编辑」查看全部结果。</p>'
 const result=parseRecipeText(text),rows=result.ingredients.filter(x=>x.name),groups=groupIngredients(rows)
 return `<div class="aq-peek"><b>识别预览</b><span>${rows.length} 项食材 · ${result.steps.length} 个步骤</span></div>
 ${groups.map(g=>`<div class="aq-preview-group"><b>${esc(g.name)}</b><span>${esc(g.entries.map(({row})=>row.name).join('、'))}</span></div>`).join('')}
 ${result.unrecognized.length?`<p>${result.unrecognized.length} 行待核对，可在编辑页确认</p>`:''}`
}
let previewWait
function syncImport(now=false){
 const input=$('#pasteInput'),text=input?.value||'',filled=!!text.trim()
 if(overlay?.type!=='textImport')return
 if(filled)delete overlay.cleared
 for(const [key,hide] of [['yx-sample',filled||!!overlay.cleared],['aq-clear',!filled],['aq-undo',!overlay.cleared]]){
   const b=modal.querySelector('[data-action="'+key+'"]');if(b)b.hidden=hide
 }
 const count=$('#aqLines');if(count)count.textContent=text.split(/\r?\n/).filter(s=>s.trim()).length+' 行'
 clearTimeout(previewWait)
 const update=()=>{const dest=$('#aqPreview');if(dest&&$('#pasteInput')===input)dest.innerHTML=importPreview(text)}
 if(now)update();else previewWait=setTimeout(update,165)
}
async function pasteRecipe(){
 const input=$('#pasteInput')
 try{
  const text=await navigator.clipboard.readText()
  if($('#pasteInput')!==input)return
  if(!text.trim()){toast('剪贴板里没有文字','warn');return}
  input.value=[input.value.trimEnd(),text].filter(Boolean).join('\n');syncImport(true)
  input.scrollTop=input.scrollHeight
 }catch{
  if($('#pasteInput')===input){input.focus();toast('请在输入框里长按粘贴，或用粘贴快捷键')}
 }
}
let ocrTask=null,ocrScriptPromise=null;
const ocrStages={'loading tesseract core':'加载识别引擎','initializing tesseract':'初始化引擎','loading language traineddata':'加载中英文模型','initializing api':'准备识别','recognizing text':'识别图片文字'};
function loadOCRScript(){
 if(globalThis.Tesseract?.createWorker)return Promise.resolve(globalThis.Tesseract);
 if(ocrScriptPromise)return ocrScriptPromise;
 if(location.protocol==='file:')return Promise.reject(Error('请在网页版本使用图片识别'));
 const base=new URL('./src/vendor/ocr/',document.baseURI);
 ocrScriptPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('tesseract.min.js',base).href;script.async=true;
  const timer=setTimeout(()=>{script.remove();reject(Error('识别引擎加载超时，请联网重试'))},25000);
  script.onload=()=>{clearTimeout(timer);globalThis.Tesseract?.createWorker?resolve(globalThis.Tesseract):reject(Error('识别引擎不可用'))};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('识别引擎加载失败，请联网重试'))};document.head.append(script);
 }).catch(e=>{ocrScriptPromise=null;throw e});
 return ocrScriptPromise;
}
async function ocrImageCanvas(file){
 if(!file.type.startsWith('image/')||file.size>20*1024*1024)throw Error('请选择 20MB 以内的图片');
 const url=URL.createObjectURL(file);
 try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error('无法读取图片');
  const ratio=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
 }finally{URL.revokeObjectURL(url)}
}
function cancelOCR(){
 const task=ocrTask;if(!task)return;task.cancelled=true;ocrTask=null;task.reject?.(Error('已取消识别'));if(task.worker)void task.worker.terminate().catch(()=>{});
 if(overlay?.type==='textImport'){const f=$('#ocrFeedback'),p=$('#ocrPick'),can=$('#ocrCancel');if(f)f.hidden=true;if(p)p.disabled=false;if(can)can.hidden=false;const go=modal.querySelector('[data-action="parse-text"]');if(go)go.disabled=false}
}
async function recognizeRecipeImage(file){
 if(!file||overlay?.type!=='textImport'||ocrTask)return;
 const task={overlay,cancelled:false,worker:null};ocrTask=task;
 const current=()=>ocrTask===task&&!task.cancelled&&overlay===task.overlay;
 const progress=(label,percent)=>{if(!current())return;$('#ocrStatus').textContent=label;$('#ocrProgress').value=Math.max(0,Math.min(100,percent))};
 $('#ocrFeedback').hidden=false;$('#ocrCancel').hidden=false;$('#ocrPick').disabled=true;const go=modal.querySelector('[data-action="parse-text"]');if(go)go.disabled=true;progress('正在准备图片…',0);
 let timeout;try{
  const run=async()=>{const [engine,canvas]=await Promise.all([loadOCRScript(),ocrImageCanvas(file)]);if(!current())return null;
   const base=new URL('./src/vendor/ocr/',document.baseURI).href;
   const worker=await engine.createWorker(['chi_sim','eng'],1,{workerPath:base+'worker.min.js',corePath:base,langPath:base,workerBlobURL:false,logger:m=>progress(ocrStages[m.status]||'正在识别图片…',m.status==='recognizing text'?55+45*m.progress:Math.min(53,Math.max(5,Number(m.progress||0)*50))),errorHandler:e=>task.reject?.(e instanceof Error?e:Error(String(e)))});
   task.worker=worker;if(!current()){await worker.terminate();return null}
   // Dense text mode reads ingredient amounts reliably; automatic page
   // segmentation is another candidate for tall, mixed-layout screenshots.
   const tall=canvas.height>canvas.width*1.55;
   const recognize=async mode=>{await worker.setParameters({tessedit_pageseg_mode:mode});const result=await worker.recognize(canvas);return {text:normalizeOCRRecipeText(result.data.text),confidence:Number(result.data.confidence)||0}};
   const score=candidate=>{const r=parseRecipeText(candidate.text),rows=r.ingredients.filter(x=>x.name&&x.amount),groups=groupIngredients(rows),matched=rows.filter(x=>lookupPrice(x.name,state.prices,r)).length,suspect=rows.filter(x=>/^[a-z]{1,2}$/i.test(x.name)).length;
    return rows.length*3+groups.length*3+matched*2-suspect*4-Math.min(8,r.unrecognized.length)*.4+candidate.confidence*.03};
   let best=await recognize('6');if(!current())return null;
   if(tall||score(best)<14){progress('正在优化文字分区…',65);const alternative=await recognize('3');if(score(alternative)>score(best))best=alternative}
   if(!current())return null;return best.text;
  };
  const text=await Promise.race([run(),new Promise((_,reject)=>{task.reject=reject;timeout=setTimeout(()=>reject(Error('图片识别超时，请尝试裁剪清晰的食谱区域')),180000)})]);
  if(!current())return;if(!text)throw Error('未识别到可读文字，请换一张清晰图片');
  const input=$('#pasteInput');input.value=[input.value.trim(),text].filter(Boolean).join('\n');syncImport(true);progress('识别完成 · 请核对文字和数字',100);toast('识别完成，请核对食材分组、数量与步骤');
 }catch(e){if(current()){progress(e?.message||'识别失败，请重试',0);toast('图片识别未完成，请查看提示','warn')}}
 finally{clearTimeout(timeout);task.cancelled=true;if(task.worker)void task.worker.terminate().catch(()=>{});if(ocrTask===task){ocrTask=null;if(overlay===task.overlay){$('#ocrPick').disabled=false;$('#ocrCancel').hidden=true;const b=modal.querySelector('[data-action="parse-text"]');if(b)b.disabled=false}}}
}
function openEditor(r=null,resume=false,shared=false){sharedEditor=!!shared;if(sharedEditor&&!mayManageShared()){sharedEditor=false;toast('只有管理员可以修改共享配方','warn');return}if(resume){draft=clone(state.draft)}else{draft=r?clone(r):freshRecipe();if(r?.seed&&!sharedEditor){draft.id=id();delete draft.seed}}if(!draft.ingredients?.length)draft.ingredients=[freshIngredient()];makeOverlay('editor',{importUnrecognized:draft.review})}
const unitOptions=u=>[...new Set([...UNITS,unitName(u)])].map(x=>`<option ${x===unitName(u)?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('');
function ingredientEdit(row,index,groups=[],groupIndex=0){return `<div class="ingredient-edit" data-row="${row.id}"><div class="ingredient-edit-head"><span class="row-num">${String(index+1).padStart(2,'0')}</span><input class="ing-name" data-ing="name" data-id="${row.id}" list="ingredientNames" placeholder="食材名称" aria-label="食材名称 ${index+1}" value="${esc(row.name)}"><button class="icon-btn small" data-action="remove-ingredient" data-id="${row.id}" aria-label="移除食材 ${index+1}">${I('close',18)}</button></div><div class="ingredient-fields"><label><span>用量</span><input data-ing="amount" data-id="${row.id}" inputmode="decimal" placeholder="0" aria-label="用量" value="${esc(row.amount)}"></label><label><span>单位</span><select data-ing="unit" data-id="${row.id}" aria-label="单位">${unitOptions(row.unit)}</select></label><label class="manual-unit"><span>单价覆盖（元）</span><input data-ing="override" data-id="${row.id}" inputmode="decimal" type="number" min="0" step="any" placeholder="自动" aria-label="手动单价" value="${row.override??''}"></label></div><div class="ingredient-status" data-ing-status="${row.id}">${ingredientStatus(row,draft)}</div>${groups.length>1?`<label class="ingredient-move"><span>所属清单</span><select data-ing-group-move data-id="${row.id}" aria-label="移动 ${esc(row.name||'食材')} 到其他清单">${groups.map((g,i)=>`<option value="${i}" ${i===groupIndex?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>`:''}</div>`}
const draftIngredientGroups=()=>groupIngredients(draft?.ingredients||[]);
function groupSubtotal(g){return !g||g.missing===g.entries.length?'待核算':(g.missing?'已知 ':'')+moneyRange(g.raw,g.rawMax)}
function ingredientEditorGroups(c){
 const groups=draftIngredientGroups();
 return groups.map((g,i)=>`<section class="ingredient-group-editor" data-group-index="${i}"><header class="ingredient-group-head"><span class="ingredient-group-number">${String(i+1).padStart(2,'0')}</span><div class="ingredient-group-name"><label for="groupName${i}">食材清单 ${i+1}</label><input id="groupName${i}" data-group-name="${i}" value="${esc(g.name)}" maxlength="60" placeholder="例如：面团、夹心" aria-label="食材清单 ${i+1} 名称"></div>${groups.length>1?`<button class="icon-btn small group-delete" data-action="remove-ingredient-group" data-index="${i}" aria-label="删除食材清单 ${esc(g.name)}">${I('trash',18)}</button>`:''}</header><div class="ingredient-edit-list">${g.entries.map(({row},j)=>ingredientEdit(row,j,groups,i)).join('')}</div>${btn('添加食材','add-ingredient','plus','secondary wide','data-index="'+i+'"')}<div class="ingredient-group-total"><span>本组食材小计</span><strong data-group-cost="${i}">${groupSubtotal(c.groups.find(x=>x.name===g.name))}</strong></div></section>`).join('');
}
function updateDraftGroupNames(input,finish=false){
 const groups=draftIngredientGroups(),index=Number(input.dataset.groupName),g=groups[index];if(!g)return;
 const value=input.value.trim().normalize('NFKC').slice(0,60);
 if(!value||groups.some((x,i)=>i!==index&&x.name===value)){
  input.setAttribute?.('aria-invalid','true');if(finish){input.value=g.name;input.removeAttribute?.('aria-invalid');toast('分组名称不能为空或重复','warn')}return;
 }
 input.removeAttribute?.('aria-invalid');
 for(const {row} of g.entries)row.group=value;
 for(const select of modal.querySelectorAll('[data-ing-group-move]'))if(select.options?.[index])select.options[index].textContent=value;
 if(finish)input.value=value;
 updateDraftCost();
}
function addDraftGroup(){
 const groups=draftIngredientGroups();let n=groups.length+1;while(groups.some(g=>g.name==='食材组 '+n))n++;
 const row=freshIngredient('食材组 '+n);draft.ingredients.push(row);renderOverlay();updateDraftCost();
 requestAnimationFrame(()=>{const input=modal.querySelector('[data-group-name="'+groups.length+'"]');input?.scrollIntoView?.({block:'nearest'});input?.focus({preventScroll:true})});
}
function addDraftIngredient(e){
 const groups=draftIngredientGroups(),g=groups[Number(e?.dataset?.index??groups.length-1)]||groups[0];
 const row=freshIngredient(g?.name),at=g?g.entries.at(-1).index+1:draft.ingredients.length;draft.ingredients.splice(at,0,row);
 renderOverlay();updateDraftCost();requestAnimationFrame(()=>{const input=modal.querySelector('[data-ing="name"][data-id="'+row.id+'"]');input?.scrollIntoView?.({block:'nearest'});input?.focus({preventScroll:true})});
}
function removeDraftIngredient(e){
 const row=draft.ingredients.find(x=>x.id===e.dataset.id);if(!row)return;const g=ingredientGroupName(row.group),at=draft.ingredients.indexOf(row);draft.ingredients.splice(at,1);
 if(!draft.ingredients.some(x=>ingredientGroupName(x.group)===g))draft.ingredients.splice(at,0,freshIngredient(g));renderOverlay();updateDraftCost();
}
function removeDraftGroup(e){
 const groups=draftIngredientGroups(),g=groups[Number(e.dataset.index)];if(!g||groups.length<2)return;
 if(g.entries.some(({row})=>row.name)&&!window.confirm('删除「'+g.name+'」及其中的食材？此操作仅修改当前草稿。'))return;
 draft.ingredients=draft.ingredients.filter(x=>ingredientGroupName(x.group)!==g.name);renderOverlay();updateDraftCost();
}
function moveDraftIngredient(select){
 const groups=draftIngredientGroups(),target=groups[Number(select.value)],row=draft.ingredients.find(x=>x.id===select.dataset.id);
 if(!target||!row||ingredientGroupName(row.group)===target.name)return;
 const source=groups.find(g=>g.name===ingredientGroupName(row.group)),at=draft.ingredients.indexOf(row);draft.ingredients.splice(at,1);
 if(source.entries.length===1)draft.ingredients.splice(at,0,freshIngredient(source.name));
 row.group=target.name;const remaining=draftIngredientGroups().find(g=>g.name===target.name),empty=remaining.entries.find(e=>!e.row.name&&!e.row.amount&&e.row.override==null);if(empty)draft.ingredients.splice(empty.index,1,row);else draft.ingredients.splice(remaining.entries.at(-1).index+1,0,row);
 renderOverlay();updateDraftCost();
}
function ingredientDisplay(x,i,f){return `<div class="ingredient-display"><span><strong>${esc(x.name)}</strong><small ${x.price?.name===x.name&&x.cost!=null&&!x.range&&!x.approx&&x.mode!=='manual'?'hidden':''}>${x.cost===null?esc(missingReason(x)):x.mode==='manual'?'手动单价':esc(x.price.name)+(x.range?' · 区间估算':'')+(x.approx?' · 近似换算':'')}</small></span><span>${x.scaled===null?esc(formatIngredientAmount(x.amount,x.unit,f)):nspan(x.scaled,'qty','qty-'+i)+' '+esc(x.unit)}</span><strong class="${x.cost===null?'cost-unknown':''}">${x.cost===null?'待补':moneyRange(x.cost,x.costMax)}</strong></div>`}
function groupHeading(g,i,total=''){return `<header class="ingredient-group-title"><span class="ingredient-group-number">${String(i+1).padStart(2,'0')}</span><div><small>食材清单 ${i+1} · ${g.entries.length} 项</small><h3>${esc(g.name)}</h3></div>${total?`<strong class="ingredient-group-subtotal">${total}</strong>`:''}</header>`}
function ingredientDetailGroups(c,f){
 if(!c.rows.length)return '<p class="footnote">此配方未提供食材量。</p>';
 if(c.groups.length===1&&c.groups[0].name==='食材')return c.rows.map((x,i)=>ingredientDisplay(x,i,f)).join('');
 return c.groups.map((g,i)=>`<section class="ingredient-group-detail">${groupHeading(g,i,groupSubtotal(g))}<div class="ingredient-group-rows">${g.entries.map(({row,index})=>ingredientDisplay(row,index,f)).join('')}</div></section>`).join('');
}
function field(label,fieldName,value,placeholder='',type='text',extra=''){return `<label class="form-field"><span>${label}</span><input data-draft="${fieldName}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra}></label>`}
function editorDialog(){const c=recipeCosts(draft,state.prices);const src=getCover(draft);const existing=(sharedEditor?sharedRecipes:state.recipes).some(r=>r.id===draft.id);return dialogFrame(sharedEditor?(existing?'编辑共享配方':'添加共享配方'):(existing?'编辑配方':'新建配方'),sharedEditor?'管理员 · 发布后所有用户可见':'',`<div class="editor-layout"><section class="editor-main"><div class="form-card"><div class="cover-edit tone-${catTone(draft.category)}">${src?`<img src="${esc(src)}" alt="配方封面">`:`<span>${toolArt('spark')}<strong>添加一张封面</strong><small>不上传时使用配方名</small></span>`}<label class="cover-upload">${I('camera',18)} ${src?'更换封面':'选择图片'}<input type="file" id="coverFile" accept="image/*" hidden></label>${src?iconBtn('close','remove-cover','移除封面'):''}</div>${field('配方名称 *','name',draft.name,'例如：巴斯克芝士蛋糕','text','maxlength="120" required')}<div class="two-fields"><label class="form-field"><span>分类</span><select data-draft="category">${categoryList().map(x=>`<option ${x===draft.category?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('')}<option value="__custom">+ 新分类</option></select></label>${field('出品数量','yieldCount',draft.yieldCount,'选填','number','min="1" step="any" inputmode="decimal"')}</div><label class="form-field"><span>出品单位</span><select data-draft="yieldUnit">${['份','个','块','盒','杯','盘','条'].map(x=>`<option ${x===draft.yieldUnit?'selected':''}>${x}</option>`).join('')}</select></label></div>
  <div class="form-card ingredient-form-card"><div class="form-section-title"><div><h3>食材清单</h3><p>按制作部分分组 · 价格库自动核算</p></div><span class="subtle-badge">${draftIngredientGroups().length} 组</span></div><datalist id="ingredientNames">${state.prices.map(p=>`<option value="${esc(p.name)}"></option>`).join('')}</datalist><div class="ingredient-group-editors">${ingredientEditorGroups(c)}</div>${btn('添加食材分组','add-ingredient-group','plus','secondary wide add-ingredient-group')}<p class="field-hint">不同部分的同名食材单独记录，采购时自动合并。</p></div>
  <div class="form-card"><div class="form-section-title"><div><h3>制作步骤</h3><p>每行一步，保存后可进入烹饪模式</p></div></div><textarea data-draft="steps" class="steps-text" rows="5" placeholder="1. 处理食材&#10;2. 开始制作">${esc(draft.steps.join('\n'))}</textarea></div>
  ${overlay.importUnrecognized?.length?`<details class="form-card"><summary><strong>待核对原文 · ${overlay.importUnrecognized.length} 行</strong></summary><p class="footnote">这些内容未能明确识别，没有填入备注。可自行复制到相应字段。</p><textarea rows="${Math.min(6,overlay.importUnrecognized.length+1)}" readonly aria-label="未识别的原文">${esc(overlay.importUnrecognized.join('\n'))}</textarea></details>`:''}
  <div class="form-card advanced-card"><div class="form-section-title"><h3>成本补充</h3></div><div class="two-fields">${field('包装总成本（元）','packaging',draft.packaging,'0','number','min="0" step="any"')}${field('损耗加成（%）','loss',draft.loss,'0','number','min="0" max="100" step="any"')}</div>${field('单份预期售价（元）','sellingPrice',draft.sellingPrice,'选填','number','min="0" step="any"')}<p class="field-hint">损耗为食材成本的额外加成，不含人工、房租等费用。</p></div>
  <div class="form-card"><label class="form-field"><span>备注</span><textarea data-draft="note" rows="3" placeholder="口味、保存方法、注意事项">${esc(draft.note)}</textarea></label>${field('灵感来源链接','source',draft.source,'https://…','url')}</div></section>
  <aside class="editor-aside"><div class="cost-editor-card"><span class="eyebrow">COST PREVIEW</span><h3>实时成本</h3><div class="live-cost" id="editorCost">${costText(c)}</div><p id="editorMissing">${costExplanation(c)}</p><div class="cost-split"><span>出品单位成本</span><strong id="editorUnitCost">${unitCostText(c)}</strong></div><div class="cost-split"><span>参考毛利率</span><strong id="editorMargin">${percentRange(c)}</strong></div></div></aside></div>`,`<div class="footer-cost"><span id="editorCostLabel">${c.complete?(c.hasRange?'预估成本区间':'预估总成本'):'已知成本'}</span><strong id="editorFooterCost">${costText(c)}</strong></div>${btn(sharedEditor?'发布共享配方':'保存配方','save-recipe','check','dark save-button')}`,'screen',sharedEditor?'':`<button type="button" data-action="discard-draft" class="discard-draft" aria-label="删除草稿" title="删除草稿">${I('trash',18)}</button>`)}
function updateDraftCost(){if(!draft||overlay?.type!=='editor')return;const c=recipeCosts(draft,state.prices);for(const k of ['editorCost','editorFooterCost']){const e=document.getElementById(k);if(!e)continue;const previous=e.textContent;if(!hasPricedCost(c)||c.total>0&&c.total<.005||c.hasRange||previous.includes('–')||previous.includes('＜')){cancelMotion(e);e.textContent=costText(c);e.dataset.currentValue=String(c.total)}else animateValue(e,c.total,money,Number(e.dataset.currentValue??previous.replace(/[^0-9.-]/g,'')))}$('#editorCostLabel').textContent=c.complete?(c.hasRange?'预估成本区间':'预估总成本'):'已知成本';$('#editorMissing').textContent=costExplanation(c);$('#editorUnitCost').textContent=unitCostText(c);$('#editorMargin').textContent=percentRange(c);for(const item of draft.ingredients){const el=modal.querySelector('[data-ing-status="'+item.id+'"]');if(el)el.innerHTML=ingredientStatus(item,draft)}for(const [i,g] of draftIngredientGroups().entries()){const sum=modal.querySelector('[data-group-cost="'+i+'"]');if(sum)sum.textContent=groupSubtotal(c.groups.find(x=>x.name===g.name))}clearTimeout(draftTimer);if(!sharedEditor)draftTimer=setTimeout(rememberEditor,450)}

function mintDock(){
 const scroller=modal.querySelector('.dialog-scroll')
 const surface=modal.querySelector('.dialog.screen')
 const cover=scroller?.querySelector?.('.detail-cover')
 if(!surface?.classList?.toggle||!cover?.offsetHeight||scroller.dataset.mintDock)return
 scroller.dataset.mintDock='true'
 const bar=surface.querySelector('.dialog-top')
 const update=()=>surface.classList.toggle('mint-docked',scroller.scrollTop>cover.offsetHeight-(bar?.offsetHeight||53)-27)
 scroller.addEventListener('scroll',update,{passive:true})
 update()
}

function yxSections(r) {
 if(!r.ingredients.length)return ''
 const choices=[['ingredients','食材'],...(r.steps.length?[['steps','步骤']]:[]),['cost','成本']]
 return `<div class="yx-chapters ${r.steps.length?'':'yx-no-steps'}" role="group" aria-label="查看配方内容">
   ${choices.map(([id,title])=>`<button data-action="yx-chapter" data-section="${id}" aria-pressed="${(overlay.section||'ingredients')===id}">${title}</button>`).join('')}
 </div>`
}
function yxChapter(button) {
 if(overlay?.type!=='detail')return
 const key=button.dataset.section, r=findRecipe(overlay.id)
 if(!r?.ingredients.length||!['ingredients','steps','cost'].includes(key)||(key==='steps'&&!r.steps.length))return
 const frame=modal.querySelector('.dialog-scroll'),root=modal.querySelector('.detail-layout'),bar=modal.querySelector('.yx-chapters')
 const position=bar?.getBoundingClientRect?.().top,edge=frame?.getBoundingClientRect?.().top
 const header=modal.querySelector('.dialog-top')
 const inset=header&&typeof getComputedStyle==='function'&&getComputedStyle(header).position==='absolute'?header.offsetHeight:0
 const docked=position!=null&&position<=edge+inset+1
 overlay.section=key
 if(!root?.setAttribute)return
 root.setAttribute('data-view',key)
 for(const item of bar.querySelectorAll('button'))item.setAttribute('aria-pressed',String(item.dataset.section===key))
 if(docked){
   const top=frame.scrollTop+(bar.previousElementSibling.getBoundingClientRect().bottom-edge-inset)
   frame.scrollTop=Math.max(0,top)
 }
 const content=root.querySelector(key==='steps'?'.yx-method':key==='cost'?'.cost-panel':'.yx-ingredient-panel')
 playMotion(content,[{opacity:.45,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:165})
}
function recipeAttribution(r){
 if(!r.seed)return '原文链接'
 const hosts={'hk.lkk.com':'李锦记','www.elderly.gov.hk':'香港卫生署 · 四季食谱','www.chp.gov.hk':'香港卫生防护中心','kepu.wjw.gz.gov.cn':'广州健康科普','kfzy.hncourt.gov.cn':'开封法院网 · 美食随笔','www.xiachufang.com':'下厨房','www.christinesrecipes.com':'基丝汀简易食谱'}
 const host=r.source.match(/^https:\/\/([^/]+)\//)?.[1]
 return Object.hasOwn(hosts,host)?'改编参考 · '+hosts[host]:'原文链接'
}
function costBreakdown(c,colors){
 const known=c.rows.filter(x=>x.cost!==null).sort((a,b)=>b.cost-a.cost);
 const repeated=new Set(),seen=new Set();
 for(const x of c.rows){if(seen.has(x.name))repeated.add(x.name);seen.add(x.name)}
 const label=x=>esc(x.name+(c.groups.length>1&&repeated.has(x.name)?' · '+x.group:''));
 const pending=c.missing.map(x=>`<li><span>${label(x)}</span><span>${esc(missingReason(x))}</span></li>`).join('');
 const bars=known.map((x,i)=>{
   const share=c.raw>0?x.cost/c.raw*100:0;
   const percentage=share>0&&share<.05?'＜0.1%':share.toFixed(1)+'%';
   return `<div class="bar-row"><div><span><i class="bar-dot" style="background:${colors[i%colors.length]}"></i>${label(x)}</span><span class="bar-values"><small>${percentage}</small><strong>${moneyRange(x.cost,x.costMax)}</strong></span></div><span class="bar-track" role="img" aria-label="${label(x)}占已计价食材成本 ${percentage}"><i style="width:${share}%;background:${colors[i%colors.length]}"></i></span></div>`;
 }).join('');
 const heading=c.hasRange?'食材占比 · 按成本下限':pending?'已计价食材占比':'食材占比';
 return (pending?`<h3>待确认 · ${c.missing.length} 项</h3><ul class="pending-costs">${pending}</ul>`:'')+
  (known.length?`<h3>${heading} · ${known.length} 项</h3>${bars}`:'<p class="footnote">暂无已知食材成本。</p>');
}
function detailDialog(){

const r=findRecipe(overlay.id);if(!r)return dialogFrame('配方不存在','可能已删除','<p>请返回工作台。</p>');const f=overlay.factor||1,c=recipeCosts(r,state.prices,f),src=getCover(r),reference=!c.complete,progress=yxLoad();const colors=['#3078ff','#ffb437','#ff7e89','#6264da','#a889eb','#29bdcf'];
  return dialogFrame(r.seed?'精选配方':'配方详情','',`<div class="detail-layout${src?"":" yx-text-detail"}${r.ingredients.length?'':' yx-reference'}" data-view="${overlay.section||'ingredients'}"><section class="detail-main"><div class="detail-cover tone-${catTone(r.category)}">${src?`<img src="${esc(src)}" alt="">`:coverPlaceholder(r)}<span class="detail-cat">${esc(r.category)}</span></div><div class="detail-hero-title"><div><h1>${recipeTitleHTML(r.name)}</h1><p>${r.ingredients.length?r.ingredients.length+' 项食材'+(c.groups.length>1?' · '+c.groups.length+' 组':'')+(r.steps.length?' · '+r.steps.length+' 个步骤':' · 备料清单'):r.steps.length+' 条工艺记录'}</p></div><button class="icon-btn detail-favorite ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="收藏配方" aria-pressed="${favored(r.id)}">${I('heart',24)}</button></div>
  ${yxSections(r)}
  <div class="scaling-card"><div><strong>份量换算</strong><p>${c.units!==null?nspan(c.units,'qty','yield')+esc(r.yieldUnit):'按原配方倍数调整'}</p></div><div class="stepper"><button data-action="factor-minus" aria-label="减少份量">${I('minus',18)}</button><strong id="factorValue">${nspan(f,'qty','factor')}×</strong><button data-action="factor-plus" aria-label="增加份量">${I('plus',18)}</button></div></div>
  <div class="detail-section yx-ingredient-panel"><div class="section-head"><h2>食材清单</h2><button class="text-link" data-action="add-shopping" data-id="${r.id}">${I('shopping',17)} 加采购清单</button></div><div class="ingredient-list">${ingredientDetailGroups(c,f)}</div>${c.missing.length?'<p class="footnote cost-help">待补项目不能按零元计算。包、袋等规格或可选用量请确认实际净重/单价。 <button class="text-link" data-action="edit-recipe" data-id="'+r.id+'">'+(r.seed?'另存并补录':'补录规格/单价')+' '+I('chevron',14)+'</button></p>':''}</div>
  <div class="detail-section yx-method"><div class="section-head"><h2>${r.ingredients.length?'制作步骤':'工艺记录'}</h2></div>${r.steps.length?`<ol class="steps-list">${r.steps.map((s,i)=>`<li><span>${String(i+1).padStart(2,'0')}</span><p>${esc(s)}</p></li>`).join('')}</ol>`:'<p class="footnote">这份配方只记录了用料。点「开始备料」可以逐项勾选。</p>'}</div>
  ${r.note&&!(r.seed&&/^第\d+图$/.test(r.note))?`<div class="detail-section yx-notes"><h2>${r.seed&&/^总重/.test(r.note)?'原配方记录':'制作笔记'}</h2><p class="recipe-note">${esc(r.note)}</p></div>`:''}${/^https?:\/\//i.test(r.source)?`<div class="detail-section"><a class="source-link" href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${I('link',18)} ${recipeAttribution(r)} ${I('upRight',14)}</a></div>`:''}</section>
  <aside class="detail-aside"><div class="cost-panel"><div class="cost-top"><span class="eyebrow">COST ANALYSIS</span><span class="cost-icon">${I('calc',24)}</span></div><span class="cost-label">${reference?'已知食材及补充成本':c.hasRange?'预估成本区间':'预估总成本'}</span><div class="cost-number">${totalCostHTML(c,'total')}</div><span class="cost-note ${reference?'warning':''}">${reference?(c.rows.length?'有 '+c.missing.length+' 项待确认价格或规格，仅统计已知成本':'尚未填写食材，无法核算完整成本'):c.hasRange||c.approximate?costExplanation(c):'按当前价格库估算'}</span>${c.complete&&(c.perUnit!=null||!['—',''].includes(percentRange(c)))?`<div class="cost-metrics">${c.perUnit!=null?`<div><small>单份成本</small><strong>${unitCostText(c)}</strong></div>`:''}${!['—',''].includes(percentRange(c))?`<div><small>毛利率</small><strong>${percentRange(c)}</strong></div>`:''}</div>`:''}<div class="cost-breakdown">${costBreakdown(c,colors)}${c.loss||c.packaging?`<div class="cost-split"><span>损耗及包装</span><strong>${moneyRange(c.loss+c.packaging,c.lossMax+c.packaging)}</strong></div>`:''}</div></div></aside></div>`,`<div class="footer-cost"><span>${reference?'已知成本':c.hasRange?'成本区间':'总成本'}</span><strong>${totalCostHTML(c,'footer-total')}</strong></div>${btn(canCook(r)?(progress?.id===r.id&&progress.factor===f?'继续制作':!r.ingredients.length?'分步查看':ingredientMode(r)?'开始备料':'开始制作'):r.seed?'保存到我的配方':'补充配方',canCook(r)?'cook':r.seed?'copy-recipe':'edit-recipe',canCook(r)?'play':r.seed?'copy':'edit','dark save-button','data-id="'+r.id+'"')}`,'screen',detailMenu(r))}
function detailMenu(r){const key='data-id="'+r.id+'"';return `<details class="detail-menu"><summary class="icon-btn" aria-label="更多配方操作">${I('more',22)}</summary><div class="detail-menu-pop" role="group" aria-label="配方操作">${btn(r.seed?'保存到我的配方':'编辑配方',r.seed?'copy-recipe':'edit-recipe',r.seed?'copy':'edit','menu-action',key)}${btn('分享配方文本','share-recipe','share','menu-action',key)}${btn('导出此配方','export-recipe','download','menu-action',key)}${!r.seed?btn('删除配方','delete-recipe','trash','menu-action danger',key):mayManageShared()?btn('编辑共享配方','shared-edit','edit','menu-action',key)+btn('删除共享配方','shared-delete','trash','menu-action danger',key):''}</div></details>`}
function priceDetailDialog(){const i=overlay.index,p=state.prices[i];if(!p)return dialogFrame('材料不存在','','<p>请返回价格库。</p>');const related=state.recipes.filter(r=>r.ingredients.some(x=>lookupPrice(x.name,state.prices,r)?.name===p.name));return dialogFrame(p.name,p.group,`<div class="price-detail-hero aq-price-detail">${priceArt(p.group,35,p.name)}<div><small>当前单价</small><strong>¥${displayQty(p.unitPrice)}</strong><span>/ ${esc(p.unit)}</span></div></div><div class="detail-info"><div><span>采购规格</span><strong>${esc(p.spec||'未填写')}</strong></div><div><span>来源</span><strong>${esc(p.source||'未填写')}</strong></div><div><span>产地</span><strong>${esc(p.origin||'未填写')}</strong></div><div><span>更新时间</span><strong>${esc(p.updatedAt||'未填写')}</strong></div><div><span>关联个人配方</span><strong>${related.length} 份</strong></div></div><p class="footnote">修改采购价格后，个人配方的相关成本会实时重新计算。</p>${related.length?related.map(recipeRow).join(''):''}`,`${btn('编辑价格','edit-price','edit','dark wide','data-index="'+i+'"')}`)}
function priceFormDialog(){const p=priceEditIndex>=0?state.prices[priceEditIndex]:null;return dialogFrame(p?'编辑采购价格':'添加原材料价格','填写真实采购价，自动换算为单位价格',`<form id="priceForm" class="price-form"><label class="form-field"><span>材料名称 *</span><input name="name" required value="${esc(p?.name||'')}" placeholder="例如：低筋面粉"></label><label class="form-field"><span>分类</span><input name="group" value="${esc(p?.group||'自定义')}" list="priceGroups" placeholder="材料分类"><datalist id="priceGroups">${[...new Set(state.prices.map(x=>x.group))].map(g=>`<option value="${esc(g)}"></option>`).join('')}</datalist></label><div class="two-fields"><label class="form-field"><span>采购总价（元）*</span><input name="total" required type="number" min="0" step="any" value="${p?.unitPrice??''}" inputmode="decimal"></label><label class="form-field"><span>采购数量 *</span><input name="quantity" required type="number" min="0.001" step="any" value="1" inputmode="decimal"></label></div><label class="form-field"><span>采购单位</span><select name="unit">${unitOptions(p?.unit||'千克(kg)')}</select></label><div class="price-preview"><span>换算单价</span><strong id="pricePreview">${p?money(p.unitPrice):'—'}</strong></div><label class="form-field"><span>规格（选填）</span><input name="spec" value="${esc(p?.spec||'')}" placeholder="例如：500g/袋"></label><label class="form-field"><span>备注 / 供应商</span><input name="source" value="${esc(p?.source||'自定义采购价格')}"></label></form>${p?`<button class="text-link danger-text" data-action="delete-price" data-index="${priceEditIndex}">${I('trash',17)} 删除该价格记录</button>`:''}`,`${btn('保存价格','save-price','check','dark wide')}`)}
// Keep the input itself alive and focused. Match the real header rect, including
// safe-area inset, desktop margins and any condensed state of the sticky header.
function searchTransition(back,complete){
 const button=app.querySelector('.yx-search'),field=modal.querySelector('.search-well')
 const layer=modal.querySelector('.search-layer'),cap=modal.querySelector('.search-cap')
 const panel=modal.querySelector('.pearl-search')
 if(back&&field?.returnToSearchBar){
  field.returnToSearchBar(complete)
  return true
 }
 if(!field?.animate||!motionAllowed()||!aqBounds(button)||!panel)return false
 const a=button.getBoundingClientRect(),b=field.getBoundingClientRect()
 if(!a.width||!b.width)return false
 const options={duration:back?245:310,easing:'cubic-bezier(.23,.72,.22,1)',fill:'both'}
 const animations=[]
 const run=(el,frames)=>{
  const animation=el.animate(back?frames.reverse():frames,options)
  animations.push(animation);return animation
 }
 const slide=run(field,[
  {transform:`translate3d(${a.left-b.left}px,${a.top-b.top}px,0)`,width:a.width+'px',height:a.height+'px',boxShadow:'none'},
  {transform:'translate3d(0,0,0)',width:b.width+'px',height:b.height+'px',boxShadow:getComputedStyle(field).boxShadow}
 ])
 run(layer,[{backgroundColor:'transparent'},{backgroundColor:getComputedStyle(layer).backgroundColor}])
 run(panel,[{backgroundColor:'transparent',boxShadow:'none'},{backgroundColor:getComputedStyle(panel).backgroundColor,boxShadow:getComputedStyle(panel).boxShadow}])
 for(const el of [cap.querySelector('.cancel-search'),cap.querySelector('.erase-search'),panel.querySelector('.dialog-scroll')]){
  run(el,[{opacity:0},{opacity:1}])
 }
 let returned=back?complete:null
 const done=()=>{
  delete field.returnToSearchBar
  for(const anim of animations)anim.cancel()
  returned?.()
 }
 if(!back)field.returnToSearchBar=callback=>{
  returned=callback
  // No frame has painted yet. Reversing from time zero would jump to the end.
  if(!slide.currentTime){done();return}
  for(const anim of animations)anim.reverse()
 }
 slide.finished.then(done,()=>{})
 return true
}
function globalSearchDialog(){
 const q=overlay.q||''
 return `<div class="overlay-backdrop search-layer" data-action="dismiss"><section class="dialog pearl-search" role="dialog" aria-modal="true" aria-label="全局搜索">
 <form role="search" class="search-cap" id="search-cap">
 <label class="search-well">${I('search',19)}<strong>云享谱</strong><input id="globalQuery" type="search" aria-label="全局搜索" placeholder="搜索食谱或食材" enterkeyhint="search" autocomplete="off" value="${esc(q)}"></label>
 <button class="erase-search" type="button" data-action="clear-global" aria-label="清空搜索" ${q?'':'hidden'}>${I('close',14)}</button>
 <button data-action="close" class="cancel-search" type="button">取消</button></form>
 <div class="dialog-scroll"><div id="globalResults" aria-live="polite">${searchResults(q)}</div></div></section></div>`
}
function syncSearch(text,refocus=false){
 if(overlay?.type!=='globalSearch')return
 const field=$('#globalQuery'),results=$('#globalResults')
 if(field.value!==text)field.value=text
 overlay.q=text
 const erase=modal.querySelector('.erase-search')
 if(erase)erase.hidden=!text
 results.innerHTML=searchResults(text)
 const scroll=modal.querySelector('.dialog-scroll');if(scroll)scroll.scrollTop=0
 prepareImages(results)
 if(refocus)field.focus({preventScroll:true})
}
function yxSearchStart(){
 const recent=state.recent.map(findRecipe).filter(Boolean).slice(0,4)
 const picks=recent.length?recent:yxSlideList().slice(0,3)
 const tags=new Map()
 for(const r of (state.recipes.length?state.recipes:sharedRecipes))for(const t of new Set(r.ingredients.map(i=>i.name.trim())))if(t&&t.length<11)tags.set(t,(tags.get(t)||0)+1)
 const terms=[...tags].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([key])=>key)
 return `<section class="yx-quick-search"><div class="seek-art"><h2>想做什么菜？</h2>${scene('find')}</div>${terms.length?`<h3>按食材找</h3><div class="yx-hints">${terms.map(t=>`<button data-action="yx-hint" data-term="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:''}
 <h3>${recent.length?'最近打开':'精选食谱'}</h3>${picks.map(r=>recipeRow(r)).join('')}</section>`
}
function searchResults(q){
 if(!q.trim())return yxSearchStart()
 const term=norm(q)
 const rr=allRecipes().filter(r=>matches(r,q)).sort((a,b)=>Number(norm(b.name).includes(term))-Number(norm(a.name).includes(term)))
 const matched=lookupPrice(term,state.prices)
 const pp=state.prices.map((p,i)=>({p,i})).filter(({p})=>p===matched||norm(p.name).includes(term))
 if(!rr.length&&!pp.length)return `<div class="search-empty">${toolArt('find')}<h3>云仔没找到相关结果</h3><p>换个食材名，或试试更短的关键词</p></div>`
 return `${rr.length?'<h3 class="small-heading">食谱 · '+rr.length+'</h3>'+rr.map(r=>recipeRow(r)).join(''):''}${pp.length?'<h3 class="small-heading">原材料 · '+pp.length+'</h3>'+pp.map(({p,i})=>`<button class="setting-row" data-action="price-detail" data-index="${i}">${priceArt(p.group,24,p.name)}<span><strong>${esc(p.name)}</strong><small>${money(p.unitPrice)} / ${esc(p.unit)}</small></span>${I('chevron',17)}</button>`).join(''):''}`
}
document.addEventListener('submit',e=>{if(e.target.id==='search-cap'){e.preventDefault();$('#globalQuery')?.blur?.()}})
document.addEventListener('compositionend',e=>{if(e.target.id==='globalQuery')syncSearch(e.target.value)})

function shoppingDialog(){return dialogFrame('采购清单','',`${state.shopping.length?`<div class="shopping-summary">${scene('shop')}<strong>${state.shopping.filter(x=>!x.done).length} 项待采购</strong><small>${state.shopping.filter(x=>x.done).length} 项已完成</small></div>`:''}${state.shopping.length?state.shopping.map(x=>`<div class="shopping-row ${x.done?'done':''}"><label><input type="checkbox" data-shopping-id="${x.id}" ${x.done?'checked':''}><span class="custom-check">${I('check',17)}</span><span><strong>${esc(x.name)}</strong><small>${displayQty(x.amount)} ${esc(x.unit)}</small></span></label>${iconBtn('close','remove-shopping','删除采购项','data-id="'+x.id+'"')}</div>`).join(''):'<div class="empty-card">' + scene('shop') + '<strong>还没有采购项目</strong><p>在配方详情中加入采购清单。</p></div>'}`,state.shopping.length?`${btn('清除已完成','clear-shopping','trash','secondary',state.shopping.some(x=>x.done)?'':'disabled')}${btn('导出清单','export-shopping','download','dark')}`:btn('去挑食谱','go-discover','compass','dark wide'))}
function historyDialog(){return dialogFrame('价格变动','本地采购价格修改记录',state.priceHistory.length?state.priceHistory.slice(0,60).map(h=>`<div class="history-row"><span class="setting-icon tone-${h.after>h.before?'pink':'mint'}">${I(h.after>h.before?'upRight':'arrowDown',20)}</span><span><strong>${esc(h.name)}</strong><small>${esc(h.at.slice(0,10))} · ${esc(h.unit)}</small></span><div><small>${h.before===null?'新增':money(h.before)}</small><strong>${money(h.after)}</strong></div></div>`).join(''):'<div class="empty-card">'+toolArt('coins')+'<strong>尚无价格变动</strong><p>修改采购价后在这里查看记录。</p></div>')}
function cookStepCard(step,i,r,prep,f){
 const done=cookDone.has(i)
 return `<article class="cook-step ${prep?'prep-step':''} ${done?'done':''} ${i===cookIndex?'current':''}" data-cook-index="${i}">
 <span class="cook-step-number">${String(i+1).padStart(2,'0')}</span>
 <div><span class="cook-status">${cookStatus(r,i,done)}</span><h3>${prep?esc(step.name):esc(step)}</h3>${prep?'':clockSuggestions(step)}${prep?`<span class="prep-quantity">${esc(formatIngredientAmount(step.amount,step.unit,f))}</span>`:''}</div>
 ${btn(cookButton(r,done),'cook-step',done?'checkCircle':'check',done?'secondary compact':'dark compact','data-index="'+i+'" aria-pressed="'+done+'" aria-label="'+cookButton(r,done)+'，第 '+(i+1)+' 项"')}
 </article>`
}
let clockTotal=0,clockFinished=false,unbindClock=null
const formatTime=clockText
function timerLabel(){
 return activeTimer?'暂停':timerRemaining?'开始':'开始 5 分钟'
}
function compactDuration(sec){
 const h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60
 return (h?h+'小时':'')+(m?m+'分':'')+(s?s+'秒':'')
}
function clockSuggestions(step){
 const times=stepClocks(step)
 return times.length?`<div class="clock-suggest">${times.map(n=>`<button data-action="clock-preset" data-sec="${n}" aria-label="设置 ${compactDuration(n)} 计时">${I('clock',14)}${compactDuration(n)}</button>`).join('')}</div>`:''
}
function clockTools(){
 return `<button data-action="clock-open" class="timer-orb" hidden aria-label="打开烹饪计时"><span role="timer"></span></button>
 <dialog class="clock-editor" aria-labelledby="clock-title">
 <div class="clock-cap">${toolArt('timer')}<div><h3 id="clock-title">烹饪计时</h3><p data-clock-status></p></div>${iconBtn('close','clock-close','收起计时')}</div>
 <form class="clock-form">
 <div class="clock-fields">${['时','分','秒'].map((u,i)=>`<label><input inputmode="numeric" autocomplete="off" maxlength="2" required pattern="[0-9]{1,2}" aria-label="${['小时','分钟','秒'][i]}" value="00"><span>${u}</span></label>`).join('')}</div>
 <div class="clock-presets">${[30,180,600,1800,3600].map(sec=>`<button type="button" data-action="clock-select" data-sec="${sec}">${compactDuration(sec)}</button>`).join('')}</div>
 <p class="clock-error" role="alert"></p>
 <div class="clock-ops"><button class="btn secondary" type="button" data-action="clock-hold">设定</button><button type="submit" class="btn dark clock-go">开始计时</button></div>
 </form></dialog>`
}
function fillClock(sec){
 const form=modal.querySelector('.clock-form')
 const parts=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60]
 form.querySelectorAll('input').forEach((input,i)=>input.value=String(parts[i]).padStart(2,'0'))
 form.querySelector('.clock-error').textContent=''
}
function openClock(preselect){
 const box=modal.querySelector('.clock-editor')
 if(!box)return
 if(activeTimer)tickClock()
 fillClock(preselect||timerRemaining||300)
 box.dataset.modified=preselect?'1':''
 updateClockOps(box)
 paintClock()
 box.showModal()
 box.querySelector('.icon-btn').focus({preventScroll:true})
}
function updateClockOps(box){
 const modified=!!box.dataset.modified
 box.querySelector('[data-action=clock-hold]').textContent=activeTimer&&!modified?'暂停':'设定'
 box.querySelector('.clock-go').textContent=activeTimer?(modified?'重新开始':'继续计时'):timerRemaining&&!modified?'继续计时':'开始计时'
}
function applyClock(start){
 const box=modal.querySelector('.clock-editor')
 if(activeTimer&&!box.dataset.modified){
  if(!start)pauseClock()
  box.close();return
 }
 const sec=clockSeconds([...box.querySelectorAll('input')].map(input=>input.value.trim()))
 if(!sec){box.querySelector('.clock-error').textContent=sec===0?'请设置至少 1 秒':'小时填 0–99，分钟和秒填 0–59';return}
 const oldTotal=clockTotal,unchanged=!box.dataset.modified&&timerRemaining===sec
 stopTimer();timerRemaining=sec;clockTotal=unchanged?oldTotal:sec
 box.close()
 if(start)startTimer()
 else syncTimer()
}
function bindClock(){
 const scroll=modal.querySelector('.dialog-scroll'),area=modal.querySelector('.aq-clock'),orb=modal.querySelector('.timer-orb'),box=modal.querySelector('.clock-editor')
 if(!box?.addEventListener||!orb?.style||!area?.getBoundingClientRect)return
 const form=box.querySelector('form')
 box.addEventListener('keydown',e=>e.stopPropagation())
 box.addEventListener('click',e=>{if(e.target===box){const b=box.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)box.close()}})
 form.addEventListener('submit',e=>{e.preventDefault();applyClock(true)})
 form.addEventListener('focusin',e=>{if(e.target.tagName==='INPUT')e.target.select()})
 form.addEventListener('input',e=>{
  e.target.value=e.target.value.replace(/\D/g,'').slice(0,2)
  form.querySelector('.clock-error').textContent=''
  box.dataset.modified='1';updateClockOps(box)
 })
 form.addEventListener('focusout',e=>{if(e.target.tagName==='INPUT')e.target.value=e.target.value.padStart(2,'0')})
 let frame=0
 function check(){
  frame=0
  const off=area.getBoundingClientRect().bottom<=scroll.getBoundingClientRect().top+1
  if(orb.hidden===off){
   orb.hidden=!off
   if(off)playMotion(orb,[{transform:'translateY(-13px) scale(.66)',opacity:0},{transform:'none',opacity:1}],{duration:235})
  }
 }
 const queue=()=>{if(!frame)frame=requestAnimationFrame(check)}
 const resize=()=>{orb.style.top='';orb.style.left='';queue()}
 const observer=globalThis.IntersectionObserver?new IntersectionObserver(check,{root:scroll,threshold:[0,.01]}):null
 observer?.observe(area);scroll.addEventListener('scroll',queue,{passive:true})
 window.addEventListener('resize',resize)
 // Keep the timer off the active ingredient or step. Drag to either side.
 let drag=null,suppress=false
 orb.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return
  suppress=false
  const rect=orb.getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-rect.left,dy:e.clientY-rect.top}
  orb.setPointerCapture(e.pointerId)
 })
 orb.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  if(!suppress&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
  suppress=true
  if(!orb.offsetParent)return
  const rect=orb.offsetParent.getBoundingClientRect()
  orb.style.left=Math.max(8,Math.min(rect.width-orb.offsetWidth-8,e.clientX-rect.left-drag.dx))+'px'
  orb.style.top=Math.max(62,Math.min(rect.height-orb.offsetHeight-95,e.clientY-rect.top-drag.dy))+'px'
 })
 orb.addEventListener('lostpointercapture',()=>{
  if(drag&&suppress&&orb.offsetParent){orb.classList.toggle('on-left',orb.offsetLeft<orb.offsetParent.clientWidth/2-orb.offsetWidth/2);orb.style.left=''}
  drag=null
 })
 orb.addEventListener('click',e=>{if(suppress&&e.detail){e.stopPropagation();e.preventDefault()}suppress=false},true)
 const onWake=()=>{if(activeTimer)tickClock()}
 document.addEventListener('visibilitychange',onWake)
 check();paintClock()
 unbindClock=()=>{
  observer?.disconnect();if(frame)cancelAnimationFrame(frame)
  scroll.removeEventListener('scroll',queue);window.removeEventListener('resize',resize)
  document.removeEventListener('visibilitychange',onWake)
  if(box.open)box.close()
  unbindClock=null
 }
}
function paintClock(){
 const value=clockText(timerRemaining),el=$('#timerDisplay'),orb=modal.querySelector('.timer-orb')
 if(el&&el.textContent!==value)el.textContent=value
 if(orb?.style){
  orb.querySelector('span').textContent=clockFinished?'到时':timerRemaining?value:'计时'
  orb.classList.toggle('running',!!activeTimer)
  orb.classList.toggle('expired',clockFinished)
  orb.classList.toggle('hours',timerRemaining>=3600)
  orb.style.setProperty('--left',(clockTotal?Math.min(1,timerRemaining/clockTotal):0)*360+'deg')
  orb.setAttribute('aria-label',clockFinished?'计时结束，重新设定':'烹饪计时 '+value+'，点按调整')
 }
 const editor=modal.querySelector('.clock-editor')
 if(editor?.open&&!editor.dataset.modified&&activeTimer&&document.activeElement?.tagName!=='INPUT')fillClock(timerRemaining)
 const msg=modal.querySelector('[data-clock-status]')
 if(msg)msg.textContent=clockFinished?'计时结束':activeTimer?'还剩 '+value:timerRemaining?'已暂停 · '+value:'自定义时长'
}
function syncTimer(){
 if(overlay?.type!=='cook')return
 paintClock()
 const key=modal.querySelector('.aq-timer-key')
 if(key){
  key.dataset.action=activeTimer?'timer-pause':'timer-start'
  key.innerHTML=I(activeTimer?'pause':'play',17)+'<span>'+timerLabel()+'</span>'
 }
 modal.querySelector('.aq-clock')?.classList.toggle?.('is-active',!!activeTimer)
 const header=modal.querySelector('.clock-caption')
 if(header)header.textContent=clockFinished?'计时结束':'烹饪计时'
 yxStoreCook()
}
function stopTimer(){
 if(activeTimer)clearInterval(activeTimer)
 activeTimer=null;timerRemaining=0;timerEnd=0;clockTotal=0;clockFinished=false
}
function tickClock(){
 const next=Math.max(0,Math.ceil((timerEnd-Date.now())/1000))
 if(next===timerRemaining)return
 timerRemaining=next
 if(next){paintClock();return}
 stopTimer();clockFinished=true
 const box=modal.querySelector('.clock-editor')
 if(box?.open){if(!box.dataset.modified)fillClock(300);updateClockOps(box)}
 toast('计时结束，看看火候吧');syncTimer()
 navigator.vibrate?.([120,80,120])
}
function startTimer(){
 if(activeTimer)return
 if(!timerRemaining)timerRemaining=300
 clockTotal=Math.max(timerRemaining,clockTotal);clockFinished=false
 timerEnd=Date.now()+timerRemaining*1000;activeTimer=setInterval(tickClock,250);syncTimer()
}
function pauseClock(){
 if(!activeTimer)return
 tickClock()
 if(!activeTimer)return
 clearInterval(activeTimer);activeTimer=null;timerEnd=0;syncTimer()
}
function addSeconds(sec){
 if(activeTimer)tickClock()
 if(sec+timerRemaining>clockLimit){toast('最长可设为 99 小时 59 分 59 秒','warn');return}
 timerRemaining+=sec;clockTotal+=sec;clockFinished=false
 if(activeTimer)timerEnd+=sec*1000
 syncTimer()
}

function cookDialog(){
 const r=findRecipe(overlay.id);if(!canCook(r))return dialogFrame('制作模式','','<p>此配方没有食材或制作步骤。</p>')
 const count=cookCount(r),done=cookDone.size,prep=ingredientMode(r),f=overlay.factor||1
 return dialogFrame('制作模式','',`<div class="cook-journey ${prep?'prep-journey':'step-journey'}">
 <div class="aq-dish">${coverHTML(r,'small-cover')}<div><h2>${esc(r.name)}</h2><small>${displayQty(f)} 倍用量${r.ingredients.length?' · '+r.ingredients.length+' 项食材':''}</small></div></div>
 <section class="aq-clock ${activeTimer?'is-active':''}">
 <div class="aq-clock-main">${toolArt('timer')}<button data-action="clock-open" class="clock-readout" aria-label="设置烹饪计时"><small class="clock-caption">烹饪计时</small><strong id="timerDisplay" role="timer">${formatTime(timerRemaining)}</strong></button>${btn(timerLabel(),activeTimer?'timer-pause':'timer-start',activeTimer?'pause':'play','dark compact aq-timer-key')}</div>
 <div class="aq-increments">${btn('自定义','clock-open','','secondary compact')}${btn('+1 分钟','timer-add','','secondary compact')}${btn('+5 分钟','yx-timer-five','','secondary compact')}${btn('重置','timer-reset','clock','secondary compact')}</div>
 </section>
 ${!prep?cookIngredientGroups(r,false,f):''}
 <div class="cook-sticky"><div class="cook-sticky-top"><span>${prep?'自由制作 · 食材清单':'制作步骤'}</span><strong id="cookCount">${done} / ${count} 已完成</strong></div>
 <div class="cook-meter" role="progressbar" aria-label="制作进度" aria-valuenow="${done}" aria-valuemax="${count}"><i style="transform:scaleX(${done/count})"></i></div></div>
 <div class="cook-steps">${prep?cookIngredientGroups(r,true,f):r.steps.map((step,i)=>cookStepCard(step,i,r,false,f)).join('')}</div>
 <p class="cook-finish-note">${cookNote(r,done)}</p></div>`,`${btn('上一步','cook-prev','arrow','secondary',cookIndex===0?'disabled':'')}${btn(cookNextLabel(r,done),'cook-next',done===count||!prep&&cookIndex===count-1?'check':'chevron','dark')}`,'screen aq-cook','',clockTools())
}
function cookIngredientGroups(r,prep,f){
 const groups=groupIngredients(r.ingredients);
 if(!prep)return groups.length?`<details class="cook-ingredient-reference"><summary>备料清单 · ${groups.length>1?groups.length+' 组 · ':''}${r.ingredients.length} 项</summary>${groups.map((g,i)=>`<section class="cook-group-reference">${groups.length===1&&g.name==='食材'?'':groupHeading(g,i)}${g.entries.map(({row})=>`<div><span>${esc(row.name)}</span><strong>${esc(formatIngredientAmount(row.amount,row.unit,f))}</strong></div>`).join('')}</section>`).join('')}</details>`:'';
 if(groups.length===1&&groups[0].name==='食材')return r.ingredients.map((step,i)=>cookStepCard(step,i,r,true,f)).join('');
 return groups.map((g,i)=>`<section class="cook-ingredient-group">${groupHeading(g,i)}${g.entries.map(({row,index})=>cookStepCard(row,index,r,true,f)).join('')}</section>`).join('');
}

function syncCook(scrollToStep=false){
 yxStoreCook();const r=findRecipe(overlay.id);if(!r)return;
 // Update existing elements rather than replacing the scrolling journey.
 const steps=modal.querySelectorAll('.cook-step');if(!steps.length){renderOverlay();return}
 const count=cookCount(r),done=cookDone.size;
 for(const el of steps){const i=Number(el.dataset.cookIndex),completed=cookDone.has(i);el.classList.toggle('done',completed);el.classList.toggle('current',i===cookIndex);el.querySelector('.cook-status').textContent=cookStatus(r,i,completed);const b=el.querySelector('[data-action="cook-step"]');b.className='btn '+(completed?'secondary compact':'dark compact');b.setAttribute('aria-pressed',String(completed));b.setAttribute('aria-label',cookButton(r,completed)+'，第 '+(i+1)+' 项');b.innerHTML=I(completed?'checkCircle':'check',18)+'<span>'+cookButton(r,completed)+'</span>'}
 const meter=modal.querySelector('.cook-meter');meter?.setAttribute('aria-valuenow',String(done));if(meter)meter.querySelector('i').style.transform='scaleX('+done/count+')';const counter=$('#cookCount');if(counter)counter.textContent=done+' / '+count+' 已完成';
 const prev=modal.querySelector('[data-action="cook-prev"]'),next=modal.querySelector('[data-action="cook-next"]');if(prev)prev.disabled=cookIndex===0;if(next)next.innerHTML=I(done===count||!ingredientMode(r)&&cookIndex===count-1?'check':'chevron',18)+'<span>'+cookNextLabel(r,done)+'</span>';
 const note=modal.querySelector('.cook-finish-note');if(note)note.textContent=cookNote(r,done);
 if(scrollToStep)modal.querySelector('[data-cook-index="'+cookIndex+'"]')?.scrollIntoView({behavior:motionAllowed()?'smooth':'auto',block:'center'});
}
const sealIndex=m=>Number.isInteger(m.badge)&&collectionNames[m.badge]?m.badge:kitchenFlavor(findRecipe(m.recipeId)||m).badge
const sealImg=(i,cls='')=>`<img class="${cls}" src="${asset('brand/honor-'+i)}" alt="${collectionNames[i]}云仔徽章" draggable="false">`
const sealRules=['完成一次面包制作','完成一次蛋糕制作','完成一次饼干制作','做一道家常菜或轻食','炖一锅汤羹','调一杯饮品','做一份面点或主食','完成甜品、酱料或其他配方','同一道配方做满 5 次']
const sealPalette=['#ae6100','#b8315a','#7041c0','#007868','#c53c23','#2472a5','#b75710','#00735d','#9e6507']
const milestoneDate=m=>new Date(m.at).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'})
function milestoneEntry(m,index){
 const i=sealIndex(m)
 return `<button class="milestone-entry pearl-entry" data-action="milestone-view" data-id="${esc(m.id)}">
 ${sealImg(i)}<span><strong>${esc(m.name)}</strong><small>${esc(milestoneDate(m))} · ${milestoneLabel(m)}</small></span>
 <span class="pearl-rank">${String(index).padStart(2,'0')}</span>${I('chevron',15)}</button>`
}
function milestoneHistory(){
 const count=state.milestones.length,icons=[...new Set(state.milestones.map(sealIndex))]
 const i=icons[0]??8
 return `<section class="achievement-section">
 <button class="prize-shelf" data-action="milestone-all">
 <span><strong>${count?'荣誉收藏':'第一枚云仔徽章'}</strong><small>${count?'已点亮 '+icons.length+' / 9 枚徽章':'完成一次制作，点亮徽章'}</small>
 <b>查看收藏 ${I('chevron',14)}</b></span>${sealImg(i)}</button></section>`
}
function collectionBody(selected){
 const entries=state.milestones.map((m,i)=>({m,n:state.milestones.length-i,slot:sealIndex(m)}))
 const counts=collectionNames.map((_,i)=>entries.filter(r=>r.slot===i).length)
 const rows=entries.filter(r=>selected==null||r.slot===selected)
 const hero=selected??entries[0]?.slot??8
 const count=counts.filter(Boolean).length
 const title=selected==null?'云仔徽章馆':collectionNames[selected]
 return `<div class="case-hero">
 <div><h2>${title}</h2><p>${selected==null?'已点亮 '+count+' / 9 枚':sealRules[hero]}</p>
 ${selected==null?`<progress max="${collectionNames.length}" value="${count}" aria-label="已点亮徽章"></progress>`:''}<span>${selected==null?'累计制作 '+entries.length+' 次':counts[hero]?'已获得 '+counts[hero]+' 次':'尚未点亮'}</span></div>
 ${sealImg(hero,selected!=null&&!counts[hero]?'unlit':'')}</div>
 <section class="case-display" aria-label="徽章展柜">${collectionNames.map((name,i)=>`<button data-action="pearl-filter" data-slot="${i}" aria-pressed="${selected===i}" class="${counts[i]?'lit':'locked'}" style="--gem:${sealPalette[i]}" aria-label="${name}，${counts[i]?'获得 '+counts[i]+' 次':sealRules[i]}">
 ${sealImg(i)}<span>${name}</span><small>${counts[i]?'× '+counts[i]:'未点亮'}</small></button>`).join('')}</section>
 <div class="case-log"><div class="case-caption">${toolArt('award')}<h3>制作记录</h3>${selected!=null?`<button data-action="pearl-filter">全部记录 ${I('chevron',15)}</button>`:''}</div>
 ${rows.length?rows.map(({m,n})=>milestoneEntry(m,n)).join(''):`<p>${selected==null?'做完一道菜，云仔会把你的第一枚徽章放在这里。':sealRules[hero]+'，就能点亮这枚徽章。'}</p>${btn('去挑食谱','go-discover','compass','dark')}`}</div>`
}
function milestoneListDialog(){
 return dialogFrame('荣誉收藏','',`<div class="prize-case">${collectionBody(overlay.slot)}</div>`,'','screen pearl-gallery')
}
function selectSeal(b){
 const val=b.dataset.slot==null?null:Number(b.dataset.slot)
 const slot=overlay.slot=overlay.slot===val?null:val
 const panel=modal.querySelector('.prize-case')
 const scroll=modal.querySelector('.dialog-scroll'),top=scroll.scrollTop
 panel.innerHTML=collectionBody(slot)
 scroll.scrollTop=b.dataset.slot==null?0:top
 panel.querySelector('[data-slot="'+(val??0)+'"]')?.focus({preventScroll:true})
 playMotion(panel.querySelector('.case-hero img'),[{opacity:.4,transform:'translateY(8px) scale(.91)'},{opacity:1,transform:'none'}],{duration:270})
}
function milestoneDialog(){
 const m=overlay.record,r=findRecipe(m.recipeId),seal=sealIndex(m)
 const index=Math.max(1,state.milestones.length-state.milestones.findIndex(x=>x.id===m.id))
 const total=state.milestones.filter(x=>sealIndex(x)===seal).length
 const particles=Array.from({length:14},(_,i)=>{const a=i*Math.PI/7,d=100+i%3*23;return `<i style="--dx:${Math.round(Math.cos(a)*d)}px;--dy:${Math.round(Math.sin(a)*d)}px;--r:${i*47}deg;--delay:${(i%4)*28}ms;--sz:${i%3===0?6:4}px"></i>`}).join('')
 return `<div class="overlay-backdrop award-overlay" data-action="dismiss">
 <article class="award-card pearl-prize" style="--award-art:${artURL('brand/orbit')}" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="award-title">
 <span class="award-orbit" aria-hidden="true"><span class="award-orbit-bloom"><span class="award-orbit-halo"></span></span><span class="award-orbit-rim"></span></span>
 <div class="prize-light"><div class="award-particles" aria-hidden="true">${overlay.review?'':particles}</div>${sealImg(seal,'award-medal')}</div>
 <div class="prize-inscription"><div>${collectionNames[seal]}<span></span>${overlay.review?'第 '+index+' 次制作':total===1?'首次点亮':'已获得 '+total+' 次'}</div>
 <h1 id="award-title">制作达成</h1></div>
 <div class="prize-dish">${r?coverHTML(r,'small-cover'):''}<div><strong>${esc(m.name)}</strong><small>${esc(milestoneDate(m))} · ${milestoneLabel(m)}</small></div><b>${displayQty(m.factor)}×</b></div>
 <button class="award-collect" data-action="${overlay.review?'milestone-back':'close'}">${I(overlay.review?'arrow':'check',18)} ${overlay.review?'返回荣誉收藏':'收下成就'}</button>
 </article></div>`
}

function completeCook(){
 if(cookCompleting||overlay?.type!=='cook')return;const r=findRecipe(overlay.id);if(!canCook(r)||cookDone.size!==cookCount(r))return;
 cookCompleting=true;yxForget();stopTimer();const m={id:id(),recipeId:r.id,name:r.name,badge:earnedSeal(r,state.milestones),factor:overlay.factor||1,mode:ingredientMode(r)?'ingredients':'steps',stepCount:r.steps.length,ingredientCount:ingredientMode(r)?r.ingredients.length:0,at:new Date().toISOString()};state.milestones.unshift(m);state.milestones=state.milestones.slice(0,200);persist();
 const current=overlay;const finish=()=>{cookCompleting=false;if(overlay!==current)return;makeOverlay('milestone',{record:m});playMotion(modal.querySelector('.award-card'),[{transform:'scale(.82)',opacity:0},{transform:'scale(1.025)',opacity:1,offset:.76},{transform:'scale(1)',opacity:1}],{duration:450})};
 const el=modal.querySelector('.cook-journey');const anim=playMotion(el,[{transform:'scale(1)',opacity:1},{transform:'scale(.96)',opacity:.62}],{duration:150,fill:'forwards'});if(anim)anim.finished.then(finish,finish);else finish()
}


function authDialog(){
 const mode=overlay.mode||'signin',signup=mode==='signup',verify=mode==='verify',offline=!SUPABASE_URL||location.protocol==='file:';
 return dialogFrame(verify?'查收验证邮件':signup?'注册云享谱':'欢迎回来','',`<div class="auth-intro"><span class="auth-brand">${asset('brand/cloud-0')?`<img src="${asset('brand/cloud-0')}" alt="">`:brand()}</span><h2>${verify?'再一步，就可以开始。':signup?'开启你的云端厨房':'登录云享谱账号'}</h2><p>${verify?'若邮箱可用于注册，请打开收到的验证邮件，完成验证后返回登录。': '登录后，在不同设备上查看配方与制作记录。'}</p></div>${offline?`<div class="auth-offline"><p>独立文件中的配方仅保存在本机，不会同步到账号。</p><a class="btn dark wide" href="${NEXT_SITE_URL}" target="_blank" rel="noopener">打开在线版 ${I('upRight',18)}</a></div>`:verify?`<div class="auth-form">${btn('返回登录','auth-mode','arrow','dark wide','data-mode="signin"')}</div>`:`<div class="auth-segment"><button data-action="auth-mode" data-mode="signin" aria-pressed="${!signup}">登录</button><button data-action="auth-mode" data-mode="signup" aria-pressed="${signup}">注册</button></div><form id="authForm" class="auth-form" autocomplete="on"><label class="form-field"><span>邮箱</span><input id="authEmail" type="email" name="email" autocomplete="email" placeholder="your@email.com" required maxlength="254"></label>${signup?`<label class="form-field"><span>昵称（可选）</span><input name="name" maxlength="30" autocomplete="nickname" placeholder="你的称呼"></label>`:''}<label class="form-field"><span>密码</span><span class="password-field"><input id="authPassword" name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" required minlength="${signup?8:1}" placeholder="${signup?'至少 8 位':'输入密码'}"><button type="button" class="password-toggle" data-action="toggle-password" aria-label="显示密码" aria-pressed="false">${I('eye',21)}</button></span></label><label class="remember-session"><input type="checkbox" id="rememberSession" name="remember" ${sessionPersistence()?'checked':''}><span>自动登录</span><small>保持当前设备登录状态</small></label><div class="auth-error" id="authError" role="status">${esc(authProblem)}</div><button class="btn dark wide" type="submit" data-action="auth-submit">${signup?'注册账号':'登录'} ${I('chevron',18)}</button><p class="footnote">${signup?'注册后按邮件提示验证邮箱；已有旧版账号可以直接登录。':'没有账号？切换上方注册。密码只发送给 Supabase 认证服务。'}</p></form>`}`,'','sheet')
}
function accountDialog(){
 if(!activeUser)return authDialog();
 return dialogFrame('账号中心','云端空间',`<div class="account-dialog-profile"><span class="avatar">${avatarHTML()}</span><div><h2>${esc(userName())}</h2><p>${esc(activeUser.email||'已登录')}</p></div></div>${accountSyncCard()}${settingRow('edit','编辑资料','更换昵称和头像','edit-profile')}${settingRow('download','导出备份','保存此账号当前数据','backup')}${settingRow('logout','退出登录','保留未同步的本机缓存','auth-logout')}`)
}
function profileDialog(){
 const choices=[['yunzai','云仔'],['hero','读谱'],['explore','灵感'],['launch','探索'],['initial','姓名']];
 return dialogFrame('编辑个人资料',activeUser?'资料保存在独立账号空间':'本机访客资料',`<div class="avatar-editor"><span class="avatar profile-preview">${avatarSrc()?`<img src="${esc(avatarSrc())}" alt="">`:avatarHTML()}</span><label class="text-link avatar-upload-label">${I('camera',18)} 上传照片<input id="profileAvatarUpload" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><div class="avatar-choices">${choices.map(([value,label])=>{const key=({yunzai:'brand/atelier',hero:'brand/cloud-1',explore:'brand/cloud-2',launch:'brand/cloud-4'})[value];return `<button class="avatar-choice ${profileAvatarDraft===value?'chosen':''}" data-action="avatar-choice" data-avatar="${value}" aria-label="${label}" aria-pressed="${profileAvatarDraft===value}">${key&&asset(key)?`<img src="${asset(key)}" alt="">`:I('user',23)}</button>`}).join('')}</div></div><label class="form-field"><span>昵称</span><input id="profileName" value="${esc(state.profile.name)}" maxlength="30" placeholder="你希望被怎样称呼"></label>`,btn('保存资料','save-profile','check','dark wide'))
}
function updateAvatarDraft(value){
 profileAvatarDraft=validAvatar(value);const src=profileAvatarDraft.startsWith('data:')?profileAvatarDraft:asset(({yunzai:'brand/atelier',hero:'brand/cloud-1',explore:'brand/cloud-2',launch:'brand/cloud-4'})[profileAvatarDraft]||'');const prev=modal.querySelector('.profile-preview');if(prev)prev.innerHTML=src?`<img src="${esc(src)}" alt="">`:I('user',32);
 for(const b of modal.querySelectorAll('.avatar-choice')){const set=b.dataset.avatar===profileAvatarDraft;b.classList.toggle('chosen',set);b.setAttribute('aria-pressed',String(set))}
}
async function uploadProfileAvatar(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024){toast('请选择 12 MB 以内的 JPG、PNG 或 WebP','warn');return}
 try{const img=await createImageBitmap(file);const c=document.createElement('canvas');c.width=c.height=192;const g=c.getContext('2d'),size=Math.min(img.width,img.height);g.drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,192,192);img.close();const url=c.toDataURL('image/webp',.86);if(validAvatar(url)!==url)throw Error('image too large');if(overlay?.type==='profile')updateAvatarDraft(url)}catch{toast('头像读取失败，请换一张照片','warn')}
}
function authMessage(error){const msg=String(error?.message||'');if(/invalid login|invalid credentials/i.test(msg))return '邮箱或密码不正确，请检查后重试';if(/email not confirmed/i.test(msg))return '邮箱尚未验证，请查收验证邮件';if(/rate limit|too many/i.test(msg))return '请求过于频繁，请稍后再试';if(/password/i.test(msg))return '密码不符合要求，请使用至少 8 位密码';return '账号服务暂时无法完成请求，请检查网络后重试'}
async function submitAuth(){
 if(authBusy||overlay?.type!=='auth')return;
 const form=$('#authForm');if(!form?.reportValidity())return;
 const fd=new FormData(form),email=String(fd.get('email')||'').trim(),password=String(fd.get('password')||''),mode=overlay.mode||'signin',name=String(fd.get('name')||'').trim(),current=overlay;
 const button=form.querySelector('[data-action=auth-submit]'),error=$('#authError');authBusy=true;if(button)button.disabled=true;if(error)error.textContent='正在连接…';
 try{
  const client=await ensureCloud();if(!client)throw Error('network');
  if(overlay!==current)return;
  chooseSessionPersistence(!!$('#rememberSession')?.checked);
  const res=mode==='signup'?await client.auth.signUp({email,password,options:{emailRedirectTo:NEXT_SITE_URL,data:{display_name:name}}}):await client.auth.signInWithPassword({email,password});
  if(res.error)throw res.error;
  if(res.data.session){await adoptSession(res.data.session);if(overlay===current)closeOverlay(false);page='me';renderMain();toast('登录成功')}
  else if(mode==='signup'){makeOverlay('auth',{mode:'verify'})}
 }catch(e){if(overlay===current&&error)error.textContent=authMessage(e)}
 finally{authBusy=false;if(button)button.disabled=false}
}
async function requestLogout(){
 if(!activeUser||!cloudClient)return;
 const perform=async()=>{closeOverlay(false);try{await cloudSync?.flush();const {error}=await cloudClient.auth.signOut({scope:'local'});if(error)throw error;await adoptSession(null);page='me';renderMain();toast('已退出登录')}catch{toast('退出登录失败，请联网后重试','warn')}};
 if(cloudSync?.record?.dirty)confirmAction('退出账号？','还有未同步的修改，将保留在此账号本机缓存中，下次登录再同步。',perform,'退出登录');else await perform()
}
function otherDialog(){switch(overlay.type){
 case 'profile':return profileDialog();
 case 'auth':return authDialog();
 case 'account':return accountDialog();
 case 'milestone-all':return milestoneListDialog();
 case 'about':return dialogFrame('关于云享谱','你的专属食谱工作台',`<div class="about-card">${scene('kitchen')}<h2>云享谱</h2><p>记录配方，算清每一餐的成本。</p></div><div class="detail-info"><div><span>数据</span><strong>访客本机 · 云账号独立隔离</strong></div><div><span>原材料参考价</span><strong>${activePriceCount()} 种参考材料</strong></div><div><span>精选配方</span><strong>${sharedRecipes.length} 份</strong></div><div><span>网络</span><strong>${location.protocol==='file:'?'本机预览':navigator.onLine?'已联网':'离线'}</strong></div></div>`);
 case 'install':return dialogFrame('添加到主屏幕','像 App 一样使用云享谱',`<div class="choice-row static">${toolArt('cloud')}<span><strong>浏览器安装</strong><small>在 Chrome 或 Edge 菜单中选择“安装应用”。</small></span></div><div class="choice-row static"><img class="install-mark" src="${brandIcon}" alt=""><span><strong>iPhone / iPad</strong><small>在 Safari 的分享菜单中选择“添加到主屏幕”。</small></span></div><p class="footnote">安装后可从桌面打开云享谱。配方可以通过账号同步或导出备份。</p>`,installPrompt?btn('安装应用','do-install','download','dark wide'):'');
 case 'backup-import':return dialogFrame('导入数据','确认合并到当前工作区',`<div class="import-hero">${toolArt('file')}<h3>已识别 ${overlay.backup.recipes.length} 份配方</h3><p>另包含 ${overlay.backup.prices.length} 条价格记录。</p></div>${overlay.backup.prices.length?`<label class="check-label"><input id="includePrices" type="checkbox"><span>同时合并价格库（更新同名材料）</span></label>`:''}<p class="footnote">重复配方会按内容合并；收藏、采购和制作里程碑随备份恢复。勾选后才更新同名价格。</p>`,btn('确认导入','confirm-import','download','dark wide'));
 case 'confirm':return dialogFrame(overlay.title,'请确认',`<div class="confirm-body"><span class="empty-icon pink">${I(overlay.danger?'trash':'info',28)}</span><p>${esc(overlay.message)}</p></div>`,`${btn('取消','close','', 'secondary')}${btn(overlay.label||'确认','confirm-action','check',overlay.danger?'danger-solid':'dark')}`);
 default:return dialogFrame('云享谱','','<p>暂无内容</p>')
 }}
function renderOverlay(force=false){
 unbindClock?.()
 if(!overlay){app.inert=false;modal.innerHTML='';document.body.classList.remove('modal-open');return}
 document.body.classList.add('modal-open');const changed=force||overlay.type!==renderedOverlay;const previous=changed?null:numberSnapshot(modal),scroll=changed?0:modal.querySelector('.dialog-scroll')?.scrollTop||0;
 const old=modal.querySelector('.overlay-backdrop'),oldDialog=modal.querySelector('.dialog');stopReveal(modal);
 const html=({create:createDialog,textImport:textImportDialog,editor:editorDialog,detail:detailDialog,priceDetail:priceDetailDialog,priceForm:priceFormDialog,globalSearch:globalSearchDialog,shopping:shoppingDialog,history:historyDialog,cook:cookDialog,milestone:milestoneDialog,pack:packDialog}[overlay.type]||otherDialog)();
 // Keep the actual backdrop and dialog on updates, avoiding backdrop flicker.
 if(overlay.type!=='milestone'&&old?.matches?.('.overlay-backdrop')&&oldDialog?.matches?.('.dialog')&&document.createElement){
  const template=document.createElement('template');template.innerHTML=html;const incoming=template.content.querySelector('.dialog');cancelMotion(old);cancelMotion(oldDialog);old.style.pointerEvents='';old.className=incoming.parentElement.className
  for(const attr of ['aria-label','aria-labelledby']){if(incoming.hasAttribute(attr))oldDialog.setAttribute(attr,incoming.getAttribute(attr));else oldDialog.removeAttribute(attr)}
  oldDialog.style.transformOrigin='';oldDialog.className=incoming.className;if(!changed&&overlay.type==='detail'){const lastAction=document.activeElement?.dataset?.action;for(const sel of ['.scaling-card','.ingredient-list','.cost-panel','.footer-cost','.save-button']){const target=oldDialog.querySelector(sel),next=incoming.querySelector(sel);if(target&&next)target.innerHTML=next.innerHTML}
   if(lastAction==='factor-plus'||lastAction==='factor-minus')oldDialog.querySelector('[data-action="'+lastAction+'"]')?.focus({preventScroll:true})
  }else oldDialog.innerHTML=incoming.innerHTML;
 }else modal.innerHTML=html;
 const surface=modal.querySelector('.overlay-backdrop')
 if(surface?.append&&document.createElement){
  const mist=surface.querySelector('.detail-mist')
  if(overlay.type!=='detail')mist?.remove()
  else if(!mist){
   const layer=document.createElement('div')
   layer.className='detail-mist';layer.setAttribute('aria-hidden','true')
   surface.prepend(layer)
  }
 }
 if(overlay.type==='cook')yxStoreCook();const el=modal.querySelector('.dialog-scroll');if(el)el.scrollTop=scroll;renderedOverlay=overlay.type;
 if(overlay.type==='cook')bindClock()

 if(overlay.type==='milestone'){const card=modal.querySelector('.award-card');card?.addEventListener?.('pointermove',e=>{if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;const b=card.getBoundingClientRect();if(!b.width||!b.height)return;card.style.setProperty('--award-light-x',Math.max(0,Math.min(100,(e.clientX-b.left)/b.width*100))+'%');card.style.setProperty('--award-light-y',Math.max(0,Math.min(100,(e.clientY-b.top)/b.height*100))+'%')},{passive:true})}
 prepareImages(modal);if(overlay.type==='detail')mintDock();if(overlay.type==='pack'){const current=overlay;if(current.sealed||!packDeck().length)bindPackTear(modal,handoff=>{if(overlay===current)actions['pack-tear'](handoff);else handoff?.dispose?.()});else{bindPackInteractions(modal,current.returnCard);if(current.reveal){const handoff=current.packHandoff;delete current.packHandoff;playPackReveal(modal,()=>{if(overlay===current)current.reveal=false},handoff)}}}animateNumbers(modal,previous,numberFormats,changed&&overlay.type==='detail'&&!aqOrigin);
 if(changed&&overlay.type==='globalSearch'){if(!overlay.q)searchTransition(false);playMotion(modal.querySelector('#globalResults'),[{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:175})}
 else if(changed&&!(overlay.type==='detail'&&aqOrigin)&&!overlay.reveal){
  const dialog=modal.querySelector('.dialog')
  if(dialog?.matches?.('.sheet'))playMotion(dialog,[{transform:'translate3d(0,34px,0)',opacity:.32},{transform:'none',opacity:1}],{duration:255})
  else playMotion(dialog,[{opacity:.68},{opacity:1}],{duration:190})
  revealIn(modal,el?.matches?.('.dialog-scroll')?el:null)
 }
}

function closeCurrentOverlay(){if(overlay?.returnTo){const {type,...params}=overlay.returnTo;makeOverlay(type,params);return}if(overlay?.type==='textImport'&&overlay.viaCreate&&!$('#pasteInput')?.value&&!ocrTask){makeOverlay('create');return}if(overlay?.type==='milestone'&&overlay.review){actions['milestone-back']();return}if(overlay?.fromSearch!=null){makeOverlay('globalSearch',{q:overlay.fromSearch,offset:overlay.searchTop});$('#globalQuery')?.focus?.({preventScroll:true});return}if(overlay?.type==='detail'&&overlay.fromPack){makeOverlay('pack',{returnCard:overlay.id});return}closeOverlay()}
// The cover and all recipe controls live in one moving, clipped surface.
// Its initial window is the exact part of the cover visible in the tapped tile.
// The list stays underneath, fully painted and at the same scroll position.
let aqOrigin=null,aqFlight=null
function aqFinishFlight(){aqFlight?.finish()}
function aqBounds(el){
 if(!el?.isConnected||!el.getBoundingClientRect)return null
 const b=el.getBoundingClientRect()
 return b.width&&b.height&&b.bottom>0&&b.top<innerHeight&&b.right>0&&b.left<innerWidth?b:null
}
function aqMorph(origin,reverse=false,after){
 const sheet=modal.querySelector('.overlay-backdrop'),panel=sheet?.querySelector?.('.dialog')
 const dest=panel?.querySelector?.('.detail-cover')
 const a=aqBounds(origin),b=aqBounds(dest),p=aqBounds(panel)
 if(!a||!b||!p||!panel.animate||!motionAllowed()||!document.createElement)return false
 const source=origin.querySelector('img'),target=dest.querySelector('img')
 if(!source?.naturalWidth&&!origin.querySelector('.name-cover'))return false
 const title=panel.querySelector('.detail-hero-title')?.getBoundingClientRect()
 const visible=title?Math.min(b.height,title.top-b.top):b.height
 if(visible<16)return false
 const scale=Math.max(.62,a.width/b.width,a.height/visible)
 const w=a.width/scale,h=a.height/scale
 const left=b.left-p.left+(b.width-w)*.5,top=b.top-p.top+Math.min(visible-h,(b.height-h)*.53)
 const x=a.left-p.left-left*scale,y=a.top-p.top-top*scale
 const shape=origin.closest('.daily-window')||origin
 const edge=parseFloat(getComputedStyle(shape).borderTopLeftRadius)||Math.min(a.width*.14,16)
 const finalRadius=parseFloat(getComputedStyle(panel).borderTopLeftRadius)||0
 const inset=[top,p.width-left-w,p.height-top-h,left].map(v=>Math.max(0,v).toFixed(2)+'px').join(' ')
 const first={transform:`translate3d(${x}px,${y}px,0) scale(${scale})`,clipPath:`inset(${inset} round ${edge/scale}px)`}
 const last={transform:'translate3d(0,0,0) scale(1)',clipPath:`inset(0px 0px 0px 0px round ${finalRadius}px)`}
 const options={duration:reverse?358:398,easing:reverse?'cubic-bezier(.28,.04,.18,1)':'cubic-bezier(.22,.72,.18,1)',fill:'both'}
 let bitmap=null,finished=false,returnHome=reverse?after:null
 const animations=[]
 function finish(){
  if(finished)return
  finished=true
  if(aqFlight?.finish===finish)aqFlight=null
  for(const anim of animations)anim.cancel()
  panel.classList.remove('pearl-moving')
  if(bitmap){
   if(target.complete||returnHome)bitmap.remove()
   else for(const event of ['load','error'])target.addEventListener(event,()=>bitmap.remove(),{once:true})
  }
  if(!reverse)after?.()
  returnHome?.()
 }
 try{
  // WebKit can defer a second decode. Paint a temporary copy inside the real
  // cover, before starting the transition, and keep it until the image is ready.
  if(!reverse&&target&&source?.naturalWidth&&(!target.complete||dest.classList.contains('image-pending'))){
   const ratio=Math.min(1,Math.max(a.width,b.width)*Math.min(2,globalThis.devicePixelRatio||1)/source.naturalWidth,2048/Math.max(source.naturalHeight,source.naturalWidth))
   bitmap=document.createElement('canvas')
   bitmap.width=Math.max(1,Math.round(source.naturalWidth*ratio))
   bitmap.height=Math.max(1,Math.round(source.naturalHeight*ratio))
   const ctx=bitmap.getContext('2d')
   if(ctx){
    ctx.drawImage(source,0,0,bitmap.width,bitmap.height)
    bitmap.className='pearl-bitmap';bitmap.setAttribute('aria-hidden','true')
    dest.classList.remove('image-pending')
    target.after(bitmap)
   }
  }
  panel.classList.add('pearl-moving')
  const play=(node,frames,params=options)=>{
   const sequence=reverse?frames.slice().reverse().map(k=>k.offset==null?k:{...k,offset:1-k.offset}):frames
   const effect=node.animate(sequence,params)
   animations.push(effect)
   return effect
  }
  const flight=play(panel,[first,last])
  // Composite one constant-radius blur under the moving panel. Fading this layer
  // keeps the underlying list sharp at the two endpoints, including on Safari.
  const mist=sheet.querySelector('.detail-mist')
  if(mist)play(mist,[{opacity:0},{opacity:1}],{...options,easing:'cubic-bezier(.35,0,.35,1)'})
  // Interpolate the bitmap's true aspect-fit rectangle, independently of the
  // crop and title. A wide banner and a square thumbnail now land on the same pixels.
  if(source?.naturalWidth&&target){
   const iw=source.naturalWidth,ih=source.naturalHeight
   const start=Math.max(w/iw,h/ih),end=Math.max(b.width/iw,b.height/ih)
   const pos=getComputedStyle(source).objectPosition.split(' ')
   const anchor=v=>v?.endsWith('%')?parseFloat(v)/100:.5
   const sx=(b.width-w)/2+(w-iw*start)*anchor(pos[0]),sy=top-b.top+p.top+(h-ih*start)*anchor(pos[1])
   const ex=(b.width-iw*end)*.5,ey=(b.height-ih*end)*.53
   const pose=(x,y,z)=>({width:iw*end+'px',height:ih*end+'px',maxWidth:'none',maxHeight:'none',transformOrigin:'0 0',transform:`translate3d(${x}px,${y}px,0) scale(${z})`})
   for(const pic of [target,bitmap].filter(Boolean))play(pic,[pose(sx,sy,start/end),pose(ex,ey,1)])
  }
  if(origin.closest('.daily-window')||!target){
   play(panel,[{opacity:0},{opacity:1,offset:.24},{opacity:1}])
  }
  // Let the cover occupy the opening crop before introducing side controls.
  const heading=panel.querySelector('.detail-hero-title')
  if(heading)play(heading,[{opacity:0},{opacity:0,offset:.19},{opacity:1}])
  const header=panel.querySelector('.dialog-top')
  if(header)play(header,[{opacity:0},{opacity:0,offset:.48},{opacity:1}])
  aqFlight={finish,back:reverse?null:fn=>{
    returnHome=fn
    for(const anim of animations)anim.reverse()
  }}
  flight.finished.then(finish,finish)
 }catch{finish()}
 return true
}
function aqReturnHome(mark,top){
 if(page!=='home'||!document.createElement)return
 const board=app.querySelector('.mint-dashboard')
 if(!board?.isConnected)return
 const recent=state.recent.map(findRecipe).filter(Boolean).slice(0,4)
 const archive=board.querySelector('.mint-file'),old=app.querySelector('.yx-history')
 const next=document.createElement('template')
 next.innerHTML=mintArchive(recent)+homeRecent(recent)
 const line=next.content.querySelector('.mint-line'),stats=next.content.querySelector('.mint-numbers')
 if(line)archive?.querySelector('.mint-line')?.replaceWith(line)
 if(stats)archive?.querySelector('.mint-numbers')?.replaceWith(stats)
 const list=next.content.querySelector('.yx-history')
 if(!list)return
 if(old&&old.firstElementChild?.dataset.id!==recent[0]?.id&&!old.contains(mark?.button||null)){
  // Reuse the existing decoded thumbnails, even when their order changes.
  const known=new Map([...old.children].map(e=>[e.dataset.id,e]))
  for(const el of [...list.children])if(known.has(el.dataset.id))el.replaceWith(known.get(el.dataset.id))
  old.replaceChildren(...list.children)
 }else if(!old)board.after(list.closest('section'))
 if(mark&&Number.isFinite(top)&&mark.button.isConnected){
  const shift=mark.button.getBoundingClientRect().top-top
  if(Math.abs(shift)>1&&window.scrollY>0)window.scrollBy({top:shift,behavior:'instant'})
 }
}

function yxOpenFromCard(button,fromPack=false){
 const rid=button.dataset.id
 const cover=button.querySelector?.('.story-photo[data-current]')||button.querySelector?.('.recipe-cover,.pack-card-image')
 aqFinishFlight()
 if(!cover||overlay&&!fromPack||!findRecipe(rid)||!motionAllowed())return openDetail(rid,fromPack)
 let origin=cover
 // The card rail is removed when the detail replaces a pack, so keep only its visible image.
 if(fromPack){
  const rect=aqBounds(cover),pic=cover.querySelector('img')
  if(rect&&pic?.naturalWidth){
   origin=document.createElement('span');origin.setAttribute('aria-hidden','true')
   Object.assign(origin.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',overflow:'hidden',pointerEvents:'none',opacity:'0'})
   origin.append(pic.cloneNode(false));document.body.append(origin)
  }
 }
 aqOrigin={cover:origin,button,rid,fromPack,page,anchorTop:button.getBoundingClientRect?.().top,parent:button.parentElement?.className}
 openDetail(rid,fromPack)
 if(!aqMorph(origin,false,()=>{if(fromPack&&origin!==cover)origin.remove()})){
   if(origin!==cover)origin.remove()
   playMotion(modal.querySelector('.dialog'),[{opacity:.25,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:220})
 }
}
function aqRestoreTile(mark,top){
 if(!mark||mark.fromPack||overlay||page!==mark.page)return
 const matches=[...app.querySelectorAll('[data-action="detail"]')].filter(b=>b.dataset.id===mark.rid)
 const back=matches.find(b=>b.className===mark.button.className&&b.parentElement?.className===mark.parent)||matches.find(b=>b.className===mark.button.className)
 if(!back)return
 const dy=back.getBoundingClientRect().top-top
 if(Math.abs(dy)>1)window.scrollBy({top:dy,behavior:'instant'})
 back.focus({preventScroll:true})
}
function openDetail(rid,fromPack=false){const fromSearch=overlay?.type==='globalSearch'?overlay.q:null;const r=findRecipe(rid);if(!r){toast('找不到此配方','warn');return}yxRemember(rid);const saved=yxLoad();makeOverlay('detail',{id:rid,factor:saved?.id===rid?saved.factor:1,fromPack,fromSearch,searchTop:fromSearch!=null?modal.querySelector('.dialog-scroll')?.scrollTop:0})}
async function saveDraft(){if(!draft?.name.trim()){toast('请填写配方名称','warn');modal.querySelector('[data-draft="name"]')?.focus();return}const normalized=normalizeRecipe({...draft,updatedAt:new Date().toISOString()},{id:draft.id});if(!normalized)return;if(sharedEditor){if(await writeShared(normalized)){clearTimeout(draftTimer);draft=null;sharedEditor=false;page='discover';renderMain();makeOverlay('detail',{id:normalized.id,factor:1});toast('共享配方已发布')}return}const prior=clone(state),idx=state.recipes.findIndex(x=>x.id===normalized.id);if(idx>=0)state.recipes[idx]=normalized;else state.recipes.unshift(normalized);if(state.draft?.id===normalized.id)state.draft=null;state.recent=[normalized.id,...state.recent.filter(x=>x!==normalized.id)].slice(0,20);if(!persist()){state=prior;return}yxRemember(normalized.id);clearTimeout(draftTimer);draft=null;page='recipes';recipeTab='all';filter.recipes='全部';query.recipes='';renderMain();makeOverlay('detail',{id:normalized.id,factor:1});toast('配方已保存')}
function download(filename,data,type='application/json'){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copyText(s){try{await navigator.clipboard.writeText(s);return true}catch{let ta=document.createElement('textarea');ta.value=s;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();let ok=document.execCommand('copy');ta.remove();return ok}}
function confirmAction(title,message,callback,label='确认',danger=false){makeOverlay('confirm',{title,message,callback,label,danger})}
function priceFormValue(){let f=$('#priceForm');if(!f)return null;let d=Object.fromEntries(new FormData(f)),total=qty(d.total),amount=qty(d.quantity);return {d,total,amount,unitPrice:total!==null&&amount>0?total/amount:null}}
function savePrice(){let f=$('#priceForm');if(!f?.reportValidity())return;let {d,unitPrice}=priceFormValue();if(unitPrice===null||!d.name.trim()){toast('请填写有效的材料名称和采购规格','warn');return}let original=priceEditIndex>=0?state.prices[priceEditIndex]:null;const duplicate=state.prices.findIndex(p=>norm(p.name)===norm(d.name));if(duplicate>=0&&duplicate!==priceEditIndex){toast('已有同名材料，请在原记录中编辑','warn');return}let unit=unitName(d.unit),kind=['克(g)','千克(kg)','毫升(ml)','升(L)'].includes(unit)?'weight':'piece';const p=normalizePrice({name:d.name,group:d.group,unit,unitPrice,kind,yuanPerKg:unit==='克(g)'?unitPrice*1000:unit==='千克(kg)'?unitPrice:(original?.unit===unit&&original.yuanPerKg!=null&&original.unitPrice>0?original.yuanPerKg*unitPrice/original.unitPrice:null),spec:d.spec||d.quantity+' '+unit,source:d.source||'自定义采购价格',updatedAt:new Date().toISOString().slice(0,10),origin:original?.origin||''});let old=clone(state);if(priceEditIndex>=0)state.prices[priceEditIndex]=p;else state.prices.push(p);state.priceHistory.unshift({name:p.name,before:original?.unitPrice??null,after:p.unitPrice,unit,purchase:unit,at:new Date().toISOString()});if(!persist()){state=old;return}page='prices';filter.prices='全部';query.prices='';renderMain();makeOverlay('priceDetail',{index:state.prices.indexOf(p)});toast('价格已更新，相关配方自动重算')}
async function coverUpload(file){if(!file)return;if(file.size>20*1024*1024){toast('请选择 20 MB 以内的图片','warn');return}try{const url=URL.createObjectURL(file);let im=new Image();im.src=url;await im.decode();let scale=Math.min(1,900/Math.max(im.width,im.height)),canvas=document.createElement('canvas');canvas.width=Math.round(im.width*scale);canvas.height=Math.round(im.height*scale);canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);draft.cover=canvas.toDataURL('image/webp',.8);URL.revokeObjectURL(url);renderOverlay();updateDraftCost();toast('已添加封面')}catch{toast('无法读取这张图片，请尝试 JPEG 或 PNG','warn')}}
const actions={
 'yx-chapter':yxChapter,
 'yx-next':()=>yxChangeSlide(yxHeroIndex+1),'yx-prev':()=>yxChangeSlide(yxHeroIndex-1),'yx-slide':e=>yxChangeSlide(Number(e.dataset.index)),
 'yx-filter':e=>{yxFilter=e.dataset.kind;filter.discover='全部';renderMain()},
 'yx-reset':e=>{yxFilter='全部';filter[e.dataset.key]='全部';query[e.dataset.key]='';renderMain()},
 'yx-sample':()=>{const a=$('#pasteInput');if(a.value.trim()){toast('请先清空原文，再填入示例','warn');return}a.value=yxSample;a.setSelectionRange?.(0,0);a.scrollTop=0;syncImport(true)},'yx-recent':()=>{recipeTab='recent';query.recipes='';filter.recipes='全部';openPage('recipes')},'yx-resume':yxContinue,'yx-forget':()=>confirmAction('放弃这次制作进度？','只移除已完成的步骤和计时，配方会保留。',()=>{yxForget();closeOverlay();renderMain()},'放弃进度',true),
 'pack-open':()=>makeOverlay('pack'),
 'pack-tear':handoff=>{if(overlay?.type!=='pack'||overlay.reveal||(!overlay.sealed&&packDeck().length)){handoff?.dispose?.();return}const cards=drawRecipePack(yxPackCandidates(),5,packDeckIds);if(!cards.length){handoff?.dispose?.();toast('暂时没有可抽取的食谱','warn');return}packDeckIds=cards.map(r=>r.id);packRound++;if(handoff?.engine){overlay={type:'pack',reveal:true,packHandoff:handoff};renderOverlay(false)}else{overlay={type:'pack',reveal:true};renderOverlay(false)};const cta=app.querySelector('.yx-pack-hit b');if(cta)cta.innerHTML='查看卡片 '+I('chevron',16);const words=app.querySelector('.yx-pack-hit small');if(words)words.textContent='看看刚才抽到的食谱'},
 'pack-again':()=>{if(overlay?.type==='pack'&&!overlay.reveal&&!overlay.sealed&&packDeck().length)makeOverlay('pack',{sealed:true})},
 'pack-detail':e=>{if(overlay?.type==='pack'&&!overlay.reveal&&!overlay.sealed)yxOpenFromCard(e,true)},
 navigate:e=>openPage(e.dataset.page),
 'go-home':()=>openPage('home'),'go-recipes':()=>{recipeTab='all';filter.recipes='全部';query.recipes='';openPage('recipes')},'go-prices':()=>openPage('prices'),'go-discover':()=>{yxFilter='全部';filter.discover='全部';query.discover='';openPage('discover')},
 'go-favorites':()=>{recipeTab='favorites';filter.recipes='全部';query.recipes='';openPage('recipes')},
 create:()=>makeOverlay('create'),
 'manual-create':()=>openEditor(),
 'discard-draft':discardDraft,
 'resume-draft':()=>openEditor(null,true),
 'open-text-import':()=>makeOverlay('textImport',{viaCreate:overlay?.type==='create'}),
 'aq-paste':pasteRecipe,
 'aq-clear':()=>{const a=$('#pasteInput');overlay.cleared=a.value;a.value='';syncImport(true);a.focus?.()},
 'aq-undo':()=>{const a=$('#pasteInput');a.value=overlay.cleared||'';delete overlay.cleared;syncImport(true)},
 'aq-own':()=>{ownPrices=!ownPrices;syncPrices();modal?.ownerDocument?.querySelector('[data-action="aq-own"]')?.focus({preventScroll:true})},
 'aq-all':()=>{query.prices='';filter.prices='全部';ownPrices=false;syncPrices(true)},
 'ocr-pick':()=>{if(!ocrTask)$('#ocrImage')?.click()},
 'ocr-cancel':()=>cancelOCR(),
 'parse-text':()=>{if(ocrTask)return;const text=$('#pasteInput')?.value||'';if(!text.trim()){toast('请先粘贴食谱内容','warn');return}sharedEditor=false;const {unrecognized,...recipe}=parseRecipeText(text);draft={...recipe,review:unrecognized};makeOverlay('editor',{importUnrecognized:unrecognized});toast('已识别 '+draft.ingredients.filter(i=>i.name).length+' 项食材'+(groupIngredients(draft.ingredients).length>1?'（'+groupIngredients(draft.ingredients).length+' 组）':'')+'、'+draft.steps.length+' 条步骤'+(unrecognized.length?' · '+unrecognized.length+' 行待核对':''))},
 detail:e=>yxOpenFromCard(e),
 close:()=>closeCurrentOverlay(),
 favorite:e=>{let rid=e.dataset.id;if(favored(rid)){state.favorites=state.favorites.filter(x=>x!==rid);toast('已取消收藏')}else{state.favorites.unshift(rid);toast('已收藏配方')}persist(false);const selected=favored(rid);if(!overlay&&(page==='home'||page==='me'||(page==='recipes'&&recipeTab==='favorites')))renderMain();
 for(const b of document.querySelectorAll?.('[data-action="favorite"]')||[]){if(b.dataset.id!==rid)continue;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',selected?'取消收藏':'收藏配方');if(b.classList.contains?.('mint-save'))b.innerHTML=I(selected?'check':'plus',14)+(selected?'已收藏':'收藏');spring(b.querySelector('svg')||b)}},
 filter:e=>{filter[e.dataset.key]=e.dataset.value;if(e.dataset.key==='prices')syncPrices();else renderMain()},
 'recipe-tab':e=>{recipeTab=e.dataset.tab;filter.recipes='全部';renderMain()},
 'toggle-layout':()=>{listMode=listMode==='grid'?'list':'grid';renderMain()},
 'sort-recipes':e=>{if(!['recent','name','cost'].includes(e.dataset.sortValue))return;recipeSort=e.dataset.sortValue;renderMain()},
 'shared-create':()=>{if(mayManageShared())openEditor(null,false,true);else toast('仅管理员可添加共享配方','warn')},
 'shared-edit':e=>{const r=sharedRecipes.find(x=>x.id===e.dataset.id);if(r&&mayManageShared())openEditor(r,false,true);else toast('仅管理员可编辑共享配方','warn')},
 'shared-delete':e=>{const r=sharedRecipes.find(x=>x.id===e.dataset.id);if(!mayManageShared()||!r)return;confirmAction('删除共享配方？','「'+r.name+'」将从所有用户的共享库移除；个人厨房中的副本不受影响。',async()=>{if(await writeShared(r,true)){closeOverlay(false);renderMain();toast('共享配方已删除')}},'删除',true)},
 'clear-search':e=>{query[e.dataset.key||page]='';if(page==='prices')syncPrices(true);else renderMain(true)},
 'global-search':()=>{makeOverlay('globalSearch',{q:''});$('#globalQuery')?.focus({preventScroll:true})},
 'yx-hint':e=>syncSearch(e.dataset.term,true),
 'clear-global':()=>syncSearch('',true),
  'add-ingredient':addDraftIngredient,
  'add-ingredient-group':addDraftGroup,
  'remove-ingredient':removeDraftIngredient,
  'remove-ingredient-group':removeDraftGroup,
 'remove-cover':()=>{draft.cover='';renderOverlay();updateDraftCost()},
 'save-recipe':saveDraft,
 'edit-recipe':e=>openEditor(findRecipe(e.dataset.id)),
 'copy-recipe':e=>{const r=findRecipe(e.dataset.id);if(!r)return;let n=clone(r);n.id=id();delete n.seed;state.recipes.unshift(n);if(persist()){renderMain();makeOverlay('detail',{id:n.id,factor:1});toast('已保存到我的配方')}else state.recipes.shift()},
 'delete-recipe':e=>{const r=findRecipe(e.dataset.id);if(!r||r.seed)return;confirmAction('删除配方？','将从当前工作区删除「'+r.name+'」及关联的收藏和制作计划，此操作无法撤销。',()=>{state.recipes=state.recipes.filter(x=>x.id!==r.id);state.favorites=state.favorites.filter(x=>x!==r.id);state.plans=state.plans.filter(x=>x.recipeId!==r.id);persist();closeOverlay(false);renderMain();toast('配方已删除')},'删除',true)},
 'factor-plus':()=>{overlay.factor=Math.min(20,(overlay.factor||1)+.5);renderOverlay()},
 'factor-minus':()=>{overlay.factor=Math.max(.5,(overlay.factor||1)-.5);renderOverlay()},
 'add-shopping':e=>{const r=findRecipe(e.dataset.id);if(!r)return;const items=r.ingredients.filter(x=>x.name),skipped=items.filter(x=>qty(x.amount)===null).length;if(skipped===items.length){toast('请先确认食材具体用量','warn');return}addToShopping(state,r,overlay?.factor||1);if(!persist())return;yxUpdateBar();toast(skipped?'已加入采购清单 · '+skipped+' 项用量未确定，暂未加入':'已加入采购清单',skipped?'warn':'ok')},
 'share-recipe':async e=>{const r=findRecipe(e.dataset.id),f=overlay?.factor||1,c=recipeCosts(r,state.prices,f),s=r.name+'\n'+c.groups.map(g=>(g.name==='食材'?'食材':g.name+'：')+'\n'+g.entries.map(({row:x})=>x.name+' '+formatIngredientAmount(x.amount,x.unit,f)).join('\n')).join('\n\n')+'\n制作步骤\n'+r.steps.map((x,i)=>(i+1)+'. '+x).join('\n');if(await copyText(s))toast('配方文本已复制');else download(r.name+'.txt',s,'text/plain')},
 'export-recipe':e=>{const r=findRecipe(e.dataset.id);download(r.name+'.json',JSON.stringify({app:'YunXiangPu Next',recipe:r},null,2));toast('已导出配方')},
 'price-detail':e=>makeOverlay('priceDetail',{index:Number(e.dataset.index),fromSearch:overlay?.type==='globalSearch'?overlay.q:null,searchTop:modal.querySelector('.dialog-scroll')?.scrollTop}),
 'new-price':()=>{priceEditIndex=-1;makeOverlay('priceForm')},
 'edit-price':e=>{priceEditIndex=Number(e.dataset.index);makeOverlay('priceForm')},
 'save-price':savePrice,
 'delete-price':e=>{let i=Number(e.dataset.index),p=state.prices[i];if(!p)return;confirmAction('删除价格记录？','删除「'+p.name+'」后关联配方可能缺少价格。',()=>{state.prices.splice(i,1);persist();closeOverlay(false);renderMain();toast('价格已删除')},'删除',true)},
 'price-history':()=>makeOverlay('history'),
 shopping:()=>makeOverlay('shopping'),
 'remove-shopping':e=>{state.shopping=state.shopping.filter(x=>x.id!==e.dataset.id);persist();renderOverlay()},
 'clear-shopping':()=>{state.shopping=state.shopping.filter(x=>!x.done);persist();renderOverlay();toast('已清除完成项')},
 'export-shopping':()=>{download('云享谱-采购清单.txt',state.shopping.map(x=>(x.done?'[已完成] ':'[待采购] ')+x.name+' '+displayQty(x.amount)+' '+x.unit).join('\n'),'text/plain');toast('已导出采购清单')},
 'edit-profile':()=>{profileAvatarDraft=validAvatar(state.profile.avatar);makeOverlay('profile')},
 'avatar-choice':e=>updateAvatarDraft(e.dataset.avatar),
 'save-profile':()=>{const old=clone(state.profile);state.profile={name:$('#profileName').value.trim().slice(0,30),avatar:profileAvatarDraft};if(!persist()){state.profile=old;return}closeOverlay(false);renderMain();toast('个人资料已保存')},
 'auth-open':()=>{authProblem='';makeOverlay('auth',{mode:'signin'});if(location.protocol!=='file:')void ensureCloud()},
 'auth-mode':e=>{if(authBusy)return;authProblem='';makeOverlay('auth',{mode:e.dataset.mode})},
 'auth-submit':submitAuth,
 'toggle-password':e=>{const input=$('#authPassword');if(!input)return;const show=input.type==='password';input.type=show?'text':'password';e.setAttribute('aria-pressed',String(show));e.setAttribute('aria-label',show?'隐藏密码':'显示密码');e.innerHTML=I(show?'eyeOff':'eye',21)},
 'auth-logout':requestLogout,
 'account-menu':()=>{if(activeUser)makeOverlay('account');else actions['auth-open']()},
 'sync-now':async()=>{if(!cloudSync||!activeUser)return;closeOverlay(false);await cloudSync.retry();renderMain();toast(accountPhase()==='synced'?'云端已同步':phaseText(),accountPhase()==='synced'?'ok':'warn')},
 'sync-remote':()=>confirmAction('使用云端版本？','此设备尚未同步的改动会被云端版本替代。建议先导出本机备份。',async()=>{closeOverlay(false);await cloudSync?.resolve('remote');renderMain()},'使用云端'),
 'sync-local':()=>confirmAction('保留本机版本？','当前设备版本将替换该账号的云端工作区；其他设备的未合并内容可能丢失。请先备份。',async()=>{closeOverlay(false);await cloudSync?.resolve('local');renderMain()},'以本机为准'),
 'migrate-guest':()=>{if(!activeUser)return;const guest=parseBackup(backupState(readState()));makeOverlay('backup-import',{backup:guest});},
 'milestone-all':()=>makeOverlay('milestone-all'),
 'milestone-back':()=>makeOverlay('milestone-all',{slot:overlay.slot,offset:overlay.offset}),
 'pearl-filter':selectSeal,
 'milestone-view':e=>{const record=state.milestones.find(m=>m.id===e.dataset.id);if(record)makeOverlay('milestone',{record,review:true,slot:overlay?.slot,offset:modal.querySelector('.dialog-scroll')?.scrollTop})},
 backup:()=>{download('云享谱-Next-备份-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(backupState(state),null,2));toast('备份已导出')},
 'import-json':()=>{$('#importFile').value='';$('#importFile').click()},
 'confirm-import':()=>{const b=overlay.backup,include=$('#includePrices')?.checked??false,prior=state,merged=mergeBackup(state,b,include);state=merged.state;if(!persist()){state=prior;return}closeOverlay(false);page='recipes';recipeTab='all';renderMain();toast('已导入 '+merged.imported+' 份配方')},
 install:()=>makeOverlay('install'),
 'do-install':async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;closeOverlay()}},
 about:()=>makeOverlay('about'),
 'confirm-action':()=>{const cb=overlay.callback;cb()},
 cook:e=>{const r=findRecipe(e.dataset.id);if(!canCook(r)){toast('请先补充食材或制作步骤','warn');return}const factor=overlay?.id===r.id?overlay.factor||1:1,prior=yxLoad();
 const begin=()=>{cookIndex=0;cookDone=new Set();cookCompleting=false;stopTimer();makeOverlay('cook',{id:r.id,factor})}
 if(prior?.id===r.id&&prior.factor===factor)return yxContinue()
 if(prior&&(prior.done.length||prior.sec||prior.end))return confirmAction('开始新的制作？','继续会替换上一次的制作进度。',()=>{yxForget();begin()},'开始新的制作')
 begin()},
 'cook-step':e=>{if(cookCompleting)return;const i=Number(e.dataset.index),r=findRecipe(overlay.id);if(!r||i<0||i>=cookCount(r))return;cookIndex=i;if(cookDone.has(i))cookDone.delete(i);else cookDone.add(i);syncCook();spring(modal.querySelector('[data-cook-index="'+i+'"] [data-action="cook-step"]'))},
 'cook-prev':()=>{cookIndex=Math.max(0,cookIndex-1);syncCook(true)},
 'cook-next':()=>{if(cookCompleting)return;const r=findRecipe(overlay.id);if(!r)return;const count=cookCount(r);if(cookDone.size===count){completeCook();return}cookDone.add(cookIndex);if(cookDone.size===count){if(!ingredientMode(r))completeCook();else syncCook();return}for(let i=1;i<=count;i++){const next=(cookIndex+i)%count;if(!cookDone.has(next)){cookIndex=next;break}}syncCook(true)},

 'timer-start':startTimer,
 'timer-pause':pauseClock,
 'yx-timer-five':()=>addSeconds(300),
 'timer-add':()=>addSeconds(60),
 'timer-reset':()=>{stopTimer();syncTimer()},
 'clock-open':()=>openClock(),
 'clock-close':()=>modal.querySelector('.clock-editor')?.close(),
 'clock-select':e=>{const box=modal.querySelector('.clock-editor');box.dataset.modified='1';fillClock(Number(e.dataset.sec));updateClockOps(box)},
 'clock-preset':e=>openClock(Number(e.dataset.sec)),
 'clock-hold':()=>applyClock(false)

};
document.addEventListener('click',e=>{const menu=modal.querySelector('.detail-menu[open]');if(menu&&!menu.contains?.(e.target))menu.removeAttribute('open');const sorter=app.querySelector('.sort-menu[open]');if(sorter&&!sorter.contains?.(e.target))sorter.removeAttribute('open');const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const act=b.dataset.action;if(act==='dismiss'){if(e.target===b)closeCurrentOverlay();return}if(b.tagName==='A')return;e.preventDefault();if(b.matches?.('.btn,.icon-btn,.chip,.stepper button')&&!b.matches?.('.nav-item,[data-action=recipe-tab],.menu-action'))spring(b);b.closest?.('.detail-menu')?.removeAttribute('open');try{actions[act]?.(b,e)}catch(err){console.error(err);toast('操作未完成，请重试','warn')}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='pasteInput'){syncImport();return}if(t.dataset.query==='prices'){query.prices=t.value;syncPrices();return}if(t.dataset.query){query[t.dataset.query]=t.value;renderMain(true);return}if(t.id==='globalQuery'){if(!e.isComposing)syncSearch(t.value);return}if(t.dataset.groupName!==undefined&&draft){updateDraftGroupNames(t);return}if(t.dataset.draft&&draft){const k=t.dataset.draft;draft[k]=k==='steps'?t.value.split(/\r?\n/).filter(Boolean):['packaging','loss'].includes(k)?Math.max(0,num(t.value)):t.value;updateDraftCost();return}if(t.dataset.ing&&draft){const r=draft.ingredients.find(x=>x.id===t.dataset.id);if(r){r[t.dataset.ing]=t.dataset.ing==='override'?qty(t.value):t.value;updateDraftCost()}return}if(t.closest('#priceForm')){const p=priceFormValue();$('#pricePreview').textContent=p?.unitPrice!==null?'¥'+displayQty(p.unitPrice)+' / '+p.d.unit:'—'}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.groupName!==undefined&&draft){updateDraftGroupNames(t,true);return}if(t.dataset.ingGroupMove!==undefined&&draft){moveDraftIngredient(t);return}if(t.matches('[data-sort]')){recipeSort=t.value;renderMain();return}if(t.dataset.draft==='category'&&t.value==='__custom'){const val=window.prompt('输入新分类名称');if(val?.trim()){let x=val.trim().slice(0,28);if(!sharedEditor&&!categoryList().includes(x))state.categories.push(x);draft.category=x;if(!sharedEditor)persist(false)}else draft.category='其他';renderOverlay();updateDraftCost();return}if(t.id==='profileAvatarUpload'){void uploadProfileAvatar(t.files[0]);return}if(t.id==='ocrImage'){const file=t.files?.[0];t.value='';void recognizeRecipeImage(file);return}if(t.id==='coverFile'){coverUpload(t.files[0]);return}if(t.dataset.shoppingId){let x=state.shopping.find(i=>i.id===t.dataset.shoppingId);if(x)x.done=t.checked;persist();renderOverlay();return}if(t.id==='importFile'&&t.files?.[0]){t.files[0].text().then(x=>{const b=parseBackup(x);makeOverlay('backup-import',{backup:b})}).catch(()=>toast('无法识别 JSON 备份文件','warn'));return}});
document.addEventListener('submit',e=>{if(e.target.id==='authForm'){e.preventDefault();void submitAuth()}});
document.addEventListener('keydown',e=>{if(overlay&&e.key==='Escape'){e.preventDefault();const menu=modal.querySelector('.detail-menu[open]');if(menu?.matches?.('.detail-menu[open]')){menu.removeAttribute('open');menu.querySelector('summary')?.focus();return}closeCurrentOverlay();return}if(overlay&&e.key==='Tab'){const tabbables=[...modal.querySelectorAll('button:not([disabled]),input:not([hidden]),select,textarea,a[href],[tabindex="0"]')].filter(x=>x.getClientRects().length&&x.tabIndex>=0);if(!tabbables.length)return;const first=tabbables[0],last=tabbables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}if(!overlay&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();makeOverlay('globalSearch',{q:''})}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('pagehide',rememberEditor);
renderMain();
const launch=document.getElementById('launch-screen');
if(launch?.matches?.('#launch-screen')){requestAnimationFrame(()=>{launch.classList.add('launch-ready');setTimeout(()=>launch.remove(),220)})}

if(location.protocol!=='file:')void ensureCloud();
window.addEventListener('online',()=>{if(activeUser&&cloudSync)void cloudSync.retry();void refreshShared()});
let lastCloudRefresh=Date.now();window.addEventListener('focus',()=>{if(cloudClient&&!overlay&&Date.now()-lastCloudRefresh>45000){lastCloudRefresh=Date.now();if(activeUser&&cloudSync&&['synced','offline','pending'].includes(accountPhase()))void cloudSync.retry();void refreshShared()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
