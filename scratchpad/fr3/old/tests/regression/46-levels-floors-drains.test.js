setTimeout(()=>{try{const out={};const dump=(k,mb)=>{out[k]=mb.meshes().map(m=>({pos:Array.from(m.pos),nor:m.smooth?Array.from(smoothNormals(m.pos)):null,color:m.color,op:m.op,smooth:!!m.smooth}))};
 // levels
 const n0=S.ents.length;const L=LV();console.log('levels',L.list.length,'cur',lvCur().n,'top',lvCur().top);
 const lv2=addLevel({copyFrom:1});console.log('level2',lv2.n,lv2.z,'ents on 2',S.ents.length,'walls',S.ents.filter(e=>e.type==='wall').length);
 switchLevel(1,true);console.log('back on 1',S.ents.length===n0,'all',allEnts().length,'other',L.ents[lv2.id].length);
 // stairs
 for(const[k,extra]of[['straight',{}],['L',{}],['L',{land:'winder'}],['U',{mat:'wood'}],['spiral',{mat:'metal'}],['L',{turn:'right',mat:'metal'}]]){const e={type:'stair',kind:k,...stairDefaults(),...extra,p:P(3000,3000),rot:0.3};const G=stairGeo(e);const mb=MB(stairXF(e).xf);const R=stairBuild(e,mb);let tris=0;mb.meshes().forEach(m=>tris+=m.pos.length/9);
   console.log('stair',k,JSON.stringify(extra),'n',G.n,'rh',G.rh.toFixed(1),'treads',G.treads.length,'lands',G.lands.length,'winders',G.winders.length,'rails',G.rails.map(r=>r.pts.length).join('/'),'tris',tris,'checks',stairChecks(e).map(x=>x[0]).join(','));if(k!=='straight')dump('st_'+k+(extra.land||'')+(extra.mat||'')+(extra.turn||''),mb)}
 const st=addEnt({type:'stair',kind:'L',...stairDefaults(),p:P(-2500,-1500),rot:0,layer:ensureLayer('Лестницы и ограждения')});
 switchLevel(lv2.id,true);const sl=addEnt({type:'slab',pts:[P(-6000,-6000),P(6000,-6000),P(6000,6000),P(-6000,6000)],th:200,z:0});console.log('slab holes on level2',JSON.stringify(slabHoles(sl)).slice(0,120));
 const U=lvUnderlay();console.log('underlay walls',U&&U.walls.length,'stairs',U&&U.stairs.length);switchLevel(1,true);
 // rail
 const rl=addEnt({type:'rail',kind:'glass',h:1000,z:0,pts:[P(0,0),P(2000,0),P(2000,1500)],layer:ensureLayer('Лестницы и ограждения')});{const mb=MB();railBuild(mb,rl.pts.map(p=>[p.x,p.y,1000]),()=>0,'glass',{H:1000});dump('rail',mb)}
 // floor zone in a room
 const t=S.ents.find(e=>e.type==='text'&&/Гостиная|Санузел|Ванная/.test(e.s));const pin=t?t.p:P(250,1150);const poly=roomPolyAt(pin);console.log('room poly',poly&&poly.length,poly&&Math.abs(polyArea(poly)/1e6).toFixed(2)+' m2',poly&&JSON.stringify(poly.map(p=>[Math.round(p.x),Math.round(p.y)])).slice(0,200));
 const fz=addFloorZ(poly||[P(0,0),P(3000,0),P(3000,2500),P(0,2500)],'wet',pin);const c=polyCentroid(fz.pts);
 const dr=addEnt({type:'fix',kind:'fdrain',p:c,rot:0,z:0,cfg:FIXK.fdrain.cfg(),layer:ensureLayer('Сантехника')});dr.cfg.model='sq';dr.cfg.size=150;documentState.docVer++;
 let St=zoneStack(fz);console.log('zone sq drain: mode',St.surf.mode,'drop',St.surf.drop.toFixed(1),'scr',St.scrMin.toFixed(1),St.scrMax.toFixed(1),'total',St.total,'checks',floorChecks(fz).map(x=>x[0]+':'+x[1].slice(0,60)).join(' | '));
 console.log('floorAt drain',JSON.stringify(floorAt(c)).slice(0,160),'ports',JSON.stringify(portsOf(dr).map(q=>Math.round(q.z))));
 {const mb=MB();floorBuild(fz,mb);let tris=0;mb.meshes().forEach(m=>tris+=m.pos.length/9);console.log('floor tris',tris,'layers',mb.meshes().length);dump('floor_sq',mb);const m2=MB(xfLocal(dr,dr.z||0));FIXK.fdrain.build(m2,dr);dump('drain_sq',m2)}
 fz.ffl=0;dr.cfg.model='vario';dr.cfg.L=800;dr.p=add(fz.pts[0],mul(sub(fz.pts[1],fz.pts[0]),0.5));dr.rot=ang(sub(fz.pts[1],fz.pts[0]));documentState.docVer++;St=zoneStack(fz);console.log('zone line drain: mode',St.surf.mode,'drop',St.surf.drop.toFixed(1),'scr',St.scrMin.toFixed(1),'-',St.scrMax.toFixed(1),'checks',floorChecks(fz).map(x=>x[0]+':'+x[1].slice(0,70)).join(' | '));
 {const mb=MB();floorBuild(fz,mb);dump('floor_ln',mb);const m2=MB(xfLocal(dr,dr.z||0));FIXK.fdrain.build(m2,dr);dump('drain_ln',m2)}
 // pipe in screed
 const pp=addEnt({type:'pipe',sys:'hvs',d:20,mat:'PE-Xc (PEX) сшитый полиэтилен',z:300,lay:'screed',ins:9,pts:[add(c,P(-800,-300)),add(c,P(600,-300))],layer:S.cur});documentState.docVer++;issVer=-1;console.log('pipe screed z',pipeZ(pp).map(Math.round),'issues',validate().filter(i=>i.id===pp.id).map(i=>i.lvl+':'+i.msg.slice(0,80)).join(' | ')||'none');
 // baths
 for(const cfg of[{type:'built',inst:'podium',mixer:'wall'},{type:'built',inst:'screen',mixer:'board'},{type:'free',shape:'oval',mixer:'floor'},{type:'free',shape:'rect',mixer:'floor',mat:'stone'}]){const e={type:'fix',kind:'bath',p:P(0,0),rot:0,z:0,cfg:{...FIXK.bath.cfg(),...cfg}};const mb=MB();FIXK.bath.build(mb,e);let tris=0;mb.meshes().forEach(m=>tris+=m.pos.length/9);console.log('bath',JSON.stringify(cfg),'tris',tris,'spec',FIXK.bath.spec(e).length,'ports',FIXK.bath.ports(e).map(q=>q.n).join(','));dump('bath_'+cfg.type+(cfg.inst||cfg.shape),mb)}
 const old={type:'fix',kind:'bath',p:P(0,0),rot:0,z:0,cfg:{w:1700,d:750,h:580,type:'acryl',mixer:'wall',screen:true}};bathMigrate(old);console.log('migrated',JSON.stringify(old.cfg));
 // hatches: on a GKL wall, on a GKL box, on the bath podium, in the floor
 const kw=S.ents.find(e=>e.type==='wall'&&isKnauf(e));console.log('knauf wall',!!kw);
 if(kw){const G0=gklWall(kw);const wi=wallInfo(kw);const h=addRH({type:'rhatch',plane:'wall',host:kw.id,side:1,p:add(kw.a,mul(wi.u,wi.L/2)),kind:'tile',w:400,h:600,z:300,open:'push',hinge:'left',tileTh:12});documentState.docVer++;const G1=gklWall(kw);
   console.log('hatch on wall: niches',wallNiches(kw).filter(n=>n.hatch).length,'studs',G0.studs.length,'→',G1.studs.length,'lintels',G1.tracks.filter(t=>t.kind==='lint').length,'view',S.ents.some(v=>v.type==='view3'&&v.vw&&v.vw.hatch===h.id),'reach',hatchReach(h).length,'spec',hatchSpecRows(h).length);
   const mb=MB(hatchXF(hatchFrame(h)));hatchBuild(h,mb);dump('hatch_wall',mb)}
 const gb=addEnt({type:'gbody',pts:[P(5000,0),P(5600,0),P(5600,400),P(5000,400)],z0:0,z1:2700,ly:2,sheet:'ГКЛВ',step:400,mount:'floor',name:'Короб',against:[],layer:ensureLayer('Конструкции')});
 const mf=addEnt({type:'fix',kind:'manifold',p:P(5300,200),rot:0,z:0,cfg:mfDefault('water','plumber'),layer:ensureLayer('Сантехника')});documentState.docVer++;issVer=-1;console.log('manifold in box issues',validate().filter(i=>i.id===mf.id).map(i=>i.msg.slice(0,60)).join('|'));
 const h2=addRH({type:'rhatch',plane:'box',host:gb.id,face:0,p:P(5300,0),kind:'tile',w:600,h:600,z:200,open:'push',hinge:'left',tileTh:12});documentState.docVer++;issVer=-1;console.log('after box hatch: ops',gbOps(gb).length,'issues',validate().filter(i=>i.id===mf.id).length,'reach',hatchReach(h2).map(groupName).join(','),'gb sheets',gbodyCalc(gb).sheets);
 const bth=addEnt({type:'fix',kind:'bath',p:P(-4000,-4000),rot:0,z:0,cfg:{...FIXK.bath.cfg(),inst:'podium'},layer:ensureLayer('Сантехника')});documentState.docVer++;issVer=-1;console.log('bath podium issue',validate().filter(i=>i.id===bth.id).map(i=>i.msg.slice(0,50)).join('|'));XT.fix.action(bth,'bathHatch',null,{dataset:{}});documentState.docVer++;issVer=-1;console.log('after bath hatch',validate().filter(i=>i.id===bth.id).length,'hatches',S.ents.filter(e=>e.type==='rhatch').length);
 const h3=S.ents.filter(e=>e.type==='rhatch').pop();{const mb=MB(hatchXF(hatchFrame(h3)));hatchBuild(h3,mb);dump('hatch_bath',mb);const mb2=MB(xfLocal(bth,0));FIXK.bath.build(mb2,bth);dump('bath_podium_hatch',mb2)}
 const h4=addRH({type:'rhatch',plane:'floor',p:add(c,P(500,500)),rot:0,kind:'floor',w:600,h:600,z:0,open:'gas',tileTh:12});{const mb=MB(hatchXF(hatchFrame(h4)));hatchBuild(h4,mb);dump('hatch_floor',mb)}
 // spec over levels
 const sp=xSpec();console.log('spec sections',sp.map(([t,r])=>t+':'+r.length).join(', '));
 const views=viewsList().filter(v=>v.e&&v.e.vw&&v.e.vw.hatch);console.log('hatch views',views.map(v=>v.name).join(', '));
 issVer=-1;console.log('issues total',validate().length);
 require('fs').writeFileSync('v18_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
