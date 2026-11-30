setTimeout(()=>{try{
 for(const e of S.ents.filter(e=>e.type==='wire')){const R=wireRoute(e);if(R.dips&&R.dips.length)console.log('w'+e.id,R.method,'dips',R.dips.map(d=>`(${Math.round(d.p.x)},${Math.round(d.p.y)}) z=${Math.round(d.z)} beam ${d.zb}`).join(' '),'zs',[...new Set(R.pts3.map(p=>Math.round(p[2])))].join(','),'len',Math.round(R.len),'vert',Math.round(R.vert))}
 // force a long ceiling wire across the beam
 const a=S.ents.find(e=>e.type==='dev'&&(DEVK[e.kind]||{}).f==='light');const b=S.ents.filter(e=>e.type==='dev'&&(DEVK[e.kind]||{}).f==='light').slice(-1)[0];
 const beam=S.ents.find(e=>e.type==='beam');console.log('beam',JSON.stringify(beam.a),JSON.stringify(beam.b),beam.zt,beam.h);
 const w=addEnt({type:'wire',pts:[P(3000,800),P(3000,3500)],group:1,cable:'ВВГнг(А)-LS 3×1,5',method:'ceil',z:2600,from:null,to:null,layer:ensureLayer('Электрика')});
 const R=wireRoute(w);console.log('test wire dips',R.dips.length,'pts',R.pts3.map(p=>Math.round(p[1])+':'+Math.round(p[2])).join(' '),'issues',R.issues.map(i=>i.msg.slice(0,40)).join('|'));
 // lower ceiling under beam -> should detour or fail
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
