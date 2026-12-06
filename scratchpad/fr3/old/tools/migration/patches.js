// find monkey-patch sites: reassignment of top-level functions and XT.*.* members
const fs=require('fs'),acorn=require('acorn');const code=fs.readFileSync(process.argv[2]||'work/legacy.js','utf8');
const ast=acorn.parse(code,{ecmaVersion:'latest',locations:true});const body=ast.body[0].expression.callee.body.body;
const fnDecl=new Set(body.filter(s=>s.type==='FunctionDeclaration').map(s=>s.id.name));
const src=n=>code.slice(n.start,n.end);
const isFn=n=>n&&(n.type==='FunctionExpression'||n.type==='ArrowFunctionExpression');
const targ=l=>l.type==='Identifier'?(fnDecl.has(l.name)?l.name:null):(l.type==='MemberExpression'&&/^XT\./.test(src(l))?src(l):null);
const out=[];
body.forEach((s,i)=>{
  const check=(st,wrapVars)=>{if(st.type!=='ExpressionStatement')return;const e=st.expression;const list=e.type==='SequenceExpression'?e.expressions:[e];for(const a of list){if(a.type!=='AssignmentExpression')continue;const t=targ(a.left);if(!t)continue;if(!isFn(a.right)&&a.right.type!=='Identifier')continue;
    out.push({i,line:st.loc.start.line,t,wrap:!!wrapVars.find(v=>v[1]===t),kind:isFn(a.right)?'fn':'ref'})}};
  if(s.type==='ExpressionStatement')check(s,[]);
  if(s.type==='BlockStatement'){const vars=[];for(const st of s.body){if(st.type==='VariableDeclaration')for(const d of st.declarations)if(d.init&&(d.init.type==='Identifier'||d.init.type==='MemberExpression'))vars.push([d.id.name,src(d.init)]);check(st,vars)}}
});
const by={};for(const o of out)(by[o.t]=by[o.t]||[]).push(o);
for(const[t,L]of Object.entries(by))console.log(t.padEnd(24),L.map(o=>`${o.wrap?'wrap':'over'}@${o.line}`).join(' '));
console.log('total',out.length,'targets',Object.keys(by).length);
fs.writeFileSync('work/patches.json',JSON.stringify(out));
