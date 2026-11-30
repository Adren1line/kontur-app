setTimeout(()=>{try{
 const bad=[];const chk=(name,mb)=>{const ms=mb.meshes();let tri=0;for(const m of ms){tri+=m.pos.length/9;for(const v of m.pos)if(!isFinite(v)){bad.push(name+':'+m.tag);break}}return{tri,tags:[...new Set(ms.map(m=>m.tag))]}};
 const w=S.ents.find(e=>e.type==='wall');
 for(const M of sanAll('inst'))for(const pan of ['',...sanAll('wcw').map(x=>x.id)])for(const dd of['left','right','down']){
   const e={type:'fix',kind:'wcinst',p:P(0,0),rot:0,z:0,cfg:{...FIXK.wcinst.cfg(),inst:M.id,pan,drainDir:dd,inSide:M.inlet.sides[M.inlet.sides.length-1]}};
   const mb=MB();FIXK.wcinst.build(mb,e);const r=chk(M.id+'/'+pan+'/'+dd,mb);
   if(dd==='left'&&(pan==='roca-gap-w'||pan==='')&&M.id!=='grohe-rapid-sl-082'){const ps=FIXK.wcinst.ports(e);console.log(M.id,pan||'—',dd,'tri',r.tri,'ports',ps.map(q=>`${q.s}Ø${q.d}@(${q.x},${q.y},${q.z}) ${q.n}`).join(' | '))}
   FIXK.wcinst.plan(e);FIXK.wcinst.panel(e);FIXK.wcinst.spec(e)}
 const e1={type:'fix',kind:'wcinst',p:P(0,0),rot:0,z:0,cfg:FIXK.wcinst.cfg()};const mb1=MB();FIXK.wcinst.build(mb1,e1);console.log('tags',chk('x',mb1).tags.join(', '));
 for(const M of sanAll('wcf'))for(const ok of['h','v'])for(const lid of['closed','open']){const e={type:'fix',kind:'wcfloor',p:P(0,0),rot:0,z:0,cfg:{...FIXK.wcfloor.cfg(),model:M.id,outKind:ok,lid,inSide:'right'}};const mb=MB();FIXK.wcfloor.build(mb,e);const r=chk(M.id+ok,mb);if(lid==='closed')console.log(M.id,ok,'tri',r.tri,FIXK.wcfloor.ports(e).map(q=>`${q.s}@(${q.x},${q.y},${q.z})`).join(' '),'spec',FIXK.wcfloor.spec(e).map(x=>x[1]).join('; '))}
 console.log('bad',bad.length?bad.slice(0,5):'none');
 // old saved entity (pre-v11 cfg) still works
 const old={type:'fix',kind:'wcinst',p:P(0,0),rot:0,z:0,cfg:{frameH:1120,frameD:150,clad:25,bowl:false,bowlL:530,seat:420}};console.log('legacy',instGeo(old).M.id,panOf(old),FIXK.wcinst.ports(old).length);
 // panel html + spec
 const ex=S.ents.find(e=>e.type==='fix'&&e.kind==='wcinst');console.log('sample wcinst',!!ex,ex&&portsOf(ex).map(q=>q.s+':'+Math.round(q.z)).join(','));
 const html=XT.fix.panel(ex);console.log('panel ok',/Модель инсталляции/.test(html)&&/data-sanlib/.test(html),'warn none',!/⚠/.test(html));
 ex.cfg.pan='roca-gap-w';ex.cfg.seat=600;console.log('rim warn',/вне регулировки/.test(XT.fix.panel(ex)));ex.cfg.seat=400;
 // user model: duplicate, edit, k3 changes
 const k0=XT.fix.k3(ex)[1];const c=JSON.parse(JSON.stringify(sanM('roca-gap-w','wcw')));c.id='u-test';c.L=600;c.bolt=230;sanStore(c);ex.cfg.pan='u-test';const k1=XT.fix.k3(ex)[1];console.log('k3 differs',k0!==k1,'user listed',sanAll('wcw').some(x=>x.id==='u-test'&&x.user),'grohe supports 230',!/шаг шпилек/.test(XT.fix.panel(ex)));
 ex.cfg.inst='tece-9400400';console.log('tecebase 230 warn',/шаг шпилек 230/.test(XT.fix.panel(ex)));
 const js=snapshot();restore(js);console.log('persisted in project',(S.x.sanlib||[]).some(x=>x.id==='u-test'));
 // spec rows in full spec
 changed();const sp=XT.fix.spec;let rows=[];XT.fix.spec(S.ents.find(e=>e.type==='fix'&&e.kind==='wcinst'),(sec,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(o.name)});console.log('spec',rows.join(' | '));
 // 3D render through mock
 if(!V3.inited)init3D();render3Main&&render3Main();console.log('render ok');
 // dialog
 openSanLib('inst');const d=document.querySelector('#sandlg');console.log('dialog',!!d);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
