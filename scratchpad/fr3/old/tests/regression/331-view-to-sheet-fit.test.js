// «На лист» from the project views: a section / 3D cube is fitted to its content (standard scale, frame by content), not a 160×110 frame.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 sample('house');documentState.docVer++;
 addEnt({type:'sect',a:P(2000,3000),b:P(12000,3000),name:'A',layer:'Аннотации'});
 addEnt({type:'view3',kind:'box',a:P(1000,1000),b:P(8000,8000),z0:0,z1:2700,name:'К-1',vw:{scale:20,layers:{}},layer:'Аннотации'});
 documentState.docVer++;
 sheetMode(true);const sh=shCur();
 const vs=viewsList().filter(v=>v.type==='sect'||v.type==='v3box'||v.type==='v3sb'||(v.e&&v.e.type==='view3'));
 console.log('views',vs.map(v=>v.type+':'+v.name).join(','));ok(vs.length>=2,'views');
 for(const v of vs){
  const s2=addSheet(v.name);const it=addViewVp(s2,v.id);ok(it,'vp '+v.name);
  const c=camContentSize(it);const [x0,y0,x1,y1]=shInner(s2);
  console.log(v.name,it.w+'×'+it.h,'1:'+it.scale,'content',Math.round(c.w/it.scale)+'×'+Math.round(c.h/it.scale));
  ok(SCALES.includes(it.scale),'standard scale '+it.scale);
  ok(it.w>=c.w/it.scale-1&&it.h>=c.h/it.scale-1,'frame holds the content: '+it.w+'×'+it.h+' vs '+c.w/it.scale+'×'+c.h/it.scale);
  ok(it.w<=x1-x0&&it.h<=y1-y0&&it.src.fit===false,'fits the sheet');
  const cam=camFor(it,camGeo(it));ok(Math.abs(vpN(it)-it.scale)<1e-9,'scale kept');
 }
 sheetMode(false);console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
