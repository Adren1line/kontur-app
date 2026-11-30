setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 // the house: two levels, the second light (tall walls, the slab open over the living room), laundry appliances, curtains, moldings
 const L=S.x.lv.list;if(L.length!==2)throw new Error('levels');
 const tall=S.ents.filter(e=>e.type==='wall'&&e.h>5000);console.log('tall walls',tall.length);if(tall.length<3)throw new Error('tall');
 const kinds=S.ents.filter(e=>e.type==='fix').map(e=>e.kind+(e.cfg.type?':'+e.cfg.type:''));console.log('fixtures L1',kinds.join(' '));
 for(const k of ['washer:column','boiler:round','wheater:one','towel'])if(!kinds.some(x=>x.startsWith(k)))throw new Error('no '+k);
 if(!S.ents.some(e=>e.type==='curtain')||!S.ents.some(e=>e.type==='molding'))throw new Error('decor');
 let n=0;for(const e of S.ents){if(key3(e)===null||['inst','slab','floorz','ceil'].includes(e.type))continue;try{build3(e);n++}catch(err){throw new Error('3d '+e.type+' '+err.message)}}console.log('built',n);
 withLevel(L[1].id,()=>{documentState.docVer++;const sl=S.ents.find(e=>e.type==='slab');const holes=slabHoles(sl);console.log('L2 slab holes',holes.length);if(!holes.some(h=>Math.abs(Math.max(...h.map(p=>p.x))-Math.min(...h.map(p=>p.x))-6000)<2))throw new Error('void');
  if(!S.ents.some(e=>e.type==='rail'))throw new Error('gallery rail');for(const e of S.ents){if(key3(e)===null||['inst','slab','floorz','ceil'].includes(e.type))continue;build3(e)}});
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
