setTimeout(()=>{try{const OX=3100000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+6100,-100));W(P(OX+6100,-100),P(OX+6100,4100));W(P(OX+6100,4100),P(OX-100,4100));W(P(OX-100,4100),P(OX-100,-100));syncWalls();
 addEnt({type:'kisland',kind:'island_seat',p:P(OX+3000,2000),rot:0,cfg:{},mods:null,layer:'Кухня'});
 // every kind of project view
 addEnt({type:'sect',a:P(OX-500,2000),b:P(OX+6500,2000),name:'1-1',layer:'Аннотации'});
 addEnt({type:'sect',kind:'elev',a:P(OX,3900),b:P(OX+6000,3900),name:'Р1',layer:'Аннотации'});
 addEnt({type:'node',c:P(OX-100,-100),r:500,num:'1',title:'Угол',sheet:'',layer:'Аннотации'});
 addEnt({type:'view3',kind:'h',a:P(OX-300,-300),b:P(OX+6300,4300),z:1200,name:'ГР-1',vw:{scale:50,depth:1200,layers:{}},layer:'Аннотации'});
 addEnt({type:'view3',kind:'c',orient:'v',pts:[P(OX+1000,-500),P(OX+1000,4500),P(OX+5000,4500)],flip:false,z1:1200,z2:600,name:'СР-1',vw:{scale:50,depth:4000,layers:{}},layer:'Аннотации'});
 addEnt({type:'view3',kind:'box',a:P(OX+1500,1000),b:P(OX+4500,3000),z0:0,z1:2000,name:'К-1',vw:{scale:20,layers:{}},layer:'Аннотации'});
 const sb=addEnt({type:'view3',kind:'sb',a:P(OX-500,500),b:P(OX+4200,3500),z0:0,z1:1500,name:'3D-1',vw:{scale:50,style:'revit',dir:[1,1,-0.82],layers:{}},layer:'Аннотации'});
 documentState.docVer++;
 const L=viewsList();console.log('views',L.map(v=>v.type).join(','));
 for(const t of ['plan','sect','elev','node','v3h','v3c','v3box','v3sb'])if(!L.some(v=>v.type===t))throw new Error('no view '+t);
 // view cube: 26 directions, a corner = isometric, the compass keeps the tilt
 // view house: 26 directions — faces, edges and corners are all reachable; the top of the roof looks down
 const zs=new Set();let corner=null;for(let px=2;px<110;px+=2)for(let py=2;py<110;py+=2){const h=vcPick(0,0,110,[1,1,-0.82],px,py);if(h&&h.z){zs.add(h.z.join(','));if(h.z.every(Boolean)&&!corner)corner=h}}
 console.log('house zones',zs.size,'corner',corner&&JSON.stringify({f:corner.face,z:corner.z,d:corner.dir.map(v=>+v.toFixed(2))}));
 if(zs.size<12||!corner)throw new Error('house pick');
 const top=vcPick(0,0,110,[0,0.001,-1],55,56);console.log('top view centre →',top&&top.face,top&&top.dir.map(v=>+v.toFixed(2)).join(','));if(!top||top.face!=='СВЕРХУ'||top.dir[2]>-0.99)throw new Error('top face');
 const cv=document.createElement('canvas').getContext('2d');vcDraw(cv,0,0,110,[1,1,-0.82],corner);
 // Revit-like graphics: section caps on the faces of the box
 const it={id:'t',t:'vp',w:160,h:110,scale:50,layers:null,src:{k:'cam',from:sb.id,allLv:false,style:'revit',dir:[1,1,-0.82]}};
 const G=camGeo(it);const C=camFor(it,G);const clip=camClip(it);let inb=0;for(let t=0;t<G.n;t++){const x=G.TP[t*9],y=G.TP[t*9+1];if(x>OX+1000&&x<OX+4200&&y>500&&y<3500)inb++}console.log('cam',JSON.stringify(it.src.tgt),it.scale,'in box tris',inb,JSON.stringify(G.box));console.log('sb planes',clip.length,'caps',clip.filter(p=>p.cap).length,'tris',G.n,'parts',G.TM.reduce((a,b)=>Math.max(a,b),0));
 if(clip.length!==6||clip.filter(p=>p.cap).length!==6)throw new Error('sb clip');
 for(const st of ['revit','hidden','lines','color','shade']){const r=soft3dPaint(cv,G,C,{k:4,w:160,h:110,clip,style:st});console.log(' ',st,JSON.stringify(r));if(!r.tris)throw new Error('paint '+st);if(st==='revit'&&!r.caps)throw new Error('no section caps')}
 // every view onto a sheet
 sheetMode(true);const sh=shCur()||addSheet();
 for(const v of L){const vp=addViewVp(sh,v.id);console.log('  →',v.type.padEnd(6),vp.src.k,'1:'+vp.scale,vp.w+'×'+vp.h,vp.src.from!=null?'from '+vp.src.from:'',vp.src.clipR?'round r'+vp.src.clipR:'',vp.src.dir?'dir '+vp.src.dir.map(x=>+(+x).toFixed(2)).join(','):'',JSON.stringify(vp.title));
  if(v.type==='plan'||v.type==='node'){if(vp.src.k!=='plan')throw new Error('plan kind')}else if(vp.src.k!=='cam'||vp.src.from!==v.e.id)throw new Error('cam from '+v.type);
  if(v.type==='node'&&(!vp.src.pie||vp.scale!==10))throw new Error('node vp');
  if(v.type==='v3sb'&&vp.src.style!=='revit')throw new Error('sb style');}
 // a view's own layer switches go with it
 const pv=vwOf(L[0]);pv.layers['Стены']=false;const vpl=addViewVp(sh,'plan');const rs=applyVpLayers(vpl);const wl=S.layers.find(l=>l.name==='Стены');console.log('plan view layers → walls on',wl.on);if(wl.on)throw new Error('layNames');rs();delete pv.layers['Стены'];
 // the section of a complex view: the first leg cuts
 const cvp=sh.items.find(i=>i.src.from===L.find(v=>v.type==='v3c').e.id);const cc=camClip(cvp);console.log('csect planes',cc.length,cc[0].n.map(v=>+v.toFixed(2)).join(','));if(cc.length!==2)throw new Error('csect clip');
 drawSheet(sh,{direct:true});drawSheet(sh,{});
 // cube on a selected sheet viewport turns it
 const cam=sh.items.find(i=>i.src.k==='cam');const before=JSON.stringify(cam.src.dir);
 const R=sheetCubeRect(cam,w2s);console.log('sheet cube rect',R&&Math.round(R.size));
 if(R){const ok=sheetCubeClick(cam,w2s,i=>i.src.dir||[1,1,-0.82],R.x+R.size/2,R.y+R.size*0.47,()=>{});console.log('sheet cube click',ok,before,'→',JSON.stringify(cam.src.dir))}
 sheetMode(false);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
