// Browser tests: drive the real page in headless Chrome, with a fake camera video, against the real server.
// Needs Playwright (npm i -D playwright && npx playwright install chromium). Skipped if it isn't installed.
// Run from the darts folder:  npm run test:e2e
'use strict';
const test=require('node:test'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
let pw=null;for(const m of ['playwright','/opt/node22/lib/node_modules/playwright'])try{pw=require(m);break}catch{}
const {startServer}=require('./server-helpers.js');
const VID=path.join(os.tmpdir(),'darts-e2e-video');
const skip=!pw&&'Playwright is not installed';
let srv,tmp,browser,base,calib;

test.before(async()=>{if(skip)return;
  if(!fs.existsSync(path.join(VID,'test.y4m'))){fs.mkdirSync(VID,{recursive:true});execFileSync(process.execPath,[path.join(__dirname,'fixtures','make-video.js'),VID],{stdio:'ignore'})}
  calib=fs.readFileSync(path.join(VID,'calib.json'),'utf8');
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-'));srv=await startServer(tmp);base=`http://127.0.0.1:${srv.port}/`;
  browser=await pw.chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',`--use-file-for-fake-video-capture=${path.join(VID,'test.y4m')}`]})});
test.after(async()=>{await browser?.close();await srv?.stop();if(tmp)fs.rmSync(tmp,{recursive:true,force:true})});

async function page(opts={}){const ctx=await browser.newContext({viewport:opts.size||{width:390,height:844},acceptDownloads:true,hasTouch:true});const p=await ctx.newPage();
  p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
  await p.goto(base);await p.evaluate(c=>{localStorage.clear();if(c)localStorage.setItem('dartscam_calib',c)},opts.calib?calib:null);await p.reload();await p.waitForTimeout(400);
  if(opts.role){if(!(await p.isVisible('#devMode')))await p.click('#setup summary');await p.selectOption('#devMode',opts.role);await p.fill('#lRoom',opts.room||'e2e');await p.click('#bLink');await p.waitForTimeout(300)}
  return p}
const G=p=>p.evaluate(()=>{const g=__dbg.G;return{turn:g.turn.map(t=>t.label),cur:g.s.cur,rem:g.s.players.map(q=>q.rem),names:g.s.players.map(q=>q.name),over:!!g.s.over}});
const cards=p=>p.evaluate(()=>[...document.querySelectorAll('#players .pl b')].map(x=>x.textContent));
async function typeScore(p,v){await p.click('#bType');for(const k of String(v))await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]');if(await p.isVisible('#tsAsk'))await p.click('#tsOk')}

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

test('one phone: typed scores, busts, impossible totals and checkout questions',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#oStart','custom');await p.fill('#oCustom','101');await p.click('#bNew');
  await typeScore(p,60);assert.match(await p.textContent('#turn'),/Typed: 60/);await p.click('#bNext');
  await p.click('#bType');for(const k of '179')await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]');
  assert.match(await p.textContent('#tsMsg'),/isn't possible/);await p.click('#tsClose');await p.click('#bNext');
  await p.click('#bType');for(const k of '41')await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]');
  assert.ok(await p.isVisible('#tsAsk'),'asks about the checkout');await p.click('#tsUsed [data-v="2"]');await p.click('#tsOk');
  assert.match(await p.textContent('#banner'),/checks out in 5 darts/);assert.deepEqual(p.errors,[]);await p.context().close()});

test('no camera: keypad and board entry, and the setting is remembered',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.click('#bNew');
  assert.ok(await p.locator('#cam').isHidden());await p.click('#mT');await p.click('#keypad button:text-is("20")');await p.click('#keypad button:text-is("Bull")');
  assert.deepEqual((await G(p)).turn,['T20','Bull']);await p.reload();await p.waitForTimeout(300);
  assert.ok(await p.evaluate(()=>document.body.classList.contains('nocam')));assert.deepEqual((await G(p)).turn,['T20','Bull'],'game resumed after reload');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('clean game screen, menu, and changing players mid-game',{skip},async()=>{
  const p=await page();await p.click('#bNew');
  for(const id of ['#setup','#link','#profiles','#keypad'])assert.ok(!(await p.isVisible(id)),id+' hidden while playing');
  await p.click('#bMenu');assert.ok(await p.isVisible('#setup'));await p.click('#bPlayers');
  await p.fill('#pNew','Sam');await p.click('#pGuest');await p.click('#pSel button >> nth=0');await p.click('#psDone');
  assert.deepEqual((await G(p)).names,['Player 2','Sam']);await p.click('#bBack');assert.ok(!(await p.isVisible('#setup')));
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('scorecard fix, rematch, history, delete and backup',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.click('#pSel button');await p.click('#pSel button');
  for(const n of ['Andy','Bob']){await p.fill('#pNew',n);await p.click('#pAdd')}
  await p.selectOption('#oStart','custom');await p.fill('#oCustom','101');await p.fill('#hcBox input[data-i="1"]','61');await p.dispatchEvent('#hcBox input[data-i="1"]','change');
  await p.click('#bNew');assert.deepEqual(await cards(p),['101','61'],'handicap start');
  await typeScore(p,20);await p.click('#bNext');await typeScore(p,5);await p.click('#bNext');
  await p.click('#bMenu');await p.click('#bCard');await p.click('#csBody button[data-j="0"]');await p.fill('#esTot','60');await p.click('#esSave');await p.click('#csClose');await p.click('#bBack');
  assert.deepEqual(await cards(p),['41','56'],'earlier turn fixed and replayed');
  await typeScore(p,41);await p.click('#bNext');assert.match(await p.textContent('#banner'),/Andy wins/);
  assert.match(await p.textContent('#bNext'),/Rematch \(Bob starts\)/);await p.click('#bNext');assert.deepEqual((await G(p)).names,['Bob','Andy']);
  await p.click('#bMenu');await p.click('#profiles summary');await p.click('#hHist');await p.click('tr[data-g]');
  assert.match(await p.textContent('#profBody'),/Out!/);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#bBackup')]);const f=path.join(tmp,'backup.json');await dl.saveAs(f);
  const bk=JSON.parse(fs.readFileSync(f,'utf8'));assert.equal(bk.games.length,1);assert.equal(bk.players.length,2);
  await p.click('#gDel');await p.click('#gDel');await p.waitForTimeout(300);
  const srvData=await (await p.request.get(base+'api/data')).json();assert.equal(srvData.games[0].deleted,true,'delete reached the server');
  await p.setInputFiles('#restore',f);await p.waitForTimeout(400);assert.match(await p.textContent('#toast'),/Restored 0 players and 0 games/,'restoring an older copy does not undo the delete');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('line-up: tap the board, check the outline, try again, or tap 4 points by hand',{skip},async()=>{
  const p=await page();await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  const want=JSON.parse(calib).pts,vb=await p.locator('#view').boundingBox(),h=vb.width*480/640,y0=vb.y+(vb.height-h)/2,S=q=>[vb.x+q[0]*vb.width,y0+q[1]*h];
  const mid=[want.reduce((a,q)=>a+q[0],0)/4,want.reduce((a,q)=>a+q[1],0)/4];
  await p.waitForFunction(()=>/Board in view|Point the camera/.test(document.getElementById('calStep').textContent));
  await p.mouse.click(...S(mid));assert.match(await p.textContent('#calStep'),/Is the yellow outline/,'board found from the tap');
  const auto=await p.evaluate(()=>__dbg.cp());auto.forEach((q,i)=>assert.ok(Math.hypot(q[0]-want[i][0],q[1]-want[i][1])<0.05,`auto point ${i} close to the board`));
  await p.click('#bCalRetry');assert.match(await p.textContent('#calStep'),/Board in view|Point the camera/,'back to aiming');
  await p.mouse.click(...S([0.03,0.05]));assert.match(await p.textContent('#calStep'),/Tap point 1 of 4/,'off the board: tap by hand');
  for(const q of want){const [x,y]=S([q[0]+0.02,q[1]+0.02]);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(...S(q),{steps:4});await p.mouse.up()}
  const placed=await p.evaluate(()=>__dbg.cp());placed.forEach((q,i)=>assert.ok(Math.hypot(q[0]-want[i][0],q[1]-want[i][1])<0.005,`dragged point ${i}`));
  await p.click('#bCalUndo');assert.match(await p.textContent('#calStep'),/point 4 of 4/);
  const [x,y]=S(want[3]);await p.mouse.click(x,y);await p.click('#bCalSave');
  assert.ok(!(await p.evaluate(()=>document.body.classList.contains('calib'))),'back to the game');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('player names cannot inject HTML',{skip},async()=>{
  const p=await page();const evil='<img src=x onerror="window.__pwned=1">';await p.click('#pSel button');await p.click('#pSel button');
  await p.fill('#pNew',evil);await p.click('#pAdd');await p.click('#bNew');await typeScore(p,100);await p.click('#bNext');
  await p.click('#bMenu');await p.click('#profiles summary');await p.waitForTimeout(300);await p.click('.plist button');await p.click('#bCard');
  assert.equal(await p.evaluate(()=>window.__pwned),undefined);assert.equal(await p.locator('img[src="x"]').count(),0);
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('layouts: phone and tablet, portrait and landscape, no errors',{skip},async()=>{
  for(const size of [{width:390,height:844},{width:844,height:390},{width:1280,height:800},{width:800,height:1280}]){
    const p=await page({size});await p.click('#bNew');await typeScore(p,45);
    const over=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.ok(!over,`no sideways scrolling at ${size.width}x${size.height}`);
    assert.deepEqual(p.errors,[]);await p.context().close()}});

test('a new, empty server gets the stats a phone already has',{skip},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-new-'));
  const s2=await startServer(dir);const url=`http://127.0.0.1:${s2.port}/`;
  const ctx=await browser.newContext();const p=await ctx.newPage();await p.goto(url);
  const data={players:[{id:'pMOVE001',name:'Mover',created:'2026-12-17',hidden:false,upd:1}],games:[{id:'gMOVE001',date:'2026-12-17T10:00:00Z',mode:'x01',title:'501',done:true,upd:1,players:[{pid:'pMOVE001',name:'Mover',won:true,pts:501,darts:18}],turns:[]}]};
  await p.evaluate(d=>{localStorage.clear();localStorage.setItem('dartscam_pdata',JSON.stringify(d))},data);await p.reload();await p.waitForTimeout(1200);
  const got=await (await p.request.get(url+'api/data')).json();assert.equal(got.players[0]?.name,'Mover');assert.equal(got.games.length,1);
  await ctx.close();await s2.stop();fs.rmSync(dir,{recursive:true,force:true})});

test('"This phone is" switches between one phone, no camera and two phones',{skip},async()=>{
  const p=await page({role:'board'});assert.equal(await p.inputValue('#devMode'),'board');assert.ok(await p.locator('#cam').isHidden());
  await p.click('#bMenu').catch(()=>{});if(!(await p.isVisible('#devMode')))await p.click('#setup summary');
  await p.selectOption('#devMode','solo-cam');await p.waitForTimeout(300);
  assert.ok(await p.locator('#cam').isVisible(),'camera shown for one phone');
  for(const id of ['#net','#link'])assert.ok(await p.locator(id).isHidden(),id+' hidden on one phone');
  assert.equal(await p.$eval('#camSet',e=>e.hidden),false,'camera settings kept with a camera');
  await p.selectOption('#devMode','solo-nocam');await p.waitForTimeout(200);
  for(const id of ['#cam','#net','#link','#camSet','#howto'])assert.ok(await p.locator(id).isHidden(),id+' hidden with no camera');
  await p.selectOption('#devMode','board');await p.waitForTimeout(200);assert.ok(await p.locator('#link').isVisible(),'pairing shown when two phones is chosen');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('line-up with no board in view says so and does not guess',{skip},async()=>{
  const b2=await pw.chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
  const ctx=await b2.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(300);
  await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});await p.waitForTimeout(1500);
  assert.equal(await p.textContent('#calStep'),'Point the camera at the board');
  await p.click('#bCamTog');assert.equal(await p.textContent('#calStep'),'The camera is off');await p.click('#bCamTog');await p.waitForTimeout(500);
  assert.equal(await p.textContent('#calStep'),'Point the camera at the board');
  const vb=await p.locator('#view').boundingBox();await p.mouse.click(vb.x+vb.width/2,vb.y+vb.height/2);
  assert.match(await p.textContent('#calStep'),/Tap point 1 of 4/);assert.equal((await p.evaluate(()=>__dbg.cp())).length,0,'no guessed points');
  assert.deepEqual(errs,[]);await b2.close()});

test('Line up starts the camera itself, and the camera comes back after it stops',{skip},async()=>{
  const p=await page();await p.click('#bNew');await p.click('#gCal');await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  await p.waitForFunction(()=>document.getElementById('calStep').textContent==='Board in view: tap it',null,{timeout:5000});
  const vb=await p.locator('#view').boundingBox();await p.mouse.click(vb.x+vb.width*0.5,vb.y+vb.height*0.52);
  assert.match(await p.textContent('#calStep'),/Is the yellow outline/);await p.click('#bCalSave');
  await p.evaluate(()=>{for(const v of document.querySelectorAll('video'))v.srcObject?.getVideoTracks().forEach(t=>t.stop())});
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(1500);
  await p.evaluate(()=>document.getElementById('bCal').click());await p.waitForSelector('#calTop:not([hidden])',{timeout:8000});
  await p.waitForFunction(()=>document.getElementById('calStep').textContent==='Board in view: tap it',null,{timeout:5000});
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('a blocked camera explains how to allow it',{skip},async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}});
  await p.goto(base);await p.evaluate(()=>localStorage.clear());await p.reload();await p.waitForTimeout(300);
  await p.click('#bNew');await p.click('#bStart');await p.waitForTimeout(300);
  assert.match(await p.textContent('#status'),/Camera permission is blocked/);await ctx.close()});
