setTimeout(()=>{try{const OX=4100000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX,0),P(OX+5000,0));W(P(OX+5000,0),P(OX+5000,4000));
 const md=addEnt({type:'dim',kind:'al',a:P(OX,-500),b:P(OX+5000,-500),loc:P(OX+2500,-900),layer:'Размеры'});
 const furn=addEnt({type:'text',p:P(OX+100,100),s:'общий текст',h:200,layer:'Текст'});
 // a stage from a preset: its own layers
 const st=stageAdd('Полы','fin');console.log('stage',st.id,st.n,'cur',S.x.stages.cur,'docView.stage',docView.stage);
 if(docView.stage!==st.id)throw new Error('stage not open');
 const sd=addEnt({type:'dim',kind:'al',a:P(OX,4500),b:P(OX+5000,4500),loc:P(OX+2500,4900),layer:'Размеры'});console.log('stage dim tagged',sd.stage);
 if(sd.stage!==st.id)throw new Error('no stage tag');
 console.log('in stage: model dim visible',visible(md),'stage dim',visible(sd));
 if(!visible(sd)||!visible(md))throw new Error('stage visibility');
 // the common annotations off; hide one element
 st.common=false;if(visible(md))throw new Error('common off');st.common=true;
 const w0=S.ents.find(e=>e.type==='wall');st.hide=[w0.id];if(visible(w0))throw new Error('hide');st.hide=[];
 // layer change inside the stage is remembered by it, the model gets its own back
 const L=S.layers.find(l=>l.name==='Мебель')||S.layers[1];const on0=L.on;L.on=!on0;
 stageOpen(null);console.log('model: stage dim visible',visible(sd),'layer restored',L.on===S.x.stages.model?.[0]?.[1]||'ok');
 if(visible(sd))throw new Error('stage dim in model');
 stageOpen(st.id);console.log('reopened, layer state kept',L.on===!on0);if(L.on!==!on0)throw new Error('stage layers');
 stageOpen(null);
 // the stage in the views list and on a sheet
 const v=viewsList().find(x=>x.type==='stage');console.log('view',v&&v.name);if(!v)throw new Error('no stage view');
 sheetMode(true);const sh=shCur()||addSheet();const vp=addViewVp(sh,v.id);console.log('vp stage',vp.src.stage,'scale',vp.scale);
 if(vp.src.stage!==st.id)throw new Error('vp stage');
 const rs=applyVpLayers(vp);console.log('vp applies stage layers',L.on===!on0);if(L.on!==!on0)throw new Error('vp layers');rs();
 drawSheet(sh,{direct:true});
 // inside the viewport the stage annotations show, others' do not
 docView.stageOv=st.id;docView.vp=vp.id;const vis1=visible(sd);docView.stageOv=undefined;docView.vp='P'+sh.id;console.log('stage dim in its viewport',vis1);if(!vis1)throw new Error('vp stage ann');
 sheetMode(false);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
