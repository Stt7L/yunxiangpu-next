import { ASSETS } from './assets.js?v=19';
import { ICON_PATHS, INGREDIENT_ICON_PATHS } from './icons.js?v=19';
import { motionAllowed, playMotion, cancelMotion, spring, revealIn, stopReveal, prepareImages, numberSnapshot, animateNumbers, animateValue, startMarquee } from './motion.js';
import { CloudWorkspace, createCloudClient, supabaseTransport, chooseSessionPersistence, sessionPersistence, sharedTransport, mergeSharedCatalog, randomFeatured } from './cloud.js?v=23';
import { drawRecipePack, bindPackInteractions, bindPackTear, playPackReveal } from './pack.js?v=28';
import { NEXT_SITE_URL } from './cloud-config.js';
import { SEEDS, CATEGORIES, UNITS, defaultState, validAvatar, clone, id, norm, num, qty, unitName, money, moneyRange, displayQty, freshRecipe, freshIngredient, groupIngredients, ingredientGroupName, normalizeRecipe, lookupPrice, itemUnitPrice, ingredientCost, recipeCosts, parseRecipeText, quantityRange, normalizeOCRRecipeText, formatIngredientAmount, normalizePrice, readState, writeState, backupState, parseBackup, mergeBackup, addToShopping } from './core.js?v=23';

const $ = (s,ctx=document)=>ctx.querySelector(s);
const app=$('#app'), modal=$('#overlay'), toastEl=$('#toast');
const esc = x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths=ICON_PATHS;
const svgIcon=(content,size=21,extra='')=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" shape-rendering="geometricPrecision" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${content}</svg>`;
const I=(name,size=21,extra='')=>svgIcon(paths[name]||paths.info,size,extra);
const iconBtn=(icon,action,label,extra='')=>`<button class="icon-btn" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${I(icon)}</button>`;
const btn=(label,action,icon='',style='primary',extra='')=>`<button class="btn ${style}" data-action="${action}" ${extra}>${icon?I(icon,18):''}<span>${esc(label)}</span></button>`;
const asset=key=>ASSETS[key]||'';


const brand=()=>asset('brand/app-icon')?`<img src="${asset('brand/app-icon')}" alt="" width="42" height="42">`:`<span class="brand-fallback">${I('bowl',25)}</span>`;
const brandIcon=asset('brand/app-icon');
let state=readState(), page='home', overlay=null, draft=null, filter={recipes:'全部',discover:'全部',prices:'全部'}, query={recipes:'',discover:'',prices:''}, listMode='grid', recipeSort='recent', recipeTab='all', priceEditIndex=-1, toastTimer, draftTimer, installPrompt=null, activeTimer=null, timerRemaining=0, timerEnd=0, cookIndex=0, lastFocus=null;
let renderedPage=null,renderedOverlay=null,cookDone=new Set(),cookCompleting=false;
let cloudClient=null,cloudSync=null,activeUser=null,authInit=null,authBusy=false,authProblem='',profileAvatarDraft='yunzai';
let sharedRecipes=SEEDS,sharedReady=false,sharedAdmin=false,sharedEpoch=0,sharedBusy=false,sharedEditor=false,featuredIds=randomFeatured(SEEDS).map(r=>r.id);
const mayManageShared=()=>!!(sharedReady&&sharedAdmin&&activeUser);
async function refreshShared(){if(!cloudClient)return;const epoch=++sharedEpoch,uid=activeUser?.id||null,transport=sharedTransport(cloudClient);sharedAdmin=false;try{const [rows,admin]=await Promise.all([transport.read(),uid?transport.isAdmin():false]);if(epoch!==sharedEpoch||uid!==(activeUser?.id||null))return;sharedRecipes=mergeSharedCatalog(SEEDS,rows);sharedReady=true;sharedAdmin=admin===true;featuredIds=featuredIds.filter(x=>sharedRecipes.some(r=>r.id===x));for(const r of randomFeatured(sharedRecipes))if(featuredIds.length<12&&!featuredIds.includes(r.id))featuredIds.push(r.id)}catch{if(epoch===sharedEpoch){sharedReady=false;sharedAdmin=false}}if(epoch===sharedEpoch&&!overlay)renderMain()}
async function writeShared(recipe,deleted=false){if(!mayManageShared()||sharedBusy){toast('共享库管理权限尚不可用','warn');return false}const uid=activeUser.id;sharedBusy=true;try{await sharedTransport(cloudClient).write(recipe,deleted);if(activeUser?.id!==uid)return false;await refreshShared();if(!sharedReady){toast('已保存，暂时无法刷新共享库','warn');return false}return true}catch{toast('共享库更新失败，请检查权限与网络','warn');return false}finally{sharedBusy=false}}
const accountPhase=()=>cloudSync?.phase||'guest';
const phaseText=()=>({guest:'访客模式',loading:'正在读取云端',synced:'云端已同步',pending:'等待同步',syncing:'同步中',offline:'离线 · 待同步',setup:'云端表待启用',conflict:'需要处理同步冲突','cache-error':'本机缓存写入失败'}[accountPhase()]||'访客模式');
const userName=()=>state.profile.name||activeUser?.user_metadata?.display_name||activeUser?.email?.split('@')[0]||'云享谱访客';
const avatarSrc=()=>{const avatar=validAvatar(state.profile?.avatar);return avatar.startsWith('data:')?avatar:asset(({yunzai:'brand/app-icon',hero:'brand/yunzai-hero',explore:'brand/yunzai-explore',launch:'brand/yunzai-launch'})[avatar]||'')};
const avatarHTML=()=>!activeUser&&!state.profile.name&&state.profile.avatar==='yunzai'?`<span class="guest-avatar-art">${I('user',36)}</span>`:avatarSrc()?`<img src="${esc(avatarSrc())}" alt="" decoding="async">`:`<span class="avatar-initial">${esc(Array.from(userName()).slice(0,1).join('').toUpperCase())}</span>`;
const accountDot=()=>`<span class="sync-dot ${accountPhase()==='synced'?'success':activeUser?'warning':''}"></span>`;
// Account presence is independent of cloud data synchronization.
const identityDot=()=>`<span class="identity-dot ${activeUser?'signed-in':'guest'}" aria-hidden="true"></span>`;
function updateAccountChrome(){
 const badge=app.querySelector?.('.online-label');if(badge)badge.innerHTML=accountDot()+esc(phaseText());
 const a=app.querySelector?.('.rail-profile');if(a)a.innerHTML=avatarHTML();
 const n=app.querySelector?.('.rail-user-name');if(n)n.textContent=activeUser?userName():state.profile.name||'访客';
 const sync=app.querySelector?.('.sync-state-text');if(sync)sync.textContent=phaseText();
}
function accountRender(){updateAccountChrome();if(page==='me'&&!overlay)renderMain()}
function adoptWorkspace(snapshot){state=snapshot;draft=null;renderMain()}
async function ensureCloud(){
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
 if(!u){state=readState();renderMain();return}
 state=defaultState();renderMain();await cloudSync.attach(u);
}
const guestHasData=()=>{const g=readState();return !!(g.recipes.length||g.milestones.length||g.favorites.length||g.shopping.length||g.priceHistory.length||g.profile.name||g.profile.avatar!=='yunzai')};

const numberFormats={money,qty:displayQty,percent:v=>v.toFixed(1)+'%',price:v=>'¥'+displayQty(v)};
const nspan=(v,format,key)=>!['total','footer-total'].includes(key)?numberFormats[format](v):`<span data-number="${v}" data-num-format="${format}" data-num-key="${esc(key)}">${numberFormats[format](v)}</span>`;
const costText=c=>moneyRange(c.total,c.totalMax);
const unitCostText=c=>c.perUnit===null?'—':moneyRange(c.perUnit,c.perUnitMax);
const percentRange=c=>c.margin===null||!c.complete?'—':c.margin===c.marginMax?numberFormats.percent(c.margin):c.margin.toFixed(1)+'–'+numberFormats.percent(c.marginMax);
const totalCostHTML=(c,key)=>c.hasRange?costText(c):nspan(c.total,'money',key);
const costExplanation=c=>c.missing.length?c.missing.length+' 项待补价格或用量 · 仅统计已知成本':c.hasRange||c.approximate?'按'+(c.hasRange?'用量区间':'价格库')+'估算'+(c.approximate?' · 含近似单位换算':''):'随配方自动更新';
function ingredientStatus(item,recipe){
 const r=ingredientCost(item,state.prices,recipe),ok=r.cost!==null;
 const label=!item.name?'录入食材后自动匹配':ok?(r.mode==='manual'?'手动单价':r.price&&norm(r.price.name)!==norm(item.name)?'已匹配 · '+r.price.name:'价格库已匹配')+(r.range?' · 区间估算':'')+(r.approx?' · 近似换算':''):!r.price&&r.mode!=='manual'?'价格库暂无该材料':r.unitPrice===null?'已匹配 · 单位不兼容':'已匹配 · 请填写有效用量';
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
const coverPlaceholder=r=>`<div class="cover-art cover-empty name-cover ${coverNameSize(r.name)}" aria-hidden="true"><div class="name-cover-inner"><span class="name-cover-brand">YUNXIANGPU · RECIPE</span><strong class="name-cover-title">${recipeTitleHTML(r.name)}</strong><span class="name-cover-rule"></span></div></div>`;
const catTone=c=>({'蛋糕':'pink','饼干':'gold','面包':'gold','慕斯':'pink','酱料':'mint','饮品':'mint','塔类':'pink','其他':'soft'}[c]||'mint');
function persist(show=true){const ok=activeUser?cloudSync?.edit(state)===true:writeState(state);if(!ok&&show)toast('存储空间不足或浏览器已禁用本地存储。请尽快导出备份。','warn');return ok}
function toast(message,type='ok'){
  clearTimeout(toastTimer);toastEl.className='shown '+type;toastEl.innerHTML=`<span class="toast-icon">${I(type==='warn'?'info':'check',18)}</span><span>${esc(message)}</span>`;toastTimer=setTimeout(()=>{toastEl.className=''},3000)
}
const openPage=(p)=>{page=p;renderMain();closeOverlay(false)};
const navs=[{id:'home',name:'首页',icon:'home'},{id:'recipes',name:'我的厨房',icon:'kitchen'},{id:'discover',name:'共享库',icon:'compass'},{id:'me',name:'我的',icon:'user'}];
const navPage=()=>page==='prices'?'home':page;const navIndex=()=>navs.findIndex(n=>n.id===navPage());
function navHTML(desktop){return '<i class="nav-indicator" aria-hidden="true"></i>'+navs.map(n=>`<button class="nav-item ${navPage()===n.id?'active':''}" data-action="navigate" data-page="${n.id}" aria-current="${navPage()===n.id?'page':'false'}" aria-label="${n.name}">${I(n.icon,desktop?23:22)}<span>${n.name}</span></button>`).join('')}
function shell(content){
  const heading=page==='prices'?'价格库':navs.find(n=>n.id===page)?.name||'首页';
  return `<div class="app-shell"><aside class="desktop-rail" aria-label="主导航"><button class="rail-logo" data-action="navigate" data-page="home" aria-label="云享谱首页">${brand()}</button><div class="rail-divider"></div><nav class="rail-nav" style="--nav-index:${navIndex()}">${navHTML(true)}</nav><div class="rail-bottom"><button class="rail-profile" data-action="account-menu" aria-label="账号中心">${avatarHTML()}</button><span class="rail-user-name">${esc(activeUser?userName():'访客')}</span></div></aside><div class="workspace"><header class="topbar"><div class="topbar-identity"><button class="brand-button" data-action="navigate" data-page="home" aria-label="云享谱首页">${brand()}<span><strong>云享谱</strong><small>留住好味道</small></span></button><span class="desktop-crumb"><i></i>${heading}</span></div><div class="topbar-actions"><span class="online-label">${accountDot()}${esc(phaseText())}</span>${iconBtn('search','global-search','全局搜索')}${iconBtn('plus','create','在我的厨房新建配方',page==='discover'?'hidden':'')}</div></header><main id="main" class="page page-${page}">${content}</main></div><nav class="mobile-nav" style="--nav-index:${navIndex()}" aria-label="主导航">${navHTML(false)}</nav></div>`
}
function sectionTitle(title,desc='',action='',label='全部'){
  return `<div class="section-head"><div><h2>${esc(title)}</h2>${desc?`<p>${esc(desc)}</p>`:''}</div>${action?`<button class="text-link" data-action="${action}">${esc(label)} ${I('chevron',15)}</button>`:''}</div>`
}
function coverHTML(r,klass=''){const src=getCover(r);return `<div class="recipe-cover tone-${catTone(r.category)}${src?'':' name-cover-shell'} ${klass}">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`:coverPlaceholder(r)}<span class="cover-category">${esc(r.category)}</span></div>`}
function recipeCard(r){const c=recipeCosts(r,state.prices);
  return `<article class="recipe-card"><button class="card-main" data-action="detail" data-id="${r.id}">${coverHTML(r)}<div class="recipe-card-body"><h3 title="${esc(r.name)}">${recipeTitleHTML(r.name)}</h3><div class="recipe-meta"><span>${r.ingredients.length} 项食材</span><span class="product-cost">${c.complete?costText(c):c.rows.length?costText(c)+'+' :'待核算'}</span></div></div></button><button class="favorite-mini ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'} ${esc(r.name)}" aria-pressed="${favored(r.id)}">${I('heart',18)}</button></article>`
}
function recipeRow(r){const c=recipeCosts(r,state.prices);return `<div class="recipe-row"><button class="row-main" data-action="detail" data-id="${r.id}">${coverHTML(r,'small-cover')}<span class="row-description"><strong title="${esc(r.name)}">${esc(r.name)}</strong><small>${esc(r.category)} · ${r.ingredients.length} 项食材</small></span><span class="row-price">${c.rows.length?costText(c):'—'}${c.missing.length?'<small>待补价</small>':''}</span>${I('chevron',17)}</button><button class="icon-btn favorite-row ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'}" aria-pressed="${favored(r.id)}">${I('heart',19)}</button></div>`}
function statCard(label,value,caption,icon,tone,action){return `<button class="stat-card ${tone}" data-action="${action}"><span class="stat-top"><span class="stat-icon">${I(icon,20)}</span>${I('upRight',15)}</span><strong>${value}</strong><span class="stat-label">${label}</span><small>${caption}</small></button>`}
const canCook=r=>!!(r&&(r.steps.length||r.ingredients.length));
const ingredientMode=r=>!r.steps.length;
const cookCount=r=>r.steps.length||r.ingredients.length;
const cookStatus=(r,i,done)=>done?(ingredientMode(r)?'已备齐':'已完成'):(ingredientMode(r)?'待备料':'STEP '+String(i+1).padStart(2,'0'));
const cookButton=(r,done)=>ingredientMode(r)?(done?'取消备料':'标记备齐'):(done?'取消完成':'完成这一步');
const cookNextLabel=(r,done)=>done===cookCount(r)?'完成制作':ingredientMode(r)?'标记备齐并继续':cookIndex===cookCount(r)-1?'完成制作':'完成并继续';
const cookNote=(r,done)=>ingredientMode(r)?(done===cookCount(r)?'食材已备齐。按自己的工艺完成制作后，点「完成制作」。':'按清单称量备料，制作方法由你掌握。'):(done===cookCount(r)?'所有步骤已完成，记录你的成果。':'逐步完成，享受制作过程。');
const milestoneLabel=m=>m.mode==='ingredients'?m.ingredientCount+' 项食材已备齐':m.stepCount+' 步全部完成';
let packDeckIds=[],packRound=0;
const packDeck=()=>packDeckIds.map(id=>sharedRecipes.find(r=>r.id===id)).filter(Boolean);
function packPacket(){
 const src=asset('brand/recipe-pack');
 return `<span class="pack-packet" aria-hidden="true"><img class="pack-packet-body" src="${esc(src)}" alt="" draggable="false" decoding="async" fetchpriority="high"><img class="pack-seal-top" src="${esc(src)}" alt="" draggable="false" decoding="async"></span>`
}
function packHome(){
 return `<section class="pack-home" aria-labelledby="pack-home-title"><button class="pack-home-button" data-action="pack-open"><span class="pack-home-copy"><span class="pack-home-kicker"><span class="pack-mini-spark">${I('spark',15)}</span> INSPIRATION CLUB</span><strong id="pack-home-title">今天，抽个灵感。</strong><span class="pack-home-desc">开启灵感卡包，随机发现 5 份精选食谱。</span><span class="pack-home-cta">${packDeck().length?'查看灵感卡':'开启灵感卡包'} ${I('chevron',16)}</span></span><span class="pack-home-art" aria-hidden="true"><span class="pack-home-orbit"></span><img class="pack-home-mascot" src="${esc(asset('brand/yunzai-recipe-pack'))}" alt="" decoding="async" draggable="false"><span class="pack-home-count">05<span> CARDS</span></span></span></button></section>`
}
function packCard(r,i){
 const src=getCover(r),number=String(i+1).padStart(2,'0'),tone=['jade','lilac','amber','rose','ocean'][i%5];
 return `<button class="pack-card pack-tone-${tone}${src?'':' pack-name-card'}" draggable="false" data-pack-card data-pack-id="${esc(r.id)}" data-action="pack-detail" data-id="${esc(r.id)}" aria-label="查看食谱：${esc(r.name)}" style="--card-i:${i}" ${overlay.reveal?'disabled aria-hidden="true"':''}><span class="pack-card-tilt"><span class="pack-card-flip"><span class="pack-card-back" aria-hidden="true"><span class="pack-back-trim"><span>YUNXIANGPU · RECIPE CLUB</span><span class="pack-back-mark">✦</span><span>THE DAILY DRAW</span></span></span><span class="pack-card-front"><span class="pack-card-image"><span class="pack-card-placeholder ${coverNameSize(r.name)}" aria-hidden="true"><span class="pack-name-brand">YUNXIANGPU · RECIPE</span><strong class="pack-name-title">${recipeTitleHTML(r.name)}</strong><i class="pack-name-rule"></i></span>${src?`<img src="${esc(src)}" alt="" draggable="false" decoding="async" loading="eager">`:''}</span><span class="pack-card-gradient"></span><span class="pack-card-top"><span class="pack-card-category">${esc(r.category||'食谱')}</span><span class="pack-card-num">${number}</span></span><span class="pack-card-copy"><span class="pack-card-overline">RECIPE COLLECTION · ${number}</span>${src?`<strong title="${esc(r.name)}">${esc(r.name)}</strong>`:''}<span class="pack-card-footer"><span>查看配方</span>${I('chevron',17)}</span></span><span class="pack-foil" aria-hidden="true"></span><span class="pack-card-edge" aria-hidden="true"></span></span></span></span></button>`
}
function packBurst(){
 const particles=Array.from({length:38},(_,i)=>{const a=(i*137.508)*Math.PI/180,dist=76+(i*41)%156,x=Math.round(Math.cos(a)*dist),y=Math.round(Math.sin(a)*dist-35),size=i%6===0?3:2+(i%3);return `<i class="pack-particle ${i%5===0?'pack-spark-streak':''}" style="--px:${x}px;--py:${y}px;--pr:${i*37}deg;--ps:${size}px;--pd:${(i%8)*19}ms;--pc:${i%4===0?'#b2f8de':i%3===0?'#fff8d3':'#dfbd76'}"></i>`}).join('');
 return `<div class="pack-burst" aria-hidden="true"><span class="pack-burst-halo"></span><span class="pack-burst-ray"></span><span class="pack-burst-ring"></span>${particles}</div>`
}
function packDialog(){
 const cards=packDeck(),drawn=cards.length>0&&!overlay.sealed,n=Math.min(5,new Set(sharedRecipes.map(r=>r.id)).size),round=String(packRound).padStart(2,'0'),revealing=Boolean(overlay.reveal);
 const meter=`<div class="pack-reveal-meter" role="status" aria-live="polite"><span class="pack-reveal-count">${revealing?'00':String(cards.length).padStart(2,'0')} / ${String(cards.length).padStart(2,'0')}</span><span class="pack-reveal-pips" aria-hidden="true">${cards.map(()=>`<i class="pack-reveal-pip ${revealing?'':'is-revealed'}"></i>`).join('')}</span></div>`;
 const body=drawn?`<div class="pack-stage pack-drawn ${revealing?'pack-reveal':''}"><div class="pack-stage-intro"><span class="pack-stage-kicker"><i></i> COLLECTION / ${round} <i></i></span><h3>${revealing?'灵感正在揭晓…':'今日灵感，已为你揭晓。'}</h3><p>${revealing?'金色封口开启，每张卡片依次登场。':'每一张都是新的可能。轻触卡片，探索食谱。'}</p>${meter}</div><div class="pack-cards-stage">${revealing?`<canvas class="pack-card-webgl" aria-hidden="true"></canvas><div class="pack-opening-art" aria-hidden="true">${packPacket()}<div class="pack-opening-flare"></div></div>${packBurst()}`:''}<div class="pack-rail" aria-label="本次抽出的 ${cards.length} 张食谱卡">${cards.map(packCard).join('')}</div></div><div class="pack-pagination"><button class="pack-prev" aria-label="上一张卡片">${I('arrow',20)}</button><div class="pack-dots">${cards.map((r,i)=>`<button data-pack-index="${i}" aria-label="第 ${i+1} 张：${esc(r.name)}" aria-current="${i===0?'true':'false'}"><span></span></button>`).join('')}</div><span class="pack-position">1 / ${cards.length}</span><button class="pack-next" aria-label="下一张卡片">${I('chevron',20)}</button></div><p class="pack-gesture"><span class="pack-mobile-hint">左右滑动 · </span>轻触卡面，感受流动的镭射光影</p></div>`:`<div class="pack-stage pack-sealed"><canvas class="pack-sealed-webgl" aria-hidden="true"></canvas><div class="pack-stage-intro"><span class="pack-stage-kicker"><i></i> THE DAILY DRAW · VOL. 01 <i></i></span><h3>拆开今天的惊喜。</h3><p>从共享精选随机抽取 ${n} 张食谱卡，每张都不相同。</p></div><div class="pack-sealed-art"><div class="pack-tear-unit">${packPacket()}<img class="pack-torn-preview" src="${esc(asset('brand/recipe-pack'))}" alt="" aria-hidden="true" draggable="false" decoding="async"><span class="pack-tear-glow" aria-hidden="true"></span><div class="pack-tear-track" role="slider" tabindex="0" aria-label="划开卡包封口，向右拖动或按方向键" aria-describedby="pack-tear-hint" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="0% 已撕开" aria-disabled="${n?'false':'true'}"><span class="pack-tear-guide" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.2 8.2 21 21M8.2 15.8 21 3M14 14l1.5 1.5"/></svg><i></i></span></div></div><span class="pack-stage-star star-one">✦</span><span class="pack-stage-star star-two">✧</span><span class="pack-stage-star star-three">✦</span></div><p class="pack-tear-hint" id="pack-tear-hint">${n?'沿着卡包封口，向右划到底':'暂无可抽取的食谱'}</p><p class="pack-sealed-caption">${n} 张食谱 · 随机精选 · 按住卡包可调整视角</p></div>`;
 const foot=`<div class="pack-footer-copy"><strong>${drawn?(revealing?'逐张揭晓中':'灵感收藏时刻'):'亲手开启你的灵感'}</strong><span>${drawn?'本次 '+cards.length+' 张，不重复':'滑动封口后才会抽取，无需登录'}</span></div>${drawn?`<button class="pack-draw-btn" data-action="pack-again" ${!n||revealing?'disabled':''}>${I('spark',19)}<span>${revealing?'正在揭晓…':'再开一包'}</span></button>`:`<span class="pack-sealed-ticket" aria-hidden="true"><b>${String(n).padStart(2,'0')}</b><span>RECIPE<br>CARDS</span></span>`}`;
 return dialogFrame('灵感卡包','YUNXIANGPU · RECIPE CLUB',body,foot,'screen pack-dialog')
}

// A new phrase on page load, held steady across auth, cloud and navigation renders.
const HOME_WARM_LINES=['今天，也做点喜欢的。','今天的厨房，有新灵感。','把每一餐做成喜欢的样子。','慢慢来，好味道值得等待。','让灵感在厨房发生。','今天想做些什么呢？','把热爱写进每一份配方。','为自己，做点好吃的。','从一道拿手菜开始。','今天也有值得记录的味道。','甜点与家常，皆是热爱。','愿今天的厨房充满香气。','一蔬一饭，也是生活。','让下厨成为生活的小确幸。','寻常一餐，也有小惊喜。','好好吃饭，好好生活。'];
function pickHomeMessage(){
 let last=-1;
 try{const stored=window.sessionStorage.getItem('yunxiangpu.home-message');if(stored!==null)last=Number(stored)}catch{}
 const choices=HOME_WARM_LINES.map((_,i)=>i).filter(i=>i!==last);
 const next=choices[Math.floor(Math.random()*choices.length)];
 try{window.sessionStorage.setItem('yunxiangpu.home-message',String(next))}catch{}
 return HOME_WARM_LINES[next];
}
const homeWarmLine=pickHomeMessage();
function homeDaypart(hour){
 return hour>=5&&hour<11?'早上好':hour>=11&&hour<14?'中午好':hour>=14&&hour<18?'下午好':hour>=18&&hour<23?'晚上好':'夜深了';
}
function homeIntroTitle(now=new Date()){
 const name=String(state.profile.name||activeUser?.user_metadata?.display_name||'').trim();
 if(!activeUser&&!name)return '<h1>把喜欢的味道，<br><span>留在手边。</span></h1>';
 return `<h1 class="home-greeting-title">${esc(homeDaypart(now.getHours()))}，${esc(name||'朋友')}。<span class="home-warm-line">${esc(homeWarmLine)}</span></h1>`;
}

function home(){
  const recent=state.recent.map(findRecipe).filter(Boolean).slice(0,3),featured=featuredIds.map(id=>sharedRecipes.find(r=>r.id===id)).filter(Boolean);
  const cooking=[...recent,...state.recipes,...sharedRecipes].filter((r,i,a)=>canCook(r)&&a.findIndex(x=>x.id===r.id)===i).slice(0,2);
  return `<div class="home-intro"><div><div class="eyebrow"><span class="date-dot"></span>${esc(dateText())}</div>${homeIntroTitle()}<p class="home-intro-description"><span>记录配方，算清成本。</span><span>让每一次下厨都有答案。</span></p></div><div class="home-badge"><span class="dot mint-dot"></span>你的配方空间</div></div>
  <div class="home-top-grid"><section class="hero-card"><div class="hero-copy"><span class="eyebrow hero-eyebrow">YOUR RECIPE BOOK</span><h2>从一份<br>好配方开始</h2><p>把灵感变成自己的味道</p>${btn('新建配方','create','plus','dark')}<button class="hero-link" data-action="open-text-import">智能导入 ${I('upRight',14)}</button></div><div class="hero-art"><span class="hero-ring ring-one"></span>${asset('brand/yunzai-hero')?`<img class="mascot-hero" src="${asset('brand/yunzai-hero')}" alt="云仔在搅拌面糊，身旁有草莓和可颂" fetchpriority="high" decoding="async">`:`<div class="hero-bowl">${I('bowl',76)}</div>`}</div></section>
  <div class="stats-grid">${statCard('我的厨房',state.recipes.length,'你的专属配方本','book','mint','go-recipes')}${statCard('原材料价格库',activePriceCount(),'原料采购 · 成本核算','coins','neutral','go-prices')}${statCard('我的收藏',favoriteCount(),'喜欢的配方','bookmark','gold','go-favorites')}</div></div>
  ${packHome()}
  <div class="home-bottom-grid"><section class="content-section">${sectionTitle('最近配方',state.recipes.length?'快速继续你的配方':'让你的工作台从一个灵感开始','go-recipes','进入工作台')}${recent.length?`<div class="stack-rows">${recent.map(recipeRow).join('')}</div>`:state.recipes.length?`<div class="stack-rows">${state.recipes.slice(0,3).map(recipeRow).join('')}</div>`:`<div class="empty-card compact-empty"><span class="empty-icon">${I('book',28)}</span><strong>你的配方本还是空白</strong><p>从头创建，也可以把喜欢的食谱一键导入。</p><div class="button-group">${btn('手动创建','manual-create','plus','dark')}${btn('导入食谱','open-text-import','upload','secondary')}</div></div>`}</section>
  <section class="content-section featured-section">${sectionTitle('共享精选','从原有配方库中挑选灵感','go-discover','浏览全部')}<div class="featured-strip featured-marquee" aria-label="共享精选，可横向滑动"><div class="marquee-track"><div class="marquee-group">${featured.map(recipeCard).join('')}</div><div class="marquee-group marquee-copy" aria-hidden="true">${featured.map(r=>recipeCard(r).replace(/<button /g,'<button tabindex="-1" ')).join('')}</div></div></div></section></div>
  <section class="content-section start-cook-section">${sectionTitle('开始制作','挑一份喜欢的配方，备好食材就出发','go-discover','更多配方')}${cooking.length?`<div class="cook-launch-grid">${cooking.map(r=>`<button class="cook-launch" data-action="cook" data-id="${r.id}">${coverHTML(r,'small-cover')}<span><strong>${esc(r.name)}</strong><small>${r.steps.length?r.steps.length+' 个制作步骤':r.ingredients.length+' 项食材 · 自由制作'}</small></span><i>${I('play',19)}</i></button>`).join('')}</div>`:'<p class="footnote">添加食材或制作步骤后即可开始制作。</p>'}</section>`
}
function searchBar(pageKey,placeholder){return `<div class="search-field">${I('search',20)}<input id="search-${pageKey}" data-query="${pageKey}" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(query[pageKey])}">${query[pageKey]?iconBtn('close','clear-search','清除搜索','data-key="'+pageKey+'"'):''}</div>`}
function pills(items,value,key){return `<div class="pills" role="list" aria-label="分类筛选">${items.map(x=>`<button class="chip ${x===value?'active':''}" data-action="filter" data-key="${key}" data-value="${esc(x)}" aria-pressed="${x===value}">${esc(x)}</button>`).join('')}</div>`}
const matches=(r,s)=>!s||norm([r.name,r.category,r.note,...r.ingredients.map(i=>i.name)].join(' ')).includes(norm(s));
function recipesPage(){
  let source=recipeTab==='favorites'?state.favorites.map(findRecipe).filter(Boolean):state.recipes;
  if(recipeTab==='recent')source=state.recent.map(findRecipe).filter(r=>r&&!r.seed);
  const cat=filter.recipes, q=query.recipes;
  let results=source.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
  if(recipeSort==='name')results.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  else if(recipeSort==='cost')results.sort((a,b)=>recipeCosts(a,state.prices).total-recipeCosts(b,state.prices).total);
  else results.sort((a,b)=>state.recent.indexOf(a.id)===-1?state.recent.indexOf(b.id)===-1?b.updatedAt.localeCompare(a.updatedAt):1:state.recent.indexOf(b.id)===-1?-1:state.recent.indexOf(a.id)-state.recent.indexOf(b.id));
  return `<div class="page-heading"><div><div class="eyebrow">MY COOKBOOK</div><h1>我的厨房</h1><p>属于你的味道与灵感</p></div>${btn('新建配方','create','plus','dark')}</div><div class="control-panel"><div class="tab-switch" style="--segment-index:${['all','recent','favorites'].indexOf(recipeTab)}"><i class="segment-indicator" aria-hidden="true"></i>${[{id:'all',n:'全部'},{id:'recent',n:'最近'},{id:'favorites',n:'收藏'}].map(t=>`<button class="${recipeTab===t.id?'active':''}" data-action="recipe-tab" data-tab="${t.id}" aria-pressed="${recipeTab===t.id}">${t.n}</button>`).join('')}</div><div class="search-controls">${searchBar('recipes','搜索配方或食材')}${iconBtn(listMode==='grid'?'list':'grid','toggle-layout',listMode==='grid'?'切换列表':'切换卡片')}<details class="sort-menu"><summary class="icon-btn" aria-label="配方排序">${I('filter',20)}</summary><div class="sort-pop" role="group" aria-label="排序方式">${[['recent','最近更新','clock'],['name','名称排序','list'],['cost','成本排序','coins']].map(([v,label,icon])=>`<button data-action="sort-recipes" data-sort-value="${v}" aria-pressed="${recipeSort===v}">${I(icon,19)}<span>${label}</span>${recipeSort===v?I('check',17):''}</button>`).join('')}</div></details></div>${pills(['全部',...categoryList()],cat,'recipes')}</div><div class="results-head"><span>${results.length} 份配方</span><button class="text-link" data-action="import-json">${I('upload',15)} 导入备份</button></div>${results.length?`<div class="${listMode==='grid'?'recipe-grid':'stack-rows'}">${results.map(listMode==='grid'?recipeCard:recipeRow).join('')}</div>`:`<div class="empty-card large-empty"><span class="empty-icon">${I(recipeTab==='favorites'?'bookmark':q?'search':'book',35)}</span><h2>${q?'没有匹配的配方':recipeTab==='favorites'?'还没有收藏':'你的配方本，等你填满'}</h2><p>${q?'试试其他食材或配方名称':recipeTab==='favorites'?'在共享精选或个人配方中收藏喜欢的食谱。':'从一份手动配方或智能导入开始。'}</p><div class="button-group">${btn(q?'清除搜索':recipeTab==='favorites'?'浏览精选':'新建配方',q?'clear-search':recipeTab==='favorites'?'go-discover':'create',q?'close':recipeTab==='favorites'?'compass':'plus','dark',q?'data-key="recipes"':'')}${!q&&recipeTab==='all'?btn('智能导入','open-text-import','upload','secondary'):''}</div></div>`}`
}
const categoryArt={
 '蛋奶类':['egg','egg'],'乳酪黄油':['cheese','butter'],'糖类':['cubes','sugar'],'粉类':['wheat','flour'],'油脂类':['drop','oil'],'坚果果干':['nut','nut'],'调味辅料':['seasoning','seasoning'],'香辛料':['spice','spice'],'酱料调味':['bottle','sauce'],'粮油干货':['grain','grain'],'肉禽蛋':['protein','protein'],'蔬菜菌菇':['leaf','vegetable'],'水果鲜果':['apple','fruit'],'其他':['box','other']
};
function priceArt(group,size=26){const [icon,tone]=categoryArt[group]||['box','other'];return `<span class="price-icon ingredient-icon cat-${tone}" data-category-icon="${icon}">${svgIcon(INGREDIENT_ICON_PATHS[icon]||INGREDIENT_ICON_PATHS.box,size)}</span>`}
function pricesPage(){
  const groups=[...new Set(state.prices.map(p=>p.group))],q=query.prices,cat=filter.prices;
  const list=state.prices.filter(p=>(cat==='全部'||p.group===cat)&&(!q||norm(p.name+' '+p.group+' '+p.spec).includes(norm(q))));
  return `<div class="page-heading"><div><div class="eyebrow">INGREDIENTS</div><h1>原材料价格库</h1><p>录入一次价格，关联配方实时重算。</p></div>${btn('添加材料','new-price','plus','dark')}</div><div class="price-summary"><div><span class="eyebrow">当前价格库</span><strong>${state.prices.length}<small> 种材料</small></strong><p>真实采购价格支持自定义</p></div><span class="price-summary-art">${I('coins',40)}</span></div><div class="control-panel">${searchBar('prices','搜索原材料、分类或规格')}${pills(['全部',...groups],cat,'prices')}</div><div class="results-head"><span>${list.length} 种材料 · 参考价非实时报价</span><button class="text-link" data-action="price-history">${I('clock',16)} 变动记录</button></div><div class="price-grid">${list.map(p=>`<button class="price-card" data-action="price-detail" data-index="${state.prices.indexOf(p)}">${priceArt(p.group)}<span class="price-info"><strong>${esc(p.name)}</strong><small>${esc(p.group)} · ${esc(p.spec||'自定义规格')}</small><span>${esc(p.updatedAt||'参考价')} · ${p.source==='自定义采购价格'?'自定义':'参考'}</span></span><span class="price-value"><strong>¥${displayQty(p.unitPrice)}</strong><small>/ ${esc(p.unit)}</small></span>${I('chevron',16)}</button>`).join('')}${!list.length?`<div class="empty-card"><span class="empty-icon">${I('search',24)}</span><strong>未找到材料</strong><p>可自行添加采购价格。</p>${btn('添加材料','new-price','plus','dark')}</div>`:''}</div><div class="footnote">${I('info',16)} 所有内置价格是原项目参考数据，实际请以采购单据为准。不自动将重量与体积换算。</div>`
}
function discoverPage(){
  const q=query.discover,cat=filter.discover, list=sharedRecipes.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
  // Feature recipes with assets first; retain every imported seed.
  list.sort((a,b)=>Number(!!getCover(b))-Number(!!getCover(a)));
  return `<div class="page-heading"><div><div class="eyebrow">BROWSE & DISCOVER</div><h1>共享精选</h1><p>${sharedRecipes.length} 份精选配方，发现属于你的灵感。</p></div>${mayManageShared()?btn('添加共享配方','shared-create','plus','dark'):`<span class="subtle-badge"><span class="dot mint-dot"></span>${sharedReady?'在线精选库':'精选配方 · 本地可用'}</span>`}</div><div class="feature-banner"><div><span class="eyebrow">RECIPE COLLECTION</span><h2>烘焙灵感，<br>随手收藏。</h2><p>喜欢的配方，可以另存到自己的工作台。</p></div>${asset('brand/yunzai-explore')?`<img class="mascot-explore" src="${asset('brand/yunzai-explore')}" alt="云仔翻阅食谱，旁边是蛋糕、草莓和可颂" decoding="async">`:I('cake',78)}</div><div class="control-panel">${searchBar('discover','搜索精选配方或食材')}${pills(['全部',...new Set(sharedRecipes.map(r=>r.category))],cat,'discover')}</div><div class="results-head"><span>${list.length} 份精选配方</span><span>配方份量请按需要换算</span></div>${list.length?`<div class="recipe-grid discover-grid">${list.map(recipeCard).join('')}</div>`:`<div class="empty-card large-empty">${I('search',30)}<h2>没有匹配的食谱</h2>${btn('清除搜索','clear-search','close','secondary','data-key="discover"')}</div>`}<p class="footnote">${mayManageShared()?'管理员可增删改共享配方，修改将同步至全部用户。':activeUser&&!sharedReady?'云端共享库暂未启用，当前为只读本地精选。':'共享配方仅供浏览、收藏和另存到我的厨房。'}</p>`
}
function settingRow(icon,title,desc,action,extra=''){return `<button class="setting-row" data-action="${action}" ${extra}><span class="setting-icon">${I(icon,21)}</span><span><strong>${esc(title)}</strong><small>${esc(desc)}</small></span>${I('chevron',17)}</button>`}
function profileStats(){return `<div class="account-stats"><button data-action="go-recipes"><strong>${state.recipes.length}</strong><span>我的厨房</span></button><button data-action="go-favorites"><strong>${favoriteCount()}</strong><span>我的收藏</span></button><button data-action="milestone-all"><strong>${state.milestones.length}</strong><span>制作成就</span></button></div>`}
function accountSyncCard(){
 if(!activeUser)return '';
 const phase=accountPhase(),pending=cloudSync?.record?.dirty;
 const detail=phase==='setup'?'账号已连接，独立云数据表等待管理员启用。当前改动保存在此账号的本机缓存。':phase==='conflict'?'另一台设备有更新。请先备份，再选择要保留的版本。':phase==='synced'?'你的配方、收藏、价格和成就在同账号设备间同步。':phase==='cache-error'?'缓存空间不足，请导出备份。':'本机修改会在恢复连接后同步。';
 return `<section class="account-sync"><div class="account-sync-heading"><span class="setting-icon tone-mint">${I('cloud',25)}</span><div><span class="eyebrow">CLOUD WORKSPACE</span><h3 class="sync-state-text">${esc(phaseText())}</h3></div>${phase!=='loading'?btn('同步','sync-now','cloud','secondary compact'):''}</div><p>${detail}</p>${phase==='conflict'?`<div class="sync-actions">${btn('使用云端','sync-remote','download','secondary compact')}${btn('以本机为准','sync-local','upload','secondary compact')}${btn('导出备份','backup','download','secondary compact')}</div>`:''}${guestHasData()?`<button class="text-link" data-action="migrate-guest">${I('upload',16)} 迁移本机访客数据</button>`:''}</section>`
}
function mePage(){return `<div class="page-heading personal-heading"><div><div class="eyebrow">YOUR KITCHEN</div><h1>我的空间</h1><p>把每次下厨，留成自己的故事。</p></div></div><section class="personal-hero"><div class="personal-identity"><span class="profile-avatar" aria-hidden="true">${avatarHTML()}</span><div class="personal-name"><div class="personal-tag">${identityDot()}${activeUser?(mayManageShared()?'管理员':'云享谱会员'):'访客空间'}</div><h2>${esc(activeUser||state.profile.name?userName():'你好，美食家')}</h2><p>${activeUser?esc(activeUser.email||'已登录'): '登录后，随时随地延续你的热爱。'}</p></div></div><div class="personal-hero-actions">${activeUser?btn('编辑资料','edit-profile','edit','secondary'):btn('登录 / 注册','auth-open','user','dark')}${activeUser?'':btn('编辑本机资料','edit-profile','edit','secondary')}</div>${profileStats()}</section><div class="personal-layout"><div class="personal-left">${milestoneHistory()}${accountSyncCard()}</div><div class="personal-right"><section class="settings-card personal-settings"><div class="section-head"><div><span class="eyebrow">YOUR COLLECTION</span><h2>我的工具</h2></div></div>${settingRow('bookmark','我的收藏',favoriteCount()+' 份喜欢的配方','go-favorites')}${settingRow('shopping','采购清单',state.shopping.filter(x=>!x.done).length+' 项待采购','shopping')}${settingRow('clock','价格变动',state.priceHistory.length+' 条采购记录','price-history')}</section><section class="settings-card personal-settings"><div class="section-head"><div><span class="eyebrow">ACCOUNT & DATA</span><h2>账号与数据</h2></div></div>${activeUser?settingRow('user','账号管理','查看邮箱与同步状态','account-menu'):settingRow('cloud','云端账号','登录或注册你的云享谱账号','auth-open')}${settingRow('download','导出备份','保留配方、价格及成就','backup')}${settingRow('upload','导入备份','导入云享谱 JSON 备份','import-json')}${settingRow('file','添加到主屏幕','安装应用与离线使用','install')}${settingRow('info','关于云享谱 Next','记录配方 · 算清成本','about')}${activeUser?settingRow('logout','退出登录','回到本机访客空间','auth-logout'):''}</section></div></div><div class="privacy-note"><span class="setting-icon">${I('checkCircle',22)}</span><div><strong>你的数据，由你掌控</strong><p>${activeUser?'云端数据按账号保存；本机缓存仅在当前账号下展示。':'访客数据暂存在本机，登录不会自动上传；你可以主动迁移或导出备份。'}</p></div></div>`}

function renderMain(keep=false){
  const focus=keep?document.activeElement:null,fid=focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd,changed=page!==renderedPage;
  const html=({home,recipes:recipesPage,prices:pricesPage,discover:discoverPage,me:mePage}[page]||home)();
  let main=app.querySelector('#main');const mounted=main?.matches?.('main');
  if(mounted){
    const scroll=main.querySelector('.featured-marquee')?.scrollLeft||0;stopReveal(main);cancelMotion(main);main.className='page page-'+page;
    // Preserve the segmented control itself, so the selection pill travels across a single live node.
    const tabs=!changed&&page==='recipes'?main.querySelector('.tab-switch'):null;
    if(tabs&&document.createElement){
      const template=document.createElement('template');template.innerHTML=html;const incoming=template.content.querySelector('.tab-switch');
      if(incoming){const index=['all','recent','favorites'].indexOf(recipeTab);tabs.style.setProperty('--segment-index',String(index));for(const b of tabs.querySelectorAll('button')){const selected=b.dataset.tab===recipeTab;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))}incoming.remove();const nextPanel=template.content.querySelector('.control-panel'),panel=tabs.parentElement;
        if(panel&&nextPanel){for(const child of [...panel.children])if(child!==tabs)child.remove();panel.append(...nextPanel.children);const head=main.querySelector('.page-heading');const nextHead=template.content.querySelector('.page-heading');head?.replaceWith(nextHead);while(panel.nextSibling)panel.nextSibling.remove();const nextTail=[...template.content.children].filter(x=>x!==nextPanel&&x!==nextHead);main.append(...nextTail)}else main.innerHTML=html
      }else main.innerHTML=html;
    }else main.innerHTML=html;
    for(const nav of app.querySelectorAll('.mobile-nav,.rail-nav'))nav.style.setProperty('--nav-index',String(navIndex()));

    for(const nav of app.querySelectorAll('.nav-item')){const selected=nav.dataset.page===navPage();nav.classList.toggle('active',selected);nav.setAttribute('aria-current',selected?'page':'false')}
    const createButton=app.querySelector('.topbar-actions [data-action=create]');if(createButton)createButton.hidden=page==='discover';
    const crumb=app.querySelector('.desktop-crumb');if(crumb)crumb.innerHTML='<i></i>'+esc(page==='prices'?'价格库':navs.find(n=>n.id===page)?.name||'首页');
    if(!changed&&page==='home'){const rail=main.querySelector('.featured-marquee');if(rail)rail.scrollLeft=scroll}
  }else{app.innerHTML=shell(html);main=app.querySelector('#main')}
  app.removeAttribute?.('aria-busy');renderedPage=page;
  if(changed)window.scrollTo({top:0,behavior:'instant'});prepareImages(main);
  if(changed)playMotion(main,[{opacity:.82},{opacity:1}],{duration:215,easing:'ease-out'});revealIn(main)
  updateAccountChrome();
  startMarquee(main);
  if(fid){const el=document.getElementById(fid);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(start,end)}catch{}}}
}
function makeOverlay(type,params={}){if(ocrTask)cancelOCR();if(!overlay)lastFocus=document.activeElement;app.inert=true;overlay={type,...params};renderOverlay(true);const scroll=modal.querySelector('.dialog-scroll');if(scroll)scroll.scrollTop=0;requestAnimationFrame(()=>{(modal.querySelector('.dialog-heading')||modal.querySelector('.award-card'))?.focus({preventScroll:true})})}
function closeOverlay(restore=true){if(ocrTask)cancelOCR();
  if(!overlay)return;if(overlay.type==='editor'&&draft&&!sharedEditor){state.draft=clone(draft);persist(false)}if(overlay.type==='editor'){clearTimeout(draftTimer);sharedEditor=false}if(overlay.type==='cook')stopTimer();
  const closing=modal.querySelector('.overlay-backdrop'),dialog=modal.querySelector('.dialog,.award-card');overlay=null;renderedOverlay=null;app.inert=false;stopReveal(modal);
  const clear=()=>{if(!overlay){modal.innerHTML='';document.body.classList.remove('modal-open')}};
  const animation=playMotion(closing,[{opacity:1},{opacity:0}],{duration:170,fill:'forwards'});playMotion(dialog,[{opacity:1},{opacity:0}],{duration:170});
  if(animation){closing.style.pointerEvents='none';animation.finished.then(clear,()=>{})}else clear();
  if(restore&&lastFocus&&document.contains(lastFocus))lastFocus.focus({preventScroll:true});lastFocus=null;
}

function dialogFrame(title,sub,body,foot='',mode='sheet',right=''){
  return `<div class="overlay-backdrop" data-action="dismiss"><section class="dialog ${mode}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><header class="dialog-top"><button class="icon-btn dialog-close" data-action="close" aria-label="关闭">${I(mode==='screen'?'arrow':'close',22)}</button><div class="dialog-heading" tabindex="-1"><h2 id="dialog-title">${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>${right||'<span class="dialog-header-end"></span>'}</header><div class="dialog-scroll">${body}</div>${foot?`<footer class="dialog-footer">${foot}</footer>`:''}</section></div>`
}
function choice(icon,title,desc,action,tone='mint'){return `<button class="choice-row" data-action="${action}"><span class="choice-icon tone-${tone}">${I(icon,26)}</span><span><strong>${title}</strong><small>${desc}</small></span>${I('chevron',20)}</button>`}
function createDialog(){return dialogFrame('新建配方','选择最适合你的方式',`<div class="choice-list">${state.draft?.name?choice('edit','继续上次草稿','继续编辑 '+esc(state.draft.name),'resume-draft','gold'):''}${choice('spark','智能导入','粘贴食谱或识别图片，自动解析','open-text-import','mint')}${choice('edit','手动创建','从零开始记录你的专属配方','manual-create','pink')}${choice('upload','导入 JSON','从旧版或其他设备迁移配方','import-json','soft')}</div><p class="footnote">你的新配方仅保存在当前独立工作区。</p>`)}
function textImportDialog(){return dialogFrame('智能导入','文字或图片，自动整理为可编辑的草稿',`<div class="import-hero">${I('spark',28)}<strong>把灵感带进云享谱</strong><p>自动区分食材、食材分组和制作步骤，面团、夹心、奶酪酱等独立清单会分别整理。省略单位按克识别；备注请自行填写。</p></div><div class="ocr-controls"><button class="btn secondary wide" data-action="ocr-pick" id="ocrPick">${I('image',20)} <span>智能识别图片</span></button><input id="ocrImage" type="file" accept="image/*" hidden><div class="ocr-feedback" id="ocrFeedback" hidden><div><span id="ocrStatus" role="status" aria-live="polite">准备识别…</span><button class="text-link" data-action="ocr-cancel" id="ocrCancel">取消</button></div><progress id="ocrProgress" max="100" value="0"></progress></div><p class="footnote">支持食谱截图与清晰照片，识别结果可在下方核对并编辑。</p></div><label class="field-label" for="pasteInput">食谱原文 / 图片识别结果</label><textarea id="pasteInput" class="paste-text" rows="10" placeholder="例如：&#10;雪山奶酪包：（可做6个）&#10;高粉300g&#10;糖30g&#10;牛奶190g&#10;奶酪酱：&#10;奶油奶酪120g&#10;糖15g&#10;淡奶油110g"></textarea><div class="footnote">图片与文字均在本机处理，不会上传；首次识别需加载中文模型。</div>`,`${btn('解析并编辑','parse-text','spark','dark wide')}`)}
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
  const input=$('#pasteInput');input.value=[input.value.trim(),text].filter(Boolean).join('\n');progress('识别完成 · 请核对文字和数字',100);toast('识别完成，请核对食材分组、数量与步骤');
 }catch(e){if(current()){progress(e?.message||'识别失败，请重试',0);toast('图片识别未完成，请查看提示','warn')}}
 finally{clearTimeout(timeout);task.cancelled=true;if(task.worker)void task.worker.terminate().catch(()=>{});if(ocrTask===task){ocrTask=null;if(overlay===task.overlay){$('#ocrPick').disabled=false;$('#ocrCancel').hidden=true;const b=modal.querySelector('[data-action="parse-text"]');if(b)b.disabled=false}}}
}
function openEditor(r=null,resume=false,shared=false){sharedEditor=!!shared;if(sharedEditor&&!mayManageShared()){sharedEditor=false;toast('只有管理员可以修改共享配方','warn');return}if(resume){draft=clone(state.draft)}else{draft=r?clone(r):freshRecipe();if(r?.seed&&!sharedEditor){draft.id=id();delete draft.seed}}if(!draft.ingredients?.length)draft.ingredients=[freshIngredient()];makeOverlay('editor')}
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
function ingredientDisplay(x,i,f){return `<div class="ingredient-display"><span><strong>${esc(x.name)}</strong><small>${x.mode==='manual'?'手动单价':x.price?(x.unitPrice===null?'已匹配 · 单位不兼容':x.cost===null?'已匹配 · 请填写用量':esc(x.price.name)+(x.range?' · 区间估算':'')+(x.approx?' · 近似换算':'')):x.name==='有夹心'?'可选追加用量 · 需确认':'价格未匹配'}</small></span><span>${x.scaled===null?esc(formatIngredientAmount(x.amount,x.unit,f)):nspan(x.scaled,'qty','qty-'+i)+' '+esc(x.unit)}</span><strong class="${x.cost===null?'cost-unknown':''}">${x.cost===null?'待补':moneyRange(x.cost,x.costMax)}</strong></div>`}
function groupHeading(g,i,total=''){return `<header class="ingredient-group-title"><span class="ingredient-group-number">${String(i+1).padStart(2,'0')}</span><div><small>食材清单 ${i+1} · ${g.entries.length} 项</small><h3>${esc(g.name)}</h3></div>${total?`<strong class="ingredient-group-subtotal">${total}</strong>`:''}</header>`}
function ingredientDetailGroups(c,f){
 if(!c.rows.length)return '<p class="footnote">此配方未提供食材量。</p>';
 if(c.groups.length===1&&c.groups[0].name==='食材')return c.rows.map((x,i)=>ingredientDisplay(x,i,f)).join('');
 return c.groups.map((g,i)=>`<section class="ingredient-group-detail">${groupHeading(g,i,groupSubtotal(g))}<div class="ingredient-group-rows">${g.entries.map(({row,index})=>ingredientDisplay(row,index,f)).join('')}</div></section>`).join('');
}
function field(label,fieldName,value,placeholder='',type='text',extra=''){return `<label class="form-field"><span>${label}</span><input data-draft="${fieldName}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra}></label>`}
function editorDialog(){const c=recipeCosts(draft,state.prices);const src=getCover(draft);const existing=(sharedEditor?sharedRecipes:state.recipes).some(r=>r.id===draft.id);return dialogFrame(sharedEditor?(existing?'编辑共享配方':'添加共享配方'):(existing?'编辑配方':'新建配方'),sharedEditor?'管理员 · 发布后所有用户可见':'记录你的味道',`<div class="editor-layout"><section class="editor-main"><div class="form-card"><div class="cover-edit tone-${catTone(draft.category)}">${src?`<img src="${esc(src)}" alt="配方封面">`:`<span>${I('image',30)}<strong>添加一张封面</strong><small>让配方更好辨认</small></span>`}<label class="cover-upload">${I('camera',18)} ${src?'更换封面':'选择图片'}<input type="file" id="coverFile" accept="image/*" hidden></label>${src?iconBtn('close','remove-cover','移除封面'):''}</div>${field('配方名称 *','name',draft.name,'例如：巴斯克芝士蛋糕','text','maxlength="120" required')}<div class="two-fields"><label class="form-field"><span>分类</span><select data-draft="category">${categoryList().map(x=>`<option ${x===draft.category?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('')}<option value="__custom">+ 新分类</option></select></label>${field('出品数量','yieldCount',draft.yieldCount,'选填','number','min="1" step="any" inputmode="decimal"')}</div><label class="form-field"><span>出品单位</span><select data-draft="yieldUnit">${['份','个','块','盒','杯','盘','条'].map(x=>`<option ${x===draft.yieldUnit?'selected':''}>${x}</option>`).join('')}</select></label></div>
  <div class="form-card ingredient-form-card"><div class="form-section-title"><div><h3>食材清单</h3><p>按制作部分分组 · 价格库自动核算</p></div><span class="subtle-badge">${draftIngredientGroups().length} 组</span></div><datalist id="ingredientNames">${state.prices.map(p=>`<option value="${esc(p.name)}"></option>`).join('')}</datalist><div class="ingredient-group-editors">${ingredientEditorGroups(c)}</div>${btn('添加食材分组','add-ingredient-group','plus','secondary wide add-ingredient-group')}<p class="field-hint">不同部分的同名食材单独记录，采购时自动合并。</p></div>
  <div class="form-card"><div class="form-section-title"><div><h3>制作步骤</h3><p>每行一步，保存后可进入烹饪模式</p></div></div><textarea data-draft="steps" class="steps-text" rows="5" placeholder="1. 处理食材&#10;2. 开始制作">${esc(draft.steps.join('\n'))}</textarea></div>
  ${overlay.importUnrecognized?.length?`<details class="form-card"><summary><strong>待核对原文 · ${overlay.importUnrecognized.length} 行</strong></summary><p class="footnote">这些内容未能明确识别，没有填入备注。可自行复制到相应字段。</p><textarea rows="${Math.min(6,overlay.importUnrecognized.length+1)}" readonly aria-label="未识别的原文">${esc(overlay.importUnrecognized.join('\n'))}</textarea></details>`:''}
  <div class="form-card advanced-card"><div class="form-section-title"><h3>成本补充</h3></div><div class="two-fields">${field('包装总成本（元）','packaging',draft.packaging,'0','number','min="0" step="any"')}${field('损耗加成（%）','loss',draft.loss,'0','number','min="0" max="100" step="any"')}</div>${field('单份预期售价（元）','sellingPrice',draft.sellingPrice,'选填','number','min="0" step="any"')}<p class="field-hint">损耗为食材成本的额外加成，不含人工、房租等费用。</p></div>
  <div class="form-card"><label class="form-field"><span>备注</span><textarea data-draft="note" rows="3" placeholder="口味、保存方法、注意事项">${esc(draft.note)}</textarea></label>${field('灵感来源链接','source',draft.source,'https://…','url')}</div></section>
  <aside class="editor-aside"><div class="cost-editor-card"><span class="eyebrow">COST PREVIEW</span><h3>实时成本</h3><div class="live-cost" id="editorCost">${costText(c)}</div><p id="editorMissing">${costExplanation(c)}</p><div class="cost-split"><span>出品单位成本</span><strong id="editorUnitCost">${unitCostText(c)}</strong></div><div class="cost-split"><span>参考毛利率</span><strong id="editorMargin">${percentRange(c)}</strong></div></div></aside></div>`,`<div class="footer-cost"><span id="editorCostLabel">${c.complete?(c.hasRange?'预估成本区间':'预估总成本'):'已知成本'}</span><strong id="editorFooterCost">${costText(c)}</strong></div>${btn(sharedEditor?'发布共享配方':'保存配方','save-recipe','check','dark save-button')}`,'screen')}
function updateDraftCost(){if(!draft||overlay?.type!=='editor')return;const c=recipeCosts(draft,state.prices);for(const k of ['editorCost','editorFooterCost']){const e=document.getElementById(k);if(!e)continue;const previous=e.textContent;if(c.hasRange||previous.includes('–')||previous.includes('＜')){cancelMotion(e);e.textContent=costText(c);e.dataset.currentValue=String(c.total)}else animateValue(e,c.total,money,Number(e.dataset.currentValue??previous.replace(/[^0-9.-]/g,'')))}$('#editorCostLabel').textContent=c.complete?(c.hasRange?'预估成本区间':'预估总成本'):'已知成本';$('#editorMissing').textContent=costExplanation(c);$('#editorUnitCost').textContent=unitCostText(c);$('#editorMargin').textContent=percentRange(c);for(const item of draft.ingredients){const el=modal.querySelector('[data-ing-status="'+item.id+'"]');if(el)el.innerHTML=ingredientStatus(item,draft)}for(const [i,g] of draftIngredientGroups().entries()){const sum=modal.querySelector('[data-group-cost="'+i+'"]');if(sum)sum.textContent=groupSubtotal(c.groups.find(x=>x.name===g.name))}clearTimeout(draftTimer);if(!sharedEditor)draftTimer=setTimeout(()=>{if(!draft||sharedEditor)return;state.draft=clone(draft);persist(false)},450)}
function detailDialog(){const r=findRecipe(overlay.id);if(!r)return dialogFrame('配方不存在','可能已删除','<p>请返回工作台。</p>');const f=overlay.factor||1,c=recipeCosts(r,state.prices,f),src=getCover(r),reference=!c.complete;const colors=['#50a88e','#dba452','#d98ba6','#7b9fc9','#a48acb','#6ab7c3'];
  return dialogFrame(r.seed?'精选配方':'配方详情',r.seed?'共享精选 · 浏览配方':'你的厨房',`<div class="detail-layout"><section class="detail-main"><div class="detail-cover tone-${catTone(r.category)}">${src?`<img src="${esc(src)}" alt="">`:coverPlaceholder(r)}<span class="detail-cat">${esc(r.category)}</span></div><div class="detail-hero-title"><div><h1>${recipeTitleHTML(r.name)}</h1><p>${r.ingredients.length} 项食材${c.groups.length>1?' · '+c.groups.length+' 组':''} · ${r.steps.length} 个步骤</p></div><button class="icon-btn detail-favorite ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="收藏配方" aria-pressed="${favored(r.id)}">${I('heart',24)}</button></div>
  <div class="scaling-card"><div><strong>份量换算</strong><p>${c.units!==null?nspan(c.units,'qty','yield')+esc(r.yieldUnit):'按原配方倍数调整'}</p></div><div class="stepper"><button data-action="factor-minus" aria-label="减少份量">${I('minus',18)}</button><strong id="factorValue">${nspan(f,'qty','factor')}×</strong><button data-action="factor-plus" aria-label="增加份量">${I('plus',18)}</button></div></div>
  <div class="detail-section"><div class="section-head"><h2>食材清单</h2><button class="text-link" data-action="add-shopping" data-id="${r.id}">${I('shopping',17)} 加采购清单</button></div><div class="ingredient-list">${ingredientDetailGroups(c,f)}</div>${c.missing.length?'<p class="footnote cost-help">待补项目不能按零元计算。包、袋等规格或可选用量请确认实际净重/单价。 <button class="text-link" data-action="edit-recipe" data-id="'+r.id+'">'+(r.seed?'另存并补录':'补录规格/单价')+' '+I('chevron',14)+'</button></p>':''}</div>
  <div class="detail-section"><div class="section-head"><h2>制作步骤</h2></div>${r.steps.length?`<ol class="steps-list">${r.steps.map((s,i)=>`<li><span>${String(i+1).padStart(2,'0')}</span><p>${esc(s)}</p></li>`).join('')}</ol>`:'<p class="footnote">原配方未记录具体操作步骤。有食材清单即可开始自由制作，按你的实际工艺完成。</p>'}</div>
  ${r.note?`<div class="detail-section"><h2>制作笔记</h2><p class="recipe-note">${esc(r.note)}</p></div>`:''}${/^https?:\/\//i.test(r.source)?`<div class="detail-section"><a class="source-link" href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${I('link',18)} 原文链接 ${I('upRight',14)}</a></div>`:''}</section>
  <aside class="detail-aside"><div class="cost-panel"><div class="cost-top"><span class="eyebrow">COST ANALYSIS</span><span class="cost-icon">${I('calc',24)}</span></div><span class="cost-label">${reference?'已知食材及补充成本':c.hasRange?'预估成本区间':'预估总成本'}</span><div class="cost-number">${totalCostHTML(c,'total')}</div><span class="cost-note ${reference?'warning':''}">${reference?(c.rows.length?'有 '+c.missing.length+' 项待确认价格或规格，仅统计已知成本':'尚未填写食材，无法核算完整成本'):c.hasRange||c.approximate?costExplanation(c):'按当前价格库估算'}</span><div class="cost-metrics"><div><small>单份成本</small><strong>${unitCostText(c)}</strong></div><div><small>毛利率</small><strong>${percentRange(c)}</strong></div></div><div class="cost-breakdown"><h3>${c.hasRange?'食材占比 · 按成本下限':reference?'已计价食材占比':'食材占比'}</h3>${c.rows.filter(x=>x.cost!==null).sort((a,b)=>b.cost-a.cost).slice(0,6).map((x,i)=>{const share=c.raw>0?x.cost/c.raw*100:0;return `<div class="bar-row"><div><span><i class="bar-dot" style="background:${colors[i%6]}"></i>${esc(x.name)}</span><span class="bar-values"><small>${share.toFixed(1)}%</small><strong>${moneyRange(x.cost,x.costMax)}</strong></span></div><span class="bar-track" role="img" aria-label="${esc(x.name)}占已计价食材成本 ${share.toFixed(1)}%"><i style="width:${share}%;background:${colors[i%6]}"></i></span></div>`}).join('')||'<p class="footnote">暂无已知成本。</p>'}${c.loss||c.packaging?`<div class="cost-split"><span>损耗及包装</span><strong>${moneyRange(c.loss+c.packaging,c.lossMax+c.packaging)}</strong></div>`:''}</div></div></aside></div>`,`<div class="footer-cost"><span>${reference?'已知成本':c.hasRange?'成本区间':'总成本'}</span><strong>${totalCostHTML(c,'footer-total')}</strong></div>${btn(canCook(r)?'开始制作':r.seed?'保存到我的配方':'补充配方',canCook(r)?'cook':r.seed?'copy-recipe':'edit-recipe',canCook(r)?'play':r.seed?'copy':'edit','dark save-button','data-id="'+r.id+'"')}`,'screen',detailMenu(r))}
function detailMenu(r){const key='data-id="'+r.id+'"';return `<details class="detail-menu"><summary class="icon-btn" aria-label="更多配方操作">${I('more',22)}</summary><div class="detail-menu-pop" role="group" aria-label="配方操作">${btn(r.seed?'保存到我的配方':'编辑配方',r.seed?'copy-recipe':'edit-recipe',r.seed?'copy':'edit','menu-action',key)}${btn('分享配方文本','share-recipe','share','menu-action',key)}${btn('导出此配方','export-recipe','download','menu-action',key)}${!r.seed?btn('删除配方','delete-recipe','trash','menu-action danger',key):mayManageShared()?btn('编辑共享配方','shared-edit','edit','menu-action',key)+btn('删除共享配方','shared-delete','trash','menu-action danger',key):''}</div></details>`}
function priceDetailDialog(){const i=overlay.index,p=state.prices[i];if(!p)return dialogFrame('材料不存在','','<p>请返回价格库。</p>');const related=state.recipes.filter(r=>r.ingredients.some(x=>lookupPrice(x.name,state.prices,r)?.name===p.name));return dialogFrame(p.name,p.group,`<div class="price-detail-hero">${priceArt(p.group,35)}<div><small>当前单价</small><strong>¥${displayQty(p.unitPrice)}</strong><span>/ ${esc(p.unit)}</span></div></div><div class="detail-info"><div><span>采购规格</span><strong>${esc(p.spec||'未填写')}</strong></div><div><span>来源</span><strong>${esc(p.source||'未填写')}</strong></div><div><span>产地</span><strong>${esc(p.origin||'未填写')}</strong></div><div><span>更新时间</span><strong>${esc(p.updatedAt||'未填写')}</strong></div><div><span>关联个人配方</span><strong>${related.length} 份</strong></div></div><p class="footnote">修改采购价格后，个人配方的相关成本会实时重新计算。</p>${related.length?related.map(recipeRow).join(''):''}`,`${btn('编辑价格','edit-price','edit','dark wide','data-index="'+i+'"')}`)}
function priceFormDialog(){const p=priceEditIndex>=0?state.prices[priceEditIndex]:null;return dialogFrame(p?'编辑采购价格':'添加原材料价格','填写真实采购价，自动换算为单位价格',`<form id="priceForm" class="price-form"><label class="form-field"><span>材料名称 *</span><input name="name" required value="${esc(p?.name||'')}" placeholder="例如：低筋面粉"></label><label class="form-field"><span>分类</span><input name="group" value="${esc(p?.group||'自定义')}" list="priceGroups" placeholder="材料分类"><datalist id="priceGroups">${[...new Set(state.prices.map(x=>x.group))].map(g=>`<option value="${esc(g)}"></option>`).join('')}</datalist></label><div class="two-fields"><label class="form-field"><span>采购总价（元）*</span><input name="total" required type="number" min="0" step="any" value="${p?.unitPrice??''}" inputmode="decimal"></label><label class="form-field"><span>采购数量 *</span><input name="quantity" required type="number" min="0.001" step="any" value="1" inputmode="decimal"></label></div><label class="form-field"><span>采购单位</span><select name="unit">${unitOptions(p?.unit||'千克(kg)')}</select></label><div class="price-preview"><span>换算单价</span><strong id="pricePreview">${p?money(p.unitPrice):'—'}</strong></div><label class="form-field"><span>规格（选填）</span><input name="spec" value="${esc(p?.spec||'')}" placeholder="例如：500g/袋"></label><label class="form-field"><span>备注 / 供应商</span><input name="source" value="${esc(p?.source||'自定义采购价格')}"></label></form>${p?`<button class="text-link danger-text" data-action="delete-price" data-index="${priceEditIndex}">${I('trash',17)} 删除该价格记录</button>`:''}`,`${btn('保存价格','save-price','check','dark wide')}`)}
function globalSearchDialog(){return dialogFrame('搜索','查找配方、食材和价格',`<div class="search-field modal-search">${I('search',21)}<input id="globalQuery" type="search" aria-label="全局搜索" placeholder="试试「巧克力」「鸡蛋」" value="${esc(overlay.q||'')}"></div><div id="globalResults">${searchResults(overlay.q||'')}</div>`)}
function searchResults(q){if(!q.trim())return `<div class="empty-card compact-empty"><span class="empty-icon">${I('search',28)}</span><p>搜索你的配方、精选配方和材料报价</p></div>`;const rr=allRecipes().filter(r=>matches(r,q)).slice(0,8),pp=state.prices.map((p,i)=>({p,i})).filter(({p})=>norm(p.name).includes(norm(q))).slice(0,6);return `${rr.length?'<h3 class="small-heading">配方</h3>'+rr.map(recipeRow).join(''):''}${pp.length?'<h3 class="small-heading">原材料</h3>'+pp.map(({p,i})=>`<button class="setting-row" data-action="price-detail" data-index="${i}"><span class="setting-icon">${I('box',20)}</span><span><strong>${esc(p.name)}</strong><small>${money(p.unitPrice)} / ${esc(p.unit)}</small></span>${I('chevron',17)}</button>`).join(''):''}${!rr.length&&!pp.length?'<p class="footnote">没有匹配的结果。</p>':''}`}
function shoppingDialog(){return dialogFrame('采购清单','从配方自动汇总食材，逐项勾选',`<div class="shopping-summary"><strong>${state.shopping.filter(x=>!x.done).length} 项待采购</strong><small>${state.shopping.filter(x=>x.done).length} 项已完成</small></div>${state.shopping.length?state.shopping.map(x=>`<div class="shopping-row ${x.done?'done':''}"><label><input type="checkbox" data-shopping-id="${x.id}" ${x.done?'checked':''}><span class="custom-check">${I('check',17)}</span><span><strong>${esc(x.name)}</strong><small>${displayQty(x.amount)} ${esc(x.unit)}</small></span></label>${iconBtn('close','remove-shopping','删除采购项','data-id="'+x.id+'"')}</div>`).join(''):'<div class="empty-card"><span class="empty-icon">'+I('shopping',30)+'</span><strong>还没有采购项目</strong><p>在配方详情中加入采购清单。</p></div>'}`,`${btn('清除已完成','clear-shopping','trash','secondary')}${btn('导出清单','export-shopping','download','dark')}`)}
function historyDialog(){return dialogFrame('价格变动','本地采购价格修改记录',state.priceHistory.length?state.priceHistory.slice(0,60).map(h=>`<div class="history-row"><span class="setting-icon tone-${h.after>h.before?'pink':'mint'}">${I(h.after>h.before?'upRight':'arrowDown',20)}</span><span><strong>${esc(h.name)}</strong><small>${esc(h.at.slice(0,10))} · ${esc(h.unit)}</small></span><div><small>${h.before===null?'新增':money(h.before)}</small><strong>${money(h.after)}</strong></div></div>`).join(''):'<div class="empty-card"><span class="empty-icon">'+I('clock',31)+'</span><strong>尚无价格变动</strong><p>修改采购价后在这里查看记录。</p></div>')}
function cookStepCard(step,i,r,prep,f){return `<article class="cook-step ${prep?'prep-step':''} ${cookDone.has(i)?'done':''} ${i===cookIndex?'current':''}" data-cook-index="${i}"><div class="cook-step-top"><span class="cook-step-number">${String(i+1).padStart(2,'0')}</span><span class="cook-status">${cookStatus(r,i,cookDone.has(i))}</span></div><h3>${prep?esc(step.name):esc(step)}</h3>${prep?`<span class="prep-quantity">${esc(formatIngredientAmount(step.amount,step.unit,f))}</span>`:''}${btn(cookButton(r,cookDone.has(i)),'cook-step',cookDone.has(i)?'checkCircle':'check',cookDone.has(i)?'secondary compact':'dark compact','data-index="'+i+'" aria-pressed="'+cookDone.has(i)+'"')}</article>`}
function cookIngredientGroups(r,prep,f){
 const groups=groupIngredients(r.ingredients);
 if(!prep)return groups.length>1?`<details class="cook-ingredient-reference"><summary>备料清单 · ${groups.length} 组</summary>${groups.map((g,i)=>`<section class="cook-group-reference">${groupHeading(g,i)}${g.entries.map(({row})=>`<div><span>${esc(row.name)}</span><strong>${esc(formatIngredientAmount(row.amount,row.unit,f))}</strong></div>`).join('')}</section>`).join('')}</details>`:'';
 if(groups.length===1&&groups[0].name==='食材')return r.ingredients.map((step,i)=>cookStepCard(step,i,r,true,f)).join('');
 return groups.map((g,i)=>`<section class="cook-ingredient-group">${groupHeading(g,i)}${g.entries.map(({row,index})=>cookStepCard(row,index,r,true,f)).join('')}</section>`).join('');
}
function cookDialog(){
 const r=findRecipe(overlay.id);if(!canCook(r))return dialogFrame('制作模式','','<p>此配方没有食材或制作步骤。</p>');
 const count=cookCount(r),done=cookDone.size,prep=ingredientMode(r),f=overlay.factor||1;
 return dialogFrame('制作模式',r.name,`<div class="cook-journey ${prep?'prep-journey':'step-journey'}"><div class="cook-sticky"><div class="cook-sticky-top"><span class="eyebrow">${prep?'自由制作 · 食材清单':'YOUR COOKING JOURNEY'}</span><strong id="cookCount">${done} / ${count} 已完成</strong></div><div class="cook-meter" role="progressbar" aria-label="制作进度" aria-valuenow="${done}" aria-valuemax="${count}"><i style="transform:scaleX(${done/count})"></i></div></div><div class="cook-intro"><div class="eyebrow">PREPARE · ${displayQty(overlay.factor||1)}×</div><h2>${prep?'备好食材，做出好味道。':'每一步，都是好味道。'}</h2><p>${prep?'这份配方只有食材清单，没有记录工艺。按倍数称量、勾选备料，再按照自己的方法完成制作。':'向下滑动查看制作过程。完成一步就打勾，随时可以返回查看或使用计时器。'}</p><div class="cook-timer"><span class="setting-icon">${I('clock',25)}</span><div><span>烹饪计时</span><strong id="timerDisplay">${formatTime(timerRemaining)}</strong></div>${btn(activeTimer?'暂停':timerRemaining?'继续':'5 分钟',activeTimer?'timer-pause':'timer-start',activeTimer?'pause':'play','secondary compact')}</div><div class="timer-quick">${btn('+1 分钟','timer-add','plus','secondary compact')}${btn('重置','timer-reset','clock','secondary compact')}</div></div><div class="cook-steps">${prep?cookIngredientGroups(r,true,f):cookIngredientGroups(r,false,f)+r.steps.map((step,i)=>cookStepCard(step,i,r,false,f)).join('')}</div><p class="cook-finish-note">${cookNote(r,done)}</p></div>`,`${btn('上一步','cook-prev','arrow','secondary',cookIndex===0?'disabled':'')}${btn(cookNextLabel(r,done),'cook-next',done===count||!prep&&cookIndex===count-1?'check':'chevron','dark')}`,'screen')
}
function syncCook(scrollToStep=false){
 const r=findRecipe(overlay.id);if(!r)return;
 // Update existing elements rather than replacing the scrolling journey.
 const steps=modal.querySelectorAll('.cook-step');if(!steps.length){renderOverlay();return}
 const count=cookCount(r),done=cookDone.size;
 for(const el of steps){const i=Number(el.dataset.cookIndex),completed=cookDone.has(i);el.classList.toggle('done',completed);el.classList.toggle('current',i===cookIndex);el.querySelector('.cook-status').textContent=cookStatus(r,i,completed);const b=el.querySelector('[data-action="cook-step"]');b.className='btn '+(completed?'secondary compact':'dark compact');b.setAttribute('aria-pressed',String(completed));b.innerHTML=I(completed?'checkCircle':'check',18)+'<span>'+cookButton(r,completed)+'</span>'}
 const meter=modal.querySelector('.cook-meter');meter?.setAttribute('aria-valuenow',String(done));if(meter)meter.querySelector('i').style.transform='scaleX('+done/count+')';const counter=$('#cookCount');if(counter)counter.textContent=done+' / '+count+' 已完成';
 const prev=modal.querySelector('[data-action="cook-prev"]'),next=modal.querySelector('[data-action="cook-next"]');if(prev)prev.disabled=cookIndex===0;if(next)next.innerHTML=I(done===count||!ingredientMode(r)&&cookIndex===count-1?'check':'chevron',18)+'<span>'+cookNextLabel(r,done)+'</span>';
 const note=modal.querySelector('.cook-finish-note');if(note)note.textContent=cookNote(r,done);
 if(scrollToStep)modal.querySelector('[data-cook-index="'+cookIndex+'"]')?.scrollIntoView({behavior:motionAllowed()?'smooth':'auto',block:'center'});
}
const awardImage=(kelas='')=>asset('brand/yunzai-achievement')?`<img class="${kelas}" src="${asset('brand/yunzai-achievement')}" alt="云仔珐琅荣誉徽章" decoding="async">`:I('medal',44);
const milestoneDate=m=>new Date(m.at).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'});
function milestoneEntry(m,index){const r=findRecipe(m.recipeId);return `<button class="milestone-entry" data-action="milestone-view" data-id="${esc(m.id)}"><span class="milestone-thumb">${r?coverHTML(r,'small-cover'):awardImage('badge-small')}</span><span class="milestone-entry-copy"><strong>${esc(m.name)}</strong><small>${esc(milestoneDate(m))} · ${milestoneLabel(m)}</small></span><span class="milestone-entry-badge">${awardImage('badge-small')}</span><span class="milestone-number">${String(index).padStart(2,'0')}</span>${I('chevron',16)}</button>`}
function milestoneHistory(){const count=state.milestones.length,rows=state.milestones.slice(0,4);return `<section class="achievement-section"><div class="section-head achievement-heading"><div><span class="eyebrow">YOUR ACHIEVEMENTS</span><h2>制作里程碑</h2><p>每一次完成，都是值得珍藏的回忆。</p></div>${count?btn('全部','milestone-all','chevron','secondary compact'):''}</div><button class="achievement-hero ${count?'earned':'unearned'}" data-action="${count?'milestone-all':'go-discover'}"><div><span class="eyebrow">YUNZAI · COLLECTION</span><h3>热爱收藏家</h3><strong>${count}<small> 次完成</small></strong><p>${count?'每一步都让你更接近理想的味道。':'完成第一份配方，解锁原创云仔徽章。'}</p><span class="award-action">${count?'查看荣誉记录':'去开始制作'} ${I('chevron',15)}</span></div><div class="achievement-art">${awardImage('achievement-badge')}</div></button>${rows.length?`<div class="timeline-heading"><span>最近的制作记录</span><small>最近 ${rows.length} 次</small></div><div class="milestone-list">${rows.map((m,i)=>milestoneEntry(m,count-i)).join('')}</div>`:''}</section>`}
function milestoneListDialog(){const n=state.milestones.length;return dialogFrame('荣誉收藏','每一次制作，都是自己的成就',`<div class="milestone-modal-intro">${awardImage('badge-medium')}<div><span class="eyebrow">YUNZAI · COLLECTION</span><h2>累计 ${n} 次制作</h2><p>${n?'点击记录，重温完成的那一刻。':'还没有制作记录，去解锁第一个徽章吧。'}</p></div></div>${n?state.milestones.map((m,i)=>milestoneEntry(m,n-i)).join(''):btn('探索配方','go-discover','compass','dark wide')}`,'','screen')}

function milestoneDialog(){
 const m=overlay.record,r=findRecipe(m.recipeId),particles=Array.from({length:18},(_,i)=>{const a=i*Math.PI*2/18,d=110+(i%3)*25;return `<i style="--dx:${Math.round(Math.cos(a)*d)}px;--dy:${Math.round(Math.sin(a)*d)}px;--r:${i*47}deg;--delay:${(i%4)*28}ms;--sz:${i%3===0?6:4}px"></i>`}).join('');
 return `<div class="overlay-backdrop award-overlay" data-action="dismiss"><article class="award-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="award-title"><span class="award-orbit" aria-hidden="true"><span class="award-orbit-bloom"><span class="award-orbit-halo"></span></span><span class="award-orbit-rim"></span></span><div class="award-line"></div><div class="award-emblem"><div class="award-particles" aria-hidden="true">${particles}</div>${awardImage('award-medal')}</div><div class="award-kicker">ACHIEVEMENT UNLOCKED <span>·</span> NO. ${String(Math.max(1,state.milestones.length-state.milestones.findIndex(x=>x.id===m.id))).padStart(2,'0')}</div><h1 id="award-title">制作达成</h1><p class="award-copy">每一次用心，都值得被记录。</p><div class="award-recipe">${r?coverHTML(r):''}<div><strong title="${esc(m.name)}">${recipeTitleHTML(m.name)}</strong><small>${milestoneLabel(m)} · ${displayQty(m.factor)}×</small><small>${esc(new Date(m.at).toLocaleDateString('zh-CN'))}</small></div><span class="award-check">${I('check',18)}</span></div><button class="award-collect" data-action="${overlay.review?'milestone-all':'close'}">${I('check',18)} ${overlay.review?'返回荣誉收藏':'收下成就'}</button><div class="award-line bottom"></div></article></div>`
}
function completeCook(){
 if(cookCompleting||overlay?.type!=='cook')return;const r=findRecipe(overlay.id);if(!canCook(r)||cookDone.size!==cookCount(r))return;
 cookCompleting=true;stopTimer();const m={id:id(),recipeId:r.id,name:r.name,factor:overlay.factor||1,mode:ingredientMode(r)?'ingredients':'steps',stepCount:r.steps.length,ingredientCount:ingredientMode(r)?r.ingredients.length:0,at:new Date().toISOString()};state.milestones.unshift(m);state.milestones=state.milestones.slice(0,200);persist();
 const current=overlay;const finish=()=>{cookCompleting=false;if(overlay!==current)return;makeOverlay('milestone',{record:m});renderMain();playMotion(modal.querySelector('.award-card'),[{transform:'scale(.82)',opacity:0},{transform:'scale(1.025)',opacity:1,offset:.76},{transform:'scale(1)',opacity:1}],{duration:450})};
 const el=modal.querySelector('.cook-journey');const anim=playMotion(el,[{transform:'scale(1)',opacity:1},{transform:'scale(.96)',opacity:.62}],{duration:150,fill:'forwards'});if(anim)anim.finished.then(finish,finish);else finish()
}

const formatTime=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.max(0,s)%60).padStart(2,'0');
function stopTimer(){if(activeTimer){clearInterval(activeTimer);activeTimer=null}timerRemaining=0;timerEnd=0}
function startTimer(){if(activeTimer)return;if(!timerRemaining)timerRemaining=300;timerEnd=Date.now()+timerRemaining*1000;activeTimer=setInterval(()=>{timerRemaining=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));let el=$('#timerDisplay');if(el)el.textContent=formatTime(timerRemaining);if(!timerRemaining){clearInterval(activeTimer);activeTimer=null;toast('计时结束，查看制作状态');renderOverlay()}},250);renderOverlay()}
function authDialog(){
 const mode=overlay.mode||'signin',signup=mode==='signup',verify=mode==='verify',offline=location.protocol==='file:';
 return dialogFrame(verify?'查收验证邮件':signup?'注册云享谱':'欢迎回来','你的配方，在每一台设备上都在',`<div class="auth-intro"><span class="auth-brand">${asset('brand/yunzai-launch')?`<img src="${asset('brand/yunzai-launch')}" alt="">`:brand()}</span><h2>${verify?'再一步，就可以开始。':signup?'开启你的云端厨房':'登录云享谱账号'}</h2><p>${verify?'若邮箱可用于注册，请打开收到的验证邮件，完成验证后返回登录。': '登录后可在不同设备管理独立的 Next 账号数据。'}</p></div>${offline?`<div class="auth-offline"><p>独立 HTML 支持访客模式。请通过在线版进行登录与注册。</p><a class="btn dark wide" href="${NEXT_SITE_URL}" target="_blank" rel="noopener">打开在线版 ${I('upRight',18)}</a></div>`:verify?`<div class="auth-form">${btn('返回登录','auth-mode','arrow','dark wide','data-mode="signin"')}</div>`:`<div class="auth-segment"><button data-action="auth-mode" data-mode="signin" aria-pressed="${!signup}">登录</button><button data-action="auth-mode" data-mode="signup" aria-pressed="${signup}">注册</button></div><form id="authForm" class="auth-form" autocomplete="on"><label class="form-field"><span>邮箱</span><input id="authEmail" type="email" name="email" autocomplete="email" placeholder="your@email.com" required maxlength="254"></label>${signup?`<label class="form-field"><span>昵称（可选）</span><input name="name" maxlength="30" autocomplete="nickname" placeholder="你的称呼"></label>`:''}<label class="form-field"><span>密码</span><span class="password-field"><input id="authPassword" name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" required minlength="${signup?8:1}" placeholder="${signup?'至少 8 位':'输入密码'}"><button type="button" class="password-toggle" data-action="toggle-password" aria-label="显示密码" aria-pressed="false">${I('eye',21)}</button></span></label><label class="remember-session"><input type="checkbox" id="rememberSession" name="remember" ${sessionPersistence()?'checked':''}><span>自动登录</span><small>保持当前设备登录状态</small></label><div class="auth-error" id="authError" role="status">${esc(authProblem)}</div><button class="btn dark wide" type="submit" data-action="auth-submit">${signup?'注册账号':'登录'} ${I('chevron',18)}</button><p class="footnote">${signup?'注册后按邮件提示验证邮箱；已有旧版账号可以直接登录。':'没有账号？切换上方注册。密码只发送给 Supabase 认证服务。'}</p></form>`}`,'','sheet')
}
function accountDialog(){
 if(!activeUser)return authDialog();
 return dialogFrame('账号中心','独立 Next 云端空间',`<div class="account-dialog-profile"><span class="avatar">${avatarHTML()}</span><div><h2>${esc(userName())}</h2><p>${esc(activeUser.email||'已登录')}</p></div></div>${accountSyncCard()}${settingRow('edit','编辑资料','更换昵称和头像','edit-profile')}${settingRow('download','导出备份','保存此账号当前数据','backup')}${settingRow('logout','退出登录','保留未同步的本机缓存','auth-logout')}`)
}
function profileDialog(){
 const choices=[['yunzai','云仔'],['hero','烘焙'],['explore','灵感'],['launch','你好'],['initial','姓名']];
 return dialogFrame('编辑个人资料',activeUser?'资料保存在独立账号空间':'本机访客资料',`<div class="avatar-editor"><span class="avatar profile-preview">${avatarHTML()}</span><label class="text-link avatar-upload-label">${I('camera',18)} 上传照片<input id="profileAvatarUpload" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><div class="avatar-choices">${choices.map(([value,label])=>{const key=({yunzai:'brand/app-icon',hero:'brand/yunzai-hero',explore:'brand/yunzai-explore',launch:'brand/yunzai-launch'})[value];return `<button class="avatar-choice ${profileAvatarDraft===value?'chosen':''}" data-action="avatar-choice" data-avatar="${value}" aria-label="${label}" aria-pressed="${profileAvatarDraft===value}">${key&&asset(key)?`<img src="${asset(key)}" alt="">`:I('user',23)}</button>`}).join('')}</div></div><label class="form-field"><span>昵称</span><input id="profileName" value="${esc(state.profile.name)}" maxlength="30" placeholder="你希望被怎样称呼"></label>`,btn('保存资料','save-profile','check','dark wide'))
}
function updateAvatarDraft(value){
 profileAvatarDraft=validAvatar(value);const src=profileAvatarDraft.startsWith('data:')?profileAvatarDraft:asset(({yunzai:'brand/app-icon',hero:'brand/yunzai-hero',explore:'brand/yunzai-explore',launch:'brand/yunzai-launch'})[profileAvatarDraft]||'');const prev=modal.querySelector('.profile-preview');if(prev)prev.innerHTML=src?`<img src="${esc(src)}" alt="">`:I('user',32);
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
 case 'about':return dialogFrame('关于云享谱 Next','你的专属食谱工作台',`<div class="about-card">${brand()}<h2>云享谱</h2><p>记录配方，算清成本。让下厨成为更自在的一件事。</p></div><div class="detail-info"><div><span>数据</span><strong>访客本机 · 云账号独立隔离</strong></div><div><span>原材料参考价</span><strong>${activePriceCount()} 种参考材料</strong></div><div><span>精选配方</span><strong>${sharedRecipes.length} 份</strong></div><div><span>网络</span><strong>Supabase 账号 · Next 专用工作区</strong></div></div>`);
 case 'install':return dialogFrame('添加到主屏幕','像 App 一样使用云享谱',`<div class="choice-row static"><span class="choice-icon tone-mint">${I('download',27)}</span><span><strong>浏览器安装</strong><small>Chrome / Edge：地址栏安装图标或菜单里的安装应用。</small></span></div><div class="choice-row static"><span class="choice-icon tone-pink">${I('share',27)}</span><span><strong>iPhone / iPad</strong><small>用 Safari 打开 HTTPS 地址，分享 → 添加到主屏幕。</small></span></div><p class="footnote">独立 HTML 文件可直接打开；浏览器 PWA 安装需要 localhost 或 HTTPS。备份可在设备间导入。</p>`,installPrompt?btn('安装应用','do-install','download','dark wide'):'');
 case 'backup-import':return dialogFrame('导入数据','确认合并到当前工作区',`<div class="import-hero">${I('file',27)}<h3>已识别 ${overlay.backup.recipes.length} 份配方</h3><p>另包含 ${overlay.backup.prices.length} 条价格记录。</p></div>${overlay.backup.prices.length?`<label class="check-label"><input id="includePrices" type="checkbox"><span>同时合并价格库（更新同名材料）</span></label>`:''}<p class="footnote">重复配方会按内容合并；收藏、采购和制作里程碑随备份恢复。勾选后才更新同名价格。</p>`,btn('确认导入','confirm-import','download','dark wide'));
 case 'confirm':return dialogFrame(overlay.title,'请确认',`<div class="confirm-body"><span class="empty-icon pink">${I('info',28)}</span><p>${esc(overlay.message)}</p></div>`,`${btn('取消','close','', 'secondary')}${btn(overlay.label||'确认','confirm-action','check',overlay.danger?'danger-solid':'dark')}`);
 default:return dialogFrame('云享谱','','<p>暂无内容</p>')
 }}
function renderOverlay(force=false){
 if(!overlay){app.inert=false;modal.innerHTML='';document.body.classList.remove('modal-open');return}
 document.body.classList.add('modal-open');const changed=force||overlay.type!==renderedOverlay;const previous=changed?null:numberSnapshot(modal),scroll=changed?0:modal.querySelector('.dialog-scroll')?.scrollTop||0;
 const old=modal.querySelector('.overlay-backdrop'),oldDialog=modal.querySelector('.dialog');stopReveal(modal);
 const html=({create:createDialog,textImport:textImportDialog,editor:editorDialog,detail:detailDialog,priceDetail:priceDetailDialog,priceForm:priceFormDialog,globalSearch:globalSearchDialog,shopping:shoppingDialog,history:historyDialog,cook:cookDialog,milestone:milestoneDialog,pack:packDialog}[overlay.type]||otherDialog)();
 // Keep the actual backdrop and dialog on updates, avoiding backdrop flicker.
 if(overlay.type!=='milestone'&&old?.matches?.('.overlay-backdrop')&&oldDialog?.matches?.('.dialog')&&document.createElement){
  const template=document.createElement('template');template.innerHTML=html;const incoming=template.content.querySelector('.dialog');cancelMotion(old);cancelMotion(oldDialog);old.style.pointerEvents='';oldDialog.className=incoming.className;if(!changed&&overlay.type==='detail'){for(const sel of ['.scaling-card','.ingredient-list','.cost-panel','.footer-cost']){const target=oldDialog.querySelector(sel),next=incoming.querySelector(sel);if(target&&next)target.innerHTML=next.innerHTML}}else oldDialog.innerHTML=incoming.innerHTML;
 }else modal.innerHTML=html;
 const el=modal.querySelector('.dialog-scroll');if(el)el.scrollTop=scroll;renderedOverlay=overlay.type;
 if(overlay.type==='milestone'){const card=modal.querySelector('.award-card');card?.addEventListener?.('pointermove',e=>{if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;const b=card.getBoundingClientRect();if(!b.width||!b.height)return;card.style.setProperty('--award-light-x',Math.max(0,Math.min(100,(e.clientX-b.left)/b.width*100))+'%');card.style.setProperty('--award-light-y',Math.max(0,Math.min(100,(e.clientY-b.top)/b.height*100))+'%')},{passive:true})}
 prepareImages(modal);if(overlay.type==='pack'){const current=overlay;if(current.sealed||!packDeck().length)bindPackTear(modal,handoff=>{if(overlay===current)actions['pack-tear'](handoff);else handoff?.dispose?.()});else{bindPackInteractions(modal,current.returnCard);if(current.reveal){const handoff=current.packHandoff;delete current.packHandoff;playPackReveal(modal,()=>{if(overlay===current)current.reveal=false},handoff)}}}animateNumbers(modal,previous,numberFormats,changed&&overlay.type==='detail');
 if(changed){const dialog=modal.querySelector('.dialog');playMotion(dialog,[{opacity:.72},{opacity:1}],{duration:210});revealIn(modal,el?.matches?.('.dialog-scroll')?el:null)}
}

function closeCurrentOverlay(){if(overlay?.type==='detail'&&overlay.fromPack){makeOverlay('pack',{returnCard:overlay.id});return}closeOverlay()}
function openDetail(rid,fromPack=false){const r=findRecipe(rid);if(!r){toast('找不到此配方','warn');return}state.recent=[rid,...state.recent.filter(x=>x!==rid)].slice(0,20);persist(false);makeOverlay('detail',{id:rid,factor:1,fromPack})}
async function saveDraft(){if(!draft?.name.trim()){toast('请填写配方名称','warn');modal.querySelector('[data-draft="name"]')?.focus();return}const normalized=normalizeRecipe({...draft,updatedAt:new Date().toISOString()},{id:draft.id});if(!normalized)return;if(sharedEditor){if(await writeShared(normalized)){clearTimeout(draftTimer);draft=null;sharedEditor=false;page='discover';renderMain();makeOverlay('detail',{id:normalized.id,factor:1});toast('共享配方已发布')}return}const prior=clone(state),idx=state.recipes.findIndex(x=>x.id===normalized.id);if(idx>=0)state.recipes[idx]=normalized;else state.recipes.unshift(normalized);state.draft=null;state.recent=[normalized.id,...state.recent.filter(x=>x!==normalized.id)];if(!persist()){state=prior;return}clearTimeout(draftTimer);draft=null;page='recipes';recipeTab='all';filter.recipes='全部';query.recipes='';renderMain();makeOverlay('detail',{id:normalized.id,factor:1});toast('配方已保存')}
function download(filename,data,type='application/json'){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copyText(s){try{await navigator.clipboard.writeText(s);return true}catch{let ta=document.createElement('textarea');ta.value=s;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();let ok=document.execCommand('copy');ta.remove();return ok}}
function confirmAction(title,message,callback,label='确认',danger=false){makeOverlay('confirm',{title,message,callback,label,danger})}
function priceFormValue(){let f=$('#priceForm');if(!f)return null;let d=Object.fromEntries(new FormData(f)),total=qty(d.total),amount=qty(d.quantity);return {d,total,amount,unitPrice:total!==null&&amount>0?total/amount:null}}
function savePrice(){let f=$('#priceForm');if(!f?.reportValidity())return;let {d,unitPrice}=priceFormValue();if(unitPrice===null||!d.name.trim()){toast('请填写有效的材料名称和采购规格','warn');return}let original=priceEditIndex>=0?state.prices[priceEditIndex]:null;const duplicate=state.prices.findIndex(p=>norm(p.name)===norm(d.name));if(duplicate>=0&&duplicate!==priceEditIndex){toast('已有同名材料，请在原记录中编辑','warn');return}let unit=unitName(d.unit),kind=['克(g)','千克(kg)','毫升(ml)','升(L)'].includes(unit)?'weight':'piece';const p=normalizePrice({name:d.name,group:d.group,unit,unitPrice,kind,yuanPerKg:unit==='克(g)'?unitPrice*1000:unit==='千克(kg)'?unitPrice:(original?.unit===unit&&original.yuanPerKg!=null&&original.unitPrice>0?original.yuanPerKg*unitPrice/original.unitPrice:null),spec:d.spec||d.quantity+' '+unit,source:d.source||'自定义采购价格',updatedAt:new Date().toISOString().slice(0,10),origin:original?.origin||''});let old=clone(state);if(priceEditIndex>=0)state.prices[priceEditIndex]=p;else state.prices.push(p);state.priceHistory.unshift({name:p.name,before:original?.unitPrice??null,after:p.unitPrice,unit,purchase:unit,at:new Date().toISOString()});if(!persist()){state=old;return}page='prices';filter.prices='全部';query.prices='';renderMain();makeOverlay('priceDetail',{index:state.prices.indexOf(p)});toast('价格已更新，相关配方自动重算')}
async function coverUpload(file){if(!file)return;if(file.size>20*1024*1024){toast('请选择 20 MB 以内的图片','warn');return}try{const url=URL.createObjectURL(file);let im=new Image();im.src=url;await im.decode();let scale=Math.min(1,900/Math.max(im.width,im.height)),canvas=document.createElement('canvas');canvas.width=Math.round(im.width*scale);canvas.height=Math.round(im.height*scale);canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);draft.cover=canvas.toDataURL('image/webp',.8);URL.revokeObjectURL(url);renderOverlay();updateDraftCost();toast('已添加封面')}catch{toast('无法读取这张图片，请尝试 JPEG 或 PNG','warn')}}
const actions={
 'pack-open':()=>makeOverlay('pack'),
 'pack-tear':handoff=>{if(overlay?.type!=='pack'||overlay.reveal||(!overlay.sealed&&packDeck().length)){handoff?.dispose?.();return}const cards=drawRecipePack(sharedRecipes,5,packDeckIds);if(!cards.length){handoff?.dispose?.();toast('暂时没有可抽取的食谱','warn');return}packDeckIds=cards.map(r=>r.id);packRound++;if(handoff?.engine){overlay={type:'pack',reveal:true,packHandoff:handoff};renderOverlay(false)}else makeOverlay('pack',{reveal:true});const cta=app.querySelector('.pack-home-cta');if(cta)cta.innerHTML='查看灵感卡 '+I('chevron',16)},
 'pack-again':()=>{if(overlay?.type==='pack'&&!overlay.reveal&&!overlay.sealed&&packDeck().length)makeOverlay('pack',{sealed:true})},
 'pack-detail':e=>{if(overlay?.type==='pack'&&!overlay.reveal&&!overlay.sealed)openDetail(e.dataset.id,true)},
 navigate:e=>openPage(e.dataset.page),
 'go-home':()=>openPage('home'),'go-recipes':()=>{recipeTab='all';openPage('recipes')},'go-prices':()=>openPage('prices'),'go-discover':()=>openPage('discover'),
 'go-favorites':()=>{recipeTab='favorites';filter.recipes='全部';query.recipes='';openPage('recipes')},
 create:()=>makeOverlay('create'),
 'manual-create':()=>openEditor(),
 'resume-draft':()=>openEditor(null,true),
 'open-text-import':()=>makeOverlay('textImport'),
 'ocr-pick':()=>{if(!ocrTask)$('#ocrImage')?.click()},
 'ocr-cancel':()=>cancelOCR(),
 'parse-text':()=>{if(ocrTask)return;const text=$('#pasteInput')?.value||'';if(!text.trim()){toast('请先粘贴食谱内容','warn');return}sharedEditor=false;const {unrecognized,...recipe}=parseRecipeText(text);draft=recipe;makeOverlay('editor',{importUnrecognized:unrecognized});toast('已识别 '+draft.ingredients.filter(i=>i.name).length+' 项食材'+(groupIngredients(draft.ingredients).length>1?'（'+groupIngredients(draft.ingredients).length+' 组）':'')+'、'+draft.steps.length+' 条步骤'+(unrecognized.length?' · '+unrecognized.length+' 行待核对':''))},
 detail:e=>openDetail(e.dataset.id),
 close:()=>closeCurrentOverlay(),
 dismiss:e=>{if(e===event.target)closeOverlay()},
 favorite:e=>{let rid=e.dataset.id;if(favored(rid)){state.favorites=state.favorites.filter(x=>x!==rid);toast('已取消收藏')}else{state.favorites.unshift(rid);toast('已收藏配方')}persist(false);const selected=favored(rid);if(page==='home'||page==='me'||(page==='recipes'&&recipeTab==='favorites'))renderMain();
 for(const b of document.querySelectorAll?.('[data-action="favorite"]')||[]){if(b.dataset.id!==rid)continue;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',selected?'取消收藏':'收藏配方');spring(b.querySelector('svg')||b)}},
 filter:e=>{filter[e.dataset.key]=e.dataset.value;renderMain()},
 'recipe-tab':e=>{recipeTab=e.dataset.tab;filter.recipes='全部';renderMain()},
 'toggle-layout':()=>{listMode=listMode==='grid'?'list':'grid';renderMain()},
 'sort-recipes':e=>{if(!['recent','name','cost'].includes(e.dataset.sortValue))return;recipeSort=e.dataset.sortValue;renderMain()},
 'shared-create':()=>{if(mayManageShared())openEditor(null,false,true);else toast('仅管理员可添加共享配方','warn')},
 'shared-edit':e=>{const r=sharedRecipes.find(x=>x.id===e.dataset.id);if(r&&mayManageShared())openEditor(r,false,true);else toast('仅管理员可编辑共享配方','warn')},
 'shared-delete':e=>{const r=sharedRecipes.find(x=>x.id===e.dataset.id);if(!mayManageShared()||!r)return;confirmAction('删除共享配方？','「'+r.name+'」将从所有用户的共享库移除；个人厨房中的副本不受影响。',async()=>{if(await writeShared(r,true)){closeOverlay(false);renderMain();toast('共享配方已删除')}},'删除',true)},
 'clear-search':e=>{query[e.dataset.key||page]='';renderMain(true)},
 'global-search':()=>makeOverlay('globalSearch',{q:''}),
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
 'add-shopping':e=>{const r=findRecipe(e.dataset.id);if(!r)return;const items=r.ingredients.filter(x=>x.name),skipped=items.filter(x=>qty(x.amount)===null).length;if(skipped===items.length){toast('请先确认食材具体用量','warn');return}addToShopping(state,r,overlay?.factor||1);persist();toast(skipped?'已加入采购清单 · '+skipped+' 项用量未确定，暂未加入':'已加入采购清单',skipped?'warn':'ok')},
 'share-recipe':async e=>{const r=findRecipe(e.dataset.id),f=overlay?.factor||1,c=recipeCosts(r,state.prices,f),s=r.name+'\n'+c.groups.map(g=>(g.name==='食材'?'食材':g.name+'：')+'\n'+g.entries.map(({row:x})=>x.name+' '+formatIngredientAmount(x.amount,x.unit,f)).join('\n')).join('\n\n')+'\n制作步骤\n'+r.steps.map((x,i)=>(i+1)+'. '+x).join('\n');if(await copyText(s))toast('配方文本已复制');else download(r.name+'.txt',s,'text/plain')},
 'export-recipe':e=>{const r=findRecipe(e.dataset.id);download(r.name+'.json',JSON.stringify({app:'YunXiangPu Next',recipe:r},null,2));toast('已导出配方')},
 'price-detail':e=>makeOverlay('priceDetail',{index:Number(e.dataset.index)}),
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
 'auth-open':()=>{authProblem='';makeOverlay('auth',{mode:'signin'});void ensureCloud()},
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
 'milestone-view':e=>{const record=state.milestones.find(m=>m.id===e.dataset.id);if(record)makeOverlay('milestone',{record,review:true})},
 backup:()=>{download('云享谱-Next-备份-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(backupState(state),null,2));toast('备份已导出')},
 'import-json':()=>{$('#importFile').value='';$('#importFile').click()},
 'confirm-import':()=>{const b=overlay.backup,include=$('#includePrices')?.checked??false,prior=state,merged=mergeBackup(state,b,include);state=merged.state;if(!persist()){state=prior;return}closeOverlay(false);page='recipes';recipeTab='all';renderMain();toast('已导入 '+merged.imported+' 份配方')},
 install:()=>makeOverlay('install'),
 'do-install':async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;closeOverlay()}},
 about:()=>makeOverlay('about'),
 'confirm-action':()=>{const cb=overlay.callback;cb()},
 cook:e=>{const r=findRecipe(e.dataset.id);if(!canCook(r)){toast('请先补充食材或制作步骤','warn');return}const factor=overlay?.id===r.id?overlay.factor||1:1;cookIndex=0;cookDone=new Set();cookCompleting=false;stopTimer();makeOverlay('cook',{id:r.id,factor})},
 'cook-step':e=>{if(cookCompleting)return;const i=Number(e.dataset.index),r=findRecipe(overlay.id);if(!r||i<0||i>=cookCount(r))return;cookIndex=i;if(cookDone.has(i))cookDone.delete(i);else cookDone.add(i);syncCook();spring(modal.querySelector('[data-cook-index="'+i+'"] [data-action="cook-step"]'))},
 'cook-prev':()=>{cookIndex=Math.max(0,cookIndex-1);syncCook(true)},
 'cook-next':()=>{if(cookCompleting)return;const r=findRecipe(overlay.id);if(!r)return;const count=cookCount(r);if(cookDone.size===count){completeCook();return}cookDone.add(cookIndex);if(cookDone.size===count){if(!ingredientMode(r))completeCook();else syncCook();return}for(let i=1;i<=count;i++){const next=(cookIndex+i)%count;if(!cookDone.has(next)){cookIndex=next;break}}syncCook(true)},

 'timer-start':startTimer,
 'timer-pause':()=>{clearInterval(activeTimer);activeTimer=null;timerRemaining=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));renderOverlay()},
 'timer-add':()=>{timerRemaining+=60;if(activeTimer)timerEnd+=60000;renderOverlay()},
 'timer-reset':()=>{stopTimer();renderOverlay()}
};
document.addEventListener('click',e=>{const menu=modal.querySelector('.detail-menu[open]');if(menu&&!menu.contains?.(e.target))menu.removeAttribute('open');const sorter=app.querySelector('.sort-menu[open]');if(sorter&&!sorter.contains?.(e.target))sorter.removeAttribute('open');const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const act=b.dataset.action;if(act==='dismiss'){if(e.target===b)closeOverlay();return}if(b.tagName==='A')return;e.preventDefault();if(b.matches?.('.btn,.icon-btn,.chip,.stepper button')&&!b.matches?.('.nav-item,[data-action=recipe-tab],.menu-action'))spring(b);b.closest?.('.detail-menu')?.removeAttribute('open');try{actions[act]?.(b,e)}catch(err){console.error(err);toast('操作未完成，请重试','warn')}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.query){query[t.dataset.query]=t.value;renderMain(true);return}if(t.id==='globalQuery'){overlay.q=t.value;$('#globalResults').innerHTML=searchResults(t.value);return}if(t.dataset.groupName!==undefined&&draft){updateDraftGroupNames(t);return}if(t.dataset.draft&&draft){const k=t.dataset.draft;draft[k]=k==='steps'?t.value.split(/\r?\n/).filter(Boolean):['packaging','loss'].includes(k)?Math.max(0,num(t.value)):t.value;updateDraftCost();return}if(t.dataset.ing&&draft){const r=draft.ingredients.find(x=>x.id===t.dataset.id);if(r){r[t.dataset.ing]=t.dataset.ing==='override'?qty(t.value):t.value;updateDraftCost()}return}if(t.closest('#priceForm')){const p=priceFormValue();$('#pricePreview').textContent=p?.unitPrice!==null?'¥'+displayQty(p.unitPrice)+' / '+p.d.unit:'—'}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.groupName!==undefined&&draft){updateDraftGroupNames(t,true);return}if(t.dataset.ingGroupMove!==undefined&&draft){moveDraftIngredient(t);return}if(t.matches('[data-sort]')){recipeSort=t.value;renderMain();return}if(t.dataset.draft==='category'&&t.value==='__custom'){const val=window.prompt('输入新分类名称');if(val?.trim()){let x=val.trim().slice(0,28);if(!sharedEditor&&!categoryList().includes(x))state.categories.push(x);draft.category=x;if(!sharedEditor)persist(false)}else draft.category='其他';renderOverlay();updateDraftCost();return}if(t.id==='profileAvatarUpload'){void uploadProfileAvatar(t.files[0]);return}if(t.id==='ocrImage'){const file=t.files?.[0];t.value='';void recognizeRecipeImage(file);return}if(t.id==='coverFile'){coverUpload(t.files[0]);return}if(t.dataset.shoppingId){let x=state.shopping.find(i=>i.id===t.dataset.shoppingId);if(x)x.done=t.checked;persist();renderOverlay();return}if(t.id==='importFile'&&t.files?.[0]){t.files[0].text().then(x=>{const b=parseBackup(x);makeOverlay('backup-import',{backup:b})}).catch(()=>toast('无法识别 JSON 备份文件','warn'));return}});
document.addEventListener('submit',e=>{if(e.target.id==='authForm'){e.preventDefault();void submitAuth()}});
document.addEventListener('keydown',e=>{if(overlay&&e.key==='Escape'){e.preventDefault();const menu=modal.querySelector('.detail-menu[open]');if(menu?.matches?.('.detail-menu[open]')){menu.removeAttribute('open');menu.querySelector('summary')?.focus();return}closeCurrentOverlay();return}if(overlay&&e.key==='Tab'){const tabbables=[...modal.querySelectorAll('button:not([disabled]),input:not([hidden]),select,textarea,a[href],[tabindex="0"]')].filter(x=>x.getClientRects().length&&x.tabIndex>=0);if(!tabbables.length)return;const first=tabbables[0],last=tabbables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}if(!overlay&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();makeOverlay('globalSearch',{q:''})}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('pagehide',()=>{if(draft&&overlay?.type==='editor'){state.draft=clone(draft);persist(false)}});
renderMain();
const launch=document.getElementById('launch-screen');
if(launch?.matches?.('#launch-screen')){requestAnimationFrame(()=>{launch.classList.add('launch-ready');setTimeout(()=>launch.remove(),220)})}
if(location.protocol!=='file:')void ensureCloud();
window.addEventListener('online',()=>{if(activeUser&&cloudSync)void cloudSync.retry();void refreshShared()});
let lastCloudRefresh=Date.now();window.addEventListener('focus',()=>{if(cloudClient&&!overlay&&Date.now()-lastCloudRefresh>45000){lastCloudRefresh=Date.now();if(activeUser&&cloudSync&&['synced','offline','pending'].includes(accountPhase()))void cloudSync.retry();void refreshShared()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});

