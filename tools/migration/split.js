// Migration step 2: split the folded single-scope script into ES modules (src/**) by the manifest.
//  • top-level bindings used by other modules are exported / imported explicitly;
//  • mutable `let/var` written from another module become fields of the home module's state object;
//  • build order = topological order of evaluation-time dependencies (written to src/modules.json).
const fs=require('fs'),path=require('path'),acorn=require('acorn'),escope=require('eslint-scope');
const code=fs.readFileSync('work/folded.js','utf8');const MAN=JSON.parse(fs.readFileSync('tools/manifest.json','utf8'));const DESC=JSON.parse(fs.readFileSync('tools/descriptions.json','utf8'));
const ast=acorn.parse(code,{ecmaVersion:'latest',ranges:true,locations:true});
const iife=ast.body[0].expression.callee;const body=iife.body.body;
// parents
(function setParents(n,p){if(!n||typeof n.type!=='string')return;n.parent=p;for(const k in n){if(k==='parent')continue;const v=n[k];if(Array.isArray(v))v.forEach(c=>c&&typeof c.type==='string'&&setParents(c,n));else if(v&&typeof v.type==='string')setParents(v,n)}})(ast,null);
const sm=escope.analyze(ast,{ecmaVersion:2022,sourceType:'script'});const top=sm.acquire(iife);
// statement → module
const modOf=new Array(body.length);{let k=0;for(let i=0;i<body.length;i++){while(k+1<MAN.length&&MAN[k+1][0]<=i)k++;modOf[i]=MAN[k][1]}}
const stmtAt=pos=>{let lo=0,hi=body.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(body[m].start<=pos)lo=m;else hi=m-1}return lo};
// chunks: leading comments/whitespace belong to the following statement; drop the 'use strict' directive
const chunkStart=i=>i===0?body[0].start:body[i-1].end;
// bindings
const B=new Map();for(const v of top.variables){if(!v.defs.length)continue;const d=v.defs[0];B.set(v.name,{v,name:v.name,stmt:stmtAt(d.name.start),type:d.type,kind:d.parent&&d.parent.kind,decl:d.parent,declarator:d.node})}
for(const b of B.values())b.mod=modOf[b.stmt];
// eval-time reference? (not inside a function body, IIFEs are transparent)
function evalTime(ref){let s=ref.from;while(s&&s!==top){if(s.type==='function'){const f=s.block;const p=f.parent;if(!(p&&p.type==='CallExpression'&&p.callee===f))return false}s=s.upper}return true}
// shared mutable bindings
const shared=new Map();// name → stateObjName
const stateName=m=>{const b=path.basename(m).replace(/-(\w)/g,(_,c)=>c.toUpperCase());return b+'State'};
for(const b of B.values()){if(b.type!=='Variable'||b.kind==='const')continue;const ext=b.v.references.some(r=>r.isWrite()&&!r.init&&modOf[stmtAt(r.identifier.start)]!==b.mod);if(ext)shared.set(b.name,stateName(b.mod))}
// edits per statement (positions are absolute)
const edits=[];
for(const[name,st]of shared){const b=B.get(name);
  for(const r of b.v.references){const id=r.identifier;if(r.init)continue;const p=id.parent;
    if(p&&p.type==='Property'&&p.shorthand&&p.value===id){edits.push({a:id.start,b:id.end,t:`${name}:${st}.${name}`})}else edits.push({a:id.start,b:id.end,t:`${st}.${name}`})}}
// declarations of shared bindings → state object fields
const stateDecl=new Map();// module → [{name,init,stmt}]
for(const[name,st]of shared){const b=B.get(name);const d=b.declarator;(stateDecl.get(b.mod)||stateDecl.set(b.mod,[]).get(b.mod)).push({name,init:d.init?code.slice(d.init.start,d.init.end):'undefined',stmt:b.stmt,decl:b.decl,d})}
for(const[m,L]of stateDecl){const byStmt=new Map();for(const x of L)(byStmt.get(x.stmt)||byStmt.set(x.stmt,[]).get(x.stmt)).push(x);
  for(const[si,xs]of byStmt){const decl=xs[0].decl;const all=decl.declarations;const moved=new Set(xs.map(x=>x.name));
    const fields=xs.map(x=>`${x.name}=${applyEdits(x.d.init?x.d.init.start:0,x.d.init?x.d.init.end:0)}`);
    const keep=all.filter(d=>!moved.has(d.id.name));const st=xs[0].stmt;const S=stateName(m);
    const keepTxt=keep.length?`${decl.kind} ${keep.map(d=>applyEdits(d.start,d.end)).join(',')};`:'';
    edits.push({a:decl.start,b:decl.end,t:keepTxt+xs.map(x=>`${S}.${x.name}=${x.d.init?applyEdits(x.d.init.start,x.d.init.end):'undefined'};`).join(''),whole:true})}}
function applyEdits(a,b){let s=code.slice(a,b);const E=edits.filter(e=>!e.whole&&e.a>=a&&e.b<=b).sort((x,y)=>y.a-x.a);for(const e of E)s=s.slice(0,e.a-a)+e.t+s.slice(e.b-a);return s}
// text of a statement chunk with edits (whole-declaration edits override)
function stmtText(i){const a=chunkStart(i),b=body[i].end;const W=edits.filter(e=>e.whole&&e.a>=a&&e.b<=b).sort((x,y)=>y.a-x.a);
  let s='';let cur=a;const parts=[];const W2=W.slice().sort((x,y)=>x.a-y.a);for(const w of W2){parts.push(applyEdits(cur,w.a));parts.push(w.t);cur=w.b}parts.push(applyEdits(cur,b));s=parts.join('');if(i===0)s=s.replace(/^\s*'use strict';/,'');return s}
// references between modules
const uses=new Map(),evalDeps=new Map(),exported=new Set();
for(const b of B.values())for(const r of b.v.references){const si=stmtAt(r.identifier.start);const m=modOf[si];if(m===b.mod)continue;
  if(shared.has(b.name)){const st=shared.get(b.name);(uses.get(m)||uses.set(m,new Map()).get(m)).set(st,b.mod)}else{(uses.get(m)||uses.set(m,new Map()).get(m)).set(b.name,b.mod);exported.add(b.name)}
  if(evalTime(r)){(evalDeps.get(m)||evalDeps.set(m,new Set()).get(m)).add(b.mod)}}
for(const st of new Set(shared.values()))exported.add(st);
// modules in first-appearance order
const mods=[...new Set(modOf)];
// topological order by eval-time deps, ties by first appearance
const order=[];const state=new Map();const cyc=[];
function visit(m,stack){if(state.get(m)===2)return;if(state.get(m)===1){cyc.push([...stack,m].join(' → '));return}state.set(m,1);for(const d of [...(evalDeps.get(m)||[])].sort((a,b)=>mods.indexOf(a)-mods.indexOf(b)))visit(d,[...stack,m]);state.set(m,2);order.push(m)}
for(const m of mods)visit(m,[]);
// emit
fs.rmSync('src',{recursive:true,force:true});
for(const m of mods){const file=path.join('src',m+'.js');fs.mkdirSync(path.dirname(file),{recursive:true});const idx=[];modOf.forEach((x,i)=>{if(x===m)idx.push(i)});
  let out=`/**\n * ${m}.js — ${DESC[m]||''}\n */\n`;const imp=new Map();for(const[name,from]of(uses.get(m)||new Map())){(imp.get(from)||imp.set(from,[]).get(from)).push(name)}
  for(const[from,names]of[...imp].sort((a,b)=>a[0]<b[0]?-1:1)){let rel=path.relative(path.dirname(m),from);if(!rel.startsWith('.'))rel='./'+rel;out+=`import { ${names.sort().join(', ')} } from '${rel}.js';\n`}
  const sts=stateDecl.has(m)?stateName(m):null;if(sts)out+=`\n/** Mutable state of this module shared with other modules. */\nexport const ${sts} = {};\n`;
  for(const i of idx){let t=stmtText(i);const s=body[i];
    const names=s.type==='FunctionDeclaration'?[s.id.name]:s.type==='VariableDeclaration'?s.declarations.map(d=>d.id.name):[];
    if(names.some(n=>exported.has(n))&&!(s.type==='VariableDeclaration'&&names.every(n=>shared.has(n)))){const off=s.start-chunkStart(i);t=t.slice(0,off)+'export '+t.slice(off)}
    out+=t}
  fs.writeFileSync(file,out+'\n')}
fs.copyFileSync('work/shell.html','src/index.html');fs.writeFileSync('src/modules.json',JSON.stringify(order,null,1));
fs.writeFileSync('work/shared.json',JSON.stringify([...shared]));console.log('modules',mods.length,'shared mutable',shared.size,'exports',exported.size,'cycles',cyc.length);if(cyc.length)console.log(cyc.slice(0,15).join('\n'));
console.log([...new Set(shared.values())].map(s=>s+': '+[...shared].filter(x=>x[1]===s).map(x=>x[0]).join(',')).join('\n'));
