setTimeout(()=>{try{meshGroup=(m)=>m;const OX=900000;S.ceil=2700;
 const w=addEnt({type:'wall',a:P(OX,0),b:P(OX+8000,0),th:300,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 // balcony block: window 1800×1500 at 850 + door on the left
 const win=addEnt({type:'window',host:w.id,t:1500,w:2000,h:1500,sill:850,flip:false,hand:false,cfg:defWinCfg(2000),layer:'Окна'});documentState.docVer++;
 winDoorToggle(win,true);documentState.docVer++;
 console.log('balcony: sill',win.sill,'h',win.h,'ws',win.cfg.door.ws);if(win.sill!==0||win.h!==2350)throw new Error('toggle');
 const M=winModel(win);console.log('door frame',Math.round(M.door.fx0),Math.round(M.door.fx1),'window part',M.wx0,M.wx1,'frames',M.frames.length,'secs',M.secs.map(s=>s.t+(s.door?'(door)':'')).join(','));
 if(M.frames.length!==2||!M.secs.some(s=>s.door))throw new Error('door model');
 const R=winOpRects(win,0,2000);console.log('rects',JSON.stringify(R));if(R.length!==2||R[1].z0!==850)throw new Error('rects');
 const F=openingFills(win,1500);console.log('fill under window',JSON.stringify(F));if(F.length!==1)throw new Error('fill');
 const g=build3(win);console.log('3D window parts',[...new Set(g.map(m=>m.tag))].join(' | '));if(!g.some(m=>/Порог/.test(m.tag)))throw new Error('threshold');
 build3(w);
 winDoorToggle(win,false);if(win.sill!==850||win.h!==1500)throw new Error('toggle back');winDoorToggle(win,true);documentState.docVer++;
 // aluminium glazing with a door and a top-hung sash
 const v=addEnt({type:'window',host:w.id,t:5200,w:3600,h:2600,sill:0,flip:false,hand:false,cfg:winAluCfg(3600,2600),layer:'Окна'});documentState.docVer++;
 v.cfg.alu.cells['2,1']={t:'top',hg:'L',open:'out'};
 let A=aluModel(v);console.log('vitrage',A.nc+'×'+A.nr,'mullion',A.Dm,'auto',A.autoD,'span',A.spanM,'cells',A.cells.map(k=>k.i+','+k.j+':'+k.t).join(' '),'trans',A.trans.length);
 if(!A.cells.some(k=>k.door))throw new Error('default door');
 const ck=aluChecks(v);console.log('checks',JSON.stringify(ck));if(ck.some(c=>c[0]==='bad'))throw new Error('default vitrage has errors');
 const g3=build3(v);console.log('3D vitrage',[...new Set(g3.map(m=>m.tag))].join(' | '));if(!g3.some(m=>/Доводчик/.test(m.tag)))throw new Error('closer');
 // a too shallow mullion and unsafe glass near the floor
 v.cfg.alu.depth=65;v.h=4200;v.cfg.alu.glass='6t-16ar-6i';const ck2=aluChecks(v);v.h=2600;console.log('bad checks:',ck2.map(c=>c[1].slice(0,60)).join(' | '));
 if(!ck2.some(c=>/не держит пролёт/.test(c[1])))throw new Error('span check');if(!ck2.some(c=>/безопасное стекло/.test(c[1])))throw new Error('safety check');
 v.cfg.alu.depth=0;v.cfg.alu.glass='6t-16ar-6ti';
 // frame system, double door
 v.cfg.alu.sys='alt_w72';v.cfg.alu.cells['1,0']={t:'door2',hg:'L',open:'in'};A=aluModel(v);console.log('W72 dIn',A.dIn-A.dOut,'door leaves',A.cells.filter(k=>k.door).length);build3(v);v.cfg.alu.sys='alt_f50';
 // spec
 const rows=[];const put=(s,k,o,f)=>{const r={q:0,ids:[]};f(r);rows.push(s+' · '+o.name+' = '+r.q+' '+o.u)};aluSpec(v,put,'Окна','Комплектация');console.log(' spec:\n  '+rows.join('\n  '));
 for(const re of [/Стойка/,/Ригель/,/Прижимной/,/Стеклопакет/,/Петля дверная/,/Доводчик/,/ПСУЛ/,/Кронштейн/])if(!rows.some(r=>re.test(r)))throw new Error('spec '+re);
 // plan drawing
 drawOpening(win,'#000');drawOpening(v,'#000');
 const xs=xSpec();console.log('xSpec groups',xs.map(([t,r])=>t+':'+r.length).join(', '));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
