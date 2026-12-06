// Dimension lines snap to each other (owner 2026-12-06): the two ends and the middle of the dimension line are snap
// points besides the measured points; the grip of the line puts the line through the point, so a snap to the line of
// another dimension lines the two up exactly.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 view.k=0.2;
 const d1=addEnt({type:'dim',kind:'lin',a:P(70000,0),b:P(72000,0),loc:P(71000,-600),layer:'0'});
 const g=dimGeom(d1);
 ok(Math.abs(g.p1.y+600)<1e-6&&Math.abs(g.p2.y+600)<1e-6,'dimension line at y=-600');
 const K=keyPts(d1);
 ok(K.filter(k=>k.k==='end').length===4,'four end points: measured and of the line: '+K.length);
 ok(K.some(k=>k.k==='mid'&&Math.abs(k.p.x-71000)<1e-6&&Math.abs(k.p.y+600)<1e-6),'middle of the dimension line');
 SNAPLAST=null;const s1=findSnap(P(72000-15,-600+12),null,null);
 ok(s1&&s1.k==='end'&&Math.abs(s1.p.x-72000)<1e-6&&Math.abs(s1.p.y+600)<1e-6,'snap to the end of the dimension line: '+JSON.stringify(s1));
 SNAPLAST=null;const s2=findSnap(P(71000+10,-600-8),null,null);
 ok(s2&&s2.k==='mid'&&Math.abs(s2.p.y+600)<1e-6,'snap to the middle of the dimension line: '+JSON.stringify(s2));
 // the next dimension of the chain: its line location is snapped to the end of the first line -> the lines are collinear
 const d2=addEnt({type:'dim',kind:'lin',a:P(72000,0),b:P(73500,0),loc:s1.p,layer:'0'});
 const g2=dimGeom(d2);
 ok(Math.abs(g2.p1.y-g.p2.y)<1e-6&&Math.abs(g2.p1.x-g.p2.x)<1e-6,'chain: the second line starts where the first ends');
 // an aligned dimension snaps too
 const d3=addEnt({type:'dim',kind:'al',a:P(70000,3000),b:P(71000,4000),loc:P(70000,4000),layer:'0'});
 const g3=dimGeom(d3);SNAPLAST=null;const s3=findSnap(P(g3.p2.x+8,g3.p2.y+8),null,null);
 ok(s3&&s3.k==='end'&&Math.hypot(s3.p.x-g3.p2.x,s3.p.y-g3.p2.y)<1e-6,'snap to the end of an aligned dimension line');
 // the grip of the line: the line goes through the point
 const d4=addEnt({type:'dim',kind:'lin',a:P(70000,-2000),b:P(72000,-2000),loc:P(71000,-2300),layer:'0'});
 const G=XT.dim.grips(d4,f=>(p=>{const n=JSON.parse(JSON.stringify(d4));f(n,p,d4);return n}));
 const n4=G[2].apply(P(72000,-600));const g4=dimGeom(n4);
 ok(Math.abs(g4.p1.y+600)<1e-6,'grip: the line through the snapped point, level with the first: '+g4.p1.y);
 ok(XT.dim.keys({type:'dim',kind:'lin',a:P(0,0),b:P(1000,0),loc:P(500,300)}).length===5,'an old dimension without a style gets the points');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
