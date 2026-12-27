// Browser tests for playing with someone elsewhere, by invite link.
'use strict';
const test=require('node:test'),assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const T=require('./browser.js'),{skip,page,G,home,openSetup,typeScore,startServer}=T;T.setup(false);
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/${n}.png`})};
const next=async p=>{await p.waitForTimeout(950);await p.click('#bNext')};
const until=(p,f,a)=>p.waitForFunction(f,a,{timeout:20000});
const PIN='482915';
async function server(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-rm-')),s={srv:await startServer(dir,0,{DARTS_PIN:PIN}),dir};s.port=s.srv.port;s.base=`http://127.0.0.1:${s.port}/`;t.after(async()=>{await s.srv.stop();fs.rmSync(dir,{recursive:true,force:true})});return s}
async function host(base,names=['Hanna']){const p=await page({base});await p.waitForSelector('#pinsheet:not([hidden])');await p.fill('#pinIn',PIN);await p.click('#pinOk');await p.waitForSelector('#pinsheet',{state:'hidden'});
  await p.selectOption('#devMode','solo-nocam');await p.selectOption('#sEntry','dart');while(await p.locator('#pSel button').count())await p.click('#pSel button >> nth=0');for(const n of names){await p.fill('#pNew',n);await p.click('#pAdd')}return p}
const invite=async p=>{await p.click('#bInvite');await p.click('#rNew');await p.waitForSelector('#rUrl');return p.inputValue('#rUrl')};
async function guest(url,name,size){const ctx=await T.context({size});const q=await ctx.newPage();q.errors=[];q.on('pageerror',e=>q.errors.push(e.message));await q.goto(url);await q.waitForSelector('#rName');await shot(q,'remote-join');await q.fill('#rName',name);await q.click('#rYes');return q}
const done=async(...P)=>{for(const p of P){assert.deepEqual(p.errors,[]);await p.context().close()}};

test('an invite: join without the PIN, take turns, undo, Cricket next, stats kept by the host',{skip},async t=>{
  const s=await server(t),p=await host(s.base,['Hanna','Gary']);await p.click('#pSel button:has-text("Gary")');const url=await invite(p);await shot(p,'remote-invite');
  const q=await guest(url,'gary',{width:844,height:390});await q.waitForFunction(()=>/Waiting for Hanna/.test(document.getElementById('rBody').textContent));assert.ok(await q.locator('#pinsheet').isHidden(),'no PIN asked');assert.ok(!q.url().includes('join'),'the link is cleared from the address bar');await shot(q,'remote-wait');
  await p.waitForFunction(()=>/Gary/.test(document.getElementById('rBody').textContent));await p.click('#rClose');assert.match(await p.textContent('#pSel'),/Gary \(elsewhere\)/);
  await p.selectOption('#oStart','101');await p.click('#bNew');await until(q,()=>document.getElementById('rsheet').hidden);assert.deepEqual((await G(q)).names,['Hanna','Gary']);
  const st=await q.evaluate(()=>JSON.stringify(__dbg.G));assert.ok(!st.includes('"pid"')&&!/"pids":\[[^\]]/.test(st)&&!st.includes('cid'),'no ids are shared');
  await q.click('#bType');assert.match(await q.textContent('#toast'),/Hanna's turn/);await shot(q,'remote-guest-wait');
  await typeScore(p,60);await next(p);await until(q,()=>__dbg.G.s.cur===1);await p.click('#bType');assert.match(await p.textContent('#toast'),/Gary's turn/);await shot(p,'remote-host-wait');assert.ok(!(await p.isVisible('#tsheet')));
  await q.click('#mT');await q.click('#keypad button:text-is("20")');await until(p,()=>__dbg.G.turn[0]?.label==='T20');await q.click('#bUndo');await until(p,()=>!__dbg.G.turn.length);
  await typeScore(q,45);await until(p,()=>__dbg.G.turn[0]?.v===45);await next(q);await until(p,()=>__dbg.G.s.cur===0);assert.deepEqual((await G(p)).rem,[41,56]);
  await q.click('#bUndo');await until(p,()=>__dbg.G.s.cur===1&&__dbg.G.turn[0]?.v===45);await q.waitForTimeout(400);await next(q);await until(p,()=>__dbg.G.s.cur===0);await until(q,()=>__dbg.G.s.cur===0);
  await q.click('#bMenu');for(const id of ['#gMode','#bNew','#profiles','#bPlayers','#bInvite'])assert.ok(!(await q.isVisible(id)),id+' hidden for a guest');await q.click('#hSetup');assert.ok(await q.isVisible('#sEntry'));await q.click('#bHome');await q.click('#bCard');assert.match(await q.textContent('#csBody'),/Hanna.*60.*Gary.*45/s);await q.click('#csClose');await q.click('#bBack');
  await typeScore(p,41);await next(p);await until(q,()=>__dbg.G.s.over);assert.match(await q.textContent('#banner'),/Hanna wins/);assert.match(await q.textContent('#bNext'),/Hanna starts the next game/);await next(q);assert.ok((await G(q)).over);
  await p.waitForTimeout(400);const d=await (await p.request.get(s.base+'api/data')).json();assert.equal(d.games.length,1);assert.ok(d.games[0].players.every(x=>x.pid),'both saved players keep their stats');assert.equal(d.players.length,2);
  assert.equal((await q.request.get(s.base+'api/data')).status(),401,'the guest cannot see the family data');
  await next(p);await until(q,()=>!__dbg.G.s.over&&__dbg.G.s.players[0].name==='Gary');await typeScore(q,20);await until(p,()=>__dbg.G.turn[0]?.v===20);
  await openSetup(p);await p.selectOption('#gMode','cricket');await p.click('#bNew');await until(q,()=>__dbg.G.mode==='cricket');
  await q.reload();await until(q,()=>__dbg?.G?.mode==='cricket'&&document.getElementById('rsheet').hidden,null);
  await openSetup(p);await p.click('#bInvite');await p.click('#rStop');await p.click('#rStop');await until(q,()=>/ended/.test(document.getElementById('toast').textContent)&&!document.body.classList.contains('guest'));
  await done(p,q)});

test('dropped connections: throws are kept, the host can score for someone offline, and a server restart',{skip},async t=>{
  const s=await server(t),p=await host(s.base),url=await invite(p),q=await guest(url,'Gil');await p.waitForFunction(()=>/Gil/.test(document.getElementById('rBody').textContent));await p.click('#rClose');await p.selectOption('#oStart','301');await p.click('#bNew');await until(q,()=>__dbg.G.own);
  await typeScore(p,60);await next(p);await until(q,()=>__dbg.G.s.cur===1);await s.srv.stop();await until(q,()=>/Not connected/.test(document.getElementById('rline').textContent));
  await typeScore(q,85);await next(q);assert.equal((await G(p)).cur,1);s.srv=await startServer(s.dir,s.port,{DARTS_PIN:PIN});await until(p,()=>__dbg.G.s.cur===0);assert.deepEqual((await G(p)).rem,[241,216],'sent once, when it is back');await until(q,()=>__dbg.G.s.cur===0&&!document.getElementById('rline').textContent);
  await typeScore(p,1);await next(p);await q.close();await until(p,()=>/Gil is offline/.test(document.getElementById('rline').textContent));await shot(p,'remote-offline');await typeScore(p,26);await next(p);assert.deepEqual((await G(p)).rem,[240,190]);
  await p.click('#bMenu');await p.reload();await until(p,()=>__dbg?.G);assert.ok(await p.evaluate(()=>__dbg.G.own?.length===2),'the host can reload');await done(p)});

test('three places, one-total entry, and a guest cannot throw for anyone else',{skip},async t=>{
  const s=await server(t),p=await host(s.base),url=await invite(p),a=await guest(url,'Al'),b=await guest(url,'<img src=x onerror="window.__pwned=1">');await p.waitForFunction(()=>document.querySelectorAll('#rBody .tm').length===2);await p.click('#rClose');await p.selectOption('#oStart','301');await p.click('#bNew');
  await until(b,()=>__dbg.G.own);await openSetup(a);await a.selectOption('#sEntry','total');await a.click('#bBack');await typeScore(p,60);await next(p);await until(a,()=>__dbg.G.s.cur===1);
  await b.evaluate(()=>{const r=JSON.parse(localStorage.getItem('dartscam_rmatch'));const w=new WebSocket(`ws://${location.host}/ws?match=${r.id}`);w.onopen=()=>{for(const o of [{a:'add',t:{n:20,m:3}},{a:'next'},{a:'undo'},{a:'new',mode:'x01'}])w.send(JSON.stringify({type:'act',id:'zz'+o.a,cid:r.cid,gid:__dbg.G.gid,tn:1,...o}))}});await p.waitForTimeout(500);
  assert.deepEqual([(await G(p)).cur,(await G(p)).turn],[1,[]]);for(const k of '45')await a.click(`#tsKeys [data-k="${k}"]`);await a.click('#tsKeys [data-k="ok"]');await until(b,()=>__dbg.G.s.cur===2);assert.deepEqual((await G(p)).rem,[241,256,301]);
  await typeScore(b,26);await next(b);await until(p,()=>__dbg.G.s.cur===0);for(const x of [p,a,b])assert.equal(await x.evaluate(()=>window.__pwned),undefined);
  await b.click('#bMenu');await b.click('#bLeave');await b.click('#bLeave');assert.ok(!(await b.evaluate(()=>document.body.classList.contains('guest'))));await until(p,()=>/has left|offline/.test(document.getElementById('toast').textContent+document.getElementById('rline').textContent));await done(p,a,b)});
