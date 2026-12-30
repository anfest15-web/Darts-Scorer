// Unit tests for the scoring engine (the <script id="core"> part of index.html).
// Run from the darts folder:  npm test   (or: node --test tests/)
const test=require('node:test');
require('./helpers.js').loadCore();
const assert=require('assert');
const P=s=>{if(s==='Miss')return mk(0,0);if(s==='Bull')return mk(25,2);if(s==='25')return mk(25,1);const m=s.match(/^(T|D)?(\d+)$/);return mk(+m[2],m[1]==='T'?3:m[1]==='D'?2:1)};
var G=(mode,o,names)=>({mode,s:MODES[mode].init(o,names)});
function turn(g,darts,fin=true){const s=clone(g.s);s.msg='';s.note='';const e=MODES[g.mode].play(s,darts.map(P),fin);if(!s.over)MODES[g.mode].advance(s);g.s=s;return{e,msg:s.msg,note:s.note}}
test("X01, Cricket, Around the Clock, 121, Bob's 27, Shanghai, practice, Killer",()=>{
const X={start:101,legs:2,sets:2,starter:'alternate',din:false,out:'double'};
let g=G('x01',X,['A','B']);
let r=turn(g,['T20','T20','20']);assert(r.e);assert.equal(g.s.players[0].rem,101);assert.equal(g.s.cur,1);// bust
turn(g,['20']);assert.equal(g.s.players[1].rem,81);
r=turn(g,['T20','T7','Miss']);assert.equal(g.s.players[0].rem,20);// 101-81
r=turn(g,['T17','D15']);assert(r.e);assert.equal(g.s.players[1].legs,1);assert.equal(g.s.cur,1);assert.equal(g.s.players[0].rem,101);assert.match(r.note,/wins the leg/);
// A rem20 bust on single 20 finish under double out
g=G('x01',{...X,start:20},['A']);r=turn(g,['20']);assert(r.e);assert.equal(g.s.players[0].rem,20);
g=G('x01',{...X,start:20,out:'straight'},['A']);r=turn(g,['20']);assert.equal(g.s.players[0].legs,1);
g=G('x01',{...X,start:60,out:'master'},['A']);r=turn(g,['T20']);assert.equal(g.s.players[0].legs,1);
// double in
g=G('x01',{...X,din:true},['A']);turn(g,['T20','D5','T20']);assert.equal(g.s.players[0].rem,101-70);
// sets: legs 2 sets 2, single player wins 4 legs -> over
g=G('x01',{...X,start:40,legs:2,sets:2},['A']);for(let i=0;i<4;i++)turn(g,['D20']);assert(g.s.over);assert.equal(g.s.winner,0);
// winner starts
g=G('x01',{...X,start:40,starter:'winner'},['A','B']);turn(g,['Miss']);turn(g,['D20']);assert.equal(g.s.cur,1);
assert.equal(checkout(170,3,'double').map(t=>t.label).join(' '),'T20 T20 Bull');assert.equal(checkout(169,3,'double'),null);
assert.equal(checkout(60,1,'master').map(t=>t.label).join(),'T20');
// cricket
g=G('cricket',{cut:false},['A','B']);turn(g,['T20','20','20']);assert.equal(g.s.players[0].pts,40);
turn(g,['T20']);assert.equal(g.s.players[1].pts,0);turn(g,['20']);assert.equal(g.s.players[0].pts,40);// closed by both
g=G('cricket',{cut:true},['A','B']);turn(g,['T19','19']);assert.equal(g.s.players[1].pts,19);
g=G('cricket',{cut:false},['A']);for(const n of [20,19,18,17,16,15])turn(g,['T'+n]);r=turn(g,['Bull','25']);assert(g.s.over);
// atc
g=G('atc',{skip:true},['A']);turn(g,['1','D2','T4']);assert.equal(g.s.players[0].i,6);
g=G('atc',{skip:false},['A']);g.s.players[0].i=20;turn(g,['25']);assert(g.s.over);
// 121
g=G('c121',{},['A']);turn(g,['T20','T19','D2']);assert.equal(g.s.players[0].target,122);
g=G('c121',{},['A']);turn(g,['Miss']);turn(g,['Miss']);turn(g,['Miss']);assert.equal(g.s.players[0].target,121);assert.equal(g.s.players[0].att,0);
g=G('c121',{},['A']);g.s.players[0].target=125;g.s.players[0].rem=125;for(let i=0;i<3;i++)turn(g,['1','1','1']);assert.equal(g.s.players[0].target,124);
// bobs
g=G('bobs',{},['A','B']);turn(g,['D1','D1','Miss']);assert.equal(g.s.players[0].score,31);turn(g,['Miss','Miss','Miss']);assert.equal(g.s.players[1].score,25);
g=G('bobs',{},['A']);for(let i=0;i<5;i++)turn(g,['Miss','Miss','Miss']);assert(g.s.over);assert(g.s.players[0].out);
// shanghai
g=G('shanghai',{rounds:7},['A','B']);turn(g,['1','D1','T1']);assert(g.s.over);assert.equal(g.s.winner,0);
g=G('shanghai',{rounds:7},['A','B']);for(let i=0;i<14;i++)turn(g,[String(Math.floor(i/2)+1)]);assert(g.s.over);
// practice
g=G('practice',{drill:'doubles'},['A']);turn(g,['D1','1','Miss']);assert.equal(g.s.players[0].pts,1);assert.equal(g.s.round,2);
g=G('practice',{drill:'score'},['A']);for(let i=0;i<10;i++)turn(g,['T20','T20','T20']);assert(g.s.over);assert.equal(g.s.players[0].pts,1800);
// killer
g=G('killer',{lives:3},['A','B']);const a=g.s.players[0],nb=g.s.players[1].num;
turn(g,['D'+a.num,'D'+a.num,'D'+a.num]);assert(g.s.players[0].killer);turn(g,['Miss']);
turn(g,['D'+nb]);assert(g.s.over);assert.equal(g.s.winner,0);

});
test('X01 averages, first 9, doubles %',()=>{
// stats
{let g=G('x01',{start:501,legs:1,sets:1,starter:'alternate',din:false,out:'double'},['A']);
const T=a=>turn(g,a);
T(['T20','T20','T20']);T(['T20','T20','T20']);T(['T20','T19','Miss']);// 180,180,117 -> 24 left
let p=g.s.players[0];assert.equal(p.f9p,477);assert.equal(p.f9d,9);assert.equal(p.t180,2);assert.equal(p.t100,1);assert.equal(p.rem,24);
T(['D10','D2']);// on 24: D10 attempt(24 finishable) ->4, D2 attempt -> 0 win
p=g.s.players[0];assert.equal(p.datt,3);assert.equal(p.dhit,1);assert.equal(p.hco,24);assert.equal(p.best,11);assert.equal(p.darts,11);assert.equal(p.f9p,477);
assert(g.s.over);const st=MODES.x01.stats(g.s);const v=Object.fromEntries(st.map(([l,f])=>[l,f(p)]));
assert.equal(v['3-dart average'],(501/11*3).toFixed(1));assert.equal(v['First 9 average'],'159.0');assert.equal(v['Doubles'],'33% (1/3)');
// fin with fewer darts on a finish counts unthrown as attempts
g=G('x01',{start:40,legs:1,sets:1,starter:'alternate',din:false,out:'double'},['A']);turn(g,['D19']);// 40->2; attempts:1 (40) + 2 (2 left, fin)
assert.equal(g.s.players[0].datt,3);
}
});
test('practice games and computer opponent',()=>{
{// new modes
let g=G('bulloff',{},['A','B','C']);
const T=(m,x,y)=>{const s=clone(g.s);s.msg='';s.note='';const t={...scoreAt(x,y),x,y};MODES.bulloff.play(s,[t],true);if(!s.over)MODES.bulloff.advance(s);g.s=s};
T(0,10,0);T(0,3,0);T(0,0,-3);assert(!g.s.over);assert.equal(g.s.round,2);assert(g.s.players[0].out);assert.equal(g.s.cur,1);
T(0,20,0);T(0,1,1);assert(g.s.over);assert.equal(g.s.winner,2);
g=G('halveit',{},['A']);turn(g,['15','T15','Miss']);assert.equal(g.s.players[0].pts,100);turn(g,['Miss','1','2']);assert.equal(g.s.players[0].pts,50);
g=G('jdc',{},['A']);turn(g,['10','D10','T10']);assert.equal(g.s.players[0].pts,160);for(let r=2;r<=6;r++)turn(g,['Miss']);turn(g,['D1','D2','D4']);assert.equal(g.s.players[0].pts,260);
g=G('catch40',{},['A']);assert.equal(g.s.players[0].tgt,61);turn(g,['T15','D8']);assert.equal(g.s.players[0].pts,3);assert.equal(g.s.players[0].tgt,62);
turn(g,['Miss','Miss','Miss']);turn(g,['Miss','Miss','Miss']);assert.equal(g.s.players[0].tgt,63);assert.equal(g.s.players[0].pts,3);
g=G('rco',{},['A']);g.s.players[0].tgt=g.s.players[0].rem=100;turn(g,['T20','Miss','T20']);assert.equal(g.s.players[0].att,1);// bust ends visit -> next target
g=G('c170',{},['A']);turn(g,['T20','T20','Bull']);assert.equal(g.s.players[0].succ,1);
g=G('countup',{},['A']);for(let i=0;i<8;i++)turn(g,['T20','20','1']);assert(g.s.over);assert.equal(g.s.players[0].pts,648);
// computer opponent: every level finishes its legs, and its average is close to what the menu promises.
// The throws are random, so use a fixed sequence: the same code must always give the same answer.
const real=Math.random;let seed=1;Math.random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
try{
for(const lvl of [1,4,7,10,12]){let P=0,D=0,legs=0;for(let k=0;k<200;k++){let gg=G('x01',{start:501,legs:1,sets:1,starter:'alternate',din:false,out:'double'},['B']);let guard=0;
  while(!gg.s.over&&guard++<300){const s=clone(gg.s);const darts=[];let ended=false;for(let i=0;i<3&&!ended;i++){const [n,m]=botAim('x01',(()=>{const t=clone(s);MODES.x01.play(t,darts,false);return t})(),3-darts.length);darts.push(botThrow(lvl,n,m));const t=clone(s);ended=MODES.x01.play(t,darts,false)}
   const s2=clone(gg.s);MODES.x01.play(s2,darts,true);if(!s2.over)MODES.x01.advance(s2);gg.s=s2}
  if(gg.s.over)legs++;P+=gg.s.players[0].pts;D+=gg.s.players[0].darts}
 const avg=P/D*3;assert.equal(legs,200,`level ${lvl} should finish every leg`);assert.ok(Math.abs(avg-BOT_AVG[lvl])<BOT_AVG[lvl]*0.2,`level ${lvl} average ${avg.toFixed(1)} should be near ${BOT_AVG[lvl]}`)}
}finally{Math.random=real}
}
});
test('add and remove players mid-game',()=>{
// add/remove players mid-game
for(const m of Object.keys(MODES).filter(m=>m!=='bulloff')){const o={start:501,legs:1,sets:1,starter:'alternate',din:false,out:'double',lives:3,rounds:7,drill:'doubles'};
 const G={mode:m,o,s:MODES[m].init(o,['A','B','C']),turn:[],hist:[],pids:['a',null,null],bots:[0,0,3],pos:{0:[[1,1]],2:[[2,2]]}};
 G.s.cur=1;gameAddPlayer(G,'D','d',0);assert.equal(G.s.players.length,4);assert.equal(G.pids[3],'d');
 gameRemovePlayer(G,1);assert.equal(G.s.players.length,3);assert.equal(G.s.players[G.s.cur].name,'C');assert.deepEqual(G.pos[1],[[2,2]]);assert.equal(G.bots[1],3);
 gameRemovePlayer(G,0);assert.equal(G.s.players[G.s.cur].name,'C');
 assert.equal(gameRemovePlayer(G,0),true);assert.equal(gameRemovePlayer(G,0),false);
 if(m==='killer'){assert.ok(G.s.over)}}

});
test('typed 3-dart totals',()=>{
// typed turn totals
function next(g){const s=clone(g.s);s.msg='';MODES[g.mode].play(s,g.turn,true);if(!s.over)MODES[g.mode].advance(s);g.s=s;g.turn=[]}
{const o={start:501,legs:1,sets:1,starter:'alternate',din:false,out:'double'};let g=G('x01',o,['A']);
 const tv=(v,u,a)=>{g.turn=[totDart(v,u,a)]};
 g.turn=[totDart(100)];next(g);assert.equal(g.s.players[0].rem,401);assert.equal(g.s.players[0].darts,3);assert.equal(g.s.players[0].t100,1);
 g.turn=[totDart(180)];next(g);g.turn=[totDart(180)];next(g);assert.equal(g.s.players[0].rem,41);assert.equal(g.s.players[0].f9p,460);assert.equal(g.s.players[0].f9d,9);
 g.turn=[totDart(40)];next(g);assert.equal(g.s.players[0].rem,41,'bust leaves 1');
 g.turn=[totDart(1,3,2)];next(g);assert.equal(g.s.players[0].rem,40);assert.equal(g.s.players[0].datt,2);
 g.turn=[totDart(40,2,2)];next(g);const p=g.s.players[0];assert.equal(p.darts,17);assert.equal(p.dhit,1);assert.equal(p.datt,4);assert.equal(p.hco,40);
 assert.equal(dartPos(totDart(60)),null);
 g=G('x01',{...o,start:301},['A']);g.s.players[0].rem=169;g.turn=[totDart(169,3,1)];next(g);assert.equal(g.s.players[0].rem,169,'169 not a checkout');
 g=G('countup',{},['A']);g.turn=[totDart(85)];next(g);assert.equal(g.s.players[0].pts,85);assert.equal(g.s.players[0].darts,3);
 }
});
test('fix an earlier turn, handicaps, scorecard log',()=>{
// replay / handicap / turn log
{const o={start:101,legs:2,sets:1,starter:'alternate',din:false,out:'double',hc:{B:51}};
 const g={mode:'x01',o,s:MODES.x01.init(o,['A','B']),turn:[],hist:[],pos:{}};
 assert.equal(g.s.players[1].rem,51);
 const step=ds=>{g.turn=ds.map(P);const r=clone(g.s);r.msg='';MODES.x01.play(r,g.turn,true);r.msg='';r.cls='';r.note='';g.hist.push({s:g.s,turn:g.turn,pl:0});if(!r.over)MODES.x01.advance(r);g.s=r;g.turn=[]};
 step(['T20','1','Miss']);step(['T20','20','20']);/*bust B*/step(['20','D10']);/* A 101-61=40 -> 0 win leg */
 assert.equal(g.s.players[0].legs,1);assert.equal(g.s.players[1].rem,51,'handicap reset on new leg');
 let L=turnLog(g);assert.equal(L[1].b,true);assert.equal(L[2].r,0);assert.equal(L[2].l,0);
 // fix A's first turn to 60 -> then 20,D10 = 40 leaves 1? 101-60=41, -40 = 1 -> bust
 replayTurns(g,0,['T20','Miss','Miss'].map(P));assert.equal(g.s.players[0].legs,0);assert.equal(g.s.players[0].rem,41);
 L=turnLog(g);assert.equal(L[2].b,true);assert.equal(g.s.cur,1);
 }
});

test('board geometry: every segment and ring scores right',()=>{
  // middle of each segment, in each ring
  SEG.forEach((n,i)=>{const a=(90-18*i)*Math.PI/180,at=r=>scoreAt(r*Math.cos(a),r*Math.sin(a));
    assert.equal(at(60).label,String(n));assert.equal(at(103).label,'T'+n);assert.equal(at(166).label,'D'+n);assert.equal(at(140).v,n)});
  assert.equal(scoreAt(0,0).label,'Bull');assert.equal(scoreAt(0,10).label,'25');assert.equal(scoreAt(0,171).label,'Miss');
  // wires between 20 and 1 sit at 81 degrees
  const w=81*Math.PI/180;assert.equal(scoreAt(100*Math.cos(w+0.01),100*Math.sin(w+0.01)).n,20);assert.equal(scoreAt(100*Math.cos(w-0.01),100*Math.sin(w-0.01)).n,1);
});
test('checkout routes',()=>{
  assert.equal(checkout(170,3).map(t=>t.label).join(' '),'T20 T20 Bull');
  for(const n of [169,168,166,165,163,162,159])assert.equal(checkout(n,3),null,`${n} has no 3-dart finish`);
  assert.equal(checkout(2,1).map(t=>t.label).join(),'D1');assert.equal(checkout(1,3),null);
  assert.equal(checkout(50,1).map(t=>t.label).join(),'Bull');
  for(let n=2;n<=170;n++){const r=checkout(n,3);if(r){assert.equal(r.reduce((a,t)=>a+t.v,0),n);assert.equal(r[r.length-1].m,2)}}
  assert.ok(checkout(60,1,'master'),'master out can finish on a treble');assert.ok(checkout(7,1,'straight'));
});
test('camera calibration maths: homography round trip',()=>{
  const pts=[[0.5,0.15],[0.81,0.52],[0.49,0.9],[0.2,0.5]],H=homog(pts,CAL_BOARD),Hi=homog(CAL_BOARD,pts);
  pts.forEach((p,i)=>{const b=hApply(H,p);assert.ok(Math.hypot(b[0]-CAL_BOARD[i][0],b[1]-CAL_BOARD[i][1])<1e-6)});
  const q=hApply(Hi,hApply(H,[0.43,0.61]));assert.ok(Math.hypot(q[0]-0.43,q[1]-0.61)<1e-9);
});
test('fix-a-dart suggestions are the neighbours',()=>{
  const s=nearby(mk(20,3)).map(t=>t.label);assert.ok(s.includes('20')&&s.includes('T1')&&s.includes('T5'),s.join());
  assert.ok(!s.includes('T20'),'does not suggest the same dart');
});
test('impossible 3-dart totals are rejected',()=>{
  for(const v of [163,166,169,172,173,175,176,178,179])assert.ok(IMPOSSIBLE.has(v));
  for(let v=0;v<=180;v++){if(IMPOSSIBLE.has(v))continue;let ok=false;
    const singles=[0,...Array.from({length:20},(_,i)=>[i+1,2*(i+1),3*(i+1)]).flat(),25,50];
    outer:for(const a of singles)for(const b of singles){const c=v-a-b;if(singles.includes(c)){ok=true;break outer}}
    assert.ok(ok,`${v} should be possible`)}
});

test('head to head: wins, losses and averages against each opponent',()=>{
  const g=(won,mode='x01',x={})=>({mode,done:true,players:[{pid:'ann1',name:'Ann',won:won===0,pts:501,darts:20},{pid:'bob1',name:'Bob',won:won===1,pts:400,darts:20},{pid:null,name:'Guest',won:false}],...x});
  const r=headToHead([g(0),g(0),g(1),g(1,'cricket'),g(0,'x01',{deleted:true}),g(0,'x01',{done:false})],'ann1');
  assert.equal(r.length,1);assert.deepEqual([r[0].games,r[0].won,r[0].lost,r[0].darts],[4,2,2,60]);assert.deepEqual(headToHead([g(0)],'bob1').map(x=>[x.won,x.lost]),[[0,1]]);assert.deepEqual(headToHead([g(0)],'nobody'),[])});
test('teams: one score a side, members take turns, and each keeps their own numbers',()=>{
  const who=['Ann','Bob','Cat','Dan'].map(name=>({name})),o={start:101,legs:2,sets:1,starter:'alternate',din:false,out:'double',team:true};
  assert.deepEqual(teamNames(who),['Ann & Cat','Bob & Dan']);
  const g={mode:'x01',o,who,hist:[],turn:[],s:MODES.x01.init(o,teamNames(who))};makeTeams(g.s,who);
  const go=darts=>{const s=clone(g.s);s.msg='';MODES.x01.play(s,darts.map(P),true);teamTurn(g.s,s);g.hist.push({s:g.s,turn:darts.map(P)});const msg=s.msg;if(!s.over)MODES.x01.advance(s);g.s=s;return msg};
  const order=[];for(const d of [['20'],['5'],['1'],['T20','T20']]){order.push(thrower(g.s).name);go(d)}
  assert.deepEqual(order,['Ann','Bob','Cat','Dan']);assert.deepEqual(g.s.players.map(p=>p.rem),[80,96],'Dan bust: the side keeps its score');
  assert.equal(thrower(g.s).name,'Ann');assert.match(go(['T20','D10']),/^Ann checks out/);assert.equal(g.s.players[0].legs,1);assert.match(g.s.note,/Ann & Cat win the leg/);
  const m=g.s.players[0].ms;assert.deepEqual([m[0].pts,m[0].darts,m[0].hco,m[0].lw,m[1].pts],[100,5,80,1,1]);
  assert.equal(m[0].pts+m[1].pts,g.s.players[0].pts);assert.equal(m[0].darts+m[1].darts,g.s.players[0].darts);
  assert.equal(thrower(g.s).name,'Bob','the other side starts the next leg, and its order carries on');
  assert.deepEqual(turnLog(g).map(e=>e.p),[0,1,2,3,0],'the scorecard says who threw');
  replayTurns(g,0,['T20'].map(P));assert.equal(g.s.players[0].rem,40-0);assert.equal(g.s.players[0].ms[0].pts,60,'fixing a turn also fixes their own numbers');assert.equal(thrower(g.s).name,'Bob')});

test('team games stay out of head to head',()=>{const q=(pid,team,won)=>({pid,name:pid,team,won});
  assert.deepEqual(headToHead([{mode:'x01',done:true,players:[q('aaaa',0,true),q('bbbb',1,false),q('cccc',0,true),q('dddd',1,false)]}],'aaaa'),[])});

const seeded=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
test('tournaments of 3 to 16 players: every match is played once and someone wins',()=>{for(let n=3;n<=16;n++)for(const kind of ['ko','rr']){
  const R=seeded(n),T=tourMake(kind,[...Array(n)].map((_,i)=>({name:'P'+i})),R),start=JSON.stringify(T),real=T.matches.filter(m=>!m.bye).length;assert.equal(real,kind==='ko'?n-1:n*(n-1)/2);
  if(kind==='rr'){const seen=new Set(),first=Array(n).fill(0);for(const m of T.matches){const k=[m.a,m.b].sort().join();assert.ok(!seen.has(k));seen.add(k);first[m.a]++}assert.equal(seen.size,real);
    for(const r of new Set(T.matches.map(m=>m.r))){const p=T.matches.filter(m=>m.r===r).flatMap(m=>[m.a,m.b]);assert.equal(new Set(p).size,p.length,'nobody plays twice in a round')}
    assert.ok(Math.max(...first)-Math.min(...first)<=2,`starting is shared fairly: ${first}`)}
  else assert.ok(T.matches.filter(m=>m.bye).every(m=>(m.a==null)!==(m.b==null)),'no empty matches');
  let k=0;for(let i;(i=tourNext(T))>=0;k++){assert.ok(!tourOver(T));assert.ok(tourResult(T,i,R()<.5?0:1,[1,0]));assert.ok(!tourResult(T,i,0),'only once')}
  assert.equal(k,real);assert.ok(tourOver(T));const tb=tourTable(T);assert.equal(tb.length,n);assert.equal(tb[0].place,1);
  if(kind==='ko'){assert.deepEqual(tb.map(q=>q.place).slice(0,3),[1,2,3]);assert.equal(tb[0].i,T.matches.at(-1).w)}
  assert.ok(tb.every((q,i)=>!i||q.place>=tb[i-1].place));while(tourUndo(T)!=null);assert.equal(JSON.stringify(T),start,'undoing everything puts it back')}});

test('the table splits ties: legs, then their own match, then average',()=>{
  const T={kind:'rr',players:['A','B','C','D'].map(name=>({name})),log:[],matches:[]},add=(a,b,side,legs,st)=>{T.matches.push({r:0,k:0,a,b,w:null});tourResult(T,T.matches.length-1,side,legs,st)};
  add(0,1,1,[1,2]);add(0,2,0,[2,1]);add(1,2,1,[1,2]);add(0,3,0,[2,0]);add(1,3,0,[2,0]);add(2,3,1,[1,2]);
  // A and B: 2 wins each, A is +2 on legs, B is +2 too, and B beat A
  assert.deepEqual(tourTable(T).slice(0,2).map(q=>[q.name,q.place,q.w,q.ld]),[['B',1,2,2],['A',2,2,2]]);
  const U={kind:'rr',players:['A','B','C'].map(name=>({name})),log:[],matches:[]},ad=(a,b,st)=>{U.matches.push({r:0,k:0,a,b,w:null});tourResult(U,U.matches.length-1,0,[1,0],st)};
  ad(0,1,[[100,6],[90,6]]);ad(1,2,[[100,6],[90,6]]);ad(2,0,[[130,6],[90,6]]);assert.deepEqual(tourTable(U).map(q=>[q.name,q.place]),[['C',1],['A',2],['B',2]],'a circle is split by average, and level averages share a place')});

test('darts at a double are only asked about when there could have been one',()=>{
  assert.equal(maxAtFinish(40,0,'double'),3);assert.equal(maxAtFinish(40,20,'double'),3);
  assert.equal(maxAtFinish(60,20,'double'),2,'20, then two at D20');assert.equal(maxAtFinish(100,60,'double'),2,'T20, then two at D20');
  assert.equal(maxAtFinish(170,120,'double'),1,'T20 T20, then the bull');assert.equal(maxAtFinish(170,60,'double'),0);assert.equal(maxAtFinish(121,26,'double'),0);
  assert.equal(maxAtFinish(301,100,'double'),0)});

test('voice: totals, darts and commands from what the phone heard',()=>{
  const T=(x,o)=>{const r=parseSpeech(x,o);return r?r.cmd||(r.total!=null?r.total:r.darts.map(t=>t.label).join(' ')):null};
  const total={'60':60,'sixty':60,'one hundred and forty':140,'a hundred':100,'140':140,'1:40':140,'1 40':140,'one forty':140,'one eighty':180,'180':180,'ton forty':140,'ton':100,'100 and 40':140,'twenty six':26,'I scored 45 points':45,'No score':0,'bust':0,'maximum':180,
    'treble 20 20 5':'T20 20 5','Triple 20, treble 19, double 12':'T20 T19 D12','T20 T20 T20':'T20 T20 T20','trouble 20 miss miss':'T20 Miss Miss','20 5 1':'20 5 1','double top':'D20',"bull's eye":'Bull','outer bull':'25','double to':'D2','double sixteen':'D16','next player':'next','Undo':'undo','stop listening':'stop'};
  for(const[k,v]of Object.entries(total))assert.equal(T(k),v,k);
  for(const k of ['','hello','to','for','181','500','double 21','treble bull','treble','20 5','double','I had two beers','what time is it','shall we go at 6','20 20 20 20'])assert.equal(T(k),null,k);
  const each={totals:true,each:true};assert.equal(T('20',each),'20');assert.equal(T('25',each),'25');assert.equal(T('60',each),60);assert.equal(T('1 20',each),'1 20');assert.equal(T('1 40',each),140);assert.equal(T('20 5',each),'20 5');
  const no={totals:false,each:true};assert.equal(T('60',no),null);assert.equal(T('treble 19 19',no),'T19 19');assert.equal(T('fifty',no),'Bull');assert.equal(T('no score',no),null);
  for(const[k,v]of [['two',2],['to',2],['none',0],['just one dart',1],['3',3],['seven',null],['save',null]])assert.equal(parseCount(k),v,k);
  for(let n=0;n<=180;n++)assert.equal(T(String(n)),n)});

test('Gotcha: send people back to 0, go over, finish exactly',()=>{
  const g=G('gotcha',{goal:101},['A','B','C']);turn(g,['20','20']);turn(g,['20']);let r=turn(g,['20','20']);assert.deepEqual(g.s.players.map(p=>p.pts),[0,0,40],'each dart counts: 20 hits B, 40 hits A');assert.match(r.msg,/Gotcha! B and A go back to 0/);
  turn(g,['T20']);turn(g,['Miss']);r=turn(g,['T20','1']);assert.ok(g.s.over);assert.equal(g.s.winner,2);
  const h=G('gotcha',{goal:101},['A','B']);turn(h,['T20']);turn(h,['5']);r=turn(h,['20','T20']);assert(r.e);assert.equal(h.s.players[0].pts,60);assert.match(r.msg,/Too many/);turn(h,['5']);
  assert.match(MODES.gotcha.hint(h.s,3),/^Aim: T7 20|to win$/);r=turn(h,['T7','20']);assert.ok(h.s.over);assert.equal(h.s.winner,0)});

test('Bermuda: 13 targets from 0, and halving',()=>{
  const g=G('bermuda',{},['A']);turn(g,['12','T12','5']);assert.equal(g.s.players[0].pts,48);turn(g,['12']);assert.equal(g.s.players[0].pts,24);turn(g,['14']);turn(g,['D20','20']);assert.equal(g.s.players[0].pts,78);
  for(const d of ['15','16','17','T5','18','19','20'])turn(g,[d]);assert.equal(g.s.players[0].pts,198);turn(g,['25']);assert.equal(g.s.players[0].pts,223);turn(g,['25']);assert.equal(g.s.players[0].pts,111,'only the middle counts at the end');assert.ok(g.s.over)});

test('Hammer Cricket: later darts count more, the hammer, last round and a tie-break',()=>{
  const g=G('hammer',{},['A','B']);assert.deepEqual(g.s.tg.slice(0,6),[15,16,17,18,19,20]);assert.ok(g.s.tg.slice(6).every(n=>n>=12&&n<=20||n===25));g.s.tg=[15,16,17,18,19,20,12,25,20];
  turn(g,['15','15','T15']);assert.equal(g.s.players[0].pts,15+30+135);let r=turn(g,['1','1','1']);assert.equal(g.s.players[1].pts,-45);assert.match(r.msg,/hammer falls/);
  g.s.round=8;g.s.cur=0;g.s.players[0].pts=0;g.s.players[1].pts=0;turn(g,['Miss','25','25']);assert.equal(g.s.players[0].pts,75+125);turn(g,['Miss','25','25']);assert.ok(!g.s.over);assert.equal(g.s.round,9);
  turn(g,['20']);turn(g,['20','20']);assert.ok(g.s.over);assert.equal(g.s.winner,1)});

test('every party game can be played to the end by computers, alone or not, and fixed afterwards',()=>{
  for(const mode of ['gotcha','bermuda','hammer'])for(const n of mode==='gotcha'?[2,4]:[1,3])for(let k=0;k<6;k++){const o={goal:101},g={mode,o,hist:[],turn:[],s:MODES[mode].init(o,[...Array(n)].map((_,i)=>'P'+i))};let c=0;
    while(!g.s.over&&c++<600){const d=[];for(let e=false;d.length<3&&!e;){const s=clone(g.s);MODES[mode].play(s,d,false);const[a,b]=botAim(mode,s,3-d.length);d.push(botThrow(7.5,a,b));e=MODES[mode].play(clone(g.s),d,false)}
      const s=clone(g.s);s.msg='';MODES[mode].play(s,d,true);g.hist.push({s:g.s,turn:d});if(!s.over)MODES[mode].advance(s);g.s=s;MODES[mode].card(s,0)}
    assert.ok(g.s.over,mode);assert.ok(g.s.winner>=0);const end=JSON.stringify(g.s.players);replayTurns(g,0,g.hist[0].turn);assert.equal(JSON.stringify(g.s.players),end,'replaying changes nothing')}});

const xg=(i,p,o={})=>({id:'g'+i,date:`2026-12-${String(i).padStart(2,'0')}T10:00:00Z`,mode:'x01',title:'501 · double out',done:true,players:[{pid:'me',name:'Me',won:true,pts:501,darts:30,...p},{pid:null,name:'X',won:!(p.won??true),bot:0,...o}]});
test('trophies come from saved games, once each, with the right date',()=>{
  const L=[xg(1,{t100:1,hco:40,best:30}),xg(2,{t180:1,darts:18,best:18,hco:170}),xg(3,{won:false,darts:60}),xg(4,{},{bot:8})],t=trophies(L,'me');
  assert.equal(t.got.win1,L[0].date);assert.equal(t.got.ton,L[0].date);assert.equal(t.got.t180,L[1].date);assert.equal(t.got.t140,L[1].date,'a 180 is also a 140');assert.equal(t.got.co170,L[1].date);assert.equal(t.got.leg21,L[1].date);assert.equal(t.got.bot,L[3].date);
  for(const k of ['row3','win10','leg9','self','t180x10'])assert.ok(!(k in t.got),k);assert.equal(t.bestAvg.avg.toFixed(1),'83.5');
  assert.deepEqual(newTrophies(L.slice(0,1),L[1],'me').map(x=>x.id).sort(),['avg60','avg80','co100','co170','co50','leg21','t140','t180']);assert.deepEqual(newTrophies(L,L[1],'me').map(x=>x.id).includes('t180'),true);
  assert.deepEqual(trophies([{...L[1],deleted:true}],'me').got,{});const solo={...L[1],players:[L[1].players[0]]};assert.ok(!('win1' in trophies([solo],'me').got),'playing alone is not a win');
  assert.ok('self' in trophies([xg(5,{},{bot:4.2,form:'me'})],'me').got);const team=xg(6,{team:0});team.players[1].team=0;assert.ok(!('win1' in trophies([team],'me').got));
  assert.ok(!('leg30' in trophies([{...L[0],title:'301 · double out'}],'me').got));assert.equal(new Set(TROPHIES.map(x=>x.id)).size,TROPHIES.length)});

test('your own recent form: last 10 X01 games, and a computer that plays like it',()=>{
  assert.equal(recentForm([xg(1,{}),xg(2,{})],'me'),null);const L=[...Array(12)].map((_,i)=>xg(i+1,i<2?{pts:501,darts:9}:{pts:450,darts:30})),f=recentForm(L,'me');assert.equal(f.avg,45);assert.equal(f.games,10);assert.ok(Math.abs(f.level-5)<.11);
  assert.equal(levelFor(2),.1);assert.equal(levelFor(200),12);assert.equal(botLv(5.44),5.4);assert.equal(botLv('x'),0);assert.equal(botLv(99),12)});

test('voice: a total and the darts at a double in one go',()=>{const o={totals:true,dbl:true},f=x=>{const q=parseSpeech(x,o);return q&&[q.total,q.dbl]};
  for(const[x,v,d]of [['60 2 darts at a double',60,2],['62 darts at double',60,2],['sixty, two darts at a double',60,2],['60 with one dart at the double',60,1],['102 at a double',100,2],['one hundred and forty one at a double',140,1],['262 darts at a double',26,2],['no score three darts at double',0,3],['20 none at a double',20,0],['45 to darts at a double',45,2],['20 1 dart double',20,1]])assert.deepEqual(f(x),[v,d],x);
  for(const x of ['60 darts at a double','treble 20 at a double','65 darts at a double','two at a double'])assert.equal(f(x),null,x);
  assert.equal(parseSpeech('60 2 darts at a double'),null,'only when switched on');assert.deepEqual(f('62'),[62,undefined]);assert.equal(parseSpeech('double 16',o).darts[0].label,'D16');assert.equal(parseCount('two at the double'),2)});

test('voice: short numbers that are heard as another word',()=>{const L={totals:true,loose:true};
  for(const[x,v]of [['sex',6],['sicks',6],['fife',5],['for',4],['to',2],['score sex',6],['just five',5],['only 6 points',6],['6 6',6]])assert.equal(parseSpeech(x,L)?.total,v,x);
  for(const x of ['fine','mine','then','to you','for me'])assert.equal(parseSpeech(x,L),null,x);assert.equal(parseSpeech('sex'),null,'only as a last resort');assert.equal(parseSpeech('treble sex').darts[0].label,'T6');
  assert.equal(parseSpeech('6 6 6',L).darts.length,3);assert.equal(parseSpeech('sex',{totals:false,each:true,loose:true}).darts[0].label,'6');assert.equal(parseSpeech('6 6',{totals:true,each:true}).darts.length,2)});
