import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../dist/云享谱-Next-浏览器预览.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness(saved=new Map()){
 const elems=new Map(),listeners={};
 const el=(key)=>{if(!elems.has(key))elems.set(key,{innerHTML:'',textContent:'',value:'',dataset:{},scrollTop:0,focus(){},classList:{add(){},remove(){}},querySelector:k=>el(k),querySelectorAll:()=>[],reportValidity:()=>true,click(){},getClientRects:()=>[],closest:()=>null});return elems.get(key)}
 const document={querySelector:k=>el(k),getElementById:k=>el('#'+k),body:el('body'),activeElement:el('focused'),contains:()=>true,addEventListener:(k,v)=>listeners[k]=v};
 const window={scrollTo(){},addEventListener(){},prompt() {return '自定义分类'}};
 const ctx=vm.createContext({document,window,navigator:{},location:{protocol:'file:'},localStorage:{getItem:k=>saved.get(k),removeItem:k=>saved.delete(k),setItem:(k,v)=>saved.set(k,v)},setTimeout:()=>10,clearTimeout(){},setInterval:()=>11,clearInterval(){},requestAnimationFrame:cb=>cb(),console,FormData:class{constructor(){return Object.entries(ctx.formData||{})}}});
 vm.runInContext(script,ctx);return {ctx,el,saved,listeners,run:code=>vm.runInContext(code,ctx)};
}

const press=(h,key,id='')=>h.run("actions["+JSON.stringify(key)+"]({dataset:{id:"+JSON.stringify(id)+"}})")
const main=h=>h.el('#app').innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
const dialog=h=>h.el('#overlay').innerHTML.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
test('新版首页包含一道推荐、四个入口和独立的抽取入口',()=>{
 const h=harness();const view=main(h)
 assert.match(view,/今日推荐 换一份 轻乳酪 蛋糕 · 9 项食材 · 3 步/)
 assert.match(view,/新建配方 智能导入 价格库 采购清单 我的厨房档案/);assert.match(view,/灵感卡包/)
 assert.equal(h.run('yxTools()').match(/data-action="shopping"/g).length,1)
 assert.equal(h.run('yxSlideList().length'),5)
 assert.equal(h.run('state.prices.length'),438);assert.equal(h.run('sharedRecipes.length'),94)
})
test('访客厨房、昵称问候与编辑个人资料',()=>{
 const h=harness();press(h,'go-recipes');assert.match(main(h),/记下第一道拿手菜/)
 h.run("state.profile.name='雷霆的乐子';openPage('home')")
 assert.match(h.run('home(8)'),/早上好，<span>雷霆的乐子/)
 assert.match(h.run('home(23)'),/夜深了，<span>来点夜宵吗？/)
 h.run("openPage('me')");press(h,'edit-profile');assert.match(dialog(h),/编辑个人资料/)
})
test('工艺表、配比与做法可分别查看，不把总重标成第一步',()=>{
 const h=harness()
 h.run("openPage('discover');actions['yx-filter']({dataset:{kind:'工艺表'}})");assert.match(main(h),/3 条结果/);assert.match(main(h),/全蛋糕烘烤时间表/);assert.doesNotMatch(main(h),/轻乳酪/)
 h.run("actions['yx-filter']({dataset:{kind:'配比'}})");assert.match(main(h),/咸蛋黄酱比例/)
 h.run("actions['yx-filter']({dataset:{kind:'食谱'}})");assert.match(main(h),/轻乳酪/);assert.doesNotMatch(main(h),/合计240/)
 assert.equal(h.run("findRecipe('seed_48').steps.length"),3)
 assert.ok(h.run("findRecipe('seed_48').steps[0].startsWith('奶油乳酪')"));assert.equal(h.run("findRecipe('seed_48').note"),'总重1252克')
 assert.equal(h.run("SEEDS.find(x=>x.id==='seed_48').steps.length"),4)
})
test('文字示例可以解析、保存、分组、重开、算价与汇总采购',async()=>{
 const h=harness();press(h,'open-text-import');press(h,'yx-sample');press(h,'parse-text')
 assert.equal(h.run("draft.name"),'雪山奶酪包');assert.equal(h.run('draft.ingredients.length'),10);assert.equal(h.run('draft.steps.length'),0)
 assert.equal(h.run('groupIngredients(draft.ingredients).map(x=>x.name+":"+x.entries.length).join(",")'),'雪山奶酪包:7,奶酪酱:3')
 await press(h,'save-recipe');assert.match(dialog(h),/奶酪酱/);assert.match(dialog(h),/总成本 ¥14\.38/);assert.match(dialog(h),/酵母 干酵母 3 克\(g\) ¥0\.16/);assert.match(dialog(h),/开始备料/)
 assert.equal(h.run("getCover(state.recipes[0])||''"),'')
 assert.ok(h.saved.has('yunxiangpu.next.v1'));assert.ok(!h.saved.has('yunxiangpu.ui-v33-demo'))
 const h2=harness(h.saved);assert.equal(h2.run('state.recipes.length'),1);assert.match(main(h2),/雪山奶酪包/)
 const rid=h2.run('state.recipes[0].id')
 press(h2,'detail',rid);press(h2,'add-shopping',rid);assert.equal(h2.run("state.shopping.find(x=>x.name==='糖').amount"),45)
})
test('未命名草稿和原文待核对项可以恢复',()=>{
 const h=harness();press(h,'open-text-import')
 h.el('#pasteInput').value='奶油奶酪125\n黄油 30\n开心果酱20\n牛奶 50\n鸡蛋 3个\n低粉 25\n糖 40-45\n柠檬汁2滴\n开心果碎 30克\n150度 20-25分钟\n130度5分钟\n放烤箱里30分钟拿出来'
 press(h,'parse-text');assert.equal(h.run('draft.ingredients.length'),9);assert.equal(h.run('draft.steps.length'),3);assert.equal(h.run('draft.note'),'')
 h.run("draft.review=['测试待核对内容'];draft.name=''");press(h,'close')
 const h2=harness(h.saved);assert.match(main(h2),/未命名配方/);press(h2,'resume-draft');assert.equal(h2.run('draft.ingredients.length'),9)
 assert.equal(h2.run('overlay.importUnrecognized[0]'),'测试待核对内容')
})
test('单组清单也可以查阅，能恢复份量、计时、已完成步骤并收下成就',()=>{
 const h=harness();press(h,'detail','seed_48');press(h,'factor-plus');press(h,'cook','seed_48');assert.match(dialog(h),/备料清单 · 9 项/)
 press(h,'timer-start');press(h,'cook-next');press(h,'close')
 const h2=harness(h.saved);assert.match(main(h2),/继续制作/);press(h2,'yx-resume')
 assert.equal(h2.run('overlay.factor'),1.5);assert.equal(h2.run('cookIndex'),1);assert.equal(h2.run('cookDone.has(0)'),true);assert.ok(h2.run('timerRemaining')>0)
 press(h2,'cook-next');press(h2,'cook-next');assert.equal(h2.run('overlay.type'),'milestone');assert.equal(h2.run('state.milestones.length'),1);assert.equal(h2.run('yxLoad()'),null)
})
test('搜索全部结果，从详情返回后保留搜索词',()=>{
 const h=harness();press(h,'global-search');h.run("overlay.q='蛋糕'");assert.ok(h.run("searchResults('蛋糕').split('class=\"recipe-row\"').length-1===allRecipes().filter(r=>matches(r,'蛋糕')).length"))
 press(h,'detail','seed_48');press(h,'close');assert.equal(h.run('overlay.type'),'globalSearch');assert.equal(h.run('overlay.q'),'蛋糕')
})
test('最近浏览与收藏、菜单和删除确认相互独立',async()=>{
 const h=harness(),b=harness(h.saved);press(h,'favorite','seed_01');press(b,'detail','seed_48')
 const c=harness(h.saved);assert.ok(c.run("state.favorites.includes('seed_01')"));press(c,'yx-recent');assert.match(main(c),/轻乳酪/)
 press(c,'open-text-import');press(c,'yx-sample');press(c,'parse-text');await press(c,'save-recipe')
 assert.ok(c.el('#overlay').innerHTML.includes("menu-action danger"))
 press(c,'delete-recipe',c.run('overlay.id'));assert.equal(c.run('overlay.type'),'confirm');press(c,'close');assert.equal(c.run('state.recipes.length'),1)
})
test('支持未配图和长标题，展示分类，不借其他食谱封面',()=>{
 const h=harness();const x=h.run("recipeCard({...findRecipe('seed_48'),name:'轻乳酪蛋糕开心果味（自制低糖配方）',cover:''})");assert.ok(x.includes('name-cover-title'));assert.ok(x.includes('轻乳酪蛋糕开心果味'));assert.ok(!x.includes('<img'))
})
test('图片识别和账号均引导至线上，独立稿不触发后台连接',()=>{
 const h=harness();press(h,'open-text-import');assert.match(dialog(h),/图片识别 · 打开在线版/);press(h,'close');press(h,'auth-open');assert.match(dialog(h),/仅保存在本机/)
 assert.equal(h.run('cloudClient'),null);assert.equal(h.run('authInit'),null)
})


test('复查五个页面、离线资源、导航与价格分类',()=>{
 const h=harness()
 for(const [page,title] of [['home','今日推荐'],['recipes','我的厨房'],['discover','共享精选'],['prices','原材料价格库'],['me','我的空间']]){
   h.run("openPage("+JSON.stringify(page)+")");const body=h.el('#app').innerHTML;assert.ok(main(h).includes(title))
   assert.equal((body.match(/class="brand-button"/g)||[]).length,1)
   assert.equal((body.match(/class="nav-item/g)||[]).length,8)
   if(page==='prices'){assert.equal((body.match(/class="price-card"/g)||[]).length,438);assert.equal(new Set([...body.matchAll(/data-category-icon="([^"]+)"/g)].map(x=>x[1])).size,14)}
   if(page==='discover'){assert.equal((body.match(/class="recipe-card"/g)||[]).length,94);assert.ok(!body.includes('data-action="shared-create"'))}
 }
 assert.ok(!/<script[^>]*src=|<link[^>]*href=.*\.css/.test(html))
 for(const k of ['prefers-reduced-motion','prefers-reduced-transparency','safe-area-inset-bottom','data:image/webp;base64,'])assert.ok(html.includes(k))
})
test('抽取五道食谱，不把工艺表和仅有用料的配比塞进推荐',()=>{
 const h=harness();press(h,'pack-open');assert.equal(h.run('packDeck().length'),0)
 press(h,'pack-tear');assert.equal(h.run('new Set(packDeckIds).size'),5);assert.ok(h.run("packDeck().every(r=>yxGroup(r)==='食谱')"))
})
test('按份量备料后确认完成，生成单条可回看的记录',()=>{
 const h=harness();press(h,'detail','seed_01');press(h,'factor-plus');press(h,'cook','seed_01')
 const n=h.run("findRecipe(overlay.id).ingredients.length");assert.match(dialog(h),/1\.5 倍用量/)
 for(let i=0;i<n;i++)press(h,'cook-next')
 assert.equal(h.run('overlay.type'),'cook');assert.equal(h.run('state.milestones.length'),0);press(h,'cook-next')
 assert.equal(h.run('overlay.type'),'milestone');assert.equal(h.run('state.milestones[0].mode'),'ingredients');assert.equal(h.run('state.milestones[0].ingredientCount'),n)
 press(h,'close');press(h,'milestone-all');assert.match(dialog(h),/咸蛋黄酱比例/)
})
test('备份、收藏、排序、倍数、成本占比与删除确认',async()=>{
 const h=harness();press(h,'open-text-import');h.el('#pasteInput').value='测试蛋糕\n食材\n鸡蛋 2个\n制作步骤\n1. 混匀\n2. 烤制'
 press(h,'parse-text');await press(h,'save-recipe');const rid=h.run('state.recipes[0].id')
 assert.ok(h.el('#app').innerHTML.includes('sort-menu'))
 assert.match(dialog(h),/1\.20/);press(h,'factor-plus');assert.match(dialog(h),/1\.80/);assert.ok(h.el('#overlay').innerHTML.includes('width:100%'))
 press(h,'add-shopping',rid);press(h,'favorite',rid);assert.equal(h.run('state.shopping[0].amount'),3);assert.equal(h.run('state.favorites.length'),1)
 press(h,'close');h.run("actions['sort-recipes']({dataset:{sortValue:'cost'}})");assert.equal(h.run('recipeSort'),'cost')
 assert.equal(h.run('parseBackup(backupState(state)).recipes.length'),1);press(h,'detail',rid);press(h,'delete-recipe',rid);assert.match(dialog(h),/无法撤销/)
 press(h,'confirm-action');assert.equal(h.run('state.recipes.length'),0)
})


test('详情章节共享份量与成本倍率，拒绝无内容的步骤和错误目标',()=>{
 const h=harness()
 const chapter=key=>h.run("actions['yx-chapter']({dataset:{section:"+JSON.stringify(key)+"}})")
 press(h,'detail','seed_48');press(h,'factor-plus')
 for(const key of ['steps','cost','ingredients']){
   chapter(key);assert.equal(h.run('overlay.section'),key);assert.equal(h.run('overlay.factor'),1.5)
 }
 chapter('bogus');assert.equal(h.run('overlay.section'),'ingredients')
 h.run("const simple=sharedRecipes.find(x=>x.ingredients.length&&!x.steps.length);openDetail(simple.id)")
 assert.doesNotMatch(dialog(h),/ 步骤 /);chapter('cost');chapter('steps');assert.equal(h.run('overlay.section'),'cost')
 h.run("openDetail(sharedRecipes.find(x=>!x.ingredients.length&&x.steps.length).id)")
 assert.equal(h.run('yxSections(findRecipe(overlay.id))'),'');assert.match(dialog(h),/工艺记录/)
})
test('按访客和账号分开保存进度和最近打开',()=>{
 const h=harness()
 const guest=h.run("yxStoreKey('cook')")
 h.run("activeUser={id:'uid-1'}")
 const first=h.run("yxStoreKey('cook')")
 assert.notEqual(guest,first);assert.notEqual(first,h.run("yxStoreKey('recent')"))
 h.run("activeUser={id:'uid-2'}")
 assert.notEqual(h.run("yxStoreKey('cook')"),first)
})
test('插画图标由本地图集提供，首页推荐与下方网格不重复',()=>{
 const h=harness()
 assert.ok(html.includes('.yx-art{')&&html.includes('background-image:var(--yx-art)'))
 assert.ok(h.el('#app').innerHTML.includes("--yx-art:url('data:image/webp;base64,"))
 for(const key of ['create','spark','coins','basket'])assert.ok(h.el('#app').innerHTML.includes('yx-art-'+key))
 assert.ok(!h.el('#app').innerHTML.split('<div class="recipe-grid">').at(-1).includes('data-id="seed_48"'))
})


test('重开同一食谱沿用上次份量，改份量不会误报可续做',()=>{
 const h=harness();press(h,'detail','seed_48');press(h,'factor-plus');press(h,'cook','seed_48')
 press(h,'cook-next');press(h,'close')
 const next=harness(h.saved)
 press(next,'detail','seed_48');assert.equal(next.run('overlay.factor'),1.5)
 assert.match(dialog(next),/继续制作/);press(next,'factor-minus');assert.match(dialog(next),/开始制作/)
 press(next,'cook','seed_48');assert.equal(next.run('overlay.type'),'confirm')
 assert.equal(next.run("yxLoad().factor"),1.5)
})


test('试用示例显示食谱开头，不覆盖用户已经写下的原文',()=>{
 const h=harness();press(h,'open-text-import')
 const input=h.el('#pasteInput');input.scrollTop=161;input.value='豆腐 300g'
 press(h,'yx-sample');assert.equal(input.value,'豆腐 300g')
 input.value='';press(h,'yx-sample');assert.equal(input.scrollTop,0);assert.ok(input.value.startsWith('雪山奶酪包'))
})


test('厨房档案使用真实可导航的配方、收藏和共享库数据',()=>{
 const h=harness(),summary=()=>h.run('mintArchive([])').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
 assert.match(summary(),/0 我的配方 0 我的收藏 94 共享精选/)
 press(h,'favorite','seed_48');assert.match(summary(),/0 我的配方 1 我的收藏 94 共享精选/)
 press(h,'go-favorites');assert.match(main(h),/1 份配方/);assert.match(main(h),/轻乳酪/)
 press(h,'go-home');press(h,'go-recipes');assert.match(main(h),/我的厨房/)
 press(h,'go-discover');assert.match(main(h),/94 条结果/)
})
test('本周下厨以当地周一开始，同一天只点亮一次，跨周重置',()=>{
 const h=harness()
 h.run("state.milestones=[new Date(2026,11,20,20),new Date(2026,11,21,8),new Date(2026,11,21,19),new Date(2026,11,27,18)].map(x=>({at:x.toISOString()}))")
 assert.equal(h.run('mintWeek(new Date(2026,11,27,23)).map(Number).join("")'),'1000001')
 assert.equal(h.run('mintWeek(new Date(2026,11,28,12)).map(Number).join("")'),'0000000')
})
test('共享推荐避开首行，搜索与筛选时收起，清空后恢复',()=>{
 const h=harness();press(h,'go-discover')
 assert.equal(h.run('mintPicks().length'),3)
 assert.equal(h.run('mintPicks().some(r=>yxShared().slice(0,4).some(x=>x.id===r.id))'),false)
 assert.ok(h.run('mintShelf()').includes('mint-save'))
 h.run("query.discover='乳酪';renderMain()");assert.doesNotMatch(main(h),/灵感推荐/);assert.match(main(h),/2 条结果/)
 h.run("query.discover='';actions['yx-filter']({dataset:{kind:'工艺表'}})");assert.doesNotMatch(main(h),/灵感推荐/)
 h.run("actions['yx-reset']({dataset:{key:'discover'}})");assert.match(main(h),/灵感推荐/)
})
test('在首页切换推荐、继续采购、返回最近打开时保留正确名称并转义',()=>{
 const h=harness();const name=h.run('yxSlideList()[0].name')
 press(h,'yx-next');assert.equal(h.run('yxHeroIndex'),1);assert.ok(!h.run('yxHero()').includes('查看'+name+'"'))
 assert.ok(h.run('mintArchive([{id:"r1",name:"<奶油>"}])').includes('&lt;奶油&gt;'))
 h.run('state.shopping=[{done:false},{done:true}]')
 assert.match(h.run('mintArchive([])'),/还有 1 项食材待买/)
 h.run('state.shopping[0].done=true');assert.doesNotMatch(h.run('mintArchive([])'),/项食材待买/)
})


test('识别预览、清空、撤销和实际导入结果一致',()=>{
 const h=harness();press(h,'create')
 assert.match(dialog(h),/智能导入.*手动创建.*导入 JSON/)
 press(h,'open-text-import');press(h,'yx-sample')
 const source=h.el('#pasteInput').value
 assert.match(h.el('#aqPreview').innerHTML,/10 项食材 · 0 个步骤/)
 assert.match(h.el('#aqPreview').innerHTML,/雪山奶酪包.*奶酪酱/s)
 press(h,'aq-clear');assert.equal(h.el('#pasteInput').value,'')
 press(h,'aq-undo');assert.equal(h.el('#pasteInput').value,source)
 press(h,'parse-text');assert.equal(h.run('draft.ingredients.length'),10)
 assert.ok(!h.run('draft.note'))
})
test('价格搜索与采购筛选返回原始索引，带来源的修改仍可查到',()=>{
 const h=harness();press(h,'go-prices')
 h.run("state.priceHistory=[{name:'纯牛奶'}];ownPrices=true;query.prices='牛奶'")
 assert.equal(h.run('priceRows()[0].i'),h.run("state.prices.findIndex(p=>p.name==='纯牛奶')"))
 assert.equal(h.run('priceRows().length'),1)
 assert.notEqual(h.run("priceSlot('蛋奶类','鸡蛋')"),h.run("priceSlot('蛋奶类','纯牛奶')"))
 press(h,'aq-all');assert.equal(h.run('priceRows().length'),438)
})
test('目录复用时不能缓存过期单价，重名与改名保持原有匹配逻辑',()=>{
 const h=harness()
 h.run("var shortList=[{name:'低筋面粉',unitPrice:2},{name:'糖粉',unitPrice:12}]")
 assert.equal(h.run("lookupPrice('低粉',shortList).unitPrice"),2)
 assert.equal(h.run("shortList[0]={name:'低筋面粉',unitPrice:7};lookupPrice('低粉',shortList).unitPrice"),7)
 assert.equal(h.run("shortList[0].name='糖粉';lookupPrice('低粉',shortList)"),null)
 assert.equal(h.run("lookupPrice('糖粉',shortList).unitPrice"),7)
 assert.equal(h.run("shortList.reverse();lookupPrice('糖粉',shortList).unitPrice"),12)
})
test('计时操作复用原步骤与备料清单，暂停、加时、重置都能保存',()=>{
 const h=harness();press(h,'detail','seed_48');press(h,'cook','seed_48')
 h.el('#overlay').innerHTML='unmodified'
 press(h,'timer-start');press(h,'timer-pause')
 assert.equal(h.run('activeTimer'),null)
 press(h,'timer-add');press(h,'yx-timer-five')
 assert.equal(h.run('timerRemaining'),660)
 assert.equal(h.el('#timerDisplay').textContent,'11:00')
 assert.equal(h.run('yxLoad().sec'),660)
 press(h,'timer-reset')
 assert.equal(h.run('timerRemaining'),0)
 assert.equal(h.el('#overlay').innerHTML,'unmodified')
})
test('低动态直接显示结果，手机横向位置由用户控制',()=>{
 const h=harness()
 h.run(`window.matchMedia=()=>({matches:true})
 var railScrolls=0,finished=0,disposed=0
 var blank={remove(){},addEventListener(){},classList:{add(){},remove(){}},querySelector(){return null}}
 var items=Array.from({length:5},()=>({...blank,disabled:true,removeAttribute(){}}))
 var stage={...blank,isConnected:true},rail={...blank,clientWidth:320,scrollWidth:1400,querySelectorAll(){return items},scrollTo(){railScrolls++}}
 var shellTest={querySelector:q=>q.includes('pack-drawn')?stage:q==='.pack-rail'?rail:null}
 playPackReveal(shellTest,()=>{finished++},{dispose(){disposed++}})`)
 assert.equal(h.run('finished'),1);assert.equal(h.run('disposed'),1);assert.equal(h.run('railScrolls'),0)
 assert.equal(h.run('items.filter(x=>x.disabled).length'),0)
})


test('计时球和自定义时分秒在同一制作页面，运行时恢复总时长并只提醒一次',()=>{
 const h=harness()
 press(h,'detail','seed_48');press(h,'cook','seed_48')
 const dom=h.el('#overlay').innerHTML
 assert.match(dom,/class="timer-orb" hidden/)
 assert.match(dom,/class="clock-editor"/)
 for(const u of ['小时','分钟','秒'])assert.ok(dom.includes('aria-label="'+u+'"'))
 h.run("timerRemaining=clockSeconds(['01','15','20']);startTimer()")
 assert.equal(h.run('yxLoad().total'),4520)
 assert.equal(h.el('#timerDisplay').textContent,'01:15:20')
 press(h,'timer-add');assert.equal(h.run('yxLoad().total'),4580)
 press(h,'close')
 const resumed=harness(h.saved)
 press(resumed,'yx-resume')
 assert.equal(resumed.run('clockTotal'),4580)
 assert.equal(resumed.run('!!activeTimer'),true)
 resumed.run('timerEnd=Date.now()-1;tickClock()')
 assert.equal(resumed.run('activeTimer'),null)
 assert.equal(resumed.run('clockFinished'),true)
 assert.equal(resumed.el('#timerDisplay').textContent,'00:00')
 press(resumed,'timer-reset')
 assert.equal(resumed.run('clockFinished'),false)
})
test('搜索固定在顶部，选食材与清空会刷新列表，价格详情返回时恢复搜索词',()=>{
 const h=harness()
 press(h,'global-search')
 const html=h.el('#overlay').innerHTML
 assert.match(html,/class="dialog pearl-search"/)
 assert.ok(html.indexOf('id="globalQuery"')<html.indexOf('class="dialog-scroll"'))
 h.run("syncSearch('牛奶')")
 assert.match(h.el('#globalResults').innerHTML,/纯牛奶/)
 h.run("actions['price-detail']({dataset:{index:'0'}})")
 press(h,'close')
 assert.equal(h.run('overlay.q'),'牛奶')
 press(h,'clear-global')
 assert.equal(h.run('overlay.q'),'')
 assert.match(h.el('#globalResults').innerHTML,/按食材找/)
})
test('展柜按徽章筛选，重温时保留相同的类别',()=>{
 const h=harness()
 h.run("state.milestones=[{id:'medal_A',name:'冰拿铁',recipeId:'deleted',badge:5,stepCount:3,mode:'steps',factor:1,at:'2026-12-25T04:00:00Z'}]")
 press(h,'milestone-all')
 assert.equal((h.el('#overlay').innerHTML.match(/data-slot=/g)||[]).length,9)
 assert.match(h.el('#overlay').innerHTML,/已点亮 1 \/ 9 枚/)
 h.run('overlay.slot=5')
 press(h,'milestone-view','medal_A')
 assert.match(h.el('#overlay').innerHTML,/沁凉一刻/)
 press(h,'milestone-back')
 assert.equal(h.run('overlay.slot'),5)
 assert.match(h.el('#overlay').innerHTML,/冰拿铁/)
})

test('每个 Dock 状态均保持同一组矢量图标且只有当前页选中',()=>{
 const h=harness()
 for(const key of ['home','recipes','discover','me']){
   h.run("openPage('"+key+"')")
   const nav=h.run('navHTML(false)')
   assert.equal((nav.match(/<svg /g)||[]).length,4)
   assert.doesNotMatch(nav,/<img|yx-tab-art/)
   assert.equal((nav.match(/aria-current="page"/g)||[]).length,1)
   assert.ok(nav.includes('data-page="'+key+'" aria-current="page"'))
 }
})
test('首页续做与草稿位于同一内容列，切换会员状态不重复登录入口',()=>{
 const h=harness()
 const app=h.el('#app')
 assert.ok(app.innerHTML.indexOf('class="start-stack"')<app.innerHTML.indexOf('class="shortcuts"'))
 press(h,'go-recipes')
 h.run("openPage('me')")
 assert.equal((app.innerHTML.match(/data-action="auth-open"/g)||[]).length,1)
 h.run("activeUser={id:'qa',email:'qa@example.invalid'};openPage('me')")
 assert.doesNotMatch(app.innerHTML,/data-action="auth-open"/)
 assert.match(app.innerHTML,/data-action="account-menu"/)
})
test('新版纸包和卡背使用本地资源，旧场景不进入离线包',()=>{
 const h=harness()
 const keys=JSON.parse(h.run('JSON.stringify(Object.keys(ASSETS))'))
 for(const name of ['foil-azure','orbit-back','orbit','atelier'])assert.ok(keys.includes('brand/'+name))
 for(const name of ['foil-jade','cloud-stage','cloud-studio','recipe-pack','recipe-paper','yunzai-card','kitchen-tools'])assert.ok(!keys.includes('brand/'+name))
 assert.ok(h.run("packPacket().includes(asset('brand/foil-azure'))"))
 press(h,'pack-open')
 assert.ok(h.run("packDialog().includes(asset('brand/orbit-back'))"))
 assert.ok(h.run("packDialog().includes(asset('brand/orbit'))"))
 assert.ok(h.run("packDialog().includes(asset('brand/orbit-wide'))"))
})

test('新建菜单删除草稿可取消，确认后重载不恢复，也不影响同名已保存配方',()=>{
 const h=harness()
 h.run("state.recipes=[{...freshRecipe(),name:'我的配方'}];state.draft=clone(state.recipes[0]);state.draft.note='未保存的变化';persist()")
 press(h,'create')
 assert.match(h.el('#overlay').innerHTML,/aria-label="删除草稿"/)
 press(h,'discard-draft')
 assert.match(dialog(h),/删除草稿.*我的配方/)
 press(h,'close')
 assert.equal(h.run('overlay.type'),'create')
 assert.equal(h.run('state.draft.note'),'未保存的变化')
 press(h,'discard-draft');press(h,'confirm-action')
 assert.equal(h.run('overlay.type'),'create')
 assert.doesNotMatch(dialog(h),/继续上次草稿/)
 const reload=harness(h.saved)
 assert.equal(reload.run('state.draft'),null)
 assert.equal(reload.run('state.recipes[0].name'),'我的配方')
 assert.equal(reload.run('state.recipes[0].note'),'')
})
test('空白编辑器不会覆盖原草稿，编辑器取消删除时保留刚输入的改动',()=>{
 const h=harness()
 press(h,'manual-create');h.run("draft.name='栗子蛋糕'");press(h,'close')
 press(h,'manual-create');press(h,'close')
 assert.equal(h.run('state.draft.name'),'栗子蛋糕')
 press(h,'resume-draft');h.run("draft.note='刚输入的备注'")
 assert.match(h.el('#overlay').innerHTML,/data-action="discard-draft"/)
 press(h,'discard-draft');press(h,'close')
 assert.equal(h.run('overlay.type'),'editor')
 assert.equal(h.run('draft.note'),'刚输入的备注')
 press(h,'discard-draft');press(h,'confirm-action')
 assert.equal(h.run('draft'),null)
 assert.equal(harness(h.saved).run('state.draft'),null)
 assert.doesNotMatch(main(h),/继续编辑/)
})
test('首页推荐连续轮播不重复渲染，新增菜品可搜索、抽取、查看改编出处',()=>{
 const h=harness()
 const rows=h.el('#app').innerHTML
 assert.equal((rows.match(/class="daily-window yx-story"/g)||[]).length,1)
 assert.equal((rows.match(/class="recipe-cover story-photo"/g)||[]).length,5)
 assert.equal((rows.match(/查看做法/g)||[]).length,1)
 assert.ok(rows.indexOf('class="story-info"')>rows.lastIndexOf('class="recipe-cover story-photo"'))
 assert.match(rows,/<\/span><\/span>\s*<span class="story-info">/)
 for(let i=1;i<=7;i++){press(h,'yx-next');assert.equal(h.run('yxHeroIndex'),i%5)}
 assert.equal(h.el('#app').innerHTML,rows)
 assert.equal(h.run("yxPackCandidates().filter(r=>Number(r.id.slice(5))>=61).length"),36)
 press(h,'global-search')
 h.run("syncSearch('干炒牛河')")
 assert.match(h.el('#globalResults').innerHTML,/干炒牛河/)
 press(h,'detail','seed_74')
 assert.match(dialog(h),/改编参考 · 李锦记/)
 press(h,'close')
 assert.equal(h.run('overlay.q'),'干炒牛河')
 press(h,'close')
 assert.equal(h.run('yxHeroIndex'),2)
})

test('成本页展示全部材料和待确认原因，别名可从价格库及首页查到',()=>{
 const h=harness();
 press(h,'detail','seed_61');
 assert.equal((h.el('#overlay').innerHTML.match(/class="bar-row"/g)||[]).length,16);
 assert.match(dialog(h),/生抽 · 腌料/);
 assert.match(dialog(h),/生抽 · 碗汁/);
 assert.match(dialog(h),/饮用水 ＜0.1% ＜¥0.01/);
 press(h,'close');press(h,'detail','seed_04');
 assert.match(dialog(h),/待确认 · 1 项 面粉 每包净含量待确认/);
 press(h,'close');press(h,'detail','seed_55');
 assert.match(dialog(h),/待确认 · 1 项 有夹心 请确认夹心材料/);
 press(h,'close');press(h,'go-prices');
 h.run("query.prices='醪糟'");
 assert.equal(h.run('priceRows()[0].p.name'),'酒酿');
 assert.equal(h.run("query.prices='香草棒';priceRows()[0].p.name"),'香草荚');
 assert.match(h.run("searchResults('干葱头')"),/红葱头/);
 assert.equal(h.run("costText(recipeCosts({ingredients:[{name:'缺价',amount:2,unit:'g'}]},state.prices))"),'—');
 assert.equal(h.run("costText(recipeCosts({ingredients:[{name:'手填免费',amount:2,unit:'g',override:0}]},state.prices))"),'¥0.00');
})

test('我的口味把真实倍数放在主贴纸里，空厨房和装饰图不虚构数量',()=>{
 const h=harness()
 assert.match(h.run('profileTaste()'),/从第一份配方开始/)
 assert.doesNotMatch(h.run('profileTaste()'),/taste-count/)
 h.run("state.recipes=Array.from({length:4},()=>({category:'蛋糕'}))")
 const rendered=h.run('profileTaste()')
 assert.match(rendered,/class="taste-main" data-food="1"><i class="taste-piece"[^>]+background-position:50% 0%"><\/i><span class="taste-count">×4<\/span><\/div>/)
 assert.match(rendered,/aria-label="蛋糕 4 份"/)
 assert.doesNotMatch(rendered,/<strong|蛋糕\s*×/)
 assert.equal((rendered.match(/class="taste-count/g)||[]).length,1)
 h.run("state.recipes.push(...Array.from({length:4},()=>({category:'面包'})))")
 assert.match(h.run('profileTaste()'),/aria-label="蛋糕 4 份、面包 4 份"/)
 h.run("state.recipes=Array.from({length:123},()=>({category:'甜品'}))")
 assert.match(h.run('profileTaste()'),/taste-count compact">×123</)
})

function dailyHarness(count=5){
 const h=harness(),events={},caption={},meta={},frames=[]
 h.ctx.performance={now:()=>100}
 h.run('sharedRecipes=yxSlideList().slice(0,'+count+')')
 const recipes=h.run('yxSlideList()')
 const photos=recipes.map((_,i)=>({style:{left:100*(i>count/2?i-count:i)+'%'},
  toggleAttribute(key,v){this[key]=v}
 }))
 const dots=photos.map(()=>({setAttribute(key,v){this[key]=v}}))
 const track={children:photos,style:{},animate(steps){
   const a={steps,cancel(){this.cancelled=true}}
   frames.push(a);return a
 },getBoundingClientRect:()=>({left:-240})}
 const box={clientWidth:340,isConnected:true,dataset:{id:recipes[0].id},classList:{add(){},remove(){}},
  querySelector:k=>({'.daily-reel':track,strong:caption,small:meta})[k],
  addEventListener(k,fn){events[k]=fn},setAttribute(k,v){this[k]=v},
  setPointerCapture(id){this.captured=id},hasPointerCapture(id){return this.captured===id},
  getBoundingClientRect:()=>({left:0})}
 const root=h.el('#app')
 root.querySelector=k=>k==='.daily-window'?box:null
 root.querySelectorAll=()=>dots
 h.run('bindDaily(app)')
 const fire=(type,x,y=20,at=100,extra={})=>events[type]({type,target:box,button:0,isPrimary:true,pointerId:7,pointerType:'touch',clientX:x,clientY:y,timeStamp:at,...extra})
 const finish=()=>frames.at(-1).onfinish()
 return {h,box,track,photos,dots,caption,meta,recipes,frames,fire,finish}
}
test('触摸捕获转移不打断横滑，文字停留原位，落位时同步做法入口与当前封面',()=>{
 const {h,box,track,photos,dots,caption,meta,recipes,frames,fire,finish}=dailyHarness()
 fire('pointerdown',288)
 assert.equal(box.captured,7)
 fire('pointermove',270)
 fire('lostpointercapture',270,20,109,{target:photos[0]})
 fire('pointermove',118)
 assert.equal(track.style.transform,'translate3d(-50%,0,0)')
 assert.equal(box.dataset.id,recipes[0].id)
 assert.equal(frames.length,0)
 fire('pointerup',118,20,480)
 assert.equal(frames[0].steps[1].transform,'translate3d(-100%,0,0)')
 assert.equal(box.dataset.id,recipes[0].id)
 finish()
 assert.equal(h.run('yxHeroIndex'),1)
 assert.equal(caption.textContent,recipes[1].name)
 assert.equal(meta.textContent,h.run('dailyMeta(yxSlideList()[1])'))
 assert.equal(box.dataset.id,recipes[1].id)
 assert.equal(box['aria-label'],'查看'+recipes[1].name)
 assert.equal(photos[1]['data-current'],true)
 assert.equal(dots[1]['aria-pressed'],'true')
 let prevented=false
 const click=()=>fire('click',118,20,490,{detail:1,preventDefault(){prevented=true},stopPropagation(){}})
 click();assert.equal(prevented,true)
 prevented=false;fire('pointerdown',120);fire('pointerup',120);click()
 assert.equal(prevented,false)
})
test('推荐图纵滑让给页面，短拖和取消归位，快速右划首尾循环，键盘及触控板可切换',()=>{
 const {h,box,recipes,frames,fire,finish}=dailyHarness()
 fire('pointerdown',60);fire('pointermove',65,100);fire('pointerup',65,150)
 assert.equal(frames.length,0)
 for(const end of ['pointerup','pointercancel','lostpointercapture']){
  fire('pointerdown',50);fire('pointermove',end==='pointerup'?70:210)
  fire(end,70,20,500);finish()
  assert.equal(box.dataset.id,recipes[0].id)
 }
 fire('pointerdown',60);fire('pointerup',91,21,168);finish()
 assert.equal(h.run('yxHeroIndex'),4)
 fire('keydown',0,0,200,{key:'ArrowRight',preventDefault(){}});finish()
 assert.equal(h.run('yxHeroIndex'),0)
 for(const at of [260,290,320])fire('wheel',0,0,at,{deltaX:50,deltaY:2})
 finish()
 assert.equal(box.dataset.id,recipes[1].id)
 fire('wheel',0,0,730,{deltaX:-5,deltaY:66})
 assert.equal(h.run('yxHeroIndex'),1)
})
test('快速反向重拖与两张图循环都能正确吸附，减少动态效果时不等待动画',()=>{
 const {h,box,recipes,frames,fire,finish}=dailyHarness(2)
 fire('pointerdown',260);fire('pointermove',60);fire('pointerup',60)
 fire('pointerdown',62);fire('pointermove',224);fire('pointerup',224)
 assert.ok(frames[0].cancelled);finish()
 assert.equal(box.dataset.id,recipes[0].id)
 h.ctx.matchMedia=()=>({matches:true})
 fire('pointerdown',60);fire('pointermove',220);fire('pointerup',220)
 assert.equal(box.dataset.id,recipes[1].id)
 assert.equal(frames.length,2)
})
