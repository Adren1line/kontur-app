const fs=require('fs'),acorn=require('acorn');const code=fs.readFileSync(process.argv[2]||'work/legacy.js','utf8');const cm=[];
const ast=acorn.parse(code,{ecmaVersion:'latest',onComment:cm,locations:true});const body=ast.body[0].expression.callee.body.body;
const big=cm.filter(c=>c.type==='Block'||/^ ?-{3,}|={3,}/.test(c.value)).filter(c=>body.some(s=>s.start>c.end)&&!body.some(s=>s.start<c.start&&s.end>c.end));
let ci=0;const out=[];
body.forEach((s,i)=>{while(ci<big.length&&big[ci].end<=s.start){out.push(`\n## [${big[ci].loc.start.line}] ${big[ci].value.replace(/\s+/g,' ').trim().slice(0,150)}`);ci++}
  const names=s.type==='FunctionDeclaration'?[s.id.name]:s.type==='VariableDeclaration'?s.declarations.map(d=>d.id.name||'{..}'):[];
  out.push(`${i}:${s.loc.start.line} ${names.length?names.join(','):code.slice(s.start,s.start+60).replace(/\s+/g,' ')}`)});
fs.writeFileSync('work/outline.txt',out.join('\n'));console.log(out.length)
