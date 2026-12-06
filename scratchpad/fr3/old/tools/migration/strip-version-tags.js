// one-off: remove "v17 · " / "v9.8: " history markers from comments (history lives in git / CHANGELOG.md)
const fs=require('fs'),acorn=require('acorn');const g=require('../graph.js');let n=0;
for(const m of g.listModules()){const f='src/'+m+'.js';let s=fs.readFileSync(f,'utf8');const cm=[];acorn.parse(s,{ecmaVersion:'latest',sourceType:'module',onComment:cm});
  for(const c of cm.reverse()){const t=s.slice(c.start,c.end);let u=t.replace(/\bv\d+(\.\d+)?\s*[·:]\s*/g,'').replace(/\s*\((replaces|new in|since) the v\d+[^)]*\)/g,'');
    u=u.replace(/^\/\* =+\s*\n?\s*/,'/* ').replace(/\s*\n?\s*=+ \*\/$/,' */');if(u!==t){n++;s=s.slice(0,c.start)+u+s.slice(c.end)}}
  fs.writeFileSync(f,s)}
console.log('comments updated',n);
