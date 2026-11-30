setTimeout(()=>{try{if(!V3.inited)init3D();sync3D(true);
 V3.ctl.target.set(1900,2100,1000);V3.cam.position.set(1900-9000,2100-11000,9000);const C=cutCfg();C.mode='cut';C.h=400;
 const R=cutPlan();console.log([...R.entries()].map(([k,v])=>k+':'+v));
 const cam=V3.cam.position,T=V3.ctl.target;console.log('cam',cam.x,cam.y,cam.z,'T',T.x,T.y,T.z,'fov',V3.cam.fov,V3.cam.aspect);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
