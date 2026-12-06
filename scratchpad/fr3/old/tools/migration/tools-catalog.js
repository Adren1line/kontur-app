// one-off: convert scattered Object.assign(CMDS|TT|TOOL_SVG|CMDHELP|FLY, {...}) into defineTools({...}) per feature module
const fs=require('fs'),path=require('path'),acorn=require('acorn');const SRC='src';
const MAPS={CMDS:'command',TT:'title',TOOL_SVG:'icon',CMDHELP:'help',FLY:'fly'};
const files=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f.endsWith('.js'))files.push(p)}})(SRC);
const src={},ast={},declMod=new Map();
for(const f of files){src[f]=fs.readFileSync(f,'utf8');ast[f]=acorn.parse(src[f],{ecmaVersion:'latest',sourceType:'module'});for(const n of ast[f].body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(!d)continue;if(d.type==='FunctionDeclaration')declMod.set(d.id.name,f);if(d.type==='VariableDeclaration')for(const x of d.declarations)declMod.set(x.id.name,f)}}
const txt=(f,n)=>src[f].slice(n.start,n.end);
// central CMDS literal: key → make-function module
const central=new Map();{const f='src/blocks/commands/commands.js';for(const n of ast[f].body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(d&&d.type==='VariableDeclaration'&&d.declarations[0].id.name==='CMDS')for(const p of d.declarations[0].init.properties)central.set(p.key.name||p.key.value,p.value)}}
const firstId=v=>{if(!v)return null;if(v.type==='Identifier')return v.name;let found=null;(function w(n){if(found||!n||typeof n.type!=='string')return;if(n.type==='CallExpression'&&n.callee.type==='Identifier'&&declMod.has(n.callee.name)){found=n.callee.name;return}for(const k in n){const c=n[k];if(Array.isArray(c))c.forEach(w);else if(c&&typeof c.type==='string')w(c)}})(v);return found};
const rec=new Map();const cuts=new Map();let dups=[];
for(const f of files){for(const n of ast[f].body){if(n.type!=='ExpressionStatement')continue;const e=n.expression;if(e.type!=='CallExpression'||txt(f,e.callee)!=='Object.assign'||e.arguments.length!==2)continue;const map=e.arguments[0].type==='Identifier'&&e.arguments[0].name;if(!MAPS[map])continue;const obj=e.arguments[1];if(obj.type!=='ObjectExpression'||obj.properties.some(p=>p.type!=='Property'||p.computed))continue;
  for(const p of obj.properties){const k=p.key.name||p.key.value;const r=rec.get(k)||{id:k,from:f,fields:{}};const fld=MAPS[map];if(r.fields[fld])dups.push(k+'.'+fld);r.fields[fld]=txt(f,p.value);if(fld==='command'){const m=p.value.properties&&p.value.properties.find(q=>q.key&&q.key.name==='m');r.make=firstId(m&&m.value)}rec.set(k,r)}
  (cuts.get(f)||cuts.set(f,[]).get(f)).push([n.start,n.end])}}
// target module per tool
for(const r of rec.values()){let mk=r.make;if(!mk&&central.has(r.id))mk=firstId(central.get(r.id).properties.find(q=>q.key.name==='m').value);r.target=(mk&&declMod.get(mk))||r.from;if(r.target==='src/blocks/commands/commands.js')r.target=r.from}
for(const[f,L]of cuts){let s=src[f];for(const[a,b]of L.sort((x,y)=>y[0]-x[0])){let e=b;while(s[e]==='\n')e++;s=s.slice(0,a)+s.slice(e)}src[f]=s}
const by=new Map();for(const r of rec.values())(by.get(r.target)||by.set(r.target,[]).get(r.target)).push(r);
const ORDER=['command','title','icon','help','fly'];
for(const[f,L]of by){src[f]=src[f].replace(/\n*$/,'\n')+'\n/* ---------- tools ---------- */\ndefineTools({\n'+L.map(r=>`  ${/^[a-z_$][\w$]*$/i.test(r.id)?r.id:JSON.stringify(r.id)}: {\n${ORDER.filter(k=>r.fields[k]).map(k=>`    ${k}: ${r.fields[k]}`).join(',\n')}\n  }`).join(',\n')+'\n});\n'}
for(const f of files)fs.writeFileSync(f,src[f]);
console.log('tools',rec.size,'modules',by.size,'duplicates',dups.join(' ')||'none');for(const[f,L]of by)console.log(' ',f,L.map(r=>r.id).join(' '));
