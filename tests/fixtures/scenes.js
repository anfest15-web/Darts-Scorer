// Random but repeatable camera scenes for testing: phone position, light, shadows and darts all come from the seed.
'use strict';
const S=require('./scene.js');
// kind 'good': the phone where the app asks for it (well to one side, decent light). 'hard': any angle, dim or tinted light, dark flights.
function scene(seed,kind,W=960,H=540){const R=S.rng(seed),shape=S.dartShape(S.rng(seed*7919+3)),good=kind==='good',sg=R()<.5?-1:1;
  const yaw=good?sg*R.range(22,48):R.range(-50,50),pitch=good?R.range(-20,20):R.range(-30,30),roll=R.range(-6,6),fill=good?R.range(.62,.8):R.range(.55,.8);
  const cam=S.camera({w:W,h:H,yaw,pitch,roll,fill,dist:R.range(.72,.95)*Math.max(W,H)*340/(fill*Math.min(W,H))});
  const L={gain:good?R.range(.7,1.05):R.range(.45,1.15),tint:R.pick([[1,1,1],[1.08,1,.8],[.92,1,1.08]]),slope:[R.range(-.4,.4),R.range(-.4,.4)],wall:R.pick([[120,112,104],[210,205,195],[60,80,110],[40,40,42]])};
  const shadows=R.pick([[],[{dir:[R.range(-.5,.5),-R.range(.3,.8)],k:R.range(.25,.6)}],[{dir:[.4,-.3],k:.3},{dir:[-.4,-.3],k:.3}]]);
  const flight=R.pick(good?[[40,90,200],[200,40,40],[230,230,225],[240,200,30]]:[[40,90,200],[200,40,40],[230,230,225],[25,25,25],[240,200,30]]),barrel=R.pick([[120,118,112],[60,60,62],[190,170,90]]);
  const dart=()=>{const t=R()<.5?S.pointAt(20,103):S.pointAt(R.pick(S.SEG),R.pick([60,103,135,166]));return{x:t[0]+10*R.gauss(),y:t[1]+10*R.gauss(),droop:R.range(-5,20),lean:R.range(-12,12),spin:R.range(0,1.5),shape,flight,barrel,light:L.gain}};
  return{R,cam,L,shadows,dart,W,H,tilt:Math.hypot(yaw,pitch),yaw,pitch,empty:()=>S.emptyBoard(cam,L),shoot:(im,o)=>S.shoot(im,cam,R,o),pts:S.truePts(cam)}}
// worst error, in mm, of a line-up around the double ring
function lineupError(cam,pts,homog,hApply,CAL){const H=homog(pts,CAL);let m=0;for(let k=0;k<20;k++){const a=(k+.5)*18*Math.PI/180,p=[166*Math.cos(a),166*Math.sin(a)],b=hApply(H,S.truePts(cam,[p])[0]);m=Math.max(m,Math.hypot(b[0]-p[0],b[1]-p[1]))}return m}
module.exports={...S,scene,lineupError};
