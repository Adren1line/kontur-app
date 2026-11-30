// Move top-level declarations between modules:  node tools/move.js <targetModule> name1 name2 …
// or delete them:                              node tools/move.js --delete name1 name2 …
// (target relative to src, without .js; created if missing). Leading comments move with the declaration.
// Afterwards run tools/imports.js to fix import lists.
const fs=require('fs'),path=require('path'),acorn=require('acorn');const SRC=path.join(__dirname,'..','src');
const[target,...names]=process.argv.slice(2);const DEL=target==='--delete';const tfile=DEL?null:path.join(SRC,target+'.js');
const files=[];(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory())walk(p);else if(f.endsWith('.js'))files.push(p)}})(SRC);
let moved=[];
for(const file of files){if(file===tfile)continue;let code=fs.readFileSync(file,'utf8');const cm=[];const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',onComment:cm});const cuts=[];
  ast.body.forEach((n,i)=>{const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(!d)return;const ns=d.type==='FunctionDeclaration'||d.type==='ClassDeclaration'?[d.id.name]:d.type==='VariableDeclaration'?d.declarations.map(x=>x.id.name):[];
    if(!ns.some(x=>names.includes(x)))return;if(!ns.every(x=>names.includes(x)))throw new Error(`${path.relative(SRC,file)}: declaration ${ns.join(',')} must move together`);
    // leading comments directly above
    let a=n.start;const prevEnd=i?ast.body[i-1].end:0;for(const c of cm.slice().reverse()){if(c.end<=a&&c.start>=prevEnd&&/^\s*$/.test(code.slice(c.end,a)))a=c.start}
    cuts.push([a,n.end]);moved.push(...ns)});
  if(!cuts.length)continue;let take='';for(const[a,b]of cuts.sort((x,y)=>y[0]-x[0])){take=code.slice(a,b)+'\n'+take;let e=b;while(code[e]==='\n')e++;code=code.slice(0,a)+code.slice(e)}
  fs.writeFileSync(file,code);if(DEL)continue;fs.mkdirSync(path.dirname(tfile),{recursive:true});const t=fs.existsSync(tfile)?fs.readFileSync(tfile,'utf8'):`/**\n * ${target}.js — \n */\n`;fs.writeFileSync(tfile,t.replace(/\n*$/,'\n\n')+take)}
const miss=names.filter(n=>!moved.includes(n));if(miss.length){console.log('not found:',miss.join(', '));process.exit(1)}console.log(DEL?'deleted':'moved',moved.length,DEL?'':'→ '+target);
