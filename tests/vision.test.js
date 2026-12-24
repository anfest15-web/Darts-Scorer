// Camera tests on drawn scenes with a known answer: lining up the board, and scoring darts.
'use strict';
const test=require('node:test'),assert=require('assert'),F=require('./fixtures/scenes.js');require('./helpers.js').loadCore();
const find=(img,W,H,hint)=>{const s=shrink(img,W,H,640);return JOBS.find({d:s.d,w:s.w,h:s.h,hint})};
const err=(s,pts)=>F.lineupError(s.cam,pts,homog,hApply,CAL_BOARD);

test('line-up fits the whole board from any side, in any light',()=>{
  for(let i=0;i<16;i++){const s=F.scene(300+i,i%2?'hard':'good'),r=find(s.shoot(s.empty()),s.W,s.H,i%4<2?null:F.truePts(s.cam,[[0,0]])[0]);
    assert.ok(r,`scene ${300+i}: board found`);const e=err(s,r.pts);assert.ok(e<3,`scene ${300+i}: off by ${e.toFixed(1)} mm`)}});

test('line-up works in a portrait picture, and with darts already in the board',()=>{
  const s=F.scene(41,'good',540,960);let r=find(s.shoot(s.empty()),540,960);assert.ok(r&&err(s,r.pts)<3,'portrait');
  const t=F.scene(42,'good'),im=t.empty();for(let k=0;k<3;k++)F.addDart(im,t.cam,t.dart(),t.shadows);r=find(t.shoot(im),t.W,t.H);assert.ok(r&&err(t,r.pts)<4,'with darts in')});

test('no board in the picture: nothing is found',()=>{
  const R=F.rng(9),W=640,H=360;for(let k=0;k<4;k++){const d=new Uint8ClampedArray(W*H*4);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,v=((x>>5)+(y>>5)+k)%4;d[i]=v===1?200:90+R()*20;d[i+1]=v===2?170:80+R()*20;d[i+2]=70+R()*20;d[i+3]=255}
    assert.equal(JOBS.find({d,w:W,h:H}),null)}});

test('the camera angle worked out from the line-up is right',()=>{for(const[yaw,pitch]of[[40,0],[0,30],[25,-20],[5,5]]){
  const cam=F.camera({w:960,h:540,yaw,pitch,fill:.7,dist:.82*960*340/(.7*540)}),c=boardCamera(F.truePts(cam),960,540),p=c.project(50,-80,150),q=cam.project([50,-80,150]);
  assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<1.5);const want=Math.acos(Math.cos(yaw*Math.PI/180)*Math.cos(pitch*Math.PI/180))*180/Math.PI;assert.ok(Math.abs(c.tilt-want)<2,`tilt ${c.tilt} not ${want}`)}});

// throws three darts in each scene, lining up first, and counts how the scores come out
function score(scenes){const r={n:0,ok:0,silent:0};for(const s of scenes){const im=s.empty();let ref=s.shoot(im);const pts=find(ref,s.W,s.H).pts;
  for(let k=0;k<3;k++){const d=s.dart();F.addDart(im,s.cam,d,s.shadows);const now=s.shoot(im,{gain:.98}),q=JOBS.dart({now,ref,w:s.W,h:s.H,pts,sens:1});ref=now;r.n++;
    if(!q||q.x==null||q.conf<0)continue;if(scoreAt(q.x,q.y).label===scoreAt(d.x,d.y).label)r.ok++;else if(!q.check)r.silent++}}return r}

test('darts are scored right from a good phone position (measured, with its own line-up)',()=>{
  const r=score([...Array(12)].map((_,i)=>F.scene(500+i,'good')));assert.ok(r.ok/r.n>=.78,`${r.ok} of ${r.n} right`);assert.ok(r.silent/r.n<=.12,`${r.silent} of ${r.n} wrong without "check"`)});

// scenes where version 1.4.0 often took the flights or a shadow for the point (about half right)
test('darts are scored right with the phone facing the board',()=>{const S=[];for(let n=8050;n<8059;n++){let k=n*1000,s;do s=F.scene(k++,'hard');while(s.tilt>=18);S.push(s)}
  const r=score(S);assert.ok(r.ok/r.n>=.68,`${r.ok} of ${r.n} right`);assert.ok(r.silent/r.n<=.2,`${r.silent} of ${r.n} wrong without "check"`)});

test('the distance to the nearest wire',()=>{assert.ok(Math.abs(wireGap(0,103)-4)<.01);assert.ok(Math.abs(wireGap(0,0)-6.35)<.01);assert.ok(wireGap(0,107.2)<.21);
  const a=81*Math.PI/180;assert.ok(wireGap(130*Math.cos(a),130*Math.sin(a))<.01,'between 20 and 1')});

test('a brighter picture with blown-out highlights is not a dart',()=>{const s=F.scene(700,'good'),im=s.empty(),pts=F.truePts(s.cam),ref=s.shoot(im,{gain:1.35}),now=s.shoot(im,{gain:1.2}),r=JOBS.dart({now,ref,w:s.W,h:s.H,pts,sens:1});assert.ok(!r||r.conf<0,JSON.stringify(r))});
