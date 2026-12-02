import { SUPABASE_URL, SUPABASE_PUBLIC_KEY, NEXT_SITE_URL } from './cloud-config.js';
import { defaultState, sanitizeState, clone, normalizeRecipe } from './core.js?v=21';

const WORKSPACE_TABLE='yunxiangpu_next_workspaces';
const CLOUD_CACHE_PREFIX='yunxiangpu.next.account.v1.';
const SYNC_DELAY=750;
const cloudError=e=>e?.code==='PGRST205'||e?.code==='42P01'||e?.code==='42501'?'setup':e?.code==='23505'?'conflict':'offline';

export async function createCloudClient(){
 if(typeof location==='undefined'||location.protocol==='file:')return null;
 // Pinned official MIT browser bundle is served by this project, not an unversioned CDN.
 if(!globalThis.supabase?.createClient)await new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('./src/vendor/supabase.js',document.baseURI).href;script.async=true;
  const timeout=setTimeout(()=>{script.remove();reject(Error('SDK timeout'))},12000);
  script.onload=()=>{clearTimeout(timeout);resolve()};script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error('SDK unavailable'))};document.head.appendChild(script);
 });
 if(!globalThis.supabase?.createClient)throw Error('云端 SDK 加载失败');
 return globalThis.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLIC_KEY,{auth:{storageKey:'yunxiangpu.next.auth.v1',persistSession:true,storage:authSessionStorage(),autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
}
export function supabaseTransport(client){
 return {
  async read(uid){const {data,error}=await client.from(WORKSPACE_TABLE).select('snapshot,revision,updated_at').eq('user_id',uid).maybeSingle();if(error)throw error;return data},
  async write(uid,revision,snapshot){
   const values={snapshot,revision:revision+1};
   const query=revision===0?client.from(WORKSPACE_TABLE).insert({user_id:uid,...values}):client.from(WORKSPACE_TABLE).update(values).eq('user_id',uid).eq('revision',revision);
   const {data,error}=await query.select('revision,updated_at').maybeSingle();if(error)throw error;return data;
  }
 };
}
// Per-account local cache + optimistic revision check. Never save guest data implicitly,
// never silently overwrite a newer snapshot from another device.
export class CloudWorkspace{
 constructor({storage,transport,onState=()=>{},onStatus=()=>{},delay=SYNC_DELAY}){
  this.storage=storage;this.transport=transport;this.onState=onState;this.onStatus=onStatus;this.delay=delay;
  this.user=null;this.record=null;this.phase='guest';this.epoch=0;this.seq=0;this.timer=null;this.inflight=null;
 }
 cacheKey(uid){return CLOUD_CACHE_PREFIX+uid}
 load(uid){try{const r=JSON.parse(this.storage.getItem(this.cacheKey(uid))||'null');if(r?.owner===uid&&Number.isSafeInteger(r.revision)&&r.revision>=0)return {owner:uid,snapshot:sanitizeState(r.snapshot),revision:r.revision,dirty:r.dirty===true,updatedAt:r.updatedAt||null}}catch{}return {owner:uid,snapshot:defaultState(),revision:0,dirty:false,updatedAt:null}}
 store(record=this.record){try{if(!record)return false;this.storage.setItem(this.cacheKey(record.owner),JSON.stringify(record));return true}catch{return false}}
 setPhase(value){this.phase=value;this.onStatus(value,this.record)}
 current(epoch,uid){return this.epoch===epoch&&this.user?.id===uid}
 detach(){clearTimeout(this.timer);this.timer=null;this.epoch++;this.user=null;this.record=null;this.inflight=null;this.setPhase('guest')}
 async attach(user){
  clearTimeout(this.timer);this.timer=null;const epoch=++this.epoch,uid=user.id;
  this.user=user;this.inflight=null;this.record=this.load(uid);this.seq=0;
  this.onState(clone(this.record.snapshot));this.setPhase('loading');
  try{
   const row=await this.transport.read(uid);if(!this.current(epoch,uid))return;
   const revision=row?.revision??0;
   if(this.record.dirty){
    if(revision!==this.record.revision){this.setPhase('conflict');return}
    this.setPhase('pending');this.schedule();return;
   }
   if(!row&&this.record.revision>0){this.setPhase('conflict');return}
   this.record={owner:uid,snapshot:row?sanitizeState(row.snapshot):defaultState(),revision,dirty:false,updatedAt:row?.updated_at||null};
   this.store();this.onState(clone(this.record.snapshot));this.setPhase('synced');
  }catch(e){if(this.current(epoch,uid))this.setPhase(cloudError(e))}
 }
 edit(snapshot){
  if(!this.user||!this.record)return false;
  const next={...this.record,snapshot:clone(snapshot),dirty:true};
  if(!this.store(next))return false;
  this.record=next;this.seq++;
  if(!['conflict','setup','loading'].includes(this.phase)){this.setPhase('pending');this.schedule()}
  return true;
 }
 schedule(){clearTimeout(this.timer);this.timer=setTimeout(()=>{this.timer=null;void this.flush()},this.delay)}
 async flush(){
  clearTimeout(this.timer);this.timer=null;
  if(!this.user||!this.record?.dirty||['conflict','setup','loading'].includes(this.phase))return !this.record?.dirty;
  if(this.inflight)return this.inflight;
  const epoch=this.epoch,uid=this.user.id,seq=this.seq,record=this.record;
  this.setPhase('syncing');
  let work;
  work=(async()=>{
   try{
    const result=await this.transport.write(uid,record.revision,record.snapshot);
    if(!this.current(epoch,uid))return false;
    if(!result){this.setPhase('conflict');return false}
    this.record={...this.record,revision:result.revision,updatedAt:result.updated_at||null,dirty:this.seq!==seq};
    if(!this.store()){this.setPhase('cache-error');return false}
    this.setPhase(this.record.dirty?'pending':'synced');if(this.record.dirty)this.schedule();
    return !this.record.dirty;
   }catch(e){if(this.current(epoch,uid))this.setPhase(cloudError(e));return false}
   finally{if(this.inflight===work)this.inflight=null}
  })();
  this.inflight=work;return work;
 }
 async retry(){if(!this.user)return;if(this.inflight)await this.inflight;return this.attach(this.user)}
 async resolve(choice){
  if(!this.user||this.phase!=='conflict')return false;
  const epoch=this.epoch,uid=this.user.id;
  try{
   const row=await this.transport.read(uid);if(!this.current(epoch,uid))return false;
   if(choice==='remote'){
    const next={owner:uid,snapshot:row?sanitizeState(row.snapshot):defaultState(),revision:row?.revision??0,dirty:false,updatedAt:row?.updated_at||null};
    if(!this.store(next)){this.setPhase('cache-error');return false}
    this.record=next;this.onState(clone(next.snapshot));this.setPhase('synced');return true;
   }
   if(choice==='local'){
    const next={...this.record,revision:row?.revision??0,dirty:true};
    if(!this.store(next)){this.setPhase('cache-error');return false}
    this.record=next;this.setPhase('pending');return await this.flush();
   }
   return false;
  }catch(e){if(this.current(epoch,uid))this.setPhase(cloudError(e));return false}
 }
}


const REMEMBER_KEY='yunxiangpu.next.remember-session.v1';
export function sessionPersistence(local=globalThis.localStorage){try{return local?.getItem(REMEMBER_KEY)!=='no'}catch{return true}}
export function chooseSessionPersistence(remember,local=globalThis.localStorage,temporary=globalThis.sessionStorage){
 try{local?.setItem(REMEMBER_KEY,remember?'yes':'no');const unused=remember?temporary:local;for(const k of ['yunxiangpu.next.auth.v1','yunxiangpu.next.auth.v1-code-verifier','yunxiangpu.next.auth.v1-user'])unused?.removeItem(k)}catch{}
}
export function authSessionStorage(local=globalThis.localStorage,temporary=globalThis.sessionStorage){
 const memory=new Map(),chosen=()=>sessionPersistence(local)?local:temporary;
 return {getItem(key){try{const store=chosen();return store?store.getItem(key):memory.get(key)??null}catch{return memory.get(key)??null}},setItem(key,value){memory.set(key,value);try{chosen()?.setItem(key,value)}catch{}},removeItem(key){memory.delete(key);for(const store of [local,temporary])try{store?.removeItem(key)}catch{}}};
}
const SHARED_TABLE='yunxiangpu_next_shared_recipes';
export function sharedTransport(client){return {
 async read(){const {data,error}=await client.from(SHARED_TABLE).select('recipe_id,recipe,deleted,updated_at');if(error)throw error;return data||[]},
 async isAdmin(){const {data,error}=await client.rpc('yunxiangpu_next_is_admin');if(error)throw error;return data===true},
 async write(recipe,deleted=false){const {error}=await client.from(SHARED_TABLE).upsert({recipe_id:recipe.id,recipe:deleted?null:recipe,deleted},{onConflict:'recipe_id'});if(error)throw error}
}}
export function mergeSharedCatalog(seeds,rows){
 const items=new Map(seeds.map(r=>[r.id,r]));
 for(const row of rows||[]){if(typeof row.recipe_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(row.recipe_id))continue;
  if(row.deleted===true){items.delete(row.recipe_id);continue}
  const r=normalizeRecipe(row.recipe,{id:row.recipe_id});if(r)items.set(row.recipe_id,{...r,seed:true});
 }return [...items.values()];
}
export function randomFeatured(recipes,count=12,random=Math.random){
 const pool=[...recipes];for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}return pool.slice(0,count);
}
