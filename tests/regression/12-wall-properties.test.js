setTimeout(()=>{try{
 const kt=S.wtypes.find(t=>t.kind==='knauf'&&t.sys==='С112'&&t.prof===75)||S.wtypes.find(t=>t.kind==='knauf');S.curWt=kt.id;
 const lt=S.wtypes.find(t=>t.kind==='layers');
 const W=(a,b,t,ex={})=>addEnt(Object.assign({type:'wall',a,b,th:computeType(t).total,h:2700,z:0,wt:t.id,layer:ensureLayer('Стены')},ex));
 const r2=a=>a.map(p=>`${Math.round(p[0])},${Math.round(p[1])}`).join(' ');
 // L corner
 const w1=W(P(20000,0),P(24000,0),kt),w2=W(P(24000,0),P(24000,3000),kt);
 console.log('L w1',r2(wallInfo(w1).lp),'| w2',r2(wallInfo(w2).lp));
 // T
 const w3=W(P(22000,0),P(22000,-2500),kt);console.log('T w3',r2(wallInfo(w3).lp),'tees on w1',JSON.stringify(joinsAll().get(w1.id).tees.map(t=>Math.round(t.x))));
 // butt override
 w2.ja='butt';changed();console.log('L butt w2',r2(wallInfo(w2).lp),'| w1',r2(wallInfo(w1).lp));delete w2.ja;changed();
 // X
 const x1=W(P(30000,0),P(34000,0),lt),x2=W(P(32000,-2000),P(32000,2000),lt);console.log('X',r2(wallInfo(x1).lp),'|',r2(wallInfo(x2).lp),'tees',joinsAll().get(x1.id).tees.length);
 // 3-way
 const m1=W(P(40000,0),P(43000,0),lt),m2=W(P(43000,0),P(46000,0),lt),m3=W(P(43000,0),P(43000,3000),lt);console.log('3way m1',r2(wallInfo(m1).lp),'m3',r2(wallInfo(m3).lp));
 // GKL frame
 const G=gklWall(w1);console.log('w1 frame',Math.round(G.fx0),Math.round(G.fx1),'studs',G.studs.map(s=>s.kind[0]+Math.round(s.x)).join(' '),'joinN',G.joinN,'ps',G.psCount);
 const G3=gklWall(w3);console.log('w3 frame',Math.round(G3.fx0),Math.round(G3.fx1),'sides',G3.sides.map(s=>s.layers.map(l=>Math.round(l.sx0)+'..'+Math.round(l.sx1)).join(',')).join(' / '));
 // door with reinforcement
 const d=addEnt({type:'door',host:w1.id,t:1200,w:900,h:2100,layer:ensureLayer('Двери')});changed();let g=gklWall(w1);console.log('door studs',g.studs.filter(s=>s.kind==='door').map(s=>s.rf+'@'+Math.round(s.x)+'/'+s.dir).join(' '),'brus',g.brusM,g.brusSec,'doors',JSON.stringify(g.doors.map(x=>[x.rf,x.mass,x.lim,x.ok])));
 console.log('door fields',fieldsFor(d).map(f=>f.l).join(','),propRow(fieldsFor(d)[3],[d]).length,'wall fields',fieldsFor(w1).map(f=>f.l).slice(-3).join(','),propRow(fieldsFor(w1).slice(-1)[0],[w1]).slice(0,80));fieldSet(d,'rf','ua');changed();g=gklWall(w1);console.log('ua',g.uaN,g.uaAngles,g.uaAnchors,'brus',g.brusM);
 fieldSet(d,'mass',60);changed();console.log('issues',validate().filter(i=>i.id===w1.id).map(i=>i.lvl+':'+i.msg.slice(0,60)).join(' | '));
 // spec rows
 renderSpec&&renderSpec();
 // location line drawing
 mkWall.loc='fa';startCmd('wall');deliverPoint(P(0,20000));deliverPoint(P(4000,20000));deliverPoint(P(4000,23000));if(commandsState.cmd)finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const lw=S.ents.filter(e=>e.type==='wall').slice(-2);console.log('loc fa walls',lw.map(w=>`${Math.round(w.a.x)},${Math.round(w.a.y)}->${Math.round(w.b.x)},${Math.round(w.b.y)} ro=${w.ro}`).join(' | '));
 // change thickness of type -> walls keep face
 const before=lw.map(w=>w.ro);const nt=JSON.parse(JSON.stringify(kt));nt.id='wt_x';nt.prof=100;nt.auto=false;S.wtypes.push(nt);lw.forEach(w=>w.wt='wt_x');syncWalls();changed();
 console.log('after thicker',lw.map(w=>`${Math.round(w.a.x)},${Math.round(w.a.y)}->${Math.round(w.b.x)},${Math.round(w.b.y)} th=${w.th}`).join(' | '),'joined',dist(lw[0].b,lw[1].a)<1);
 mkWall.loc='c';
 // 3D build of walls & layered (mock)
 for(const w of S.ents.filter(e=>e.type==='wall')){wallLayers3D(w);build3(w);gklFrame3D(w,0)}
 render();view.k=3;view.x=22000;view.y=0;render();
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
