setTimeout(()=>{try{const fs=require('fs');
 const bad=[];const chk=(name,mb)=>{let tri=0;for(const m of mb.meshes()){tri+=m.pos.length/9;for(const v of m.pos)if(!isFinite(v)){bad.push(name+':'+m.tag);break}}return tri};
 const mk=(kind,cfg)=>({type:'fix',kind,p:P(0,0),rot:0,z:0,cfg:{...FIXK[kind].cfg(),...cfg}});
 const run=(e,name)=>{const K=FIXK[e.kind];const mb=MB();K.build(mb,e);const t=chk(name,mb);const ps=K.ports(e);K.plan(e);const pn=XT.fix.panel(e);const sp=K.spec(e);return{t,ps,pn,sp}};
 for(const M of sanAll('mix'))for(const z of M.sizes){const r=run(mk('mixer',{model:M.id,size:z.k}),M.id+z.k);console.log('MIX',M.id,z.k,z.art,'tri',r.t,'ports',r.ps.map(q=>q.s+'@'+q.z).join(' '),'|',r.sp.map(x=>x[1]).join('; '))}
 for(const M of sanAll('shs'))for(const v of M.variants){const r=run(mk('shsys',{model:M.id,v:v.k}),M.id+v.k);console.log('SHS',v.k,v.n.slice(0,30),'tri',r.t,'ports',r.ps.map(q=>q.s+'@('+q.x+','+q.z+')').join(' '),'spec',r.sp[0][1].slice(0,70))}
 for(const M of sanAll('hyg'))for(const v of M.variants){const r=run(mk('hyg',{model:M.id,v:v.k}),'hyg'+v.k);console.log('HYG',v.k,v.type,'tri',r.t,'ports',r.ps.map(q=>q.s+'@'+q.z).join(' '))}
 const sk=mk('sink',{mixModel:'grohe-essence-deck',mixSize:'XL'});const r=run(sk,'sinkXL');console.log('SINK ports',r.ps.map(q=>q.s).join(','),'spec',r.sp.map(x=>x[1]).join('; '),'panel has size',/Размер смесителя/.test(r.pn),'info',/SilkMove/.test(r.pn));
 const sk2=mk('sink',{});const r2=run(sk2,'sink0');console.log('SINK generic ports',r2.ps.length,'no info ok');
 const sh=mk('shsys',{model:'grohe-euphoria-260',z:1300});console.log('ceiling warn',/потолок/.test(XT.fix.panel(sh)),'k3',String(XT.fix.k3(sh)[1]).length>50);
 console.log('bad',bad.length?bad.slice(0,8):'none');
 // render export
 const exp=(e,dx)=>{const mb=MB((x,y,z)=>[x+dx,y,z]);FIXK[e.kind].build(mb,e);return mb.meshes().map(m=>({pos:Array.from(m.pos,v=>Math.round(v*10)/10),nor:Array.from(m.smooth?smoothNormals(m.pos):[],v=>Math.round(v*1000)/1000),c:m.color,op:m.op}))};
 const sc={};
 sc.mix=[...['S','M','L','XL'].flatMap((k,i)=>exp(mk('mixer',{model:'grohe-essence-deck',size:k,deck:0}),-450+i*300)),...exp(mk('mixer',{model:'grohe-eurosmart-cosmo-3h',deck:0}),750)];
 sc.shs=[...exp(mk('shsys',{model:'grohe-tempesta-250',v:'26670001'}),-1300),...exp(mk('shsys',{model:'grohe-euphoria-260',v:'27475002'}),-450),...exp(mk('shsys',{model:'grohe-euphoria-smartcontrol-310',v:'26508000'}),450),...exp(mk('shsys',{model:'grohe-tempesta-250',v:'26692001'}),1300)];
 sc.conc=[...exp(mk('shsys',{model:'grohe-smartbox-sets',v:'34872000'}),-700),...exp(mk('shsys',{model:'grohe-smartbox-sets',v:'25289000'}),700)];
 sc.hyg=[...exp(mk('hyg',{v:'26358000'}),-700),...exp(mk('hyg',{v:'26840000'}),-350),...exp(mk('hyg',{v:'124898'}),0),...exp(mk('hyg',{v:'231242433',deck:850,z:700}),500)];
 sc.wall=[...exp(mk('mixer',{model:'grohe-eurocube-wall',z:1050}),0)];
 fs.writeFileSync('scenes2.json',JSON.stringify(sc));console.log('exported');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
