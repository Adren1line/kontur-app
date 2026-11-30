setTimeout(()=>{try{const OX=2100000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+6100,-100));W(P(OX+6100,-100),P(OX+6100,4100));W(P(OX+6100,4100),P(OX-100,4100));W(P(OX-100,4100),P(OX-100,-100));syncWalls();
 addEnt({type:'kisland',kind:'island_seat',p:P(OX+3000,2000),rot:0,cfg:{},mods:null,layer:'Кухня'});documentState.docVer++;
 // sheet mode on: a sheet, the plan viewport, 3D, a sectioned 3D, scheme, table
 sheetMode(true);const sh=shCur();console.log('sheet',sh.name,shSize(sh).join('×'),'paper ctx',docView.vp);
 const vp=addPlanVp(sh,{preset:'furn'});console.log('plan vp scale 1:'+vp.scale,'size',vp.w+'×'+vp.h,'centre',vp.src.cx,vp.src.cy);
 if(!(vp.w>20&&vp.h>20))throw new Error('vp size');
 const m=p2m(vp,m2p(vp,P(OX+500,700)));if(Math.abs(m.x-OX-500)>1e-6)throw new Error('mapping');
 const cam=addCamVp(sh,{view:'iso',style:'lines'});const G=camGeo(cam);const C=camFor(cam,G);console.log('3D geo tris',G.n,'snaps',G.snaps.length,'scale 1:'+cam.scale);
 if(G.n<100)throw new Error('3D geometry');
 const st=soft3dPaint(document.createElement('canvas').getContext('2d'),G,C,{k:4,w:cam.w,h:cam.h,clip:camClip(cam),style:'lines'});console.log('painted',JSON.stringify(st));if(!st.tris)throw new Error('paint');
 // section cut through the island: bold cut lines
 const cut={...cam,src:{...cam.src,cutZ:600}};const st2=soft3dPaint(document.createElement('canvas').getContext('2d'),G,camFor(cut,G),{k:4,w:cam.w,h:cam.h,clip:camClip(cut),style:'color'});console.log('cut at 600:',JSON.stringify(st2));if(!st2.cuts)throw new Error('cut lines');
 // a 3D dimension between two snap points, in its own plane
 const S3=camSnaps(cam);const a=S3.pts[0].w,b=S3.pts.find(q=>Math.abs(q.w[0]-a[0])>500&&Math.abs(q.w[2]-a[2])<1&&Math.abs(q.w[1]-a[1])<1);
 if(b){cam.dims3=[{a,b:b.w,pl:'xy',m:'al',off:300}];const g=dim3Geo(cam.dims3[0]);console.log('dim3',Math.round(g.val),'offset dir',g.o.map(v=>v.toFixed(2)).join(','));if(Math.abs(g.val-Math.hypot(b.w[0]-a[0],b.w[1]-a[1]))>1)throw new Error('dim3 value')}
 const img=addImg(sh,{k:'scheme'});const sv=elecSchemeSvg();console.log('scheme svg',sv.w+'×'+sv.h,sv.svg.length,'bytes');if(!/QF/.test(sv.svg))throw new Error('scheme');
 const tb=addSpec(sh);console.log('spec rows',specRows(tb).length);
 // drawing of the sheet (all items) works off-screen
 drawSheet(sh,{direct:true});drawSheet(sh,{});
 // model space through the viewport: annotations belong to it
 enterMS(vp);console.log('MS',docView.vp===vp.id,docView.ms,'ascale',S.x.ascale);
 const d=addEnt({type:'dim',a:P(OX,0),b:P(OX+6000,0),off:600,layer:'Размеры'});console.log('dim tagged',d.vp===vp.id);if(d.vp!==vp.id)throw new Error('vp tag');
 exitMS();console.log('back on paper',docView.vp);
 docView.vp=null;console.log('model sees vp dim:',visible(d),'| paper text tagged:');if(visible(d))throw new Error('vp dim visible in model');docView.vp='P'+sh.id;
 const t=addEnt({type:'text',p:P(50,50),s:'Примечание',h:3.5,layer:'Аннотации'});console.log(' ',t.vp,'pickable on paper',pickable(t),'wall pickable on paper',pickable(S.ents.find(e=>e.type==='wall')));
 if(pickable(S.ents.find(e=>e.type==='wall')))throw new Error('model pickable on paper');
 sheetMode(false);console.log('model again',docView.vp,'wall pickable',pickable(S.ents.find(e=>e.type==='wall')),'paper text visible in model',visible(t));
 // starter set and the furniture set
 addStarterSet();console.log('sheets',proj().sheets.map(s=>s.name).join(' | '));
 const html=setHTML?1:0;

 // dimension style: paper mm × annotation scale; rounding / units
 S.x.ascale=50;console.log('DS.th model',DS.th);if(Math.abs(DS.th-160)>1e-6)throw new Error('DS model');
 docView.vp='P1';if(Math.abs(DS.th-3.2)>1e-6)throw new Error('DS paper');docView.vp=null;
 S.x.dimStyle={round:10,unit:'см'};console.log('dimTxt 1234 →',dimTxt(1234));if(dimTxt(1234)!=='123')throw new Error('dimTxt');delete S.x.dimStyle;
 // a dimension drawn on paper over a plan viewport goes into that viewport, in model coordinates
 sheetMode(true);goSheet(proj().sheets[0].id);const sh2=shCur();const v2=addPlanVp(sh2,{x:30,y:60,w:200,h:150,scale:50});v2.src.cx=OX+3000;v2.src.cy=0;
 const pa=m2p(v2,P(OX,0)),pb=m2p(v2,P(OX+6000,0)),pl=m2p(v2,P(OX+3000,-800));const dd=addEnt({type:'dim',kind:'al',a:pa,b:pb,loc:pl,layer:'Размеры'});
 console.log('paper dim → vp',dd.vp===v2.id,'length',Math.round(Math.hypot(dd.b.x-dd.a.x,dd.b.y-dd.a.y)));if(dd.vp!==v2.id||Math.abs(dd.b.x-dd.a.x-6000)>1e-6)throw new Error('paper dim conversion');
 // custom stamp
 proj().tpl.stamp='custom';customStamp();console.log('custom stamp cells',proj().tpl.custom.cells.length,stampText('{лист}/{листов} {шифр}',{no:2,tot:7}));drawSheet(sh2,{direct:true});
 sheetMode(false);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
