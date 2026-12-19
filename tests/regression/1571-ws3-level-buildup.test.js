// Выравнивающий нарост (ws3, п.2–3): плоскость нароста прямая, зазор до основы меняется вдоль стены (диапазон владельца
// 20…100 мм). Каркас пересчитан по месту: где нарост тоньше своих листов и профиля (12,5 + 27 = 39,5 мм для ПП 60/27) —
// штукатурка переменной толщины, дальше — каркас; подвес каждой точки крепления подобран по зазору в этой точке
// (BRK.maxGap: прямой до 120, директор до 200, удлинённый дальше). Откос у проёма — на глубину нароста в этом месте.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mkT=(id,p)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);
  ok(setBuildup(t,'a',{th:100,n:1,b:'gkl125',p,step:600}),'build-up');return t};
 const t=mkT('wt_ws3l','pp27');
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 const d=addEnt({type:'door',host:w.id,t:4500,w:900,h:2100,layer:'Двери'});
 syncWalls();documentState.docVer++;
 const G0=gklWall(w);ok(G0.lev.length===0&&G0.brkInfo.length===1&&!G0.brkInfo[0].lev,'no levelling yet');
 ok(taperFields(w).some(f=>f.k==='bua0')&&fieldGet(w,'bua0')===100,'fields of the build-up');
 fieldSet(w,'bua0','20');documentState.docVer++;
 ok(w.tp&&w.tp.a[0]===20&&w.tp.a[1]===100&&!w.tp.c,'tp '+JSON.stringify(w.tp));
 // плоскость нароста (грань А) на месте, основа отходит: стена 220 в начале, 300 в конце
 ok(near(wallThAt(w,0),220)&&near(wallThAt(w,6000),300),'thickness '+wallThAt(w,0));
 const F0=wallFacesAt(w,0),F1=wallFacesAt(w,6000);
 ok(near(F0.ya,150)&&near(F1.ya,150)&&near(F0.yb,-70)&&near(F1.yb,-150),'the plane of the build-up is straight '+JSON.stringify([F0,F1]));
 const G=gklWall(w);
 // граница «штукатурка / каркас» — где нарост равен листу + профилю: 39,5 мм → x = 6000·(39,5−20)/80
 const xs=6000*(39.5-20)/80;
 ok(G.lev.length===2&&G.lev[0].kind==='plaster'&&near(G.lev[0].x1,xs)&&G.lev[1].kind==='frame'&&near(G.lev[1].x0,xs),'zones '+JSON.stringify(G.lev.map(z=>[z.kind,z.x0,z.x1])));
 ok(near(G.lev[0].t0,20)&&near(G.lev[0].t1,39.5)&&near(G.lev[0].need,39.5),'plaster 20…39,5');
 ok(G.hasFrame&&near(G.fx0,xs)&&G.studs.every(s=>s.x>=xs-1),'the frame starts at the border '+G.fx0+' '+JSON.stringify(G.studs.map(s=>s.x)));
 ok(G.tracks.every(q=>q.x0>=xs-0.01),'tracks only where the frame is');
 ok(G.sides[0].layers[0].sx0>=xs-0.01&&G.sides[0].layers[0].pieces.every(p=>p.x0>=xs-0.01),'sheets only where the frame is');
 // подвесы: в каждой точке по фактическому зазору; основа под ними — на своём месте
 ok(G.brackets.length>0&&G.brackets.every(b=>b.kind==='direct'),'20…100: direct hangers everywhere');
 for(const b of G.brackets){const base=150-(20+80*b.x/6000);ok(near(b.yb,base,0.01)&&near(b.ya,150-39.5),'bracket to the real base '+JSON.stringify(b))}
 const bi=G.brkInfo;ok(bi.length===1&&bi[0].lev&&bi[0].count===G.brackets.length&&bi[0].gap<=60.5&&bi[0].gap>bi[0].gapMin,'brkInfo '+JSON.stringify(bi));
 // откос двери — на глубину нароста у двери (x = 4500): от основы до листов
 const jb=G.rev.boards.filter(b=>b.op===d.id&&b.kind==='jamb');
 ok(jb.length===2&&jb.every(b=>near(b.y0,150-(20+80*4500/6000),0.01)&&near(b.y1,137.5)),'reveal as deep as the build-up there '+JSON.stringify(jb));
 // стык каркаса со штукатуркой — без торцевого откоса (вровень); свободный торец в конце — с откосом
 const eb=G.rev.boards.filter(b=>b.kind==='end');ok(eb.length===1&&eb[0].x0>5900,'end boards '+JSON.stringify(eb));
 // 3D каркаса: в группе есть тело штукатурки, группа собирается
 const g3=gklFrame3D(w,0);ok(g3,'frame 3D');
 // большой зазор: 20…300 мм — прямые подвесы до зазора 120 мм, дальше каркас к основе не крепится (ws4; директоров и удлинённых нет)
 const w2=addEnt({type:'wall',a:P(0,3000),b:P(6000,3000),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w2,'a',0,20);setTaper(w2,'a',1,300);documentState.docVer++;
 const G2=gklWall(w2),kinds=new Set(G2.brackets.map(b=>b.kind));
 ok(kinds.size===1&&kinds.has('direct'),'direct hangers only '+[...kinds]);
 for(const b of G2.brackets){const g=Math.abs(b.yb-b.ya);ok(b.kind===buildupBrk(g)&&g<=120.01,'kind fits the gap '+b.kind+' '+g)}
 // граница «на подвесах / как перегородка» — где зазор за каркасом 120 мм: нарост 39,5 + 120 = 159,5 мм
 const xf=6000*(159.5-20)/280;
 ok(G2.lev.length===3&&G2.lev[2].free&&near(G2.lev[2].x0,xf)&&Math.max(...G2.brackets.map(b=>b.x))<xf,'no hangers past the border '+xf);
 ok(G2.brkInfo.length===1&&G2.brkInfo[0].count===G2.brackets.length,'brkInfo: one kind');
 // профиль ПС 50: каркас встаёт позже (62,5 мм), штукатурка до 62,5 мм — замечание (Ротбанд: 5–50, локально до 100)
 const t5=mkT('wt_ws3s','ps50');
 const w5=addEnt({type:'wall',a:P(0,6000),b:P(6000,6000),th:300,h:2700,z:0,wt:t5.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w5,'a',0,2);setTaper(w5,'a',1,100);documentState.docVer++;
 const lp=levelPlaster(w5);ok(lp.length===1&&near(lp[0].tMax,62.5)&&near(lp[0].tMin,2),'plaster of ПС 50 '+JSON.stringify(lp));
 ok(LEVEL_PLASTER.min===5&&LEVEL_PLASTER.max===50&&LEVEL_PLASTER.maxLocal===100&&LEVEL_PLASTER.kg10===8.5,'numbers of the manufacturer');
 const is=validate().filter(i=>i.id===w5.id||(i.ids||[]).includes(w5.id)).map(i=>i.msg||i.text||JSON.stringify(i));
 ok(is.some(m=>/больше 50 мм/.test(m))&&is.some(m=>/тоньше наименьшего \(5 мм\)/.test(m)),'checks of the plaster '+JSON.stringify(is));
 const is1=validate().filter(i=>i.id===w.id||(i.ids||[]).includes(w.id)).map(i=>i.msg||i.text||JSON.stringify(i));
 ok(!is1.some(m=>/штукатурк/i.test(m)),'20…39,5 mm is within the layer '+JSON.stringify(is1));
 // нарост целиком тоньше каркаса: каркаса нет вовсе, только штукатурка
 const w6=addEnt({type:'wall',a:P(0,9000),b:P(6000,9000),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w6,'a',0,10);setTaper(w6,'a',1,30);documentState.docVer++;
 const G6=gklWall(w6);ok(!G6.hasFrame&&G6.studs.length===0&&G6.brackets.length===0&&G6.lev.length===1&&G6.lev[0].kind==='plaster','plaster all along');
 ok(G6.sides.every(s=>s.layers.every(l=>l.count===0)),'no sheets');
 // привязка по основе: основа на месте, плоскость нароста уходит — каркас едет вместе с ней
 w.loc='kb';w.ro=locOffT(t,'kb',300);documentState.docVer++;
 const K0=wallFacesAt(w,0),K1=wallFacesAt(w,6000);
 ok(near(K0.yb,-150)&&near(K1.yb,-150)&&near(K0.ya,70)&&near(K1.ya,150),'kb: the base held '+JSON.stringify([K0,K1]));
 const TW=wallTaper(w);ok(near(TW.fy(137.5,0),57.5)&&near(TW.fy(137.5,6000),137.5),'the frame rides on its plane');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
