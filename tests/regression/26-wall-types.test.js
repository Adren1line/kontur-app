setTimeout(()=>{try{
 const d=S.ents.find(e=>e.type==='door'&&typeOf(byId(e.host)).kind==='knauf');const w=byId(d.host);const G=gklWall(w);
 console.log('ops',wallInfo(w).ops.map(o=>[o.s0,o.s1,o.o.sill,o.o.h]));
 for(const sd of G.sides)for(const ly of sd.layers)console.log('side',sd.side,'k',ly.k,'sx0',ly.sx0,'pieces',ly.pieces.filter(p=>p.z0<1500&&p.z1>500).map(p=>`[${Math.round(p.x0)}..${Math.round(p.x1)} z${Math.round(p.z0)}-${Math.round(p.z1)}]`).join(' '));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
