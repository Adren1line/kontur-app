setTimeout(()=>{try{meshGroup=(m)=>m;const OX=1500000;S.ceil=2700;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 const w1=W(P(OX-100,-100),P(OX+5100,-100));W(P(OX+5100,-100),P(OX+5100,4100));W(P(OX+5100,4100),P(OX-100,4100));W(P(OX-100,4100),P(OX-100,-100));syncWalls();
 startCmd('ac',mkAC());commandsState.cmd.onPoint(P(OX+2500,10));commandsState.cmd.onPoint(P(OX+2500,-210));endCmd(true);documentState.docVer++;
 const ac=S.ents.find(e=>e.type==='ac');ac.route=[P(OX+1000,60)];console.log('ac',ac.name,'out',!!ac.out,'route',ac.route.length);
 XT.ac.action(ac,'acsplit');documentState.docVer++;
 const F=S.ents.find(e=>e.type==='acl'&&e.kind==='freon'),D=S.ents.find(e=>e.type==='acl'&&e.kind==='drain');
 if(!F||!D)throw new Error('split lines');
 console.log('freon L',Math.round(aclLen(F)),'z',aclZ(F).map(Math.round).join('/'),'checks',JSON.stringify(aclChecks(F)));
 console.log('drain L',Math.round(aclLen(D)),'z',aclZ(D).map(Math.round).join('/'),'min i',aclMinSlope(D).toFixed(3),'checks',JSON.stringify(aclChecks(D)));
 if(aclMinSlope(D)<ACL_IMIN)throw new Error('default slope');
 // counter-slope: set the second vertex higher than the first
 D.pts[1].z=aclZ(D)[0]+30;documentState.docVer++;const ch=aclChecks(D);console.log('counter',JSON.stringify(ch.filter(c=>c[0]==='bad')));if(!ch.some(c=>/контруклон/.test(c[1])))throw new Error('counter-slope');
 XT.acl.onSet(D,'pts.1.z',NaN);if(D.pts[1].z!=null)throw new Error('clear z');
 D.slope=0.005;documentState.docVer++;if(!aclChecks(D).some(c=>/меньше минимального/.test(c[1])))throw new Error('min slope');D.slope=0.02;
 // the unit stops drawing its own lines
 const g=XT.ac.build3(ac);const tags=[...new Set(g.map(m=>m.tag))];console.log('ac tags',tags.join(' | '));if(tags.some(t=>/Медь|Дренаж/.test(t)))throw new Error('built-in line set hidden');
 for(const l of [F,D]){const m=XT.acl.build3(l);if(!m.length)throw new Error('3D '+l.kind);console.log(' 3D',l.kind,[...new Set(m.map(x=>x.tag))].join(' | '))}
 // command: drain from the unit with a vertical drop and a trap
 startCmd('acdrain',mkAcl('drain'));const c=commandsState.cmd;c.onPoint(ac.p);c.onPoint(P(OX+4000,60));c.onInput('П');c.onValue(400);c.onEnter();endCmd(true);documentState.docVer++;
 const D2=S.ents.filter(e=>e.type==='acl'&&e.kind==='drain').pop();console.log('cmd drain z',aclZ(D2).map(Math.round).join('/'),'ac',D2.ac===ac.id,'runs',aclRuns(D2).map(r=>r.s==null?'v':r.s.toFixed(3)).join(','));
 NV.on=true;for(const l of [F,D,D2])XT.acl.draw(l,'#fff',{sel:true},false);NV.on=false;
 const sp=[];for(const e of [ac,F,D])XT[e.type].spec(e,(s,k,o,f)=>{const q={q:0,ids:[]};f(q);sp.push(o.name+' = '+q.q+' '+o.u)});console.log(' spec:\n  '+sp.join('\n  '));
 if(sp.filter(s=>/Медная труба/.test(s)).length)throw new Error('ac spec duplicates copper');
 console.log('panel',XT.acl.panel(D).includes('Вершины и отметки'));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
