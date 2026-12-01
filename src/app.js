import { ASSETS } from './assets.js';
import { motionAllowed, playMotion, cancelMotion, spring, revealIn, stopReveal, prepareImages, numberSnapshot, animateNumbers, animateValue, startMarquee } from './motion.js';
import { CloudWorkspace, createCloudClient, supabaseTransport } from './cloud.js';
import { NEXT_SITE_URL } from './cloud-config.js';
import { SEEDS, CATEGORIES, UNITS, defaultState, validAvatar, clone, id, norm, num, qty, unitName, money, displayQty, freshRecipe, freshIngredient, normalizeRecipe, lookupPrice, itemUnitPrice, recipeCosts, parseRecipeText, normalizePrice, readState, writeState, backupState, parseBackup, mergeBackup, addToShopping } from './core.js';

const $ = (s,ctx=document)=>ctx.querySelector(s);
const app=$('#app'), modal=$('#overlay'), toastEl=$('#toast');
const esc = x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
 book:'<path d="M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2Zm0 0a2 2 0 0 1 2-2h13M8 7h7M8 11h5"/>',
 box:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M3 11h18M8 7V5h8v2m-6 8h4"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
 user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4 4"/>',
 arrow:'<path d="M19 12H5m6-6-6 6 6 6"/>',
 chevron:'<path d="m9 18 6-6-6-6"/>',
 upRight:'<path d="M7 17 17 7M7 7h10v10"/>',
 heart:'<path d="M20.8 8.7c0 4.6-8.8 10.1-8.8 10.1S3.2 13.3 3.2 8.7a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6z"/>',
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 filter:'<path d="M4 7h16M7 12h10m-7 5h4"/><circle cx="9" cy="7" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
 camera:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="m8 6 2-3h4l2 3"/><circle cx="12" cy="13" r="3.5"/>',
 spark:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/><path d="m19 3 .8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8z"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 calc:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M8 11h2m4 0h2m-8 5h2m4 0h2"/>',
 wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 4h5m-5 3h5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
 scale:'<path d="M12 3v18M5 5h14M5 5l-3 7h6L5 5Zm14 0-3 7h6l-3-7ZM7 21h10"/>',
 shopping:'<path d="M4 7h16l-1 14H5L4 7Zm4 0V5a4 4 0 0 1 8 0v2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/>',
 share:'<path d="M12 16V3m-5 5 5-5 5 5M5 12v8h14v-8"/>',
 edit:'<path d="m14 5 5 5M4 20l1-6L16 3l5 5L10 19z"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
 file:'<path d="M5 3h9l5 5v13H5zM14 3v5h5M8 13h8m-8 4h6"/>',
 minus:'<path d="M5 12h14"/>',
 play:'<path d="m8 5 12 7-12 7z"/>',
 pause:'<path d="M9 5v14m6-14v14"/>',
 bowl:'<path d="M3 12h18c-1 6-4 8-9 8s-8-2-9-8zM8 21h8M13 12l6-8m-7 8 3-9"/>',
 cookie:'<path d="M21 11a4 4 0 0 1-5-5 4 4 0 0 1-4-3 9 9 0 1 0 9 8Z"/><path d="M8 8h.01M7 15h.01M12 17h.01M14 11h.01"/>',
 bread:'<path d="M5 20a2 2 0 0 1-2-2v-4a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8v4a2 2 0 0 1-2 2Z"/><path d="m8 9 3 4m2-5 3 4m2-2 2 3"/>',
 cup:'<path d="M4 7h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Zm13 2h2a2 2 0 0 1 0 4h-2M3 21h15M8 3v2m5-2v2"/>',
 cone:'<path d="M5 12a4 4 0 0 1 3-5 4 4 0 0 1 8 0 4 4 0 0 1 3 5zM7 12l5 9 5-9M9 15l5 3M15 15l-5 3"/>',
 pie:'<ellipse cx="12" cy="10" rx="9" ry="3.5"/><path d="m3 10 2 7a12 12 0 0 0 14 0l2-7M8 8l5 4m-1-6 5 4"/>',
 cake:'<path d="M4 12h16v8H4zM3 20h18M4 12c2 2 4 2 6 0 2 2 4 2 6 0 2 2 4 2 4 0M8 12V8m8 4V8M12 12V6M8 5h.01M12 3h.01M16 5h.01"/>',
 receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m4 18 6-6 4 4 3-3 4 4"/>',
 link:'<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 6a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
 checkCircle:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 arrowDown:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
 star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.3-.9z"/>',
 signal:'<path d="M4 18V13m5 5V9m5 9V5m5 13V3"/>',
 coins:'<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v4c0 1.7 2.7 3 6 3 1.1 0 2.2-.2 3-.5M3 11v4c0 1.7 2.7 3 6 3m5-10c3.3 0 6 1.3 6 3v5c0 1.7-2.7 3-6 3-2.5 0-4.6-.8-5.5-2"/><ellipse cx="15" cy="12" rx="5" ry="2.5"/>',
 egg:'<path d="M20 14a8 8 0 0 1-16 0C4 9 8 3 12 3s8 6 8 11Z"/><path d="M8 15c0 2 1.5 3.5 3.5 3.5"/>',
 cheese:'<path d="m3 11 12-8 6 7v10H3zM3 11l18-1"/><circle cx="8" cy="15" r="1.4"/><circle cx="16" cy="16" r="1.4"/><path d="m11 7 2 1"/>',
 cubes:'<path d="m3 9 5-3 5 3-5 3zm0 0v6l5 3 5-3V9M8 12v6m5-13 4-2 4 2v6l-4 2-4-2m4-8 4 2-4 2-4-2m4 2v6"/>',
 wheat:'<path d="M6 21 18 4M14 9c-4-1-4-5-3-7 4 1 5 4 3 7Zm1 4c-1-4 2-6 6-6 0 4-2 7-6 6Zm-4 3c-4 0-6-3-6-7 4 0 7 3 6 7Zm-1 3c0-4 3-6 7-5-1 4-4 6-7 5Z"/>',
 drop:'<path d="M12 3c3 4 7 8 7 12a7 7 0 1 1-14 0c0-4 4-8 7-12Z"/><path d="M9 16c0 2 1 3 3 3"/>',
 nut:'<path d="M7 21c-3-1-5-5-4-8C4 9 8 10 9 6c1-3 4-4 7-3 4 2 6 7 4 11-3 5-8 8-13 7Z"/><path d="M7 16c3-1 6-4 7-8"/>',
 seasoning:'<rect x="6" y="9" width="12" height="12" rx="2"/><path d="M8 9V5h8v4M8 5l1-2h6l1 2M9 14h.01M12 16h.01M15 14h.01"/>',
 spice:'<path d="M11 9c0-4 3-6 7-6-1 3-2 5-5 6M11 9c-5 0-8 2-8 5 0 5 4 7 8 4 5-3 8-3 10-8-3 2-6 2-10-1Z"/>',
 bottle:'<path d="M9 3h6v5l3 4v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7l3-4zM9 6h6M6 14h12"/>',
 grain:'<path d="M3 12h18a9 9 0 0 1-18 0ZM7 21h10M5 12c1-4 4-5 7-5s6 1 7 5M8 9V6m4 2V4m4 5V6"/>',
 protein:'<path d="M20 6c3 3 0 8-3 10-3 2-6 0-8 2l-2 2a2 2 0 1 1-3-3l2-2c2-2 0-5 2-8 3-4 9-4 12-1Z"/><path d="M14 8c3-1 4 1 4 3"/>',
 leaf:'<path d="M21 3c-9 1-15 5-15 12 0 4 3 6 7 4 6-2 7-9 8-16ZM3 21 16 9"/>',
 apple:'<path d="M12 8c-4-4-9-2-9 3 0 6 5 12 9 9 4 3 9-3 9-9 0-5-5-7-9-3ZM12 8c0-3 2-5 5-5M12 7c0-2-1-3-3-4"/>',
 cloud:'<path d="M6 18a4 4 0 1 1 0-8 6 6 0 0 1 11-2 5 5 0 1 1 1 10Z"/><path d="m9 13 2 2 4-4"/>',
 logout:'<path d="M10 4H5v16h5M10 12h11m-4-4 4 4-4 4"/>',
 medal:'<circle cx="12" cy="10" r="6"/><path d="m8 15-2 7 6-3 6 3-2-7m-4-9 1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L9 8.3 2-.3z"/>'
};
const I=(name,size=21,extra='')=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${paths[name]||paths.info}</svg>`;
const iconBtn=(icon,action,label,extra='')=>`<button class="icon-btn" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${I(icon)}</button>`;
const btn=(label,action,icon='',style='primary',extra='')=>`<button class="btn ${style}" data-action="${action}" ${extra}>${icon?I(icon,18):''}<span>${esc(label)}</span></button>`;
const asset=key=>ASSETS[key]||'';
const brand=()=>asset('brand/app-icon')?`<img src="${asset('brand/app-icon')}" alt="" width="42" height="42">`:`<span class="brand-fallback">${I('bowl',25)}</span>`;
const brandIcon=asset('brand/app-icon');
let state=readState(), page='home', overlay=null, draft=null, filter={recipes:'全部',discover:'全部',prices:'全部'}, query={recipes:'',discover:'',prices:''}, listMode='grid', recipeSort='recent', recipeTab='all', priceEditIndex=-1, toastTimer, draftTimer, installPrompt=null, activeTimer=null, timerRemaining=0, timerEnd=0, cookIndex=0, lastFocus=null;
let renderedPage=null,renderedOverlay=null,cookDone=new Set(),cookCompleting=false;
let cloudClient=null,cloudSync=null,activeUser=null,authInit=null,authBusy=false,authProblem='',profileAvatarDraft='yunzai';
const accountPhase=()=>cloudSync?.phase||'guest';
const phaseText=()=>({guest:'访客模式',loading:'正在读取云端',synced:'云端已同步',pending:'等待同步',syncing:'同步中',offline:'离线 · 待同步',setup:'云端表待启用',conflict:'需要处理同步冲突','cache-error':'本机缓存写入失败'}[accountPhase()]||'访客模式');
const userName=()=>state.profile.name||activeUser?.user_metadata?.display_name||activeUser?.email?.split('@')[0]||'云享谱访客';
const avatarSrc=()=>{const avatar=validAvatar(state.profile?.avatar);return avatar.startsWith('data:')?avatar:asset(({yunzai:'brand/app-icon',hero:'brand/yunzai-hero',explore:'brand/yunzai-explore',launch:'brand/yunzai-launch'})[avatar]||'')};
const avatarHTML=()=>avatarSrc()?`<img src="${esc(avatarSrc())}" alt="" decoding="async">`:`<span class="avatar-initial">${esc(Array.from(userName()).slice(0,1).join('').toUpperCase())}</span>`;
const accountDot=()=>`<span class="sync-dot ${accountPhase()==='synced'?'success':activeUser?'warning':''}"></span>`;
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
   const {data,error}=await cloudClient.auth.getSession();if(!error&&data.session)await adoptSession(data.session);
   return cloudClient;
 }catch{authProblem='暂时无法连接账号服务，请联网重试';cloudClient=null;return null}})();
 const result=await authInit;if(!result)authInit=null;return result;
}
async function adoptSession(session){
 const u=session?.user;
 if(u&&activeUser?.id===u.id){activeUser=u;updateAccountChrome();return}
 if(!u&&!activeUser)return;
 closeOverlay(false);if(activeUser)cloudSync?.detach();
 activeUser=u||null;draft=null;
 if(!u){state=readState();renderMain();return}
 state=defaultState();renderMain();await cloudSync.attach(u);
}
const guestHasData=()=>{const g=readState();return !!(g.recipes.length||g.milestones.length||g.favorites.length||g.shopping.length||g.priceHistory.length||g.profile.name||g.profile.avatar!=='yunzai')};

const numberFormats={money,qty:displayQty,percent:v=>v.toFixed(1)+'%',price:v=>'¥'+displayQty(v)};
const nspan=(v,format,key)=>!['total','footer-total'].includes(key)?numberFormats[format](v):`<span data-number="${v}" data-num-format="${format}" data-num-key="${esc(key)}">${numberFormats[format](v)}</span>`;
const allRecipes=()=>[...state.recipes,...SEEDS];
const findRecipe=rid=>allRecipes().find(r=>r.id===rid);
const dateText=()=>new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
const categoryList=()=>[...new Set([...CATEGORIES,...state.categories,...state.recipes.map(r=>r.category)])];
const favored=rid=>state.favorites.includes(rid);
const favoriteCount=()=>state.favorites.filter(r=>findRecipe(r)).length;
const activePriceCount=()=>state.prices.length;
const getCover=r=>r.cover?.startsWith('seed:')?asset('covers/RecipeCover'+String(Number(r.cover.split(':')[1])).padStart(2,'0')):r.cover?.startsWith('data:image/')?r.cover:'';
const coverVisual=r=>{const actual=getCover(r);if(actual)return {src:actual,reference:false};const match=SEEDS.find(x=>x.category===r.category&&getCover(x))||SEEDS.find(x=>getCover(x));return {src:match?getCover(match):'',reference:true}};
const coverIcon=c=>({'蛋糕':'cake','饼干':'cookie','面包':'bread','慕斯':'cake','饮品':'cup','冰淇淋':'cone','塔类':'pie','酱料':'bowl','布丁':'bowl'}[c]||'bowl');
const catTone=c=>({'蛋糕':'pink','饼干':'gold','面包':'gold','慕斯':'pink','酱料':'mint','饮品':'mint','塔类':'pink','其他':'soft'}[c]||'mint');
function persist(show=true){const ok=activeUser?cloudSync?.edit(state)===true:writeState(state);if(!ok&&show)toast('存储空间不足或浏览器已禁用本地存储。请尽快导出备份。','warn');return ok}
function toast(message,type='ok'){
  clearTimeout(toastTimer);toastEl.className='shown '+type;toastEl.innerHTML=`<span class="toast-icon">${I(type==='warn'?'info':'check',18)}</span><span>${esc(message)}</span>`;toastTimer=setTimeout(()=>{toastEl.className=''},3000)
}
const openPage=(p)=>{page=p;renderMain();closeOverlay(false)};
const navs=[{id:'home',name:'首页',icon:'home'},{id:'recipes',name:'配方',icon:'book'},{id:'prices',name:'价格库',icon:'coins'},{id:'discover',name:'共享库',icon:'compass'},{id:'me',name:'我的',icon:'user'}];
function navHTML(desktop){return '<i class="nav-indicator" aria-hidden="true"></i>'+navs.map(n=>`<button class="nav-item ${page===n.id?'active':''}" data-action="navigate" data-page="${n.id}" aria-current="${page===n.id?'page':'false'}" aria-label="${n.name}">${I(n.icon,desktop?23:22)}<span>${n.name}</span></button>`).join('')}
function shell(content){
  const heading=navs.find(n=>n.id===page)?.name||'首页';
  return `<div class="app-shell"><aside class="desktop-rail" aria-label="主导航"><button class="rail-logo" data-action="navigate" data-page="home" aria-label="云享谱首页">${brand()}</button><div class="rail-divider"></div><nav class="rail-nav" style="--nav-index:${navs.findIndex(n=>n.id===page)}">${navHTML(true)}</nav><div class="rail-bottom"><button class="rail-profile" data-action="account-menu" aria-label="账号中心">${avatarHTML()}</button><span class="rail-user-name">${esc(activeUser?userName():'访客')}</span></div></aside><div class="workspace"><header class="topbar"><div class="topbar-identity"><button class="brand-button" data-action="navigate" data-page="home" aria-label="云享谱首页">${brand()}<span><strong>云享谱</strong><small>每一份热爱</small></span></button><span class="desktop-crumb"><i></i>${heading}</span></div><div class="topbar-actions"><span class="online-label">${accountDot()}${esc(phaseText())}</span>${iconBtn('search','global-search','全局搜索')}${iconBtn('plus','create','新建配方','class-placeholder=""')}</div></header><main id="main" class="page page-${page}">${content}</main></div><nav class="mobile-nav" style="--nav-index:${navs.findIndex(n=>n.id===page)}" aria-label="主导航">${navHTML(false)}</nav></div>`
}
function sectionTitle(title,desc='',action='',label='全部'){
  return `<div class="section-head"><div><h2>${esc(title)}</h2>${desc?`<p>${esc(desc)}</p>`:''}</div>${action?`<button class="text-link" data-action="${action}">${esc(label)} ${I('chevron',15)}</button>`:''}</div>`
}
function coverHTML(r,klass=''){const {src,reference}=coverVisual(r);return `<div class="recipe-cover tone-${catTone(r.category)} ${klass}">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`:`<div class="cover-art"><span class="cover-orbit"></span>${I(coverIcon(r.category),46)}</div>`}<span class="cover-category">${esc(r.category)}</span>${src&&reference?'<span class="cover-reference">分类示意</span>':''}</div>`}
function recipeCard(r){const c=recipeCosts(r,state.prices);
  return `<article class="recipe-card"><button class="card-main" data-action="detail" data-id="${r.id}">${coverHTML(r)}<div class="recipe-card-body"><h3>${esc(r.name)}</h3><div class="recipe-meta"><span>${r.ingredients.length} 项食材</span><span class="product-cost">${c.complete?money(c.total):c.rows.length?money(c.total)+'+' :'待核算'}</span></div></div></button><button class="favorite-mini ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'} ${esc(r.name)}" aria-pressed="${favored(r.id)}">${I('heart',18)}</button></article>`
}
function recipeRow(r){const c=recipeCosts(r,state.prices);return `<div class="recipe-row"><button class="row-main" data-action="detail" data-id="${r.id}">${coverHTML(r,'small-cover')}<span class="row-description"><strong>${esc(r.name)}</strong><small>${esc(r.category)} · ${r.ingredients.length} 项食材</small></span><span class="row-price">${c.rows.length?money(c.total):'—'}${c.missing.length?'<small>待补价</small>':''}</span>${I('chevron',17)}</button><button class="icon-btn favorite-row ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="${favored(r.id)?'取消收藏':'收藏'}" aria-pressed="${favored(r.id)}">${I('heart',19)}</button></div>`}
function statCard(label,value,caption,icon,tone,action){return `<button class="stat-card ${tone}" data-action="${action}"><span class="stat-top"><span class="stat-icon">${I(icon,20)}</span>${I('upRight',15)}</span><strong>${value}</strong><span class="stat-label">${label}</span><small>${caption}</small></button>`}
const canCook=r=>!!(r&&(r.steps.length||r.ingredients.length));
const ingredientMode=r=>!r.steps.length;
const cookCount=r=>r.steps.length||r.ingredients.length;
const cookStatus=(r,i,done)=>done?(ingredientMode(r)?'已备齐':'已完成'):(ingredientMode(r)?'待备料':'STEP '+String(i+1).padStart(2,'0'));
const cookButton=(r,done)=>ingredientMode(r)?(done?'取消备料':'标记备齐'):(done?'取消完成':'完成这一步');
const cookNextLabel=(r,done)=>done===cookCount(r)?'完成制作':ingredientMode(r)?'标记备齐并继续':cookIndex===cookCount(r)-1?'完成制作':'完成并继续';
const cookNote=(r,done)=>ingredientMode(r)?(done===cookCount(r)?'食材已备齐。按自己的工艺完成制作后，点「完成制作」。':'按清单称量备料，制作方法由你掌握。'):(done===cookCount(r)?'所有步骤已完成，记录你的成果。':'逐步完成，享受制作过程。');
const milestoneLabel=m=>m.mode==='ingredients'?m.ingredientCount+' 项食材已备齐':m.stepCount+' 步全部完成';
function home(){
  const missing=state.recipes.filter(r=>!recipeCosts(r,state.prices).complete).length;
  const recent=state.recent.map(findRecipe).filter(Boolean).slice(0,3),featured=[39,21,18,48].map(i=>SEEDS.find(r=>r.cover==='seed:'+i)).filter(Boolean);
  const cooking=[...recent,...state.recipes,...SEEDS].filter((r,i,a)=>canCook(r)&&a.findIndex(x=>x.id===r.id)===i).slice(0,2);
  return `<div class="home-intro"><div><div class="eyebrow"><span class="date-dot"></span>${esc(dateText())}</div><h1>${state.profile.name?esc(state.profile.name)+'，你好。':'把喜欢的味道，'}<br><span>留在手边。</span></h1><p>记录配方，算清成本。让每一次下厨都有答案。</p></div><div class="home-badge"><span class="dot mint-dot"></span>你的配方空间</div></div>
  <div class="home-top-grid"><section class="hero-card"><div class="hero-copy"><span class="eyebrow hero-eyebrow">YOUR RECIPE BOOK</span><h2>从一份<br>好配方开始</h2><p>把灵感变成自己的味道</p>${btn('新建配方','create','plus','dark')}<button class="hero-link" data-action="open-text-import">智能导入 ${I('upRight',14)}</button></div><div class="hero-art"><span class="hero-ring ring-one"></span>${asset('brand/yunzai-hero')?`<img class="mascot-hero" src="${asset('brand/yunzai-hero')}" alt="云仔在搅拌面糊，身旁有草莓和可颂" fetchpriority="high" decoding="async">`:`<div class="hero-bowl">${I('bowl',76)}</div>`}</div></section>
  <div class="stats-grid">${statCard('我的配方',state.recipes.length,'你的专属配方本','book','mint','go-recipes')}${statCard('待补价格',missing,'成本核算提醒','calc','pink','go-missing')}${statCard('素材价格',activePriceCount(),'随时查询 · 可编辑','box','neutral','go-prices')}${statCard('我的收藏',favoriteCount(),'喜欢的配方','bookmark','gold','go-favorites')}</div></div>
  <div class="home-bottom-grid"><section class="content-section">${sectionTitle('最近配方',state.recipes.length?'快速继续你的配方':'让你的工作台从一个灵感开始','go-recipes','进入工作台')}${recent.length?`<div class="stack-rows">${recent.map(recipeRow).join('')}</div>`:state.recipes.length?`<div class="stack-rows">${state.recipes.slice(0,3).map(recipeRow).join('')}</div>`:`<div class="empty-card compact-empty"><span class="empty-icon">${I('book',28)}</span><strong>你的配方本还是空白</strong><p>从头创建，也可以把喜欢的食谱一键导入。</p><div class="button-group">${btn('手动创建','manual-create','plus','dark')}${btn('导入食谱','open-text-import','upload','secondary')}</div></div>`}</section>
  <section class="content-section featured-section">${sectionTitle('共享精选','从原有配方库中挑选灵感','go-discover','浏览全部')}<div class="featured-strip featured-marquee" aria-label="共享精选，可横向滑动"><div class="marquee-track"><div class="marquee-group">${featured.map(recipeCard).join('')}</div><div class="marquee-group marquee-copy" aria-hidden="true">${featured.map(r=>recipeCard(r).replace(/<button /g,'<button tabindex="-1" ')).join('')}</div></div></div></section></div>
  <section class="content-section start-cook-section">${sectionTitle('开始制作','挑一份喜欢的配方，备好食材就出发','go-discover','更多配方')}${cooking.length?`<div class="cook-launch-grid">${cooking.map(r=>`<button class="cook-launch" data-action="cook" data-id="${r.id}">${coverHTML(r,'small-cover')}<span><strong>${esc(r.name)}</strong><small>${r.steps.length?r.steps.length+' 个制作步骤':r.ingredients.length+' 项食材 · 自由制作'}</small></span><i>${I('play',19)}</i></button>`).join('')}</div>`:'<p class="footnote">添加食材或制作步骤后即可开始制作。</p>'}</section>`
}
function searchBar(pageKey,placeholder){return `<div class="search-field">${I('search',20)}<input id="search-${pageKey}" data-query="${pageKey}" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(query[pageKey])}">${query[pageKey]?iconBtn('close','clear-search','清除搜索','data-key="'+pageKey+'"'):''}</div>`}
function pills(items,value,key){return `<div class="pills" role="list" aria-label="分类筛选">${items.map(x=>`<button class="chip ${x===value?'active':''}" data-action="filter" data-key="${key}" data-value="${esc(x)}" aria-pressed="${x===value}">${esc(x)}</button>`).join('')}</div>`}
const matches=(r,s)=>!s||norm([r.name,r.category,r.note,...r.ingredients.map(i=>i.name)].join(' ')).includes(norm(s));
function recipesPage(){
  let source=recipeTab==='favorites'?state.favorites.map(findRecipe).filter(Boolean):state.recipes;
  if(recipeTab==='missing')source=source.filter(r=>!recipeCosts(r,state.prices).complete);
  if(recipeTab==='recent')source=state.recent.map(findRecipe).filter(r=>r&&!r.seed);
  const cat=filter.recipes, q=query.recipes;
  let results=source.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
  if(recipeSort==='name')results.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  else if(recipeSort==='cost')results.sort((a,b)=>recipeCosts(a,state.prices).total-recipeCosts(b,state.prices).total);
  else results.sort((a,b)=>state.recent.indexOf(a.id)===-1?state.recent.indexOf(b.id)===-1?b.updatedAt.localeCompare(a.updatedAt):1:state.recent.indexOf(b.id)===-1?-1:state.recent.indexOf(a.id)-state.recent.indexOf(b.id));
  return `<div class="page-heading"><div><div class="eyebrow">MY COOKBOOK</div><h1>我的配方</h1><p>属于你的味道与灵感</p></div>${btn('新建配方','create','plus','dark')}</div><div class="control-panel"><div class="tab-switch" style="--segment-index:${['all','recent','favorites','missing'].indexOf(recipeTab)}"><i class="segment-indicator" aria-hidden="true"></i>${[{id:'all',n:'全部'},{id:'recent',n:'最近'},{id:'favorites',n:'收藏'},{id:'missing',n:'待补价'}].map(t=>`<button class="${recipeTab===t.id?'active':''}" data-action="recipe-tab" data-tab="${t.id}" aria-pressed="${recipeTab===t.id}">${t.n}</button>`).join('')}</div><div class="search-controls">${searchBar('recipes','搜索配方或食材')}${iconBtn(listMode==='grid'?'list':'grid','toggle-layout',listMode==='grid'?'切换列表':'切换卡片')}<label class="sort-select">${I('filter',20)}<select aria-label="排序" data-sort><option value="recent" ${recipeSort==='recent'?'selected':''}>最近更新</option><option value="name" ${recipeSort==='name'?'selected':''}>名称排序</option><option value="cost" ${recipeSort==='cost'?'selected':''}>成本排序</option></select></label></div>${pills(['全部',...categoryList()],cat,'recipes')}</div><div class="results-head"><span>${results.length} 份配方</span><button class="text-link" data-action="import-json">${I('upload',15)} 导入备份</button></div>${results.length?`<div class="${listMode==='grid'?'recipe-grid':'stack-rows'}">${results.map(listMode==='grid'?recipeCard:recipeRow).join('')}</div>`:`<div class="empty-card large-empty"><span class="empty-icon">${I(recipeTab==='favorites'?'bookmark':q?'search':'book',35)}</span><h2>${q?'没有匹配的配方':recipeTab==='favorites'?'还没有收藏':recipeTab==='missing'?'暂无待补价格':'你的配方本，等你填满'}</h2><p>${q?'试试其他食材或配方名称':recipeTab==='favorites'?'在共享精选或个人配方中收藏喜欢的食谱。':'从一份手动配方或智能导入开始。'}</p><div class="button-group">${btn(q?'清除搜索':recipeTab==='favorites'?'浏览精选':'新建配方',q?'clear-search':recipeTab==='favorites'?'go-discover':'create',q?'close':recipeTab==='favorites'?'compass':'plus','dark',q?'data-key="recipes"':'')}${!q&&recipeTab==='all'?btn('智能导入','open-text-import','upload','secondary'):''}</div></div>`}`
}
const categoryArt={
 '蛋奶类':['egg','egg'],'乳酪黄油':['cheese','butter'],'糖类':['cubes','sugar'],'粉类':['wheat','flour'],'油脂类':['drop','oil'],'坚果果干':['nut','nut'],'调味辅料':['seasoning','seasoning'],'香辛料':['spice','spice'],'酱料调味':['bottle','sauce'],'粮油干货':['grain','grain'],'肉禽蛋':['protein','protein'],'蔬菜菌菇':['leaf','vegetable'],'水果鲜果':['apple','fruit'],'其他':['box','other']
};
function priceArt(group,size=23){const [icon,tone]=categoryArt[group]||['box','other'];return `<span class="price-icon ingredient-icon cat-${tone}" data-category-icon="${icon}">${I(icon,size)}</span>`}
function pricesPage(){
  const groups=[...new Set(state.prices.map(p=>p.group))],q=query.prices,cat=filter.prices;
  const list=state.prices.filter(p=>(cat==='全部'||p.group===cat)&&(!q||norm(p.name+' '+p.group+' '+p.spec).includes(norm(q))));
  return `<div class="page-heading"><div><div class="eyebrow">INGREDIENTS</div><h1>原材料价格库</h1><p>录入一次价格，关联配方实时重算。</p></div>${btn('添加材料','new-price','plus','dark')}</div><div class="price-summary"><div><span class="eyebrow">当前价格库</span><strong>${state.prices.length}<small> 种材料</small></strong><p>真实采购价格支持自定义</p></div><span class="price-summary-art">${I('coins',46)}</span></div><div class="control-panel">${searchBar('prices','搜索原材料、分类或规格')}${pills(['全部',...groups],cat,'prices')}</div><div class="results-head"><span>${list.length} 种材料 · 参考价非实时报价</span><button class="text-link" data-action="price-history">${I('clock',16)} 变动记录</button></div><div class="price-grid">${list.map(p=>`<button class="price-card" data-action="price-detail" data-index="${state.prices.indexOf(p)}">${priceArt(p.group)}<span class="price-info"><strong>${esc(p.name)}</strong><small>${esc(p.group)} · ${esc(p.spec||'自定义规格')}</small><span>${esc(p.updatedAt||'参考价')} · ${p.source==='自定义采购价格'?'自定义':'参考'}</span></span><span class="price-value"><strong>¥${displayQty(p.unitPrice)}</strong><small>/ ${esc(p.unit)}</small></span>${I('chevron',16)}</button>`).join('')}${!list.length?`<div class="empty-card"><span class="empty-icon">${I('search',24)}</span><strong>未找到材料</strong><p>可自行添加采购价格。</p>${btn('添加材料','new-price','plus','dark')}</div>`:''}</div><div class="footnote">${I('info',16)} 所有内置价格是原项目参考数据，实际请以采购单据为准。不自动将重量与体积换算。</div>`
}
function discoverPage(){
  const q=query.discover,cat=filter.discover, list=SEEDS.filter(r=>(cat==='全部'||r.category===cat)&&matches(r,q));
  // Feature recipes with assets first; retain every imported seed.
  list.sort((a,b)=>Number(!!getCover(b))-Number(!!getCover(a)));
  return `<div class="page-heading"><div><div class="eyebrow">BROWSE & DISCOVER</div><h1>共享精选</h1><p>58 份原项目配方，发现属于你的灵感。</p></div><span class="subtle-badge"><span class="dot mint-dot"></span>本地精选库</span></div><div class="feature-banner"><div><span class="eyebrow">RECIPE COLLECTION</span><h2>烘焙灵感，<br>随手收藏。</h2><p>喜欢的配方，可以另存到自己的工作台。</p></div>${asset('brand/yunzai-explore')?`<img class="mascot-explore" src="${asset('brand/yunzai-explore')}" alt="云仔翻阅食谱，旁边是蛋糕、草莓和可颂" decoding="async">`:I('cake',78)}</div><div class="control-panel">${searchBar('discover','搜索精选配方或食材')}${pills(['全部',...new Set(SEEDS.map(r=>r.category))],cat,'discover')}</div><div class="results-head"><span>${list.length} 份精选配方</span><span>配方份量请按需要换算</span></div>${list.length?`<div class="recipe-grid discover-grid">${list.map(recipeCard).join('')}</div>`:`<div class="empty-card large-empty">${I('search',30)}<h2>没有匹配的食谱</h2>${btn('清除搜索','clear-search','close','secondary','data-key="discover"')}</div>`}<p class="footnote">此处展示独立版本的原有共享种子配方，并非在线用户实时投稿。</p>`
}
function settingRow(icon,title,desc,action,extra=''){return `<button class="setting-row" data-action="${action}" ${extra}><span class="setting-icon">${I(icon,21)}</span><span><strong>${esc(title)}</strong><small>${esc(desc)}</small></span>${I('chevron',17)}</button>`}
function profileStats(){return `<div class="account-stats"><button data-action="go-recipes"><strong>${state.recipes.length}</strong><span>我的配方</span></button><button data-action="go-favorites"><strong>${favoriteCount()}</strong><span>我的收藏</span></button><button data-action="milestone-all"><strong>${state.milestones.length}</strong><span>制作成就</span></button></div>`}
function accountSyncCard(){
 if(!activeUser)return '';
 const phase=accountPhase(),pending=cloudSync?.record?.dirty;
 const detail=phase==='setup'?'账号已连接，独立云数据表等待管理员启用。当前改动保存在此账号的本机缓存。':phase==='conflict'?'另一台设备有更新。请先备份，再选择要保留的版本。':phase==='synced'?'你的配方、收藏、价格和成就在同账号设备间同步。':phase==='cache-error'?'缓存空间不足，请导出备份。':'本机修改会在恢复连接后同步。';
 return `<section class="account-sync"><div class="account-sync-heading"><span class="setting-icon tone-mint">${I('cloud',25)}</span><div><span class="eyebrow">CLOUD WORKSPACE</span><h3 class="sync-state-text">${esc(phaseText())}</h3></div>${phase!=='loading'?btn('同步','sync-now','cloud','secondary compact'):''}</div><p>${detail}</p>${phase==='conflict'?`<div class="sync-actions">${btn('使用云端','sync-remote','download','secondary compact')}${btn('以本机为准','sync-local','upload','secondary compact')}${btn('导出备份','backup','download','secondary compact')}</div>`:''}${guestHasData()?`<button class="text-link" data-action="migrate-guest">${I('upload',16)} 迁移本机访客数据</button>`:''}</section>`
}
function mePage(){return `<div class="page-heading personal-heading"><div><div class="eyebrow">YOUR KITCHEN</div><h1>我的空间</h1><p>把每一份热爱，留成自己的故事。</p></div><button class="icon-btn" data-action="edit-profile" aria-label="编辑个人资料" title="编辑个人资料">${I('edit',22)}</button></div><section class="personal-hero"><div class="personal-identity"><button class="profile-avatar" data-action="edit-profile" aria-label="更换头像">${avatarHTML()}<i>${I('edit',12)}</i></button><div class="personal-name"><div class="personal-tag">${accountDot()}${activeUser?'云享谱会员':'访客空间'}</div><h2>${esc(activeUser||state.profile.name?userName():'你好，烘焙师')}</h2><p>${activeUser?esc(activeUser.email||'已登录'): '登录后，随时随地延续你的热爱。'}</p></div></div><div class="personal-hero-actions">${activeUser?btn('编辑资料','edit-profile','edit','secondary'):btn('登录 / 注册','auth-open','user','dark')}${activeUser?'':btn('编辑本机资料','edit-profile','','secondary')}</div>${profileStats()}</section><div class="personal-layout"><div class="personal-left">${milestoneHistory()}${accountSyncCard()}</div><div class="personal-right"><section class="settings-card personal-settings"><div class="section-head"><div><span class="eyebrow">YOUR COLLECTION</span><h2>我的工具</h2></div></div>${settingRow('bookmark','我的收藏',favoriteCount()+' 份喜欢的配方','go-favorites')}${settingRow('shopping','采购清单',state.shopping.filter(x=>!x.done).length+' 项待采购','shopping')}${settingRow('clock','价格变动',state.priceHistory.length+' 条采购记录','price-history')}</section><section class="settings-card personal-settings"><div class="section-head"><div><span class="eyebrow">ACCOUNT & DATA</span><h2>账号与数据</h2></div></div>${activeUser?settingRow('user','账号管理','查看邮箱与同步状态','account-menu'):settingRow('cloud','云端账号','登录或注册你的云享谱账号','auth-open')}${settingRow('download','导出备份','保留配方、价格及成就','backup')}${settingRow('upload','导入备份','兼容旧版云享谱 JSON','import-json')}${settingRow('file','添加到主屏幕','安装应用与离线使用','install')}${settingRow('info','关于云享谱 Next','独立版本 · 原 Demo 保持不变','about')}${activeUser?settingRow('logout','退出登录','回到本机访客空间','auth-logout'):''}</section></div></div><div class="privacy-note"><span class="setting-icon">${I('checkCircle',22)}</span><div><strong>你的数据，由你掌控</strong><p>${activeUser?'Next 账号数据与原 Demo 独立；本机缓存仅在当前账号下展示。':'访客数据暂存在本机，登录不会自动上传；你可以主动迁移或导出备份。'}</p></div></div>`}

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
      if(incoming){const index=['all','recent','favorites','missing'].indexOf(recipeTab);tabs.style.setProperty('--segment-index',String(index));for(const b of tabs.querySelectorAll('button')){const selected=b.dataset.tab===recipeTab;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))}incoming.remove();const nextPanel=template.content.querySelector('.control-panel'),panel=tabs.parentElement;
        if(panel&&nextPanel){for(const child of [...panel.children])if(child!==tabs)child.remove();panel.append(...nextPanel.children);const head=main.querySelector('.page-heading');const nextHead=template.content.querySelector('.page-heading');head?.replaceWith(nextHead);while(panel.nextSibling)panel.nextSibling.remove();const nextTail=[...template.content.children].filter(x=>x!==nextPanel&&x!==nextHead);main.append(...nextTail)}else main.innerHTML=html
      }else main.innerHTML=html;
    }else main.innerHTML=html;
    for(const nav of app.querySelectorAll('.mobile-nav,.rail-nav'))nav.style.setProperty('--nav-index',String(navs.findIndex(n=>n.id===page)));

    for(const nav of app.querySelectorAll('.nav-item')){const selected=nav.dataset.page===page;nav.classList.toggle('active',selected);nav.setAttribute('aria-current',selected?'page':'false')}
    const crumb=app.querySelector('.desktop-crumb');if(crumb)crumb.innerHTML='<i></i>'+esc(navs.find(n=>n.id===page)?.name||'首页');
    if(!changed&&page==='home'){const rail=main.querySelector('.featured-marquee');if(rail)rail.scrollLeft=scroll}
  }else{app.innerHTML=shell(html);main=app.querySelector('#main')}
  app.removeAttribute?.('aria-busy');renderedPage=page;
  if(changed)window.scrollTo({top:0,behavior:'instant'});prepareImages(main);
  if(changed)playMotion(main,[{opacity:.82},{opacity:1}],{duration:215,easing:'ease-out'});revealIn(main)
  updateAccountChrome();
  if(page==='home')startMarquee(main);
  if(fid){const el=document.getElementById(fid);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(start,end)}catch{}}}
}
function makeOverlay(type,params={}){if(!overlay)lastFocus=document.activeElement;app.inert=true;overlay={type,...params};renderOverlay(true);const scroll=modal.querySelector('.dialog-scroll');if(scroll)scroll.scrollTop=0;requestAnimationFrame(()=>{(modal.querySelector('.dialog-heading')||modal.querySelector('.award-card'))?.focus({preventScroll:true})})}
function closeOverlay(restore=true){
  if(!overlay)return;if(overlay.type==='editor'&&draft){state.draft=clone(draft);persist(false)}if(overlay.type==='cook')stopTimer();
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
function createDialog(){return dialogFrame('新建配方','选择最适合你的方式',`<div class="choice-list">${state.draft?.name?choice('edit','继续上次草稿','继续编辑 '+esc(state.draft.name),'resume-draft','gold'):''}${choice('spark','智能导入','粘贴配方文字，解析食材与步骤','open-text-import','mint')}${choice('edit','手动创建','从零开始记录你的专属配方','manual-create','pink')}${choice('upload','导入 JSON','从旧版或其他设备迁移配方','import-json','soft')}</div><p class="footnote">你的新配方仅保存在当前独立工作区。</p>`)}
function textImportDialog(){return dialogFrame('智能导入','粘贴食谱，自动整理为可编辑的草稿',`<div class="import-hero">${I('spark',28)}<strong>把灵感带进云享谱</strong><p>支持常见中文食材数量、单位、制作步骤与链接。识别结果请手动核对。</p></div><label class="field-label" for="pasteInput">食谱原文</label><textarea id="pasteInput" class="paste-text" rows="10" placeholder="例如：&#10;巴斯克芝士蛋糕&#10;食材&#10;奶油奶酪 250克&#10;鸡蛋 3个&#10;细砂糖 80克&#10;制作步骤&#10;1. 搅拌至顺滑&#10;2. 烘烤至表面焦香"></textarea><div class="footnote">仅在本机进行文本解析，不向第三方发送配方。</div>`,`${btn('解析并编辑','parse-text','spark','dark wide')}`)}
function openEditor(r=null,resume=false){if(resume){draft=clone(state.draft)}else{draft=r?clone(r):freshRecipe();if(r?.seed){draft.id=id();delete draft.seed}}if(!draft.ingredients?.length)draft.ingredients=[freshIngredient()];makeOverlay('editor')}
const unitOptions=u=>[...new Set([...UNITS,unitName(u)])].map(x=>`<option ${x===unitName(u)?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('');
function ingredientEdit(row,index){const price=lookupPrice(row.name,state.prices,draft),up=itemUnitPrice(row,price),q=qty(row.amount);return `<div class="ingredient-edit" data-row="${row.id}"><div class="ingredient-edit-head"><span class="row-num">${String(index+1).padStart(2,'0')}</span><input class="ing-name" data-ing="name" data-id="${row.id}" list="ingredientNames" placeholder="食材名称" aria-label="食材名称 ${index+1}" value="${esc(row.name)}"><button class="icon-btn small" data-action="remove-ingredient" data-id="${row.id}" aria-label="移除食材 ${index+1}">${I('close',18)}</button></div><div class="ingredient-fields"><label><span>用量</span><input data-ing="amount" data-id="${row.id}" inputmode="decimal" placeholder="0" aria-label="用量" value="${esc(row.amount)}"></label><label><span>单位</span><select data-ing="unit" data-id="${row.id}" aria-label="单位">${unitOptions(row.unit)}</select></label><label class="manual-unit"><span>单价覆盖（元）</span><input data-ing="override" data-id="${row.id}" inputmode="decimal" type="number" min="0" step="any" placeholder="自动" aria-label="手动单价" value="${row.override??''}"></label></div><div class="ingredient-status" data-ing-status="${row.id}"><span class="${q!==null&&up?'status-good':'status-warn'}">${q!==null&&up?`${I('checkCircle',14)} ${up.mode==='manual'?'手动单价':'价格库已匹配'}`:`${I('info',14)} ${row.name?'待补价格或用量':'录入食材后自动匹配'}`}</span><strong>${q!==null&&up?money(q*up.value):'—'}</strong></div></div>`}
function field(label,fieldName,value,placeholder='',type='text',extra=''){return `<label class="form-field"><span>${label}</span><input data-draft="${fieldName}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra}></label>`}
function editorDialog(){const c=recipeCosts(draft,state.prices);const src=getCover(draft);const existing=state.recipes.some(r=>r.id===draft.id);return dialogFrame(existing?'编辑配方':'新建配方','记录你的味道',`<div class="editor-layout"><section class="editor-main"><div class="form-card"><div class="cover-edit tone-${catTone(draft.category)}">${src?`<img src="${esc(src)}" alt="配方封面">`:`<span>${I('image',30)}<strong>添加一张封面</strong><small>让配方更好辨认</small></span>`}<label class="cover-upload">${I('camera',18)} ${src?'更换封面':'选择图片'}<input type="file" id="coverFile" accept="image/*" hidden></label>${src?iconBtn('close','remove-cover','移除封面'):''}</div>${field('配方名称 *','name',draft.name,'例如：巴斯克芝士蛋糕','text','maxlength="120" required')}<div class="two-fields"><label class="form-field"><span>分类</span><select data-draft="category">${categoryList().map(x=>`<option ${x===draft.category?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('')}<option value="__custom">+ 新分类</option></select></label>${field('出品数量','yieldCount',draft.yieldCount,'选填','number','min="1" step="any" inputmode="decimal"')}</div><label class="form-field"><span>出品单位</span><select data-draft="yieldUnit">${['份','个','块','盒','杯','盘','条'].map(x=>`<option ${x===draft.yieldUnit?'selected':''}>${x}</option>`).join('')}</select></label></div>
  <div class="form-card"><div class="form-section-title"><div><h3>食材</h3><p>价格库自动计算 · 可手动覆盖单价</p></div><span class="subtle-badge">${draft.ingredients.length} 项</span></div><datalist id="ingredientNames">${state.prices.map(p=>`<option value="${esc(p.name)}"></option>`).join('')}</datalist><div class="ingredient-edit-list">${draft.ingredients.map(ingredientEdit).join('')}</div>${btn('添加食材','add-ingredient','plus','secondary wide')}</div>
  <div class="form-card"><div class="form-section-title"><div><h3>制作步骤</h3><p>每行一步，保存后可进入烹饪模式</p></div></div><textarea data-draft="steps" class="steps-text" rows="5" placeholder="1. 处理食材&#10;2. 开始制作">${esc(draft.steps.join('\n'))}</textarea></div>
  <div class="form-card advanced-card"><div class="form-section-title"><h3>成本补充</h3></div><div class="two-fields">${field('包装总成本（元）','packaging',draft.packaging,'0','number','min="0" step="any"')}${field('损耗加成（%）','loss',draft.loss,'0','number','min="0" max="100" step="any"')}</div>${field('单份预期售价（元）','sellingPrice',draft.sellingPrice,'选填','number','min="0" step="any"')}<p class="field-hint">损耗为食材成本的额外加成，不含人工、房租等费用。</p></div>
  <div class="form-card"><label class="form-field"><span>备注</span><textarea data-draft="note" rows="3" placeholder="口味、保存方法、注意事项">${esc(draft.note)}</textarea></label>${field('灵感来源链接','source',draft.source,'https://…','url')}</div></section>
  <aside class="editor-aside"><div class="cost-editor-card"><span class="eyebrow">COST PREVIEW</span><h3>实时成本</h3><div class="live-cost" id="editorCost">${money(c.total)}</div><p id="editorMissing">${c.missing.length?c.missing.length+' 项待补价格或用量 · 仅统计已知成本':'随配方自动更新'}</p><div class="cost-split"><span>出品单位成本</span><strong id="editorUnitCost">${c.perUnit!==null?money(c.perUnit):'—'}</strong></div><div class="cost-split"><span>参考毛利率</span><strong id="editorMargin">${c.margin!==null&&c.complete?c.margin.toFixed(1)+'%':'—'}</strong></div></div></aside></div>`,`<div class="footer-cost"><span>${c.complete?'预估总成本':'已知成本'}</span><strong id="editorFooterCost">${money(c.total)}</strong></div>${btn('保存配方','save-recipe','check','dark save-button')}`,'screen')}
function updateDraftCost(){if(!draft||overlay?.type!=='editor')return;const c=recipeCosts(draft,state.prices),v=money(c.total);for(const k of ['editorCost','editorFooterCost']){const e=document.getElementById(k);if(e)animateValue(e,c.total,money,Number(e.dataset.currentValue??e.textContent.replace(/[^0-9.-]/g,'')))}$('#editorMissing').textContent=c.missing.length?c.missing.length+' 项待补价格或用量 · 仅统计已知成本':'随配方自动更新';const uel=$('#editorUnitCost'),mel=$('#editorMargin');uel.textContent=c.perUnit!==null?money(c.perUnit):'—';mel.textContent=c.margin!==null&&c.complete?numberFormats.percent(c.margin):'—';for(const item of draft.ingredients){const el=modal.querySelector('[data-ing-status="'+item.id+'"]');if(!el)continue;const p=lookupPrice(item.name,state.prices,draft),u=itemUnitPrice(item,p),q=qty(item.amount);el.innerHTML=`<span class="${q!==null&&u?'status-good':'status-warn'}">${I(q!==null&&u?'checkCircle':'info',14)} ${q!==null&&u?u.mode==='manual'?'手动单价':'价格库已匹配':item.name?'待补价格或用量':'录入食材后自动匹配'}</span><strong>${q!==null&&u?money(q*u.value):'—'}</strong>`};clearTimeout(draftTimer);draftTimer=setTimeout(()=>{state.draft=clone(draft);persist(false)},450)}
function detailDialog(){const r=findRecipe(overlay.id);if(!r)return dialogFrame('配方不存在','可能已删除','<p>请返回工作台。</p>');const f=overlay.factor||1,c=recipeCosts(r,state.prices,f),visual=coverVisual(r),src=visual.src,reference=!c.complete;const colors=['#50a88e','#dba452','#d98ba6','#7b9fc9','#a48acb','#6ab7c3'];
  return dialogFrame(r.seed?'精选配方':'配方详情',r.seed?'来自原有精选库':'你的配方工作台',`<div class="detail-layout"><section class="detail-main"><div class="detail-cover tone-${catTone(r.category)}">${src?`<img src="${esc(src)}" alt="">`:`<div class="cover-art">${I(coverIcon(r.category),74)}</div>`}<span class="detail-cat">${esc(r.category)}</span>${src&&visual.reference?'<span class="cover-reference">分类示意</span>':''}</div><div class="detail-hero-title"><div><h1>${esc(r.name)}</h1><p>${r.ingredients.length} 项食材 · ${r.steps.length} 个步骤</p></div><button class="icon-btn detail-favorite ${favored(r.id)?'selected':''}" data-action="favorite" data-id="${r.id}" aria-label="收藏配方" aria-pressed="${favored(r.id)}">${I('heart',24)}</button></div>
  <div class="scaling-card"><div><strong>份量换算</strong><p>${c.units!==null?nspan(c.units,'qty','yield')+esc(r.yieldUnit):'按原配方倍数调整'}</p></div><div class="stepper"><button data-action="factor-minus" aria-label="减少份量">${I('minus',18)}</button><strong id="factorValue">${nspan(f,'qty','factor')}×</strong><button data-action="factor-plus" aria-label="增加份量">${I('plus',18)}</button></div></div>
  <div class="detail-section"><div class="section-head"><h2>食材清单</h2><button class="text-link" data-action="add-shopping" data-id="${r.id}">${I('shopping',17)} 加采购清单</button></div><div class="ingredient-list">${c.rows.length?c.rows.map((x,i)=>`<div class="ingredient-display"><span><strong>${esc(x.name)}</strong><small>${x.mode==='manual'?'手动单价':x.price?(x.cost===null?'已匹配 · 请确认计量规格':esc(x.price.name)):x.name==='有夹心'?'可选追加用量 · 需确认': '价格未匹配'}</small></span><span>${x.scaled===null?esc(x.amount||x.unit):nspan(x.scaled,'qty','qty-'+i)+' '+esc(x.unit)}</span><strong class="${x.cost===null?'cost-unknown':''}">${x.cost===null?'待补':nspan(x.cost,'money','cost-'+i)}</strong></div>`).join(''):'<p class="footnote">此配方未提供食材量。</p>'}</div>${c.missing.length?'<p class="footnote cost-help">待补项目不能按零元计算。若原料是包、袋等规格或可选用量，请先确认实际净重/单价。 <button class="text-link" data-action="edit-recipe" data-id="'+r.id+'">'+(r.seed?'另存并补录':'补录规格/单价')+' '+I('chevron',14)+'</button></p>':''}</div>
  <div class="detail-section"><div class="section-head"><h2>制作步骤</h2></div>${r.steps.length?`<ol class="steps-list">${r.steps.map((s,i)=>`<li><span>${String(i+1).padStart(2,'0')}</span><p>${esc(s)}</p></li>`).join('')}</ol>`:'<p class="footnote">原配方未记录具体操作步骤。有食材清单即可开始自由制作，按你的实际工艺完成。</p>'}</div>
  ${r.note?`<div class="detail-section"><h2>制作笔记</h2><p class="recipe-note">${esc(r.note)}</p></div>`:''}${/^https?:\/\//i.test(r.source)?`<div class="detail-section"><a class="source-link" href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${I('link',18)} 原文链接 ${I('upRight',14)}</a></div>`:''}</section>
  <aside class="detail-aside"><div class="cost-panel"><div class="cost-top"><span class="eyebrow">COST ANALYSIS</span><span class="cost-icon">${I('calc',24)}</span></div><span class="cost-label">${reference?'已知食材及补充成本':'预估总成本'}</span><div class="cost-number">${nspan(c.total,'money','total')}</div><span class="cost-note ${reference?'warning':''}">${reference?(c.rows.length?'有 '+c.missing.length+' 项待确认价格或规格，仅统计已知成本':'尚未填写食材，无法核算完整成本'):'按当前价格库估算'}</span><div class="cost-metrics"><div><small>单份成本</small><strong>${c.perUnit!==null?nspan(c.perUnit,'money','unit'):'—'}</strong></div><div><small>毛利率</small><strong>${c.margin!==null&&c.complete?nspan(c.margin,'percent','margin'):'—'}</strong></div></div><div class="cost-breakdown"><h3>${reference?'已计价食材占比':'食材占比'}</h3>${c.rows.filter(x=>x.cost!==null).sort((a,b)=>b.cost-a.cost).slice(0,6).map((x,i)=>{const share=c.raw>0?x.cost/c.raw*100:0;return `<div class="bar-row"><div><span><i class="bar-dot" style="background:${colors[i%6]}"></i>${esc(x.name)}</span><span class="bar-values"><small>${share.toFixed(1)}%</small><strong>${money(x.cost)}</strong></span></div><span class="bar-track" role="img" aria-label="${esc(x.name)}占已计价食材成本 ${share.toFixed(1)}%"><i style="width:${share}%;background:${colors[i%6]}"></i></span></div>`}).join('')||'<p class="footnote">暂无已知成本。</p>'}${c.loss||c.packaging?`<div class="cost-split"><span>损耗及包装</span><strong>${nspan(c.loss+c.packaging,'money','extras')}</strong></div>`:''}</div></div></aside></div>`,`<div class="footer-cost"><span>${reference?'已知成本':'总成本'}</span><strong>${nspan(c.total,'money','footer-total')}</strong></div>${btn(canCook(r)?'开始制作':r.seed?'保存到我的配方':'补充配方',canCook(r)?'cook':r.seed?'copy-recipe':'edit-recipe',canCook(r)?'play':r.seed?'copy':'edit','dark save-button','data-id="'+r.id+'"')}`,'screen',detailMenu(r))}
function detailMenu(r){const key='data-id="'+r.id+'"';return `<details class="detail-menu"><summary class="icon-btn" aria-label="更多配方操作">${I('more',22)}</summary><div class="detail-menu-pop" role="group" aria-label="配方操作">${btn(r.seed?'保存到我的配方':'编辑配方',r.seed?'copy-recipe':'edit-recipe',r.seed?'copy':'edit','menu-action',key)}${btn('分享配方文本','share-recipe','share','menu-action',key)}${btn('导出此配方','export-recipe','download','menu-action',key)}${!r.seed?btn('删除配方','delete-recipe','trash','menu-action danger',key):''}</div></details>`}
function priceDetailDialog(){const i=overlay.index,p=state.prices[i];if(!p)return dialogFrame('材料不存在','','<p>请返回价格库。</p>');const related=state.recipes.filter(r=>r.ingredients.some(x=>lookupPrice(x.name,state.prices,r)?.name===p.name));return dialogFrame(p.name,p.group,`<div class="price-detail-hero">${priceArt(p.group,35)}<div><small>当前单价</small><strong>¥${displayQty(p.unitPrice)}</strong><span>/ ${esc(p.unit)}</span></div></div><div class="detail-info"><div><span>采购规格</span><strong>${esc(p.spec||'未填写')}</strong></div><div><span>来源</span><strong>${esc(p.source||'未填写')}</strong></div><div><span>产地</span><strong>${esc(p.origin||'未填写')}</strong></div><div><span>更新时间</span><strong>${esc(p.updatedAt||'未填写')}</strong></div><div><span>关联个人配方</span><strong>${related.length} 份</strong></div></div><p class="footnote">修改采购价格后，个人配方的相关成本会实时重新计算。</p>${related.length?related.map(recipeRow).join(''):''}`,`${btn('编辑价格','edit-price','edit','dark wide','data-index="'+i+'"')}`)}
function priceFormDialog(){const p=priceEditIndex>=0?state.prices[priceEditIndex]:null;return dialogFrame(p?'编辑采购价格':'添加原材料价格','填写真实采购价，自动换算为单位价格',`<form id="priceForm" class="price-form"><label class="form-field"><span>材料名称 *</span><input name="name" required value="${esc(p?.name||'')}" placeholder="例如：低筋面粉"></label><label class="form-field"><span>分类</span><input name="group" value="${esc(p?.group||'自定义')}" list="priceGroups" placeholder="材料分类"><datalist id="priceGroups">${[...new Set(state.prices.map(x=>x.group))].map(g=>`<option value="${esc(g)}"></option>`).join('')}</datalist></label><div class="two-fields"><label class="form-field"><span>采购总价（元）*</span><input name="total" required type="number" min="0" step="any" value="${p?.unitPrice??''}" inputmode="decimal"></label><label class="form-field"><span>采购数量 *</span><input name="quantity" required type="number" min="0.001" step="any" value="1" inputmode="decimal"></label></div><label class="form-field"><span>采购单位</span><select name="unit">${unitOptions(p?.unit||'千克(kg)')}</select></label><div class="price-preview"><span>换算单价</span><strong id="pricePreview">${p?money(p.unitPrice):'—'}</strong></div><label class="form-field"><span>规格（选填）</span><input name="spec" value="${esc(p?.spec||'')}" placeholder="例如：500g/袋"></label><label class="form-field"><span>备注 / 供应商</span><input name="source" value="${esc(p?.source||'自定义采购价格')}"></label></form>${p?`<button class="text-link danger-text" data-action="delete-price" data-index="${priceEditIndex}">${I('trash',17)} 删除该价格记录</button>`:''}`,`${btn('保存价格','save-price','check','dark wide')}`)}
function globalSearchDialog(){return dialogFrame('搜索','查找配方、食材和价格',`<div class="search-field modal-search">${I('search',21)}<input id="globalQuery" type="search" aria-label="全局搜索" placeholder="试试「巧克力」「鸡蛋」" value="${esc(overlay.q||'')}"></div><div id="globalResults">${searchResults(overlay.q||'')}</div>`)}
function searchResults(q){if(!q.trim())return `<div class="empty-card compact-empty"><span class="empty-icon">${I('search',28)}</span><p>搜索你的配方、精选配方和材料报价</p></div>`;const rr=allRecipes().filter(r=>matches(r,q)).slice(0,8),pp=state.prices.map((p,i)=>({p,i})).filter(({p})=>norm(p.name).includes(norm(q))).slice(0,6);return `${rr.length?'<h3 class="small-heading">配方</h3>'+rr.map(recipeRow).join(''):''}${pp.length?'<h3 class="small-heading">原材料</h3>'+pp.map(({p,i})=>`<button class="setting-row" data-action="price-detail" data-index="${i}"><span class="setting-icon">${I('box',20)}</span><span><strong>${esc(p.name)}</strong><small>${money(p.unitPrice)} / ${esc(p.unit)}</small></span>${I('chevron',17)}</button>`).join(''):''}${!rr.length&&!pp.length?'<p class="footnote">没有匹配的结果。</p>':''}`}
function shoppingDialog(){return dialogFrame('采购清单','从配方自动汇总食材，逐项勾选',`<div class="shopping-summary"><strong>${state.shopping.filter(x=>!x.done).length} 项待采购</strong><small>${state.shopping.filter(x=>x.done).length} 项已完成</small></div>${state.shopping.length?state.shopping.map(x=>`<div class="shopping-row ${x.done?'done':''}"><label><input type="checkbox" data-shopping-id="${x.id}" ${x.done?'checked':''}><span class="custom-check">${I('check',17)}</span><span><strong>${esc(x.name)}</strong><small>${displayQty(x.amount)} ${esc(x.unit)}</small></span></label>${iconBtn('close','remove-shopping','删除采购项','data-id="'+x.id+'"')}</div>`).join(''):'<div class="empty-card"><span class="empty-icon">'+I('shopping',30)+'</span><strong>还没有采购项目</strong><p>在配方详情中加入采购清单。</p></div>'}`,`${btn('清除已完成','clear-shopping','trash','secondary')}${btn('导出清单','export-shopping','download','dark')}`)}
function historyDialog(){return dialogFrame('价格变动','本地采购价格修改记录',state.priceHistory.length?state.priceHistory.slice(0,60).map(h=>`<div class="history-row"><span class="setting-icon tone-${h.after>h.before?'pink':'mint'}">${I(h.after>h.before?'upRight':'arrowDown',20)}</span><span><strong>${esc(h.name)}</strong><small>${esc(h.at.slice(0,10))} · ${esc(h.unit)}</small></span><div><small>${h.before===null?'新增':money(h.before)}</small><strong>${money(h.after)}</strong></div></div>`).join(''):'<div class="empty-card"><span class="empty-icon">'+I('clock',31)+'</span><strong>尚无价格变动</strong><p>修改采购价后在这里查看记录。</p></div>')}
function cookDialog(){
 const r=findRecipe(overlay.id);if(!canCook(r))return dialogFrame('制作模式','','<p>此配方没有食材或制作步骤。</p>');
 const count=cookCount(r),done=cookDone.size,prep=ingredientMode(r),f=overlay.factor||1;
 return dialogFrame('制作模式',r.name,`<div class="cook-journey ${prep?'prep-journey':'step-journey'}"><div class="cook-sticky"><div class="cook-sticky-top"><span class="eyebrow">${prep?'自由制作 · 食材清单':'YOUR COOKING JOURNEY'}</span><strong id="cookCount">${done} / ${count} 已完成</strong></div><div class="cook-meter" role="progressbar" aria-label="制作进度" aria-valuenow="${done}" aria-valuemax="${count}"><i style="transform:scaleX(${done/count})"></i></div></div><div class="cook-intro"><div class="eyebrow">PREPARE · ${displayQty(overlay.factor||1)}×</div><h2>${prep?'备好食材，做出好味道。':'每一步，都是好味道。'}</h2><p>${prep?'这份配方只有食材清单，没有记录工艺。按倍数称量、勾选备料，再按照自己的方法完成制作。':'向下滑动查看制作过程。完成一步就打勾，随时可以返回查看或使用计时器。'}</p><div class="cook-timer"><span class="setting-icon">${I('clock',25)}</span><div><span>烹饪计时</span><strong id="timerDisplay">${formatTime(timerRemaining)}</strong></div>${btn(activeTimer?'暂停':timerRemaining?'继续':'5 分钟',activeTimer?'timer-pause':'timer-start',activeTimer?'pause':'play','secondary compact')}</div><div class="timer-quick">${btn('+1 分钟','timer-add','plus','secondary compact')}${btn('重置','timer-reset','clock','secondary compact')}</div></div><div class="cook-steps">${(prep?r.ingredients:r.steps).map((step,i)=>`<article class="cook-step ${prep?'prep-step':''} ${cookDone.has(i)?'done':''} ${i===cookIndex?'current':''}" data-cook-index="${i}"><div class="cook-step-top"><span class="cook-step-number">${String(i+1).padStart(2,'0')}</span><span class="cook-status">${cookStatus(r,i,cookDone.has(i))}</span></div><h3>${prep?esc(step.name):esc(step)}</h3>${prep?`<span class="prep-quantity">${qty(step.amount)===null?esc(step.amount||step.unit):displayQty(qty(step.amount)*f)+' '+esc(step.unit)}</span>`:''}${btn(cookButton(r,cookDone.has(i)),'cook-step',cookDone.has(i)?'checkCircle':'check',cookDone.has(i)?'secondary compact':'dark compact','data-index="'+i+'" aria-pressed="'+cookDone.has(i)+'"')}</article>`).join('')}</div><p class="cook-finish-note">${cookNote(r,done)}</p></div>`,`${btn('上一步','cook-prev','arrow','secondary',cookIndex===0?'disabled':'')}${btn(cookNextLabel(r,done),'cook-next',done===count||!prep&&cookIndex===count-1?'check':'chevron','dark')}`,'screen')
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
 return `<div class="overlay-backdrop award-overlay" data-action="dismiss"><article class="award-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="award-title"><svg class="award-orbit" aria-hidden="true"><defs><linearGradient id="award-orbit-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b18d51" stop-opacity=".12"/><stop offset=".48" stop-color="#ead29b"/><stop offset="1" stop-color="#7dba9e"/></linearGradient></defs><rect class="award-orbit-path" x="1" y="1" rx="29" pathLength="100" fill="none" stroke="url(#award-orbit-gold)" stroke-width="1.5"/></svg><div class="award-line"></div><div class="award-emblem"><div class="award-particles" aria-hidden="true">${particles}</div>${awardImage('award-medal')}</div><div class="award-kicker">ACHIEVEMENT UNLOCKED <span>·</span> NO. ${String(Math.max(1,state.milestones.length-state.milestones.findIndex(x=>x.id===m.id))).padStart(2,'0')}</div><h1 id="award-title">制作达成</h1><p class="award-copy">每一份热爱，都值得被记录。</p><div class="award-recipe">${r?coverHTML(r):''}<div><strong>${esc(m.name)}</strong><small>${milestoneLabel(m)} · ${displayQty(m.factor)}×</small><small>${esc(new Date(m.at).toLocaleDateString('zh-CN'))}</small></div><span class="award-check">${I('check',18)}</span></div><button class="award-collect" data-action="${overlay.review?'milestone-all':'close'}">${I('check',18)} ${overlay.review?'返回荣誉收藏':'收下成就'}</button><div class="award-line bottom"></div></article></div>`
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
 return dialogFrame(verify?'查收验证邮件':signup?'注册云享谱':'欢迎回来','你的配方，在每一台设备上都在',`<div class="auth-intro"><span class="auth-brand">${asset('brand/yunzai-launch')?`<img src="${asset('brand/yunzai-launch')}" alt="">`:brand()}</span><h2>${verify?'再一步，就可以开始。':signup?'开启你的云端厨房':'登录云享谱账号'}</h2><p>${verify?'若邮箱可用于注册，请打开收到的验证邮件，完成验证后返回登录。': '登录后可在不同设备管理独立的 Next 账号数据。'}</p></div>${offline?`<div class="auth-offline"><p>独立 HTML 支持访客模式。请通过在线版进行登录与注册。</p><a class="btn dark wide" href="${NEXT_SITE_URL}" target="_blank" rel="noopener">打开在线版 ${I('upRight',18)}</a></div>`:verify?`<div class="auth-form">${btn('返回登录','auth-mode','arrow','dark wide','data-mode="signin"')}</div>`:`<div class="auth-segment"><button data-action="auth-mode" data-mode="signin" aria-pressed="${!signup}">登录</button><button data-action="auth-mode" data-mode="signup" aria-pressed="${signup}">注册</button></div><form id="authForm" class="auth-form" autocomplete="on"><label class="form-field"><span>邮箱</span><input id="authEmail" type="email" name="email" autocomplete="email" placeholder="your@email.com" required maxlength="254"></label>${signup?`<label class="form-field"><span>昵称（可选）</span><input name="name" maxlength="30" autocomplete="nickname" placeholder="你的称呼"></label>`:''}<label class="form-field"><span>密码</span><input id="authPassword" name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" required minlength="${signup?8:1}" placeholder="${signup?'至少 8 位':'输入密码'}"></label><div class="auth-error" id="authError" role="status">${esc(authProblem)}</div><button class="btn dark wide" type="submit" data-action="auth-submit">${signup?'注册账号':'登录'} ${I('chevron',18)}</button><p class="footnote">${signup?'注册后按邮件提示验证邮箱；已有旧版账号可以直接登录。':'没有账号？切换上方注册。密码只发送给 Supabase 认证服务。'}</p></form>`}`,'','sheet')
}
function accountDialog(){
 if(!activeUser)return authDialog();
 return dialogFrame('账号中心','独立 Next 云端空间',`<div class="account-dialog-profile"><span class="avatar">${avatarHTML()}</span><div><h2>${esc(userName())}</h2><p>${esc(activeUser.email||'已登录')}</p></div></div>${accountSyncCard()}${settingRow('edit','编辑资料','更换昵称和头像','edit-profile')}${settingRow('download','导出备份','保存此账号当前数据','backup')}${settingRow('logout','退出登录','保留未同步的本机缓存','auth-logout')}`)
}
function profileDialog(){
 const choices=[['yunzai','云仔'],['hero','烘焙'],['explore','灵感'],['launch','你好'],['initial','姓名']];
 return dialogFrame('编辑个人资料',activeUser?'资料随账号同步':'本机访客资料',`<div class="avatar-editor"><span class="avatar profile-preview">${avatarHTML()}</span><label class="text-link avatar-upload-label">${I('camera',18)} 上传照片<input id="profileAvatarUpload" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><div class="avatar-choices">${choices.map(([value,label])=>{const key=({yunzai:'brand/app-icon',hero:'brand/yunzai-hero',explore:'brand/yunzai-explore',launch:'brand/yunzai-launch'})[value];return `<button class="avatar-choice ${profileAvatarDraft===value?'chosen':''}" data-action="avatar-choice" data-avatar="${value}" aria-label="${label}" aria-pressed="${profileAvatarDraft===value}">${key&&asset(key)?`<img src="${asset(key)}" alt="">`:I('user',23)}</button>`}).join('')}</div></div><label class="form-field"><span>昵称</span><input id="profileName" value="${esc(state.profile.name)}" maxlength="30" placeholder="你希望被怎样称呼"></label>`,btn('保存资料','save-profile','check','dark wide'))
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
 case 'about':return dialogFrame('关于云享谱 Next','独立新版 · v1.0',`<div class="about-card">${brand()}<h2>云享谱</h2><p>记录配方，算清成本。让下厨成为更自在的一件事。</p></div><div class="detail-info"><div><span>数据</span><strong>访客本机 · 云账号独立隔离</strong></div><div><span>原材料参考价</span><strong>${activePriceCount()} 种参考材料</strong></div><div><span>精选配方</span><strong>58 份</strong></div><div><span>网络</span><strong>Supabase 账号 · Next 专用工作区</strong></div></div>`);
 case 'install':return dialogFrame('添加到主屏幕','像 App 一样使用云享谱',`<div class="choice-row static"><span class="choice-icon tone-mint">${I('download',27)}</span><span><strong>浏览器安装</strong><small>Chrome / Edge：地址栏安装图标或菜单里的安装应用。</small></span></div><div class="choice-row static"><span class="choice-icon tone-pink">${I('share',27)}</span><span><strong>iPhone / iPad</strong><small>用 Safari 打开 HTTPS 地址，分享 → 添加到主屏幕。</small></span></div><p class="footnote">独立 HTML 文件可直接打开；浏览器 PWA 安装需要 localhost 或 HTTPS。备份可在设备间导入。</p>`,installPrompt?btn('安装应用','do-install','download','dark wide'):'');
 case 'backup-import':return dialogFrame('导入数据','确认要合并到独立新版工作区',`<div class="import-hero">${I('file',27)}<h3>已识别 ${overlay.backup.recipes.length} 份配方</h3><p>另包含 ${overlay.backup.prices.length} 条价格记录。不会覆盖原 Demo 数据。</p></div>${overlay.backup.prices.length?`<label class="check-label"><input id="includePrices" type="checkbox"><span>同时合并价格库（更新同名材料）</span></label>`:''}<p class="footnote">重复配方会按内容合并；收藏、采购和制作里程碑随备份恢复。勾选后才更新同名价格。</p>`,btn('确认导入','confirm-import','download','dark wide'));
 case 'confirm':return dialogFrame(overlay.title,'请确认',`<div class="confirm-body"><span class="empty-icon pink">${I('info',28)}</span><p>${esc(overlay.message)}</p></div>`,`${btn('取消','close','', 'secondary')}${btn(overlay.label||'确认','confirm-action','check',overlay.danger?'danger-solid':'dark')}`);
 default:return dialogFrame('云享谱','','<p>暂无内容</p>')
 }}
function renderOverlay(force=false){
 if(!overlay){app.inert=false;modal.innerHTML='';document.body.classList.remove('modal-open');return}
 document.body.classList.add('modal-open');const changed=force||overlay.type!==renderedOverlay;const previous=changed?null:numberSnapshot(modal),scroll=changed?0:modal.querySelector('.dialog-scroll')?.scrollTop||0;
 const old=modal.querySelector('.overlay-backdrop'),oldDialog=modal.querySelector('.dialog');stopReveal(modal);
 const html=({create:createDialog,textImport:textImportDialog,editor:editorDialog,detail:detailDialog,priceDetail:priceDetailDialog,priceForm:priceFormDialog,globalSearch:globalSearchDialog,shopping:shoppingDialog,history:historyDialog,cook:cookDialog,milestone:milestoneDialog}[overlay.type]||otherDialog)();
 // Keep the actual backdrop and dialog on updates, avoiding backdrop flicker.
 if(overlay.type!=='milestone'&&old?.matches?.('.overlay-backdrop')&&oldDialog?.matches?.('.dialog')&&document.createElement){
  const template=document.createElement('template');template.innerHTML=html;const incoming=template.content.querySelector('.dialog');cancelMotion(old);cancelMotion(oldDialog);old.style.pointerEvents='';oldDialog.className=incoming.className;if(!changed&&overlay.type==='detail'){for(const sel of ['.scaling-card','.ingredient-list','.cost-panel','.footer-cost']){const target=oldDialog.querySelector(sel),next=incoming.querySelector(sel);if(target&&next)target.innerHTML=next.innerHTML}}else oldDialog.innerHTML=incoming.innerHTML;
 }else modal.innerHTML=html;
 const el=modal.querySelector('.dialog-scroll');if(el)el.scrollTop=scroll;renderedOverlay=overlay.type;
 prepareImages(modal);animateNumbers(modal,previous,numberFormats,changed&&overlay.type==='detail');
 if(changed){const dialog=modal.querySelector('.dialog');playMotion(dialog,[{opacity:.72},{opacity:1}],{duration:210});revealIn(modal,el?.matches?.('.dialog-scroll')?el:null)}
}

function openDetail(rid){const r=findRecipe(rid);if(!r){toast('找不到此配方','warn');return}state.recent=[rid,...state.recent.filter(x=>x!==rid)].slice(0,20);persist(false);makeOverlay('detail',{id:rid,factor:1})}
function saveDraft(){if(!draft?.name.trim()){toast('请填写配方名称','warn');modal.querySelector('[data-draft="name"]')?.focus();return}const normalized=normalizeRecipe({...draft,updatedAt:new Date().toISOString()},{id:draft.id});if(!normalized)return;const prior=clone(state),idx=state.recipes.findIndex(x=>x.id===normalized.id);if(idx>=0)state.recipes[idx]=normalized;else state.recipes.unshift(normalized);state.draft=null;state.recent=[normalized.id,...state.recent.filter(x=>x!==normalized.id)];if(!persist()){state=prior;return}clearTimeout(draftTimer);draft=null;page='recipes';recipeTab='all';filter.recipes='全部';query.recipes='';renderMain();makeOverlay('detail',{id:normalized.id,factor:1});toast('配方已保存')}
function download(filename,data,type='application/json'){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function copyText(s){try{await navigator.clipboard.writeText(s);return true}catch{let ta=document.createElement('textarea');ta.value=s;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();let ok=document.execCommand('copy');ta.remove();return ok}}
function confirmAction(title,message,callback,label='确认',danger=false){makeOverlay('confirm',{title,message,callback,label,danger})}
function priceFormValue(){let f=$('#priceForm');if(!f)return null;let d=Object.fromEntries(new FormData(f)),total=qty(d.total),amount=qty(d.quantity);return {d,total,amount,unitPrice:total!==null&&amount>0?total/amount:null}}
function savePrice(){let f=$('#priceForm');if(!f?.reportValidity())return;let {d,unitPrice}=priceFormValue();if(unitPrice===null||!d.name.trim()){toast('请填写有效的材料名称和采购规格','warn');return}let original=priceEditIndex>=0?state.prices[priceEditIndex]:null;const duplicate=state.prices.findIndex(p=>norm(p.name)===norm(d.name));if(duplicate>=0&&duplicate!==priceEditIndex){toast('已有同名材料，请在原记录中编辑','warn');return}let unit=unitName(d.unit),kind=['克(g)','千克(kg)','毫升(ml)','升(L)'].includes(unit)?'weight':'piece';const p=normalizePrice({name:d.name,group:d.group,unit,unitPrice,kind,yuanPerKg:unit==='克(g)'?unitPrice*1000:unit==='千克(kg)'?unitPrice:(original?.unit===unit&&original.yuanPerKg!=null&&original.unitPrice>0?original.yuanPerKg*unitPrice/original.unitPrice:null),spec:d.spec||d.quantity+' '+unit,source:d.source||'自定义采购价格',updatedAt:new Date().toISOString().slice(0,10),origin:original?.origin||''});let old=clone(state);if(priceEditIndex>=0)state.prices[priceEditIndex]=p;else state.prices.push(p);state.priceHistory.unshift({name:p.name,before:original?.unitPrice??null,after:p.unitPrice,unit,purchase:unit,at:new Date().toISOString()});if(!persist()){state=old;return}page='prices';filter.prices='全部';query.prices='';renderMain();makeOverlay('priceDetail',{index:state.prices.indexOf(p)});toast('价格已更新，相关配方自动重算')}
async function coverUpload(file){if(!file)return;if(file.size>20*1024*1024){toast('请选择 20 MB 以内的图片','warn');return}try{const url=URL.createObjectURL(file);let im=new Image();im.src=url;await im.decode();let scale=Math.min(1,900/Math.max(im.width,im.height)),canvas=document.createElement('canvas');canvas.width=Math.round(im.width*scale);canvas.height=Math.round(im.height*scale);canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);draft.cover=canvas.toDataURL('image/webp',.8);URL.revokeObjectURL(url);renderOverlay();updateDraftCost();toast('已添加封面')}catch{toast('无法读取这张图片，请尝试 JPEG 或 PNG','warn')}}
const actions={
 navigate:e=>openPage(e.dataset.page),
 'go-home':()=>openPage('home'),'go-recipes':()=>{recipeTab='all';openPage('recipes')},'go-prices':()=>openPage('prices'),'go-discover':()=>openPage('discover'),
 'go-favorites':()=>{recipeTab='favorites';filter.recipes='全部';query.recipes='';openPage('recipes')},
 'go-missing':()=>{recipeTab='missing';filter.recipes='全部';query.recipes='';openPage('recipes')},
 create:()=>makeOverlay('create'),
 'manual-create':()=>openEditor(),
 'resume-draft':()=>openEditor(null,true),
 'open-text-import':()=>makeOverlay('textImport'),
 'parse-text':()=>{const text=$('#pasteInput')?.value||'';if(!text.trim()){toast('请先粘贴食谱内容','warn');return}draft=parseRecipeText(text);makeOverlay('editor');toast('解析完成，请核对食材与步骤')},
 detail:e=>openDetail(e.dataset.id),
 close:()=>closeOverlay(),
 dismiss:e=>{if(e===event.target)closeOverlay()},
 favorite:e=>{let rid=e.dataset.id;if(favored(rid)){state.favorites=state.favorites.filter(x=>x!==rid);toast('已取消收藏')}else{state.favorites.unshift(rid);toast('已收藏配方')}persist(false);const selected=favored(rid);if(page==='home'||page==='me'||(page==='recipes'&&recipeTab==='favorites'))renderMain();
 for(const b of document.querySelectorAll?.('[data-action="favorite"]')||[]){if(b.dataset.id!==rid)continue;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',selected?'取消收藏':'收藏配方');spring(b.querySelector('svg')||b)}},
 filter:e=>{filter[e.dataset.key]=e.dataset.value;renderMain()},
 'recipe-tab':e=>{recipeTab=e.dataset.tab;filter.recipes='全部';renderMain()},
 'toggle-layout':()=>{listMode=listMode==='grid'?'list':'grid';renderMain()},
 'clear-search':e=>{query[e.dataset.key||page]='';renderMain(true)},
 'global-search':()=>makeOverlay('globalSearch',{q:''}),
 'add-ingredient':()=>{draft.ingredients.push(freshIngredient());renderOverlay();updateDraftCost();requestAnimationFrame(()=>{modal.querySelector('.ingredient-edit:last-child .ing-name')?.focus({preventScroll:true})})},
 'remove-ingredient':e=>{draft.ingredients=draft.ingredients.filter(x=>x.id!==e.dataset.id);if(!draft.ingredients.length)draft.ingredients=[freshIngredient()];renderOverlay();updateDraftCost()},
 'remove-cover':()=>{draft.cover='';renderOverlay();updateDraftCost()},
 'save-recipe':saveDraft,
 'edit-recipe':e=>openEditor(findRecipe(e.dataset.id)),
 'copy-recipe':e=>{const r=findRecipe(e.dataset.id);if(!r)return;let n=clone(r);n.id=id();delete n.seed;state.recipes.unshift(n);if(persist()){renderMain();makeOverlay('detail',{id:n.id,factor:1});toast('已保存到我的配方')}else state.recipes.shift()},
 'delete-recipe':e=>{const r=findRecipe(e.dataset.id);if(!r||r.seed)return;confirmAction('删除配方？','将从当前工作区删除「'+r.name+'」，不会影响旧 Demo。',()=>{state.recipes=state.recipes.filter(x=>x.id!==r.id);state.favorites=state.favorites.filter(x=>x!==r.id);state.plans=state.plans.filter(x=>x.recipeId!==r.id);persist();closeOverlay(false);renderMain();toast('配方已删除')},'删除',true)},
 'factor-plus':()=>{overlay.factor=Math.min(20,(overlay.factor||1)+.5);renderOverlay()},
 'factor-minus':()=>{overlay.factor=Math.max(.5,(overlay.factor||1)-.5);renderOverlay()},
 'add-shopping':e=>{const r=findRecipe(e.dataset.id);if(!r)return;addToShopping(state,r,overlay?.factor||1);persist();toast('已加入采购清单')},
 'share-recipe':async e=>{const r=findRecipe(e.dataset.id),f=overlay?.factor||1,c=recipeCosts(r,state.prices,f),s=r.name+'\n食材\n'+c.rows.map(x=>x.name+' '+(x.scaled===null?x.amount:displayQty(x.scaled))+' '+x.unit).join('\n')+'\n制作步骤\n'+r.steps.map((x,i)=>(i+1)+'. '+x).join('\n');if(await copyText(s))toast('配方文本已复制');else download(r.name+'.txt',s,'text/plain')},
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
document.addEventListener('click',e=>{const menu=modal.querySelector('.detail-menu[open]');if(menu&&!menu.contains?.(e.target))menu.removeAttribute('open');const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const act=b.dataset.action;if(act==='dismiss'){if(e.target===b)closeOverlay();return}if(b.tagName==='A')return;e.preventDefault();if(b.matches?.('.btn,.icon-btn,.chip,.stepper button')&&!b.matches?.('.nav-item,[data-action=recipe-tab],.menu-action'))spring(b);b.closest?.('.detail-menu')?.removeAttribute('open');try{actions[act]?.(b,e)}catch(err){console.error(err);toast('操作未完成，请重试','warn')}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.query){query[t.dataset.query]=t.value;renderMain(true);return}if(t.id==='globalQuery'){overlay.q=t.value;$('#globalResults').innerHTML=searchResults(t.value);return}if(t.dataset.draft&&draft){const k=t.dataset.draft;draft[k]=k==='steps'?t.value.split(/\r?\n/).filter(Boolean):['packaging','loss'].includes(k)?Math.max(0,num(t.value)):t.value;updateDraftCost();return}if(t.dataset.ing&&draft){const r=draft.ingredients.find(x=>x.id===t.dataset.id);if(r){r[t.dataset.ing]=t.dataset.ing==='override'?qty(t.value):t.value;updateDraftCost()}return}if(t.closest('#priceForm')){const p=priceFormValue();$('#pricePreview').textContent=p?.unitPrice!==null?'¥'+displayQty(p.unitPrice)+' / '+p.d.unit:'—'}});
document.addEventListener('change',e=>{const t=e.target;if(t.matches('[data-sort]')){recipeSort=t.value;renderMain();return}if(t.dataset.draft==='category'&&t.value==='__custom'){const val=window.prompt('输入新分类名称');if(val?.trim()){let x=val.trim().slice(0,28);if(!categoryList().includes(x))state.categories.push(x);draft.category=x;persist(false)}else draft.category='其他';renderOverlay();updateDraftCost();return}if(t.id==='profileAvatarUpload'){void uploadProfileAvatar(t.files[0]);return}if(t.id==='coverFile'){coverUpload(t.files[0]);return}if(t.dataset.shoppingId){let x=state.shopping.find(i=>i.id===t.dataset.shoppingId);if(x)x.done=t.checked;persist();renderOverlay();return}if(t.id==='importFile'&&t.files?.[0]){t.files[0].text().then(x=>{const b=parseBackup(x);makeOverlay('backup-import',{backup:b})}).catch(()=>toast('无法识别 JSON 备份文件','warn'));return}});
document.addEventListener('submit',e=>{if(e.target.id==='authForm'){e.preventDefault();void submitAuth()}});
document.addEventListener('keydown',e=>{if(overlay&&e.key==='Escape'){e.preventDefault();const menu=modal.querySelector('.detail-menu[open]');if(menu?.matches?.('.detail-menu[open]')){menu.removeAttribute('open');menu.querySelector('summary')?.focus();return}closeOverlay();return}if(overlay&&e.key==='Tab'){const tabbables=[...modal.querySelectorAll('button:not([disabled]),input:not([hidden]),select,textarea,a[href]')].filter(x=>x.getClientRects().length&&x.tabIndex>=0);if(!tabbables.length)return;const first=tabbables[0],last=tabbables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}if(!overlay&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();makeOverlay('globalSearch',{q:''})}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('pagehide',()=>{if(draft&&overlay?.type==='editor'){state.draft=clone(draft);persist(false)}});
renderMain();
const launch=document.getElementById('launch-screen');
if(launch?.matches?.('#launch-screen')){requestAnimationFrame(()=>{launch.classList.add('launch-ready');setTimeout(()=>launch.remove(),220)})}
if(location.protocol!=='file:')void ensureCloud();
window.addEventListener('online',()=>{if(activeUser&&cloudSync)void cloudSync.retry()});
let lastCloudRefresh=Date.now();window.addEventListener('focus',()=>{if(activeUser&&cloudSync&&!overlay&&['synced','offline','pending'].includes(accountPhase())&&Date.now()-lastCloudRefresh>45000){lastCloudRefresh=Date.now();void cloudSync.retry()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

