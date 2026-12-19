// Составная стена «основа + нарост на каркасе» (ws2, п.1 и п.4): тип — обычный тип конструктора (kind 'custom'), читается
// buildupOf, собирается buildupSide / setBuildup; название — по правилу владельца с общей толщины («Стена 400 — газобетон 200,
// нарост ГКЛ 200»); пресет владельца CTPL.gb200bu200; зазор до основы и кронштейн следуют из общей толщины нароста.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 // пресет владельца: газобетон 200 + нарост ГКЛ 200 = 400
 const P_=CTPL.gb200bu200;ok(P_&&P_.layers.length===4,'preset');
 const t={id:'wt_ws2a',kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(P_.layers))};S.wtypes.push(t);
 const ct=computeType(t);
 ok(ct.total===400,'total 400: '+ct.total);
 ok(ct.info.comp===true,'info.comp');
 ok(ct.info.lin===false,'a composite wall is not a lining: the side Б is its own masonry');
 syncTypeNames();
 ok(t.name==='Стена 400 — газобетон 200, нарост ГКЛ 200','name by the rule of the owner: '+t.name);
 const bu=buildupOf(t);
 ok(bu&&bu.a&&!bu.b&&bu.i0===3&&bu.i1===3,'buildupOf '+JSON.stringify(bu));
 ok(bu.a.th===200&&bu.a.n===1&&bu.a.p==='ps50'&&bu.a.gap===137.5&&bu.a.simple&&bu.a.word==='ГКЛ','side А '+JSON.stringify(bu.a));
 // ws4 (правило владельца): зазор больше 120 мм — каркас к основе не крепится, работает как перегородка
 ok(bu.a.brk==='none'&&bu.a.free===true,'the preset is not fixed to the base '+bu.a.brk+' '+bu.a.free);
 // крепление по зазору: до 120 — прямой подвес; без зазора и больше 120 — нет (директор и удлинённый в наросте не ставятся)
 ok(buildupBrk(0)==='none'&&buildupBrk(100)==='direct'&&buildupBrk(120)==='direct'&&buildupBrk(137.5)==='none'&&buildupBrk(300)==='none','buildupBrk');
 // общая толщина нароста → зазор: 2 листа 12,5 + ПС 75 при 150 → зазор 50
 const L2=buildupSide({th:150,n:2,b:'gklv125',p:'ps75',step:400,ins:'mw37'});
 ok(L2.length===4&&L2[0].k==='board'&&L2[1].k==='board'&&L2[2].k==='frame'&&L2[3].k==='air'&&L2[3].th===50,'buildupSide '+JSON.stringify(L2));
 ok(L2[2].step===400&&L2[2].ins==='mw37'&&L2[2].brk==='direct','frame of the side '+JSON.stringify(L2[2]));
 // нарост тоньше листов и профиля — без зазора (выходит толще заданного)
 ok(buildupSide({th:30,n:1,p:'ps50'}).length===2,'no gap');
 // нарост с двух сторон: сторона Б зеркальна (зазор, каркас, листы)
 ok(setBuildup(t,'b',{th:100,n:1,b:'gkl125',p:'ps50',step:600,ins:'none'}),'setBuildup b');
 ok(t.layers.map(l=>l.k).join()==='board,frame,air,mat,air,frame,board','two sides '+t.layers.map(l=>l.k).join());
 ok(computeType(t).total===500,'total 500 '+computeType(t).total);
 syncTypeNames();
 ok(t.name==='Стена 500 — газобетон 200, нарост ГКЛ 200/100','two-sided name: '+t.name);
 const b2=buildupOf(t);ok(b2.b&&b2.b.th===100&&b2.b.gap===37.5&&b2.b.simple,'side Б '+JSON.stringify(b2.b));
 // разные листы сторон — стороны названы
 setBuildup(t,'b',{th:100,n:1,b:'gklv125',p:'ps50'});syncTypeNames();
 ok(t.name==='Стена 500 — газобетон 200, нарост ГКЛ 200 (А), нарост ГКЛВ 100 (Б)','names of the sides: '+t.name);
 // снять нарост стороны А: остаётся основа + нарост Б
 setBuildup(t,'a',null);syncTypeNames();
 ok(t.layers.map(l=>l.k).join()==='mat,air,frame,board'&&t.name==='Стена 300 — газобетон 200, нарост ГКЛВ 100','side А removed: '+t.name);
 // основа меняется на месте: кирпич 250
 const base=wallBaseOf(t);t.layers[base.i0].m='Кирпич керамический';t.layers[base.i0].th=250;tcache.delete(t.id);syncTypeNames();
 ok(t.name==='Стена 350 — кирпич 250, нарост ГКЛВ 100','base changed: '+t.name);
 // стена из слоёв (кладка со штукатуркой) → нарост на стороне А: штукатурка этой стороны уходит, другой — остаётся
 const tl={id:'wt_ws2l',kind:'layers',auto:true,name:'y',layers:[{m:'Штукатурка гипсовая',th:10},{m:'Газобетон D500',th:180},{m:'Штукатурка гипсовая',th:10}]};S.wtypes.push(tl);
 ok(wallBaseOf(tl).i0===1,'base of a layered type');ok(buildupOf(tl)===null,'a layered type is not composite');
 ok(setBuildup(tl,'a',{th:75,n:1,p:'ps50'}),'setBuildup on a layered type');
 ok(tl.kind==='custom'&&tl.layers.map(l=>l.k).join()==='board,frame,air,mat,mat','layers → custom '+JSON.stringify(tl.layers));
 syncTypeNames();
 ok(tl.name==='Стена 265 — газобетон 180, нарост ГКЛ 75, штукатурка 10 (Б)','name with plaster on Б: '+tl.name);
 // тип без кладки (перегородка) — не составной; система Кнауф — тоже
 ok(buildupOf({kind:'custom',layers:CTPL.part1.layers})===null&&wallBaseOf(S.wtypes.find(x=>x.id==='wt_c111'))===null,'not composite');
 ok(!setBuildup(S.wtypes.find(x=>x.id==='wt_c111'),'a',{th:100}),'no base — nothing changed');
 // старые типы: имена базового комплекта и перегородки конструктора прежние
 ok(S.wtypes.find(x=>x.id==='wt_gb').name==='Стена 200 — газобетон 180, штукатурка 10/10','wt_gb '+S.wtypes.find(x=>x.id==='wt_gb').name);
 ok(S.wtypes.find(x=>x.id==='wt_c111').name==='Перегородка 100 — С111, ПС 75, ГКЛ/ГКЛ','wt_c111');
 const tp={id:'wt_ws2p',kind:'custom',auto:true,layers:JSON.parse(JSON.stringify(CTPL.part1.layers))};S.wtypes.push(tp);syncTypeNames();
 ok(/^Перегородка 100 — /.test(tp.name),'a partition of the constructor keeps its name: '+tp.name);
 ok(computeType(tp).info.comp===false&&computeType(S.wtypes.find(x=>x.id==='wt_gb')).info.comp===undefined,'comp only for a composite');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
