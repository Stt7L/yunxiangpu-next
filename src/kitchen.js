// Draw only from the user's own recipes. A category supplied by the cook wins
// over a word in the title (e.g. a coffee-flavoured cake is still a cake).
const flavors = [
 ['面包',0,0,/面包|吐司|可颂|贝果|餐包|欧包|奶酪包|披萨|司康|法棍|布里欧|酸种/],
 ['蛋糕',1,1,/蛋糕|戚风|慕斯|巴斯克|蛋卷|提拉米苏|布朗尼|古早|舒芙蕾|瑞士卷|千层|泡芙|蛋挞|塔类|派$/],
 ['饼干',2,2,/饼干|曲奇|雪花酥|马卡龙|小西饼|桃酥|核桃酥/],
 ['汤羹',4,4,/汤|羹|煲|炖|火锅|粥|焖锅/],
 ['中式点心',6,6,/饺子|饺$|包子|馒头|烧卖|点心|年糕|麻薯|月饼|馄饨|花卷|包点|面点|小笼包|叉烧包|生煎/],
 ['甜品',7,7,/甜品|甜点|糖水|奶冻|布丁|冰淇淋|雪糕|冰激凌|果冻|冰品|奶酪|甜汤/],
 ['饮品',5,5,/饮品|饮料|咖啡|奶茶|拿铁|豆浆|果汁|奶昔|气泡水|茶饮/],
 ['轻食',10,3,/沙拉|轻食|减脂|凉拌|蔬食|素菜|早餐|早午餐/],
 ['主食',9,6,/面条|意面|拌面|汤面|拉面|粉面|炒面|主食|饭|寿司|馍|煎饼/],
 ['家常菜',3,3,/家常|小炒|鸡(?!蛋|精)|肉|鸭|红烧|排骨|烧烤|卤|炒|烤鱼|清蒸|海鲜|虾|鱼|荤菜|牛排|下饭菜/],
 ['酱料',8,7,/酱料|酱$|馅料|调味|蘸料|配比|酱汁/]
]
export function kitchenFlavor(recipe={}){
 const label=String(recipe.category||'').trim()
 const lower=label.replace(/^(其他|其它|未分类|默认|通用)$/,'')
 const direct=flavors.find(([title])=>title===lower)
 const rule=direct||flavors.find(f=>f[3].test(lower))||flavors.find(f=>f[3].test(recipe.name||''))
 const [name,food,badge]=rule||['其他',11,7]
 return {name:lower||name,food,badge}
}
export function tasteSummary(recipes){
 const groups=new Map()
 for(const r of recipes){
  const {name,food}=kitchenFlavor(r)
  if(!groups.has(name))groups.set(name,{name,food,count:0})
  groups.get(name).count++
 }
 return [...groups.values()].sort((a,b)=>b.count-a.count)
}
export const collectionNames=['麦香初焙','莓好时光','星光酥语','锅气正好','暖心慢炖','沁凉一刻','蒸蒸日上','巧手调味','云顶主厨']
export function earnedSeal(recipe,milestones){
 // Award a crown for the fifth successful cook of the same recipe.
 const n=milestones.filter(m=>m.recipeId===recipe.id).length+1
 return n%5===0?8:kitchenFlavor(recipe).badge
}
export const clockLimit=99*3600+3599
export function clockSeconds(values){
 if(values.length!==3||!values.every(x=>/^\d{0,2}$/.test(String(x))))return null
 const [h,m,s]=values.map(Number)
 return h<=99&&m<60&&s<60?h*3600+m*60+s:null
}
export function clockText(sec){
 const val=Math.max(0,Math.ceil(sec)),h=Math.floor(val/3600)
 const pad=x=>String(x).padStart(2,'0')
 return (h?pad(h)+':':'')+pad(Math.floor(val/60)%60)+':'+pad(val%60)
}
export function stepClocks(step){
 // Keep separate intervals distinct and combine contiguous units (1小时20分钟).
 const out=[],text=String(step||'').normalize('NFKC').replace(/半小时/g,'30分钟')
 const unit=/(小时|钟头|分钟|min(?:utes?)?|秒钟?|seconds?|h(?:ours?)?|分(?!熟|发|成|钟|之|割|份|量)|s)(?![a-z])/i
 const match=new RegExp('(\\d+(?:\\.\\d+)?)(?:\\s*[-~～至–—]\\s*(\\d+(?:\\.\\d+)?))?\\s*'+unit.source,'ig')
 let m,previous=0,rank=0
 while((m=match.exec(text))){
  const scale=/小时|钟头|^h/i.test(m[3])?3600:/分|^m/i.test(m[3])?60:1
  const values=[m[1],m[2]].filter(Boolean).map(v=>Math.round(Number(v)*scale))
  if(out.length&&values.length===1&&rank>scale&&!text.slice(previous,m.index).trim())out[out.length-1]+=values[0]
  else out.push(...values)
  previous=match.lastIndex;rank=scale
 }
 return [...new Set(out.filter(v=>v>0&&v<=clockLimit))].slice(0,4)
}
