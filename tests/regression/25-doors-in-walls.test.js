setTimeout(()=>{try{const fs=require('fs');
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};
 const out=m=>({pos:Array.from(m.pos,v=>Math.round(v)),nor:[],c:m.color,op:m.op,tag:m.tag||''});
 const doors=S.ents.filter(e=>e.type==='door');
 for(const d of doors){const w=byId(d.host);console.log('door',d.id,'w',d.w,'t',d.t,'host',w.id,typeOf(w).kind,'ops',wallInfo(w).ops.map(o=>[Math.round(o.s0),Math.round(o.s1),o.o.type].join(':')).join(' '))}
 const d=doors.find(x=>typeOf(byId(x.host)).kind==='knauf')||doors[0];const w=byId(d.host);
 CAP.length=0;wallLayers3D(w);const wallM=CAP.slice();CAP.length=0;
 buildDoor3(d);const doorM=CAP.slice();
 console.log('wall tags',[...new Set(wallM.map(m=>m.tag))].join('|'));
 console.log('door tags',[...new Set(doorM.map(m=>m.tag))].join('|'));
 // center around door
 const I=opInfo(d);console.log('door center',I.c, 'u',wallInfo(w).u,'th',w.th);
 fs.writeFileSync('door.json',JSON.stringify({m:[...wallM,...doorM].map(out),c:[I.c.x,I.c.y,1000],n:[wallInfo(w).n.x,wallInfo(w).n.y]}));
 // flush electrical panel
 const pn=S.ents.filter(e=>e.type==='dev'&&e.kind&&/eq|panel|shch/.test(e.kind));console.log('panels',pn.map(p=>p.kind+':'+JSON.stringify(p.cfg||{}).slice(0,200)));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
