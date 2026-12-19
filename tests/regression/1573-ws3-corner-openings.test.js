// ws3, п.1 и п.4: (а) проём и дверь в клиновидной стене видят стену «по месту» — глубина откоса равна толщине стены у
// проёма, середина — между фактическими гранями; проход трассы сквозь клин — канал на фактическую толщину; отделка
// ложится на наклонную грань; (б) угол двух составных стен: листы одной стены идут до грани угла, листы другой
// упираются в них, у каждой стены в углу — угловая стойка; (в) нарост на дуговой стене запрещён с понятным сообщением.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 // (а) клин 0…+80 по грани А на месте
 const tl=S.wtypes.find(x=>x.kind==='layers'&&wallBaseOf(x)),th=computeType(tl).total,h=th/2;
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th,h:2700,z:0,wt:tl.id,layer:'Стены',loc:'fa'});
 const d=addEnt({type:'door',host:w.id,t:3000,w:900,h:2100,layer:'Двери'});
 const o=addEnt({type:'opening',host:w.id,t:1000,w:800,h:2100,layer:'Проёмы'});
 syncWalls();setTaper(w,'c',1,80);documentState.docVer++;
 const I=opInfo(d),Io=opInfo(o);
 ok(near(I.w.th,th+60)&&near(Io.w.th,th+20),'the wall at the opening '+I.w.th+' '+Io.w.th);
 ok(near(I.h,(th+60)/2)&&near(I.c.y,-30)&&near(Io.c.y,-10),'the middle between the real faces '+JSON.stringify([I.c,Io.c]));
 // контур проёма — трапеция по фактическим граням у обоих откосов (план стирает линию грани на всю ширину проёма)
 ok(near(I.rect[0].y,h)&&near(I.rect[1].y,h)&&near(I.rect[3].y,-h-51)&&near(I.rect[2].y,-h-69),'the outline of the opening follows the real faces at both jambs '+JSON.stringify(I.rect));
 ok(byId(w.id).th===th&&byId(w.id).a.y===0,'the wall itself is not touched');
 const M=doorModel(d);ok(M,'door model in the wedge');
 // проход воздуховода сквозь клин у толстого конца: канал на фактическую толщину
 const du=addEnt({type:'duct',shape:'round',d:160,z:2400,sys:'П1',mat:'Оцинкованная сталь',layer:'Вентиляция',pts:[P(2000,-900),P(2000,900)]});
 documentState.docVer++;
 const ps=wallPasses(w).filter(c=>c.wall===w||c.wall.id===w.id);
 ok(ps.length===1&&near(ps[0].th,th+40,0.5)&&near(ps[0].p[1],-20,0.5),'pass through the wedge '+JSON.stringify(ps.map(c=>[c.th,c.p])));
 // отделка: путь грани Б идёт по наклонной грани
 const fp=facePath(w,-1),q0=fp.at(fp.s0+10,0),q1=fp.at(fp.s1-10,0);
 ok(q1.y<q0.y-70&&near(facePath(w,1).at(2000,0).y,h),'the finish path follows the inclined face '+JSON.stringify([q0,q1]));
 S.ents.length=0;documentState.docVer++;
 // (б) угол двух составных стен, наросты внутрь угла (вогнутый) и наружу (выпуклый)
 const t={id:'wt_ws3c',kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))};S.wtypes.push(t);
 const mk=(a,b)=>addEnt({type:'wall',a,b,th:400,h:2700,z:0,wt:t.id,layer:'Стены'});
 const w1=mk(P(0,0),P(5000,0)),w2=mk(P(5000,0),P(5000,4000));   // сторона А (нарост) — слева по ходу: внутри угла
 syncWalls();documentState.docVer++;
 const G1=gklWall(w1),G2=gklWall(w2);
 ok(G1.corners.length===1&&G1.corners[0].end===1&&G1.corners[0].role==='through'&&!G1.corners[0].convex,'w1 runs through '+JSON.stringify(G1.corners));
 ok(G2.corners.length===1&&G2.corners[0].end===0&&G2.corners[0].role==='butt'&&G2.corners[0].with===w1.id,'w2 butts '+JSON.stringify(G2.corners));
 const l1=G1.sides[0].layers[0],l2=G2.sides[0].layers[0];
 // лист: y 187,5…200 от оси; внутренний угол листов — точка (5000−200, 200): сквозной лист доходит до тыла листа соседа,
 // примыкающий — до лица сквозного
 ok(near(l1.sx1,5000-187.5,0.2)&&near(l2.sx0,200,0.2),'boards: through to the back of the other, butt to its face '+l1.sx1+' '+l2.sx0);
 ok(l1.rect&&l2.rect&&l1.pieces.every(p=>p.x1<=l1.sx1+0.01)&&l2.pieces.every(p=>p.x0>=l2.sx0-0.01),'the sheet layout follows');
 const c1=G1.studs.filter(s=>s.corner),c2=G2.studs.filter(s=>s.corner);
 ok(c1.length===1&&near(c1[0].x,G1.fx1,1)&&c2.length===1&&near(c2[0].x,G2.fx0,1),'corner studs '+JSON.stringify([c1,c2]));
 ok(!G1.rev.boards.some(b=>b.kind==='end'&&b.x0>4000)&&!G2.rev.boards.some(b=>b.kind==='end'&&b.x1<1000),'no end reveal in the corner');
 ok(gklFrame3D(w1,0)&&gklFrame3D(w2,0),'frames in 3D');
 // выпуклый угол: поворот в другую сторону — наросты снаружи
 const w3=mk(P(0,-6000),P(5000,-6000)),w4=mk(P(5000,-6000),P(5000,-10000));
 syncWalls();documentState.docVer++;
 const G3=gklWall(w3),G4=gklWall(w4);
 ok(G3.corners[0].convex&&G3.corners[0].role==='through'&&G4.corners[0].role==='butt','convex corner '+JSON.stringify([G3.corners,G4.corners]));
 const l3=G3.sides[0].layers[0],l4=G4.sides[0].layers[0];
 ok(near(l3.sx1,5000+200,0.2)&&near(l4.sx0,-187.5,0.2),'convex: through to the outer corner, butt to the back '+l3.sx1+' '+l4.sx0);
 // составная + обычная стена того же типа толщины: без «углов наростов»
 S.ents.length=0;documentState.docVer++;
 const w5=mk(P(0,0),P(5000,0));const w6=addEnt({type:'wall',a:P(5000,0),b:P(5000,4000),th,h:2700,z:0,wt:tl.id,layer:'Стены'});
 syncWalls();documentState.docVer++;
 ok(gklWall(w5).corners.length===0,'no corner of build-ups with a plain wall');
 // (в) дуга: запрет для составной и клиновидной
 const msgs=[];const say=(m,b)=>msgs.push(m);
 ok(arcBuildupDenied(w5,'arc','300',say)&&/дугов/.test(msgs[0])&&!w5.arc,'no arc for a composite wall: '+msgs[0]);
 fieldSet(w5,'arc','300');ok(!w5.arc,'the field of the panel refuses');
 ok(!arcBuildupDenied(w6,'arc','300',say)&&!arcBuildupDenied(w5,'arc','0',say)&&!arcBuildupDenied(w5,'h','300',say),'other fields and plain walls pass');
 setTaper(w6,'c',1,40);ok(arcBuildupDenied(w6,'arc','300',say)&&/клин/i.test(msgs[msgs.length-1]),'no arc for a wedge');
 const wa=addEnt({type:'wall',a:P(0,9000),b:P(5000,9000),th:400,h:2700,z:0,wt:t.id,arc:400,layer:'Стены'});documentState.docVer++;
 ok(validate().some(i=>/дуговой стене не строится/.test(i.msg||i.text||JSON.stringify(i))),'an old curved composite wall gets a remark');
 ok(XT.wall.grips(wa,f=>f,()=>()=>{}).every(g=>g.tip!=='Изгиб дуги'),'no bend grip');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
