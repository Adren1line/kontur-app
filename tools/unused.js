// Lists top-level declarations that nothing references (candidates for deletion).
const fs=require('fs'),path=require('path'),acorn=require('acorn'),escope=require('eslint-scope');const SRC=path.join(__dirname,'..','src');
const files=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f.endsWith('.js'))files.push(p)}})(SRC);
const decl=new Map(),refs=new Map();
for(const file of files){const code=fs.readFileSync(file,'utf8');const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});const sm=escope.analyze(ast,{ecmaVersion:2022,sourceType:'module'});const ms=sm.scopes.find(s=>s.type==='module');
  for(const v of ms.variables){const d=v.defs[0];if(!d)continue;if(d.type==='ImportBinding'){refs.set(v.name,(refs.get(v.name)||0)+v.references.length);continue}
    const own=d.type==='Variable'?d.parent:d.node;// references inside the declaration itself (recursion, init) do not count
    decl.set(v.name,{file:path.relative(SRC,file),n:v.references.filter(r=>r.identifier.start<own.start||r.identifier.start>=own.end).length})}}
const out=[];for(const[n,d]of decl){const total=d.n+(refs.get(n)||0);if(total===0)out.push(`${d.file}: ${n}`)}
console.log(out.sort().join('\n'));console.log(out.length,'unused');
