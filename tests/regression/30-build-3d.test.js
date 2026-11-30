setTimeout(()=>{try{const fs=require('fs');
 if(!V3.inited)init3D();sync3D(true);
 const out=[];const walk=(o,M)=>{};
 // collect meshes by rebuilding through MB capture: override meshGroup and build3
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};
 const C=cutCfg();C.mode='cut';C.h=400;const walls=S.ents.filter(e=>e.type==='wall');
 V3.ctl.target=new THREE.Vector3(1900,2100,1000);V3.cam.position.set(1900-9000,2100-11000,9000);render3Main();const R=cutPlan();
 const scene=[];let miss=new Set();
 for(const e of S.ents){if(!['wall','door','window','ceil','slab','fix','col'].includes(e.type))continue;const r=R.get(e.id);if(r==='hide')continue;CAP.length=0;let ok=false;
   try{if(e.type==='wall'){wallLayers3D(e);ok=true}else if(e.type==='door'){buildDoor3(e);ok=true}else if(e.type==='window'){buildWin3(e);ok=true}else if(XT[e.type]&&XT[e.type].build3){XT[e.type].build3(e);ok=true}}catch(err){miss.add(e.type)}
   if(!ok){miss.add(e.type);continue}
   const k=typeof r==='number'?r:1,z0=+e.z||0;const tf=e.type==='fix';
   for(const m of CAP){let pos=Array.from(m.pos);if(tf){/* fixture meshes are local */const xf=xfLocal(e,e.z||0);const p2=[];for(let i=0;i<pos.length;i+=3){const q=xf(pos[i],pos[i+1],pos[i+2]-(e.z||0));p2.push(q[0],q[1],q[2])}pos=p2}
     if(k<1)for(let i=2;i<pos.length;i+=3)pos[i]=z0+(pos[i]-z0)*k;scene.push({pos:pos.map(v=>Math.round(v)),nor:m.smooth?Array.from(smoothNormals(new Float32Array(pos)),v=>Math.round(v*1000)/1000):[],c:m.color,op:m.op})}}
 console.log('missing builders',[...miss],'meshes',scene.length,'cut',[...R.entries()].map(([id,v])=>byId(id).type+':'+(typeof v==='number'?v.toFixed(2):v)).join(' '));
 fs.writeFileSync('cut.json',JSON.stringify({m:scene,c:[1900,2100,600],e:[1900-9000,2100-11000,9000]}));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
