setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 const cnt=c=>c.ents.reduce((m,e)=>(m[e.t]=(m[e.t]||0)+1,m),{});
 // 1. plan of the current level, recorded from the renderer
 const plan=planCad({scale:50});console.log('plan',plan.ents.length,JSON.stringify(cnt(plan)));
 if(plan.ents.length<200)throw new Error('plan too small');
 const used=new Set(plan.ents.map(e=>e.layer));console.log('layers used',[...used].slice(0,12).join(' | '));
 if(!used.has('Стены'))throw new Error('walls layer');
 if(!plan.ents.some(e=>e.t==='text'&&/\S/.test(e.s)))throw new Error('texts');
 const E=plan.ext;console.log('ext',Math.round(E.x0),Math.round(E.y0),Math.round(E.x1),Math.round(E.y1));
 if(!(E.x1-E.x0>3000&&E.x1-E.x0<60000))throw new Error('extents');
 // 2. DWG: written and read back by the R2000 reader without a single issue, same entities
 const B=writeDWG(plan);const D=dwgRead(B);console.log('dwg bytes',B.length,'objects',D.objs.size,'issues',D.issues.length,D.issues.slice(0,3));
 if(D.issues.length)throw new Error('dwg issues');
 const back=dwgToCad(D);console.log('dwg back',back.ents.length);if(back.ents.length!==plan.ents.length)throw new Error('dwg roundtrip '+back.ents.length+' vs '+plan.ents.length);
 const tp=plan.ents.filter(e=>e.t==='text'),tb=back.ents.filter(e=>e.t==='text');if(tp.some((e,i)=>Math.abs(e.h-tb[i].h)>1e-6||Math.abs((e.rot||0)-(tb[i].rot||0))>1e-6))throw new Error('dwg text height / rotation');
 const t0=plan.ents.find(e=>e.t==='text'&&/[а-яА-Я]/.test(e.s));const t1=back.ents.find(e=>e.t==='text'&&e.s===t0.s.replace(/Ø/g,'Ø'));if(!t1)throw new Error('cyrillic text '+t0.s);
 // 3. DXF: written and read back
 const X=writeDXF(plan);const src=readDXF(X);const back2=xeToCad(src);console.log('dxf chars',X.length,'back',back2.ents.length,'layers',src.layers.size);
 if(Math.abs(back2.ents.length-plan.ents.length)>0)throw new Error('dxf roundtrip '+back2.ents.length);
 const tx=back2.ents.filter(e=>e.t==='text');if(tp.some((e,i)=>Math.abs(e.h-tx[i].h)>1e-4||tx[i].s!==e.s.replace(/Ø/g,'Ø')))throw new Error('dxf text');
 if(!X.includes('AC1015')||!X.includes('\\U+0421'))throw new Error('dxf header / unicode');
 // 4. import onto the plan: drafting entities on prefixed layers
 const n0=S.ents.length;const r=cadToPlan(back2,{prefix:'DWG · ',move:'keep'});console.log('imported',r.n,'layers',r.layers);
 if(r.n<plan.ents.length*0.9||S.ents.length-n0!==r.n)throw new Error('import count');
 if(!S.layers.some(l=>l.name==='DWG · Стены'))throw new Error('import layers');
 undo();if(S.ents.length!==n0)throw new Error('undo import');
 // 5. walls from two parallel lines 200 apart
 const W=wallsFromLines([{type:'line',a:P(0,0),b:P(4000,0)},{type:'line',a:P(0,200),b:P(4000,200)},{type:'line',a:P(0,2000),b:P(10,5000)}]);
 console.log('walls',JSON.stringify(W));if(W.length!==1||W[0].t!==200||Math.abs(W[0].a.y-100)>1e-6)throw new Error('walls from lines');
 // 6. furniture: drawings and CNC drilling
 const e=S.ents.find(x=>x.type==='kitchen')||S.ents.find(x=>x.type==='casework')||S.ents.find(x=>x.type==='cab');
 if(e){const kind=e.type;const fc=furnCad(kind,e.id);console.log('furniture',kind,fc.ents.length,[...fc.layers.keys()].slice(0,8).join(' | '));
  if(fc.ents.length<300)throw new Error('furniture drawing');
  const M=furnModel(kind,e.id);const cc=cncCad(M);const holes=M.P.reduce((s,p)=>s+((p.ex&&p.ex.holes)||[]).length,0);
  const marks=cc.ents.filter(x=>/^DRILL_/.test(x.layer)).length;console.log('cnc holes',holes,'marks',marks,'layers',[...cc.layers.keys()].filter(k=>/^DRILL/.test(k)).slice(0,6).join(' '));
  if(!holes||marks!==holes)throw new Error('cnc holes');
  const D2=dwgRead(writeDWG(cc));if(D2.issues.length)throw new Error('cnc dwg');
  // 1:1 drawings: every board of the cutting map is a real 2800×2070 (or its own size) rectangle, parts are in mm
  const r1=furnCad11(kind,e.id);const SW=Object.values(M.cut)[0].SW,SH=Object.values(M.cut)[0].SH;
  const boards=r1.ents.filter(x=>x.layer==='Листы'&&x.t==='pline');const bb=boards.map(x=>{const xs=x.pts.map(q=>q[0]),ys=x.pts.map(q=>q[1]);return[Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)]});
  const nSheets=Object.values(M.cut).reduce((s,c)=>s+c.sheets.length,0);console.log('1:1',r1.ents.length,'boards',boards.length,'of',nSheets,JSON.stringify(bb[0]),'sheet',SW,SH);
  if(boards.length!==nSheets||Math.abs(bb[0][0]-SW)>1e-6||Math.abs(bb[0][1]-SH)>1e-6)throw new Error('1:1 boards');
  const p0=M.P[0];const pr=r1.ents.filter(x=>x.layer==='Детали'&&x.t==='pline').map(x=>{const xs=x.pts.map(q=>q[0]),ys=x.pts.map(q=>q[1]);return[Math.round(Math.max(...xs)-Math.min(...xs)),Math.round(Math.max(...ys)-Math.min(...ys))]});
  if(!pr.some(q=>q[0]===Math.round(p0.L)&&q[1]===Math.round(p0.W)))throw new Error('1:1 part '+p0.L+'x'+p0.W);
  const h1=r1.ents.filter(x=>/^Присадка/.test(x.layer)).length;console.log('1:1 holes',h1,'of',holes);if(h1!==holes)throw new Error('1:1 holes');
  if(dwgRead(writeDWG(r1)).issues.length)throw new Error('1:1 dwg');
  const z=zipStore([['a.dxf',new TextEncoder().encode('x')],['б.dwg',new Uint8Array([1,2,3])]]);console.log('zip',z.size);
 }
 // 7. SVG parser and arcs
 const sv=cadNew();svgToCad(sv,'<svg viewBox="0 0 100 50"><path d="M10 10 A 5 5 0 0 1 20 10 Z" stroke="#000" fill="none"/><text x="5" y="40" font-size="3">Тест &amp; Ø</text><circle cx="50" cy="25" r="4" stroke="#d0451b" fill="none" stroke-dasharray="1 1"/></svg>');
 console.log('svg',JSON.stringify(cnt(sv)),sv.ents.find(x=>x.t==='text').s);if(!sv.ents.some(x=>x.t==='circle')||sv.ents.find(x=>x.t==='text').s!=='Тест & Ø')throw new Error('svg');
 if(!sv.ents.find(x=>x.t==='circle').lt)throw new Error('dash');
 // 8. 3D faces
 const m3=model3dCad();console.log('3d faces',m3.ents.length);if(m3.ents.length<500)throw new Error('3d');
 const D3=dwgRead(writeDWG(m3));if(D3.issues.length)throw new Error('3d dwg');
 // 9. sheets
 const shs=sheetsCad();console.log('sheets',proj().sheets.length,shs.ents.length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
