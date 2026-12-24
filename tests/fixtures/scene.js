// Draws a dartboard, darts and their shadows as a phone on a stand would see them, so detection can be tested
// at known angles, lighting and dart positions. Units are mm; the board is the plane z=0, the players are at +z.
'use strict';
const SEG=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
function rng(seed){let a=seed>>>0;const f=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
  f.range=(lo,hi)=>lo+(hi-lo)*f();f.pick=a=>a[Math.floor(f()*a.length)];f.gauss=()=>Math.sqrt(-2*Math.log(1-f()))*Math.cos(2*Math.PI*f());return f}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},
  at=(p,d,t)=>[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t];
// yaw: phone to the right (+) or left (-) of the board; pitch: above (+) or below (-); roll: phone tilted on its stand.
// fill: how much of the shorter picture side the board (double ring) takes up. off: board centre away from the picture centre.
function camera({w=480,h=270,yaw=0,pitch=0,roll=0,dist=900,fill=.75,off=[0,0]}){const r=Math.PI/180,cy=Math.cos(yaw*r),sy=Math.sin(yaw*r),cp=Math.cos(pitch*r),sp=Math.sin(pitch*r);
  const pos=[dist*sy*cp,dist*sp,dist*cy*cp],fwd=unit(pos.map(v=>-v));let right=unit(cross(fwd,[0,1,0])),up=cross(right,fwd);
  const cr=Math.cos(roll*r),sr=Math.sin(roll*r);[right,up]=[at(right.map(v=>v*cr),up,sr),at(up.map(v=>v*cr),right,-sr)];
  const f=fill*Math.min(w,h)/2*dist/170,ox=w/2+off[0]*w,oy=h/2+off[1]*h;
  return{w,h,pos,project(p){const d=sub(p,pos),z=dot(d,fwd);return[ox+f*dot(d,right)/z,oy-f*dot(d,up)/z,f/z]},
    ray(x,y){const a=(x-ox)/f,b=(oy-y)/f;return[0,1,2].map(i=>fwd[i]+right[i]*a+up[i]*b)}}}
const C={black:[34,32,31],cream:[214,199,164],red:[186,34,44],green:[18,120,66],wire:[172,174,178],ring:[24,24,25],num:[205,205,205]};
function boardColour(x,y,wall){const r=Math.hypot(x,y);
  if(r>226)return wall;
  if(r>172){if(r>186&&r<210){let a=Math.atan2(x,y)*180/Math.PI;a=((a%18)+18)%18;const d=Math.min(a,18-a);if(d<4.2&&((Math.floor(r/5)+Math.floor(d))%3))return C.num}return C.ring}
  for(const q of[6.35,15.9,99,107,162,170])if(Math.abs(r-q)<.7)return C.wire;
  if(r<6.35)return C.red;if(r<15.9)return C.green;
  const a=(Math.atan2(x,y)*180/Math.PI+369)%360,i=Math.floor(a/18)%20,e=a%18,ev=i%2===0;
  if(Math.min(e,18-e)*Math.PI/180*r<.7)return C.wire;
  if((r>99&&r<107)||r>162)return ev?C.red:C.green;return ev?C.black:C.cream}
// light: gain (exposure), tint [r,g,b], slope [x,y] brightness change across the picture, shadows [{dir:[dx,dy],k}] (mm of offset per mm off the board, darkness)
function emptyBoard(cam,{wall=[120,112,104],gain=1,tint=[1,1,1],slope=[0,0]}={}){const{w,h}=cam,img=new Float32Array(w*h*3),S=2;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let c=[0,0,0];
    for(let j=0;j<S;j++)for(let i=0;i<S;i++){const d=cam.ray(x+(i+.5)/S,y+(j+.5)/S),t=-cam.pos[2]/d[2],p=t>0?at(cam.pos,d,t):[999,999];const q=boardColour(p[0],p[1],wall);c[0]+=q[0];c[1]+=q[1];c[2]+=q[2]}
    const l=gain*(1+slope[0]*(x/w-.5)+slope[1]*(y/h-.5))/(S*S),o=(y*w+x)*3;for(let k=0;k<3;k++)img[o+k]=c[k]*l*tint[k]}
  return img}
// a dart: tip position on the board, and which way its tail leans (degrees up and to the right)
function dartAxis(d){const r=Math.PI/180;return unit([Math.tan((d.lean||0)*r),Math.tan((d.droop||0)*r),1])}
// shape: point (steel point length), barrel, stem (lengths), thick (barrel radius), fl (flight length), fw (flight half width), taper (0 = square corners, 1 = kite)
const SHAPE={point:28,barrel:52,stem:42,thick:3.3,fl:40,fw:19,taper:.3};
const parts=d=>{const s={...SHAPE,...d.shape},b=s.point+s.barrel;return[[0,s.point,1.1,[150,150,155]],[s.point,b,s.thick,null],[b,b+s.stem,2.3,[60,60,64]]]};
// a random but realistic set of darts: 135 to 170 mm long, slim, kite or standard flights
function dartShape(R){return{point:R.range(24,34),barrel:R.range(42,56),stem:R.range(28,50),thick:R.range(2.9,3.9),fl:R.range(34,44),fw:R.range(13,21),taper:R.range(.15,.6)}}
// fills a convex polygon with soft edges: calls put(pixel index, coverage)
function poly(w,h,P,put){let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of P){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}
  let A=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];A+=a[0]*b[1]-a[1]*b[0]}if(Math.abs(A)<1e-6)return;const s=Math.sign(A);
  for(let y=Math.max(0,Math.floor(y0-1));y<=Math.min(h-1,Math.ceil(y1+1));y++)for(let x=Math.max(0,Math.floor(x0-1));x<=Math.min(w-1,Math.ceil(x1+1));x++){let c=1;
    for(let i=0;i<P.length&&c>0;i++){const a=P[i],b=P[(i+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<1e-6)continue;c=Math.min(c,.5+s*(dx*(y+.5-a[1])-dy*(x+.5-a[0]))/l)}
    if(c>0)put(y*w+x,Math.min(1,c))}}
function bar(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,n=[-dy/l,dx/l],ra=Math.max(.35,a[3]*a[2]),rb=Math.max(.35,b[3]*b[2]);
  return[[a[0]+n[0]*ra,a[1]+n[1]*ra],[b[0]+n[0]*rb,b[1]+n[1]*rb],[b[0]-n[0]*rb,b[1]-n[1]*rb],[a[0]-n[0]*ra,a[1]-n[1]*ra]]}
function flights(d){const ax=dartAxis(d),u=unit(cross(ax,[Math.sin(d.spin||0),Math.cos(d.spin||0),0])),v=cross(ax,u),tip=[d.x,d.y,0],out=[],s={...SHAPE,...d.shape},end=s.point+s.barrel+s.stem+s.fl*.75,a=end-s.fl,m=a+s.fl*s.taper;
  for(const n of[u,v]){const e=(t,s)=>at(at(tip,ax,t),n,s);out.push([e(a,0),e(m,s.fw),e(end,s.fw),e(end,-s.fw),e(m,-s.fw)])}return out}
function addDart(img,cam,d,shadows=[]){const{w,h}=cam,ax=dartAxis(d),tip=[d.x,d.y,0];
  for(const s of shadows){const fall=p=>[p[0]+s.dir[0]*p[2],p[1]+s.dir[1]*p[2],0],cov=new Float32Array(w*h),put=(i,c)=>{if(c>cov[i])cov[i]=c};
    for(const[a,b,r]of parts(d)){const P=cam.project(fall(at(tip,ax,a))),Q=cam.project(fall(at(tip,ax,b)));poly(w,h,bar([...P,r],[...Q,r]),put)}
    for(const F of flights(d))poly(w,h,F.map(p=>cam.project(fall(p))),put);
    for(let i=0;i<w*h;i++)if(cov[i])for(let k=0;k<3;k++)img[i*3+k]*=1-s.k*cov[i]}
  const l=d.light??1,paint=c=>(i,a)=>{for(let k=0;k<3;k++)img[i*3+k]=img[i*3+k]*(1-a)+c[k]*l*a};
  for(const[a,b,r,c]of parts(d)){const P=cam.project(at(tip,ax,a)),Q=cam.project(at(tip,ax,b));poly(w,h,bar([...P,r],[...Q,r]),paint(c||d.barrel||[120,118,112]))}
  flights(d).forEach((F,i)=>poly(w,h,F.map(p=>cam.project(p)),paint((d.flight||[40,90,200]).map(v=>v*(i?.8:1)))));return img}
// turns a drawn picture into what the camera hands over: exposure wobble, sensor noise, 8-bit RGBA
function shoot(img,cam,R,{noise=3,gain=1}={}){const n=cam.w*cam.h,o=new Uint8ClampedArray(n*4);
  for(let i=0;i<n;i++){const g=noise*R.gauss()*.7;for(let k=0;k<3;k++)o[i*4+k]=img[i*3+k]*gain+g+noise*(R()-.5)*1.4;o[i*4+3]=255}return o}
const pointAt=(n,r,deg=0)=>{const a=(90-18*SEG.indexOf(n)+deg)*Math.PI/180;return[r*Math.cos(a),r*Math.sin(a)]};
const truePts=(cam,b=[[0,170],[170,0],[0,-170],[-170,0]])=>b.map(p=>{const q=cam.project([p[0],p[1],0]);return[q[0]/cam.w,q[1]/cam.h]});
module.exports={SEG,dartShape,rng,camera,emptyBoard,addDart,shoot,pointAt,truePts};
