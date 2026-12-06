setTimeout(()=>{try{meshGroup=(m)=>m;const OX=1300000;S.ceil=2700;
 // a corner room 5000×4000: two exterior walls (gas block 400), two interior partitions with rooms behind
 const W=(a,b,wt='wt_gb')=>addEnt({type:'wall',a,b,th:computeType(S.wtypes.find(x=>x.id===wt)).total,h:2700,z:0,wt,layer:'Стены'});
 const t=computeType(S.wtypes.find(x=>x.id==='wt_gb')).total/2;
 const wS=W(P(OX-t,-t),P(OX+5000+t,-t)),wW=W(P(OX-t,4000+t),P(OX-t,-t));W(P(OX+5000+50,-t),P(OX+5000+50,4000+50),'wt_gb100');W(P(OX+5000+50,4000+50),P(OX-t,4000+50),'wt_gb100');syncWalls();
 const win=addEnt({type:'window',host:wS.id,t:2500+t,w:1800,h:1500,sill:850,flip:false,hand:false,cfg:defWinCfg(1800),layer:'Окна'});documentState.docVer++;
 const z=addEnt({type:'floorz',pts:[P(OX,0),P(OX+5000,0),P(OX+5000,4000),P(OX,4000)],pre:'eng',name:'Гостиная',ffl:0,wet:false,layers:floorLayersOf('eng'),slope:{mode:'none',i:0},layer:'Полы'});
 // the rooms behind the partitions
 addEnt({type:'floorz',pts:[P(OX+5200,0),P(OX+8000,0),P(OX+8000,4000),P(OX+5200,4000)],pre:'eng',name:'Спальня',ffl:0,layers:floorLayersOf('eng'),slope:{mode:'none'},layer:'Полы'});
 addEnt({type:'floorz',pts:[P(OX,4200),P(OX+5000,4200),P(OX+5000,6000),P(OX,6000)],pre:'eng',name:'Коридор',ffl:0,layers:floorLayersOf('eng'),slope:{mode:'none'},layer:'Полы'});documentState.docVer++;
 console.log('wall U gas block',wallU(wS).U.toFixed(3));
 let L=heatLoss(z);console.log('heat loss',L.Q,'W,',Math.round(L.Q/L.A),'W/m², parts:',L.parts.map(p=>p[0]+'='+p[1]).join(' | '));
 if(L.parts.filter(p=>/Наружная стена/.test(p[0])).length!==2)throw new Error('two exterior walls expected');if(!(L.Q>800&&L.Q<4000))throw new Error('Q range');
 // radiator under the window: placed by the command, centred, ~70 % of the window
 startCmd('rad',mkRad());commandsState.cmd.onPoint(P(OX+2300,30));endCmd(true);documentState.docVer++;
 const r=S.ents.find(e=>e.type==='rad');const M=radModel(r);console.log('radiator',M.name,'Qn',Math.round(M.Qn),'at 75/65/21',Math.round(radQ(r,21)),'checks',JSON.stringify(radChecks(r)));
 if(Math.abs(LP(r,0,0).x-(OX+2500))>5)throw new Error('centred under the window');
 XT.rad.action(r,'radfit');documentState.docVer++;L=heatLoss(z);console.log('after fit',radModel(r).name,'balance',L.balance);if(L.balance<-0.05*L.Q)throw new Error('fit');
 for(const k of Object.keys(RADK)){const e={...r,kind:k,cfg:radDefaults(k)};const g=XT.rad.build3(e);if(!g.length)throw new Error('3D '+k);console.log(' ',k,radModel(e).name,Math.round(radQ(e,20)),'Вт')}
 // underfloor heating: water, covering from the zone, path and output
 const u=addEnt({type:'ufh',kind:'water',pts:z.pts.map(p=>P(p.x,p.y)),lay:'spiral',step:150,layer:ensureLayer('Тёплый пол')});documentState.docVer++;
 const R=ufhPath(u);console.log('ufh water: rings',R.runs.length,'L',Math.round(R.L/1000),'m loops',R.loops,'q',Math.round(ufhQ(u,z)),'W/m² checks',JSON.stringify(ufhChecks(u)));
 if(!(R.L>40000))throw new Error('pipe length');
 u.lay='snake';documentState.docVer++;const R2=ufhPath(u);console.log('snake runs',R2.runs.length,'L',Math.round(R2.L/1000));
 L=heatLoss(z);console.log('sources',L.srcs.map(s=>s[0]+'='+s[1]).join(' | '));if(!L.ufh)throw new Error('ufh in balance');
 const g=XT.ufh.build3(u);if(!g.length)throw new Error('ufh 3D');
 u.kind='cable';u.P=150;documentState.docVer++;console.log('cable L',Math.round(ufhPath(u).L/1000),'m q',ufhQ(u,z));
 // L-shaped heating zone (complex shape)
 const u2=addEnt({type:'ufh',kind:'water',pts:[P(OX,0),P(OX+3000,0),P(OX+3000,1500),P(OX+1500,1500),P(OX+1500,3000),P(OX,3000)],lay:'snake',step:200,layer:ensureLayer('Тёплый пол')});documentState.docVer++;
 console.log('L-zone snake runs',ufhPath(u2).runs.length,'L',Math.round(ufhPath(u2).L/1000));
 // network view: pipe drawn
 NV.on=true;XT.ufh.draw(u2,'#fff',{},false);XT.rad.draw(r,'#fff',{},false);NV.on=false;
 const sp=[];for(const e of [r,u,u2])XT[e.type].spec(e,(s,k,o,f)=>{const q={q:0,ids:[]};f(q);sp.push(o.name+' = '+q.q+' '+o.u)});console.log(' spec:\n  '+sp.join('\n  '));
 console.log('panel ok',XT.floorz.panel(z).includes('Теплопотери'));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
