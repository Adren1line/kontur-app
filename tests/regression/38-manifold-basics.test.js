setTimeout(()=>{try{const w=S.ents.find(w=>w.type==='wall');const wi=wallInfo(w);
 const pl=placeOnWall(add(w.a,mul(wi.u,800)),'wall');
 const out={};
 for(const t of ['water','heat','ufh'])for(const mode of ['plumber','owner']){const e=addEnt({type:'fix',kind:'manifold',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:mfDefault(t,mode),layer:ensureLayer('Сантехника')});
  if(t==='water'&&mode==='plumber')mfAutoWater(e);
  const P=portsOf(e);const g=XT.fix.build3(e);const mb=MB();FIXK.manifold.build(mb,e);const ms=mb.meshes();out[t+'_'+mode]=ms.map(m=>({pos:Array.from(m.pos),color:m.color,op:m.op}));
  const it=mfItems(e);console.log(t,mode,'ports',P.length,P.slice(0,3).map(q=>q.n+'@'+Math.round(q.z)).join(' | '),'meshes',ms.length,'items',it.length,'spec',FIXK.manifold.spec(e).length);
  if(t==='water'&&mode==='plumber')console.log(it.map(x=>x.join(' × ')).join('\n'));
  FIXK.manifold.panel(e);FIXK.manifold.info(e);FIXK.manifold.plan(e);console.log('  clash',mfClash(e).map(c=>c.msg).join(' // ')||'none')}
 require('fs').writeFileSync('mf_mesh.json',JSON.stringify(out));
 const e=S.ents.find(x=>x.kind==='manifold');manifoldState.MFNODE=e.id;mfSetMode(e,'owner');console.log('owner inlet',e.cfg.lines[0].inlet.map(k=>k.k).join(','));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
