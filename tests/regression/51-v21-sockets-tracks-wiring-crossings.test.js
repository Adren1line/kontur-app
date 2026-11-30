setTimeout(()=>{try{const out={};const dump=(k,ms)=>{out[k]=ms.map(m=>({pos:Array.from(m.pos),nor:m.smooth?Array.from(smoothNormals(m.pos)):null,color:m.color,op:m.op,smooth:!!m.smooth}))};
 meshGroup=(m)=>m;
 // 1 · track: everything inside the profile envelope
 for(const mount of['surface','recessed']){const tr=addEnt({type:'track',kind:'mag48',mount,col:'black',pts:[P(20000,0),P(23500,0),P(23500,2000),P(21000,2000)],z:2700,layer:S.cur});documentState.docVer++;
  const K=TRK.mag48;const W_=K.W[mount],H_=K.H[mount];const FL=mount==='recessed'?W_+12:W_;const ms=XT.track.build3(tr);let worst=0,zbad=0;
  for(const m of ms){if(/кабель|Блок питания/.test(m.tag||''))continue;const p=m.pos;for(let i=0;i<p.length;i+=3){const q=P(p[i],p[i+1]);let d=Infinity;for(let j=0;j+1<tr.pts.length;j++)d=Math.min(d,dist(segPt(tr.pts[j],tr.pts[j+1],q),q));
    // corner squares: inf-norm distance
    let dI=Infinity;for(const v of tr.pts.slice(1,-1))dI=Math.min(dI,Math.max(Math.abs(q.x-v.x),Math.abs(q.y-v.y)));const dd=Math.min(d,dI);
    // beyond ends
    const e0=tr.pts[0],e1=tr.pts[tr.pts.length-1];const u0=nrm(sub(tr.pts[0],tr.pts[1])),u1=nrm(sub(e1,tr.pts[tr.pts.length-2]));const n_=tr.pts.length;const ds0=dist(segPt(tr.pts[0],tr.pts[1],q),q),ds1=dist(segPt(tr.pts[n_-2],tr.pts[n_-1],q),q);const over=Math.max(ds0<=FL?dot(sub(q,e0),u0):-1,ds1<=FL?dot(sub(q,e1),u1):-1);
    if(dd>FL/2+0.05||over>0.05)worst=Math.max(worst,dd-FL/2,over)}}
  console.log('track',mount,'max overhang mm',worst.toFixed(2));if(worst>0.1)throw new Error('track part out of profile');dump('track_'+mount,ms)}
 const tags=new Set();
 // 2 · sockets: AtlasDesign / ArtGallery, centred
 const sk=s=>({type:'dev',kind:'sock2',p:P(0,0),rot:0,z:300,blk:{posts:3,orient:'h',series:s,mods:['s','su','rj2'],box:'auto'}});
 for(const[s,nm]of[['Стандарт, белый','atlas'],['Дизайн: стекло','gal'],['Безрамочная (скрытого монтажа)','flush']]){const d=sk(s);const ms=devMeshes(d);let xs=[];for(const m of ms)for(let i=0;i<m.pos.length;i+=3)xs.push(m.pos[i]);const mn=Math.min(...xs),mx=Math.max(...xs);console.log(nm,'series',d.blk.series,'col',d.blk.col,'fmat',d.blk.fmat,'x',mn.toFixed(1),mx.toFixed(1));if(Math.abs(mn+mx)>1)throw new Error('block not centred');dump('sock_'+nm,ms)}
 {const d={type:'dev',kind:'sw2',p:P(0,0),rot:0,z:300,blk:{posts:2,orient:'v',series:'Schneider ArtGallery',col:'антрацит',mods:['sw2','dim'],box:'auto'}};dump('sw_gal',devMeshes(d));const d2={...d,blk:{...d.blk,series:'Schneider AtlasDesign',col:'белый',orient:'h',mods:['sw1','swp2','therm']}};dump('sw_atlas',devMeshes(d2))}
 {const rows=[];blkSpec({id:1,...sk('Дизайн: металл'),host:null},(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name+' ×'+r.q)});console.log('spec:\n  '+rows.join('\n  '))}
 {const d=addEnt({type:'dev',kind:'sock2',blk:defBlk('sock2'),p:P(0,9000),rot:0,z:300,layer:S.cur});d.blk.series='Schneider ArtGallery';onBlockFieldSet(d,'blk.series','Schneider ArtGallery');onBlockFieldSet(d,'blk.fmat','wood');const h=blkPanel(d);console.log('panel ok',/Цвет механизмов/.test(h),/Материал рамки/.test(h),d.blk.fcol,d.blk.frameCol,(h.match(/data-x="blk\.[a-z]+/g)||[]).join(','))}
 // 3 · switched wire on key assignment, merged into the tree
 const sw=addEnt({type:'dev',kind:'sw2',blk:defBlk('sw2'),p:P(30000,0),rot:0,z:900,group:1,layer:S.cur});const L=[P(31000,2000),P(32000,2000),P(32000,3500),P(30500,3500),P(33000,500)].map((p,i)=>addEnt({type:'dev',kind:'lspot',p,rot:0,z:2700,group:1,layer:S.cur}));
 const ks=switchKeys(sw);L.forEach((l,i)=>{l.swk=sw.id+'|'+ks[i<4?0:1].id;autoKeyWire(l,true)});documentState.docVer++;
 const ws=S.ents.filter(w=>w.type==='wire'&&w.sw&&w.sw.dev===sw.id);console.log('key wires',ws.map(w=>`${w.from}->${w.to}${w.tap?' tap'+w.tap:''} k${w.sw.key} ${Math.round(plen(w.pts))}`).join(' | '));
 if(ws.length!==5)throw new Error('expected 5 wires');for(const l of L)if(!keyConnected(sw,lightKeyOf(l).key))throw new Error('light not connected');
 // reassign light 2 to key 2 → old branch removed, light 3 (chained through it) re-attached
 L[1].swk=sw.id+'|'+ks[1].id;autoKeyWire(L[1],true);documentState.docVer++;const ws2=S.ents.filter(w=>w.type==='wire'&&w.sw&&w.sw.dev===sw.id);console.log('after reassign',ws2.map(w=>`${w.from}->${w.to} k${w.sw.key}`).join(' | '));
 for(const l of L){const a=lightKeyOf(l);if(!S.ents.some(w=>w.type==='wire'&&(w.to===l.id||w.from===l.id)&&w.sw&&w.sw.key===a.key))throw new Error('light '+l.id+' lost its line')}
 // 4 · pipe crossing → обвод
 const p1=addEnt({type:'pipe',sys:'hvs',d:25,mat:'PPR PN20 армированный',z:300,pts:[P(40000,0),P(42000,0)],layer:S.cur});const p2=addEnt({type:'pipe',sys:'gvs',d:20,mat:'PPR PN20 армированный',z:300,pts:[P(41000,-800),P(41000,800)],layer:S.cur});
 const p3=addEnt({type:'pipe',sys:'hvs',d:16,mat:'PE-Xc (PEX) сшитый полиэтилен',z:300,pts:[P(41500,-800),P(41500,800)],layer:S.cur});documentState.docVer++;
 const X=pipeCross().filter(c=>[p1.id,p2.id,p3.id].includes(c.by));console.log('other crossings',JSON.stringify(pipeCross().filter(c=>c.bad).map(c=>[c.a,c.b,(byId(c.a)||{}).d,(byId(c.b)||{}).d,Math.round(c.p.x),Math.round(c.p.y)])));console.log('pipe crossings',X.map(c=>`${c.by} over ${c.ot} dz=${Math.round(c.dz)} flex=${c.flex}`).join(' | '));if(X.length!==2)throw new Error('expected 2 crossings');
 console.log('fittings p2',pipeFittings(p2).map(f=>f.name).filter(n=>/Обвод|Обход/.test(n)).join(','),'p3',pipeFittings(p3).map(f=>f.name).filter(n=>/Обвод|Обход/.test(n)).join(','));
 {const ms=XT.pipe.build3(p2);let zmax=-1e9;for(const m of ms)for(let i=2;i<m.pos.length;i+=3)zmax=Math.max(zmax,m.pos[i]);console.log('p2 3D top',zmax.toFixed(1),'(axis 300, other Ø25)');if(zmax<300+10+12.5+6)throw new Error('no hump');dump('pipes',[...XT.pipe.build3(p1),...ms,...XT.pipe.build3(p3)])}
 issVer=-1;console.log('cross issues',validate().filter(i=>[p1.id,p2.id,p3.id].includes(i.id)).map(i=>i.lvl+':'+i.msg.slice(0,60)).join(' | '));
 // 5 · wire hops
 NV.on=true;S.elec.eng=true;const wa=addEnt({type:'wire',pts:[P(50000,0),P(53000,0)],group:1,cable:CABLES[1],method:'floor',z:methodZ('floor'),layer:S.cur});const wb=addEnt({type:'wire',pts:[P(51500,-1500),P(51500,1500)],group:1,cable:CABLES[1],method:'floor',z:methodZ('floor'),layer:S.cur});
 const pp=addEnt({type:'pipe',sys:'hvs',d:16,mat:'PE-Xc (PEX) сшитый полиэтилен',lay:'screed',z:0,pts:[P(52500,-1500),P(52500,1500)],layer:S.cur});documentState.docVer++;RTE.v=-1;routeAll();const Ra=wireRoute(wa),Rb=wireRoute(wb);console.log('hops a',JSON.stringify((Ra.hops||[]).map(h=>[h.kind,Math.round(h.dz)])),'hops b',JSON.stringify((Rb.hops||[]).map(h=>[h.kind,Math.round(h.dz)])));
 console.log('wire zR',Ra.zR,'pipe z',pipeZ(pp)[0],'scr',scrMinAll(),'slab',lvCur().top,'gof',Ra.gof);if(!((Ra.hops||[]).length+(Rb.hops||[]).length))console.log('NOTE: no hops (grid routing may avoid crossing)');
 require('fs').writeFileSync('v21_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
