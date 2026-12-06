setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 const L=LV();const l1=L.list[0],l2=L.list[1];
 // top level: a ceiling slab over a room, then over the whole level
 switchLevel(l2.id,true);const n0=S.ents.length;
 let c=mkSlab(true);let r=c.onPoint(P(2000,2000));const s1=S.ents[S.ents.length-1];
 console.log('room slab',r,s1.type,s1.role,s1.z,s1.th,s1.pts.length);
 if(S.ents.length!==n0+1||s1.type!=='slab'||s1.role!=='ceil'||s1.z!==l2.h+l2.top)throw new Error('ceiling slab over a room');
 const ow=S.ents.find(e=>e.type==='wall'&&wallIsOuter(e));const tie=wallTie(ow);console.log('outer wall tie',JSON.stringify(tie));
 if(Math.abs(tie.above-(s1.z-s1.th-ow.h))>1e-6)throw new Error('wall up to the ceiling slab');
 c=mkSlab(true);r=c.onEnter();const s2=S.ents[S.ents.length-1];console.log('level slab',r,s2.pts.length,s2.role);
 if(s2===s1||s2.role!=='ceil'||s2.pts.length<4)throw new Error('ceiling slab over the level');
 // lower level: the slab of level 2 is already there → nothing added
 switchLevel(l1.id,true);const n1=S.ents.length;c=mkSlab(true);c.onPoint(P(2000,2000));
 if(S.ents.length!==n1)throw new Error('duplicate slab under the level above');
 // a ceiling «по плите» on the top level brings its slab and sits on its bottom
 switchLevel(l2.id,true);S.ents.splice(S.ents.indexOf(s1),1);S.ents.splice(S.ents.indexOf(s2),1);documentState.docVer++;
 const n2=S.ents.length;mkCeil.k='slab';c=mkCeil();c.onInput('к');c.onPoint(P(2000,2000));
 const ce=S.ents.find((e,i)=>i>=n2&&e.type==='ceil'),sl=S.ents.find((e,i)=>i>=n2&&e.type==='slab');
 console.log('ceil',ce&&ce.z,'slab',sl&&sl.z,sl&&sl.th);
 if(!ce||!sl||ce.z!==sl.z-sl.th)throw new Error('ceiling on slab');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
