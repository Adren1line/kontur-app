// Module graph: load-time dependencies between src modules and the resulting load order.
// Module A must load after B when A *executes* code at load time (top-level statements, IIFEs) that
//   • reads a binding imported from B, or
//   • calls a function imported from B — then also after every module that function's body reads from.
// References inside functions that are not called at load time do not count: all functions are hoisted in the bundle.
const fs=require('fs'),path=require('path'),acorn=require('acorn'),escope=require('eslint-scope');
const SRC=path.join(__dirname,'..','src');const {indexBlockOf,readIndexes}=require('./lib/reexports.js');
function listModules(){const all=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f.endsWith('.js'))all.push(path.relative(SRC,p).split(path.sep).join('/').replace(/\.js$/,''))}})(SRC);return all.filter(m=>!indexBlockOf(m))}
function analyze(m,idx){const code=fs.readFileSync(path.join(SRC,m+'.js'),'utf8');const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});
  (function sp(n,par){if(!n||typeof n.type!=='string')return;n.parent=par;for(const k in n){if(k==='parent')continue;const v=n[k];if(Array.isArray(v))v.forEach(c=>sp(c,n));else if(v&&typeof v.type==='string')sp(v,n)}})(ast,null);
  const sm=escope.analyze(ast,{ecmaVersion:2022,sourceType:'module'});const ms=sm.scopes.find(s=>s.type==='module');
  const imp=new Map();for(const n of ast.body)if(n.type==='ImportDeclaration')for(const s of n.specifiers){let mod=path.posix.normalize(path.posix.join(path.posix.dirname(m),n.source.value)).replace(/\.js$/,'');const re=idx.get(mod);if(re){const t=re.get(s.imported.name);if(!t)throw new Error(`${m}.js: ${s.imported.name} не экспортируется из ${mod}.js`);mod=t}imp.set(s.local.name,{mod,name:s.imported.name})};
  const evalTime=ref=>{let s=ref.from;while(s&&s!==ms){if(s.type==='function'){const f=s.block,p=f.parent;if(!(p&&p.type==='CallExpression'&&p.callee===f))return false}s=s.upper}return true};
  // top-level function → modules its body reads from
  const fnUses=new Map();for(const v of ms.variables){const d=v.defs[0];if(d&&d.type==='FunctionName')fnUses.set(v.name,new Set())}
  const topFnOf=pos=>{for(const n of ast.body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(d&&d.type==='FunctionDeclaration'&&pos>=d.start&&pos<d.end)return d.id.name}return null};
  const evalRead=new Set(),evalCall=[];
  for(const v of ms.variables){if(!imp.has(v.name))continue;const src=imp.get(v.name);
    for(const r of v.references){const f=topFnOf(r.identifier.start);if(f)fnUses.get(f).add(src.mod);
      if(evalTime(r)){evalRead.add(src.mod);const p=r.identifier.parent;if(p&&p.type==='CallExpression'&&p.callee===r.identifier)evalCall.push(src)}}}
  return{evalRead,evalCall,fnUses}}
function loadOrder(){const all=listModules();const pref=JSON.parse(fs.readFileSync(path.join(SRC,'modules.json'),'utf8')).filter(m=>all.includes(m));for(const m of all.sort())if(!pref.includes(m))pref.push(m);
  const idx=readIndexes(SRC);const A=new Map(pref.map(m=>[m,analyze(m,idx)]));const deps=new Map();
  for(const[m,a]of A){const d=new Set(a.evalRead);for(const c of a.evalCall){const u=A.get(c.mod)&&A.get(c.mod).fnUses.get(c.name);if(u)for(const x of u)d.add(x)}d.delete(m);deps.set(m,d)}
  const out=[],st=new Map(),cyc=[];
  const visit=(m,stack)=>{if(st.get(m)===2)return;if(st.get(m)===1){cyc.push([...stack,m].join(' → '));return}st.set(m,1);for(const d of[...deps.get(m)].sort((a,b)=>pref.indexOf(a)-pref.indexOf(b)))visit(d,[...stack,m]);st.set(m,2);out.push(m)};
  for(const m of pref)visit(m,[]);if(cyc.length)throw new Error('load-time dependency cycle:\n  '+cyc.join('\n  '));return out}
module.exports={listModules,loadOrder};
if(require.main===module){const o=loadOrder();console.log(o.length,'modules; load order ok');if(process.argv.includes('--print'))console.log(o.join('\n'))}
