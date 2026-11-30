setTimeout(()=>{try{
 buildPanel();const L=panelLayout();console.log('panel',L.box,L.W,L.H,L.rows,'rows used',L.rowsL.map(r=>r.used).join('/'));
 S.x.panel.mount='flush';console.log('flush',JSON.stringify(panelDims().niche));
 // manual: freeze rows & move
 freezeRows();const m=S.x.panel.mods[1];m.row=L.rows-1;console.log('moved row',panelLayout().rowsL.map(r=>r.items.length).join('/'));
 let pd=S.ents.find(e=>e.type==='dev'&&e.kind==='panel');console.log('panel dev',!!pd);
 if(!pd){const w=S.ents.find(e=>e.type==='wall');const wi=wallInfo(w);pd=addEnt({type:'dev',kind:'panel',p:add(mid(w.a,w.b),mul(wi.n,w.th/2)),rot:ang(wi.n)+Math.PI/2,z:1700,host:w.id,layer:ensureLayer('Электрика')})}
 const g=panelMeshes(pd);console.log('panel mesh ok');
 // routes
 const wires=S.ents.filter(e=>e.type==='wire');console.log('wires',wires.length);
 for(const e of wires){const R=wireRoute(e);console.log(' w'+e.id,e.method,wireKind(e),'gof',R.gof,'len',Math.round(R.len||0),'cross',R.cross.length,'chase',JSON.stringify(R.chase),'issues',R.issues.map(i=>i.lvl+':'+i.msg.slice(0,50)).join(' | '))}
 const t0=Date.now();RTE.v=-1;for(const e of wires)wireRoute(e);console.log('route time ms',Date.now()-t0);
 autoWirePanel();console.log('after auto wires',S.ents.filter(e=>e.type==='wire').length);
 const t1=Date.now();for(const e of S.ents.filter(e=>e.type==='wire'))wireRoute(e);console.log('route time2 ms',Date.now()-t1);
 NV.on=true;render();for(const e of S.ents.filter(e=>e.type==='wire'))build3(e);build3(pd);
 const iss=validate().filter(i=>byId(i.id)&&byId(i.id).type==='wire');console.log('wire issues',iss.length,iss.slice(0,4).map(i=>i.lvl+':'+i.msg.slice(0,70)).join(' | '));
 // spec
 const rows=[];const put=(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(s+' | '+o.name+' = '+r.q)};elecEngSpec(put);console.log(rows.slice(0,8).join('\n'));
 S.x.screed=0;S.ents.filter(e=>e.type==='wire').slice(0,1).forEach(e=>e.method='floor');changed();console.log('floor issue',wireRoute(S.ents.filter(e=>e.type==='wire')[0]).issues.map(i=>i.msg.slice(0,60)).join('|'));
 openMEP('panel');renderMEP();console.log('mep panel ok');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
