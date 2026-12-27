// Starts the real server.js on a spare port with its own data folder (used by the tests).
'use strict';
const {spawn}=require('child_process'),net=require('net'),path=require('path');
function freePort(){return new Promise(r=>{const s=net.createServer();s.listen(0,()=>{const p=s.address().port;s.close(()=>r(p))})})}
async function startServer(dataDir,usePort,env={}){const port=usePort||await freePort();
  const proc=spawn(process.execPath,[path.join(__dirname,'..','darts_scorer','server.js')],{env:{...process.env,PORT:String(port),HTTPS_PORT:'',HTTP_PORT:String(port),DATA_DIR:dataDir,CERT_DIR:dataDir,DARTS_PIN:'',...env},stdio:['ignore','pipe','pipe']});
  let log='';proc.stdout.on('data',d=>log+=d);proc.stderr.on('data',d=>log+=d);
  for(let i=0;i<100&&!/Darts scorer on/.test(log);i++)await new Promise(r=>setTimeout(r,50));
  if(!/Darts scorer on/.test(log))throw new Error('server did not start: '+log);
  return {port,proc,get log(){return log},stop:()=>new Promise(r=>{if(proc.exitCode!==null||proc.signalCode)return r();proc.once('exit',r);proc.kill()})}}
module.exports={startServer};
