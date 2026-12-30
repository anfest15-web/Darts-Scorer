// Shared by the browser tests: starts the real server and a headless Chrome whose camera is the fake board video.
// Needs Playwright (npm i -D playwright && npx playwright install chromium). The tests are skipped if it isn't installed.
'use strict';
const test=require('node:test'),fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),{execFileSync}=require('child_process');
let pw=null;for(const m of ['playwright','/opt/node22/lib/node_modules/playwright'])try{pw=require(m);break}catch{}
const {startServer}=require('../server-helpers.js');
const FIX=path.join(__dirname,'..','fixtures');
if(!pw&&process.env.REQUIRE_BROWSER)throw new Error('Playwright is not installed');
const skip=!pw&&'Playwright is not installed';
const T={skip,pw,startServer,base:'',tmp:'',calib:'',browser:null,srv:null};
// the video is made once and kept until the script that draws it changes
function video(){const key=crypto.createHash('sha1').update(fs.readFileSync(path.join(FIX,'make-video.js'))).update(fs.readFileSync(path.join(FIX,'scene.js'))).digest('hex').slice(0,10),dir=path.join(os.tmpdir(),'darts-e2e-'+key);
  if(!fs.existsSync(dir)){const part=dir+'-'+process.pid;fs.mkdirSync(part,{recursive:true});execFileSync(process.execPath,[path.join(FIX,'make-video.js'),part],{stdio:'ignore'});try{fs.renameSync(part,dir)}catch{fs.rmSync(part,{recursive:true,force:true})}}
  return dir}
T.setup=(withVideo)=>{
  test.before(async()=>{if(skip)return;const args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'];
    if(withVideo){const v=video();T.calib=fs.readFileSync(path.join(v,'calib.json'),'utf8');args.push(`--use-file-for-fake-video-capture=${path.join(v,'test.y4m')}`)}
    T.tmp=fs.mkdtempSync(path.join(os.tmpdir(),'darts-e2e-run-'));T.srv=await startServer(T.tmp);T.base=`http://127.0.0.1:${T.srv.port}/`;T.browser=await pw.chromium.launch({args})});
  test.after(async()=>{await T.browser?.close();await T.srv?.stop();if(T.tmp)fs.rmSync(T.tmp,{recursive:true,force:true})})};
// no web fonts: tests must not wait for the internet
T.context=async(o={})=>{const ctx=await (o.browser||T.browser).newContext({viewport:o.size||{width:390,height:844},acceptDownloads:true,hasTouch:true});ctx.setDefaultTimeout(12000);await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());return ctx};
T.page=async(opts={})=>{const ctx=await T.context(opts);const p=await ctx.newPage();
  p.errors=[];p.on('console',m=>console.log(Date.now()%100000,m.text()));p.on('pageerror',e=>p.errors.push(e.message));if(opts.init)await p.addInitScript(opts.init);
  await p.goto(opts.base||T.base);await p.evaluate(c=>{localStorage.clear();if(c)localStorage.setItem('dartscam_calib',c)},opts.calib?T.calib:null);await p.reload();await p.waitForFunction(()=>window.__dbg?.G);
  if(opts.role){await T.openSetup(p);await p.selectOption('#devMode',opts.role);await p.fill('#lRoom',opts.room||'e2e');await p.click('#bLink');await p.waitForTimeout(300)}
  return p};
T.G=p=>p.evaluate(()=>{const g=__dbg.G;return{turn:g.turn.map(t=>t.label),cur:g.s.cur,rem:g.s.players.map(q=>q.rem),names:g.s.players.map(q=>q.name),over:!!g.s.over}});
T.typeScore=async(p,v)=>{await p.click('#bType');for(const k of String(v))await p.click(`#tsKeys [data-k="${k}"]`);await p.click('#tsKeys [data-k="ok"]');if(await p.isVisible('#tsAsk'))await p.click('#tsOk')};
// get to a menu page from wherever the page is
T.home=async p=>{if(await p.isVisible('#bMenu'))await p.click('#bMenu');else if(await p.isVisible('#bHome'))await p.click('#bHome')};
T.openSetup=async p=>{if(await p.isVisible('#setup'))return;await T.home(p);await p.click(await p.isVisible('#hSetup')?'#hSetup':'#hChange')};
module.exports=T;
