setTimeout(()=>{try{
 const OX=9400000;
 const w=addEnt({type:'wall',a:P(OX,0),b:P(OX+5000,0),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:ensureLayer('Стены')});
 const win=addEnt({type:'window',host:w.id,t:2500,w:1500,h:1500,sill:850,cfg:defWinCfg(1500),layer:ensureLayer('Окна')});
 documentState.docVer++;
 // curtain over the window: overhang 200 on each side, the room on the left
 const c=curtainAtWindow(P(OX+2500,400),'niche');console.log('curtain',Math.round(dist(c.a,c.b)),'win',c.win===win.id,'y',c.a.y);
 if(Math.round(dist(c.a,c.b))!==1900||c.win!==win.id||Math.abs(c.a.y-100)>0.5)throw new Error('curtain span');
 const ce=addEnt({...c,layer:ensureLayer('Отделка')});
 const rows={};const put=(s,k,o,f)=>{rows[k]=rows[k]||{...o,q:0,ids:[]};f(rows[k])};
 for(const k of Object.keys(CRK)){ce.kind=k;XT.curtain.onSet(ce,'kind',k);const g=XT.curtain.build3(ce);if(!g)throw new Error('3d '+k)}
 ce.kind='wall_rod';XT.curtain.onSet(ce,'kind','wall_rod');console.log('rod z',ce.z,'fix',crFix(ce));if(ce.z!==2700-150||crFix(ce)!==3)throw new Error('rod');
 ce.kind='ceil_pl';XT.curtain.spec(ce,put);console.log('curtain spec',Object.values(rows).map(r=>r.name.slice(0,40)+'='+r.q).join(' | '));
 if(!Object.values(rows).some(r=>/Ткань/.test(r.name)))throw new Error('fabric');
 const B=crBars(CRK.ceil_pl,5300);console.log('bars 5.3 m',B.txt);if(B.joints!==1)throw new Error('bars');
 // moldings: «frames, rail, frames» over the wall, frames over the window are skipped
 const m=moldingAt(P(OX+1000,300),'two');const me=addEnt({...m,layer:ensureLayer('Отделка')});const L=mlLayout(me);
 const fr=L.filter(x=>x.frame),ra=L.filter(x=>x.rail);console.log('molding frames',fr.length,'rails',ra.length,'len',Math.round(L.reduce((a,x)=>a+x.len,0)));
 if(!fr.length||!ra.length)throw new Error('layout');
 const n0=Math.round((5000-0)/800);if(fr.length>=2*n0)throw new Error('window not skipped');
 for(const k of Object.keys(ML_CORNER)){me.corner=k;const p=mlFramePath(0,0,600,900,k,80);if(Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1])>0.01)throw new Error('closed '+k);if(!XT.molding.build3(me))throw new Error('3d molding '+k)}
 const mr={};XT.molding.spec(me,(s,k,o,f)=>{mr[k]=mr[k]||{...o,q:0,ids:[]};f(mr[k])});console.log('molding spec',Object.values(mr).map(r=>r.name.slice(0,30)+'='+r.q).join(' | '));
 // appliances: sizes, lines, 3D, spec
 console.log('boiler 80 l',JSON.stringify(boilerSize(80,'round')),'flat 50',JSON.stringify(boilerSize(50,'flat')));
 const L8=wheaterLine(8000,1),L18=wheaterLine(18000,3);console.log('wheater 8 kW',L8.cable,L8.brk,'A; 18 kW',L18.cable,L18.brk,'A');
 if(L8.brk!==40||L18.brk!==32)throw new Error('lines');
 for(const kind of ['washer','boiler','wheater','towel']){const K=FIXK[kind];const e={type:'fix',kind,p:P(OX+500,300),rot:0,z:0,cfg:K.cfg()};
  const variants=kind==='washer'?['front','column','top']:kind==='boiler'?['round','horiz','flat']:kind==='wheater'?['tap','one','three']:['ladder','m','u','shelf'];
  for(const v of variants){if(kind==='towel')e.cfg.shape=v;else{e.cfg.type=v;K.onSet&&K.onSet(e,'cfg.type',v)}if(!XT.fix.build3(e))throw new Error('3d '+kind+v);portsOf(e);K.spec(e);K.info&&K.info(e)}}
 for(const t of ['boiler','wheater','washer','towel','curtain','molding'])if(!CMDS[t]&&!TT[t])throw new Error('tool '+t);
 if(!WS.find(x=>x.id==='plumb').tools.includes('wheater')||!WS.find(x=>x.id==='plumb').tools.includes('towel'))throw new Error('sections');
 {const seen={};for(const w of WS)for(const t of w.tools){if(t==='|')continue;if(seen[t])throw new Error('tool '+t+' in '+seen[t]+' and '+w.id);seen[t]=w.id;}}
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
