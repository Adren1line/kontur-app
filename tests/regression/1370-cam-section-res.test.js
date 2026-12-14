// cm2: the camera of the project — the section plane (across the axis at `secd` mm, the near side is cut off; its line and grip on the plan), the resolution
// in pixels (presets and own, the aspect of the frame comes from it, the format follows), the lock flag, the section plane in the render on a sheet.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,t,m)=>ok(Math.abs(a-b)<=t,m+': '+a+' vs '+b);
 const lvz=lvCur().z||0;
 const c=addEnt(camNew(P(1000,2000),P(6000,2000)));
 const onset=(e,p,v)=>{e[p]=v;XT.cam.onSet(e,p,v)};
 // no plane by default: four grips, no plane
 ok(camCutPlane(c,lvz)===null,'no section plane by default');
 ok(XT.cam.grips(c,f=>p=>p).length===4,'four grips without the plane');
 // the plane: across the axis, 2 m in front of the eye
 onset(c,'sec',true);ok(c.secd===1000,'default distance 1000 mm: '+c.secd);
 onset(c,'secd',2000);
 const sp=camCutPlane(c,lvz),Q=camPose(c,lvz);
 ok(sp&&sp.n&&sp.mid,'the plane is there');
 near(sp.n[0]*Q.dir[0]+sp.n[1]*Q.dir[1]+sp.n[2]*Q.dir[2],1,1e-9,'the plane is across the axis');
 const at=m=>[Q.eye[0]+Q.dir[0]*m,Q.eye[1]+Q.dir[1]*m,Q.eye[2]+Q.dir[2]*m];
 const side=x=>sp.n[0]*x[0]+sp.n[1]*x[1]+sp.n[2]*x[2]+sp.c;
 ok(side(at(1500))<0,'a point 1.5 m in front of the camera is cut off');
 ok(side(at(2500))>0,'a point 2.5 m in front of the camera stays');
 near(side(at(2000)),0,1e-6,'the plane is at 2 m');
 // on the plan: the line across the cone at the distance along the direction, the grip in its middle drags the distance
 near(Math.hypot(sp.mid.x-c.p.x,sp.mid.y-c.p.y),2000/Math.hypot(Q.dir[0],Q.dir[1]),1e-6,'the line on the plan at the plan distance');
 near((sp.a.x-sp.b.x)*Q.dir[0]+(sp.a.y-sp.b.y)*Q.dir[1],0,1e-6,'the line is across the direction');
 const G=XT.cam.grips(c,f=>p=>{const n=JSON.parse(JSON.stringify(c));f(n,p);return n});
 ok(G.length===5,'the plane adds a grip: '+G.length);
 near(G[4].p.x,sp.mid.x,1e-9,'grip of the plane in the middle of its line');
 const moved=G[4].apply(P(c.p.x+3000,c.p.y+400));
 near(moved.secd,Math.round(3000*Math.hypot(Q.dir[0],Q.dir[1])),1,'the grip sets the distance along the axis');
 ok(camSecFromPt(c,P(c.p.x-500,c.p.y))===10,'behind the camera: the least distance');
 // the vertical correction: the axis is horizontal, so is the plane
 c.vc=true;const sv=camCutPlane(c,lvz);near(sv.n[2],0,1e-12,'with the correction the plane is vertical');near(sv.L,2000,1e-6,'and its line is at the distance itself');c.vc=false;
 // the render on a sheet takes the plane as its near plane
 const cfg=camSheetCfg(c.id,'color');ok(cfg.src.near===2000,'the render on a sheet cuts at the plane: '+cfg.src.near);
 onset(c,'sec',false);ok(camCutPlane(c,lvz)===null&&camSheetCfg(c.id,'color').src.near===100,'plane off: nothing cut');
 // the resolution: presets, own, the aspect and the format follow
 ok(camRes(c).w===1920&&camRes(c).h===1080,'default resolution 1920×1080 of 16:9');
 ok(/value="1920x1080" selected/.test(XT.cam.panel(c))&&/value="1920"/.test(XT.cam.panel(c)),'the panel shows the default 1920×1080');
 onset(c,'res','1080x1920');ok(c.rw===1080&&c.rh===1920&&c.res===undefined,'preset 1080×1920: '+c.rw+'×'+c.rh);
 near(camAspectOf(c),9/16,1e-12,'the aspect of the frame is 9:16');ok(c.fmt==='px','no format of 9:16: the frame by the pixels');
 near(camSheetCfg(c.id).w/camSheetCfg(c.id).h,9/16,0.01,'the render on a sheet has the aspect of the resolution');
 onset(c,'res','3840x2160');ok(c.fmt==='16:9','3840×2160 is 16:9');
 onset(c,'rh',2880);ok(c.fmt==='4:3'&&c.rw===3840,'own height 2880: 4:3');
 onset(c,'rw',99999);ok(c.rw===CAM_PX.max,'the width is held in the limits: '+c.rw);
 onset(c,'rw',2000);onset(c,'fmt','1:1');ok(c.rw===2000&&c.rh===2000,'a format keeps the width, the height follows: '+c.rw+'×'+c.rh);
 // an old camera (no pixels): the aspect from the format
 const old=addEnt(camNew(P(0,0),P(3000,0)));old.fmt='3:2';near(camAspectOf(old),1.5,1e-12,'old camera: the aspect from the format');ok(camRes(old).w===1920&&camRes(old).h===1280,'old camera: 1920 wide');
 // the lock flag: a field of the panel
 const html=XT.cam.panel(c);ok(/data-x="lock"/.test(html)&&/data-x="sec"/.test(html)&&/data-x="res"/.test(html)&&/data-x="rw"/.test(html)&&/data-xa="shot"/.test(html),'panel has the plane, the lock, the resolution and the picture');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
