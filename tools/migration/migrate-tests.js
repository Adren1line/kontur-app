// rewrite free references in tests to module state fields (docVer → documentState.docVer, …)
const fs=require('fs'),acorn=require('acorn'),escope=require('eslint-scope');const shared=new Map(JSON.parse(fs.readFileSync('work/shared.json','utf8')));
for(const f of fs.readdirSync('tests/legacy').filter(f=>f.endsWith('tests.js'))){const p='tests/legacy/'+f;const code=fs.readFileSync(p,'utf8');
  const ast=acorn.parse(code,{ecmaVersion:'latest',ranges:true});(function sp(n,par){if(!n||typeof n.type!=='string')return;n.parent=par;for(const k in n){if(k==='parent')continue;const v=n[k];if(Array.isArray(v))v.forEach(c=>sp(c,n));else if(v&&typeof v.type==='string')sp(v,n)}})(ast,null);
  const sm=escope.analyze(ast,{ecmaVersion:2022});const ed=[];for(const r of sm.globalScope.through){const n=r.identifier.name;if(!shared.has(n))continue;const id=r.identifier,p=id.parent;ed.push([id.start,id.end,p&&p.type==='Property'&&p.shorthand?`${n}:${shared.get(n)}.${n}`:`${shared.get(n)}.${n}`])}
  if(!ed.length)continue;let s=code;for(const[a,b,t]of ed.sort((x,y)=>y[0]-x[0]))s=s.slice(0,a)+t+s.slice(b);fs.writeFileSync(p,s);console.log(f,ed.length)}
