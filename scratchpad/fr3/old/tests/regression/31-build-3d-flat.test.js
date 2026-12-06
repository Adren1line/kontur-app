setTimeout(()=>{try{if(!V3.inited)init3D();sync3D(true);
 V3.ctl.target.set(1900,2100,1000);V3.cam.position.set(1900-9000,2100-11000,9000);
 const cam=V3.cam.position,T=V3.ctl.target;let dx=T.x-cam.x,dy=T.y-cam.y;const l=Math.hypot(dx,dy);dx/=l;dy/=l;console.log('flat test',Math.abs(cam.z-T.z)/l);
 for(const w of S.ents.filter(e=>e.type==='wall')){const sd=p=>(p.x-T.x)*dx+(p.y-T.y)*dy;console.log(w.id,JSON.stringify([w.a,w.b].map(p=>[Math.round(p.x),Math.round(p.y)])),'h',w.h,'s',Math.round(sd(w.a)),Math.round(sd(w.b)))}
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
