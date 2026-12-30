// Browser tests for playing, menus, players and stats (no camera picture needed).
'use strict';
const test=require('node:test'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const T=require('./browser.js'),{skip,page,G,home,openSetup,typeScore,pw,startServer}=T;T.setup(false);
const cards=p=>p.evaluate(()=>[...document.querySelectorAll('#players .pl b')].map(x=>x.textContent));

test('one phone: typed scores, busts, impossible totals and checkout questions',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#oStart','custom');await p.fill('#oCustom','101');await p.click('#bNew');
  await typeScore(p,60);assert.match(await p.textContent('#turn'),/Typed: 60/);await p.click('#bNext');
  await p.click('#bType');for(const k of '179')await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]');
  assert.match(await p.textContent('#tsMsg'),/isn't possible/);await p.click('#tsClose');await p.waitForTimeout(1000);await p.click('#bNext');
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
  await p.click('#bMenu');assert.ok(await p.isVisible('#home')&&!(await p.isVisible('#setup')));await p.click('#bPlayers');
  await p.fill('#pNew','Sam');await p.click('#pGuest');await p.click('#pSel button >> nth=0');await p.click('#psDone');
  assert.deepEqual((await G(p)).names,['Player 2','Sam']);await p.click('#bBack');assert.ok(!(await p.isVisible('#setup')));
  assert.deepEqual(p.errors,[]);await p.context().close()});


test('scorecard fix, rematch, history, delete and backup',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.click('#pSel button');await p.click('#pSel button');
  for(const n of ['Andy','Bob']){await p.fill('#pNew',n);await p.click('#pAdd')}
  await p.selectOption('#oStart','custom');await p.fill('#oCustom','101');await p.click('#hcWrap summary');await p.fill('#hcBox input[data-i="1"]','61');await p.dispatchEvent('#hcBox input[data-i="1"]','change');
  await p.click('#bNew');assert.deepEqual(await cards(p),['101','61'],'handicap start');
  await typeScore(p,20);await p.click('#bNext');await typeScore(p,5);await p.click('#bNext');
  await p.click('#bMenu');await p.click('#bCard');await p.click('#csBody button[data-j="0"]');await p.fill('#esTot','60');await p.click('#esSave');await p.click('#csClose');await p.click('#bBack');
  assert.deepEqual(await cards(p),['41','56'],'earlier turn fixed and replayed');
  await typeScore(p,41);await p.click('#bNext');assert.match(await p.textContent('#banner'),/Andy wins/);
  assert.match(await p.textContent('#bNext'),/Rematch \(Bob starts\)/);
  await p.click('#bNext');assert.equal((await G(p)).names[0],'Andy','a double tap on the winning turn does not start a rematch');await p.waitForTimeout(1000);await p.click('#bNext');assert.deepEqual((await G(p)).names,['Bob','Andy']);
  await p.click('#bMenu');await p.click('#hPlayers');await p.click('#hHist');await p.click('tr[data-g]');
  assert.match(await p.textContent('#profBody'),/Out!/);await p.click('#profBack');await p.click('#profBack');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#bBackup')]);const f=path.join(T.tmp,'backup.json');await dl.saveAs(f);
  const bk=JSON.parse(fs.readFileSync(f,'utf8'));assert.equal(bk.games.length,1);assert.equal(bk.players.length,2);
  await p.click('#hHist');await p.click('tr[data-g]');await p.click('#gDel');await p.click('#gDel');await p.waitForTimeout(300);
  const srvData=await (await p.request.get(T.base+'api/data')).json();assert.equal(srvData.games[0].deleted,true,'delete reached the server');
  await p.click('#profBack');await p.setInputFiles('#restore',f);await p.waitForTimeout(400);assert.match(await p.textContent('#toast'),/Restored 0 players and 0 games/,'restoring an older copy does not undo the delete');
  assert.deepEqual(p.errors,[]);await p.context().close()});


test('player names cannot inject HTML',{skip},async()=>{
  const p=await page();const evil='<img src=x onerror="window.__pwned=1">';await p.click('#pSel button');await p.click('#pSel button');
  await p.fill('#pNew',evil);await p.click('#pAdd');await p.click('#bNew');await typeScore(p,100);await p.click('#bNext');
  await p.click('#bMenu');await p.click('#hPlayers');await p.waitForTimeout(300);await p.click('.plist button');await p.click('#bHome');await p.click('#bCard');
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
  const ctx=await T.context();const p=await ctx.newPage();await p.goto(url);
  const data={players:[{id:'pMOVE001',name:'Mover',created:'2026-12-17',hidden:false,upd:1}],games:[{id:'gMOVE001',date:'2026-12-17T10:00:00Z',mode:'x01',title:'501',done:true,upd:1,players:[{pid:'pMOVE001',name:'Mover',won:true,pts:501,darts:18}],turns:[]}]};
  await p.evaluate(d=>{localStorage.clear();localStorage.setItem('dartscam_pdata',JSON.stringify(d))},data);await p.reload();await p.waitForTimeout(1200);
  const got=await (await p.request.get(url+'api/data')).json();assert.equal(got.players[0]?.name,'Mover');assert.equal(got.games.length,1);
  await ctx.close();await s2.stop();fs.rmSync(dir,{recursive:true,force:true})});


test('"This phone is" switches between one phone, no camera and two phones',{skip},async()=>{
  const p=await page({role:'board'});assert.equal(await p.inputValue('#devMode'),'board');assert.ok(await p.locator('#cam').isHidden());
  await openSetup(p);
  await p.selectOption('#devMode','solo-cam');await p.waitForTimeout(300);
  await p.click('#bBack');assert.ok(await p.locator('#cam').isVisible(),'camera shown for one phone');await openSetup(p);
  for(const id of ['#net','#link'])assert.ok(await p.locator(id).isHidden(),id+' hidden on one phone');
  assert.equal(await p.$eval('#camSet',e=>e.hidden),false,'camera settings kept with a camera');
  await p.selectOption('#devMode','solo-nocam');await p.waitForTimeout(200);
  for(const id of ['#cam','#net','#link','#camSet','#howto'])assert.ok(await p.locator(id).isHidden(),id+' hidden with no camera');
  await p.selectOption('#devMode','board');await p.waitForTimeout(200);assert.ok(await p.locator('#link').isVisible(),'pairing shown when two phones is chosen');
  assert.deepEqual(p.errors,[]);await p.context().close()});


test('opens and keeps scoring with the server gone, and sends the game when it is back',{skip},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-off-'));let srv=await startServer(dir);const port=srv.port,base=`http://127.0.0.1:${port}/`;t.after(async()=>{await srv.stop();fs.rmSync(dir,{recursive:true,force:true})});
  const p=await page({base});await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(async()=>!!(await caches.match('/')));
  await srv.stop();await p.reload();await p.waitForFunction(()=>window.__dbg?.G);
  await openSetup(p);await p.selectOption('#devMode','solo-nocam');await openSetup(p);
  await p.selectOption('#oStart','101');await p.selectOption('#oOut','straight');await p.click('#bNew');await typeScore(p,60);await p.click('#bNext');await p.click('#bNext');assert.equal((await G(p)).cur,1,'a double tap does not skip a player');await p.waitForTimeout(1000);await p.click('#bNext');await typeScore(p,41);await p.click('#bNext');
  assert.match(await p.textContent('#banner'),/wins/);srv=await startServer(dir,port);await p.reload();await p.waitForFunction(()=>window.__dbg?.G);await p.waitForTimeout(800);
  const d=await (await p.request.get(base+'api/data')).json();assert.equal(d.games.length,1,'the offline game reached the server');assert.deepEqual(p.errors,[]);await p.context().close()});

test('head-to-head records show in a player\'s stats',{skip},async()=>{
  const p=await page();const P=(id,name)=>({id,name,created:'2026-12-17',hidden:false,upd:1}),g=(i,w)=>({id:'gH2H000'+i,date:'2026-12-17T10:00:00Z',mode:'x01',title:'501',done:true,upd:1,turns:[],players:[{pid:'pAnn001',name:'Ann',won:w,pts:501,darts:18},{pid:'pBob001',name:'Bob',won:!w,pts:400,darts:18}]});
  await p.request.post(T.base+'api/sync',{data:{players:[P('pAnn001','Ann'),P('pBob001','Bob')],games:[g(1,true),g(2,true),g(3,false)]}});
  await p.reload();await p.waitForTimeout(500);await home(p);await p.click('#hPlayers');await p.click('.plist button:has-text("Ann")');
  assert.match((await p.textContent('#h2h')).replace(/\s+/g,' '),/Bob21/);assert.deepEqual(p.errors,[]);await p.context().close()});

const guests=async(p,names)=>{while(await p.locator('#pSel button').count())await p.click('#pSel button >> nth=0');for(const n of names){await p.fill('#pNew',n);await p.click(n.startsWith('*')?'#pGuest':'#pAdd')}};
const next=async p=>{await p.waitForTimeout(950);await p.click('#bNext')};

test('teams: 2 against 2, shared score, own stats, rematch',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await guests(p,['Tina','Theo','Una','Umar']);
  await p.check('#oTeam');assert.match(await p.textContent('#teamTxt'),/Tina & Theo\s+v\s+Una & Umar/);assert.ok(!(await p.isVisible('#hcWrap')));
  await openSetup(p);await p.selectOption('#gMode','killer');assert.ok(!(await p.isVisible('#oTeam')));await p.selectOption('#gMode','x01');
  await p.selectOption('#oStart','custom');await p.fill('#oCustom','101');await p.click('#bNew');assert.deepEqual((await G(p)).names,['Tina & Theo','Una & Umar']);
  const up=()=>p.textContent('#co');
  assert.match(await up(),/^Tina to throw/);assert.equal(await p.textContent('.pl.cur u'),'Tina');await typeScore(p,60);await next(p);assert.match(await up(),/^Una to throw/);await typeScore(p,26);await next(p);
  assert.match(await up(),/^Theo to throw/);await p.click('#bUndo');await p.click('#bUndo');await typeScore(p,45);await next(p);assert.match(await up(),/^Theo to throw/);
  await p.click('#bMenu');await p.click('#bPlayers');assert.ok(!(await p.isVisible('#psheet')));await p.click('#bCard');assert.match(await p.textContent('#csBody'),/Tina.*60.*Una.*45/s);await p.click('#csClose');await p.click('#bBack');
  await typeScore(p,41);assert.match(await p.textContent('#banner'),/Theo checks out/);await next(p);assert.match(await p.textContent('#banner'),/Tina & Theo win!/);assert.match(await p.textContent('#statsT'),/Tina 60.0, Theo \d/);
  await p.waitForTimeout(500);const g=(await (await p.request.get(T.base+'api/data')).json()).games.find(g=>g.players.some(q=>q.name==='Tina'));
  assert.deepEqual(g.players.map(q=>[q.name,q.team,q.won,q.pts]),[['Tina',0,true,60],['Una',1,false,45],['Theo',0,true,41],['Umar',1,false,0]]);
  await next(p);assert.match(await up(),/^Una to throw/,'the other side starts the rematch');assert.deepEqual((await G(p)).names,['Una & Umar','Theo & Tina']);
  await p.click('#bMenu');await p.click('#hPlayers');await p.click('#hHist');assert.match(await p.textContent('#profBody table'),/Tina & Theo v Una & Umar/);
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('teams: bull-off first, and a computer team-mate',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await guests(p,['*A','*B','*C']);await p.click('#pBot');await p.check('#oTeam');await p.click('#bBull');
  await p.evaluate(()=>__dbg.throw(20,1));await next(p);await p.evaluate(()=>__dbg.throw(25,2));await next(p);assert.match(await p.textContent('#banner'),/\*C & Computer L6 throw first!/);
  await next(p);assert.deepEqual((await G(p)).names,['*C & Computer L6','*B & *A']);
  await typeScore(p,20);await next(p);await typeScore(p,20);await next(p);await p.waitForFunction(()=>__dbg.G.s.cur===1&&__dbg.G.hist.length===3,null,{timeout:12000});assert.match(await p.textContent('#co'),/^\*A to throw/);
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('a knockout for three: play, undo a result, reload, and a final table',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');const evil='<img src=x onerror="window.__pwned=1">';await guests(p,['*Ann','*Bo',evil]);await p.selectOption('#oStart','custom');await p.fill('#oCustom','40');
  await p.click('#bTour');await p.click('#toBody [data-t="ko"]');assert.match(await p.textContent('#toBody'),/goes straight through/);
  const win=async()=>{await p.click('#toBody [data-p].primary');const w=(await G(p)).names[0];await typeScore(p,40);await next(p);assert.equal(await p.textContent('#bNext'),'Save the result');return w};
  const w1=await win();await next(p);assert.ok(await p.isVisible('#tosheet'));assert.match(await p.textContent('#toBody'),new RegExp(w1.replace(/[*()<>?"=.]/g,'\\$&')+' won'));
  await p.click('#toBody [data-u]');await p.click('#toBody [data-u]');assert.ok(!(await p.locator('#toBody [data-u]').count()),'back to the start');
  const w2=await win();await next(p);await p.reload();await p.waitForFunction(()=>window.__dbg?.G);await p.click('#bMenu');await p.click('#bTour2');assert.match(await p.textContent('#toBody'),/Next match/);
  const w3=await win();await next(p);const t=await p.textContent('#toBody');assert.ok(t.startsWith(w3+' wins the tournament!'),t);assert.equal(await p.locator('#toBody table tr').count(),4);
  assert.equal(await p.evaluate(()=>window.__pwned),undefined);await p.click('#toBody [data-e]');await p.click('#toBody [data-e]');await p.waitForTimeout(950);assert.match(await p.textContent('#bNext'),/Rematch/);
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('everyone plays everyone: undo after saving, and the table',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await guests(p,['*A','*B','*C']);await p.selectOption('#oStart','custom');await p.fill('#oCustom','40');await p.click('#bTour');await p.click('#toBody [data-t="rr"]');
  await p.click('#toBody [data-p].primary');const [a]=(await G(p)).names;await typeScore(p,40);await next(p);await next(p);assert.match(await p.textContent('#toBody table'),/\+1/);
  await p.click('#toClose');await p.click('#bUndo');assert.ok(!(await G(p)).over);await p.click('#bUndo');await typeScore(p,20);await next(p);await typeScore(p,40);await next(p);await next(p);
  const row=await p.textContent('#toBody table tr:nth-child(2)');assert.ok(!row.includes(a),'the corrected result counts: '+row);assert.match(row,/110\+1/);
  assert.deepEqual(p.errors,[]);await p.context().close()});

const total=async(p,v)=>{for(const k of String(v))await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]')};
test('one 3-dart total per turn: set once, OK starts the next turn, undo, bust and checkout',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sEntry','total');await guests(p,['*Ann','*Bo']);
  await p.selectOption('#oStart','custom');await p.fill('#oCustom','161');await p.click('#bNew');
  assert.ok(await p.isVisible('#manual #tsKeys'));for(const id of ['#keypad','#keyrow','#board','#bType','#bMiss'])assert.ok(!(await p.isVisible(id)),id+' hidden');
  await total(p,60);assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[1,[101,161]],'no question, next player');assert.match(await p.textContent('#tsMsg'),/Ann: 60, 101 left/);
  await p.click('#tsKeys [data-k="ok"]');assert.equal((await G(p)).cur,1,'a double tap on OK does not skip a player');
  await total(p,179);assert.match(await p.textContent('#tsMsg'),/isn't possible/);assert.equal((await G(p)).cur,1);for(let i=0;i<3;i++)await p.click('#tsKeys [data-k="del"]');
  await total(p,0);assert.deepEqual((await G(p)).rem,[101,161]);assert.equal((await G(p)).cur,0,'0 is a real score');
  await p.click('#bUndo');assert.equal((await G(p)).cur,1);await total(p,26);assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[0,[101,135]],'undo, then type it again');
  await p.reload();await p.waitForFunction(()=>window.__dbg?.G);assert.ok(await p.isVisible('#manual #tsKeys'),'remembered');
  await total(p,61);assert.ok(await p.isVisible('#tsAsk'));assert.ok(!(await p.isVisible('#tsOk')));await p.click('#tsDbl [data-v="1"]');assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[1,[40,135]],'one tap answers');
  for(const k of '35')await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#bNext');assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[0,[40,100]],'Next saves what was typed');
  await total(p,41);if(await p.isVisible('#tsAsk'))await p.click('#tsDbl [data-v="0"]');assert.match(await p.textContent('#tsMsg'),/Ann: bust, still 40/);
  await total(p,45);await total(p,40);await p.click('#tsUsed [data-v="1"]');await p.click('#tsOk');
  assert.ok((await G(p)).over);assert.match(await p.textContent('#banner'),/Ann wins!/);assert.ok(!(await p.isVisible('#tsKeys')));
  const saved=()=>p.evaluate(()=>{const g=JSON.parse(localStorage.getItem('dartscam_pdata')).games.filter(g=>g.id===__dbg.G.recId);return g.map(g=>g.players.map(q=>q.won))});
  assert.deepEqual(await saved(),[[true,false]]);await p.click('#bUndo');await total(p,20);await p.click('#tsDbl [data-v="1"]');await total(p,55);await p.click('#tsOk');
  assert.deepEqual(await saved(),[[false,true]],'the corrected winner is the one saved');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('one 3-dart total: other games use the keypad, the computer plays on, and it fits every screen',{skip},async()=>{
  for(const size of [{width:360,height:740},{width:390,height:844},{width:844,height:390},{width:1280,height:800},{width:800,height:1280}]){
    const p=await page({size});await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sEntry','total');await p.click('#bNew');
    const fit=await p.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth+1,document.querySelector('#tsKeys [data-k="ok"]').getBoundingClientRect().bottom<=innerHeight]);
    if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/total-${size.width}x${size.height}.png`});
    assert.deepEqual(fit,[true,true],`${size.width}x${size.height}`);assert.deepEqual(p.errors,[]);await p.context().close()}
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sEntry','total');await p.selectOption('#gMode','cricket');await p.click('#bNew');
  assert.ok(await p.isVisible('#keypad'));assert.ok(!(await p.isVisible('#tsKeys')));
  await openSetup(p);await p.selectOption('#gMode','x01');await guests(p,['*Ann']);await p.click('#pBot');await p.click('#bNew');await total(p,60);
  await p.waitForFunction(()=>__dbg.G.s.cur===0&&__dbg.G.hist.length===2,null,{timeout:12000});await total(p,45);assert.equal((await G(p)).rem[0],396);
  await openSetup(p);await p.selectOption('#sEntry','dart');await p.click('#bBack');assert.ok(await p.isVisible('#keypad'));await p.waitForFunction(()=>__dbg.G.s.cur===0,null,{timeout:12000});await typeScore(p,26);assert.match(await p.textContent('#turn'),/Typed: 26/);
  assert.deepEqual(p.errors,[]);await p.context().close()});

const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/${n}.png`})};
const bg=(p,sel)=>p.$eval(sel,e=>getComputedStyle(e).backgroundImage);
test('avatars and photos: pick, show on the scoreboard, swap, and gone when the player is removed',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await guests(p,['Ava','Ben','*Gus']);await p.click('#pBot');await p.click('#bNew');
  const faces=()=>p.$$eval('#players .av',a=>a.map(e=>e.dataset.a));assert.deepEqual(await faces(),['A','B','G','🤖'].map((x,i)=>i===2?'*':x));
  await p.click('#bMenu');await p.click('#hPlayers');await p.click('.plist button:has-text("Ava")');await p.click('.editP summary');await p.click('#pAv [data-a="🦁"]');assert.equal((await faces())[0],'🦁');
  const png=await p.screenshot();await p.setInputFiles('#pPhoto',{name:'me.png',mimeType:'image/png',buffer:png});await p.waitForSelector('#pPhotoX');
  assert.match(await bg(p,'#players .av'),/^url\("data:image\/jpeg/);await shot(p,'photo-manage');
  const saved=async()=>(await (await p.request.get(T.base+'api/data')).json()).players.find(q=>q.name==='Ava');await p.waitForTimeout(400);let a=await saved();assert.match(a.photo,/^data:image\/jpeg/);assert.equal(a.avatar,'');
  await p.click('#bBack');await shot(p,'photo-play');
  const q=await page();await q.waitForTimeout(500);assert.match(await bg(q,'#pAll button:has-text("Ava") .av'),/^url\("data:image\/jpeg/,'on another device');await shot(q,'photo-picker');assert.deepEqual(q.errors,[]);await q.context().close();
  await p.click('#bMenu');await p.click('#hPlayers');await p.click('.plist button:has-text("Ava")');await p.setInputFiles('#pPhoto',{name:'x.jpg',mimeType:'image/jpeg',buffer:Buffer.from('not a photo')});await p.waitForFunction(()=>/could not be used/.test(document.getElementById('toast').textContent));
  if(!(await p.isVisible('#profDel')))await p.click('.editP summary');await p.click('#profDel');await p.click('#profDel');await p.waitForTimeout(400);a=await saved();assert.equal(a.hidden,true);assert.equal(a.photo,'');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('avatars fit the scoreboard on every screen and in teams and Cricket',{skip},async()=>{
  for(const [i,size] of [{width:360,height:740},{width:844,height:390},{width:1280,height:800}].entries()){
    const p=await page({size});await p.selectOption('#devMode','solo-nocam');await guests(p,['*Al','*Bo','*Cy','*Di']);if(i)await p.check('#oTeam');await p.click('#bNew');
    const bad=await p.evaluate(()=>[...document.querySelectorAll('#players .pl')].filter(c=>{const a=c.querySelector('.av').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(c.querySelector('b'));const b=r.getBoundingClientRect(),o=c.getBoundingClientRect();r.selectNodeContents(c.querySelector('span'));return a.left<b.right||a.bottom>o.bottom||[...r.getClientRects()].some(n=>n.right>a.left+1&&n.bottom>a.top+3)}).length);await shot(p,`avatars-${size.width}`);
    assert.equal(bad,0,`the avatar covers the score or name at ${size.width}`);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await openSetup(p);await p.selectOption('#gMode','cricket');await p.click('#bNew');assert.equal(await p.locator('#players th .av').count(),i?2:4);assert.deepEqual(p.errors,[]);await p.context().close()}});

test('family PIN: asked once, wrong PIN, not now, and two phones link after it',{skip},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-pin-')),s=await startServer(dir,0,{DARTS_PIN:'482915'}),base=`http://127.0.0.1:${s.port}/`;t.after(async()=>{await s.stop();fs.rmSync(dir,{recursive:true,force:true})});
  const p=await page({base});await p.waitForSelector('#pinsheet:not([hidden])');await shot(p,'pin');
  await p.fill('#pinIn','111111');await p.click('#pinOk');await p.waitForFunction(()=>/not right/.test(document.getElementById('pinMsg').textContent));
  await p.click('#pinSkip');await p.fill('#pNew','Early');await p.click('#pAdd');await p.waitForTimeout(300);assert.ok(await p.locator('#pinsheet').isHidden(),'not asked again after Not now');
  await home(p);await p.click('#hPlayers');assert.match(await p.textContent('#profSync'),/needs the family PIN/);await p.click('#bPin');await p.fill('#pinIn','482915');await p.click('#pinOk');await p.waitForSelector('#pinsheet',{state:'hidden'});await p.waitForTimeout(400);
  assert.deepEqual((await (await p.request.get(base+'api/data')).json()).players.map(q=>q.name),['Early'],'players added before the PIN are sent after it');
  await p.reload();await p.waitForTimeout(700);assert.ok(await p.locator('#pinsheet').isHidden(),'remembered');
  const pair=async role=>{const q=await page({base});await q.waitForSelector('#pinsheet:not([hidden])');await q.fill('#pinIn','482915');await q.press('#pinIn','Enter');await q.waitForSelector('#pinsheet',{state:'hidden'});if(!(await q.isVisible('#devMode')))await q.click('#hChange');await q.selectOption('#devMode',role);await q.fill('#lRoom','PINROOM');await q.click('#bLink');return q};
  const b=await pair('board'),c=await pair('cam');for(const q of [b,c])await q.waitForFunction(()=>/linked ✓/.test(document.getElementById('net').textContent),null,{timeout:15000});
  for(const q of [p,b,c]){assert.deepEqual(q.errors,[]);await q.context().close()}});

// A pretend microphone: window.hear('60') is what the browser would report. It also acts out the caller's voice.
const fakeMic=()=>{let live=null;window.micStarts=0;
  window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.micStarts++;live=this}abort(){if(live===this)live=null;setTimeout(()=>this.onend?.(),0)}stop(){this.abort()}};
  window.micLive=()=>!!live;window.hear=(...t)=>{const r=live;if(!r)return false;live=null;r.onresult({results:[Object.assign(t.map(transcript=>({transcript})),{isFinal:true})]});r.onend?.();return true};
  window.half=(final,...t)=>{const r=live;r.onresult({results:[Object.assign(t.map(transcript=>({transcript,confidence:0})),{isFinal:final})]})};
  window.micFail=k=>{const r=live;live=null;if(k)r.onerror({error:k});r.onend?.()};
  window.spoken=[];let talk=null;Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],get speaking(){return !!talk},speak(u){if(!u.text)return;window.spoken.push(u.text);talk=u;setTimeout(()=>{talk=null;u.onend?.()},window.talkFor||30)},cancel(){}}})};
const hear=async(p,...t)=>{await p.waitForFunction(()=>micLive(),null,{timeout:6000});console.log('HEAR',t.join(),await p.evaluate(t=>hear(...t),t),JSON.stringify(await p.evaluate(()=>({sp:window.spoken,ask:!document.getElementById('tsAsk').hidden,sheet:!document.getElementById('tsheet').hidden}))))};

test('saying scores hands-free: totals, darts, undo, questions, and not hearing the caller',{skip},async()=>{
  const p=await page({init:fakeMic});await p.selectOption('#devMode','solo-nocam');assert.equal(await p.inputValue('#sMic'),'off');await p.selectOption('#sEntry','total');await p.selectOption('#sMic','on');await guests(p,['*Ann','*Bo']);
  await p.selectOption('#oStart','201');await p.click('#bNew');await p.waitForTimeout(500);assert.equal(await p.evaluate(()=>micStarts),0,'never on until tapped');
  await p.click('#bMic');await shot(p,'voice-on');await hear(p,'what time is it');assert.equal((await G(p)).cur,0,'chatter is ignored');
  await p.evaluate(()=>window.talkFor=1200);await hear(p,'60');assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[1,[141,201]]);
  await p.waitForTimeout(500);assert.ok(!(await p.evaluate(()=>micLive())),'off while the caller speaks');await p.waitForFunction(()=>micLive());await p.evaluate(()=>window.talkFor=30);
  await hear(p,'179','119');assert.deepEqual((await G(p)).rem,[141,82],'the next guess is used when the first is impossible');
  await hear(p,'undo');assert.equal((await G(p)).cur,1);await hear(p,'treble 20 20 5');assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[0,[141,116]]);
  await hear(p,'101');if(await p.isVisible('#tsAsk'))await hear(p,'none');assert.deepEqual((await G(p)).rem,[40,116]);
  await hear(p,'26');await hear(p,'0');assert.ok(await p.isVisible('#tsAsk'));await hear(p,'banana');assert.match(await p.textContent('#tsQ2'),/Heard "banana"/);await hear(p,'too');assert.deepEqual([(await G(p)).cur,(await G(p)).rem],[1,[40,90]]);
  await hear(p,'50');if(await p.isVisible('#tsAsk'))await hear(p,'none');await hear(p,'40');await hear(p,'one');assert.ok((await G(p)).over);assert.match(await p.textContent('#banner'),/Ann wins/);
  await p.click('#bMenu');await p.waitForTimeout(400);assert.ok(!(await p.evaluate(()=>micLive())),'off in the menu');assert.deepEqual(p.errors,[]);await p.context().close()});

test('saying scores with a tap: one go each, Cricket darts, and a blocked microphone',{skip},async()=>{
  const p=await page({init:fakeMic});await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sMic','tap');await p.selectOption('#gMode','cricket');await p.click('#bNew');
  await p.click('#bMic');await shot(p,'voice-tap');await hear(p,'treble 20, 19');assert.deepEqual((await G(p)).turn,['T20','19']);await p.waitForTimeout(500);assert.ok(!(await p.evaluate(()=>micLive())),'one go');
  await p.click('#bMic');await hear(p,'60');assert.match(await p.textContent('#toast'),/Heard "60"/);await p.click('#bMic');await hear(p,'5 5');assert.match(await p.textContent('#toast'),/too many/);
  await p.click('#bMic');await p.waitForFunction(()=>micLive());await p.evaluate(()=>micFail());assert.match(await p.textContent('#toast'),/didn't hear/);
  await p.click('#bMic');await p.waitForFunction(()=>micLive());await p.evaluate(()=>micFail('not-allowed'));assert.match(await p.textContent('#toast'),/blocked/);assert.equal(await p.getAttribute('#bMic','aria-pressed'),'false');
  await openSetup(p);await p.selectOption('#gMode','x01');await p.click('#bNew');await p.click('#bMic');await hear(p,'one hundred and forty');assert.match(await p.textContent('#turn'),/Typed: 140/);
  await p.waitForFunction(()=>!document.getElementById('toast').textContent);
  for(const size of [{width:360,height:740},{width:844,height:390}]){await p.setViewportSize(size);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#bNext').getBoundingClientRect().bottom<=innerHeight),'fits')}
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('trophies: shown when the game ends and on the player page; undo takes them back',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await guests(p,['Trudy','*Bo']);await p.selectOption('#oStart','201');await p.click('#bNew');
  await typeScore(p,140);await next(p);await typeScore(p,5);await next(p);assert.ok(!(await p.isVisible('#won')));await typeScore(p,61);await next(p);
  assert.match(await p.textContent('#won'),/First win.*First ton.*Big hitter.*Tidy finish/);await shot(p,'trophy-won');await p.click('#bUndo');assert.ok(!(await p.isVisible('#won')));await typeScore(p,61);await next(p);
  await p.click('#bMenu');await p.click('#hPlayers');await p.waitForTimeout(300);assert.match(await p.textContent('.plist button:has-text("Trudy")'),/4 trophies/);await p.click('.plist button:has-text("Trudy")');
  assert.equal(await p.locator('#tro>div:not(.no)').count(),4);await p.locator('#tro').scrollIntoViewIfNeeded();await shot(p,'trophies');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(p.errors,[]);await p.context().close()});

test('play against your own recent form, keep it in a rematch, and beat it',{skip},async()=>{
  const p=await page(),g=i=>({id:'gFORM00'+i,date:`2026-12-1${i}T10:00:00Z`,mode:'x01',title:'501 · double out',done:true,upd:1,turns:[],players:[{pid:'pFay0001',name:'Fay',won:true,pts:501,darts:36}]});
  await p.request.post(T.base+'api/sync',{data:{players:[{id:'pFay0001',name:'Fay',created:'2026-12-17',upd:1}],games:[g(1),g(2),g(3)]}});await p.reload();await p.waitForTimeout(500);if(await p.isVisible('#bMenu'))await p.click('#bMenu');
  await p.selectOption('#devMode','solo-nocam');if(!(await p.isVisible('#pBot'))){await openSetup(p);}while(await p.locator('#pSel button').count())await p.click('#pSel button >> nth=0');await p.click('#pAll button:has-text("Fay")');
  assert.match(await p.textContent('#pBotL'),/Fay's recent form \(about 42 average\)/);await p.selectOption('#pBotL','f:pFay0001');await p.click('#pBot');await p.click('#pBot');await shot(p,'form-pick');await p.selectOption('#oStart','custom');await p.fill('#oCustom','40');await p.click('#bNew');
  assert.deepEqual((await G(p)).names,['Fay',"Fay's form"]);assert.ok(await p.evaluate(()=>__dbg.G.bots[1]>4&&__dbg.G.bots[1]<5));await typeScore(p,40);await next(p);assert.match(await p.textContent('#won'),/Better than yourself/);
  await p.waitForTimeout(400);const s=(await (await p.request.get(T.base+'api/data')).json()).games.find(x=>x.players.some(q=>q.form));assert.equal(s.players[1].form,'pFay0001');assert.ok(s.players[1].bot%1,'a level between two');
  await next(p);assert.equal(await p.evaluate(()=>__dbg.G.form["Fay's form"]),'pFay0001');await p.click('#bMenu');await p.click('#bPlayers');await p.click('#psDone');assert.ok(await p.evaluate(()=>!!__dbg.G.form));
  await p.click('#hPlayers');await p.click('.plist button:has-text("Fay")');assert.match(await p.textContent('#selfRec'),/won 1 of 1/);assert.deepEqual(p.errors,[]);await p.context().close()});

test('Gotcha, Bermuda and Hammer Cricket on every screen, and they fit',{skip},async()=>{
  for(const size of [{width:360,height:740},{width:844,height:390},{width:1280,height:800}]){const p=await page({size});await p.selectOption('#devMode','solo-nocam');await p.selectOption('#gMode','gotcha');await guests(p,['*Al']);await p.click('#bNew');assert.match(await p.textContent('#toast'),/at least 2/);
    await guests(p,['*Al','*Bo','*Cy']);assert.ok(await p.isVisible('#oGoal'));
    for(const m of ['gotcha','bermuda','hammer']){await p.selectOption('#gMode',m);await p.click('#bNew');await p.evaluate(()=>__dbg.throw(20,1));await shot(p,`${m}-${size.width}`);
      const o=await p.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth+1,document.querySelector('#bNext').getBoundingClientRect().bottom<=innerHeight]);assert.deepEqual(o,[true,true],m+size.width);await next(p);assert.equal((await G(p)).cur,1);await openSetup(p)}
    assert.deepEqual(p.errors,[]);await p.context().close()}});

test('the address follows the menu: reload, Back and links open the same page, filters included',{skip},async()=>{
  const p=await page();const P=(id,name)=>({id,name,created:'2026-12-17',hidden:false,upd:1}),g=i=>({id:'gLINK00'+i,date:'2026-12-17T10:0'+i+':00Z',mode:'x01',title:'501',done:true,upd:1,turns:[],players:[{pid:'pLia001',name:'Lia',won:true,pts:501,darts:18},{pid:'pMax001',name:'Max',won:false,pts:400,darts:18}]});
  await p.request.post(T.base+'api/sync',{data:{players:[P('pLia001','Lia'),P('pMax001','Max')],games:[1,2,3,4,5,6,7].map(g)}});await p.click('#bNew');await p.reload();await p.waitForTimeout(500);
  const at=()=>p.evaluate(()=>location.hash);assert.equal(await at(),'');await p.click('#bMenu');await p.click('#hPlayers');await p.click('.plist button:has-text("Lia")');await p.selectOption('#fMode','x01');assert.equal(await at(),'#/players/pLia001?game=x01');
  await p.reload();await p.waitForSelector('#fMode');assert.equal(await p.inputValue('#fMode'),'x01','filters are kept');assert.equal(await p.locator('#profBody tr[data-g]').count(),5);await p.click('[data-more="games"]');assert.equal(await p.locator('#profBody tr[data-g]').count(),7);
  await p.focus('tr[data-g] a');await p.keyboard.press('Enter');assert.match(await at(),/^#\/games\/gLINK007/);assert.ok(await p.isVisible('#gDel'));
  await p.goBack();await p.waitForSelector('#fMode');assert.ok(await p.isVisible('h2:has-text("Lia")'));await p.click('#bBack');assert.equal(await at(),'');assert.ok(await p.isVisible('#players'));
  await p.goto(T.base+'#/games/gNOPE999');await p.reload();await p.waitForTimeout(500);assert.ok(await p.isVisible('h2:has-text("Game history")'),'an unknown game shows the list');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('pop-ups: one at a time, Escape closes, the page behind is out of reach, messages show over the menu',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.click('#bNew');await typeScore(p,60);await next(p);await p.click('#bMenu');
  await p.click('#bCard');assert.ok(await p.evaluate(()=>document.querySelector('main').inert&&document.getElementById('csheet').contains(document.activeElement)));
  await p.click('#csBody [data-j]');assert.ok(!(await p.isVisible('#csheet'))&&await p.isVisible('#esheet'));await p.keyboard.press('Escape');assert.ok(await p.isVisible('#csheet')&&!(await p.isVisible('#esheet')));
  await p.keyboard.press('Escape');assert.equal(await p.locator('[role=dialog]:visible').count(),0);assert.deepEqual(await p.evaluate(()=>[document.querySelector('main').inert,document.activeElement.id]),[false,'bCard'],'focus goes back');
  await openSetup(p);await p.selectOption('#gMode','killer');while(await p.locator('#pSel button').count())await p.click('#pSel button >> nth=0');await p.click('#bNew');assert.ok(await p.isVisible('#toast'),'the reason is seen in the menu');
  assert.deepEqual(p.errors,[]);await p.context().close()});

test('by hand: everything fits without scrolling, a missed dart can be placed on the board, and the end screen has no keypad',{skip},async()=>{
  const q=await page();await q.selectOption('#devMode','solo-nocam');
  for(const mode of ['x01','cricket']){await openSetup(q);await q.selectOption('#gMode',mode);await q.click('#bNew');
    for(const [width,height] of [[360,740],[390,844],[768,1024],[844,390],[1024,768],[1280,800],[1440,900]]){await q.setViewportSize({width,height});
      assert.deepEqual(await q.evaluate(()=>[document.documentElement.scrollWidth<=innerWidth,document.documentElement.scrollHeight<=innerHeight+1]),[true,true],`${mode} ${width}x${height}`)}}
  assert.deepEqual(q.errors,[]);await q.context().close();
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#oStart','101');await p.selectOption('#oOut','straight');await p.click('#bNew');
  await p.click('#turn .chip.add');await p.click('#shBoard');assert.ok(await p.isVisible('#board'));await p.click('#board');assert.deepEqual((await G(p)).turn,['Bull']);assert.ok(!(await p.isVisible('#board')));
  await p.click('#bUndo');await typeScore(p,101);await next(p);for(const id of ['#keypad','#turn','#bMiss'])assert.ok(!(await p.isVisible(id)),id);assert.ok(await p.isVisible('#statsT'));assert.deepEqual(p.errors,[]);await p.context().close()});

test('the first menu page plays the last game again, guards the game being played, and opens every other game',{skip},async()=>{
  const p=await page();await p.selectOption('#devMode','solo-nocam');await p.selectOption('#oStart','101');await p.selectOption('#oOut','straight');await p.click('#bNew');
  await p.click('#bMenu');assert.equal(await p.evaluate(()=>location.hash),'#/menu');assert.equal(await p.textContent('#heroT'),'101');assert.match(await p.textContent('#heroP'),/Player 1.*Player 2/s);assert.equal(await p.textContent('#hPlay'),'Play');await p.click('#bBack');
  await typeScore(p,60);const id=await p.evaluate(()=>__dbg.G.gid);await p.click('#bMenu');await p.click('#hPlay');assert.equal(await p.evaluate(()=>__dbg.G.gid),id,'one tap does not end the game');assert.match(await p.textContent('#hPlay'),/Tap again/);
  await p.click('#bBack');await next(p);await typeScore(p,101);await next(p);assert.ok((await G(p)).over);await p.reload();await p.waitForFunction(()=>window.__dbg?.G);
  assert.ok(await p.isVisible('#home'),'a finished game opens on the menu');await p.click('#hPlay');const g=await G(p);assert.deepEqual([g.over,g.rem],[false,[101,101]]);
  await p.click('#bMenu');assert.equal(await p.locator('#homeGames button').count(),await p.locator('#gMode option').count());await p.click('#homeGames [data-mode="bermuda"]');assert.equal(await p.inputValue('#gMode'),'bermuda');assert.equal(await p.evaluate(()=>location.hash),'#/setup');
  await p.goBack();assert.ok(await p.isVisible('#home'));await p.click('#hPlay');assert.equal(await p.evaluate(()=>__dbg.G.mode),'bermuda');assert.deepEqual(p.errors,[]);await p.context().close()});

// Phones sometimes go quiet on us in two ways: the listener stops without saying so, or the caller's voice is reported as still speaking for ever.
const handsFree=async()=>{const p=await page({init:fakeMic});await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sEntry','total');await p.selectOption('#sMic','on');await guests(p,['*Ann','*Bo']);await p.click('#bNew');await p.click('#bMic');return p};
test('voice: a listener that goes silent is replaced by itself',{skip},async()=>{
  const p=await handsFree();await p.waitForFunction(()=>micLive());const n=await p.evaluate(()=>micStarts);await p.waitForFunction(n=>micStarts>n,n,{timeout:16000});await hear(p,'60');assert.deepEqual((await G(p)).rem,[441,501]);assert.deepEqual(p.errors,[]);await p.context().close()});
test('voice: the caller being stuck on "speaking" does not stop the listening',{skip},async()=>{
  const p=await handsFree();await p.evaluate(()=>window.talkFor=1e9);await hear(p,'60');await p.waitForFunction(()=>micLive(),null,{timeout:12000});await p.evaluate(()=>hear('45'));assert.deepEqual((await G(p)).rem,[441,456]);assert.deepEqual(p.errors,[]);await p.context().close()});

test('voice: darts at a double, asked aloud, waiting for the answer, or said with the score',{skip},async()=>{
  const p=await handsFree(),spoken=()=>p.evaluate(()=>window.spoken.join('|')),off=async id=>{await openSetup(p);await p.uncheck(id);await p.click('#bBack')};
  await openSetup(p);await shot(p,'voice-settings');for(const id of ['#sAskDbl','#sSayDbl'])assert.ok(await p.isChecked(id));await p.selectOption('#oStart','custom');await p.fill('#oCustom','100');await p.click('#bNew');
  await hear(p,'60');assert.match(await spoken(),/How many darts at a double\?$/);const asked=async()=>(await p.evaluate(()=>window.spoken)).filter(x=>/how many darts at a double/i.test(x));await p.waitForTimeout(8500);assert.equal((await asked()).length,1);
  await p.waitForFunction(()=>/^\*Ann, how many darts at a double\?$/.test(window.spoken.at(-1)),null,{timeout:4000});await p.waitForTimeout(11500);assert.equal((await asked()).length,2,'one reminder');assert.ok(await p.isVisible('#tsAsk'),'it waits');assert.equal((await G(p)).cur,0);
  await hear(p,'banana');assert.match(await spoken(),/Sorry, how many\?$/);await hear(p,'two darts');assert.deepEqual((await G(p)).rem,[40,100]);const datt=i=>p.evaluate(i=>__dbg.G.s.players[i].datt,i);assert.equal(await datt(0),2);
  const n=(await spoken()).split('double?').length;await hear(p,'62 darts at a double');assert.deepEqual((await G(p)).rem,[40,40]);assert.equal(await datt(1),2);assert.equal((await spoken()).split('double?').length,n,'not asked');
  await hear(p,'20 one at a double');assert.deepEqual((await G(p)).rem,[20,40]);assert.equal(await datt(0),3);
  await hear(p,'40');assert.match(await spoken(),/How many darts to check out\?$/);await hear(p,'three');assert.match(await spoken(),/How many at a double\?$/);await hear(p,'two');assert.ok((await G(p)).over);assert.deepEqual(await p.evaluate(()=>[__dbg.G.hist.at(-1).turn[0].used,__dbg.G.hist.at(-1).turn[0].datt]),[3,2]);
  await openSetup(p);await p.uncheck('#sAskDbl');await p.uncheck('#sSayDbl');await p.click('#bNew');const m=await spoken();await hear(p,'60 two darts at a double');assert.equal((await G(p)).cur,0,'switched off');assert.ok(!(await p.isVisible('#tsAsk')));
  await hear(p,'60');assert.ok(await p.isVisible('#tsAsk'));assert.equal(await spoken(),m,'asked on the screen only');await hear(p,'none');assert.equal((await G(p)).cur,1);assert.deepEqual(p.errors,[]);await p.context().close()});
test('voice: tapping once is enough to answer the question too',{skip},async()=>{
  const p=await handsFree();await openSetup(p);await p.selectOption('#sMic','tap');await p.selectOption('#oStart','custom');await p.fill('#oCustom','100');await p.click('#bNew');await p.click('#bMic');await hear(p,'60');await p.waitForFunction(()=>micLive());await p.evaluate(()=>micFail());await hear(p,'one');
  assert.equal((await G(p)).cur,1);await p.waitForTimeout(600);assert.ok(!(await p.evaluate(()=>micLive())));assert.deepEqual(p.errors,[]);await p.context().close()});
test('voice: no internet says so and keeps trying',{skip},async()=>{
  const p=await handsFree();for(let i=0;i<3;i++){await p.waitForFunction(()=>micLive(),null,{timeout:9000});await p.waitForTimeout(800);await p.evaluate(()=>micFail('network'))}
  assert.match(await p.textContent('#toast'),/needs the internet/);await hear(p,'60');assert.deepEqual((await G(p)).rem,[441,501]);assert.deepEqual(p.errors,[]);await p.context().close()});

test('voice: short words, half heard, misheard or repeated',{skip},async()=>{
  const p=await handsFree(),half=async(f,...t)=>{await p.waitForFunction(()=>micLive());await p.evaluate(([f,t])=>half(f,...t),[f,t])},rem=async()=>(await G(p)).rem;
  await half(false,'six');assert.deepEqual(await rem(),[501,501]);await p.evaluate(()=>micFail());assert.deepEqual(await rem(),[495,501],'used when the listener stops');
  await half(true,'one');await half(true,'one hundred and forty');assert.deepEqual(await rem(),[495,501],'Android calls half-heard words final');await p.evaluate(()=>micFail());assert.deepEqual(await rem(),[495,361]);
  await hear(p,'sex');assert.deepEqual(await rem(),[489,361]);await hear(p,'hive','5');assert.deepEqual(await rem(),[489,356]);await hear(p,'score six');assert.deepEqual(await rem(),[483,356]);await hear(p,'5 5');assert.deepEqual(await rem(),[483,351]);
  await half(false,'what');await p.evaluate(()=>micFail());await p.waitForFunction(()=>micLive(),null,{timeout:1000});await hear(p,'9');assert.deepEqual(await rem(),[474,351]);assert.deepEqual(p.errors,[]);await p.context().close()});

test('voice: a score said just after a new game starts counts in that game',{skip},async()=>{
  const p=await handsFree();await p.waitForFunction(()=>micLive());
  // a new game while the microphone is still open for the old one, as a quick tap would do
  await p.evaluate(async()=>{const c=id=>document.getElementById(id).click();c('bMenu');(document.getElementById('hSetup').offsetParent?c('hSetup'):c('hChange'));c('bNew');await new Promise(r=>setTimeout(r,20))});
  await hear(p,'60');assert.deepEqual((await G(p)).rem,[441,501]);assert.deepEqual(p.errors,[]);await p.context().close()});
