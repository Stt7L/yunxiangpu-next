import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir=path.join(root,'dist');fs.mkdirSync(dir,{recursive:true});
const retired=/^(?:cloud-helpers|cloud-stage|cloud-studio|kitchen-tools|foil-jade|recipe-(pack|paper)|pack-stage-jade(-mobile)?|prize-stage|achievement-black-gold|yunzai(-[\w-]+)?|app-icon)\.webp$/;
const assetMap={};for(const sub of ['covers','brand'])for(const f of fs.readdirSync(path.join(root,'public',sub))){if(sub==='brand'&&retired.test(f))continue;const ext=path.extname(f).toLowerCase();if(!['.png','.jpg','.jpeg','.webp'].includes(ext))continue;const key=sub+'/'+f.replace(/\.[^.]+$/,'');if(assetMap[key]&&ext!=='.webp')continue;assetMap[key]='./public/'+sub+'/'+f;}
fs.writeFileSync(path.join(root,'src/assets.js'),'export const ASSETS = '+JSON.stringify(assetMap)+';\n');
const dataMap={};for(const [k,v] of Object.entries(assetMap)){const ext=path.extname(v).slice(1).replace('jpg','jpeg');dataMap[k]='data:image/'+ext+';base64,'+fs.readFileSync(path.join(root,v)).toString('base64');}
const strip=s=>s.replace(/^import\s+[^;]+;\s*/gm,'').replace(/\bexport\s+(?=(?:const|(?:async\s+)?function|class|let)\b)/g,'');
const script=[strip(read('src/seed-data.js')),'const ASSETS='+JSON.stringify(dataMap)+';',strip(read('src/core.js')),strip(read('src/motion.js')),strip(read('src/cloud-config.js')),strip(read('src/cloud.js')),strip(read('src/icons.js')),strip(read('src/pack-scene.js')),strip(read('src/pack.js')),strip(read('src/kitchen.js')),strip(read('src/gestures.js')),strip(read('src/app.js'))].join('\n').replace(/<\/script/gi,'<\\/script');
const html=read('index.html').replace('./public/brand/cloud-0.webp',dataMap['brand/cloud-0']).replace(/<link rel="(?:manifest|icon|apple-touch-icon)"[^>]+>\s*/g,'').replace('<link rel="stylesheet" href="./src/styles.css">',()=>'<style>'+read('src/styles.css')+'</style>').replace(/<link rel="stylesheet" href="\.\/src\/motion\.css(?:\?[^"]*)?">/,()=>'<style>'+read('src/motion.css')+'</style>').replace(/<link rel="stylesheet" href="\.\/src\/pack\.css(?:\?[^"]*)?">/,()=>'<style>'+read('src/pack.css')+'</style>').replace(/<link rel="stylesheet" href="\.\/src\/studio\.css(?:\?[^"]*)?">/,()=>'<style>'+read('src/studio.css')+'</style>').replace(/<link rel="stylesheet" href="\.\/src\/pearl\.css(?:\?[^"]*)?">/,()=>'<style>'+read('src/pearl.css')+'</style>').replace(/<link rel="stylesheet" href="\.\/src\/interface\.css(?:\?[^"]*)?">/,()=>'<style>'+read('src/interface.css')+'</style>').replace(/<script type="module" src="\.\/src\/app\.js(?:\?[^"]*)?"><\/script>/,()=>'<script>'+script+'</script>');
fs.writeFileSync(path.join(dir,'云享谱-Next-浏览器预览.html'),html);
console.log('Validated standalone preview build: '+fs.statSync(path.join(dir,'云享谱-Next-浏览器预览.html')).size+' bytes; '+Object.keys(assetMap).length+' local images');
