// On a sheet the plan overlay (check marks ⚠, wire nodes) is drawn only for a plan window in model space, not over the paper / a section window.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 sample('house');documentState.docVer++;
 let n=0;const orig=xRenderOverlay;xRenderOverlay=()=>{n++};
 try{
  W=900;H=600;
  render();ok(n===1,'plan: overlay drawn '+n);
  sheetMode(true);const sh=shCur();const vp=addPlanVp(sh,{});
  n=0;render();ok(n===0,'paper: no overlay '+n);
  addEnt({type:'sect',a:P(2000,3000),b:P(12000,3000),name:'A',layer:'Аннотации'});documentState.docVer++;
  const cv=addViewVp(sh,viewsList().find(v=>v.type==='sect').id);enterMS(cv);
  n=0;render();ok(!docView.ms&&n===0,'section window: no overlay '+n);
  exitMS();enterMS(vp);n=0;render();ok(docView.ms&&n===1,'plan window: overlay drawn '+n);
  exitMS();sheetMode(false);
 }finally{xRenderOverlay=orig}
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
