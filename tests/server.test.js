// Integration tests for server.js: starts the real server on a spare port with its own data folder.
// Run from the darts folder:  npm test
'use strict';
const test=require('node:test'),assert=require('assert'),{spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),net=require('net'),http=require('http'),crypto=require('crypto');
const {ROOT}=require('./helpers.js');
const {startServer}=require('./server-helpers.js');

function req(port,method,p,body,headers={}){return new Promise((res,rej)=>{const r=http.request({host:'127.0.0.1',port,method,path:p,headers,agent:false},x=>{const c=[];x.on('data',d=>c.push(d));x.on('end',()=>res({status:x.statusCode,headers:x.headers,text:Buffer.concat(c).toString('utf8')}))});
  r.on('error',rej);if(Array.isArray(body)){(async()=>{for(const b of body){r.write(b);await new Promise(z=>setTimeout(z,20))}r.end()})()}else r.end(body)})}
const J={'Content-Type':'application/json'};
const player=(id,name,upd=1,extra={})=>({id,name,created:'2026-12-17',hidden:false,upd,...extra});
const game=(id,pid,extra={})=>({id,date:'2026-12-17T10:00:00Z',mode:'x01',title:'501',done:true,upd:1,players:[{pid,name:'A',won:true,pts:501,darts:15}],turns:[{p:0,d:['T20','T20','T20'],t:180,r:321}],...extra});

let tmp,srv;
test.before(async()=>{tmp=fs.mkdtempSync(path.join(os.tmpdir(),'darts-test-'));srv=await startServer(tmp)});
test.after(async()=>{await srv?.stop();fs.rmSync(tmp,{recursive:true,force:true})});

test('serves the page and nothing else',async()=>{
  const r=await req(srv.port,'GET','/');assert.equal(r.status,200);assert.match(r.text,/<script id="core">/);assert.equal(r.headers['x-content-type-options'],'nosniff');
  for(const p of ['/server.js','/../server.js','/%2e%2e/server.js','/..%2fserver.js','/darts-data.json','/index.html/../server.js','/etc/passwd','/web/sw.js','/web','/constructor','/__proto__'])
    assert.equal((await req(srv.port,'GET',p)).status,404,p);
  assert.equal((await req(srv.port,'GET','/darts.crt')).status,404,'no certificate when running without https');
  assert.equal((await req(srv.port,'POST','/','x')).status,405);
});

test('serves what a phone needs for the home screen',async()=>{
  const m=await req(srv.port,'GET','/manifest.webmanifest');assert.equal(m.status,200);const j=JSON.parse(m.text);
  for(const i of j.icons){const r=await req(srv.port,'GET',i.src);assert.equal(r.status,200,i.src);assert.equal(r.headers['content-type'],'image/png')}
  const w=await req(srv.port,'GET','/sw.js');assert.match(w.headers['content-type'],/javascript/);assert.equal(w.headers['cache-control'],'no-store');
  assert.match(fs.readFileSync(path.join(__dirname,'..','darts_scorer','Dockerfile'),'utf8'),/COPY web /,'the files are in the Home Assistant image');
});

test('sync saves players and games, and ignores bad ones',async()=>{
  const body=JSON.stringify({players:[player('pAAAA1','Andy'),{id:'../evil',name:'x'},{id:'pBBBB2',name:'   '},player('pCCCC3','<b>Bob</b>',1,{color:'red;x',merged:'../x'})],
    games:[game('gAAAA1','pAAAA1'),{id:'bad id!',players:[{}]},{id:'gTOOMANY',players:Array(9).fill({name:'x'})}]});
  const r=await req(srv.port,'POST','/api/sync',body,J);assert.equal(r.status,200);const d=JSON.parse(r.text);
  assert.deepEqual(d.players.map(p=>p.id).sort(),['pAAAA1','pCCCC3']);
  const bob=d.players.find(p=>p.id==='pCCCC3');assert.equal(bob.color,'');assert.equal(bob.merged,'');assert.equal(bob.name,'<b>Bob</b>','names are stored as text; the page escapes them');
  assert.deepEqual(d.games.map(g=>g.id),['gAAAA1']);assert.equal(d.games[0].turns[0].t,180);
  const saved=JSON.parse(fs.readFileSync(path.join(tmp,'darts-data.json'),'utf8'));assert.equal(saved.games.length,1);
});

test('newer edits win, older ones are ignored, deletes are kept',async()=>{
  await req(srv.port,'POST','/api/sync',JSON.stringify({players:[player('pAAAA1','Andrew',5,{color:'#1f6fd1'})],games:[game('gAAAA1','pAAAA1',{upd:5,deleted:true})]}),J);
  let d=JSON.parse((await req(srv.port,'POST','/api/sync',JSON.stringify({players:[player('pAAAA1','Old name',2)],games:[game('gAAAA1','pAAAA1',{upd:2})]}),J)).text);
  const a=d.players.find(p=>p.id==='pAAAA1');assert.equal(a.name,'Andrew');assert.equal(a.color,'#1f6fd1');assert.equal(d.games[0].deleted,true);
});

test('accented names survive being split across network packets',async()=>{
  const b=Buffer.from(JSON.stringify({players:[player('pJOSE01','José Müller',1)]}),'utf8');const cut=b.indexOf(Buffer.from('é'))+1; // split inside the é
  const r=await req(srv.port,'POST','/api/sync',[b.subarray(0,cut),b.subarray(cut)],J);
  assert.equal(JSON.parse(r.text).players.find(p=>p.id==='pJOSE01').name,'José Müller');
});

test('rejects bad requests without crashing',async()=>{
  assert.equal((await req(srv.port,'POST','/api/sync','{not json',J)).status,400);
  assert.equal((await req(srv.port,'POST','/api/sync','{}',{'Content-Type':'text/plain'})).status,415,'other websites cannot post as plain text');
  const big='{"players":['+'"x",'.repeat(3_000_000)+'"x"]}';const r=await req(srv.port,'POST','/api/sync',big,J).catch(()=>({status:413}));assert.equal(r.status,413);
  assert.equal((await req(srv.port,'GET','/api/nope')).status,404);
  assert.equal((await req(srv.port,'GET','/api/data')).status,200,'still running');
});

test('data survives a restart, and an unreadable file is kept, not overwritten',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-test-'));let s=await startServer(dir);
  await req(s.port,'POST','/api/sync',JSON.stringify({players:[player('pKEEP01','Keep')]}),J);
  await req(s.port,'POST','/api/sync',JSON.stringify({players:[player('pKEEP02','Keep2')]}),J);await s.stop();
  s=await startServer(dir);assert.equal(JSON.parse((await req(s.port,'GET','/api/data')).text).players.length,2);await s.stop();
  fs.writeFileSync(path.join(dir,'darts-data.json'),'{"players":[{"id":"half');// e.g. power cut mid-write by another tool
  s=await startServer(dir);const d=JSON.parse((await req(s.port,'GET','/api/data')).text);
  assert.ok(fs.readdirSync(dir).some(f=>f.startsWith('darts-data.json.unreadable-')),'the broken file is kept aside');
  assert.equal(d.players.length,1,'falls back to the last good copy (.bak)');await s.stop();fs.rmSync(dir,{recursive:true,force:true});
});

// ---- WebSocket relay ----
function wsConnect(port,room){return new Promise((res,rej)=>{const w=new WebSocket(`ws://127.0.0.1:${port}/ws?room=${room}`);w.msgs=[];w.onmessage=e=>w.msgs.push(JSON.parse(e.data));w.onopen=()=>res(w);w.onerror=rej})}
const until=async(f,ms=2000)=>{const t=Date.now();while(!f()){if(Date.now()-t>ms)throw new Error('timed out');await new Promise(r=>setTimeout(r,20))}};
test('phones in the same room hear each other, other rooms do not',async()=>{
  const a=await wsConnect(srv.port,'test1'),b=await wsConnect(srv.port,'TEST1'),c=await wsConnect(srv.port,'other');
  await until(()=>a.msgs.some(m=>m.type==='peers'&&m.n===2));
  a.send(JSON.stringify({type:'act',a:'next'}));await until(()=>b.msgs.some(m=>m.a==='next'));
  await new Promise(r=>setTimeout(r,150));assert.ok(!c.msgs.some(m=>m.a==='next'));assert.ok(!a.msgs.some(m=>m.a==='next'),'no echo to sender');
  const long='x'.repeat(100000);a.send(JSON.stringify({type:'state',pad:long}));await until(()=>b.msgs.some(m=>m.pad?.length===100000));
  b.close();await until(()=>a.msgs.filter(m=>m.type==='peers').at(-1).n===1);a.close();c.close();
});
test('answers a connection check, and says which phones are linked',async()=>{
  const a=await wsConnect(srv.port,'roles&role=board'),b=await wsConnect(srv.port,'roles&role=cam');
  await until(()=>a.msgs.some(m=>m.type==='peers'&&m.cam===1&&m.board===1));b.send('{"type":"ping"}');await until(()=>b.msgs.some(m=>m.type==='pong'));
  assert.ok(!a.msgs.some(m=>m.type==='ping'),'not passed on');a.close();b.close()});
test('oversized or unmasked WebSocket frames are refused',async()=>{
  // raw socket sending an unmasked frame (not a browser) gets dropped
  await new Promise((res,rej)=>{const s=net.connect(srv.port,'127.0.0.1',()=>{s.write(`GET /ws?room=raw HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
    setTimeout(()=>s.write(Buffer.from([0x81,2,0x68,0x69])),100)});let got='';s.on('data',d=>got+=d);s.on('close',res);s.on('error',res);setTimeout(()=>rej(new Error('not closed; got '+JSON.stringify(got.slice(0,60))+' log '+srv.log.slice(-200))),3000)});
  const a=await wsConnect(srv.port,'big');let closed=false;a.onclose=()=>closed=true;a.send('x'.repeat(600*1024));await until(()=>closed);
  assert.equal((await req(srv.port,'GET','/api/data')).status,200,'server still fine');
});

test('dart pictures: saved, served, checked, and only the newest kept',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-pic-')),jpg=n=>Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(200,n)]),I={'Content-Type':'image/jpeg'};
  process.env.MAX_PICS='3';let s=await startServer(dir);
  try{const id=n=>'picture'+n+'0',post=(p,b,h=I)=>req(s.port,'POST','/api/pic/'+p,b,h).then(r=>r.status);
    for(let n=1;n<=4;n++)assert.equal(await post(id(n),jpg(n)),200);
    const g=await req(s.port,'GET','/api/pic/'+id(4));assert.equal(g.status,200);assert.equal(g.headers['content-type'],'image/jpeg');assert.equal(g.headers['x-content-type-options'],'nosniff');
    assert.equal((await req(s.port,'GET','/api/pic/'+id(1))).status,404,'the oldest is gone');assert.equal(fs.readdirSync(path.join(dir,'pics')).length,3);
    assert.equal(await post(id(4),jpg(9)),200);assert.equal(fs.readFileSync(path.join(dir,'pics',id(4)+'.jpg'))[10],4,'a picture is never replaced');
    assert.equal(await post('picture70','<html>'+'x'.repeat(200)),400);assert.equal(await post('picture70',jpg(1),{'Content-Type':'text/plain'}),415);assert.equal(await post('..%2Fdarts-data',jpg(1)),404);
    assert.equal(await req(s.port,'POST','/api/pic/picture70',Buffer.concat([jpg(1),Buffer.alloc(500*1024)]),I).then(r=>r.status).catch(()=>413),413);
    await s.stop();const old=new Date(Date.now()-3*864e5);fs.utimesSync(path.join(dir,'pics',id(2)+'.jpg'),old,old);s=await startServer(dir);
    assert.equal((await req(s.port,'GET','/api/pic/'+id(2))).status,404,'older than 2 days');assert.equal((await req(s.port,'GET','/api/pic/'+id(3))).status,200,'kept over a restart');
  }finally{delete process.env.MAX_PICS;await s.stop();fs.rmSync(dir,{recursive:true,force:true})}});

test('reports its version and stamps it into the page, never cached',async()=>{
  const v=JSON.parse((await req(srv.port,'GET','/api/version')).text).version;assert.equal(v,'dev');
  const r=await req(srv.port,'GET','/');assert.match(r.text,/const APP_VERSION='dev'/);assert.ok(!r.text.includes('__APP_VERSION__'));assert.match(r.headers['cache-control'],/no-store/);
});

// ---- photos and the family PIN ----
const JPG='data:image/jpeg;base64,/9j/'+'A'.repeat(200);
test('photos and avatars are kept, anything else in their place is not',async()=>{
  const ps=[['pPHOTO1',{photo:JPG}],['pPHOTO2',{photo:'data:image/svg+xml;base64,AAAA'}],['pPHOTO3',{photo:JPG+'");x:url("'}],['pPHOTO4',{photo:'data:image/jpeg;base64,'+'A'.repeat(40000)}],['pPHOTO5',{avatar:'🦁'}],['pPHOTO6',{avatar:'<b>'}]].map(([id,x])=>player(id,id,1,x));
  const d=JSON.parse((await req(srv.port,'POST','/api/sync',JSON.stringify({players:ps}),J)).text),g=id=>d.players.find(p=>p.id===id);
  assert.equal(g('pPHOTO1').photo,JPG);for(const i of [2,3,4])assert.equal(g('pPHOTO'+i).photo,'','photo '+i);assert.equal(g('pPHOTO5').avatar,'🦁');assert.equal(g('pPHOTO6').avatar,'')});
const pinDir=()=>fs.mkdtempSync(path.join(os.tmpdir(),'darts-pin-')),enter=(s,pin,h={})=>req(s.port,'POST','/api/pin',JSON.stringify({pin}),{...J,...h});
const cookieOf=r=>r.headers['set-cookie'][0].split(';')[0];
const wsStatus=(port,cookie)=>new Promise((res,rej)=>{const r=http.request({host:'127.0.0.1',port,path:'/ws?room=pin',agent:false,headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':crypto.randomBytes(16).toString('base64'),...(cookie?{Cookie:cookie}:{})}},x=>{x.resume();res(x.statusCode)});r.on('upgrade',(x,sock)=>{sock.destroy();res(101)});r.on('error',rej);r.end()});
test('with a PIN set, nothing private is given out or accepted without it',async t=>{
  const dir=pinDir();let s=await startServer(dir,0,{DARTS_PIN:'482915'});t.after(async()=>{await s.stop();fs.rmSync(dir,{recursive:true,force:true})});
  for(const h of [{},{Cookie:'darts='+'0'.repeat(64)},{Cookie:'darts=482915'}]){
    for(const [m,p,b,ct] of [['GET','/api/data'],['POST','/api/sync',JSON.stringify({players:[player('pEVIL01','Evil')]}),J],['GET','/api/pic/abcdefgh12'],['POST','/api/pic/abcdefgh12','x',{'Content-Type':'image/jpeg'}]]){const r=await req(s.port,m,p,b,{...ct,...h});assert.equal(r.status,401,m+p);assert.ok(!/players/.test(r.text))}}
  assert.equal(await wsStatus(s.port),401);assert.equal((await req(s.port,'GET','/')).status,200,'the page itself still opens');
  assert.deepEqual(JSON.parse((await req(s.port,'GET','/api/version')).text),{version:'dev',pin:true,ok:false});
  assert.equal((await enter(s,'111111')).status,403);assert.equal((await enter(s,{a:1})).status,403);assert.equal((await req(s.port,'POST','/api/pin','null',J)).status,400);assert.equal((await req(s.port,'GET','/api/pin')).status,405);
  const ok=await enter(s,' 482915 ');assert.equal(ok.status,200);assert.match(ok.headers['set-cookie'][0],/HttpOnly; SameSite=Strict$/);assert.ok(!ok.headers['set-cookie'][0].includes('482915'));
  assert.match((await enter(s,'482915',{'X-Forwarded-Proto':'https'})).headers['set-cookie'][0],/; Secure$/);
  const c={Cookie:'other=1; '+cookieOf(ok)};const d=await req(s.port,'GET','/api/data','',c);assert.equal(d.status,200);assert.deepEqual(JSON.parse(d.text).players,[],'nothing got in without the PIN');assert.equal(await wsStatus(s.port,c.Cookie),101);
  await s.stop();s=await startServer(dir,0,{DARTS_PIN:'482915'});assert.equal((await req(s.port,'GET','/api/data','',c)).status,200,'remembered after a restart');
  await s.stop();s=await startServer(dir,0,{DARTS_PIN:'777777'});assert.equal((await req(s.port,'GET','/api/data','',c)).status,401,'a new PIN signs everyone out')});
test('ten wrong PINs block more tries, but not devices already signed in',async t=>{
  const dir=pinDir(),s=await startServer(dir,0,{DARTS_PIN:'482915'});t.after(async()=>{await s.stop();fs.rmSync(dir,{recursive:true,force:true})});
  const c={Cookie:cookieOf(await enter(s,'482915'))};for(let i=0;i<10;i++)assert.equal((await enter(s,'00000'+i)).status,403);
  assert.equal((await enter(s,'482915')).status,429);assert.equal((await req(s.port,'GET','/api/data','',c)).status,200)});

// ---- games by invite ----
const wsMatch=(port,q)=>new Promise((res,rej)=>{const w=new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);w.msgs=[];w.onmessage=e=>w.msgs.push(JSON.parse(e.data));w.onopen=()=>res(w);w.onerror=()=>rej(new Error('refused'))});
test('invites: making one needs the PIN, joining does not, guests reach the host only, and nothing else opens',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'darts-inv-')),J={'Content-Type':'application/json'};let s=await startServer(dir,0,{DARTS_PIN:'482915'});const u=p=>`http://127.0.0.1:${s.port}${p}`,post=(p,b,h={})=>fetch(u(p),{method:'POST',headers:{...J,...h},body:JSON.stringify(b)}),wait=ms=>new Promise(r=>setTimeout(r,ms));
  try{
    assert.equal((await post('/api/match',{})).status,401);const Cookie=(await post('/api/pin',{pin:'482915'})).headers.get('set-cookie').split(';')[0];
    const m=await (await post('/api/match',{},{Cookie})).json();assert.match(m.id,/^[\w-]{24}$/);assert.notEqual(m.id,m.host);assert.equal((await post('/api/match/check',{id:m.id})).status,200);assert.equal((await post('/api/match/check',{id:'nope'})).status,404);
    await assert.rejects(wsMatch(s.port,'match=nope'));await assert.rejects(wsMatch(s.port,`match=${m.id}&host=wrong`));await assert.rejects(wsMatch(s.port,'room=home'),'an invite is not a way into the family rooms');
    const h=await wsMatch(s.port,`match=${m.id}&host=${m.host}`),a=await wsMatch(s.port,`match=${m.id}`),b=await wsMatch(s.port,`match=${m.id}&role=host`);await wait(100);assert.equal(a.msgs.at(-1).host,true);
    a.send('{"type":"state","x":1}');h.send('{"type":"state","x":2}');await wait(150);assert.ok(h.msgs.some(q=>q.x===1));assert.ok(!b.msgs.some(q=>q.x===1),'guests cannot reach each other');assert.ok(a.msgs.some(q=>q.x===2)&&b.msgs.some(q=>q.x===2));
    for(const p of ['/api/data','/api/data?m='+m.id])assert.equal((await fetch(u(p))).status,401);assert.equal((await post('/api/sync?m='+m.id,{})).status,401);
    const jpg=Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(200)]),pic=(id,q,h2={})=>fetch(u('/api/pic/'+id+q),{method:'POST',headers:{'Content-Type':'image/jpeg',...h2},body:jpg}),see=(id,q)=>fetch(u('/api/pic/'+id+q)).then(r=>r.status);
    assert.equal((await pic('family0001','',{Cookie})).status,200);assert.equal((await pic('match00001','?m='+m.id,{Cookie})).status,200);assert.equal((await pic('guest00001','?m='+m.id)).status,200);assert.equal((await pic('guest00002','')).status,401);
    assert.equal(await see('match00001','?m='+m.id),200);assert.equal(await see('guest00001','?m='+m.id),200);assert.equal(await see('guest00001',''),401);assert.equal(await see('family0001','?m='+m.id),401,'family pictures stay private');
    assert.equal((await pic('family0001','?m='+m.id)).status,200);assert.equal(await see('family0001','?m='+m.id),401,'sending the same name does not open it');
    a.send('x'.repeat(20000));await wait(150);assert.equal(a.readyState,3,'guests can only send small messages');
    await s.stop();s=await startServer(dir,s.port,{DARTS_PIN:'482915'});assert.equal((await post('/api/match/check',{id:m.id})).status,200,'kept over a restart');
    assert.equal((await post('/api/match/end',{id:m.id,host:'wrong'},{Cookie})).status,404);const c=await wsMatch(s.port,`match=${m.id}`);assert.equal((await post('/api/match/end',{id:m.id,host:m.host},{Cookie})).status,200);await wait(200);assert.notEqual(c.readyState,1);assert.equal((await post('/api/match/check',{id:m.id})).status,404);
    for(let i=0;i<25;i++)await post('/api/match',{},{Cookie});assert.ok(JSON.parse(fs.readFileSync(path.join(dir,'darts-invites.json'))).length<=20);
  }finally{await s.stop();fs.rmSync(dir,{recursive:true,force:true})}});
