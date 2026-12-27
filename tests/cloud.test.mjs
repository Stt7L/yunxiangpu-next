import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CloudWorkspace,supabaseTransport} from '../src/cloud.js';
import {defaultState,validAvatar,sanitizeState} from '../src/core.js';
const uidA={id:'user-a'},uidB={id:'user-b'};
const makeStorage=()=>{const values=new Map();return{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),values}};
const makeTransport=()=>{const rows=new Map();return{rows,async read(uid){return rows.get(uid)||null},async write(uid,revision,snapshot){const prev=rows.get(uid);if((prev?.revision||0)!==revision)return null;const row={snapshot:structuredClone(snapshot),revision:revision+1,updated_at:'2026-12-01T00:00:00.000Z'};rows.set(uid,row);return row}}};
const profile=(name)=>({...defaultState(),profile:{name,avatar:'initial'}});
const setup=(transport=makeTransport(),storage=makeStorage())=>{let state,phase;const w=new CloudWorkspace({storage,transport,onState:s=>state=s,onStatus:s=>phase=s,delay:60000});return{w,storage,transport,get state(){return state},get phase(){return phase}}};
test('账户缓存隔离，访客数据不会自动上传，云端跨设备读取',async()=>{
 const a=setup();await a.w.attach(uidA);assert.equal(a.phase,'synced');assert.equal(a.state.profile.name,'');assert.equal(a.transport.rows.size,0);
 assert.ok(a.w.edit(profile('账号甲')));assert.equal(a.phase,'pending');assert.equal(await a.w.flush(),true);
 assert.equal(a.transport.rows.get(uidA.id).snapshot.profile.name,'账号甲');
 a.w.detach();await a.w.attach(uidB);assert.equal(a.state.profile.name,'');assert.equal(a.phase,'synced');
 assert.ok(a.w.edit(profile('账号乙')));await a.w.flush();assert.equal(a.transport.rows.get(uidB.id).snapshot.profile.name,'账号乙');
 const second=setup(a.transport,makeStorage());await second.w.attach(uidA);assert.equal(second.state.profile.name,'账号甲');assert.equal(second.phase,'synced');a.w.detach();second.w.detach();
});
test('并发版本冲突不会覆盖另一台设备；显式选择云端后清理冲突',async()=>{
 const first=setup();await first.w.attach(uidA);first.w.edit(profile('初始'));await first.w.flush();
 const second=setup(first.transport);await second.w.attach(uidA);
 first.w.edit(profile('设备一'));await first.w.flush();
 second.w.edit(profile('设备二'));assert.equal(await second.w.flush(),false);assert.equal(second.phase,'conflict');
 assert.equal(first.transport.rows.get(uidA.id).snapshot.profile.name,'设备一');
 await second.w.resolve('remote');assert.equal(second.phase,'synced');assert.equal(second.state.profile.name,'设备一');assert.equal(second.w.record.dirty,false);
 first.w.detach();second.w.detach();
});
test('无云表时不伪装已同步，缓存恢复后保留未同步本机资料',async()=>{
 const storage=makeStorage(),transport={async read(){throw {code:'PGRST205'}},async write(){throw Error('should not run')}};
 const a=setup(transport,storage);await a.w.attach(uidA);assert.equal(a.phase,'setup');a.w.edit(profile('待同步'));assert.equal(await a.w.flush(),false);a.w.detach();
 const b=setup(makeTransport(),storage);await b.w.attach(uidA);assert.equal(b.phase,'pending');assert.equal(b.state.profile.name,'待同步');await b.w.flush();assert.equal(b.phase,'synced');b.w.detach();
});
test('延迟旧账号读取不能泄漏到新账号',async()=>{
 let resolveA;const transport={read(uid){return uid===uidA.id?new Promise(r=>resolveA=r):Promise.resolve({snapshot:profile('账号乙'),revision:1})}};
 const a=setup(transport);const previous=a.w.attach(uidA);a.w.detach();await a.w.attach(uidB);resolveA({snapshot:profile('账号甲'),revision:1});await previous;
 assert.equal(a.state.profile.name,'账号乙');assert.equal(a.w.record.owner,uidB.id);a.w.detach();
});
test('头像输入清理及备份合法格式',()=>{assert.equal(validAvatar('javascript:alert(1)'),'yunzai');assert.equal(validAvatar('https://evil.invalid/track.png'),'yunzai');assert.equal(sanitizeState({profile:{name:'小云',avatar:'explore'}}).profile.avatar,'explore')});
test('迁移脚本明确启用行级隔离，仅授权当前账号进行读写',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/202612010001_yunxiangpu_next_workspaces.sql',import.meta.url),'utf8');
 assert.match(sql,/enable row level security/i);assert.match(sql,/force row level security/i);
 assert.match(sql,/revoke all .* from public, anon, authenticated/i);assert.equal((sql.match(/\(select auth\.uid\(\)\) = user_id/g)||[]).length,4);
 assert.match(sql,/new\.revision <> old\.revision \+ 1/);assert.doesNotMatch(sql,/grant .* to anon/i);
});

test('会话持久化可选，关闭自动登录只在当前标签存储令牌',async()=>{
 const {sessionPersistence,chooseSessionPersistence,authSessionStorage}=await import('../src/cloud.js');
 const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
 const local=memory(),temp=memory(),store=authSessionStorage(local,temp),key='yunxiangpu.next.auth.v1';
 assert.equal(sessionPersistence(local),true);store.setItem(key,'persistent-token-fixture');assert.equal(local.getItem(key),'persistent-token-fixture');
 chooseSessionPersistence(false,local,temp);assert.equal(local.getItem(key),null);store.setItem(key,'temporary-token-fixture');
 assert.equal(temp.getItem(key),'temporary-token-fixture');assert.equal(store.getItem(key),'temporary-token-fixture');assert.equal(local.getItem(key),null);
 store.removeItem(key);assert.equal(temp.getItem(key),null);assert.equal(store.getItem(key),null);
});

test('共享覆盖记录可增删改，同一个 ID 删除不恢复静态种子；随机池无重复',async()=>{
 const {SEEDS}=await import('../src/core.js');const {mergeSharedCatalog,randomFeatured}=await import('../src/cloud.js');
 const a=SEEDS[0],b=SEEDS[1],rows=[{recipe_id:a.id,deleted:true,recipe:null},{recipe_id:b.id,recipe:{...b,name:'更新后的共享配方'},deleted:false},{recipe_id:'new_shared',recipe:{...a,id:'new_shared',name:'添加的共享配方'},deleted:false}];
 const list=mergeSharedCatalog(SEEDS,rows);assert.equal(list.length,94);assert.equal(list.some(r=>r.id===a.id),false);assert.equal(list.find(r=>r.id===b.id).name,'更新后的共享配方');assert.equal(list.find(r=>r.id==='new_shared').seed,true);
 assert.equal(new Set(randomFeatured(list,12).map(r=>r.id)).size,12);assert.equal(SEEDS.length,94);
});
test('共享 SQL：真实 auth.uid 与已验证邮箱校验，普通用户只有读权限',async()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/202612010002_yunxiangpu_next_shared_recipes.sql',import.meta.url),'utf8');
 assert.match(sql,/auth\.users[\s\S]*auth\.uid\(\)[\s\S]*1368792662@qq\.com[\s\S]*email_confirmed_at is not null/);
 assert.match(sql,/enable row level security/);assert.match(sql,/for select to anon, authenticated using \(true\)/);assert.match(sql,/for insert to authenticated with check \(\(select public\.yunxiangpu_next_is_admin\(\)\)\)/);assert.match(sql,/for update to authenticated using \(\(select public\.yunxiangpu_next_is_admin\(\)\)\)/);assert.doesNotMatch(sql,/grant (?:insert|update|delete)[^;]+ to anon/);
});
test('分组配方在云端工作区再加载时保留组名、行及用量',async()=>{
 const a=setup();await a.w.attach(uidA);const snapshot=defaultState();
 snapshot.recipes=[{id:'group-r',name:'雪山奶酪包',ingredients:[{name:'糖',amount:'30',group:'面团',unit:'g'},{name:'糖',amount:'15',group:'奶酪酱',unit:'g'}],steps:[]}];
 assert.ok(a.w.edit(snapshot));assert.equal(await a.w.flush(),true);a.w.detach();const b=setup(a.transport,makeStorage());await b.w.attach(uidA);
 assert.deepEqual(b.state.recipes[0].ingredients.map(x=>[x.group,x.name,x.amount]),[['面团','糖','30'],['奶酪酱','糖','15']]);b.w.detach();
});

test('读取旧云端账本自动补价，保留别名及自定价格，读取本身不写回',async()=>{
 const a=setup(),snapshot=defaultState();
 snapshot.prices=snapshot.prices.slice(0,247);
 snapshot.priceCatalogRevision=4;
 snapshot.prices.push({name:'香草棒',unit:'支',unitPrice:7,kind:'piece'});
 a.transport.rows.set(uidA.id,{snapshot,revision:3});
 await a.w.attach(uidA);
 assert.equal(a.state.priceCatalogRevision,5);
 assert.equal(a.state.prices.find(p=>p.name==='香草棒').unitPrice,7);
 assert.equal(a.state.prices.some(p=>p.name==='香草荚'),false);
 assert.ok(a.state.prices.some(p=>p.name==='熟冬笋'));
 assert.equal(a.transport.rows.get(uidA.id).snapshot.priceCatalogRevision,4);
 assert.equal(a.transport.rows.get(uidA.id).revision,3);
 a.w.detach();
});
