// Makes a fake camera video of a dartboard with three darts landing, for the browser tests.
// Usage: node make-video.js <output folder>   (writes test.y4m and calib.json)
const fs=require('fs'),path=require('path');const html=fs.readFileSync(path.join(__dirname,'..','..','darts_scorer','index.html'),'utf8');const OUT=process.argv[2]||__dirname;
eval(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1].replace(/const |function /g,m=>m==='const '?'var ':'function '));
const W=640,Hh=480;
const P=[[330,70],[520,250],[310,430],[130,240]];
const Hb=homog(P,CAL_BOARD),Hi=homog(CAL_BOARD,P);
fs.writeFileSync(path.join(OUT,'calib.json'),JSON.stringify({pts:P.map(p=>[p[0]/W,p[1]/Hh])}));
const COL={b:[25,25,25],c:[235,225,195],r:[200,16,46],g:[11,122,62],o:[90,80,70]};
const base=new Uint8Array(W*Hh*3);
for(let y=0;y<Hh;y++)for(let x=0;x<W;x++){const b=hApply(Hb,[x,y]);const r=Math.hypot(b[0],b[1]);let c;
 if(r>225)c=COL.o;else if(r>170)c=COL.b;else{const s=scoreAt(b[0],b[1]);if(s.n===25)c=s.m===2?COL.r:COL.g;else{const i=SEG.indexOf(s.n),ev=i%2===0;c=s.m>1?(ev?COL.r:COL.g):(ev?COL.b:COL.c)}}
 base.set(c,(y*W+x)*3)}
const darts=[[ -5,105,'T20'],[60,-40,'S?'],[0,-166,'D3']]; // board mm positions
const expect=darts.map(d=>scoreAt(d[0],d[1]).label);
function drawDart(img,bx,by,dir){const t=hApply(Hi,[bx,by]);const ux=Math.cos(dir),uy=Math.sin(dir);
 for(let s=0;s<70;s++){const w=s<45?1.5:7;const cx=t[0]+ux*s,cy=t[1]+uy*s;
  for(let k=-w;k<=w;k+=0.5){const x=Math.round(cx-uy*k),y=Math.round(cy+ux*k);if(x<0||y<0||x>=W||y>=Hh)continue;img.set(s<45?[140,140,150]:[30,90,230],(y*W+x)*3)}}}
const frames=[];const fps=10,sec=12;
for(let f=0;f<fps*sec;f++){const t=f/fps;const img=Uint8Array.from(base);
 const n=t<2?0:t<4?1:t<6?2:t<9?3:0;
 for(let i=0;i<n;i++)drawDart(img,darts[i][0],darts[i][1],-0.9+0.25*i);
 if(t>=8.5&&t<9.2){for(let y=150;y<400;y++)for(let x=200;x<420;x++)img.set([200,150,120],(y*W+x)*3)} // hand
 for(let i=0;i<img.length;i++)img[i]=Math.max(0,Math.min(255,img[i]+((Math.random()*6)|0)-3));
 frames.push(img)}
const out=fs.openSync(path.join(OUT,'test.y4m'),'w');fs.writeSync(out,`YUV4MPEG2 W${W} H${Hh} F${fps}:1 Ip A1:1 C420jpeg\n`);
for(const img of frames){const Y=Buffer.alloc(W*Hh),U=Buffer.alloc(W*Hh/4),V=Buffer.alloc(W*Hh/4);
 for(let i=0;i<W*Hh;i++){const r=img[i*3],g=img[i*3+1],b=img[i*3+2];Y[i]=0.299*r+0.587*g+0.114*b}
 for(let y=0;y<Hh/2;y++)for(let x=0;x<W/2;x++){const i=(2*y*W+2*x)*3,r=img[i],g=img[i+1],b=img[i+2];U[y*W/2+x]=128-0.1687*r-0.3313*g+0.5*b;V[y*W/2+x]=128+0.5*r-0.4187*g-0.0813*b}
 fs.writeSync(out,'FRAME\n');fs.writeSync(out,Y);fs.writeSync(out,U);fs.writeSync(out,V)}
fs.closeSync(out);
