// Native WebGL renderer: a curved, double-sided foil pouch and solid collectible cards.
// No network library or CSS perspective is required. The fallback remains accessible.
const pkClamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const pkEase=v=>{v=pkClamp(v);return v*v*(3-2*v)};
const PK_SEAL=.119,PK_W=2.12,PK_H=3.20;
// Arc-length preserving centreline: the released strip curls around the tear front.
// Its tangent agrees with the uncut foil at s=0, and its tip travels to the right.
export function packSealPose(u,p){
 const distance=Math.max(0,(p-u)*PK_W),radius=.47,maxAngle=3.35,angle=Math.min(distance/radius,maxAngle),tail=Math.max(0,distance-radius*maxAngle);
 if(!distance)return {x:(u-.5)*PK_W,y:0,z:0,angle:0};
 const lift=radius*(1-Math.cos(angle))+tail*Math.sin(angle);
 return {x:(p-.5)*PK_W-radius*Math.sin(angle)-tail*Math.cos(angle),y:lift*.57,z:lift*.82,angle};
}
export function packTearLift(u,p){return packSealPose(u,p).y}
export const PACK_CARD_THICKNESS=.0095;
// Aperture in pouch-space, driven by the same interpolated tear progress as the foil.
// Width is the released length; radiance ramps smoothly and fades during the card handoff.
export function packSealLight(tear,visibility=1){
 const open=pkClamp(Number.isFinite(tear)?tear:0),visible=pkClamp(Number.isFinite(visibility)?visibility:0);
 const width=2.015*open,power=Math.pow(open,.78)*pkEase(open/.085)*visible;
 return {width,center:-1.0075+width*.5,power,height:.30+1.07*Math.pow(open,.65),spread:.16+.64*open};
}
const pkVtx=`
precision mediump float;
attribute vec2 aUV;
uniform vec2 uViewport,uOffset,uRotate;
uniform vec3 uMove;
uniform float uScale,uRoll,uTear,uExit,uSide,uKind,uTime,uCardAspect,uCardThickness;
varying vec2 vUV;varying vec3 vNormal,vPos;varying float vFold;
vec2 roundCard(vec2 q){vec2 h=vec2(1.06,1.06/uCardAspect),r=vec2(.082);vec2 d=max(abs(q)-h+r,0.);float l=length(d);return l>.082?q-sign(q)*d*(1.-.082/l):q;}
vec3 shape(vec2 uv){
 float u=uv.x,v=uv.y;float x=(u-.5)*2.12,y=(.5-v)*3.2;
 float edge=pow(max(0.,sin(3.14159*u)),.58);
 if(uKind>2.5){ // Solid card: front/back and connected perimeter.
   if(uKind>4.5){float t=u*4.; vec2 q; if(t<1.)q=vec2(t,0.);else if(t<2.)q=vec2(1.,t-1.);else if(t<3.)q=vec2(3.-t,1.);else q=vec2(0.,4.-t);return vec3(roundCard(vec2((q.x-.5)*2.12,(.5-q.y)*2.12/uCardAspect)),(v-.5)*uCardThickness);}
   return vec3(roundCard(vec2(x,(.5-v)*2.12/uCardAspect)),uSide*uCardThickness*.5);
 }
 if(uKind>1.5){ // The dark cavity between the two lips.
   float open=smoothstep(0.,.22,uTear-u+uExit*.25);
   // Recess the lining into the lip: no rectangular dark bar outside the foil silhouette.
   float taper=pow(max(0.,sin(3.14159*u)),.60),z=(v-.5)*(.026+.41*open*taper);
   return vec3((u-.5)*2.015,(.5-.119)*3.2-.047-.026*open*taper+sin(u*34.)*.010*open,z);
 }
 float t=clamp((v-.119)/.881,0.,1.);
 float belly=pow(max(0.,sin(3.14159*t)),.56)*edge;
 float released=smoothstep(0.,.23,uTear-u+uExit*.25);
 float mouth=exp(-t*13.)*released*edge;
 float wrinkles=sin(u*32.+v*12.)*.015+sin(u*17.-v*25.)*.012;
 float z=uSide*(.022+belly*.25+mouth*.29+wrinkles*edge);
 x+=sin(v*13.+u*5.)*.025*belly;
 y+=sin(u*19.+v*11.)*.018*edge;
 if(uKind>.5){ // One unbroken crimp strip, hinged at the moving tear front.
   // The released length is folded into a continuous circular arc, not translated vertically.
   float distance=max(0.,(uTear-u)*2.12),radius=.47,maxAngle=3.35;
   float angle=min(distance/radius,maxAngle),tail=max(0.,distance-radius*maxAngle);
   float curve=radius*(1.-cos(angle))+tail*sin(angle);
   float strip=(.119-v)*3.2,base=(.5-.119)*3.2;
   if(distance>0.){
     x=(uTear-.5)*2.12-radius*sin(angle)-tail*cos(angle)+strip*sin(angle)*.57;
     y=base+curve*.57+strip*(.68+.32*cos(angle));
     z=curve*.82+strip*sin(angle)*.32;
   }else{y=base+strip;z=0.;}
   z+=uSide*.020+sin(u*190.)*.009*edge;
   y+=sin(u*25.)*.007*released;
   // Detachment is only after the right edge releases; carry the curled foil rightward.
   float a=-uExit*.28,bx=x-1.06,by=y-base;
   x=1.06+bx*cos(a)-by*sin(a)+uExit*(3.7+uExit*2.6);
   y=base+bx*sin(a)+by*cos(a)+uExit*.48;
   z+=uExit*.30;
 }else{y-=mouth*.055;z+=uSide*sin(u*185.)*.009*smoothstep(.78,1.,v)*edge;}
 return vec3(x,y,z);
}
vec3 rot(vec3 p){float cx=cos(uRotate.x),sx=sin(uRotate.x),cy=cos(uRotate.y),sy=sin(uRotate.y),cz=cos(uRoll),sz=sin(uRoll);p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);return vec3(p.x*cz-p.y*sz,p.x*sz+p.y*cz,p.z);}
void main(){vec2 uv=aUV;if(uKind<.5)uv.y=mix(.119,1.,uv.y);else if(uKind<1.5)uv.y*=.119;
 vec3 p=shape(uv);vec3 dx=shape(vec2(min(1.,uv.x+.002),uv.y))-shape(vec2(max(0.,uv.x-.002),uv.y));vec3 dy=shape(vec2(uv.x,min(1.,uv.y+.002)))-shape(vec2(uv.x,max(0.,uv.y-.002)));
 vec3 n=cross(dy,dx);n=length(n)>.0001?normalize(n):vec3(0.,0.,1.);if(uSide<0.)n=-n;
 p=rot(p)+uMove;vNormal=rot(n);vPos=p;vUV=uv;vFold=abs(n.z);
 float w=1.-p.z/8.;vec2 px=p.xy*uScale+uOffset*w;gl_Position=vec4(px*2./uViewport,-p.z*.09,w);
}`;
const pkFrag=`
precision mediump float;
uniform sampler2D uMap;uniform float uKind,uSide,uTear,uExit,uTime,uHasMap,uFlash,uOpacity,uLight;
varying vec2 vUV;varying vec3 vNormal,vPos;varying float vFold;
void main(){vec2 uv=uKind>3.5&&uKind<4.5?vec2(1.-vUV.x,vUV.y):vUV;vec4 tex=texture2D(uMap,uv);if(uKind<1.5&&tex.a<.19)discard;
 vec3 n=normalize(vNormal),eye=normalize(vec3(0.,0.,8.)-vPos);
 vec3 key=normalize(vec3(-3.,4.,5.)-vPos),rim=normalize(vec3(3.,1.,-3.)-vPos);
 float diffuse=max(dot(n,key),0.),spec=pow(max(dot(n,normalize(key+eye)),0.),28.),edge=pow(1.-abs(dot(n,eye)),3.);
 vec3 color=tex.rgb;if(uKind<1.5&&uSide<0.)color=uKind>.5?mix(vec3(.57,.54,.46),tex.rgb,.42):mix(vec3(.07,.35,.28),tex.rgb,.28);
 if(uKind>2.5&&uKind<4.5&&uHasMap<.5)color=vec3(.08,.28,.22);
 if(uKind>4.5)color=vec3(.70,.65,.52);
 color=color*(.69+.36*diffuse)+vec3(1.,.87,.62)*spec*.30+vec3(.32,.9,.76)*edge*.34+max(0.,dot(n,rim))*.13;
 if(uKind<.5){
  float opening=smoothstep(0.,.17,uTear-vUV.x),edgeDist=max(0.,vUV.y-.119);
  float lip=exp(-edgeDist*76.)*opening,spill=exp(-edgeDist*15.)*opening*uLight;
  // Warm emission grazes the lip; the diffuse reflection falls off down the printed foil.
  color+=vec3(1.,.78,.37)*lip*(.12+uLight*.64+uFlash*.25)+vec3(.92,.65,.27)*spill*.19;
  color=mix(color,vec3(1.,.96,.78),lip*uLight*.35);
 }
 if(uKind>.5&&uKind<1.5){
  float released=smoothstep(0.,.18,uTear-vUV.x),inside=exp(-abs(vUV.y-.119)*23.);
  color+=vec3(1.,.79,.40)*released*inside*uLight*(1.-uExit)*(.27+(uSide<0.? .29:0.));
 }
 if(uKind>1.5&&uKind<2.5){
  float a=smoothstep(0.,.2,uTear-vUV.x);
  if(a<.01||vUV.x<.016||vUV.x>.984)discard;
  float middle=pow(max(0.,sin(vUV.y*3.14159)),2.);
  float energy=a*uLight;vec3 lining=mix(vec3(.29,.255,.185),vec3(.86,.75,.49),middle*a*(.46+uFlash*.34));
  color=mix(lining,vec3(1.,.91,.62),energy*(.48+.45*middle));
  color+=vec3(.23,.16,.055)*energy*middle;
 }
 if(uKind>2.5&&uKind<4.5){float grazing=1.-abs(dot(n,eye));float sweep=vUV.x*.76+vUV.y*.42-(uTime*1.46-.23);float foil=exp(-sweep*sweep*130.)*grazing;vec3 sheen=mix(vec3(.43,.85,.74),vec3(.86,.75,.95),vUV.x);color=tex.rgb*(.91+.10*diffuse)+sheen*foil*.14+vec3(.94,.88,.74)*spec*.045;}
 gl_FragColor=vec4(color,uOpacity);
}`;
// A small analytic volume, anchored to the actual 3D mouth and rendered behind the pouch.
// The soft aperture contour, scattering and narrow ray variations are evaluated per pixel.
const pkSealGlowV=`
precision mediump float;
attribute vec2 aUV;
uniform vec2 uViewport,uOffset,uRotate;
uniform vec3 uMove;
uniform float uScale,uRoll,uCenter,uWidth,uHeight,uSpread;
varying vec2 vGlowUV;
vec3 glowRot(vec3 p){float cx=cos(uRotate.x),sx=sin(uRotate.x),cy=cos(uRotate.y),sy=sin(uRotate.y),cz=cos(uRoll),sz=sin(uRoll);p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);return vec3(p.x*cz-p.y*sz,p.x*sz+p.y*cz,p.z);}
void main(){float y=aUV.y;float w=uWidth+uSpread*(.18+1.8*y);vec3 p=glowRot(vec3(uCenter+(aUV.x-.5)*w,1.185+y*uHeight,-.13-y*.18))+uMove;
 float z=1.-p.z/8.;gl_Position=vec4((p.xy*uScale+uOffset*z)*2./uViewport,-p.z*.09,z);vGlowUV=aUV;
}`;
const pkSealGlowF=`
precision mediump float;
uniform float uPower,uTime,uWidth;
varying vec2 vGlowUV;
void main(){
 float y=vGlowUV.y,x=vGlowUV.x*2.-1.;
 float side=1.-smoothstep(.56,1.,abs(x));
 float top=1.-smoothstep(.45,1.,y);
 float base=exp(-y*5.8)*pow(side,.65);
 float veil=exp(-x*x*3.4-y*2.8)*side*top;
 // Gentle discontinuities in the scattering resemble uneven light passing between the foil lips.
 float rays=.60+.22*cos(x*19.+y*3.2+sin(uTime*.80)*.6)+.12*cos(x*39.-y*2.7+uTime*.35);
 float shafts=pow(max(0.,rays),2.)*exp(-y*2.3)*side*top;
 float fade=smoothstep(0.,.018,y)*top;
 float alpha=uPower*fade*(base*.52+veil*.26+shafts*.25);
 alpha=min(alpha,.82);
 if(alpha<.003)discard;
 vec3 warm=mix(vec3(.98,.64,.24),vec3(1.,.94,.70),exp(-y*5.3)*.83);
 gl_FragColor=vec4(warm,alpha);
}`;
const pkPointV=`precision mediump float;attribute vec3 aPos;attribute vec4 aData;uniform vec2 uViewport,uOffset;uniform float uScale;varying vec4 vData;void main(){float w=1.-aPos.z/8.;gl_Position=vec4((aPos.xy*uScale+uOffset*w)*2./uViewport,-aPos.z*.09,w);gl_PointSize=aData.x*uScale/w;vData=aData;}`;
const pkPointF=`precision mediump float;varying vec4 vData;void main(){vec2 raw=gl_PointCoord*2.-1.;vec2 q=raw;q.x*=vData.z;float radius=length(q);float g=exp(-radius*radius*5.8)*(1.-smoothstep(.45,1.,radius))*(1.-smoothstep(.54,1.,abs(raw.x)))*(1.-smoothstep(.73,1.,abs(raw.y)));vec3 c=mix(vec3(.99,.72,.37),vec3(.28,.80,.68),vData.w);c=mix(c,vec3(1.,.92,.75),pow(g,4.)*.25);gl_FragColor=vec4(c,g*vData.y);}`;
function pkProgram(gl,vs,fs){const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};const v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs),p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
function pkGrid(gl,n,m){const v=[],idx=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)v.push(i/n,j/m);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);return {vb,ib,n:idx.length}}
function pkTexture(gl,src){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([42,108,85,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const result={t,upload:null,ready:!src};const upload=im=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);result.ready=true};result.upload=upload;if(src){const im=new Image();im.onload=()=>{if(!gl.isContextLost())upload(im)};im.src=src}return result}
function pkCardTexture(gl,card,i){const cn=document.createElement('canvas');cn.width=512;cn.height=717;const c=cn.getContext('2d'),tex=pkTexture(gl),name=card.querySelector('.pack-card-copy strong')?.textContent||'食谱',cat=card.querySelector('.pack-card-category')?.textContent||'食谱',image=card.querySelector('.pack-card-image img'),colors=['#19362f','#373047','#493728','#483034','#263e49'],base=colors[i%5];function paint(im){c.fillStyle=base;c.fillRect(0,0,512,717);if(im?.naturalWidth){const s=Math.max(512/im.naturalWidth,610/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;c.drawImage(im,(512-w)/2,(610-h)/2,w,h)}const g=c.createLinearGradient(0,300,0,717);g.addColorStop(0,'transparent');g.addColorStop(.64,base);g.addColorStop(1,'#101a18');c.fillStyle=g;c.fillRect(0,300,512,417);c.strokeStyle='#cdbd96';c.lineWidth=2.5;c.strokeRect(4,4,504,709);c.fillStyle='#14231dcc';c.fillRect(20,20,124,48);c.fillStyle='#fff8e7';c.font='700 23px sans-serif';c.fillText(cat,31,52,100);c.textAlign='right';c.fillText(String(i+1).padStart(2,'0'),480,52);c.textAlign='left';c.fillStyle='#eee2af';c.font='700 15px sans-serif';c.fillText('RECIPE COLLECTION · '+String(i+1).padStart(2,'0'),24,570);c.fillStyle='#fff9eb';c.font='800 38px sans-serif';c.fillText(name,24,625,464);c.strokeStyle='#fff3d144';c.lineWidth=2;c.beginPath();c.moveTo(24,652);c.lineTo(488,652);c.stroke();c.font='600 23px sans-serif';c.fillText('查看配方',24,688);tex.upload(cn)}
 paint(image?.complete?image:null);if(image&&!image.complete)image.addEventListener('load',()=>{if(!gl.isContextLost())paint(image)},{once:true});return tex;
}
function pkBackTexture(gl){const cn=document.createElement('canvas');cn.width=256;cn.height=358;const c=cn.getContext('2d'),g=c.createLinearGradient(0,0,256,358);g.addColorStop(0,'#739b83');g.addColorStop(.45,'#173e32');g.addColorStop(1,'#305f4c');c.fillStyle=g;c.fillRect(0,0,256,358);c.strokeStyle='#e6d49a';c.lineWidth=2;c.strokeRect(12,12,232,334);c.beginPath();c.arc(128,179,70,0,Math.PI*2);c.stroke();c.fillStyle='#e6d49a';c.textAlign='center';c.font='bold 68px serif';c.fillText('✦',128,202);c.font='bold 11px sans-serif';c.fillText('YUNXIANGPU · RECIPE CLUB',128,36);c.fillText('THE DAILY DRAW',128,333);const tex=pkTexture(gl);tex.upload(cn);return tex}
function pkCreate(canvas,source){let gl;try{gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,depth:true})}catch{return null}if(!gl)return null;
 try{const mesh=pkProgram(gl,pkVtx,pkFrag),points=pkProgram(gl,pkPointV,pkPointF),glow=pkProgram(gl,pkSealGlowV,pkSealGlowF),grid=pkGrid(gl,48,32),edge=pkGrid(gl,64,1),glowQuad=pkGrid(gl,1,1),pb=gl.createBuffer(),packet=pkTexture(gl,source),back=pkBackTexture(gl),blank=pkTexture(gl),cardTextures=[];let scale=1,w=1,h=1,offset=[0,0],alive=true;
 const locations=new Map(),uni=(p,n)=>{let x=locations.get(p);if(!x){x=new Map();locations.set(p,x)}if(!x.has(n))x.set(n,gl.getUniformLocation(p,n));return x.get(n)},attr=(p,n)=>gl.getAttribLocation(p,n),u1=(p,n,v)=>gl.uniform1f(uni(p,n),v),u2=(p,n,v)=>gl.uniform2f(uni(p,n),...v),u3=(p,n,v)=>gl.uniform3f(uni(p,n),...v);
 function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1),nw=Math.max(1,Math.round(r.width*d)),nh=Math.max(1,Math.round(r.height*d));if(canvas.width!==nw||canvas.height!==nh){canvas.width=nw;canvas.height=nh}w=nw;h=nh;gl.viewport(0,0,w,h);return {r,d,w,h}}
 function view(s,off){scale=s;offset=off}
 function begin(s,off){view(s,off);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);}
 function draw(kind,side,tex,o,geometry=grid){if(o.opacity===0)return;gl.useProgram(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.vb);const a=attr(mesh,'aUV');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.ib);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex.t);gl.uniform1i(uni(mesh,'uMap'),0);u2(mesh,'uViewport',[w,h]);u2(mesh,'uOffset',offset);u2(mesh,'uRotate',o.rot||[0,0]);u3(mesh,'uMove',o.move||[0,0,0]);for(const [k,v] of Object.entries({uScale:scale,uRoll:o.roll||0,uTear:o.tear||0,uExit:o.exit||0,uSide:side,uKind:kind,uTime:o.time||0,uCardAspect:5/7,uCardThickness:PACK_CARD_THICKNESS,uHasMap:1,uFlash:o.flash||0,uLight:o.light?.power||0,uOpacity:o.opacity??1}))u1(mesh,k,v);gl.drawElements(gl.TRIANGLES,geometry.n,gl.UNSIGNED_SHORT,0)}
 function sealLight(o){
  const light=o.light;if(!light||light.power<.001)return;
  gl.useProgram(glow);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);
  gl.bindBuffer(gl.ARRAY_BUFFER,glowQuad.vb);const a=attr(glow,'aUV');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,glowQuad.ib);
  u2(glow,'uViewport',[w,h]);u2(glow,'uOffset',offset);u2(glow,'uRotate',o.rot||[0,0]);u3(glow,'uMove',o.move||[0,0,0]);
  for(const [k,v] of Object.entries({uScale:scale,uRoll:o.roll||0,uCenter:light.center,uWidth:light.width,uHeight:light.height,uSpread:light.spread,uPower:light.power,uTime:o.time||0}))u1(glow,k,v);
  gl.drawElements(gl.TRIANGLES,glowQuad.n,gl.UNSIGNED_SHORT,0);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
 }
 function pouch(o){
  const fading=o.opacity<1;if(fading){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}
  draw(0,-1,packet,o);draw(0,1,packet,o);draw(2,1,blank,o);if((o.exit||0)<.94){draw(1,-1,packet,o);draw(1,1,packet,o)}
  if(fading)gl.disable(gl.BLEND);
 }
 function card(i,o){draw(4,-1,back,o);draw(3,1,cardTextures[i]||blank,o);draw(5,1,blank,o,edge)}
 function lights(data){if(!data.length)return;gl.useProgram(points);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);gl.disable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);const a=attr(points,'aPos'),b=attr(points,'aData');gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(b);gl.vertexAttribPointer(a,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(b,4,gl.FLOAT,false,28,12);u2(points,'uViewport',[w,h]);u2(points,'uOffset',offset);u1(points,'uScale',scale);gl.drawArrays(gl.POINTS,0,data.length/7);gl.disableVertexAttribArray(b);gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST)}
 function dispose(){if(!alive)return;alive=false;for(const t of [packet,back,blank,...cardTextures])gl.deleteTexture(t.t);for(const b of [grid.vb,grid.ib,edge.vb,edge.ib,glowQuad.vb,glowQuad.ib,pb])gl.deleteBuffer(b);gl.deleteProgram(mesh);gl.deleteProgram(points);gl.deleteProgram(glow);}
 canvas.dataset.renderer='webgl';return {resize,view,begin,pouch,card,lights,sealLight,dispose,cardTextures,gl,packet};
 }catch(e){console.warn('Pack 3D unavailable; using accessible 2D fallback.',e.message);return null}}
// Split atmospheric illumination (behind the pouch/card) from small foreground seam sparks.
// Champagne highlights and a cool jade reflected haze; no opaque white cone or screen-wide flare.
function pkSealFX(p,t,flash=0,mouthY=0){
 const ambient=[],spark=[],add=(list,x,y,z,size,a,stretch,hue)=>{if(a>.005)list.push(x,y+mouthY,z,size,a,stretch,hue)};
 const open=pkClamp(p),lip=1.22,front=-1.06+2.12*open,center=-1.06+open*1.06;
 if(open>0){
  add(ambient,center,lip+.08,-.25,1.75+open*.8,.12+flash*.15,.68,.35);
  add(spark,front,lip+.045,.40,.20,.40,1,0);
  for(let i=0;i<16;i++){const u=i/15;if(u>open)break;add(spark,-1.04+2.08*u,lip+.012,.36,.20,.045+flash*.065,1,0);}
  add(spark,center,lip+.012,.35,Math.max(.30,2.25*open),.12+flash*.14,.20,0);
 }
 if(flash>0&&t>0){
  const e=pkClamp(t);
  add(ambient,0,lip+.57,-.32,3.5,flash*.65,1.25,.83);
  add(ambient,0,lip+.96,-.38,2.95,flash*.42,1.9,.94);
  add(ambient,0,lip+.11,-.26,2.45,flash*.46,.31,.26);
  add(spark,0,lip+.025,.45,2.30,flash*.49,.20,.08);
  add(spark,0,lip+.06,.47,.54,flash*.30,1,0);
  for(let i=0;i<42;i++){const a=i*2.39996,q=((i*61)%97)/97,spread=.18+((i*37)%91)/70,z=(q-.5)*e*1.45,xx=Math.cos(a)*spread*e,yy=lip+(.15+Math.abs(Math.sin(a))*1.4)*e;
   add(z<0?ambient:spark,xx,yy,z,.018+(i%4)*.012,flash*(.21+(i%4)*.11),i%7===0?2:1,i%4===0?.9:0);
  }
 }
 return {ambient,spark};
}
function pkCardFX(t,x,y){
 const out=[],a=Math.sin(t*Math.PI),add=(x,y,z,size,alpha,stretch,hue)=>{if(alpha>.005)out.push(x,y,z,size,alpha,stretch,hue)};
 add(x,y,-.8,3.2,a*.18,1.15,.85);add(x,y+.12,-.6,2.2,a*.10,1.5,.1);
 for(let i=0;i<15;i++){const angle=i*2.39996,r=.55+(i%6)*.18;add(x+Math.cos(angle)*r*(.5+t),y+Math.sin(angle)*r*(.6+t),-.9-(i%3)*.15,.018+(i%3)*.01,a*(.12+(i%3)*.06),1,i%4===0?.8:.1);}
 return out;
}
// Transfer the actual canvas, textures and final pouch pose across the dialog's layout update.
// The draw camera maps both objects through viewport coordinates. No cleared frame or second WebGL startup.
const pkMix=(a,b,t)=>a+(b-a)*t;
export function packFirstFlight(t,origin,target){
 t=pkClamp(t);const rise=pkEase(t/.46),travel=pkEase((t-.24)/.76),drop=pkEase((t-.18)/.82),fade=1-pkEase((t-.48)/.46);
 const startWidth=origin.width*.82,startH=startWidth*7/5,startY=origin.mouthY+startH*.50;
 // Keep the rising card within the artwork area, clear of the collection heading.
 const lift=Math.min(origin.scale*1.74,Math.max(origin.scale*.48,origin.mouthY-(target.y-target.width*.7)+target.width*.06));
 return {x:pkMix(origin.x,target.x,travel),y:pkMix(startY-lift*rise,target.y,travel),width:pkMix(startWidth,target.width,travel),z:pkMix(-.72,0,pkEase((t-.44)/.56)),turn:Math.PI*(1-pkEase((t-.24)/.76)),drop,fade};
}
export function mountPackScene(root,unit){
 const canvas=root.querySelector('.pack-sealed-webgl'),img=unit.querySelector('.pack-packet-body');if(!canvas?.getContext||!img)return null;
 const engine=pkCreate(canvas,img.src);if(!engine)return null;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let prog=0,rendered=0,start=performance.now(),opened=0,openFrom=0,raf=0,callback=null,stopped=false,first=true,transferred=false;
 const finish=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);engine.dispose()};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(transferred)return;unit.classList.remove('has-webgl');canvas.hidden=true;finish();if(callback)callback()},{once:true});
 function frame(now){
  if(!canvas.isConnected){finish();return}
  const {r,d}=engine.resize(),box=unit.getBoundingClientRect(),t=(now-start)/1000,e=opened?pkClamp((now-opened)/820):0;
  rendered=reduced?prog:rendered+(prog-rendered)*.30;if(Math.abs(rendered-prog)<.0005)rendered=prog;
  const center={x:box.left+box.width/2,y:box.top+box.height/2},position=[(center.x-r.left-r.width/2)*d,(r.top+r.height/2-center.y)*d],s=box.height/PK_H*(1+.05*Math.sin(e*Math.PI));
  const idle=reduced?0:(1-rendered)*Math.sin(t*1.4),flash=opened?Math.sin(Math.PI*pkClamp(e*1.06))*.83:rendered*.20;
  const o={tear:opened?openFrom+(1-openFrom)*pkEase(e/.20):rendered,exit:pkEase((e-.20)/.71),rot:[-.05-idle*.035+e*.16,idle*.13+rendered*.10-e*.26],roll:idle*.035-rendered*.024+e*.10,move:[0,-pkEase(Math.max(0,(e-.50)/.5))*.40,.02+Math.sin(e*Math.PI)*.13],time:t,flash,opacity:1};
  o.light=packSealLight(o.tear);engine.begin(s*d,position);engine.sealLight(o);const lighting=pkSealFX(o.tear,e,flash,o.move[1]);engine.lights(lighting.ambient);engine.pouch(o);engine.lights(lighting.spark);
  canvas.dataset.lightPower=o.light.power.toFixed(3);canvas.dataset.lightWidth=o.light.width.toFixed(3);
  if(first&&engine.packet.ready){first=false;unit.classList.add('has-webgl');canvas.classList.add('is-ready')}
  canvas.dataset.tear=rendered.toFixed(3);
  // Start the card while the real pouch still exists; the receiving scene continues its motion.
  if(opened&&e>=.62){
   if(!engine.packet.ready){finish();callback?.();return}
   stopped=true;transferred=true;cancelAnimationFrame(raf);
   const handoff={canvas,engine,pose:o,progress:e,origin:{...center,width:s*PK_W,scale:s,mouthY:center.y-(1.22+o.move[1])*s},claimed:false,dispose:()=>engine.dispose()};
   try{callback?.(handoff)}finally{if(!handoff.claimed)handoff.dispose()}
   return;
  }
  raf=requestAnimationFrame(frame)
 }
 raf=requestAnimationFrame(frame);
 return {progress(p){prog=p},open(next){if(reduced){finish();next();return}callback=next;openFrom=rendered;prog=1;opened=performance.now()},dispose:finish};
}
export function mountCardScene(root,stage,cards,handoff){
 const placeholder=stage.querySelector('.pack-card-webgl');
 if(!placeholder?.getContext||window.matchMedia('(prefers-reduced-motion: reduce)').matches){handoff?.dispose?.();return null}
 let canvas=placeholder,engine;
 const shared=!!(handoff?.engine&&handoff.canvas);
 if(shared){canvas=handoff.canvas;canvas.className='pack-card-webgl pack-shared-webgl is-ready';placeholder.remove();stage.append(canvas);engine=handoff.engine;handoff.claimed=true;canvas.dataset.continuous='true'}
 else engine=pkCreate(canvas,'');
 if(!engine)return null;
 try{for(let i=0;i<cards.length;i++)engine.cardTextures.push(pkCardTexture(engine.gl,cards[i],i))}catch(e){engine.dispose();canvas.remove();console.warn('Card texture not available; using standard reveal.',e.message);return null}
 let raf=0,stopped=false,activeDone=null;
 const stop=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);engine.dispose();canvas.remove()};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();const done=activeDone;activeDone=null;stop();done?.()},{once:true});
 return {shared,deal(i,done){
  if(stopped){done();return}
  const continuous=shared&&i===0,start=performance.now(),card=cards[i],duration=continuous?900:590;activeDone=done;
  const tick=now=>{
   if(stopped)return;if(!canvas.isConnected){stop();return}
   const {r,d}=engine.resize(),c=card.getBoundingClientRect(),mobile=window.innerWidth<900,t=pkClamp((now-start)/duration),ease=pkEase(t);
   const off=(x,y)=>[(x-r.left-r.width/2)*d,(r.top+r.height/2-y)*d];
   if(continuous){
    const target={x:mobile?r.left+r.width/2:c.left+c.width/2,y:c.top+c.height/2,width:c.width},origin=handoff.origin,flight=packFirstFlight(t,origin,target),drop=flight.drop;
    const pouchScale=origin.scale*(1-.16*drop)*d,pouchOffset=off(origin.x,origin.y+drop*origin.scale*1.70),o={...handoff.pose,exit:pkMix(handoff.pose.exit,1,pkEase(t/.37)),roll:handoff.pose.roll+drop*.17,flash:handoff.pose.flash*(1-pkEase(t/.62)),move:[handoff.pose.move[0],handoff.pose.move[1],handoff.pose.move[2]-.95*pkEase((t-.32)/.32)],opacity:flight.fade,time:handoff.pose.time+t*.9};
    const lighting=pkSealFX(1,pkMix(handoff.progress,1,t),o.flash,o.move[1]);
    o.light=packSealLight(o.tear,1-pkEase((t-.08)/.74));canvas.dataset.lightPower=o.light.power.toFixed(3);
    engine.begin(pouchScale,pouchOffset);engine.sealLight(o);engine.lights(lighting.ambient);
    engine.view(flight.width*d/PK_W,off(flight.x,flight.y));engine.card(i,{rot:[-.12*(1-ease),flight.turn],roll:-.09*(1-ease),move:[0,0,flight.z],time:t,opacity:1});
    engine.view(pouchScale,pouchOffset);engine.pouch(o);if(t<.56)engine.lights(lighting.spark.map((v,j)=>j%7===4?v*(1-pkEase(t/.56)):v));
   }else{
    const s=c.width*d/PK_W,endX=(mobile?0:(c.left+c.width/2-r.left-r.width/2))*d/s,endY=(r.top+r.height/2-c.top-c.height/2)*d/s,fly=Math.sin(Math.PI*t),x=endX*ease,y=endY*ease-1.2*(1-ease)+fly*.52;
    engine.begin(s,[0,0]);engine.lights(pkCardFX(t,x,y));engine.card(i,{rot:[-.25*(1-ease),Math.PI*(1-ease)],roll:-.17*(1-ease),move:[x,y,-2.7*(1-ease)+fly*.65],time:t,opacity:1});
   }
   canvas.dataset.deal=String(i+1);canvas.dataset.dealProgress=t.toFixed(3);
   if(t<1)raf=requestAnimationFrame(tick);else{activeDone=null;engine.begin(c.width*d/PK_W,[0,0]);done()}
  };
  // Draw the first continuation frame synchronously, before the browser can paint the new layout.
  if(continuous)tick(start);else raf=requestAnimationFrame(tick);
 },dispose:stop};
}
