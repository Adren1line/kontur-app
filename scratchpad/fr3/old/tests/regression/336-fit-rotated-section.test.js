// «Вписать» of a section window (also a turned one) takes the largest standard scale at which what is left of the model after the cut fits.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 sample('house');documentState.docVer++;
 addEnt({type:'sect',a:P(2000,3000),b:P(12000,3000),name:'A',layer:'Аннотации'});documentState.docVer++;
 sheetMode(true);const sh=addSheet('t');
 const v=viewsList().find(x=>x.type==='sect');const it=addViewVp(sh,v.id,{x:20,y:20,w:260,h:170});
 ok(it,'vp');
 const SER=[1,2,5,10,20,25,50,75,100,200];
 for(const rot of [0,0.5,1.2]){
  if(rot)it.rot=rot;else delete it.rot;
  it.src.fit=true;it.src.tgt=null;winFit(it);
  const c=camContentSize(it);const need=Math.max(c.w/(it.w*0.92),c.h/(it.h*0.92));
  console.log('rot',rot,'1:'+it.scale,'need',need.toFixed(1));
  const exp=SER.find(n=>n>=need)||Math.ceil(need);
  ok(it.scale===exp,'rot '+rot+': scale '+it.scale+' expected '+exp);
  ok(it.scale<200,'not the 1:200 with a big reserve at rot '+rot);
 }
 sheetMode(false);console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
