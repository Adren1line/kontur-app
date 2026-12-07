setTimeout(()=>{try{meshGroup=(m)=>m;const OX=700000;S.ceil=2700;
 // a niche 2400 mm wide: back wall and two side walls
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 W(P(OX-100,-100),P(OX+2500,-100));W(P(OX-100,-200),P(OX-100,1500));W(P(OX+2500,-200),P(OX+2500,1500));syncWalls();documentState.docVer++;
 const N=cwNiche(P(OX+1200,800));console.log('niche',N&&Math.round(dist(N.a,N.b)),N&&JSON.stringify(N.n));
 if(!N||Math.abs(dist(N.a,N.b)-2400)>2)throw new Error('niche width');
 // hinged wardrobe along the back wall
 const e=cwCreate([N],'wardrobe');let G=cwGeom(e);
 console.log('run walls',G.runs[0].wa,G.runs[0].wb,'secs',G.secs.map(s=>Math.round(s.w)).join('+'),'zt',G.zt,'Dc',G.Dc,'fronts',G.fronts.length);
 if(!G.runs[0].wa||!G.runs[0].wb)throw new Error('walls at the ends');
 if(G.zt!==2400||e.cfg.topFill!=='none')throw new Error('set height, nothing over the product by default: '+G.zt+' '+e.cfg.topFill);e.cfg.H=0;G=cwGeom(e);console.log('lift gap',e.cfg.gTop);if(G.zt!==2700-e.cfg.gTop||e.cfg.gTop<70)throw new Error('ceiling gap');e.cfg.H=2400;G=cwGeom(e);if(cwChecks(e).some(c=>/диагональ/.test(c[1])))throw new Error('template must be liftable');
 const sumW=G.secs.reduce((a,s)=>a+s.w,0);if(Math.abs(sumW-(2400-5-5-50-50))>0.5)throw new Error('widths '+sumW);
 // fronts: gaps 3 mm between, 1.5 at the carcass edge; first leaf starts at x0+1.5
 const doors=G.fronts.filter(f=>f.kind==='door'&&!f.ant).sort((a,b)=>a.x0-b.x0);
 for(let i=1;i<doors.length;i++)if(Math.abs(doors[i].x0-doors[i-1].x1-3)>0.01)throw new Error('front gap '+(doors[i].x0-doors[i-1].x1));
 if(Math.abs(doors[0].x0-(G.runs[0].x0+1.5))>0.01)throw new Error('edge gap');
 const U=cwUnits(e,G);const hw=cwHardware(e,G,U);console.log('units',U.length,'parts',U.reduce((a,u)=>a+u.parts.length,0),'mass',cwMass(e,U),'kg');
 console.log(' hw: '+hw.map(h=>h.n+' ×'+h.q).join('\n     '));
 if(!hw.some(h=>/CLIP top/.test(h.n)))throw new Error('hinges');if(!hw.some(h=>/Штанга/.test(h.n)))throw new Error('rods');
 // inner drawers behind hinged doors: spacers for the hinges
 const sd=G.secs.find(s=>s.zones.some(z=>z.k==='drawers'));console.log('spacers',JSON.stringify(sd.sp));if(!(sd.sp.L||sd.sp.R))throw new Error('no spacers');
 if(!U.flatMap(u=>u.parts).some(p=>/Проставка под петли/.test(p.name)))throw new Error('spacer parts');
 e.cfg.hingeAng=155;G=cwGeom(e);if(G.secs.find(s=>s.zones.some(z=>z.k==='drawers')).sp.L)throw new Error('155° needs no spacers');e.cfg.hingeAng=110;
 // the filler next to the wall is too narrow for the door to open: check
 e.cfg.fillL=5;e.cfg.gL=3;let ck=cwChecks(e);console.log('narrow filler:',ck.filter(c=>/добор/.test(c[1])).map(c=>c[1]).join(' | '));
 if(!ck.some(c=>c[0]==='bad'&&/не откроется/.test(c[1])))throw new Error('wall opening check');e.cfg.fillL=50;e.cfg.gL=5;
 // carcass lifted after assembly: diagonal > ceiling
 // (fk4: the templates stand on legs, the sides do not go to the floor — the diagonal of the plinth box is checked with the box)
const g0=e.cfg.gTop,b0=e.cfg.base;e.cfg.base='plinth';e.cfg.H=0;e.cfg.gTop=5;ck=cwChecks(e);if(!ck.some(c=>/диагональ/.test(c[1])))throw new Error('diagonal check');e.cfg.gTop=g0;e.cfg.base=b0;e.cfg.H=2400;
 // fronts to the floor with 10 mm gap
 e.cfg.frontFloor=true;G=cwGeom(e);if(Math.abs(G.fronts.filter(f=>f.kind==='door')[0].z0-10)>0.01)throw new Error('floor gap');e.cfg.frontFloor=false;
 // antresol with lift-up fronts, external drawers in a section
 console.log('auto antresol',e.cfg.topFill,e.cfg.antH,'checks',JSON.stringify(cwChecks(e)));if(cwChecks(e).some(c=>c[0]!=='info'))throw new Error('template must be clean');e.cfg.topFill='ant';e.cfg.antOpen='lift';e.secs[0].xdr=2;G=cwGeom(e);
 const fl=G.fronts.filter(f=>f.kind==='flap'),xd=G.fronts.filter(f=>f.kind==='drawer');console.log('antresol flaps',fl.length,'ext drawers',xd.length,xd.map(f=>Math.round(f.z1-f.z0)).join('/'));
 if(fl.length!==G.secs.length||xd.length!==2)throw new Error('antresol / drawers');
 if(!cwHardware(e).some(h=>/AVENTOS/.test(h.n)))throw new Error('lift hardware');
 // all front types and handles build in 3D
 for(const ft of Object.keys(CW_FT))for(const hd of ['bar','long','knob','edge','gola','milled','push']){e.cfg.ft=ft;e.cfg.handle=hd;const M=cwMeshes(e);if(!M.length)throw new Error('3D '+ft)}
 e.cfg.ft='mill';e.cfg.handle='long';e.cfg.showOpen=true;const MO=cwMeshes(e);console.log('3D open: meshes',MO.length,'tags',[...new Set(MO.map(m=>m.tag))].slice(0,14).join(' | '));e.cfg.showOpen=false;
 // sliding wardrobe: doors overlap by the profile, sections under the door joints
 cwApply(e,'coupe');G=cwGeom(e);const R=G.runs[0];console.log('coupe doors',R.coupe.n,'×',Math.round(R.coupe.dw),'H',Math.round(R.coupe.H),'secs',G.secs.map(s=>Math.round(s.w)).join('+'));
 if(Math.abs(R.coupe.n*R.coupe.dw-(R.coupe.n-1)*R.coupe.ov-(R.xs1-R.xs0))>0.01)throw new Error('coupe widths');
 ck=cwChecks(e);console.log('coupe checks:',ck.map(c=>c[0]+': '+c[1]).join('\n  '));if(ck.some(c=>c[0]==='bad'))throw new Error('coupe bad');
 // a drawer section moved over a joint: spacers / error
 e.secs[0].w=600;ck=cwChecks(e);console.log('misaligned:',ck.filter(c=>/стык/.test(c[1])).map(c=>c[1]).join(' | '));if(!ck.some(c=>/стык/.test(c[1])))throw new Error('joint check');
 const hc=cwHardware(e);if(!hc.some(h=>/роликов/.test(h.n)))throw new Error('coupe hardware');
 // drawings: model, sheets, cutting
 cwApply(e,'wardrobe');const FM=furnModel('casework',e.id);console.log('drawings',FM.title,'pos',FM.P.length,'cut',JSON.stringify(Object.fromEntries(Object.entries(FM.cut).map(([k,C])=>[k,C.sheets.length]))));
 const SH=furnSheets(FM,null);console.log(' sheets:',SH.map(s=>s.n).join(' | '));const html=`<!doctype html><html><body style="margin:0;background:#888">${SH.map(s=>s.svg()).join('')}</body></html>`;require('fs').writeFileSync('fd_casework.html',html);
 if(!SH.some(s=>/Наполнение/.test(s.n)))throw new Error('inside sheet');
 // spec rows
 const sp=[];XT.casework.spec(e,(s,k,o,f)=>{const r={q:0,ids:[]};f(r);sp.push(s+': '+o.name+' = '+r.q+' '+o.u)});console.log(' spec:\n  '+sp.slice(0,6).join('\n  '));
 // L-shaped walk-in: the second run starts after the depth of the first, corner filler
 const e2=cwCreate([{a:P(OX+100000,0),b:P(OX+102000,0)},{a:P(OX+102000,0),b:P(OX+102000,1800)}],'walkin');const G2=cwGeom(e2);console.log('L-shape run2 start',G2.runs[1].start,'corner',G2.runs[1].corner,'secs',G2.secs.length);
 if(G2.runs[1].start!==e2.cfg.gB+e2.cfg.D+2)throw new Error('corner start');
 // plan drawing and 3D via XT
 XT.casework.draw(e,'#000',{},false,'#000');const g3=XT.casework.build3(e);if(!g3.length)throw new Error('build3');
 if(XT.casework.dist(e,P(OX+1200,300))!==0)throw new Error('dist');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
