setTimeout(()=>{try{
 const edgesOpen=pos=>{const k=i=>Math.round(pos[i]*10)+','+Math.round(pos[i+1]*10)+','+Math.round(pos[i+2]*10);const E=new Map();for(let t=0;t<pos.length;t+=9){const v=[k(t),k(t+3),k(t+6)];for(let a=0;a<3;a++){const p=v[a],q=v[(a+1)%3];if(p===q)continue;const key=p<q?p+'|'+q:q+'|'+p;E.set(key,(E.get(key)||0)+1)}}let open=0;for(const c of E.values())if(c!==2)open++;return open};
 // 1 · continuous sweep is watertight
 const mb=MB();const RP=roundPath([[0,0,0],[800,0,0],[800,600,0],[800,600,500],[200,600,500]],60);mb.sweep(RP.pts,10,'#ccc',14);const ms=mb.meshes();
 console.log('sweep groups',ms.length,'smooth',ms[0].smooth,'tris',ms[0].pos.length/9,'open edges',edgesOpen(ms[0].pos),'bends',RP.bends.length);
 if(edgesOpen(ms[0].pos)!==0)throw new Error('sweep not watertight');
 // 2 · tube is now capped + smooth
 const m2=MB();m2.tube([0,0,0],[0,0,300],10,'#aaa',14);const t2=m2.meshes()[0];console.log('tube smooth',t2.smooth,'open',edgesOpen(t2.pos),'segments',t2.pos.length/9/4);if(edgesOpen(t2.pos))throw new Error('tube open');
 // 3 · quality scales tessellation
 const cnt=q=>{meshState.TQK=q;const m=MB();m.tube([0,0,0],[100,0,0],10,'#aaa',14);return m.meshes()[0].pos.length/9};console.log('tris fast/high/max',cnt(1),cnt(1.6),cnt(2.4));meshState.TQK=1.6;
 // 4 · pipes: rigid PPR and flex PEX, no gaps between body pieces
 meshGroup=ms=>ms;const out={};
 for(const[mat,nm]of[['PPR PN20 армированный','ppr'],['PE-Xc (PEX) сшитый полиэтилен','pex']]){const e=addEnt({type:'pipe',sys:'hvs',d:20,mat,z:300,pts:[P(0,0),P(1000,0),P(1000,700),P(300,1100)],layer:S.cur});
   const g=XT.pipe.build3(e);const body=g.find(m=>/^Труба/.test(m.tag));console.log(nm,'meshes',g.length,'body open edges',edgesOpen(body.pos),'tags',[...new Set(g.map(m=>m.tag))].join(' | '));if(edgesOpen(body.pos))throw new Error('pipe body open');
   out[nm]=g.map(m=>({pos:Array.from(m.pos),nor:Array.from(m.smooth?smoothNormals(m.pos):m.pos.map(()=>0)),color:m.color,op:m.op,smooth:!!m.smooth}))}
 // 5 · sanPipe continuous
 const m5=MB();sanPipe(m5,[[0,0,0],[0,0,200],[150,0,200]],8,'#c9a640',30,18);console.log('sanPipe open',edgesOpen(m5.meshes()[0].pos));
 // 6 · groups & repeat
 console.log('grp circle',grpItems('circle').map(i=>i.k+':'+i.n).join(','),'grp of ellipse',grpOf('ellipse'),'arc items',grpItems('arc').length);
 startCmd('polygon');commandsState.cmd.onValue(8);commandsState.cmd.onPoint(P(0,0));commandsState.cmd.onPoint(P(500,0));console.log('poly ents',S.ents.filter(e=>e.type==='pline'&&e.pts.length===8).length,'cmd',commandsState.cmd&&commandsState.cmd.name);
 const n0=S.ents.length;LASTRUN();console.log('repeat started',commandsState.cmd&&commandsState.cmd.name,'prompt',promptText());commandsState.cmd.onPoint(P(2000,0));commandsState.cmd.onPoint(P(2300,0));console.log('8-gon again',S.ents.length-n0,S.ents[S.ents.length-1].pts.length);
 startCmd('ellipse');console.log('GRPLAST circle →',GRPLAST.circle);endCmd(true);
 require('fs').writeFileSync('pipe17_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
