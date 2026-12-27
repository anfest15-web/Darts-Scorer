// Browser tests for two phones when the wifi misbehaves: nothing thrown may be lost, and nothing may count twice.
'use strict';
const test=require('node:test'),assert=require('assert');
const T=require('./browser.js'),{skip,page,G,home,openSetup}=T;T.setup(false);
const key=(p,n,m)=>p.evaluate(([n,m])=>{__dbg.throw(n,m)},[n,m]);
const turn=(p,want)=>p.waitForFunction(w=>JSON.stringify(__dbg.G.turn.map(t=>t.label))===w,JSON.stringify(want),{timeout:15000});
const linked=p=>p.waitForFunction(()=>/linked ✓/.test(document.getElementById('net').textContent),null,{timeout:15000});
async function pair(room){const board=await page({role:'board',room});await board.click('#bNew');const cam=await page({role:'cam',room});await linked(cam);await linked(board);return{board,cam}}
const done=async(...ps)=>{for(const p of ps){assert.deepEqual(p.errors,[]);await p.context().close()}};

test('darts thrown while the camera phone is offline arrive when it is back, once each',{skip},async()=>{
  const {board,cam}=await pair('drop1');await key(cam,20,3);await turn(board,['T20']);
  await cam.evaluate(()=>__dbg.cutWifi(true));await key(cam,19,1);await key(cam,18,2);
  assert.deepEqual((await G(cam)).turn,['T20','19','D18'],'the camera phone keeps count by itself');assert.deepEqual((await G(board)).turn,['T20']);
  await cam.evaluate(()=>__dbg.cutWifi(false));await turn(board,['T20','19','D18']);await turn(cam,['T20','19','D18']);await done(board,cam)});

test('a whole turn and the next player\'s dart, all offline',{skip},async()=>{
  const {board,cam}=await pair('drop2');await cam.evaluate(()=>__dbg.cutWifi(true));
  for(let i=0;i<3;i++)await key(cam,20,1);await cam.evaluate(()=>__dbg.next());await key(cam,5,1);assert.equal((await G(cam)).cur,1);
  await cam.evaluate(()=>__dbg.cutWifi(false));await turn(board,['5']);const g=await G(board);assert.deepEqual([g.cur,g.rem[0]],[1,441]);await done(board,cam)});

test('the scoreboard goes away and comes back mid-game',{skip},async()=>{
  const {board,cam}=await pair('drop3');await key(cam,20,3);await turn(board,['T20']);
  await board.goto('about:blank');await cam.waitForFunction(()=>/not linked/.test(document.getElementById('net').textContent));await key(cam,7,1);
  await board.goto(T.base);await turn(board,['T20','7']);await turn(cam,['T20','7']);await done(board,cam)});

test('scores typed on the scoreboard during a drop win over the camera\'s old darts',{skip},async()=>{
  const {board,cam}=await pair('drop4');await cam.evaluate(()=>__dbg.cutWifi(true));await key(cam,1,1);
  await T.typeScore(board,100);await board.click('#bNext');await cam.evaluate(()=>__dbg.cutWifi(false));
  await cam.waitForFunction(()=>__dbg.G.s.cur===1&&!__dbg.G.turn.length);const g=await G(board);assert.deepEqual([g.cur,g.rem[0],g.turn],[1,401,[]]);await done(board,cam)});

test('both phones tapping Next together only moves on once',{skip},async()=>{
  const {board,cam}=await pair('next1');for(let i=0;i<3;i++)await key(cam,20,1);await turn(board,['20','20','20']);
  await Promise.all([board.evaluate(()=>__dbg.next()),cam.evaluate(()=>__dbg.next())]);await board.waitForTimeout(600);
  assert.equal((await G(board)).cur,1);assert.equal((await G(cam)).cur,1);
  // the second tap comes just after the first phone's change has already reached the other one
  for(let i=0;i<3;i++)await key(cam,5,1);await turn(board,['5','5','5']);await board.evaluate(()=>__dbg.next());await cam.waitForFunction(()=>__dbg.G.s.cur===0);await cam.evaluate(()=>__dbg.next());
  await board.waitForTimeout(400);assert.equal((await G(board)).cur,0);await done(board,cam)});

test('a server restart: both phones find each other again',{skip},async t=>{
  const srv=await T.startServer(T.tmp),base=`http://127.0.0.1:${srv.port}/`;let again=null;t.after(async()=>{await again?.stop()});
  const board=await page({role:'board',room:'boot',base});await board.click('#bNew');const cam=await page({role:'cam',room:'boot',base});await linked(cam);
  await srv.stop();await cam.waitForFunction(()=>/not linked/.test(document.getElementById('net').textContent));await key(cam,20,3);
  again=await T.startServer(T.tmp,srv.port);await linked(cam);await turn(board,['T20']);await done(board,cam)});

test('two scoreboards with the same room code get a warning',{skip},async()=>{
  const a=await page({role:'board',room:'twice'}),b=await page({role:'board',room:'twice'});
  await a.waitForFunction(()=>/Another scoreboard/.test(document.getElementById('lStat').textContent));await done(a,b)});

test('teams and a tournament match with the camera phone linked',{skip},async()=>{
  const board=await page({role:'board',room:'teams'});for(let i=0;i<2;i++)await board.click('#pSel button >> nth=0');for(const n of ['A1','B1','A2','B2']){await board.fill('#pNew',n);await board.click('#pGuest')}
  await board.selectOption('#oStart','custom');await board.fill('#oCustom','40');await board.check('#oTeam');await board.click('#bNew');const cam=await page({role:'cam',room:'teams'});await linked(cam);await linked(board);
  await cam.waitForFunction(()=>/^A1/.test(document.getElementById('standBar').textContent));await key(cam,5,1);await turn(board,['5']);await cam.evaluate(()=>__dbg.next());
  await board.waitForFunction(()=>/^A2 to throw/.test(document.getElementById('co').textContent));await cam.waitForFunction(()=>/^A2/.test(document.getElementById('standBar').textContent));
  await openSetup(board);await board.uncheck('#oTeam');await board.click('#bTour');await board.click('#toBody [data-t="ko"]');await board.click('#toBody [data-p].primary');
  await cam.waitForFunction(()=>__dbg.G.tour&&__dbg.G.s.players.length===2);await key(cam,20,2);await turn(board,['D20']);await cam.evaluate(()=>__dbg.next());await board.waitForFunction(()=>__dbg.G.s.over);
  await cam.waitForFunction(()=>__dbg.G.s.over);await cam.waitForTimeout(950);await cam.evaluate(()=>__dbg.next());await board.waitForSelector('#tosheet:not([hidden])');assert.match(await board.textContent('#toBody'),/ won/);await done(board,cam)});
