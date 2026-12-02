import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../dist/云享谱-Next-浏览器预览.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness(){
 const elems=new Map(),saved=new Map(),listeners={};
 const el=(key)=>{if(!elems.has(key))elems.set(key,{innerHTML:'',textContent:'',value:'',dataset:{},scrollTop:0,focus(){},classList:{add(){},remove(){}},querySelector:k=>el(k),querySelectorAll:()=>[],reportValidity:()=>true,click(){},getClientRects:()=>[],closest:()=>null});return elems.get(key)}
 const document={querySelector:k=>el(k),getElementById:k=>el('#'+k),body:el('body'),activeElement:el('focused'),contains:()=>true,addEventListener:(k,v)=>listeners[k]=v};
 const window={scrollTo(){},addEventListener(){},prompt() {return '自定义分类'}};
 const ctx=vm.createContext({document,window,navigator:{},location:{protocol:'file:'},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},setTimeout:()=>10,clearTimeout(){},setInterval:()=>11,clearInterval(){},requestAnimationFrame:cb=>cb(),console,FormData:class{constructor(){return Object.entries(ctx.formData||{})}}});
 vm.runInContext(script,ctx);return {ctx,el,saved,listeners,run:code=>vm.runInContext(code,ctx)};
}
test('独立 HTML 真实脚本初始化和五个页面模板',()=>{
 const h=harness();assert.match(h.el('#app').innerHTML,/把喜欢的味道/);assert.match(h.el('#app').innerHTML,/你的配方本还是空白/);assert.match(h.el('#app').innerHTML,/开始制作/);assert.doesNotMatch(h.el('#app').innerHTML,/制作计划/);
 for(const [page,title] of [['recipes','我的厨房'],['prices','原材料价格库'],['discover','共享精选'],['me','我的空间'],['home','留在手边']]){
  h.run("openPage("+JSON.stringify(page)+")");assert.ok(h.el('#app').innerHTML.includes(title));assert.match(h.el('#app').innerHTML,/class="mobile-nav"/);assert.match(h.el('#app').innerHTML,/class="desktop-rail"/);
  if(page==='prices')assert.equal((h.el('#app').innerHTML.match(/class="price-card"/g)||[]).length,219);
  if(page==='discover')assert.equal((h.el('#app').innerHTML.match(/class="recipe-card"/g)||[]).length,58)
 }
});
test('首页登录昵称、时段问候与多组寄语独立于访客标题，重新渲染不跳文案',()=>{
 const h=harness();
 assert.match(h.run('homeIntroTitle()'),/把喜欢的味道.*留在手边/);
 h.run("state.profile.name='雷霆的乐子';activeUser={id:'qa-member',email:'private@example.invalid'}");
 const expected=[[6,'早上好'],[12,'中午好'],[15,'下午好'],[20,'晚上好'],[1,'夜深了']];
 for(const [hour,greeting] of expected){
  const title=h.run('homeIntroTitle(new Date(2026,11,2,'+hour+'))');
  assert.ok(title.includes(greeting+'，雷霆的乐子。'));assert.match(title,/home-warm-line/);assert.doesNotMatch(title,/留在手边|private@example/);
 }
 assert.ok(h.run('HOME_WARM_LINES.length')>=10);assert.equal(h.run('new Set(HOME_WARM_LINES).size'),h.run('HOME_WARM_LINES.length'));
 assert.equal(h.run('HOME_WARM_LINES.length'),16);assert.match(h.run('HOME_WARM_LINES.join(" ")'),/家常/);assert.match(h.run('HOME_WARM_LINES.join(" ")'),/拿手菜/);
 assert.match(h.run('home()'),/class="home-intro-description"><span>记录配方，算清成本。<\/span><span>让每一次下厨都有答案。<\/span>/);

 const phrase=h.run('homeWarmLine');h.run("openPage('home');openPage('me');openPage('home')");
 assert.ok(h.el('#app').innerHTML.includes(phrase));
 h.run("state.profile.name='';activeUser.user_metadata={display_name:'<云仔>'}");
 assert.match(h.run('homeIntroTitle()'),/&lt;云仔&gt;/);
 h.run("activeUser.user_metadata={};state.profile.name=''");
 assert.match(h.run('homeIntroTitle()'),/，朋友。/);assert.doesNotMatch(h.run('homeIntroTitle()'),/private@example/);
 h.run('activeUser=null');assert.match(h.run('homeIntroTitle()'),/留在手边/);
});
test('导入配方、保存、倍数、采购清单、收藏、制作模式',()=>{
 const h=harness();h.run("actions.create();actions['open-text-import']()");assert.match(h.el('#overlay').innerHTML,/智能导入/);assert.match(h.el('#overlay').innerHTML,/智能识别图片/);assert.match(h.el('#overlay').innerHTML,/id="ocrImage"/);
 h.el('#pasteInput').value='测试蛋糕\n食材\n鸡蛋 2个\n制作步骤\n1. 混匀\n2. 烤制';
 h.run("actions['parse-text']()");assert.match(h.el('#overlay').innerHTML,/测试蛋糕/);assert.match(h.el('#overlay').innerHTML,/价格库已匹配/);
 h.run("actions['save-recipe']()");assert.equal(h.run('state.recipes.length'),1);assert.equal(h.run('page'),'recipes');assert.equal(h.run('overlay.type'),'detail');assert.ok(h.saved.has('yunxiangpu.next.v1'));assert.match(h.el('#overlay').innerHTML,/¥1.20/);
 h.run("actions['factor-plus']()");assert.equal(h.run('overlay.factor'),1.5);assert.match(h.el('#overlay').innerHTML,/¥1.80/);assert.equal((h.el('#overlay').innerHTML.match(/data-number=/g)||[]).length,2);assert.match(h.el('#overlay').innerHTML,/detail-menu/);assert.doesNotMatch(h.el('#overlay').innerHTML,/加入制作计划/);
 h.run("actions['add-shopping']({dataset:{id:overlay.id}});actions.favorite({dataset:{id:overlay.id}})");assert.equal(h.run('state.shopping[0].amount'),3);assert.equal(h.run('state.favorites.length'),1);
 h.run("actions.cook({dataset:{id:overlay.id}})");assert.match(h.el('#overlay').innerHTML,/混匀/);h.run("actions['cook-next']()");assert.match(h.el('#overlay').innerHTML,/烤制/);h.run("actions['cook-next']()");assert.equal(h.run('overlay.type'),'milestone');assert.equal(h.run('state.milestones.length'),1);assert.equal(h.run('state.milestones[0].factor'),1.5);assert.match(h.el('#overlay').innerHTML,/ACHIEVEMENT UNLOCKED/);h.run("closeOverlay();openPage('me')");assert.match(h.el('#app').innerHTML,/制作里程碑/);assert.equal(h.run('parseBackup(backupState(state)).milestones.length'),1)
});
test('无标题食谱粘贴智能导入，食材、制作步骤与备注正确进入各自字段',()=>{
 const h=harness();h.run("actions['open-text-import']()");h.el('#pasteInput').value="奶油奶酪125\n黄油 30\n开心果酱20\n牛奶 50\n鸡蛋 3个\n低粉 25\n糖 40-45\n柠檬汁2滴\n开心果碎 30克\n150度 20-25分钟\n130度5分钟\n放烤箱里30分钟拿出来";
 h.run("actions['parse-text']()");const body=h.el('#overlay').innerHTML;
 assert.equal(h.run('draft.name'),'');assert.equal(h.run('draft.ingredients.length'),9);assert.equal(h.run('draft.steps.length'),3);assert.equal(h.run('draft.note'),'');
 assert.match(body,/value="40-45"/);assert.match(body,/¥17\.02–17\.05/);assert.match(body,/近似换算/);assert.doesNotMatch(body,/价格库暂无该材料/);assert.match(body,/已匹配 · 白砂糖 · 区间估算/);assert.match(body,/150度 20-25分钟\n130度5分钟\n放烤箱里30分钟拿出来/);assert.match(body,/data-draft="note"[^>]*><\/textarea>/);
 h.run("draft.name='开心果蛋糕';actions['save-recipe']()");assert.equal(h.run('state.recipes.length'),1);assert.equal(h.run('state.recipes[0].ingredients.length'),9);assert.equal(h.run('state.recipes[0].note'),'');assert.match(h.el('#overlay').innerHTML,/40–45 克\(g\)/);
 h.run("actions['factor-plus']()");assert.match(h.el('#overlay').innerHTML,/60–67.5 克\(g\)/);
});
test('原共享配方另存不修改种子，价格新增和关联核算',()=>{
 const h=harness();h.run("openDetail(SEEDS[0].id)");assert.match(h.el('#overlay').innerHTML,/保存到我的配方/);h.run("actions['copy-recipe']({dataset:{id:SEEDS[0].id}})");assert.equal(h.run('state.recipes.length'),1);assert.equal(h.run('SEEDS.length'),58);assert.notEqual(h.run('state.recipes[0].id'),h.run('SEEDS[0].id'));
 h.run("actions['new-price']()");h.ctx.formData={name:'验证材料',group:'验证',total:'12',quantity:'2',unit:'千克(kg)',spec:'2kg',source:'测试采购'};h.run("actions['save-price']()");assert.equal(h.run('state.prices.length'),220);assert.equal(h.run("state.prices.find(p=>p.name==='验证材料').unitPrice"),6);assert.equal(h.run('state.priceHistory.length'),1);assert.match(h.el('#overlay').innerHTML,/验证材料/);
});
test('打包内容无联网依赖、CSS 断点、可访问性样式和独立存储',()=>{
 assert.doesNotMatch(html,/<script[^>]*src=/);assert.doesNotMatch(html,/<link[^>]*href=.*\.css/);
 assert.match(html,/data:image\/webp;base64,/);assert.match(html,/@media\s*\(min-width:900px\)/);assert.match(html,/prefers-reduced-motion/);assert.match(html,/prefers-reduced-transparency/);assert.match(html,/safe-area-inset-bottom/);assert.match(html,/yunxiangpu\.next\.v1/);
});

test('无步骤配方可按份量备料，明确完成后记录自由制作里程碑',()=>{
 const h=harness();h.run("openDetail(SEEDS.find(r=>!r.steps.length&&r.ingredients.length).id);actions['factor-plus']()");
 assert.match(h.el('#overlay').innerHTML,/开始制作/);
 h.run("actions.cook({dataset:{id:overlay.id}})");
 const n=h.run('findRecipe(overlay.id).ingredients.length');
 assert.match(h.el('#overlay').innerHTML,/自由制作 · 食材清单/);
 assert.match(h.el('#overlay').innerHTML,/PREPARE · 1.5×/);
 assert.equal((h.el('#overlay').innerHTML.match(/data-cook-index=/g)||[]).length,n);
 for(let i=0;i<n;i++)h.run("actions['cook-next']()");
 assert.equal(h.run('overlay.type'),'cook');assert.equal(h.run('state.milestones.length'),0);
 assert.match(h.el('#overlay').innerHTML,/食材已备齐/);
 h.run("actions['cook-next']()");
 assert.equal(h.run('overlay.type'),'milestone');assert.equal(h.run('state.milestones[0].mode'),'ingredients');
 assert.equal(h.run('state.milestones[0].stepCount'),0);assert.equal(h.run('state.milestones[0].ingredientCount'),n);
 assert.match(h.el('#overlay').innerHTML,/项食材已备齐/);
 assert.equal(h.run('parseBackup(backupState(state)).milestones[0].ingredientCount'),n);
});
test('云仔启动页和场景插画包含在离线预览，成本占比拥有色彩与百分比',()=>{
 assert.match(html,/id="launch-screen"/);assert.match(html,/src="data:image\/webp;base64,/);
 assert.doesNotMatch(html,/class="app-loading"/);
 const h=harness();assert.match(h.el('#app').innerHTML,/mascot-hero/);
 h.run("openPage('discover')");assert.match(h.el('#app').innerHTML,/mascot-explore/);
 h.run("openDetail(SEEDS.find(r=>r.name==='椰蓉酱').id)");
 assert.match(h.el('#overlay').innerHTML,/bar-dot/);assert.match(h.el('#overlay').innerHTML,/占已计价食材成本/);
 const total=h.run('recipeCosts(findRecipe(overlay.id),state.prices,1).raw');
 assert.ok(total>0);
 const first=h.run('recipeCosts(findRecipe(overlay.id),state.prices,1).rows.sort((a,b)=>b.cost-a.cost)[0].cost/'+total+'*100');
 assert.ok(h.el('#overlay').innerHTML.includes('width:'+first+'%'));
});

test('价格库内置 14 类使用不同图标；荣誉收藏可重温徽章',()=>{
 const h=harness();h.run("openPage('prices')");assert.equal(new Set([...h.el('#app').innerHTML.matchAll(/data-category-icon="([^"]+)"/g)].map(x=>x[1])).size,14);
 h.run("openPage('me')");assert.match(h.el('#app').innerHTML,/登录 \/ 注册/);assert.match(h.el('#app').innerHTML,/热爱收藏家/);assert.doesNotMatch(h.el('#app').innerHTML,/>NEXT</);
 assert.equal((h.el('#app').innerHTML.match(/data-action="edit-profile"/g)||[]).length,1);assert.match(h.el('#app').innerHTML,/<span class="profile-avatar"/);h.run("actions['edit-profile']()");assert.match(h.el('#overlay').innerHTML,/编辑个人资料/);h.run("closeOverlay(false)");
 h.run("openDetail(SEEDS.find(r=>r.steps.length).id);actions.cook({dataset:{id:overlay.id}});for(let i=0;i<30&&overlay.type==='cook';i++)actions['cook-next']()");
 assert.match(h.el('#overlay').innerHTML,/award-orbit-bloom/);assert.match(h.el('#overlay').innerHTML,/award-orbit-halo/);assert.match(h.el('#overlay').innerHTML,/award-orbit-rim/);assert.doesNotMatch(h.el('#overlay').innerHTML,/award-orbit-path/);assert.match(h.el('#overlay').innerHTML,/award-medal/);assert.doesNotMatch(h.el('#overlay').innerHTML,/award-gold/);assert.match(h.el('#overlay').innerHTML,/--award-art:url/);
 h.run("closeOverlay(false);openPage('me');actions['milestone-all']()");assert.match(h.el('#overlay').innerHTML,/荣誉收藏/);assert.match(h.el('#overlay').innerHTML,/milestone-entry/);
 h.run("actions['milestone-view']({dataset:{id:state.milestones[0].id}})");assert.match(h.el('#overlay').innerHTML,/返回荣誉收藏/);
 h.run("closeOverlay(false);actions['auth-open']()");assert.match(h.el('#overlay').innerHTML,/独立 HTML 支持访客模式/);
});


test('成就卡反射覆盖整个卡面，仅移动光场，不移动图层边缘',()=>{
 const layer=html.match(/\.award-card::after\{content:[^}]+\}/)?.[0]||'';
 assert.match(layer,/background-size:\d{3,}% 100%/);
 assert.match(layer,/background-repeat:no-repeat/);
 assert.match(layer,/mix-blend-mode:screen/);
 assert.doesNotMatch(layer,/transform:/);
 assert.match(html,/@keyframes award-foil-reflection\{0%,10%\{background-position:100% 50%\}64%,100%\{background-position:0% 50%\}\}/);
});

test('四栏导航、厨房三段、圆角排序、共享普通用户只读',()=>{
 const h=harness();h.run("openPage('recipes')");const body=h.el('#app').innerHTML;
 assert.equal(h.run('navs.length'),4);assert.match(body,/我的厨房/);assert.doesNotMatch(body,/data-page="prices"|data-tab="missing"/);
 assert.match(body,/sort-menu/);assert.doesNotMatch(body,/sort-select/);h.run("actions['sort-recipes']({dataset:{sortValue:'cost'}})");assert.equal(h.run('recipeSort'),'cost');
 h.run("openPage('discover')");assert.doesNotMatch(h.el('#app').innerHTML,/data-action="shared-create"/);
 h.run("openDetail(SEEDS[0].id)");assert.doesNotMatch(h.el('#overlay').innerHTML,/data-action="shared-edit"|data-action="shared-delete"/);
 h.run("closeOverlay();actions['shared-create']()");assert.equal(h.run('overlay'),null);
 h.run("activeUser={id:'qa-admin',email:'1368792662@qq.com'};sharedReady=true;sharedAdmin=true;openPage('discover')");assert.match(h.el('#app').innerHTML,/data-action="shared-create"/);
 h.run("openDetail(SEEDS[0].id)");assert.match(h.el('#overlay').innerHTML,/data-action="shared-edit"/);assert.match(h.el('#overlay').innerHTML,/data-action="shared-delete"/);
 h.run("actions['shared-edit']({dataset:{id:SEEDS[0].id}})");assert.equal(h.run('sharedEditor'),true);assert.match(h.el('#overlay').innerHTML,/发布共享配方/);
 h.run("closeOverlay()");assert.equal(h.run('state.draft'),null);
});
test('随机精选稳定取 12 份，货币入口为清晰线性 SVG，分类图标保留',()=>{
 const h=harness();assert.equal(h.run('featuredIds.length'),12);assert.equal(h.run('new Set(featuredIds).size'),12);assert.doesNotMatch(h.el('#app').innerHTML,/待补价格/);assert.match(h.el('#app').innerHTML,/原材料价格库/);assert.match(h.el('#app').innerHTML,/<span class="stat-icon"><svg[^>]*>[\s\S]*?M7\.25 12\.5h4\.5/);
 h.run("openPage('prices')");assert.doesNotMatch(h.el('#app').innerHTML,/atlas-icon|ingredient-icons/);assert.match(h.el('#app').innerHTML,/<span class="price-icon ingredient-icon cat-egg"[^>]*><svg/);assert.match(h.el('#app').innerHTML,/data-category-icon="egg"/);assert.match(h.el('#app').innerHTML,/<span class="price-summary-art"><svg[^>]*>/);
});

test('登录后我的空间仅有一个直接编辑资料入口',()=>{const h=harness();h.run("activeUser={id:'qa-admin',email:'test@example.invalid'};openPage('me')");const body=h.el('#app').innerHTML;assert.equal((body.match(/data-action="edit-profile"/g)||[]).length,1);assert.match(body,/<span class="profile-avatar"/);assert.match(body,/编辑资料/);h.run("actions['edit-profile']()");assert.match(h.el('#overlay').innerHTML,/编辑个人资料/);});

test('所有分类采用不同矢量图标，访客灰灯与已登录绿灯独立于同步状态',()=>{
 const h=harness();const ids=JSON.parse(h.run('JSON.stringify(Object.values(categoryArt).map(([icon])=>icon))'));assert.equal(ids.length,14);assert.equal(h.run('new Set(Object.values(INGREDIENT_ICON_PATHS)).size'),14);
 for(const icon of ids)assert.ok(h.run('INGREDIENT_ICON_PATHS['+JSON.stringify(icon)+']'));
 h.run("openPage('prices')");const prices=h.el('#app').innerHTML;assert.equal((prices.match(/class="price-icon ingredient-icon[^"]*"[^>]*><svg/g)||[]).length,219);assert.doesNotMatch(prices,/atlas-icon|ingredient-icons/);
 h.run("openPage('me')");assert.match(h.el('#app').innerHTML,/identity-dot guest[^>]*><\/span>访客空间/);assert.match(h.el('#app').innerHTML,/guest-avatar-art[^>]*><svg/);
 h.run("activeUser={id:'qa-member',email:'member@example.invalid'};cloudSync={phase:'setup'};openPage('me')");assert.match(h.el('#app').innerHTML,/identity-dot signed-in[^>]*><\/span>云享谱会员/);assert.match(h.el('#app').innerHTML,/sync-dot warning/);
 h.run("sharedReady=true;sharedAdmin=true;openPage('me')");assert.match(h.el('#app').innerHTML,/identity-dot signed-in[^>]*><\/span>管理员/);
 h.run("activeUser=null;cloudSync=null;sharedAdmin=false;openPage('me')");assert.match(h.el('#app').innerHTML,/identity-dot guest[^>]*><\/span>访客空间/);
});

test('在线登录可选自动登录和查看密码',()=>{
 const h=harness();h.ctx.location.protocol='https:';h.run("makeOverlay('auth',{mode:'signin'})");
 assert.match(h.el('#overlay').innerHTML,/id="rememberSession"/);assert.match(h.el('#overlay').innerHTML,/aria-label="显示密码"/);
 const e=h.el('#authPassword');e.type='password';h.run("actions['toggle-password']({setAttribute(){},innerHTML:''})");assert.equal(e.type,'text');h.run("actions['toggle-password']({setAttribute(){},innerHTML:''})");assert.equal(e.type,'password');
});
test('灵感卡包必须完成封口手势才抽取，再开一包重新封装',()=>{
 const h=harness();assert.match(h.el('#app').innerHTML,/data-action="pack-open"/);assert.match(h.el('#app').innerHTML,/pack-home-mascot/);
 h.run("actions['pack-open']()");assert.match(h.el('#overlay').innerHTML,/role="slider"/);assert.match(h.el('#overlay').innerHTML,/pack-packet-body/);assert.match(h.el('#overlay').innerHTML,/pack-tear-guide/);assert.doesNotMatch(h.el('#overlay').innerHTML,/pack-tear-handle|pack-tear-end|pack-tear-guideline/);assert.match(h.el('#overlay').innerHTML,/向右划到底/);assert.doesNotMatch(h.el('#overlay').innerHTML,/data-action="pack-draw"/);assert.equal(h.run('packDeckIds.length'),0);
 assert.match(h.el('#overlay').innerHTML,/--pack-stage-art:url/);assert.match(h.el('#overlay').innerHTML,/--pack-stage-art-mobile:url/);assert.doesNotMatch(h.el('#overlay').innerHTML,/pack-stage-kicker|pack-stage-star|pack-sealed-caption|pack-footer-copy|pack-sealed-ticket|THE DAILY DRAW · VOL/);
 h.run("actions['pack-tear']()");const first=JSON.parse(h.run('JSON.stringify(packDeckIds)'));
 assert.equal(first.length,5);assert.equal(new Set(first).size,5);
 assert.equal((h.el('#overlay').innerHTML.match(/data-action="pack-detail"/g)||[]).length,5);
 assert.equal((h.el('#overlay').innerHTML.match(/class="pack-card-image"/g)||[]).length,5);
 assert.match(h.el('#overlay').innerHTML,/pack-burst/);assert.match(h.el('#overlay').innerHTML,/pack-reveal-count/);assert.doesNotMatch(h.el('#overlay').innerHTML,/pack-card-overline|pack-stage-kicker|pack-gesture|pack-footer-copy/);
 h.run("actions['pack-detail']({dataset:{id:packDeckIds[0]}})");assert.equal(h.run('overlay.type'),'detail');assert.equal(h.run('overlay.fromPack'),true);
 h.run("actions.close()");assert.equal(h.run('overlay.type'),'pack');assert.equal(h.run('overlay.returnCard'),first[0]);assert.deepEqual(JSON.parse(h.run('JSON.stringify(packDeckIds)')),first);
 h.run("actions['pack-again']()");assert.match(h.el('#overlay').innerHTML,/pack-tear-track/);assert.deepEqual(JSON.parse(h.run('JSON.stringify(packDeckIds)')),first);
 h.run("actions['pack-tear']()");const next=JSON.parse(h.run('JSON.stringify(packDeckIds)'));assert.equal(next.length,5);assert.ok(next.every(id=>!first.includes(id)));assert.equal(h.run('state.recipes.length'),0);
});
test('多组食材从导入、编辑、保存到批量换算与自由制作',()=>{
 const h=harness();h.run("actions['open-text-import']()");h.el('#pasteInput').value='雪山奶酪包：（可做6个）\n高粉300g\n糖30g\n奶酪酱：（6个的量）\n奶油奶酪120g\n糖15g';
 h.run("actions['parse-text']()");assert.equal(h.run('draftIngredientGroups().length'),2);assert.match(h.el('#overlay').innerHTML,/value="雪山奶酪包"/);assert.match(h.el('#overlay').innerHTML,/value="奶酪酱"/);
 h.run("updateDraftGroupNames({dataset:{groupName:'1'},value:'奶酪夹心'},true)");assert.equal(h.run("draftIngredientGroups()[1].name"),'奶酪夹心');
 h.run("actions['add-ingredient']({dataset:{index:'1'}})");assert.equal(h.run("draftIngredientGroups()[1].entries.length"),3);
 h.run("draft.ingredients.at(-1).name='淡奶油';draft.ingredients.at(-1).amount='110';actions['add-ingredient-group']()");
 assert.equal(h.run("draftIngredientGroups().length"),3);h.run("updateDraftGroupNames({dataset:{groupName:'2'},value:'装饰'},true)");
 h.run("const moved=draft.ingredients.find(x=>x.name==='淡奶油');moveDraftIngredient({dataset:{id:moved.id},value:'2'})");
 assert.equal(h.run("draftIngredientGroups()[2].entries.some(({row})=>row.name==='淡奶油')"),true);
 h.run("actions['save-recipe']()");assert.equal(h.run('overlay.type'),'detail');assert.equal(h.run('state.recipes[0].ingredients.length'),5);
 const body=h.el('#overlay').innerHTML;assert.equal((body.match(/class="ingredient-group-detail"/g)||[]).length,3);assert.match(body,/奶酪夹心/);assert.match(body,/装饰/);
 h.run("actions['factor-plus']()");assert.equal(h.run('overlay.factor'),1.5);assert.match(h.el('#overlay').innerHTML,/食材清单 3/);
 h.run("actions['add-shopping']({dataset:{id:overlay.id}})");assert.equal(h.run("state.shopping.find(x=>x.name==='糖').amount"),67.5);
 h.run("actions.cook({dataset:{id:overlay.id}})");assert.equal((h.el('#overlay').innerHTML.match(/class="cook-ingredient-group"/g)||[]).length,3);assert.equal((h.el('#overlay').innerHTML.match(/data-cook-index=/g)||[]).length,5);
 for(let i=0;i<6;i++)h.run("actions['cook-next']()");
 assert.equal(h.run('overlay.type'),'milestone');assert.equal(h.run('state.milestones[0].ingredientCount'),5);
});
test('多组且有操作步骤的制作模式提供分组备料参考，不改变步骤完成逻辑',()=>{
 const h=harness();h.run("openEditor(parseRecipeText('蛋糕\\n蛋糕体：\\n鸡蛋2个\\n夹心：\\n糖15g\\n制作步骤\\n1. 混合\\n2. 烤熟'));actions['save-recipe']();actions.cook({dataset:{id:overlay.id}})");
 assert.match(h.el('#overlay').innerHTML,/备料清单 · 2 组/);assert.match(h.el('#overlay').innerHTML,/蛋糕体/);assert.match(h.el('#overlay').innerHTML,/夹心/);assert.equal((h.el('#overlay').innerHTML.match(/data-cook-index=/g)||[]).length,2);
 h.run("actions['cook-next']();actions['cook-next']()");assert.equal(h.run('state.milestones[0].stepCount'),2);
});
test('品牌副标题更新；删除配方保留二次确认，不再提示废弃的 Demo',()=>{
 const h=harness();assert.match(h.el('#app').innerHTML,/<small>留住好味道<\/small>/);
 h.run("openEditor(parseRecipeText('测试配方\\n鸡蛋2个'));actions['save-recipe']()");
 const rid=h.run('state.recipes[0].id');assert.match(h.el('#overlay').innerHTML,/menu-action danger/);
 h.run("actions['delete-recipe']({dataset:{id:"+JSON.stringify(rid)+"}})");assert.match(h.el('#overlay').innerHTML,/无法撤销/);assert.doesNotMatch(h.el('#overlay').innerHTML,/Demo/);assert.match(h.el('#overlay').innerHTML,/danger-solid/);
 h.run("actions.close()");assert.equal(h.run('state.recipes.length'),1);
 h.run("actions['delete-recipe']({dataset:{id:"+JSON.stringify(rid)+"}});actions['confirm-action']()");assert.equal(h.run('state.recipes.length'),0);
 h.run("openPage('me')");assert.doesNotMatch(h.el('#app').innerHTML,/Demo/);
});
test('未上传封面时不借用同分类或其他食谱图片；所有封面入口遵循明确关联',()=>{
 const h=harness();
 h.run("openEditor(parseRecipeText('无图蛋糕\\n鸡蛋2个'));actions['save-recipe']()");
 assert.equal(h.run('state.recipes[0].cover'),'');assert.equal(h.run('getCover(state.recipes[0])'),'');
 assert.match(h.el('#overlay').innerHTML,/name-cover-title[^>]*><span class="recipe-title-main">无图蛋糕/);
 assert.doesNotMatch(h.el('#overlay').innerHTML,/<div class="detail-cover[^>]*"><img/);
 assert.doesNotMatch(h.run('coverHTML(state.recipes[0])'),/<img/);
 assert.match(h.run('coverHTML(state.recipes[0])'),/name-cover-title[^>]*><span class="recipe-title-main">无图蛋糕/);
 assert.match(h.run('coverHTML(state.recipes[0])'),/--cover-art:url/);assert.doesNotMatch(h.run('coverHTML(state.recipes[0])'),/name-cover-brand|name-cover-rule/);
 assert.doesNotMatch(h.run('packCard(state.recipes[0],0)'),/<img/);
 assert.match(h.run('packCard(state.recipes[0],0)'),/pack-name-title[^>]*><span class="recipe-title-main">无图蛋糕/);
 assert.doesNotMatch(h.run('coverHTML({...state.recipes[0],category:"新分类",cover:"seed:999999"})'),/<img/);
 const long='轻乳酪蛋糕开心果奶油夹层（蛋白部分）';
 const formatted=h.run('recipeTitleHTML('+JSON.stringify(long)+')');
 assert.match(formatted,/recipe-title-main[^>]*>轻乳酪蛋糕开心果奶油夹层/);
 assert.match(formatted,/recipe-title-qualifier[^>]*>（蛋白部分）/);
 assert.match(h.run('coverHTML({...state.recipes[0],name:'+JSON.stringify(long)+'})'),/name-size-long|name-size-xl/);
 assert.match(h.run('recipeTitleHTML("<食材&配方>")'),/&lt;食材&amp;配方&gt;/);
 assert.match(h.run('coverNameSize("杏仁")'),/name-size-regular/);
 assert.match(h.run('coverNameSize("非常非常非常非常非常非常非常非常非常非常非常长的食谱名称")'),/name-size-xl/);
 const wrapped=JSON.parse(h.run('JSON.stringify(pkTitleLines({measureText:s=>({width:Array.from(s).length})},"特制香草海盐焦糖奶油芝士夹心面包",6,2))'));
 assert.equal(wrapped.length,2);assert.ok(wrapped.every(s=>Array.from(s).length<=6));assert.ok(wrapped[1].endsWith('…'));
 assert.match(h.run('packCard({...state.recipes[0],name:'+JSON.stringify(long)+'},0)'),/pack-name-card/);assert.match(h.run('packCard({...state.recipes[0],name:'+JSON.stringify(long)+'},0)'),/data-name-art=/);


 assert.match(h.run('coverHTML(SEEDS[0])'),/<img src="data:image/);
 assert.match(h.run('packCard(SEEDS[0],0)'),/<img src="data:image/);
 h.run('state.recipes[0].cover="data:image/png;base64,iVBORw0KGgo="');
 assert.match(h.run('coverHTML(state.recipes[0])'),/src="data:image\/png;base64,iVBORw0KGgo="/);
 h.run("actions['edit-recipe']({dataset:{id:state.recipes[0].id}});actions['remove-cover']();actions['save-recipe']()");
 assert.equal(h.run('state.recipes[0].cover'),'');assert.match(h.el('#overlay').innerHTML,/name-cover-title[^>]*><span class="recipe-title-main">无图蛋糕/);
 assert.doesNotMatch(h.run('coverHTML(state.recipes[0])'),/<img/);
});
