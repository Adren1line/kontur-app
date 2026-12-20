setTimeout(()=>{try{const out={};const dump=(k,ms)=>{out[k]=ms.map(m=>({pos:Array.from(m.pos),nor:m.smooth?Array.from(smoothNormals(m.pos)):null,color:m.color,op:m.op,smooth:!!m.smooth}))};
 meshGroup=(m)=>m;
 // drain legs
 const fz=addFloorZ([P(10000,0),P(12000,0),P(12000,1500),P(10000,1500)],'wet');fz.ffl=40;const dr=addEnt({type:'fix',kind:'fdrain',p:P(11000,200),rot:0,z:0,cfg:FIXK.fdrain.cfg(),layer:S.cur});documentState.docVer++;
 console.log('drain gap',Math.round(drainLegGap(dr)),'spec',FIXK.fdrain.spec(dr).map(r=>r[1]).join(' | '));dump('drain',XT.fix.build3(dr));
 // wall under a stair
 const st=addEnt({type:'stair',kind:'straight',...stairDefaults(),p:P(-3000,6000),rot:0,layer:S.cur});const w=addEnt({type:'wall',a:P(-3500,5900),b:P(2000,5900),th:100,h:2700,z:0,wt:S.curWt,layer:'Стены'});documentState.docVer++;
 console.log('stairs over wall',stairsOver(w).length,'sig',!!stairSig(w));const g=build3(w);console.log('wall built',!!g);
 const tops=[];for(const t of[-3200,-2500,-1000,500,1500]){tops.push(Math.round(stairUnderZ(st,P(t,5900))??-1))}console.log('under z along wall',tops.join(','));
 // slab opening & pipes
 startCmd('pipe',mkPipe({sys:'hvs',d:20,mat:'PPR PN20 армированный',z:300}));commandsState.cmd.onPoint(P(9000,3000));commandsState.cmd.onPoint(P(9500,3000));commandsState.cmd.onInput('п');commandsState.cmd.onValue(-300);console.log('vertical into slab blocked, pts',commandsState.cmd.base&&JSON.stringify(commandsState.cmd.base()));endCmd(true);
 const sh=addEnt({type:'shole',shape:'round',d:50,p:P(9500,3500),sleeve:true,fire:false,rot:0,layer:S.cur});
 const pp=addEnt({type:'pipe',sys:'hvs',d:20,mat:'PPR PN20 армированный',z:300,pts:[P(9000,3500),Object.assign(P(9500,3500),{z:300}),Object.assign(P(9500,3500),{z:-400})],layer:S.cur});documentState.docVer++;issVer=-1;
 console.log('pipe through hole issues',validate().filter(i=>i.id===pp.id).map(i=>i.msg.slice(0,50)).join('|')||'none','hole issues',validate().filter(i=>i.id===sh.id).map(i=>i.msg.slice(0,60)).join('|')||'none');
 const pq=addEnt({type:'pipe',sys:'hvs',d:20,mat:'PPR PN20 армированный',z:300,pts:[P(8000,3500),Object.assign(P(8500,3500),{z:300}),Object.assign(P(8500,3500),{z:-400})],layer:S.cur});documentState.docVer++;issVer=-1;console.log('pipe w/o hole',validate().filter(i=>i.id===pq.id).map(i=>i.msg.slice(0,60)).join('|'));
 // risers
 const rw=S.ents.find(e=>e.type==='fix'&&e.kind==='riserW');riserNodes(rw)[0].tap='angle';riserNodes(rw)[0].drop=-200;riserNodes(rw)[0].reducer=true;riserNodes(rw)[1].dir='left';riserNodes(rw)[1].evalve=true;documentState.docVer++;
 console.log('riserW ports',JSON.stringify(portsOf(rw).map(q=>[q.n,Math.round(q.z)])),'spec',FIXK.riserW.spec(rw).length);{const mb=MB(xfLocal(rw,0));FIXK.riserW.build(mb,rw);dump('riserW',mb.meshes())}
 // the sewer riser of the project is the riser assembly since v59.246 (plumbing/asm-riser.js): «+ Тройник» adds a tee part and a port
 const rk=S.ents.find(e=>e.type==='asm'&&e.view==='riser');const n0=portsOf(rk).length;XT.asm.action(rk,'rsadd');if(portsOf(rk).length!==n0+1)throw new Error('rsadd: no port');console.log('riser ports',portsOf(rk).map(q=>q.n).join(','));dump('riserK',XT.asm.build3(rk))
 // vent shafts
 for(const k of Object.keys(VSK)){const e={type:'vshaft',...vsDefaults(k),p:P(0,0),rot:0,id:-1};const ms=XT.vshaft.build3(e);let t=0;ms.forEach(m=>t+=m.pos.length/9);console.log('vshaft',k,'tris',t,vsLayout(e).W+'x'+vsLayout(e).D);if(k==='mkd'||k==='brick')dump('vs_'+k,ms)}
 const vs=addEnt({type:'vshaft',...vsDefaults('brick'),p:P(0,0),rot:0,layer:'Вентиляция'});const sp=xSpec().find(x=>x[0].startsWith('Вентиляция: каналы'));console.log('vshaft spec',sp&&sp[1].map(r=>r.name+' '+r.q).join(' | '));
 // AC
 for(const k of['split','duct','cassette']){const e={type:'ac',kind:k,cap:3.5,p:P(0,0),rot:0,z:null,drain:k==='split'?'sewer':'pump',route:[P(-1500,0)],out:{p:P(-1500,-600),z:1800,mount:k==='duct'?'basket':'facade',rot:0}};const ms=XT.ac.build3(e);let t=0;ms.forEach(m=>t+=m.pos.length/9);console.log('ac',k,'tris',t,'len',Math.round(acLen(e)),'checks',acChecks(e).map(c=>c[0]+':'+c[1].slice(0,40)).join('|'));dump('ac_'+k,ms)}
 const ac=addEnt({type:'ac',kind:'duct',cap:5,p:P(3000,3000),rot:0,z:null,drain:'pump',route:[],out:{p:P(3000,-300),z:1800,mount:'facade',rot:0},name:'К1',layer:'Кондиционирование'});documentState.docVer++;issVer=-1;console.log('ac issues',validate().filter(i=>i.id===ac.id).map(i=>i.msg.slice(0,60)).join('|'));const sa=xSpec().find(x=>x[0]==='Кондиционирование');console.log('ac spec',sa&&sa[1].length);
 require('fs').writeFileSync('v19b_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
