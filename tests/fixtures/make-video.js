// Makes the fake camera video for the browser tests: a board seen from one side, three darts landing one by one,
// then an arm reaching in and pulling them out. It loops. Usage: node make-video.js <output folder>  (writes test.y4m and calib.json)
'use strict';
const fs=require('fs'),path=require('path'),S=require('./scene.js');const OUT=process.argv[2]||__dirname;
const W=960,H=540,FPS=5,R=S.rng(5),cam=S.camera({w:W,h:H,yaw:32,pitch:12,roll:2,fill:.72,dist:760});
fs.writeFileSync(path.join(OUT,'calib.json'),JSON.stringify({pts:S.truePts(cam)}));
const L={slope:[.25,-.2],wall:[120,112,104]},shadow=[{dir:[.25,-.5],k:.4}];
const at=(n,r,d)=>{const[x,y]=S.pointAt(n,r,d);return{x,y}};
const darts=[{...at(20,103),droop:8,lean:3,spin:.5},{...at(15,135),droop:12,lean:-5,spin:1},{...at(3,166),droop:5,lean:4,spin:.2}];
const steps=[S.emptyBoard(cam,L)];for(const d of darts)steps.push(S.addDart(Float32Array.from(steps.at(-1)),cam,d,shadow));
const out=fs.openSync(path.join(OUT,'test.y4m'),'w');fs.writeSync(out,`YUV4MPEG2 W${W} H${H} F${FPS}:1 Ip A1:1 C420jpeg\n`);
for(let f=0;f<FPS*22;f++){const t=f/FPS,n=t<4?0:t<8?1:t<12?2:t<16.6?3:0,img=Float32Array.from(steps[n]);
  if(t>=15.8&&t<17.6){const x0=Math.round(W*(1-Math.min(1,(t<16.7?t-15.6:17.8-t)/.7)*.75)); // the arm
    for(let y=120;y<430;y++)for(let x=Math.max(0,x0+Math.abs(y-275)/3|0);x<W;x++){const i=(y*W+x)*3;img[i]=196;img[i+1]=150+((x+f*37)%40);img[i+2]=122}}
  const d=S.shoot(img,cam,R,{noise:2}),Y=Buffer.alloc(W*H),U=Buffer.alloc(W*H/4),V=Buffer.alloc(W*H/4);
  for(let i=0;i<W*H;i++)Y[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  for(let y=0;y<H/2;y++)for(let x=0;x<W/2;x++){let r=0,g=0,b=0;for(const o of[0,1,W,W+1]){const i=(2*y*W+2*x+o)*4;r+=d[i]/4;g+=d[i+1]/4;b+=d[i+2]/4}
    U[y*W/2+x]=128-.1687*r-.3313*g+.5*b;V[y*W/2+x]=128+.5*r-.4187*g-.0813*b}
  fs.writeSync(out,'FRAME\n');fs.writeSync(out,Y);fs.writeSync(out,U);fs.writeSync(out,V)}
fs.closeSync(out);
