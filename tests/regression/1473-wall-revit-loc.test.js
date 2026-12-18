// Стены как в Revit (ws1), п.3 и п.5: шесть линий привязки (геометрия граней слоистой стены) и пересчёт от
// привязки при смене состава / типа: по оси — ось на месте; по чистовой грани — эта грань; по оси / грани несущего
// слоя — несущий слой на месте, меняются только наружные слои (±0,1 мм). Стык угла и проём идут следом.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 ok(Object.keys(WLOC).join()==='c,core,fa,fb,ka,kb','six locations '+Object.keys(WLOC));
 ok(WLOC.fa==='Чистовая поверхность: наружная'&&WLOC.kb==='Поверхность несущего слоя: внутренняя'&&WLOC.c==='Осевая линия стены','Revit names');
 // слоистая стена: А (наружная) — минвата 100, несущий — газобетон 300, Б — штукатурка 20; всего 420
 const mkT=()=>{const t={id:'wt_t'+Math.random().toString(36).slice(2,6),name:'t',kind:'layers',auto:true,layers:[{m:'Минеральная вата',th:100},{m:'Газобетон D500',th:300},{m:'Штукатурка гипсовая',th:20}]};S.wtypes.push(t);return t};
 // ожидаемые плоскости от оси (по нормали стены, + к стороне А): fa 210, ka 110, core -40, kb -190, fb -210, c 0
 const EXP={c:0,core:-40,fa:210,fb:-210,ka:110,kb:-190};
 const plane=(w,y)=>{const n=wallInfo(w).n;return w.a.x*n.x+w.a.y*n.y+y};   // мировое положение плоскости y по нормали
 for(const loc of Object.keys(WLOC)){
  const t=mkT();
  ok(Math.abs(locOffT(t,loc)-EXP[loc])<0.01,`locOffT ${loc} ${locOffT(t,loc)} != ${EXP[loc]}`);
  setCurWt(t.id,true);mkWall.loc=loc;mkWall.flip=false;mkWall.off=0;mkWall.chain=true;
  const c=mkWall();c.onPoint(P(0,0));c.onPoint(P(5000,0));c.onEnter();
  const w=S.ents.filter(e=>e.type==='wall').pop();
  ok(w.loc===loc,'loc stored '+w.loc);
  // линия курсора (y = 0) — это и есть линия привязки
  ok(Math.abs(plane(w,EXP[loc]))<0.1,`${loc}: plane on the cursor line ${plane(w,EXP[loc])}`);
  // грани: А = +th/2 (наружная), Б = −th/2
  ok(Math.abs(plane(w,210)-plane(w,EXP.fa))<1e-6&&w.th===420,'faces');
  // смена состава: несущий 300 → 200, утеплитель 100 → 150, штукатурка 20 → 40
  const before={fa:plane(w,210),ka:plane(w,110),kb:plane(w,-190),fb:plane(w,-210),c:plane(w,0),core:plane(w,-40)};
  t.layers[0].th=150;t.layers[1].th=200;t.layers[2].th=40;tcache.delete(t.id);syncWalls();
  ok(w.th===390,'new thickness '+w.th);
  // новые плоскости (всего 390): fa 195, ka 45, kb -155, fb -195, core -55
  const now={fa:plane(w,195),ka:plane(w,45),kb:plane(w,-155),fb:plane(w,-195),c:plane(w,0),core:plane(w,-55)};
  ok(Math.abs(now[loc]-before[loc])<0.1,`${loc}: the location line moved ${before[loc]} → ${now[loc]}`);
  if(loc==='ka')ok(Math.abs(now.fa-before.fa-50)<0.1&&Math.abs(now.kb-before.kb-100)<0.1,'ka: only the outer layers and the core B face move');
  if(loc==='kb')ok(Math.abs(now.fb-before.fb+20)<0.1,'kb: the plaster grows inward');
  console.log(loc,'ok',JSON.stringify(before),JSON.stringify(now));
 }
 // смена типа в свойствах: линия по чистовой наружной грани остаётся
 S.ents.length=0;documentState.docVer++;
 setCurWt('wt_gb',true);mkWall.loc='fa';
 let c=mkWall();c.onPoint(P(0,0));c.onPoint(P(4000,0));c.onPoint(P(4000,-3000));c.onEnter();
 const [w1,w2]=S.ents.filter(e=>e.type==='wall');
 const fa0=plane(w1,w1.th/2);
 const d=addEnt({type:'door',host:w1.id,t:2000,w:900,h:2100,layer:'Двери'});
 fieldSet(w1,'wt','wt_brick');syncWalls();
 ok(w1.th===290,'type changed '+w1.th);
 ok(Math.abs(plane(w1,w1.th/2)-fa0)<0.1,'type change keeps the location line '+fa0+' / '+plane(w1,w1.th/2));
 ok(dist(w1.b,w2.a)<0.1,'corner joint follows '+JSON.stringify([w1.b,w2.a]));
 ok(d.host===w1.id&&Math.abs(d.t-2000)<0.1,'door stays on the wall');
 // смена привязки у готовой стены её не двигает (Revit)
 const a0=JSON.stringify([w1.a,w1.b]);fieldSet(w1,'loc','kb');syncWalls();ok(JSON.stringify([w1.a,w1.b])===a0,'loc change does not move');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
