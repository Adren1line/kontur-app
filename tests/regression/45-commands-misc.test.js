setTimeout(()=>{try{const w=S.ents.find(w=>w.type==='wall');const wi=wallInfo(w);const pl=placeOnWall(add(w.a,mul(wi.u,1600)),'wall');
 const e=addEnt({type:'fix',kind:'manifold',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:mfDefault('heat','plumber'),layer:ensureLayer('Сантехника')});
 meshState.TQK=2.4;const mb=MB();FIXK.manifold.build(mb,e);const ms=mb.meshes();let n=0;for(const m of ms)n+=m.pos.length/9;console.log('tris',n,'meshes',ms.length);
 const out=ms.map(m=>{const nor=m.smooth?Array.from(smoothNormals(m.pos)):null;return{pos:Array.from(m.pos),nor,color:m.color,op:m.op,smooth:!!m.smooth}});
 require('fs').writeFileSync('mf17_mesh.json',JSON.stringify({mf:out}));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
