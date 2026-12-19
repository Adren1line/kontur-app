// ws4, п.6: старые проекты. Демо-проекты (квартира, дом, вилла): наростов с зазором больше 120 мм нет — ни одного
// участка «как перегородка», подвесы прежние (эталоны спецификации не меняются). Проект, сохранённый до ws4, с типом
// «газобетон 200 + нарост 200» (в слое записан кронштейн-директор) и с клином 20…300 (удлинённый): файл не переписывается,
// каркас пересчитывается по новому правилу — кронштейнов нет, стены на месте, спецификация без директоров.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;
 for(const kind of ['flat','house','villa']){
  sample(kind);documentState.docVer++;
  const ws=S.ents.filter(e=>e.type==='wall');
  let fr=0,br=0;
  for(const w of ws){const G=gklWall(w);if(!G)continue;fr++;br+=G.brackets.length;
   ok(G.free.length===0,kind+': no part «as a partition» in the demo (wall '+w.id+')');
   ok(!G.studs.some(s=>s.zb),kind+': no border studs')}
  ok(!S.wtypes.some(t=>{const b=buildupOf(t);return b&&((b.a&&b.a.free)||(b.b&&b.b.free))}),kind+': no free build-up among the types');
  ok(!validate().some(i=>/как перегородка|без подвесов к основе не стоит/.test(i.msg)),kind+': no new remarks');
  console.log(kind,'walls',ws.length,'framed',fr,'brackets',br);
 }
 // старый проект: тип и стены так, как их писала версия до ws4
 S.ents.length=0;documentState.docVer++;
 const told={id:'wt_old_bu',kind:'custom',auto:true,name:'Стена 400 — газобетон 200, нарост ГКЛ 200',layers:[
  {k:'board',b:'gkl125'},{k:'frame',p:'ps50',step:600,ins:'none',fix:'free',brk:'director',bz:1000,bn:1},{k:'air',th:137.5,n:'Зазор до основы'},{k:'mat',m:'Газобетон D500',th:200}]};
 const tlev={id:'wt_old_lv',kind:'custom',auto:true,name:'Стена 300 — газобетон 200, нарост ГКЛ 100',layers:[
  {k:'board',b:'gkl125'},{k:'frame',p:'pp27',step:600,ins:'none',fix:'free',brk:'direct',bz:1000,bn:1},{k:'air',th:60.5,n:'Зазор до основы'},{k:'mat',m:'Газобетон D500',th:200}]};
 S.wtypes.push(told,tlev);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:told.id,layer:'Стены',loc:'fa',ro:200});
 addEnt({type:'door',host:w.id,t:2400,w:900,h:2100,layer:'Двери'});
 const w2=addEnt({type:'wall',a:P(0,4000),b:P(6000,4000),th:300,h:2700,z:0,wt:tlev.id,layer:'Стены',loc:'fa',ro:150,tp:{a:[20,300]}});
 const js0=JSON.stringify(S.wtypes.filter(t=>t.id==='wt_old_bu'||t.id==='wt_old_lv')),pos0=JSON.stringify([w.a,w.b,w.th,w.ro,w2.a,w2.b,w2.th,w2.ro,w2.tp]);
 xMigrate();syncWalls();documentState.docVer++;
 ok(JSON.stringify(S.wtypes.filter(t=>t.id==='wt_old_bu'||t.id==='wt_old_lv'))===js0,'the types of the file are not rewritten');
 ok(JSON.stringify([w.a,w.b,w.th,w.ro,w2.a,w2.b,w2.th,w2.ro,w2.tp])===pos0,'the walls stay in place');
 ok(told.name==='Стена 400 — газобетон 200, нарост ГКЛ 200'&&computeType(told).total===400,'the name and the thickness stay');
 const G=gklWall(w);
 ok(G.brackets.length===0&&G.brkInfo.length===0&&G.free.length===1&&G.free[0].whole,'the old «director» type: no brackets now');
 const G2=gklWall(w2);
 ok(G2.brackets.length>0&&G2.brackets.every(b=>b.kind==='direct'&&Math.abs(b.yb-b.ya)<=120.01)&&G2.free.length===1&&G2.free[0].sw.id==='ps50','the old wedge 20…300: direct hangers, then a stud frame');
 const R=specRowsPriced({thumbs:false});
 ok(!R.some(r=>/Кронштейн-директор|Кронштейн удлинённый/.test(r.name)),'no director / long brackets in the specification');
 ok(R.some(r=>/^Подвес прямой/.test(r.name)&&r.q===G2.brackets.length),'direct hangers of the wedge only');
 // кронштейны каталога остались для облицовок: строка директора у облицовки появляется, как раньше
 const lin={id:'wt_old_ln',kind:'custom',name:'x',layers:[{k:'board',b:'gkl125'},{k:'frame',p:'ps50',step:600,ins:'none',fix:'brackets',brk:'director',bz:1000,bn:1},{k:'air',th:150}]};S.wtypes.push(lin);
 addEnt({type:'wall',a:P(0,8000),b:P(3000,8000),th:computeType(lin).total,h:2700,z:0,wt:lin.id,layer:'Стены'});
 syncWalls();documentState.docVer++;
 ok(specRowsPriced({thumbs:false}).some(r=>/^Кронштейн-директор/.test(r.name)),'a lining of an old project keeps its director brackets');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
