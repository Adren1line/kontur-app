setTimeout(()=>{try{const OX=6100000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+8100,-100));W(P(OX+8100,-100),P(OX+8100,4100));W(P(OX+8100,4100),P(OX-100,4100));W(P(OX-100,4100),P(OX-100,-100));
 const mid=W(P(OX+4000,0),P(OX+4000,4000));syncWalls();
 const op=addEnt({type:'opening',host:mid.id,t:2000,...opDefaults(),w:1200,h:2300,layer:'Стены'});
 const dr=addEnt({type:'door',host:S.ents.find(e=>e.type==='wall').id,t:1000,w:900,h:2100,layer:ensureLayer('Двери')});
 syncWalls();
 // room fill
 const r=fillRoom(P(OX+1500,2000),{floor:'lam',ceil:'stretch',walls:true,wallK:'paint',col:'#eeeeee',plinth:true});console.log('fill',JSON.stringify(r));
 if(!r||!r.floor||!r.ceil||r.walls<3||!r.plinth)throw new Error('room fill');
 const again=fillRoom(P(OX+1500,2000),{floor:'lam',ceil:'stretch',walls:true,plinth:false});console.log('again',JSON.stringify(again));if(again.floor||again.ceil||again.walls)throw new Error('duplicates');
 // outlines with openings
 const a0=Math.abs(polyArea(zoneOutlineAt(P(OX+1500,2000),'wall')))/1e6,a1=Math.abs(polyArea(zoneOutlineAt(P(OX+1500,2000),'mid')))/1e6,a2=Math.abs(polyArea(zoneOutlineAt(P(OX+1500,2000),'join')))/1e6;
 console.log('room area: by wall',a0.toFixed(3),'to mid of openings',a1.toFixed(3),'joined through the opening',a2.toFixed(3));
 if(!(a1>a0&&a2>a1*1.8))throw new Error('opening modes');
 // split and merge
 const z=S.ents.find(e=>e.type==='floorz');const nz=splitZone(z,P(OX+2000,-500),P(OX+2000,4500),'t');console.log('split',!!nz,'areas',(Math.abs(polyArea(z.pts))/1e6).toFixed(2),(Math.abs(polyArea(nz.pts))/1e6).toFixed(2),'joins',z.joins.length);
 if(!nz||!z.joins.length)throw new Error('split');
 const z2=addEnt({type:'floorz',pts:zoneOutlineAt(P(OX+6000,2000),'wall'),pre:'tile',name:'',ffl:0,layers:floorLayersOf('tile'),slope:{mode:'none'},layer:'Полы'});
 const m=mergeZones([z,nz]);console.log('merged back',(Math.abs(polyArea(m.pts))/1e6).toFixed(2));
 const m2=mergeZones([m,z2]);console.log('merged across the opening',(Math.abs(polyArea(m2.pts))/1e6).toFixed(2),'zones left',S.ents.filter(e=>e.type==='floorz'&&e.pts.some(p=>p.x>OX-500)).length);
 if(!(Math.abs(polyArea(m2.pts))/1e6>a0*2))throw new Error('merge');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
