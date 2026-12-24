// How often does the camera score right? Not a pass/fail test: prints a table for judging changes to the detection.
// Usage: node tests/vision-bench.js [good|hard|straight] [scenes] [first seed]
'use strict';
const F=require('./fixtures/scenes.js');require('./helpers.js').loadCore();
const kind=process.argv[2]||'good',N=+process.argv[3]||20,seed=+process.argv[4]||1;const rows=[];let lineupMiss=0,lineup=[],ms=0,ghosts=0;
// 'straight': the phone facing the board, the hardest place to see where the point went in
const make=n=>{if(kind!=='straight')return F.scene(n,kind);let k=n*1000,s;do s=F.scene(k++,'hard');while(s.tilt>=18);return s};
for(let i=0;i<N;i++){const s=make(seed+i),{W,H}=s;let im=s.empty(),ref=s.shoot(im);const sm=shrink(ref,W,H,640),c=F.truePts(s.cam,[[0,0]])[0];
  const f=JOBS.find({d:sm.d,w:sm.w,h:sm.h,hint:c});if(!f){lineupMiss++;continue}lineup.push(F.lineupError(s.cam,f.pts,homog,hApply,CAL_BOARD));
  // the light changes a little with nothing thrown: must not be scored
  {const g=s.shoot(im,{gain:.93}),r=JOBS.dart({now:g,ref,w:W,h:H,pts:f.pts,sens:1});if(r&&r.conf>=0)ghosts++}
  for(let k=0;k<3;k++){const d=s.dart();F.addDart(im,s.cam,d,s.shadows);const now=s.shoot(im,{gain:s.R.range(.96,1.04)}),t=Date.now(),r=JOBS.dart({now,ref,w:W,h:H,pts:f.pts,sens:1});ms+=Date.now()-t;ref=now;
    const got=r&&r.x!=null&&r.conf>=0?scoreAt(r.x,r.y).label:null;rows.push({ok:got===scoreAt(d.x,d.y).label,found:!!got,sure:!r?.check,e:got?Math.hypot(r.x-d.x,r.y-d.y):99,tilt:s.tilt})}}
const st=(n,a)=>{if(!a.length)return;const e=a.map(x=>x.e).sort((x,y)=>x-y);console.log(`${n.padEnd(22)} darts ${String(a.length).padStart(4)}   right ${(100*a.filter(x=>x.ok).length/a.length).toFixed(0)}%   found ${(100*a.filter(x=>x.found).length/a.length).toFixed(0)}%   within 4 mm ${(100*a.filter(x=>x.e<4).length/a.length).toFixed(0)}%   middle error ${e[e.length>>1].toFixed(1)} mm`)};
lineup.sort((a,b)=>a-b);console.log(`${kind}: line-up found ${lineup.length}/${N}, worst error ${lineup.at(-1)?.toFixed(1)} mm; false darts ${ghosts}; ${Math.round(ms/rows.length)} ms a dart`);
st('all',rows);st('camera sure',rows.filter(x=>x.sure));st('marked "check"',rows.filter(x=>x.found&&!x.sure));st('straight on (<18°)',rows.filter(x=>x.tilt<18));st('angled',rows.filter(x=>x.tilt>=18));
if(process.env.JSON_OUT)require('fs').writeFileSync(process.env.JSON_OUT,JSON.stringify(rows));
