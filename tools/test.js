// Runs the regression tests (tests/regression/*.test.js) against the application bundle in Node with a mocked DOM.
// Each test is appended inside the app's scope, so it can call any top-level function. A test passes when it prints "ALL OK".
// usage: node tools/test.js dist/app.js [name-filter …] [--block <block> …]
// A filter is a part of a test name (a number works: 168) or a block name from tests/blocks.json ({ "<file>.test.js": ["block", …] }).
// npm test -- electrical   ==   node tools/test.js dist/app.js --block electrical
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const app0=fs.readFileSync(process.argv[2],'utf8');const fx=fs.readFileSync(path.join(__dirname,'..','tests','fixtures','sample-legacy.js'),'utf8');
const app=app0.replace("'use strict';\n","'use strict';\n"+fx+'\n');const body=app.slice(0,app.lastIndexOf('})();'));
const dir=path.join(__dirname,'..','tests');const out=path.join(dir,'out');fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.js')))fs.copyFileSync(path.join(dir,f),path.join(out,f));
const head="require('./env.js');const M3=require('./mock3full.js');const uni=global.document.querySelector('THREE');global.THREE=new Proxy({},{get(t,k){return M3[k]||uni[k]}});\n";
const args=process.argv.slice(3),blocks=[],want=[];
for(let i=0;i<args.length;i++){if(args[i]==='--block')blocks.push(args[++i]);else want.push(args[i])}
const bf=path.join(dir,'blocks.json'),bmap=fs.existsSync(bf)?JSON.parse(fs.readFileSync(bf,'utf8')):null;
const known=new Set(bmap?Object.values(bmap).flat():[]);
for(const w of want.filter(w=>known.has(w))){blocks.push(w);want.splice(want.indexOf(w),1)}
if(blocks.length&&!bmap){console.log('tests/blocks.json not found: a block filter needs the map { "<file>.test.js": ["block", …] }');process.exit(1)}
const inBlock=t=>!blocks.length||blocks.some(b=>(bmap[t+'.test.js']||[]).includes(b));
const files=fs.readdirSync(path.join(dir,'regression')).filter(f=>f.endsWith('.test.js')).map(f=>f.replace('.test.js','')).filter(t=>!want.length||want.some(w=>t.includes(w))).filter(inBlock).sort();
if(blocks.length&&!files.length){console.log('no tests in block: '+blocks.join(', '));process.exit(1)}
let bad=0;for(const t of files){const run=path.join(out,t+'.run.js');const tsrc=fs.readFileSync(path.join(dir,'regression',t+'.test.js'),'utf8');fs.writeFileSync(run,head+body+'\n'+tsrc+'\n})();\n');
  // a long browser test may ask for more time with a comment «@timeout <seconds>» (default 180 s)
  const tmo=(+((tsrc.match(/@timeout (\d+)/)||[])[1])||180)*1000;
  let o='';try{o=execFileSync('node',[run],{cwd:out,timeout:tmo,encoding:'utf8',stdio:['ignore','pipe','pipe']})}catch(e){o=(e.stdout||'')+(e.stderr||'')}
  const ok=o.includes('ALL OK');if(!ok){bad++;console.log('FAIL',t,'\n'+o.split('\n').filter(l=>/ERR|Error|FAIL/.test(l)).slice(0,6).join('\n'))}else if(want.length)console.log(o)}
console.log(bad?`${bad} FAILED`:`all ${files.length} tests passed`);process.exit(bad?1:0)
