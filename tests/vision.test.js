// Camera tests on drawn scenes with a known answer: line-up, dart scoring, and what happens on the board between throws.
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

test('darts are scored right from a good phone position (measured, with its own line-up)',()=>{let ok=0,n=0;
  for(let i=0;i<14;i++){const s=F.scene(500+i,'good'),im=s.empty();let ref=s.shoot(im);const pts=find(ref,s.W,s.H).pts;
    for(let k=0;k<3;k++){const d=s.dart();F.addDart(im,s.cam,d,s.shadows);const now=s.shoot(im,{gain:.98}),r=JOBS.dart({now,ref,w:s.W,h:s.H,pts,sens:1});ref=now;n++;if(r&&r.x!=null&&scoreAt(r.x,r.y).label===scoreAt(d.x,d.y).label)ok++}}
  assert.ok(ok/n>=.8,`${ok} of ${n} right`)});

/* ---------- between throws ---------- */
// plays a list of pictures through the watcher the way the page does, and returns what it noticed
function rig(seed=77){const s=F.scene(seed,'good'),w=480,h=270,mask=new Uint8Array(w*h),H=homog(s.pts,CAL_BOARD);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=Math.hypot(...hApply(H,[(x+.5)/w,(y+.5)/h]))<240?1:0;
  const px=Math.abs(s.pts[1][0]-s.pts[3][0])*w/340,sc=Math.max(px,Math.hypot((s.pts[0][0]-s.pts[2][0])*w,(s.pts[0][1]-s.pts[2][1])*h)/340),W=boardWatch(mask,Math.max(10,70*sc*sc),Math.max(400,14000*sc*sc),19);
  const gray=(im,o)=>{const q=shrink(s.shoot(im,o),s.W,s.H,w),g=toGray(q.d,w*h,new Uint8Array(w*h));return blur3(g,w,h,new Float32Array(w*h),new Uint8Array(w*h))};
  const show=(im,n=0,done=false,times=5,o)=>{const ev=[];for(let i=0;i<times;i++){const e=W.step(gray(im,typeof o==='function'?o(i):o),n,done);if(e!=='moving'&&e!=='still')ev.push(e)}return ev};
  const arm=(im,x0)=>{const o=Float32Array.from(im);for(let y=60;y<440;y++)for(let x=x0;x<s.W;x++){const i=(y*s.W+x)*3;o[i]=190;o[i+1]=150;o[i+2]=125}return o};
  const reach=(im,after,n,done)=>[...show(arm(im,700),n,done,1),...show(arm(im,350),n,done,1),...show(arm(after,300),n,done,1),...show(arm(after,650),n,done,1)];
  return{s,show,arm,reach,W}}
const withDarts=(r,n)=>{const all=[r.s.empty()];for(let k=0;k<n;k++)all.push(F.addDart(Float32Array.from(all.at(-1)),r.s.cam,r.s.dart(),r.s.shadows));return all};

test('three darts, an arm, and an empty board: three darts then "cleared"',()=>{const r=rig(),b=withDarts(r,3);
  assert.deepEqual(r.show(b[0]),['start']);for(let k=1;k<=3;k++)assert.deepEqual(r.show(b[k],k-1),['dart']);
  assert.deepEqual([...r.reach(b[3],b[0],3,true),...r.show(b[0],3,true)],['cleared']);assert.deepEqual(r.show(b[0],0,false,10),[])});
test('fewer than three darts pulled out also clears the board',()=>{const r=rig(78),b=withDarts(r,2);r.show(b[0]);r.show(b[1]);r.show(b[2],1);
  assert.deepEqual([...r.reach(b[2],b[0],2),...r.show(b[0],2)],['cleared'])});
test('darts pulled one at a time are not scored as new darts',()=>{const r=rig(79),b=withDarts(r,3);for(let k=0;k<=3;k++)r.show(b[k],Math.max(0,k-1));
  const ev=[];for(let k=2;k>=0;k--)ev.push(...r.reach(b[k+1],b[k],2),...r.show(b[k],2));assert.ok(!ev.includes('dart'),ev.join());assert.equal(ev.at(-1),'cleared')});
test('a dart that falls out by itself does not end the turn',()=>{const r=rig(80),b=withDarts(r,1);r.show(b[0]);r.show(b[1]);assert.deepEqual(r.show(b[0],1),['fell'])});
test('a light change or someone standing in front is not a dart',()=>{const r=rig(81),b=r.s.empty();r.show(b);
  assert.deepEqual(r.show(b,0,false,30,i=>({gain:1-.012*Math.min(i,20)})),[],'slow light change');
  const a=r.show(r.arm(b,300),0,false,8);assert.ok(a.every(e=>e==='blocked')&&a.length,'arm: '+a);assert.deepEqual(r.show(b,0,false,6),[],'and gone again')});
test('starting with darts already in: pulling them still ends a finished turn',()=>{const r=rig(82),b=withDarts(r,3);r.show(b[3],3,true);assert.equal(r.W.empty,null);
  assert.deepEqual([...r.reach(b[3],b[0],3,true),...r.show(b[0],3,true)],['cleared'])});
test('a knocked phone is lined up again from the old line-up',()=>{const o={w:640,h:360,yaw:33,pitch:10,roll:1,fill:.7,dist:780},a=F.camera(o),R=F.rng(4);
  for(const m of[{roll:3},{off:[.03,-.02]},{yaw:35,off:[.015,.01]}]){const cam=F.camera({...o,...m}),d=F.shoot(F.emptyBoard(cam),cam,R),r=JOBS.refit({d,w:640,h:360,pts:F.truePts(a),span:[14,9,5,3,2]})||JOBS.find({d,w:640,h:360});
    assert.ok(r&&F.lineupError(cam,r.pts,homog,hApply,CAL_BOARD)<3,JSON.stringify(m)+(r?F.lineupError(cam,r.pts,homog,hApply,CAL_BOARD):''))}});
