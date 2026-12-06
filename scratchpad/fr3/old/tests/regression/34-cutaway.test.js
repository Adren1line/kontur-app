setTimeout(()=>{try{if(!V3.inited)init3D();sync3D(true);V3.ctl.target=new THREE.Vector3(1900,2100,1000);V3.cam.position.set(1900-9000,2100-11000,9000);
 const C=cutCfg();C.mode='cut';C.h=1200;const bg0=V3.scene.background;const log_=[];const _r=V3.r.render.bind(V3.r);V3.r.render=(sc,cam)=>{log_.push({bg:sc.background===null?'null':'color',ac:V3.r.autoClear,planes:(V3.r.clippingPlanes||[]).length,vis:V3.root.children.filter(o=>o.visible).length});return _r(sc,cam)};
 render3Main();console.log('passes',JSON.stringify(log_));console.log('restored bg',V3.scene.background===bg0,'autoClear',V3.r.autoClear,'planes',V3.r.clippingPlanes.length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
