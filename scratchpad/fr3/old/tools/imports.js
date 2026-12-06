// Re-generates the import lists of all src modules and the `export` keywords from actual usage.
// Run after moving code between modules:  node tools/imports.js   (or --check to only report)
const fs=require('fs'),path=require('path'),acorn=require('acorn'),escope=require('eslint-scope');
const SRC=path.join(__dirname,'..','src');const CHECK=process.argv.includes('--check');
const BROWSER=new Set('RegExp DOMParser CanvasRenderingContext2D BigInt Path2D Array Blob Boolean CompressionStream DataView Date DecompressionStream Error FileReader Float32Array Float64Array Int16Array Infinity Int32Array JSON Map Math MutationObserver Number Object Promise ResizeObserver IntersectionObserver ArrayBuffer Response Set String THREE TextDecoder TextEncoder URL Uint16Array Uint32Array Uint8Array atob btoa BroadcastChannel clearTimeout console document getComputedStyle indexedDB isFinite isNaN localStorage parseFloat parseInt performance requestAnimationFrame setTimeout undefined window navigator alert structuredClone queueMicrotask NaN Symbol WeakMap Reflect Proxy Image HTMLElement Element Event KeyboardEvent ClipboardItem clearInterval setInterval cancelAnimationFrame location history devicePixelRatio innerWidth innerHeight globalThis arguments encodeURIComponent confirm ImageData Uint8ClampedArray DeviceOrientationEvent DeviceMotionEvent RelativeOrientationSensor matchMedia HTMLElement screen Uint8Array AbortController fetch createImageBitmap crypto CompressionStream DecompressionStream Response btoa atob TextEncoder TextDecoder'.split(' '));
// Блоки с точкой входа: все файлы манифеста (кроме index.js) лежат в src/blocks/<имя>/ — для них index.js генерируется здесь.
const blockOf=new Map(),indexed=new Set();(function(){const bd=path.join(SRC,'blocks');for(const d of fs.readdirSync(bd)){const mf=path.join(bd,d,'block.json');if(!fs.existsSync(mf))continue;const fl=(JSON.parse(fs.readFileSync(mf,'utf8')).files||[]).filter(f=>f!==`src/blocks/${d}/index.js`);
  for(const f of fl)blockOf.set(path.join(SRC,f.replace(/^src\//,'')),d);if(fl.length&&fl.every(f=>f.startsWith(`src/blocks/${d}/`)))indexed.add(d)}})();
const isIndex=f=>{const r=path.relative(SRC,f).split(path.sep);return r.length===3&&r[0]==='blocks'&&r[2]==='index.js'&&indexed.has(r[1])};
const files=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f.endsWith('.js')&&!isIndex(p))files.push(p)}})(SRC);
const mods=files.map(file=>{const code=fs.readFileSync(file,'utf8').replace(/^import \{[\s\S]*?\} from '[^']+';\n/gm,'');const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});
  const sm=escope.analyze(ast,{ecmaVersion:2022,sourceType:'module'});const ms=sm.scopes.find(s=>s.type==='module');
  const decl=new Map();for(const v of ms.variables){const d=v.defs[0];if(d&&d.type!=='ImportBinding')decl.set(v.name,d)}
  const free=new Set();for(const r of ms.through)free.add(r.identifier.name);
  // names imported but used? escope resolves import bindings in module scope: collect references to ImportBinding vars
  for(const v of ms.variables){if(v.defs[0]&&v.defs[0].type==='ImportBinding'&&v.references.length)free.add(v.name)}
  return{file,code,ast,decl,free}});
const owner=new Map();const dup=[];for(const m of mods)for(const n of m.decl.keys()){if(owner.has(n))dup.push(`${n}: ${path.relative(SRC,owner.get(n).file)} & ${path.relative(SRC,m.file)}`);owner.set(n,m)}
if(dup.length){console.log('DUPLICATE top-level names:\n '+dup.join('\n '));process.exit(1)}
const used=new Map();let unresolved=[];const api=new Map();// блок → Map(файл-объявитель → Set(имён)) — то, что другие блоки импортируют
for(const m of mods){m.need=new Map();for(const n of m.free){if(BROWSER.has(n))continue;const o=owner.get(n);if(!o){unresolved.push(`${n} in ${path.relative(SRC,m.file)}`);continue}if(o===m)continue;
  const ob=blockOf.get(o.file),via=ob&&ob!==blockOf.get(m.file)&&indexed.has(ob);
  if(via){const A=api.get(ob)||api.set(ob,new Map()).get(ob);(A.get(o.file)||A.set(o.file,new Set()).get(o.file)).add(n)}
  const tk=via?path.join(SRC,'blocks',ob,'index.js'):o.file;
  (m.need.get(tk)||m.need.set(tk,[]).get(tk)).push(n);(used.get(o)||used.set(o,new Set()).get(o)).add(n)}}
if(unresolved.length){console.log('UNRESOLVED:\n '+[...new Set(unresolved)].slice(0,50).join('\n '));process.exit(1)}
const prettier=require('prettier');(async()=>{const cfg=await prettier.resolveConfig(path.join(SRC,'x.js'));let changed=0;
for(const m of mods){const ex=used.get(m)||new Set();let s=m.code;const ed=[];
  for(const n of m.ast.body){if(n.type==='ImportDeclaration'){let b=n.end;while(s[b]==='\n')b++;ed.push([n.start,b,''])}}
  for(const n of m.ast.body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;const names=d.type==='FunctionDeclaration'||d.type==='ClassDeclaration'?[d.id.name]:d.type==='VariableDeclaration'?d.declarations.map(x=>x.id.name):[];
    if(!names.length)continue;const want=names.some(x=>ex.has(x));if(n.type==='ExportNamedDeclaration'&&!want)ed.push([n.start,n.declaration.start,'']);if(n.type!=='ExportNamedDeclaration'&&want)ed.push([n.start,n.start,'export '])}
  const rel=o=>{let r=path.relative(path.dirname(m.file),o).split(path.sep).join('/');return r.startsWith('.')?r:'./'+r};
  const imp=[...m.need].map(([o,ns])=>`import { ${[...new Set(ns)].sort().join(', ')} } from '${rel(o)}';`).sort((a,b)=>a.split("from '")[1]<b.split("from '")[1]?-1:1).join('\n');
  for(const[a,b,t]of ed.sort((x,y)=>y[0]-x[0]))s=s.slice(0,a)+t+s.slice(b);
  // put imports right after the leading module doc comment
  const hdr=s.match(/^\/\*\*[\s\S]*?\*\/\n/);const h=hdr?hdr[0]:'';s=h+(imp?imp+'\n\n':'')+s.slice(h.length).replace(/^\n+/,'');
  s=await prettier.format(s,{...cfg,parser:'babel'});const orig=fs.readFileSync(m.file,'utf8');
  if(s!==orig){changed++;if(!CHECK)fs.writeFileSync(m.file,s);else console.log('outdated imports:',path.relative(SRC,m.file))}}
// точки входа блоков: ровно те имена, что импортируют другие блоки
for(const b of [...indexed].sort()){const f=path.join(SRC,'blocks',b,'index.js'),A=new Map([...(api.get(b)||new Map())].map(([k,v])=>[k,new Set(v)]));
  // block.json "export": { "./файл.js": [имена] } — имена, которые блок отдаёт наружу заранее (ветки, которые подключатся позже)
  const ex=JSON.parse(fs.readFileSync(path.join(SRC,'blocks',b,'block.json'),'utf8')).export||{};for(const[rel,ns]of Object.entries(ex)){const k=path.join(SRC,'blocks',b,rel);if(!A.has(k))A.set(k,new Set());for(const n of ns)A.get(k).add(n)}
  let s=`// Публичный API блока ${b}; генерируется tools/imports.js — не править вручную.\n`+[...A].map(([file,ns])=>[path.relative(path.dirname(f),file).split(path.sep).join('/'),[...ns].sort()]).sort((x,y)=>x[0]<y[0]?-1:1).map(([r,ns])=>`export { ${ns.join(', ')} } from './${r}';`).join('\n')+'\n';
  s=await prettier.format(s,{...cfg,parser:'babel'});const orig=fs.existsSync(f)?fs.readFileSync(f,'utf8'):null;
  if(s!==orig){changed++;if(!CHECK)fs.writeFileSync(f,s);else console.log('outdated index:',path.relative(SRC,f))}}
console.log(CHECK?(changed?`${changed} modules need tools/imports.js`:'imports up to date'):`imports regenerated (${changed} files changed)`);if(CHECK&&changed)process.exit(1)})();
