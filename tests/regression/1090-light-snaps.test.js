// Snaps of lights on the plan (owner 2026-12-06): a point light gives its centre and four quadrants, nothing else;
// a linear one adds corners; strips and tracks give ends and middles of segments. No snaps to the strokes of the plan
// symbol, to «Ближайшая» by its circle or to the edges of its 3D. The wiring still finds the light (devAt) by the snap.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 wsView.all=true;view.k=0.1;const R=devR();
 const kinds=['lspot','lspotS','lspotG','lspotH','lpend','lsurf','lchand','lring','lpendL','lwall'];
 const E={};let i=0;
 for(const kind of kinds){E[kind]=addEnt({type:'dev',kind,p:P(2000+i*5000,3000),rot:0,z:2400,layer:'Электрика'});i++}
 documentState.docVer++;
 const sig=e=>keyPts(e).map(k=>k.k).sort().join(',');
 for(const kind of kinds){
  const e=E[kind],ks=keyPts(e).map(k=>k.k);
  ok(!ks.includes('ins'),kind+': no separate insertion point: '+ks);
  ok(ks.filter(k=>k==='cen').length===1,kind+': one centre');
  ok(ks.filter(k=>k==='quad').length===4,kind+': four quadrants');
  const lin=kind==='lpendL';
  ok(ks.filter(k=>k==='end').length===(lin?4:0),kind+': corners only for the linear one: '+ks);
  ok(ks.every(k=>['cen','quad','end','port'].includes(k)),kind+': nothing else: '+ks);
  ok(snapOnly(e),kind+': snapOnly');
 }
 // before: 1 key + a circle + hundreds of 3D edges; the 3D of a spot has edges but none of them is a snap source
 ok(entLines(E.lspot)&&entLines(E.lspot).length>40,'the 3D of a spot has edges');
 // a spot: the centre is the point of the device (the wire is attached there), the quadrants on the circle of the symbol
 const sp=E.lspot,kp=keyPts(sp),cen=kp.find(k=>k.k==='cen');
 ok(dist(cen.p,sp.p)<1e-6,'spot centre = its point');
 const q=kp.filter(k=>k.k==='quad');
 ok(q.every(k=>Math.abs(dist(k.p,sp.p)-0.65*R)<1e-6),'quadrants on the circle of the symbol');
 SNAPLAST=null;let s=findSnap(P(sp.p.x+0.2*R,sp.p.y-0.15*R),null,null);
 ok(s&&s.k==='cen'&&dist(s.p,sp.p)<1e-6,'centre is caught from the area of the symbol: '+JSON.stringify(s));
 ok(!s.m3,'not from the 3D');
 SNAPLAST=null;const qx=q.find(k=>k.p.x>sp.p.x);
 s=findSnap(P(qx.p.x+0.1*R,qx.p.y+0.05*R),null,null);
 ok(s&&s.k==='quad'&&dist(s.p,qx.p)<1e-6,'quadrant: '+JSON.stringify(s));
 // everything around the spot, its 3D edges included, gives only the keys of the light (or nothing)
 const L=entLines(sp);const allowed=new Set(kp.map(k=>k.p.x.toFixed(3)+'|'+k.p.y.toFixed(3)));
 osTypes.near=true;let bad=0,n=0;
 for(let j=0;j<L.length&&n<300;j+=4*3,n++){
  for(const w of [P(L[j],L[j+1]),P((L[j]+L[j+2])/2,(L[j+1]+L[j+3])/2)]){
   SNAPLAST=null;const r=findSnap(w,P(sp.p.x+3000,sp.p.y+2000),null);
   if(r&&!allowed.has(r.p.x.toFixed(3)+'|'+r.p.y.toFixed(3))){bad++;if(bad<3)console.log('stray',JSON.stringify(r),w)}
  }}
 osTypes.near=false;
 ok(bad===0,'snaps to edges of the model / strokes of the symbol: '+bad);
 // a rotated square light: the quadrants are the middles of its sides, turned with it
 const g=E.lspotG;g.rot=Math.PI/3;documentState.docVer++;
 const gq=keyPts(g).filter(k=>k.k==='quad');
 const dirs=gq.map(k=>Math.round(((Math.atan2(k.p.y-g.p.y,k.p.x-g.p.x)-g.rot)*180/Math.PI+720)%360));
 ok(dirs.sort((a,b)=>a-b).join()==='0,90,180,270','quadrants follow the rotation: '+dirs);
 ok(gq.every(k=>Math.abs(dist(k.p,g.p)-0.45*R)<1e-6),'the quadrants of a square are the middles of its sides');
 // the linear light: centre, four middles of sides, four corners; the feed point stays as a connection point
 const ln=E.lpendL,lk=keyPts(ln);
 ok(lk.some(k=>k.k==='port'&&dist(k.p,ln.p)<1e-6),'the feed point of a linear light stays (port)');
 const cn=lk.find(k=>k.k==='cen');
 const ends=lk.filter(k=>k.k==='end');
 ok(ends.every(k=>Math.abs(Math.abs(k.p.x-cn.p.x)-1.35*R)<1e-6&&Math.abs(Math.abs(k.p.y-cn.p.y)-0.25*R)<1e-6),'corners of the outline');
 SNAPLAST=null;s=findSnap(P(ends[0].p.x+0.1*R,ends[0].p.y),null,null);
 ok(s&&s.k==='end'&&dist(s.p,ends[0].p)<1e-6,'corner of a linear light: '+JSON.stringify(s));
 // the wiring: the snap at the light gives a point where devAt finds the device (centre, or the connection point)
 for(const kind of kinds){
  const e=E[kind];SNAPLAST=null;
  const r=findSnap(P(e.p.x+0.1*R,e.p.y+0.1*R),null,null);
  ok(r&&devAt(r.p)&&devAt(r.p).id===e.id,kind+': snap at its point leads to the device: '+JSON.stringify(r));
 }
 // a pendant of the new model: the real outline gives the quadrants
 const pn=addEnt({type:'dev',kind:'lring',p:P(2000,9000),rot:0,z:2400,layer:'Электрика',lc:{dia:800,rings:1,form:'ring1'}});documentState.docVer++;
 // the circle of drafting: centre and four quadrants
 const c=addEnt({type:'circle',c:P(60000,0),r:500,layer:'0'});documentState.docVer++;
 ok(keyPts(c).filter(k=>k.k==='quad').length===4,'circle: four quadrants');
 SNAPLAST=null;s=findSnap(P(60500+8,0+6),null,null);
 ok(s&&s.k==='quad'&&dist(s.p,P(60500,0))<1e-6,'circle quadrant snaps: '+JSON.stringify(s));
 ok(OSN.quad==='Квадрант'&&osTypes.quad===true,'the type «Квадрант» is on by default');
 // a strip and a track: ends and middles of segments, nothing from the 3D
 const tr=addEnt({type:'track',pts:[P(0,20000),P(2000,20000),P(2000,22000)],layer:'Освещение'});
 const tk=XT.track.keys(tr);
 ok(tk.filter(k=>k.k==='end').length===3&&tk.filter(k=>k.k==='mid').length===2,'track: ends and middles of segments');
 ok(snapOnly(tr),'track: snapOnly');
 const lg={type:'ledline',segs:[[[0,0,2600],[1000,0,2600]],[[1000,0,2600],[1000,1000,2600]]]};
 const lk2=XT.ledline.keys(lg);
 ok(lk2.filter(k=>k.k==='mid').length===2&&lk2.filter(k=>k.k==='end').length===3,'strip: ends and middles');
 // other devices are not touched: a socket keeps its insertion point
 const so=addEnt({type:'dev',kind:'sock1',p:P(500,500),rot:0,z:300,layer:'Электрика'});
 ok(keyPts(so).length===1&&keyPts(so)[0].k==='ins'&&!snapOnly(so),'socket: unchanged');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
