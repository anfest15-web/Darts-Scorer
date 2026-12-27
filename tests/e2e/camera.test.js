// Browser tests that use the camera: line-up, scoring darts, two phones.
'use strict';
const test=require('node:test'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const T=require('./browser.js'),{skip,page,G,typeScore,pw,startServer}=T;T.setup(true);
const step=(p,re)=>p.waitForFunction(r=>new RegExp(r).test(document.getElementById('calStep').textContent),re.source,{timeout:10000});

test('two phones: the camera scores darts and either phone can fix them',{skip},async()=>{
  const board=await page({role:'board',calib:true});await board.click('#bNew');
  const cam=await page({role:'cam',calib:true});
  await cam.waitForFunction(()=>/linked/.test(document.getElementById('net').textContent));
  await cam.click('#bStart');await board.waitForFunction(()=>__dbg.G.turn.length===3,null,{timeout:15000});
  assert.deepEqual((await G(board)).turn,['T20','15','D3'],'camera found all three darts');
  assert.deepEqual((await G(cam)).turn,['T20','15','D3'],'camera phone shows the same turn');
  await board.click('.chip[data-i="1"]');await board.click('#sheet .mxr [data-x="2"]');await board.click('#shNums [data-n="5"]');
  assert.deepEqual((await G(board)).turn,['T20','D5','D3'],'fixed on the scoreboard');
  await cam.click('#standMenu');await cam.click('.chip[data-i="2"]');await cam.click('#shDel');await board.waitForTimeout(300);
  assert.deepEqual((await G(board)).turn,['T20','D5'],'removed from the camera phone');
  assert.deepEqual([...board.errors,...cam.errors],[]);await board.context().close();await cam.context().close()});


// the picture has loaded and is really a picture: it has light and dark parts
const shown=(p,box)=>p.waitForFunction(b=>{const i=document.querySelector(b+' img');if(!i||i.hidden||!i.naturalWidth)return false;const c=document.createElement('canvas');c.width=c.height=40;const x=c.getContext('2d');x.drawImage(i,0,0,40,40);
  const d=x.getImageData(0,0,40,40).data;let lo=255,hi=0;for(let k=0;k<d.length;k+=4){lo=Math.min(lo,d[k]);hi=Math.max(hi,d[k])}return hi-lo>80},box,{timeout:10000});

test('a picture of each dart: on both phones, kept after a fix, and in the scorecard',{skip},async()=>{
  const board=await page({role:'board',room:'pics',calib:true});await board.click('#bNew');const cam=await page({role:'cam',room:'pics',calib:true});
  await cam.waitForFunction(()=>/linked ✓/.test(document.getElementById('net').textContent));await cam.click('#bStart');await board.waitForFunction(()=>__dbg.G.turn.length===3,null,{timeout:15000});
  await cam.click('#standMenu');await cam.click('.chip[data-i="0"]');await shown(cam,'#shPic');await cam.click('#shClose');
  await board.click('.chip[data-i="0"]');await shown(board,'#shPic');
  // the ring sits on the treble 20, near the top of the board
  await board.click('#shPic .pic');const at=await board.evaluate(()=>__dbg.G.turn[0].pic);assert.ok(at.x>.3&&at.x<.7&&at.y<.45,JSON.stringify(at));
  await board.click('#shNums [data-n="5"]');const t=await board.evaluate(()=>__dbg.G.turn[0]);assert.equal(t.label,'T5');assert.equal(t.pic.id,at.id);assert.equal(t.was,'T20');
  await board.click('.chip[data-i="1"]');assert.ok(await board.isVisible('#sheet'));await board.waitForFunction(()=>__dbg.G.s.cur===1,null,{timeout:15000});assert.ok(!(await board.isVisible('#sheet')),'closes when the turn moves on, so the fix cannot land on the next player');
  await board.click('#bMenu');await board.click('#bCard');await board.click('#csBody .pd >> nth=0');await shown(board,'#pvPic');assert.equal(await board.textContent('#pvTitle'),'Player 1: T5');
  const [dl]=await Promise.all([board.waitForEvent('download'),board.click('#pvSave')]);assert.equal(dl.suggestedFilename(),'dart-T5-camera-said-T20.jpg');await board.click('#pvClose');
  assert.deepEqual([...board.errors,...cam.errors],[]);await board.context().close();await cam.context().close()});

test('line-up: tap the board, check the outline, try again, or tap 4 points by hand',{skip},async()=>{
  const p=await page();await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  const want=JSON.parse(T.calib).pts,vb=await p.locator('#view').boundingBox(),h=vb.width*540/960,y0=vb.y+(vb.height-h)/2,S=q=>[vb.x+q[0]*vb.width,y0+q[1]*h];
  const mid=[want.reduce((a,q)=>a+q[0],0)/4,want.reduce((a,q)=>a+q[1],0)/4];
  await p.waitForFunction(()=>/Board in view|Point the camera/.test(document.getElementById('calStep').textContent));
  await p.mouse.click(...S(mid));await step(p,/Is the yellow outline/);
  const auto=await p.evaluate(()=>__dbg.cp());auto.forEach((q,i)=>assert.ok(Math.hypot(q[0]-want[i][0],q[1]-want[i][1])<0.006,`auto point ${i} close to the board`));
  await p.click('#bCalRetry');assert.match(await p.textContent('#calStep'),/Board in view|Point the camera/,'back to aiming');
  await p.mouse.click(...S([0.03,0.05]));await step(p,/Tap point 1 of 4/);
  for(const q of want){const [x,y]=S([q[0]+0.02,q[1]+0.02]);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(...S(q),{steps:4});await p.mouse.up()}
  const placed=await p.evaluate(()=>__dbg.cp());placed.forEach((q,i)=>assert.ok(Math.hypot(q[0]-want[i][0],q[1]-want[i][1])<0.005,`dragged point ${i}`));
  await p.click('#bCalUndo');assert.match(await p.textContent('#calStep'),/point 4 of 4/);
  const [x,y]=S(want[3]);await p.mouse.click(x,y);await p.click('#bCalSave');
  assert.ok(!(await p.evaluate(()=>document.body.classList.contains('calib'))),'back to the game');
  assert.deepEqual(p.errors,[]);await p.context().close()});


test('line-up with no board in view says so and does not guess',{skip},async t=>{
  const b2=await pw.chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});t.after(()=>b2.close());
  const ctx=await T.context({browser:b2});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(T.base);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(300);
  await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});await p.waitForTimeout(1500);
  assert.equal(await p.textContent('#calStep'),'Point the camera at the board');
  await p.click('#bCamTog');assert.equal(await p.textContent('#calStep'),'The camera is off');await p.click('#bCamTog');await p.waitForTimeout(500);
  assert.equal(await p.textContent('#calStep'),'Point the camera at the board');
  const vb=await p.locator('#view').boundingBox();await p.mouse.click(vb.x+vb.width/2,vb.y+vb.height/2);
  await step(p,/Tap point 1 of 4/);assert.equal((await p.evaluate(()=>__dbg.cp())).length,0,'no guessed points');
  assert.deepEqual(errs,[])});


test('Line up starts the camera itself, and the camera comes back after it stops',{skip},async()=>{
  const p=await page();await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  await p.waitForFunction(()=>document.getElementById('calStep').textContent==='Board in view: tap it',null,{timeout:5000});
  const vb=await p.locator('#view').boundingBox();await p.mouse.click(vb.x+vb.width*0.5,vb.y+vb.height*0.52);
  await step(p,/Is the yellow outline/);await p.click('#bCalSave');
  await p.evaluate(()=>{for(const v of document.querySelectorAll('video'))v.srcObject?.getVideoTracks().forEach(t=>t.stop())});
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(1500);
  await p.evaluate(()=>document.getElementById('bCal').click());await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  await p.waitForFunction(()=>document.getElementById('calStep').textContent==='Board in view: tap it',null,{timeout:5000});
  assert.deepEqual(p.errors,[]);await p.context().close()});


test('a blocked camera explains how to allow it',{skip},async()=>{
  const ctx=await T.context();const p=await ctx.newPage();
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}});
  await p.goto(T.base);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(300);
  await p.click('#bNew');await p.click('#bStart');await p.waitForTimeout(300);
  assert.match(await p.textContent('#status'),/Camera permission is blocked/);await ctx.close()});

test('one phone: three darts are scored, and pulling them out starts the next turn',{skip},async()=>{
  const p=await page({calib:true});await p.click('#bNew');await p.click('#bStart');
  await p.waitForFunction(()=>__dbg.G.turn.length===3,null,{timeout:30000});assert.deepEqual((await G(p)).turn,['T20','15','D3']);
  await p.waitForFunction(()=>__dbg.G.s.cur===1,null,{timeout:15000});const g=await G(p);
  assert.deepEqual([g.turn,g.rem[0]],[[],501-60-15-6],'next player, with the score taken off');
  await p.waitForFunction(()=>__dbg.G.turn.length===3,null,{timeout:30000});assert.deepEqual((await G(p)).turn,['T20','15','D3'],'the second player is scored too');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('switching apps while lining up: the camera comes back',{skip},async()=>{
  const p=await page();await p.click('#bNew');await p.click('#gCal');await step(p,/Board in view/);
  await p.evaluate(()=>{__dbg.video.srcObject.getVideoTracks().forEach(t=>t.stop());document.dispatchEvent(new Event('visibilitychange'))});
  await p.waitForFunction(()=>__dbg.video?.srcObject?.getVideoTracks()[0].readyState==='live',null,{timeout:8000});
  await step(p,/Board in view/);assert.deepEqual(p.errors,[]);await p.context().close()});

test('a frozen camera picture is noticed on coming back, and restarted',{skip},async()=>{
  const p=await page({calib:true});await p.click('#bNew');await p.click('#bStart');await p.waitForFunction(()=>__dbg.video?.currentTime>0);
  await p.evaluate(()=>{window.was=__dbg.video;was.pause();document.dispatchEvent(new Event('visibilitychange'))});
  await p.waitForFunction(()=>__dbg.video&&__dbg.video!==was&&__dbg.video.currentTime>0,null,{timeout:8000});assert.deepEqual(p.errors,[]);await p.context().close()});

test('permission refused, then allowed: Start camera works without a reload',{skip},async()=>{
  const p=await page({init:()=>{const md=navigator.mediaDevices,real=md.getUserMedia.bind(md);window.block=true;md.getUserMedia=c=>window.block?Promise.reject(new DOMException('no','NotAllowedError')):real(c)}});
  await p.click('#bNew');await p.click('#gCal');await p.waitForFunction(()=>/permission is blocked/.test(document.getElementById('status').textContent));
  assert.ok(await p.isVisible('#status'),'the reason can be seen');await p.evaluate(()=>{window.block=false});await p.click('#gCal');await step(p,/Board in view/);assert.deepEqual(p.errors,[]);await p.context().close()});

test('the camera picture on the game screen is live, before and after lining up',{skip},async()=>{
  // compares the picture on the screen with the camera itself, away from the yellow lines
  const same=p=>p.waitForFunction(()=>{const v=__dbg.video,c=document.getElementById('view');if(!v?.videoWidth)return false;const t=document.createElement('canvas');t.width=96;t.height=54;const x=t.getContext('2d',{willReadFrequently:true}),get=s=>{x.drawImage(s,0,0,96,54);return x.getImageData(0,0,96,54).data};
    const a=get(v),b=get(c);let d=0,sum=0;for(let i=0;i<a.length;i+=4){d+=Math.abs(a[i]-b[i]);sum+=b[i]}return sum/(96*54)>30&&d/(96*54)<14},null,{timeout:8000});
  const p=await page();await p.click('#bNew');await p.click('#bStart');await same(p);
  await p.click('#gCal');await step(p,/Board in view/);const b=await p.locator('#view').boundingBox();await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await step(p,/Is the yellow outline/);await p.click('#bCalSave');
  await p.waitForFunction(()=>__dbg.G.turn.length>0,null,{timeout:30000});await same(p);
  const px=()=>p.evaluate(()=>{const c=document.getElementById('view');return[...c.getContext('2d').getImageData(0,0,c.width,40).data].reduce((a,v,i)=>(a*31+v)%1e9,7)});const a=await px();await p.waitForTimeout(600);assert.notEqual(await px(),a,'the picture moves');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('a game by invite: each side sees the picture of the other\'s dart, and the camera leaves other turns alone',{skip},async()=>{
  const p=await page({calib:true}),ctx=await T.context(),q=await ctx.newPage();q.errors=[];q.on('pageerror',e=>q.errors.push(e.message));
  await p.click('#bInvite');await p.click('#rNew');const url=await p.inputValue('#rUrl');await q.goto(url);await q.fill('#rName','Gil');await q.click('#rYes');await p.waitForFunction(()=>/Gil/.test(document.getElementById('rBody').textContent));await p.click('#rClose');await p.click('#bNew');
  await q.waitForFunction(()=>__dbg.G.own,null,{timeout:15000});const cam=p.locator('#bStart');if(await cam.isVisible())await cam.click();
  await q.waitForFunction(()=>__dbg.G.turn[0]?.pic&&__dbg.G.s.cur===0,null,{timeout:60000});await q.click('#turn .chip >> nth=0');await shown(q,'#pvPic');assert.match(await q.textContent('#pvTitle'),/T20/);await q.click('#pvClose');
  await q.waitForFunction(()=>__dbg.G.s.cur===1,null,{timeout:20000});await q.click('#bMenu');await q.click('#bCard');await q.click('#csBody .pd >> nth=0');await shown(q,'#pvPic');await q.click('#pvClose');await q.click('#csClose');
  await p.waitForTimeout(5000);assert.ok(await p.evaluate(()=>__dbg.G.s.cur===1&&!__dbg.G.turn.length),'the camera does not score on the guest\'s turn');
  assert.deepEqual(p.errors,[]);assert.deepEqual(q.errors,[]);await ctx.close();await p.context().close()});
