setTimeout(()=>{try{const w=S.ents.find(w=>w.type==='wall');const wi=wallInfo(w);const pl=placeOnWall(add(w.a,mul(wi.u,800)),'wall');const out={};
 const mk=(t,f)=>{const e=addEnt({type:'fix',kind:'manifold',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:mfDefault(t,'plumber'),layer:ensureLayer('Сантехника')});f&&f(e.cfg);return e};
 const cases={
  water_v:c=>{c.lines.forEach(L=>{L.ori='v'})},
  water_up:c=>{c.lines.forEach(L=>{L.inMode='up'})},
  heat_tank:null,
  heat_vtop:c=>{c.lines.forEach(L=>{L.ori='v';L.inFrom='up';L.outDir='front'})},
  water_pipe:c=>{c.pipes=[{id:'a',sys:'hvs',d:20,pts:[[0,90,500],[0,90,300],[400,90,300]]}]}};
 for(const[k,f]of Object.entries(cases)){const t=k.split('_')[0];const e=mk(t,f);const g=mfLay(e);const mb=MB();FIXK.manifold.build(mb,e);const ms=mb.meshes();out[k]=ms.map(m=>({pos:Array.from(m.pos),color:m.color,op:m.op}));
  console.log(k,'ports',portsOf(e).length,portsOf(e).slice(0,2).map(q=>q.n+'@'+Math.round(q.z)).join(' | '),'meshes',ms.length,'clash',mfClash(e).map(x=>x.msg).join(' // ')||'none','walls',g.items.filter(i=>i.kind==='wall').length,'items',mfItems(e).length);if(k==='water_pipe')console.log(mfItems(e).filter(x=>/Труба в узле|Отвод/.test(x[0])),mfPorts(e).filter(p=>/труба/.test(p.n)).map(p=>p.n+'@'+p.x+','+p.z))}
 require('fs').writeFileSync('mf2_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
