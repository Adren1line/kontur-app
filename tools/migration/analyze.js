const fs=require('fs'),acorn=require('acorn'),escope=require('eslint-scope');
const code=fs.readFileSync('work/legacy.js','utf8');
const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'script',ranges:true,locations:true});
const fn=ast.body[0].expression.callee;const body=fn.body.body;
const sm=escope.analyze(ast,{ecmaVersion:2022,sourceType:'script'});
const iife=sm.acquire(fn);
const stmtIdx=pos=>{let lo=0,hi=body.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(body[m].start<=pos)lo=m;else hi=m-1}return lo};
const decl=new Map();for(const v of iife.variables){if(!v.defs.length)continue;decl.set(v.name,{v,kind:v.defs[0].type+(v.defs[0].parent&&v.defs[0].parent.kind?':'+v.defs[0].parent.kind:''),stmt:stmtIdx(v.defs[0].name.start),n:v.defs.length})}
const crossW={};let dup=[];for(const[n,d]of decl){if(d.n>1)dup.push(n);for(const r of d.v.references){if(!r.isWrite())continue;const s=stmtIdx(r.identifier.start);if(s!==d.stmt&&!(r.init)){(crossW[n]=crossW[n]||new Set()).add(s)}}}
const kinds={};for(const d of decl.values())kinds[d.kind]=(kinds[d.kind]||0)+1;
console.log('top statements',body.length,'bindings',decl.size,kinds);console.log('dups',dup);
const cw=Object.entries(crossW).map(([n,s])=>[n,decl.get(n).kind,s.size]);console.log('cross-written bindings',cw.length);console.log(cw.map(x=>x.join(':')).join('  '));
// implicit globals (writes to undeclared)
const glob=new Set();for(const r of sm.globalScope.through)if(r.isWrite())glob.add(r.identifier.name);console.log('implicit global writes',[...glob]);
const reads=new Set();for(const r of sm.globalScope.through)reads.add(r.identifier.name);console.log('free globals',[...reads].sort().join(' '));
fs.writeFileSync('work/analysis.json',JSON.stringify({cw,dups:dup}));
