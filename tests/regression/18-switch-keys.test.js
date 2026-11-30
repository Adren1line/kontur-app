setTimeout(()=>{try{
 const w=S.ents.find(e=>e.type==='wall');const wi=wallInfo(w);
 const b=addEnt({type:'dev',kind:'sock1',blk:{posts:3,orient:'h',series:SERIES[0],frameCol:'#eef0f2',mods:['s','sw2','swp2'],box:'auto'},p:add(mid(w.a,w.b),mul(wi.n,w.th/2)),rot:ang(wi.n)+Math.PI/2,z:900,group:2,host:w.id,layer:ensureLayer('Электрика')});
 console.log('isSwitch',isSwitch(b),'hasSock',hasSock(b),'keys',switchKeys(b).map(k=>k.id+'='+k.name).join('; '));
 const l=S.ents.find(isLight);l.swk=b.id+'|2.2';changed();console.log('light key',JSON.stringify(lightKeyOf(l)),'name',keyName(b,'2.2'));
 console.log('allKeys has',allKeys().filter(k=>k.dev===b.id).length);
 S.sel=new Set([b.id]);updateProps();const html=blkPanel(b);console.log('panel lk selects',(html.match(/data-lk/g)||[]).length);
 view.k=2;view.x=b.p.x;view.y=b.p.y;render();
 if(!S.ents.some(e=>e.type==='dev'&&e.kind==='panel')){addEnt({type:'dev',kind:'panel',p:add(w.a,mul(wi.n,w.th/2)),rot:ang(wi.n)+Math.PI/2,z:1700,host:w.id,layer:ensureLayer('Электрика')})}
 optimizeWiring();const ws=S.ents.filter(x=>x.type==='wire'&&(x.from===b.id||x.to===b.id));console.log('block wires',ws.map(x=>`${x.sw?'sw'+x.sw.key:x.role||'-'} ${wireKind(x)} ${x.method}`).join(' | '));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
