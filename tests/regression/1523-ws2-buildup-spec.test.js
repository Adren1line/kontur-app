// Составная стена (ws2, п.6): спецификация — существующими строками каркасных стен и конструктора. Основа — м³ и м²; листы — м²
// (+5 %) и штуки по раскладке; профили по видам — метры и хлысты; кронштейны к основе, крепёж, утеплитель в каркасе; откосы
// нароста у проёмов и второй контур профилей на основе входят в листы / профили и названы отдельными строками «в т. ч.».
// Проверки — только те, что уже есть для ГКЛ (зазор больше допустимого для кронштейна).
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t={id:'wt_ws2s',kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))};S.wtypes.push(t);
 t.layers[1].ins='mw37';
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:t.id,layer:'Стены'});
 addEnt({type:'door',host:w.id,t:1500,w:900,h:2100,layer:'Двери'});
 addEnt({type:'window',host:w.id,t:3500,w:1200,h:1400,sill:900,layer:'Окна'});
 syncWalls();documentState.docVer++;
 const rows=()=>specRowsPriced({thumbs:false});
 const row=(R,re)=>R.find(r=>re.test(r.name));
 let R=rows();
 const A=6*2.7-0.9*2.1-1.2*1.4;   // 12,63 м²
 const near=(a,b,e=0.011)=>Math.abs(a-b)<=e;
 ok(near(row(R,/^Стена 400 — газобетон 200, нарост ГКЛ 200/).q,A),'wall row by the type name');
 // основа: м³ и м²
 ok(near(row(R,/^Газобетон D500$/).q,A*0.2,0.002)&&row(R,/^Газобетон D500$/).u==='м³','base m³ '+row(R,/^Газобетон D500$/).q);
 const ba=row(R,/^Газобетон D500, 200 мм — основа под нарост/);ok(ba&&ba.u==='м²'&&near(ba.q,A),'base m²');
 // откосы: дверь — 2 бока и верх, окно — 2 бока, верх и низ, свободные торцы (2: стена одна) — по глубине нароста 187,5
 const G=gklWall(w);
 const ra=(2*2112.5+900+2*1425+2*1200+2*2700)*187.5/1e6;
 ok(near(G.rev.boards.reduce((a,b)=>a+b.w*b.h,0)/1e6,ra,1e-6),'reveal area by the geometry '+ra);
 const rv=row(R,/^в т\. ч\. откосы нароста у проёмов и торцов — ГКЛ 12,5/);ok(rv&&rv.u==='м²'&&near(rv.q,ra),'reveal row '+(rv&&rv.q));
 // листы: м² с запасом 5 % — грань и откосы; штуки — по раскладке с откосами
 const sh=row(R,/^ГКЛ 12,5 \(\+5 %\)/);ok(sh&&near(sh.q,(A+ra)*1.05,0.02),'boards m²: face + reveals '+sh.q+' / '+(A+ra)*1.05);
 const pcs=row(R,/^Лист ГКЛ.*по раскладке/);ok(pcs&&pcs.u==='шт'&&pcs.q===G.sides[0].layers[0].count&&pcs.q>=7,'sheets by the layout '+(pcs&&pcs.q));
 // профили: стойки и направляющие — метры по расходу и хлысты по раскрою; второй контур — «в т. ч.»
 ok(row(R,/^ПС 50\/50 — стойки \(шаг 600\)/)&&row(R,/^ПН 50\/40 — направляющие/),'profiles by metres');
 const ps=row(R,/^Профиль ПС 50\/50, L=2750/),pn=row(R,/^Профиль ПН 50\/40, L=/);
 ok(ps&&ps.q===G.psCount&&pn&&pn.q===G.pnCount,'profiles by bars '+(ps&&ps.q)+' '+(pn&&pn.q));
 const rp=row(R,/^в т\. ч\. обрамление откосов нароста на основе/);
 const pm=(G.rev.studs.reduce((a,x)=>a+x.z1-x.z0,0)+G.rev.tracks.reduce((a,x)=>a+x.x1-x.x0,0))/1000;
 ok(rp&&rp.u==='м'&&near(rp.q,pm)&&pm>10,'second contour row '+(rp&&rp.q));
 // хлысты стоек посчитаны вместе со вторым контуром
 ok(G.psPlan.metres*1000>=G.studs.reduce((a,s)=>a+s.z1-s.z0,0)+G.rev.studs.reduce((a,s)=>a+s.z1-s.z0,0)-1,'bars hold the second contour');
 // крепление к основе, крепёж, утеплитель в каркасе
 // ws4: зазор 137,5 мм — каркас как перегородка: ни кронштейнов, ни их крепежа; крепёж к полу / потолку / стенам — строки перегородок
 ok(!row(R,/Кронштейн|^Подвес/)&&!row(R,/^Анкер-клин/)&&!row(R,/^Шуруп LN 9/),'no brackets and no fixings of them');
 ok(row(R,/^Шуруп TN 25/)&&row(R,/^Дюбель-гвоздь 6×40/)&&row(R,/^Лента уплотнительная$/),'screws, dowels, tape');
 const ins=row(R,/^Минвата акустическая 37 кг\/м³, 50 мм/);ok(ins&&near(ins.q,A),'insulation in the frame '+(ins&&ins.q));
 // без утеплителя — строки нет
 t.layers[1].ins='none';tcache.delete(t.id);documentState.docVer++;R=rows();
 ok(!row(R,/^Минвата акустическая/),'no insulation row');
 // проверки: прежнего «зазор больше, чем допускает кронштейн» у нароста нет — вместо него сведение «работает как перегородка»
 ok(!validate().some(i=>/больше, чем допускает/i.test(i.msg)),'no bracket-gap remark for a build-up');
 const fr=t.layers.find(l=>l.k==='frame');fr.brk='direct';tcache.delete(t.id);documentState.docVer++;
 ok(!validate().some(i=>/больше, чем допускает/i.test(i.msg))&&gklWall(w).brackets.length===0,'a bracket written in the layer does not hang a frame with a gap over 120 mm');
 const is=validate().filter(i=>/137|зазор/i.test(i.msg));
 ok(is.length===1&&is[0].lvl==='info'&&/зазор до основы 137[.,]5 мм больше 120 мм — каркас не крепится к основе и работает как перегородка/.test(is[0].msg),'the remark «as a partition»: '+validate().map(i=>i.msg).join(' | '));
 console.log(is.map(i=>i.msg).join('\n'));
 // перегородка Кнауф: новых строк нет
 S.ents.length=0;documentState.docVer++;
 const wk=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:100,h:2700,z:0,wt:'wt_c111',layer:'Стены'});
 addEnt({type:'door',host:wk.id,t:2000,w:900,h:2100,layer:'Двери'});syncWalls();documentState.docVer++;
 R=rows();ok(!R.some(r=>/нарост/i.test(r.name)),'no build-up rows for a partition');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
