// ws2: старые проекты без изменений. Демо-проекты (квартира, дом, вилла): ни один тип не составной, у каркасных стен нет
// откосов нароста и обхода проходов, повторная миграция не двигает ни одной стены и не меняет толщин; двери стоят на всю
// толщину стены. Облицовка Кнауф (чужая основа) остаётся облицовкой без отделки стороны Б. Тип конструктора с кладкой и
// каркасом из старого проекта (шаблон «Облицовка на ПП 60/27 по газобетону») становится составным: толщина и слои те же,
// название — по правилу владельца, у стороны Б (своя кладка) появляется отделка.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;
 for(const kind of ['flat','house','villa']){
  sample(kind);documentState.docVer++;
  const ws=S.ents.filter(e=>e.type==='wall');
  ok(ws.length>3,kind+': walls '+ws.length);
  ok(!S.wtypes.some(t=>computeType(t).info.comp),kind+': no composite types');
  let fr=0;
  for(const w of ws){const G=gklWall(w);if(!G)continue;fr++;ok(!G.bu&&!G.rev&&G.passes.length===0,kind+': a framed wall without a build-up');
   ok(G.tracks.every(t=>t.kind!=='trim'),kind+': no trimmers')}
  const snap=()=>JSON.stringify(ws.map(w=>[w.id,Math.round(w.a.x*100),Math.round(w.a.y*100),Math.round(w.b.x*100),Math.round(w.b.y*100),w.th,w.ro,w.wt]));
  const names=()=>JSON.stringify(S.wtypes.map(t=>t.name));
  const s0=snap(),n0=names();
  xMigrate();documentState.docVer++;
  ok(snap()===s0,kind+': the walls do not move');ok(names()===n0,kind+': the names of the types stay');
  for(const d of S.ents.filter(e=>e.type==='door')){const M=doorModel(d);if(M)ok(M.T===M.I.w.th&&M.seat.a===0&&M.seat.b===0,kind+': a door over the whole thickness')}
  console.log(kind,'walls',ws.length,'framed',fr);
 }
 // облицовка Кнауф на чужой основе: по-прежнему облицовка
 const c623=computeType(S.wtypes.find(t=>t.id==='wt_c623'));
 ok(c623.info.lin===true&&!c623.info.comp,'a Knauf lining stays a lining');
 // нарост без своей кладки (шаблон конструктора «Нарост к наружной стене»): не составной, несущий слой — каркас, как раньше
 const tb={id:'wt_old_bo',kind:'custom',name:'n',layers:JSON.parse(JSON.stringify(CTPL.buildout.layers))};S.wtypes.push(tb);
 ok(computeType(tb).info.comp===false&&computeType(tb).info.lin===false&&buildupOf(tb)===null,'a build-up without its own base is not composite');
 ok(Math.abs(locOffT(tb,'ka')-locOffT(tb,'ka',undefined,true))<1e-9,'its core is unchanged');
 // тип старого проекта с кладкой и каркасом: слои и толщина те же
 S.ents.length=0;documentState.docVer++;
 const tl={id:'wt_old_lin',kind:'custom',name:'Облицовка на ПП 60/27 по газобетону',layers:JSON.parse(JSON.stringify(CTPL.linPP.layers))};S.wtypes.push(tl);
 const ct=computeType(tl);
 ok(ct.total===269.5&&ct.layers.length===5,'the same layers and thickness '+ct.total);
 ok(ct.info.comp===true&&ct.info.lin===false,'masonry + frame is a composite wall now');
 // своё название (auto не задано) не трогается; автоназвание — по правилу владельца
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:269.5,h:2700,z:0,wt:tl.id,layer:'Стены',fa:defFin(),fb:{k:'none',ral:'',col:'#d3d0c9'}});
 const a0=JSON.stringify([w.a,w.b]);
 xMigrate();documentState.docVer++;
 ok(tl.name==='Облицовка на ПП 60/27 по газобетону','the own name of an old type stays: '+tl.name);
 ok(JSON.stringify([w.a,w.b])===a0&&w.th===269.5,'the wall of the old project stays in place');
 ok(w.fb.k==='none','the finish of the side Б of the old wall is not invented');
 tl.auto=true;syncTypeNames();
 ok(tl.name==='Стена 269,5 — газобетон 200, нарост ГКЛ 59,5, штукатурка 10 (Б)','auto name of an old lining type: '+tl.name);
 // каркас такой стены: подвесы идут к грани своей кладки (раньше — сквозь кладку к дальней грани стены)
 const G=gklWall(w);
 ok(G&&G.bu&&G.brkInfo.length===1&&Math.abs(G.brkInfo[0].gap-20)<1e-6,'brackets to the face of the base: gap '+(G.brkInfo[0]&&G.brkInfo[0].gap));
 ok(!validate().some(i=>/Зазор от каркаса до основания/.test(i.msg)),'no false warning about the gap');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
