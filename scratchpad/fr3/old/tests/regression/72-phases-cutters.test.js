setTimeout(()=>{try{const OX=5100000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+5100,-100));W(P(OX+5100,-100),P(OX+5100,4100));W(P(OX+5100,4100),P(OX-100,4100));W(P(OX-100,4100),P(OX-100,-100));syncWalls();
 const dw=W(P(OX+2500,0),P(OX+2500,4000));
 // phases: demolition is not in the model
 dw.phase='demo';console.log('model: demo wall visible',visible(dw));if(visible(dw))throw new Error('demo in model');
 S.x.phaseMode='demo';console.log('demolition plan: visible',visible(dw));if(!visible(dw))throw new Error('demo hidden in demo plan');
 const nw=W(P(OX+1000,0),P(OX+1000,4000));nw.phase='new';console.log('demolition plan: new wall',visible(nw));if(visible(nw))throw new Error('new in demo plan');
 S.x.phaseMode='new';console.log('mounting plan: new',visible(nw),'demo',visible(dw));if(!visible(nw)||visible(dw))throw new Error('mount plan');
 // simplified drawing hooks
 console.log('draw hook demo-mode new wall:',uiHooks.phaseDraw(nw,{}),'exist wall:',uiHooks.phaseDraw(S.ents.find(e=>e.type==='wall'&&!e.phase),{}));
 S.x.phaseMode='model';
 // element on a stage only
 const st=stageAdd('Полы');const st2=stageAdd('Электрика');nw.phase=undefined;nw.onSt=[st.id];
 console.log('in other stage',visible(nw));if(visible(nw))throw new Error('onSt other');stageOpen(st.id);if(!visible(nw))throw new Error('onSt own');stageOpen(null);if(!visible(nw))throw new Error('onSt model');
 // cutters: in-floor convector, column — out of the floor
 const z=addEnt({type:'floorz',pts:[P(OX,0),P(OX+5000,0),P(OX+5000,4000),P(OX,4000)],pre:'tile',name:'',ffl:0,layers:floorLayersOf('tile'),slope:{mode:'none',i:1.5},layer:'Полы'});
 const cv=addEnt({type:'rad',kind:'conv',p:P(OX+2000,200),rot:0,cfg:{},layer:'Отопление'});
 const col=addEnt({type:'col',p:P(OX+4800,3800),rot:0,shape:'rect',w:400,d:400,h:2700,layer:'Конструкции'});
 const cs=planCutters('floor');console.log('cutters',cs.map(c=>c.e.type+(c.e.kind?':'+c.e.kind:'')).join(','));
 if(!cs.some(c=>c.e===cv))throw new Error('convector not a cutter');
 const pieces=cutPolys([[[OX,0],[OX+5000,0],[OX+5000,4000],[OX,4000]]],cs);let A=0;for(const q of pieces){let a=0;for(let i=0;i<q.length;i++){const p=q[i],r=q[(i+1)%q.length];a+=p[0]*r[1]-r[0]*p[1]}A+=Math.abs(a/2)}
 console.log('floor area minus cutters',(A/1e6).toFixed(3),'of',(5000*4000/1e6).toFixed(3));if(!(A<5000*4000-1000))throw new Error('no cut');
 const zm=zoneMinusCutters([P(OX,0),P(OX+5000,0),P(OX+5000,4000),P(OX,4000)],'ceil');console.log('ceiling outline pts',zm.pts.length,'holes',zm.holes.length);
 const ds=phaseStage('demo');console.log('demolition stage',ds.n,ds.phase,'reused',phaseStage('demo')===ds);if(ds.phase!=='demo'||phaseStage('demo')!==ds)throw new Error('phase stage');
 sheetMode(true);const shp=shCur()||addSheet();const vpd=addViewVp(shp,'st'+ds.id);docView.stageOv=ds.id;console.log('in its viewport phase mode',phaseMode());if(phaseMode()!=='demo')throw new Error('vp phase');docView.stageOv=undefined;const ms=phaseStage('new');const sh2=addSheet('Два плана');const a1=addViewVp(sh2,'st'+ds.id),a2=addViewVp(sh2,'st'+ms.id);const ov=a1.x<a2.x+a2.w&&a1.x+a1.w>a2.x&&a1.y<a2.y+a2.h&&a1.y+a1.h>a2.y;console.log('two stages on one sheet',a1.src.stage,a2.src.stage,'scales',a1.scale,a2.scale,'overlap',ov);if(ov||a1.src.stage===a2.src.stage)throw new Error('two stages');
 const cam=addCamVp(sh2,{view:'iso'});cam.src.stage=ds.id;const G=camGeo(cam);console.log('3D vp with stage geo tris',G.n);drawSheet(sh2,{direct:true});drawSheet(shp,{direct:true});sheetMode(false);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
