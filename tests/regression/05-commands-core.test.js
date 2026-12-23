setTimeout(()=>{try{
 meshGroup=(m)=>({meshes:m,add(){},traverse(){},children:[],position:{set(){},z:0},rotation:{z:0},userData:{}});
 const chk=(name,g)=>{if(!g){console.log(name,'null');return}if(!g.meshes){return}let n=0,bad=0;for(const m of g.meshes){for(const v of m.pos){if(!isFinite(v))bad++}n+=m.pos.length/9}if(bad||!n)console.log('!!',name,'tris',n,'NaN',bad);return n};
 const cnt={};S.ents.forEach(e=>cnt[e.type]=(cnt[e.type]||0)+1);console.log('ents',JSON.stringify(cnt));
 let fails=0;
 for(const e of S.ents){try{prims(e);keyPts(e);samplePts(e);gripsOf(e).forEach(g=>g.apply(e,add(g.p,P(10,10))));mapEnt(e,q=>add(q,P(5,5)),0.1);entDist(e,P(100,100));const k=key3(e);if(k!==null&&!['line','pline','circle','arc','dim','text'].includes(e.type)){const g=build3(e);if(g&&g.meshes)chk(e.type+'#'+e.id,g)}groupName(e)}catch(err){fails++;console.log('ENT FAIL',e.type,e.id,err.stack.split('\n').slice(0,3).join(' | '))}}
 documentState.docVer++;render();console.log('render ok');NV.on=true;documentState.docVer++;render();NV.on=false;console.log('NV render ok');
 for(const w of S.ents.filter(e=>e.type==='wall')){const G=gklWall(w);if(G)console.log('gkl',w.id,typeOf(w).sys,'L',Math.round(G.L),'studs',G.studs.length,'ps',G.psCount,'pn',G.pnCount,'sides',G.sides.map(s=>s.layers.map(l=>`${s.side>0?'A':'B'}${l.k+1}:${l.count}л/${l.pieces.length}к off${l.off}`).join(',')).join(' '));if(G)chk('frame3d',gklFrame3D(w,200))}
 for(const c of S.ents.filter(e=>e.type==='ceil')){const r=ceilLayout(c);console.log('ceil',c.kind,'A',r.A.toFixed(2),'sheets',r.sheets,'hang',r.hang.length,'bear',r.bearL&&r.bearL.toFixed(1),'base',r.baseL&&r.baseL.toFixed(1));chk('ceil parts',XT.ceil.parts3(c))}
 for(const g of S.ents.filter(e=>e.type==='gbody')){const r=gbodyCalc(g);console.log('gbody sheets',r.sheets,'area',r.area.toFixed(2),'ps',r.psCount,'mass',Math.round(r.mass),'fix',r.fixN);chk('gbody parts',XT.gbody.parts3(g));gbodyLoad(g);const L=S.ents.find(x=>x.type==='load'&&x.src===g.id);console.log(' gbody load',L&&L.kg,L&&loadCheck(L).verdict,L&&loadCheck(L).support)}
 for(const L of S.ents.filter(e=>e.type==='load')){const c=loadCheck(L);console.log('load',L.kg,c.verdict,Math.round(c.u*100)+'%',c.support);c.lines.forEach(l=>console.log('   ',l[0],l[1]))}
 // tube support test
 const tl=S.ents.find(e=>e.type==='reinf'&&e.kind==='tube');const host=byId(tl.host);const L2={type:'load',host:host.id,t:tl.t,z:1400,side:1,kg:40,k:'dyn',dir:'down',angle:0,ecc:300,n:4,s:200,id:-5,layer:'Усиления'};const c2=loadCheck(L2);console.log('tube load',c2.verdict,Math.round(c2.u*100)+'%',c2.support);c2.lines.forEach(l=>console.log('   ',l[0],l[1]));
 L2.t=200;const c3=loadCheck(L2);console.log('bare gkl',c3.verdict,Math.round(c3.u*100)+'%',c3.support);
 for(const p of S.ents.filter(e=>e.type==='pipe'))console.log('pipe',p.sys,p.d,'L',Math.round(plen(p.pts)),'fit',pipeFittings(p).map(f=>f.name).join('; '));
 const iss=validate();console.log('issues',iss.length);iss.forEach(i=>console.log('  ',i.lvl,byId(i.id).type,i.msg.slice(0,110)));
 for(const t of[...new Set(S.ents.map(e=>e.type))]){const e=S.ents.find(x=>x.type===t);S.sel=new Set([e.id]);updateProps();const h=String($('#props').innerHTML);if(!h)console.log('empty props',t);try{const f=odFormHtml(e);OD.id=e.id;odViews(e)}catch(err){fails++;console.log('OD FAIL',t,err.stack.split('\n').slice(0,3).join(' | '))}}
 S.sel.clear();updateProps();
 buildPanel();console.log('panel mods',S.x.panel.mods.map(m=>m.k+':'+m.r+(m.g.length?'['+m.g+']':'')).join(' '),JSON.stringify(panelSize()));renderPanelTab($('#mepbody'));
 buildColl();console.log('coll',JSON.stringify(S.x.coll.outs.hvs.map(o=>o.name)),JSON.stringify(S.x.coll.outs.gvs.map(o=>o.name)));collItems().forEach(i=>console.log('  coll',i[0],i[1]));renderCollTab($('#mepbody'));
 const xs=xSpec();for(const[t,r]of xs){console.log('SPEC',t);r.forEach(x=>console.log('   ',x.name,'|',x.u==='шт'?Math.round(x.q):x.q.toFixed(2),x.u))}
 renderSpec();const sp=String($('#spec').innerHTML);console.log('spec h3',[...sp.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]).join(' / '));
 // commands
 const run=(name,pts,inputs=[],enter=true)=>{startCmd(name);for(const x of inputs){if(typeof x==='string'){const r=commandsState.cmd.onInput&&commandsState.cmd.onInput(x);finishIf(r)}else if(typeof x==='number'){finishIf(commandsState.cmd.onValue(x))}else deliverPoint(x)}for(const p of pts){if(!commandsState.cmd)break;deliverPoint(p)}if(enter&&commandsState.cmd)finishIf(commandsState.cmd.onEnter?commandsState.cmd.onEnter():'end');if(commandsState.cmd)endCmd()};
 const n0=S.ents.length;
 run('ceil',[P(0,0),P(2000,0),P(2000,1500),P(0,1500)],['г']);
 run('col',[P(3000,3000)]);run('beam',[P(0,5000),P(4000,5000)]);
 run('gbody',[P(500,3800),P(1000,3800),P(1000,4200),P(500,4200)]);
 const w3=S.ents.find(e=>e.type==='wall'&&e.wt==='wt_c112w');const wi=wallInfo(w3);const on=t=>add(add(w3.a,mul(wi.u,t)),mul(wi.n,30));
 run('reinf',[on(400),on(400)]);run('reinf',[on(300),on(900)],['о']);
 startCmd('load');deliverPoint(on(600));finishIf(commandsState.cmd.onValue(35));if(commandsState.cmd)endCmd();
 const sink=S.ents.find(e=>e.type==='fix'&&e.kind==='sink');const pq=portsOf(sink).find(q=>q.s==='hvs');startCmd('pipe',mkPipe({sys:'hvs',d:20,mat:'PPR PN20 армированный'}));[pq.p,P(pq.p.x,pq.p.y+500),P(pq.p.x+500,pq.p.y+500)].forEach(p=>commandsState.cmd&&deliverPoint(p));if(commandsState.cmd)finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();pipePicker();
 run('fix',[on(1500)],['ванна']);run('trim',[P(100,100)],['с']);run('trim',[P(0,0),P(1000,0),P(1000,1000)]);
 const col=S.ents.find(e=>e.type==='col');startCmd('note');deliverPoint(col.p);deliverPoint(P(6500,1000));finishIf(commandsState.cmd.onInput('Колонна ЖБ, не сверлить'));if(commandsState.cmd)endCmd();
 run('sect',[P(0,-500),P(5000,-500),P(2000,0)]);run('node',[P(0,0),P(0,400),P(800,800)]);
 startCmd('socket');deliverPoint(P(6100,300));endCmd();
 const added=S.ents.slice(n0);console.log('cmd added',added.map(e=>e.type+(e.kind?':'+e.kind:'')).join(' '));
 for(const e of added){try{prims(e);keyPts(e);documentState.docVer++;const k=key3(e);if(k)chk('new '+e.type,build3(e));S.sel=new Set([e.id]);updateProps();odFormHtml(e)}catch(err){fails++;console.log('NEW FAIL',e.type,err.stack.split('\n').slice(0,3).join(' | '))}}
 documentState.docVer++;render();
 // dev blk
 const sk=S.ents.find(e=>e.type==='dev'&&e.blk&&e.blk.posts===2);onBlockFieldSet(sk,'blk.posts',3);console.log('blk',JSON.stringify(sk.blk),boxType(sk));blkMeshes(sk);
 // move wall with hosted
 S.sel=new Set([w3.id]);pushUndo();transformSel(q=>add(q,P(100,0)),0,false);changed();
 // roundtrip
 const js=snapshot();restore(js);console.log('restore ents',S.ents.length,'x',!!S.x.panel);
 for(const id of WS.map(w=>w.id)){setWS(id)}renderWS();setNV(true);setNV(false);renderIssues();
 // door entry
 const dE=S.ents.find(e=>e.type==='door'&&e.cfg.mode==='entry');console.log('entry door',!!dE,dE&&dE.cfg.frame.prof);chk('entry door',buildDoor3(dE));
 const dH=S.ents.find(e=>e.type==='door'&&e.cfg.mode==='hidden');chk('hidden door',buildDoor3(dH));
 console.log(fails?'FAILS '+fails:'ALL OK');
}catch(e){console.error('TEST ERR',e)}},300);
