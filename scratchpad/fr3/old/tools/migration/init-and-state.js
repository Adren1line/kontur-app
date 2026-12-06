// one-off: (1) module state objects become literals;  (2) DOM wiring done at load time moves into init<Module>() called by app/boot.js
const fs=require('fs'),path=require('path'),acorn=require('acorn'),escope=require('eslint-scope');const g=require('../graph.js');
const KEEP=/^(XT\.|FIXK\.|DEVK\.|MFC\.|PK\.|SANLIB0\.|Object\.assign\(|defineTools\(|Object\.entries\(\{|\[\n?\s*'Нагрузка'|try \{\s*(Object\.assign\(themeState|GRPLAST|curWS|const o = JSON\.parse\(localStorage\.getItem\('kontur\.snapk'))/;
const order=g.loadOrder();const inits=[];
for(const m of order){if(m==='app/boot')continue;const file='src/'+m+'.js';let code=fs.readFileSync(file,'utf8');
  let ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});
  // (1) state literal
  const stDecl=ast.body.find(n=>n.type==='ExportNamedDeclaration'&&n.declaration&&n.declaration.type==='VariableDeclaration'&&/State$/.test(n.declaration.declarations[0].id.name)&&code.slice(n.declaration.declarations[0].init.start,n.declaration.declarations[0].init.end)==='{}');
  if(stDecl){const S=stDecl.declaration.declarations[0].id.name;const asg=ast.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&n.expression.operator==='='&&n.expression.left.type==='MemberExpression'&&n.expression.left.object.name===S&&!n.expression.left.computed);
    if(asg.length){const first=asg[0].start;// identifiers used by initializers must be declared before the first assignment (or be functions)
      const declPos=new Map();for(const n of ast.body){const d=n.type==='ExportNamedDeclaration'?n.declaration:n;if(!d)continue;if(d.type==='FunctionDeclaration')declPos.set(d.id.name,-1);if(d.type==='VariableDeclaration')for(const x of d.declarations)declPos.set(x.id.name,n.start)}
      const ok=a=>{let good=true;(function w(n){if(!good||!n||typeof n.type!=='string')return;if(n.type==='Identifier'&&declPos.has(n.name)&&declPos.get(n.name)>=first)good=false;for(const k in n){if(k==='parent')continue;const c=n[k];if(Array.isArray(c))c.forEach(w);else if(c&&typeof c.type==='string'&&!(k==='property'&&!n.computed)&&!(k==='key'&&n.type==='Property'&&!n.computed))w(c)}})(a.expression.right);return good};
      const fold=asg.filter(ok);const lit='{\n'+fold.map(a=>`  ${a.expression.left.property.name}: ${code.slice(a.expression.right.start,a.expression.right.end)}`).join(',\n')+'\n}';
      const cuts=fold.map(a=>[a.start,a.end,'']);cuts.push([stDecl.start,stDecl.end,'']);
      const doc=`/** Mutable state of this module that other modules read or change. */\nexport const ${S} = ${lit};\n`;
      for(const[a,b,t]of cuts.sort((x,y)=>y[0]-x[0])){let e=b;while(code[e]==='\n')e++;code=code.slice(0,a)+t+code.slice(e)}
      // insert at the old place of the first assignment: find by re-parse position of first kept statement after imports
      const ast2=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module'});const cmt=code.indexOf('/** Mutable state of this module');
      let at=ast2.body.find(n=>n.type!=='ImportDeclaration');at=at?at.start:code.length;
      // keep it where the first assignment was if possible (after any earlier declarations it depends on)
      const firstNonFold=asg.find(a=>!fold.includes(a));
      code=code.replace(/\/\*\* Mutable state of this module shared with other modules\. \*\/\n/,'');
      const pos=Math.min(...fold.map(a=>a.start));// position in the old code; recompute: insert before the statement that followed it
      fs.writeFileSync(file,code);ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});
      // place: before the first top-level statement that references S
      const refStmt=ast.body.find(n=>n.type!=='ImportDeclaration'&&new RegExp('\\b'+S+'\\b').test(code.slice(n.start,n.end)));
      const ins=refStmt?refStmt.start:code.length;code=code.slice(0,ins)+doc+code.slice(ins);ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module',ranges:true});
      if(firstNonFold)console.log('state kept as assignment:',m,code.slice(firstNonFold.start,firstNonFold.start+60))}}
  // (2) init
  const fx=ast.body.filter(n=>!['ImportDeclaration','ExportNamedDeclaration','FunctionDeclaration','VariableDeclaration','ClassDeclaration'].includes(n.type)).filter(n=>{const t=code.slice(n.start,n.end);if(KEEP.test(t))return false;if(n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&n.expression.left.type==='MemberExpression'&&/State$/.test(n.expression.left.object.name||''))return false;return true});
  if(!fx.length){fs.writeFileSync(file,code);continue}
  const nm='init'+path.basename(m).replace(/(^|-)(\w)/g,(_,a,c)=>c.toUpperCase());let body='';const cuts=[];
  for(const n of fx){body+=code.slice(n.start,n.end)+'\n';cuts.push([n.start,n.end])}
  for(const[a,b]of cuts.sort((x,y)=>y[0]-x[0])){let e=b;while(code[e]==='\n')e++;code=code.slice(0,a)+code.slice(e)}
  code=code.replace(/\n*$/,'\n')+`\n/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */\nexport function ${nm}() {\n${body}}\n`;
  fs.writeFileSync(file,code);inits.push([m,nm,fx.length])}
// boot: call inits in load order
const bf='src/app/boot.js';let b=fs.readFileSync(bf,'utf8');const ast=acorn.parse(b,{ecmaVersion:'latest',sourceType:'module'});const iife=ast.body.find(n=>n.type==='ExpressionStatement'&&/^\(async/.test(b.slice(n.start,n.start+10)));
b=b.slice(0,iife.start)+`/* ---------- start-up: wire the UI modules to the page (in load order), then load the project ---------- */\n${inits.map(([m,nm])=>`${nm}();`).join('\n')}\n`+b.slice(iife.start);fs.writeFileSync(bf,b);
console.log(inits.map(x=>x.join(' ')).join('\n'));
