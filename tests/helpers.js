// Loads the scoring engine from index.html into the test process, so tests run the real code.
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'..','darts_scorer');
function loadCore(){
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  const m=html.match(/<script id="core">([\s\S]*?)<\/script>/);
  if(!m)throw new Error('core script not found in index.html');
  // top-level const/let become globals so the tests can call them directly
  vm.runInThisContext(m[1].replace(/^(const|let) /gm,'var '),{filename:'index.html#core'});
}
module.exports={ROOT,loadCore};
