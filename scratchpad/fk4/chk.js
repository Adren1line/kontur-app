const ms=require('/home/claude/kontur-src/.claude/worktrees/fk4/tools/mesh-simplify.js');const fs=require('fs');
for(const f of process.argv.slice(2)){
 const r=ms.readObj((f.endsWith('.gz')?require('zlib').gunzipSync(fs.readFileSync(f)):fs.readFileSync(f)).toString('utf8'));
 const P=Float64Array.from(r.V);const F=[];for(const g of r.groups)F.push(...g.F);
 const M={P,F:Int32Array.from(F)};
 const w=ms.fixWinding(M);
 console.log(f.split('/').slice(-3,-1).join('/'),'faces',F.length/3,JSON.stringify(w));
}
