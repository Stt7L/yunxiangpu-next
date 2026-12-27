// Native WebGL renderer: a curved, double-sided foil pouch and solid collectible cards.
// No network library or CSS perspective is required. The fallback remains accessible.
const pkClamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const pkEase=v=>{v=pkClamp(v);return v*v*(3-2*v)};
const PK_SEAL=.119,PK_W=2.12,PK_H=3.20,PK_REST_PITCH=-.035;
// No autonomous yaw or roll: only a gentle vertical lift while sealed.
export function packPouchAttitude(opening=0){
 const e=pkClamp(opening);
 return {rot:[PK_REST_PITCH+e*.10,e?-.14*e:0],roll:e*.065};
}
// Drag is relative to the starting point, clamped so the tear seal stays reachable.
export function packDragAttitude(dx,dy,width,height){return [pkClamp(-dy/Math.max(1,height)*.80,-.24,.24),pkClamp(dx/Math.max(1,width)*.95,-.39,.39)]}
// World-space displacement of about 2–3 CSS pixels with a common pouch size.
export function packIdleLift(seconds){return Math.sin(seconds*Math.PI*2/4.8)*.024}

// Project the resting front lip from the same pouch geometry, then inset the guide.
// The slider retains its full generous hit target; only its visual hint is constrained.
export function packGuideBounds(width,height,pose={rot:[PK_REST_PITCH,0],roll:0,move:[0,0,.02]}){
 const s=height/PK_H,[pitch,yaw]=pose.rot,[mx,my,mz]=pose.move,c=Math.cos(pitch),sn=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(pose.roll||0),sr=Math.sin(pose.roll||0);
 const project=u=>{const edge=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.58),x=(u-.5)*PK_W,y=(.5-PK_SEAL)*PK_H+Math.sin(u*19+PK_SEAL*11)*.018*edge,z=.022+(Math.sin(u*32+PK_SEAL*12)*.015+Math.sin(u*17-PK_SEAL*25)*.012)*edge;
  const yy=y*c-z*sn,zz=y*sn+z*c,xx=x*cy+zz*sy,z2=-x*sy+zz*cy+mz,w=1-z2/8;return {x:width/2+(xx*cr-yy*sr+mx)*s/w,y:height/2-(xx*sr+yy*cr+my)*s/w};};
 const a=project(.108),b=project(.892);
 return {left:Math.max(width*.085,a.x),right:Math.max(width*.085,width-b.x),dy:(a.y+b.y)*.5-height*PK_SEAL,tilt:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI};
}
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
 return {width,center:-1.0075+width*.5,power,height:.48+1.68*Math.pow(open,.65),spread:.15+.73*open};
}
// The bright opening flash peaks while the foil is attached, then dies away before the cards settle.
export function packFlashVisibility(opening=0){
 const e=pkClamp(Number.isFinite(opening)?opening:0);
 return 1-.96*pkEase((e-.32)/.42);
}
const pkVtx=`
precision highp float;
attribute vec2 aUV;
uniform vec2 uViewport,uOffset,uRotate;
uniform vec3 uMove;
uniform mediump float uScale,uRoll,uTear,uExit,uSide,uKind,uTime,uCardAspect,uCardThickness;
varying mediump vec2 vUV;varying mediump vec3 vNormal,vPos;varying mediump float vFold;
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
 // Tension fans out from the four heat-sealed corners; keep the print area calm.
 float side=min(u,1.-u),hem=min(t,1.-t);
 float stress=exp(-side*13.)*smoothstep(0.,.045,side);
 float corner=exp(-hem*10.)*smoothstep(0.,.042,hem);
 float wave=sin(50.*side-30.*hem+sin(v*16.))+sin(95.*side+23.*hem)*.42;
 float pleat=sin(59.*u+sin(12.*u)*2.+t*29.)*.014+sin(95.*u-t*17.)*.006;
 float wrinkles=stress*wave*.036+corner*pleat+belly*(sin(u*19.+v*12.)*.005+sin(u*12.-v*16.)*.004);
 float z=uSide*(.022+belly*.242+mouth*.29+wrinkles);
 x+=sin(v*13.+u*5.)*.012*belly;
 y+=sin(u*19.+v*11.)*.009*belly;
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
   // Taper the embossing into the unbroken seam so the strip meets the pouch.
   z+=uSide*(.022+sin(u*207.35)*.0048*edge*(1.-smoothstep(.05,.117,v)));
   y+=sin(u*25.)*.007*released;
   // Detachment is only after the right edge releases; carry the curled foil rightward.
   float a=-uExit*.28,bx=x-1.06,by=y-base;
   x=1.06+bx*cos(a)-by*sin(a)+uExit*(3.7+uExit*2.6);
   y=base+bx*sin(a)+by*cos(a)+uExit*.48;
   z+=uExit*.30;
 }else{y-=mouth*.055;z+=uSide*sin(u*207.35)*.005*smoothstep(.935,.987,v)*edge;}
 return vec3(x,y,z);
}
vec3 rot(vec3 p){float cx=cos(uRotate.x),sx=sin(uRotate.x),cy=cos(uRotate.y),sy=sin(uRotate.y),cz=cos(uRoll),sz=sin(uRoll);p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy);return vec3(p.x*cz-p.y*sz,p.x*sz+p.y*cz,p.z);}
void main(){vec2 uv=aUV;if(uKind<.5)uv.y=mix(.119,1.,uv.y);else if(uKind<1.5)uv.y*=.119;
 vec3 p=shape(uv);vec3 dx=shape(vec2(min(1.,uv.x+.002),uv.y))-shape(vec2(max(0.,uv.x-.002),uv.y));vec3 dy=shape(vec2(uv.x,min(1.,uv.y+.002)))-shape(vec2(uv.x,max(0.,uv.y-.002)));
 vec3 n=cross(dy,dx);n=length(n)>.0000001?normalize(n):vec3(0.,0.,1.);if(uSide<0.)n=-n;
 p=rot(p)+uMove;vNormal=rot(n);vPos=p;vUV=uv;vFold=abs(n.z);
 float w=1.-p.z/8.;vec2 px=p.xy*uScale+uOffset*w;gl_Position=vec4(px*2./uViewport,-p.z*.09,w);
}`;
const pkFrag=`
precision mediump float;
uniform sampler2D uMap;uniform float uKind,uSide,uTear,uExit,uTime,uHasMap,uFlash,uOpacity,uLight;
varying mediump vec2 vUV;varying mediump vec3 vNormal,vPos;varying mediump float vFold;
void main(){vec2 uv=uKind>3.5&&uKind<4.5?vec2(1.-vUV.x,vUV.y):vUV;vec4 tex=texture2D(uMap,uv);if(uKind<1.5&&tex.a<.19)discard;
 vec3 n=normalize(vNormal),eye=normalize(vec3(0.,0.,8.)-vPos);
 vec3 key=normalize(vec3(-3.,4.,5.)-vPos),rim=normalize(vec3(3.,1.,-3.)-vPos);
 float diffuse=max(dot(n,key),0.),spec=pow(max(dot(n,normalize(key+eye)),0.),28.),edge=pow(max(0.,1.-abs(dot(n,eye))),3.);
 vec3 color=tex.rgb;if(uKind<1.5&&uSide<0.)color=uKind>.5?mix(vec3(.57,.54,.46),tex.rgb,.42):mix(vec3(.04,.19,.75),tex.rgb,.28);
 if(uKind>2.5&&uKind<4.5&&uHasMap<.5)color=vec3(.04,.16,.85);
 if(uKind>4.5)color=vec3(.70,.65,.52);
 color=color*(.77+.25*diffuse)+vec3(1.,.91,.69)*spec*.115+vec3(.34,.69,1.)*edge*.24+max(0.,dot(n,rim))*.12;
 if(uKind<1.5){
  // Selective metallization in the gold artwork and glossy varnish on cobalt ink.
  float gold=smoothstep(.046,.235,tex.r-tex.b)*smoothstep(.46,.81,tex.r);
  float blue=smoothstep(.10,.55,tex.b-tex.r);
  float base=.33+.42*blue+.56*gold;
  vec3 ray=reflect(-eye,n);
  float tilt=ray.x*.47+ray.y*.18+(vUV.x-.5)*.47+.095*sin(uTime*.79);
  float stripe=abs(tilt-.19);
  float soft=exp(-stripe*stripe*72.);
  float pin=exp(-stripe*stripe*780.);
  float kicker=exp(-pow(abs(tilt+.39),2.)*155.);
  float skirt=smoothstep(.32,.48,abs(vUV.x-.5));
  vec3 metal=mix(vec3(.57,.91,1.),vec3(1.,.88,.54),gold);
  color+=metal*base*(.12*soft+.09*pin+.145*kicker+.13*skirt*edge);
  color+=gold*vec3(.13,.077,.022)*((.5+.5*sin(tilt*16.))-.5);
 }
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
 gl_FragColor=vec4(clamp(color,0.,1.)*uOpacity,uOpacity);
}`;
// Keep translucent illumination out of the WebGL framebuffer. Safari/iOS GPU
// compositors can misrender the old transparent shader quad as a solid yellow patch.
// This independent, premultiplied Canvas2D layer follows the actual projected opening.
export function packLightProjection(light,pose,scale,offset,width,height){
 const [pitch,yaw]=pose.rot||[0,0],[mx,my,mz]=pose.move||[0,0,0],roll=pose.roll||0;
 const cx=Math.cos(pitch),sx=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll);
 const project=x=>{const y=1.218,z=.12,yy=y*cx-z*sx,zz=y*sx+z*cx,xx=x*cy+zz*sy,depth=-x*sy+zz*cy+mz,w=1-depth/8;
  return [width/2+offset[0]+(xx*cr-yy*sr+mx)*scale/w,height/2-offset[1]-(xx*sr+yy*cr+my)*scale/w]};
 const a=project(light.center-light.width/2),b=project(light.center+light.width/2);
 return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,span:Math.hypot(b[0]-a[0],b[1]-a[1]),angle:Math.atan2(b[1]-a[1],b[0]-a[0])};
}
// Original v20 optical field (same world-space coefficients and color stops).
// Rasterize explicit RGBA pixels onto 2D canvases instead of handing a transparent
// colored quad to a mobile WebGL compositor. The foreground flare remains separate.
const lightBellTable=Float32Array.from({length:1025},(_,i)=>Math.exp(-Math.pow(i*4.5/1024,2)));
function pkBell(v){const i=Math.abs(v)*1024/4.5;if(i>=1024)return 0;const j=i|0;return lightBellTable[j]+(lightBellTable[j+1]-lightBellTable[j])*(i-j)}
function pkSmooth(a,b,v){const t=pkClamp((v-a)/(b-a));return t*t*(3-2*t)}
// Reuse the output buffer; no allocations inside either pixel loop.
function writeSealPixel(data,index,light,span,x,y,viewportFade,radiance,pass){
 const half=span*.5;
 let alpha,tint,g,b;
 if(!pass){
  const rise=Math.max(0,y),upGate=pkSmooth(-.17,.035,y);
  const narrow=.047+half*.59+rise*.080,wide=.16+half*1.04+rise*.12;
  const vertical=pkBell(rise/(light.height*.65))*(1-pkSmooth(light.height*.73,light.height*1.26,rise));
  const core=pkBell((x-.04*span)/narrow)*vertical*upGate;
  const halo=pkBell((x-.015*span)/wide)*pkBell((y-.13)/(light.height*.74))*(1-pkSmooth(light.height*.68,light.height*1.28,rise))*pkSmooth(-.58,.07,y);
  const base=pkBell(x/(.10+half*1.05))*pkBell(y/(.17+.06*light.power));
  const energy=radiance*(1.53*core+.40*halo+.40*base);
  alpha=Math.min(.96,(1-Math.exp(-energy*1.72))*viewportFade);
  tint=pkClamp(core*.82+base*.25);g=.79+.18*tint;b=.025+.455*tint;
 }else{
  const beyond=Math.max(Math.abs(x)-half,0),edge=pkBell(beyond/(.045+span*.025));
  const seam=edge*pkBell(y/.020),contact=edge*pkBell(y/(.065+span*.026))*.55;
  const tipX=x-half,focus=pkBell(tipX/(.080+span*.035))*pkBell(y/.080);
  const streak=pkBell(tipX/(.22+span*.37))*pkBell(y/.025);
  const bloom=pkBell(tipX/(.21+span*.12))*pkBell(y/(.17+span*.055));
  const energy=radiance*(1.28*seam+.49*contact+1.25*focus+.47*streak+.29*bloom);
  alpha=Math.min(.98,(1-Math.exp(-energy*1.65))*viewportFade);
  tint=pkClamp(.80*seam+.67*focus+.22*streak);g=.82+.18*tint;b=.10+.68*tint;
 }
 // Canvas2D premultiplies ImageData itself. Zero-alpha pixels have zero RGB.
 if(alpha<.002||!Number.isFinite(alpha)){data[index]=data[index+1]=data[index+2]=data[index+3]=0;return}
 data[index]=255;data[index+1]=g*255;data[index+2]=b*255;data[index+3]=alpha*255;
}
// For regression tests: sample the same response that is rasterized during the tear.
export function packLightSample(light,span,x,y,fade=1,pass=0,time=0){
 const rgba=new Uint8ClampedArray(4);
 writeSealPixel(rgba,0,light,span,x,y,pkClamp(fade),light.power*(.965+.035*Math.sin(time*5.7)),pass);
 return Array.from(rgba);
}
// Work in the same projected plane as the seam. Emit along new travel only.
// A fixed-capacity pool is shared by the 2D fallback and the WebGL overlay.
export function foilDust(){
 const pool=Array.from({length:68},()=>({ttl:0}))
 let head=0,last=0,prior=0,burst=false
 const seed=(n)=>((n*997+31)%617)/617
 function add(x,launch){
  const k=head++%pool.length,part=pool[k],speed=seed(k*41),j=seed(k*7)
  part.x=x;part.y=0
  part.vx=(seed(k*23)-.49)*(launch?2.5:1.45)-(launch?0:.32)
  part.vy=(.55+2.75*speed)*(launch?1.46:1)
  part.size=.006+j*.012;part.glint=k%6===0
  part.duration=part.ttl=(.27+j*.35)*(launch?1.2:1)
 }
 function reset(){for(const p of pool)p.ttl=0;prior=last=0;burst=false}
 function draw(ctx,span,power,t,depart=0){
  const dt=Math.min(.05,Math.max(0,t-last))
  last=t
  if(!power||span<=0){reset();return}
  if(span>prior&&!burst){
   const count=Math.min(32,Math.floor((span-prior)*24))
   for(let j=0;j<count;j++)add(prior+(span-prior)*(j+1)/count,false)
   if(count)prior=span
  }else prior=Math.min(prior,span)
  if(!burst&&depart>0){
   for(let i=0;i<35;i++)add(seed(i*3)*span,true)
   burst=true
  }
  ctx.save()
  ctx.translate(-span*.5,0)
  for(const p of pool){
   if(p.ttl<=0)continue
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=5.8*dt;p.vx*=1-.65*dt;p.ttl-=dt
   const life=pkClamp(p.ttl/p.duration),r=p.size*(.6+.4*life)
   if(p.y<-.09||!life)continue
   ctx.globalAlpha=pkClamp(Math.min(1,life*2.4)*(.48+.52*power)*(1-pkSmooth(.61,1,depart)))
   ctx.fillStyle=p.glint?'#ffffec':life>.6?'#fff7ae':'#ffce62'
   ctx.beginPath()
   if(p.glint){
    const u=r*3.2
    for(let i=0;i<8;i++){
     const a=Math.PI*i/4+(1-life)*.7,d=i%2?r*.57:u
     ctx.lineTo(p.x+Math.cos(a)*d,-p.y+Math.sin(a)*d)
    }
   }else ctx.arc(p.x,-p.y,r,0,Math.PI*2)
   ctx.fill()
  }
  ctx.restore()
 }
 return {draw,reset}
}

function createSealLightLayer(front=false){
 const dust=front&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?foilDust():null
 const canvas=document.createElement('canvas'),tile=document.createElement('canvas');
 canvas.className='pack-light-canvas'+(front?' pack-light-front':'');canvas.setAttribute('aria-hidden','true');
 const ctx=canvas.getContext('2d'),tc=tile.getContext('2d');let frame=null,dirty=false;
 function clear(){if(dirty){ctx?.clearRect(0,0,canvas.width,canvas.height);dirty=false}}
 function resize(w,h){
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;dirty=false}
 }
 function paint(light,pose,scale,offset,w,h){
  if(!ctx||!tc||light?.power<.001||!light||!Number.isFinite(scale)||scale<=0){dust?.reset();return}
  const p=packLightProjection(light,pose,scale,offset,w,h),span=Math.max(.002,p.span/scale);
  const radiance=light.power*(.965+.035*Math.sin((pose.time||0)*5.7));
  const cs=Math.cos(p.angle),sn=Math.sin(p.angle);
  // Bounds match the old optical quad; narrow seam uses more vertical samples.
  // Rasterize only the portion visible inside the stage and keep the sampling
  // density independent of DPR, so the broad falloff stays cheap on mobile.
  const extent=(light.width+light.spread*5.4+1.65)*.5;
  const top=front ? .70 : light.height*1.48+.38,bottom=front ? .70 : .74;
  const corners=[[0,0],[w,0],[0,h],[w,h]].map(([sx,sy])=>{const dx=(sx-p.x)/scale,dy=(sy-p.y)/scale;return {x:dx*cs+dy*sn,y:dx*sn-dy*cs}});
  const xmin=Math.max(-extent,Math.min(...corners.map(c=>c.x))),xmax=Math.min(extent,Math.max(...corners.map(c=>c.x)));
  const ymin=Math.max(-bottom,Math.min(...corners.map(c=>c.y))),ymax=Math.min(top,Math.max(...corners.map(c=>c.y)));
  if(xmax<=xmin||ymax<=ymin)return;
  const dx=xmax-xmin,dy=ymax-ymin;
  const tw=Math.max(16,Math.min(160,Math.ceil(dx*(front?30:24)/8)*8)),th=Math.max(16,Math.min(front?144:108,Math.ceil(dy*(front?96:27)/8)*8));
  if(!frame||frame.width!==tw||frame.height!==th){tile.width=tw;tile.height=th;frame=tc.createImageData(tw,th)}
  const data=frame.data,stepX=dx/tw,stepY=dy/th;
  for(let j=0;j<th;j++){
   const y=ymax-(j+.5)*stepY;
   for(let i=0;i<tw;i++){
    const x=xmin+(i+.5)*stepX,px=p.x+(x*cs+y*sn)*scale,py=p.y+(x*sn-y*cs)*scale;
    const fade=pkSmooth(0,.66,py/scale)*pkSmooth(0,.47,Math.min(px,w-px)/scale);
    writeSealPixel(data,(j*tw+i)*4,light,span,x,y,fade,radiance,front?1:0);
   }
  }
  tc.putImageData(frame,0,0);
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
  ctx.drawImage(tile,xmin*scale,-ymax*scale,dx*scale,dy*scale);
  if(dust){
   ctx.scale(scale,scale)
   dust.draw(ctx,span,light.power,pose.time||0,pose.depart)
  }
  ctx.restore();dirty=true;
 }
 return {canvas,clear,resize,paint,reset:()=>dust?.reset(),dispose:()=>canvas.remove()};
}
const pkPointV=`precision mediump float;attribute vec3 aPos;attribute vec4 aData;uniform vec2 uViewport,uOffset;uniform float uScale;varying vec4 vData;void main(){float w=1.-aPos.z/8.;gl_Position=vec4((aPos.xy*uScale+uOffset*w)*2./uViewport,-aPos.z*.09,w);gl_PointSize=aData.x*uScale/w;vData=aData;}`;
const pkPointF=`precision mediump float;varying vec4 vData;void main(){vec2 raw=gl_PointCoord*2.-1.;vec2 q=raw;q.x*=vData.z;float radius=length(q);float g=exp(-radius*radius*5.8)*(1.-smoothstep(.45,1.,radius))*(1.-smoothstep(.54,1.,abs(raw.x)))*(1.-smoothstep(.73,1.,abs(raw.y)));vec3 c=mix(vec3(.99,.72,.37),vec3(.28,.80,.68),vData.w);c=mix(c,vec3(1.,.92,.75),pow(g,4.)*.25);float a=clamp(g*vData.y,0.,1.);gl_FragColor=vec4(c*a,a);}`;
function pkProgram(gl,vs,fs){const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};const v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs),p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
function pkGrid(gl,n,m){const v=[],idx=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)v.push(i/n,j/m);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);return {vb,ib,n:idx.length}}
function pkTexture(gl,src){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([42,108,85,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const result={t,upload:null,ready:!src};const upload=im=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);result.ready=true};result.upload=upload;if(src){const im=new Image();im.onload=()=>{if(!gl.isContextLost()&&gl.isTexture(t))upload(im)};im.src=src}return result}
// The same title survives the WebGL-to-DOM handoff; never stretch a long line to fit.
function pkTitleLines(c,value,width,maxLines){
 const lines=[];let line='';
 for(const ch of Array.from(String(value||'食谱').trim())){
  if(line&&c.measureText(line+ch).width>width){
   const space=line.lastIndexOf(' ');
   if(space>0&&/[A-Za-z0-9]$/.test(line)&&/[A-Za-z0-9]/.test(ch)){lines.push(line.slice(0,space).trim());line=line.slice(space+1)+ch}
   else{lines.push(line.trim());line=ch.trimStart()}
  }else line+=ch;
 }
 if(line.trim())lines.push(line.trim());
 if(lines.length>maxLines){lines.length=maxLines;let last=lines[maxLines-1];while(last&&c.measureText(last+'…').width>width)last=Array.from(last).slice(0,-1).join('');lines[maxLines-1]=last+'…'}
 return lines;
}

function pkCreate(canvas,source){let gl;try{gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,depth:true})}catch{return null}if(!gl)return null;
 try{const mesh=pkProgram(gl,pkVtx,pkFrag),points=pkProgram(gl,pkPointV,pkPointF),grid=pkGrid(gl,48,32),foil=pkGrid(gl,96,52),crimp=pkGrid(gl,132,8),edge=pkGrid(gl,64,1),pb=gl.createBuffer(),packet=pkTexture(gl,source),back=pkTexture(gl,canvas.dataset.cardBack),blank=pkTexture(gl);let scale=1,w=1,h=1,offset=[0,0],alive=true;const lightBack=createSealLightLayer(),lightFront=createSealLightLayer(true),lightLayers=[lightBack,lightFront];
 const locations=new Map(),uni=(p,n)=>{let x=locations.get(p);if(!x){x=new Map();locations.set(p,x)}if(!x.has(n))x.set(n,gl.getUniformLocation(p,n));return x.get(n)},attr=(p,n)=>gl.getAttribLocation(p,n),u1=(p,n,v)=>gl.uniform1f(uni(p,n),v),u2=(p,n,v)=>gl.uniform2f(uni(p,n),...v),u3=(p,n,v)=>gl.uniform3f(uni(p,n),...v);
 function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1420000/Math.max(1,r.width*r.height))),nw=Math.max(1,Math.round(r.width*d)),nh=Math.max(1,Math.round(r.height*d));if(canvas.width!==nw||canvas.height!==nh){canvas.width=nw;canvas.height=nh}for(const layer of lightLayers){layer.resize(nw,nh);layer.canvas.classList.toggle('pack-light-deal',canvas.classList.contains('pack-card-webgl'))}if(canvas.parentNode){if(lightBack.canvas.parentNode!==canvas.parentNode)canvas.parentNode.insertBefore(lightBack.canvas,canvas);if(lightFront.canvas.parentNode!==canvas.parentNode)canvas.parentNode.insertBefore(lightFront.canvas,canvas.nextSibling)}w=nw;h=nh;gl.viewport(0,0,w,h);return {r,d,w,h}}
 function view(s,off){scale=s;offset=off}
 function begin(s,off){view(s,off);for(const layer of lightLayers)layer.clear();gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);}
 function draw(kind,side,tex,o,geometry=grid){if(o.opacity===0)return;gl.useProgram(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.vb);const a=attr(mesh,'aUV');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.ib);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex.t);gl.uniform1i(uni(mesh,'uMap'),0);u2(mesh,'uViewport',[w,h]);u2(mesh,'uOffset',offset);u2(mesh,'uRotate',o.rot||[0,0]);u3(mesh,'uMove',o.move||[0,0,0]);for(const [k,v] of Object.entries({uScale:scale,uRoll:o.roll||0,uTear:o.tear||0,uExit:o.exit||0,uSide:side,uKind:kind,uTime:o.time||0,uCardAspect:5/7,uCardThickness:PACK_CARD_THICKNESS,uHasMap:1,uFlash:o.flash||0,uLight:o.light?.power||0,uOpacity:o.opacity??1}))u1(mesh,k,v);gl.drawElements(gl.TRIANGLES,geometry.n,gl.UNSIGNED_SHORT,0)}
 function sealLight(o,pass=0){lightLayers[pass]?.paint(o.light,o,scale,offset,w,h)}
 function pouch(o){
  const fading=o.opacity<1;if(fading){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}
  draw(0,-1,packet,o,foil);draw(0,1,packet,o,foil);draw(2,1,blank,o);if((o.exit||0)<.94){draw(1,-1,packet,o,crimp);draw(1,1,packet,o,crimp)}
  if(fading)gl.disable(gl.BLEND);
 }
 function card(o){draw(4,-1,back,o);draw(5,1,blank,o,edge)}
 function lights(data){if(!data.length)return;gl.useProgram(points);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);const a=attr(points,'aPos'),b=attr(points,'aData');gl.enableVertexAttribArray(a);gl.enableVertexAttribArray(b);gl.vertexAttribPointer(a,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(b,4,gl.FLOAT,false,28,12);u2(points,'uViewport',[w,h]);u2(points,'uOffset',offset);u1(points,'uScale',scale);gl.drawArrays(gl.POINTS,0,data.length/7);gl.disableVertexAttribArray(b);gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST)}
 function dispose(){if(!alive)return;alive=false;for(const t of [packet,back,blank])gl.deleteTexture(t.t);for(const b of [grid.vb,grid.ib,foil.vb,foil.ib,crimp.vb,crimp.ib,edge.vb,edge.ib,pb])gl.deleteBuffer(b);gl.deleteProgram(mesh);gl.deleteProgram(points);for(const layer of lightLayers)layer.dispose();}
 canvas.dataset.renderer='webgl';return {resize,view,begin,pouch,card,lights,sealLight,dispose,gl,packet,back};
 }catch(e){console.warn('Pack 3D unavailable; using accessible 2D fallback.',e.message);return null}}
// Split atmospheric illumination (behind the pouch/card) from small foreground seam sparks.
// Champagne highlights and a cool blue reflected haze; no opaque white cone or screen-wide flare.
function pkSealFX(p,t,flash=0,mouthY=0,time=0,visibility=1){
 const ambient=[],spark=[],add=(list,x,y,z,size,a,stretch,hue=0)=>{if(a>.005)list.push(x,y+mouthY,z,size,a,stretch,hue)};
 const open=pkClamp(p),lip=1.22;
 // No fog sprites or layered rays; the separate optical canvas provides the light.
 // Sparse floating gold dust follows the opening and a short scatter marks the release.
 if(open>0){
  for(let i=0;i<16;i++){
   const u=((i*37+9)%101)/101;if(u>open)continue;
   const age=(time*(.34+(i%4)*.045)+((i*53)%103)/103)%1;
   const x=-1.04+2.08*u+Math.sin(i*2.4+age*2.2)*(.04+age*.10)*open;
   const y=lip+.035+age*(.28+.73*open),z=-.14+Math.sin(i*2.1+age*3.)*.18;
   add(ambient,x,y,z,.013+(i%4)*.009,Math.sin(Math.PI*age)*open*visibility*(.07+(i%4)*.05),i%4===0?1.3:1);
  }
 }
 if(flash>0&&t>0){
  const e=pkClamp(t);
  for(let i=0;i<35;i++){const a=i*2.39996,q=((i*61)%97)/97,spread=.16+((i*37)%91)/78,z=(q-.5)*e*1.2,xx=Math.cos(a)*spread*e,yy=lip+(.13+Math.abs(Math.sin(a))*1.13)*e;
   add(z<0?ambient:spark,xx,yy,z,.015+(i%4)*.010,flash*(.19+(i%4)*.075),i%7===0?1.4:1);
  }
 }
 return {ambient,spark};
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
// A 2D canvas can still project the curled foil and both optical layers when
// WebGL creation is unavailable. Repaint only during gestures and release.
function mountFoilCanvas(root,unit,img){
 const stage=root.querySelector('.pack-sealed')
 if(!stage||!img||!document.createElement)return null
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 if(!ctx)return null
 const back=createSealLightLayer(),front=createSealLightLayer(true)
 canvas.className='aq-curl';canvas.setAttribute('aria-hidden','true')
 stage.append(back.canvas,canvas,front.canvas)
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
 let last=0,opening=false,trail=0,stamp=0
 function draw(progress,depart=0){
  last=progress
  if(!unit.isConnected)return
  if(!progress&&!depart){
    back.clear();front.clear();front.reset();ctx.clearRect(0,0,canvas.width,canvas.height)
    unit.classList.remove('aq-cut');return
  }
  const r=stage.getBoundingClientRect(),b=unit.getBoundingClientRect(),d=Math.min(1.6,devicePixelRatio||1)
  const w=Math.ceil(r.width*d),h=Math.ceil(r.height*d),width=b.width*d,height=b.height*d
  if(!w||!h||!width)return
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;back.resize(w,h);front.resize(w,h)}
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h)
  const x0=(b.left-r.left)*d,y0=(b.top-r.top)*d+PK_SEAL*height,s=width/PK_W
  const pose={rot:[0,0],move:[0,0,-.12],time:reduced?0:performance.now()/1000,depart},light=packSealLight(progress,1-pkEase((depart-.58)/.42))
  const offset=[x0+(width-w)/2,h/2-y0-1.218*s]
  for(const layer of [back,front]){layer.clear();layer.paint(light,pose,s,offset,w,h)}
  if(!img.naturalWidth)return
  unit.classList.add('aq-cut')
  const ih=img.naturalHeight*PK_SEAL,iw=img.naturalWidth,n=134
  const project=u=>{
    const {x,y,z,angle}=packSealPose(u,progress)
    const depth=1/(1-z/8),move=pkEase(depart)
    return [x0+(.5*width+x*s*depth)+move*.84*width, y0-(y*depth+.36*move)*s, angle]
  }
  // Draw from the fixed end to the tip. Each cross-section has its own depth
  // and tangent, so the silver underside becomes visible as the paper folds.
  ctx.save()
  ctx.globalAlpha=1-pkEase((depart-.4)/.56)
  let a=project(progress)
  for(let j=n-1;j>=0;j--){
   const u=j/n*progress,bp=project(u)
   const dx=a[0]-bp[0],dy=a[1]-bp[1],len=Math.hypot(dx,dy)
   if(len>.001){
    const nx=dx/len,ny=dy/len,angle=bp[2],bend=Math.sin(angle)
    ctx.setTransform(nx,ny,-ny,nx,bp[0],bp[1])
    const ht=height*PK_SEAL*(1-.25*bend)
    ctx.drawImage(img,u*iw,0,iw*progress/n,ih,-.6,-ht,len+1.2,ht+.7)
    if(bend>.03){ctx.fillStyle='rgba(108,68,12,'+(.21*bend*bend)+')';ctx.fillRect(-.4,-ht,len+.7,ht)}
    if(angle>1.5){ctx.fillStyle='rgba(255,239,184,'+(.27*(angle-1.5))+')';ctx.fillRect(-.4,-ht,len+.8,ht)}
   }
   a=bp
  }
  ctx.restore()
 }
 img.addEventListener('load',()=>{if(last&&!opening)draw(last)},{once:true})
 return {
  orient(){},setTearing(){},progress(value){
   if(opening)return
   draw(value)
   if(!value||reduced)return
   stamp=performance.now()
   const tick=now=>{
    trail=0
    if(!last||opening||!unit.isConnected)return
    if(now-stamp>22)draw(last)
    if(now-stamp<760)trail=requestAnimationFrame(tick)
   }
   if(!trail)trail=requestAnimationFrame(tick)
  },
  open(done){
   if(reduced){done();return}
   opening=true;const start=performance.now()
   const frame=now=>{
    if(!unit.isConnected)return
    const t=pkClamp((now-start)/265)
    draw(1,t)
    if(t<1)requestAnimationFrame(frame);else done()
   }
   requestAnimationFrame(frame)
  }
 }
}

export function mountPackScene(root,unit){
 const canvas=root.querySelector('.pack-sealed-webgl'),img=unit.querySelector('.pack-packet-body');if(!canvas?.getContext||!img)return null;
 const engine=pkCreate(canvas,img.src);if(!engine){unit.classList.add('is-2d');return mountFoilCanvas(root,unit,img)}const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let prog=0,rendered=0,start=performance.now(),opened=0,openFrom=0,raf=0,callback=null,stopped=false,first=true,transferred=false,lastFrame=start,tilt=[0,0],targetTilt=[0,0],held=false,tearing=false,lift=0,lastGuide={};
 const finish=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);engine.dispose()};
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(transferred)return;unit.classList.remove('has-webgl');unit.classList.add('is-2d');canvas.hidden=true;finish();if(callback)callback()},{once:true});
 function frame(now){
  if(!canvas.isConnected){finish();return}
  if(!opened&&!held&&!tearing&&!prog&&Math.abs(tilt[0])+Math.abs(tilt[1])<.001&&!first&&now-lastFrame<(reduced?210:30)){raf=requestAnimationFrame(frame);return}
  const {r,d}=engine.resize(),box=unit.getBoundingClientRect(),t=(now-start)/1000,e=opened?pkClamp((now-opened)/462):0;
  rendered=reduced?prog:rendered+(prog-rendered)*(1-Math.exp(-Math.max(0,now-lastFrame)/31));if(Math.abs(rendered-prog)<.0005)rendered=prog;
  const dt=Math.min(.06,Math.max(0,(now-lastFrame)/1000));lastFrame=now;const blend=reduced?1:1-Math.exp(-dt*17);
  tilt=tilt.map((v,i)=>v+(targetTilt[i]-v)*blend);const liftTarget=reduced||held||tearing||opened?0:packIdleLift(t);lift+=(liftTarget-lift)*(reduced?1:1-Math.exp(-dt*9));
  const center={x:box.left+box.width/2,y:box.top+box.height/2},position=[(center.x-r.left-r.width/2)*d,(r.top+r.height/2-center.y)*d],s=box.height/PK_H*(1+.05*Math.sin(e*Math.PI));
  const flash=opened?Math.sin(Math.PI*pkClamp(e*1.06))*.64:rendered*.16;
  const o={depart:e,tear:opened?openFrom+(1-openFrom)*pkEase(e/.20):rendered,exit:pkEase((e-.20)/.71),...packPouchAttitude(e),move:[0,lift-pkEase(Math.max(0,(e-.50)/.5))*.40,.02+Math.sin(e*Math.PI)*.13],time:reduced?0:t,flash,opacity:1};
  o.rot=[o.rot[0]+tilt[0],o.rot[1]+tilt[1]];
  if(!opened){const g=packGuideBounds(box.width,box.height,o);for(const [key,value] of Object.entries(g)){const v=value.toFixed(1)+(key==='tilt'?'deg':'px');if(lastGuide[key]!==v){lastGuide[key]=v;unit.style.setProperty('--guide-'+key,v)}}}
  canvas.dataset.posePitch=o.rot[0].toFixed(3);canvas.dataset.poseYaw=o.rot[1].toFixed(3);canvas.dataset.poseLift=lift.toFixed(4);
  o.lightVisibility=packFlashVisibility(e);o.light=packSealLight(o.tear,o.lightVisibility);
  engine.begin(s*d,position);engine.sealLight(o);const lighting=pkSealFX(o.tear,e,flash,o.move[1],reduced?0:t,o.lightVisibility);engine.lights(lighting.ambient);engine.pouch(o);engine.sealLight(o,1);engine.lights(lighting.spark);
  canvas.dataset.lightPower=o.light.power.toFixed(3);canvas.dataset.lightWidth=o.light.width.toFixed(3);
  if(first&&engine.packet.ready){first=false;unit.classList.add('has-webgl');canvas.classList.add('is-ready')}
  canvas.dataset.tear=rendered.toFixed(3);
  // Start the card while the real pouch still exists; the receiving scene continues its motion.
  if(opened&&e>=.58){
   if(!engine.packet.ready||!engine.back.ready){finish();callback?.();return}
   stopped=true;transferred=true;cancelAnimationFrame(raf);
   const handoff={canvas,engine,pose:o,progress:e,origin:{...center,width:s*PK_W,scale:s,mouthY:center.y-(1.22+o.move[1])*s},claimed:false,dispose:()=>engine.dispose()};
   try{callback?.(handoff)}finally{if(!handoff.claimed)handoff.dispose()}
   return;
  }
  raf=requestAnimationFrame(frame)
 }
 raf=requestAnimationFrame(frame);
 return {progress(p){prog=p},orient(pitch,yaw,pressed){if(tearing||opened)return;targetTilt=[pitch,yaw];held=pressed},setTearing(value){tearing=value;if(value){targetTilt=[0,0];held=false}},open(next){if(reduced){finish();next();return}tearing=true;targetTilt=[0,0];held=false;callback=next;openFrom=rendered;prog=1;opened=performance.now()},dispose:finish};
}
// Keep the original context alive until the back of the card meets its DOM counterpart.
export function mountCardScene(root,stage,cards,handoff){
 if(!handoff?.canvas||!handoff.engine||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   handoff?.dispose?.();return null
 }
 const {canvas,engine,origin}=handoff
 stage.querySelector('.pack-card-webgl')?.remove()
 canvas.className='pack-card-webgl pack-shared-webgl is-ready'
 stage.append(canvas);handoff.claimed=true
 let raf=0,stopped=false,done=null
 const stop=()=>{if(stopped)return;stopped=true;cancelAnimationFrame(raf);engine.dispose();canvas.remove()}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();const callback=done;done=null;stop();callback?.()},{once:true})
 return {shared:true,dispose:stop,deal(i,arrive){
   done=arrive
   const start=performance.now(),card=cards[i]
   const tick=now=>{
    if(stopped)return
    if(!canvas.isConnected){stop();return}
    const {r,d}=engine.resize(),c=card.getBoundingClientRect(),t=pkClamp((now-start)/515)
    const off=(x,y)=>[(x-r.left-r.width/2)*d,(r.top+r.height/2-y)*d]
    const target={x:c.left+c.width/2,y:c.top+c.height/2,width:c.width},flight=packFirstFlight(t,origin,target),drop=flight.drop
    const pouchScale=origin.scale*(1-.16*drop)*d,pouchOffset=off(origin.x,origin.y+drop*origin.scale*1.86)
    const o={...handoff.pose,depart:pkMix(handoff.progress,1,pkClamp(t/.54)),exit:pkMix(handoff.pose.exit,1,pkEase(t/.36)),roll:handoff.pose.roll+drop*.12,flash:handoff.pose.flash*(1-pkEase(t/.62)),move:[handoff.pose.move[0],handoff.pose.move[1],handoff.pose.move[2]-.95*pkEase((t-.32)/.32)],opacity:flight.fade,time:handoff.pose.time+t*.515}
    o.lightVisibility=(handoff.pose.lightVisibility??1)*(1-pkEase(t/.54))
    const lighting=pkSealFX(1,pkMix(handoff.progress,1,t),o.flash,o.move[1],o.time,o.lightVisibility)
    o.light=packSealLight(o.tear,o.lightVisibility)
    engine.begin(pouchScale,pouchOffset);engine.sealLight(o);engine.lights(lighting.ambient)
    engine.view(flight.width*d/PK_W,off(flight.x,flight.y))
    const float=Math.sin(t*Math.PI)
    engine.card({rot:[-.12*float,Math.PI-.2*float],roll:-.105*float,move:[0,0,flight.z],time:t,opacity:1})
    engine.view(pouchScale,pouchOffset);engine.pouch(o);engine.sealLight(o,1)
    if(t<.58)engine.lights(lighting.spark.map((v,j)=>j%7===4?v*(1-pkEase(t/.58)):v))
    if(t<1)raf=requestAnimationFrame(tick)
    else{done=null;stop();arrive()}
   }
   tick(start)
 }}
}
