setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 // the demo house: every level is computed with its own floor pie; no errors, no devices in the air, sane specification
 const L=S.x.lv.list;if(L.length<2)throw new Error('levels');const bad=[];
 for(const lv of L)withLevel(lv.id,()=>{documentState.docVer++;
  if(lvCur().id!==lv.id)throw new Error('lvCur inside withLevel');
  for(const z of S.ents.filter(e=>e.type==='floorz')){const St=zoneStack(z);if(Math.abs(St.top-lv.top)>0.5)throw new Error('pie of '+z.name+': '+St.top+' vs '+lv.top)}
  const X=xSpec();for(const [t,rows] of X)for(const r of rows)if(r.q==null||!isFinite(r.q)||r.q<=0)bad.push(t+' / '+r.name+' = '+r.q);
  const iss=validate().filter(i=>i.lvl==='bad');console.log(lv.n,'errors',iss.length,iss.map(i=>i.msg.slice(0,80)).join(' | '));if(iss.length)throw new Error('errors in the demo');
  const air=S.ents.filter(d=>d.type==='dev'&&DEVK[d.kind]&&DEVK[d.kind].mount==='wall'&&d.host==null);if(air.length)throw new Error('devices in the air');
  const ws=S.ents.filter(e=>e.type==='wire');for(const w of ws)if(!wireRoute(w).ok)throw new Error('wire route '+w.id);
 });
 console.log('bad spec rows',bad.length,bad.slice(0,5).join(' ; '));if(bad.length)throw new Error('spec');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
