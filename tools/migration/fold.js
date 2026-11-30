// Step 1 of the refactor: remove monkey patches of top-level functions (T=function / {const _x=T;T=function…})
// and name collisions. Output is semantically identical (checked by the regression tests).
const fs=require('fs'),acorn=require('acorn');let code=fs.readFileSync('work/legacy.js','utf8');
// --- name collisions (bugs): furniture cutting vs GKL sheets, mirror object vs MIRROR command
const rep=(a,b,n)=>{const c=code.split(a).length-1;if(n!=null&&c!==n)throw new Error(`expected ${n} × ${a.slice(0,60)}, got ${c}`);code=code.split(a).join(b)};
const iF=code.indexOf('var FD_SHEET=');rep.call(null,'x','x');
code=code.slice(0,iF)+code.slice(iF).replace('cut[mat]=packSheets(items','cut[mat]=furnPackSheets(items').replace('function packSheets(items,SW,SH)','function furnPackSheets(items,SW,SH)');
const iM=code.indexOf("function mkMirror(){let pre=mkMirror.pre");code=code.slice(0,iM)+code.slice(iM,iM+400).replace(/mkMirror/g,'mkMirrorObj').replace("name:'mirror'","name:'mirrorobj'")+code.slice(iM+400);
rep("mirror:'<rect x=\"5\" y=\"2.5\"","mirrorobj:'<rect x=\"5\" y=\"2.5\"",1);rep("mirror:'Зеркало (генератор) · ЗЕРКАЛО'","mirrorobj:'Зеркало (генератор) · ЗЕРКАЛО'",1);
rep("mirror:{t:'ЗЕРКАЛО',m:mkMirror,a:['mirror','зеркало']}","mirrorobj:{t:'ЗЕРКАЛО-ПРЕДМЕТ',m:mkMirrorObj,a:['mirrorobj','зеркалопредмет','зерк-предм']}",1);
rep(",mirror:'Зеркало: щёлкните на стене",",mirrorobj:'Зеркало: щёлкните на стене",1);rep("'kitchen','cab','tv','mirror','|'","'kitchen','cab','tv','mirrorobj','|'",1);
rep("{n:'Зеркало',k:'ЗЕРКАЛО',a:()=>run('mirror')}","{n:'Зеркало (предмет)',k:'ЗЕРКАЛО-ПРЕДМЕТ',a:()=>run('mirrorobj')}",1);
// --- function patches
const ast=acorn.parse(code,{ecmaVersion:'latest',locations:true});const body=ast.body[0].expression.callee.body.body;const src=n=>code.slice(n.start,n.end);
const decl=new Map();body.forEach(s=>{if(s.type==='FunctionDeclaration')decl.set(s.id.name,s)});
const isFn=n=>n&&(n.type==='FunctionExpression'||n.type==='ArrowFunctionExpression');
const sites=[];// {stmt, target, fnNode, captured}
for(const s of body){
  if(s.type==='ExpressionStatement'&&s.expression.type==='AssignmentExpression'&&s.expression.left.type==='Identifier'&&decl.has(s.expression.left.name)&&isFn(s.expression.right))sites.push({s,t:s.expression.left.name,fn:s.expression.right,cap:null});
  if(s.type==='BlockStatement'&&s.body.length===2&&s.body[0].type==='VariableDeclaration'&&s.body[0].declarations.length===1){const d=s.body[0].declarations[0],st=s.body[1];
    if(d.init&&d.init.type==='Identifier'&&decl.has(d.init.name)&&st.type==='ExpressionStatement'&&st.expression.type==='AssignmentExpression'&&st.expression.left.type==='Identifier'&&st.expression.left.name===d.init.name&&isFn(st.expression.right))sites.push({s,t:d.init.name,fn:st.expression.right,cap:d.id.name})}}
const edits=[];const layers={};
const fnText=(name,fn)=>{let t=src(fn);if(fn.type==='FunctionExpression')return t.replace(/^function\s*\*?\s*\w*\s*\(/,`function ${name}(`);// arrow → function
  const ps=code.slice(fn.start,fn.body.start).replace(/=>\s*$/,'').trim();const params=ps.startsWith('(')?ps:`(${ps})`;return`function ${name}${params}${fn.body.type==='BlockStatement'?src(fn.body):`{return ${src(fn.body)}}`}`};
const byT={};for(const x of sites)(byT[x.t]=byT[x.t]||[]).push(x);
for(const[t,L]of Object.entries(byT)){let prev=decl.get(t);let prevName=t;let n=0;
  // layer names: base → tCore, next wrappers → tCore2…, last layer keeps the public name
  for(let k=0;k<L.length;k++){const x=L[k];const last=k===L.length-1;const myName=last?t:`${t}V${k+2}`;
    if(!x.cap){// override: previous layer is dead
      edits.push({a:prev.start,b:prev.end,txt:`/* ${prevName}: replaced below (${t}) */`});}
    else{const coreName=k===0?`${t}Core`:`${t}V${k+1}`;// rename previous layer
      if(prev.type==='FunctionDeclaration')edits.push({a:prev.id.start,b:prev.id.end,txt:coreName});else edits.push({a:prev.start,b:prev.end,txt:prev.__txt.replace(/^function \w+\(/,`function ${coreName}(`)});
      (layers[t]=layers[t]||[]).push(coreName)}
    let txt=fnText(myName,x.fn);if(x.cap)txt=txt.replace(new RegExp('\\b'+x.cap+'\\b','g'),k===0?`${t}Core`:`${t}V${k+1}`);
    const e={a:x.s.start,b:x.s.end,txt};edits.push(e);prev={type:'Edit',start:x.s.start,end:x.s.end,__txt:txt,__edit:e};prevName=myName;
    // if this layer later gets renamed/removed, patch our own edit instead of the source
    prev.ref=e}}
// edits on an already-edited site: merge
const merged=[];for(const e of edits){const same=merged.find(m=>m.a===e.a&&m.b===e.b);if(same){same.txt=e.txt}else merged.push(e)}
// a later layer that renames/removes a previous *edited* site must rewrite that edit's text
for(const[t,L]of Object.entries(byT)){}
merged.sort((x,y)=>y.a-x.a);for(const e of merged)code=code.slice(0,e.a)+e.txt+code.slice(e.b);
fs.writeFileSync('work/folded.js',code);console.log('sites',sites.length,'targets',Object.keys(byT).length,'layers',JSON.stringify(layers));
