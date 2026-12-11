// cm1: the camera of the project (XT.cam): focal length <-> field of view, the pose of a targeted and a free camera, the plan grips (position, target,
// the edges of the cone change the focal length), the panel fields (angle, kind, clip planes), a move / turn of a free camera, the camera as the source of a
// render on a sheet (camSheetCfg: the frame of the format, the lens of the focal length), the vertical correction in the soft 3D of the sheets (a vertical edge
// stays vertical), the near plane.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,t,m)=>ok(Math.abs(a-b)<=t,m+': '+a+' vs '+b);
 // focal length <-> angle (frame 36 mm)
 near(fovFromF(18),90,1e-9,'18 mm = 90 deg');
 near(fovFromF(36),2*Math.atan(0.5)*180/Math.PI,1e-9,'36 mm');
 for(const f of [10,24,35,50,85,300])near(fFromFov(fovFromF(f)),f,1e-9,'round trip '+f);
 near(vfovFromF(36,1.5),2*Math.atan(0.5/1.5)*180/Math.PI,1e-9,'vertical angle of a 3:2 frame');
 near(camAspect('A'),Math.SQRT2,1e-12,'format A');ok(camAspect('1:1')===1&&camAspect('x')===16/9,'formats');
 ok(clampF(5)===CAM_F.min&&clampF(900)===CAM_F.max&&clampF(50)===50,'focal length is held in the limits');
 // a targeted camera: the pose
 const lvz=lvCur().z||0;
 const c=addEnt(camNew(P(1000,2000),P(5000,2000)));
 ok(c.type==='cam'&&c.kind==='target'&&c.h===1600&&c.th===1500&&c.f===35&&c.fmt==='16:9'&&c.near===100&&c.far===100000&&c.vc===false,'defaults: '+JSON.stringify(c));
 let Q=camPose(c,lvz);
 near(Q.eye[2],lvz+1600,1e-9,'camera height above the floor of the level');near(Q.tgt[2],lvz+1500,1e-9,'target height');
 near(Q.yaw,0,1e-9,'looks along +x');ok(Q.pitch<0&&Q.pitch>-0.05,'looks slightly down: '+Q.pitch);
 // grips: position, target, two edges of the cone
 const mk=(e)=>f=>(p=>{const n=JSON.parse(JSON.stringify(e));f(n,p,e);return n});
 let G=XT.cam.grips(c,mk(c));ok(G.length===4,'four grips: '+G.length);
 near(G[0].p.x,1000,1e-9,'grip 0 = position');near(G[1].p.x,5000,1e-9,'grip 1 = target');
 const nPos=G[0].apply(P(1500,2500));ok(nPos.p.x===1500&&nPos.tp.x===5000,'position grip moves the camera, not the target');
 const nTg=G[1].apply(P(5000,4000));ok(nTg.tp.y===4000&&nTg.p.y===2000,'target grip moves the target');
 // an edge at 20 degrees from the axis: half angle 20 deg -> f = 18 / tan(20 deg)
 const q=P(1000+Math.cos(20*Math.PI/180)*3000,2000+Math.sin(20*Math.PI/180)*3000);
 const want=18/Math.tan(20*Math.PI/180);
 near(G[2].apply(q).f,want,1e-6,'left edge sets the focal length');near(G[3].apply(P(q.x,4000-q.y)).f,want,1e-6,'right edge sets the focal length');
 ok(G[2].apply(P(1000+3000,2000+3000*20)).f===CAM_F.min,'a very wide edge: the shortest lens');
 // the cone edges are at the half angle of the focal length
 const cone=camCone(c,lvz,3000);near(Math.atan2(cone.l.y-2000,cone.l.x-1000),Math.atan(18/35),1e-9,'cone half angle');
 // the panel fields: the angle writes the focal length, the clip planes keep far over near
 const onset=(e,p,v)=>{e[p]=v;XT.cam.onSet(e,p,v)};
 onset(c,'fovd',90);near(c.f,18,0.01,'angle 90 -> 18 mm');ok(c.fovd===undefined,'the virtual field is not stored');
 onset(c,'f',500);ok(c.f===CAM_F.max,'focal length limited');onset(c,'f',35);
 onset(c,'near',0);ok(c.near>=1,'near plane is positive');onset(c,'near',100);onset(c,'far',50);ok(c.far>=2*c.near,'far plane is over the near one');onset(c,'far',100000);
 // the kind: a free camera keeps the direction the targeted one looked along
 const before=camPose(c,lvz);onset(c,'kind','free');
 ok(c.kind==='free'&&c.tp===undefined&&c.th===undefined&&typeof c.a==='number','free camera has a direction, no target');
 const after=camPose(c,lvz);near(after.yaw,before.yaw,1e-9,'same yaw');near(after.pitch,before.pitch,1e-9,'same pitch');near(after.tgt[0],before.tgt[0],1e-6,'same point of aim');
 // a free camera follows a move, a turn and a mirror through the direction
 c.a=0;c.pitch=0;
 const mv=mapEnt(c,p=>P(p.x+500,p.y+700),0);near(mv.p.x,1500,1e-9,'moved');near(mv.a,0,1e-9,'move keeps the direction');
 const rt=mapEnt(c,p=>P(-(p.y),p.x),Math.PI/2);near(rt.a,Math.PI/2,1e-9,'a turn by 90 deg turns the direction');
 const mr=mapEnt(c,p=>P(p.x,-p.y),0);near(mr.a,0,1e-9,'mirror about x keeps a direction along x');
 const mr2=mapEnt({...c,a:Math.PI/4},p=>P(p.x,-p.y),0);near(mr2.a,-Math.PI/4,1e-9,'mirror about x flips a diagonal direction');
 onset(c,'kind','target');
 // the camera as the source of a render on a sheet
 c.f=50;c.fmt='3:2';c.vc=true;c.near=300;c.far=50000;
 const cfg=camSheetCfg(c.id,'color');ok(cfg&&cfg.kind==='c:'+c.id&&cfg.src.camId===c.id,'camera cfg: '+JSON.stringify(cfg&&cfg.kind));
 near(cfg.w/cfg.h,1.5,0.01,'the frame of the render has the format of the camera');
 near(cfg.src.fov,vfovFromF(50,1.5),1e-9,'the lens of the render is the focal length of the camera');
 ok(cfg.src.persp&&cfg.src.vc&&cfg.src.near===300&&cfg.src.far===50000,'clip planes and the correction go to the render');
 const P1=camPose(c,lvz);near(cfg.src.tgt[0],Math.round(P1.tgt[0]),1,'target');near(cfg.src.dist,Math.round(P1.dist),1,'distance');
 ok(camSheetCfg(-5)===null,'no such camera: null');
 ok(camList().some(x=>x.e.id===c.id),'camera in the list of cameras');
 // soft 3D of a sheet: a vertical edge of the model stays vertical with the correction, goes oblique without it
 const base={dir:[0.92,0,-0.39],tgt:[4000,2000,200],persp:true,fov:cfg.src.fov,dist:P1.dist,vh:100};
 const edge=(cam)=>{const a=cam.project([4000,-1000,0]),b=cam.project([4000,-1000,2600]);return [a,b]};
 let [a0,b0]=edge(camOf({...base,vc:true}));ok(a0&&b0,'the edge is in front of the camera');
 near(a0[0],b0[0],1e-9,'vertical correction: the vertical edge is vertical on the paper');
 [a0,b0]=edge(camOf({...base,vc:false}));ok(Math.abs(a0[0]-b0[0])>0.05,'without the correction the tilted camera converges the verticals: '+(a0[0]-b0[0]));
 // the target stays in the centre of the frame with the correction
 const cv=camOf({...base,vc:true}).project(base.tgt);near(cv[0],0,1e-6,'target x centre');near(cv[1],0,1e-6,'target y centre');
 // near plane: a point 3 m in front of the eye is not projected when the near plane is 5 m, and is with 100 mm; the far plane drops what is farther
 const E=camOf(base).eye,D=base.dir,at=m=>[E[0]+D[0]*m,E[1]+D[1]*m,E[2]+D[2]*m];
 ok(camOf({...base,near:5000}).project(at(3000))===null,'near plane drops the near point');
 ok(camOf({...base,near:100}).project(at(3000)),'the same point is seen with a near plane at 100');
 ok(camOf({...base,far:2000}).project(at(3000))===null&&camOf({...base,far:2000}).project(at(1500)),'far plane drops the far point');
 // the lens shift of the view from a camera
 near(camShiftNdc(0,0.5),0,1e-12,'no tilt - no shift');ok(camShiftNdc(-0.2,0.5)>0,'looking down moves the picture up');
 near(camPitchOfShift(camShiftNdc(-0.3,0.4),0.4),-0.3,1e-12,'shift <-> pitch');
 const fit=camFrameFit(35,16/9,1200,800);near(fit.fw/fit.fh,16/9,1e-9,'frame has the aspect of the format');ok(fit.fw<=1200&&fit.fh<=800,'frame is inside the window');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
