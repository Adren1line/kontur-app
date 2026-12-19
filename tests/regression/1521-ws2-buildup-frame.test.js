// Составная стена (ws2, п.2): каркас нароста — замкнутый контур. Направляющие по полу и потолку, стойки с шагом; у каждого
// проёма (дверь, окно) — стойки по бокам и перемычки на отступе листа откоса, второй контур профилей на основе и полосы листа,
// которые возвращают нарост к основе (зазор нароста не открыт в проём); у свободного торца — то же; проход трассы (воздуховод)
// режет стойку, обход замыкают перемычки; кронштейны идут к грани своей основы. Перегородка Кнауф — как раньше, без откосов.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t={id:'wt_ws2f',kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))};S.wtypes.push(t);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:t.id,layer:'Стены'});
 const w2=addEnt({type:'wall',a:P(6000,0),b:P(6000,-3000),th:400,h:2700,z:0,wt:t.id,layer:'Стены'});
 const d=addEnt({type:'door',host:w.id,t:1500,w:900,h:2100,layer:'Двери'});
 const wn=addEnt({type:'window',host:w.id,t:3500,w:1200,h:1400,sill:900,layer:'Окна'});
 // воздуховод Ø160 на отметке 2300 ровно по стойке шага (x = 4800 + …): стойка должна быть разрезана
 addEnt({type:'duct',shape:'round',d:160,z:2300,sys:'П1',mat:'Оцинкованная сталь',layer:'Вентиляция',pts:[P(5400,-900),P(5400,900)]});
 syncWalls();documentState.docVer++;
 const G=gklWall(w);
 ok(G&&G.hasFrame&&G.bu&&G.rev,'composite frame');
 const tb=12.5,B=G.bu.sides[0];
 ok(G.bu.sides.length===1&&B.side===1&&B.yBase===0&&B.gap===137.5&&B.depth===50&&B.base,'side of the build-up '+JSON.stringify({s:B.side,y:B.yBase,g:B.gap,d:B.depth,b:B.base}));
 ok(Math.abs(B.y0-0)<1e-6&&Math.abs(B.y1-187.5)<1e-6,'the reveal spans the base … the back of the boards '+B.y0+' '+B.y1);
 // направляющие: потолок — на всю длину каркаса, пол — с разрывом в двери (на отступе листа откоса)
 const top=G.tracks.filter(x=>x.kind==='top'),bot=G.tracks.filter(x=>x.kind==='bot').sort((a,b)=>a.x0-b.x0);
 ok(top.length===1&&Math.abs(top[0].x0-G.fx0)<1&&Math.abs(top[0].x1-G.fx1)<1,'top track');
 ok(bot.length===2&&Math.abs(bot[0].x1-(1050-tb))<0.1&&Math.abs(bot[1].x0-(1950+tb))<0.1,'bottom track broken at the door '+JSON.stringify(bot));
 // стойки у проёмов — на отступе листа откоса, полки от проёма; в проёме целых стоек нет
 const jamb=(x,dir)=>G.studs.find(s=>Math.abs(s.x-x)<=1&&s.dir===dir&&s.z0===0&&s.z1===2700);
 ok(jamb(1050-tb,-1)&&jamb(1950+tb,1),'door jamb studs '+JSON.stringify(G.studs.filter(s=>s.kind==='door')));
 ok(jamb(2900-tb,-1)&&jamb(4100+tb,1),'window jamb studs');
 for(const [x0,x1,z0,z1] of [[1050,1950,0,2100],[2900,4100,900,2300]])
  for(const s of G.studs)ok(!(s.x>x0+20&&s.x<x1-20&&s.z0<z1-1&&s.z1>z0+1),'a stud inside an opening '+JSON.stringify(s));
 // перемычки: над дверью, над и под окном — на отступе листа, от стойки до стойки
 const lint=z=>G.tracks.find(x=>x.kind==='lint'&&Math.abs(x.z-z)<0.1);
 ok(lint(2100+tb)&&lint(2300+tb)&&lint(900-tb),'lintels '+JSON.stringify(G.tracks.filter(x=>x.kind==='lint')));
 ok(lint(900-tb).up===false,'the sill track opens downwards');
 ok(Math.abs(lint(2300+tb).x0-(2900-tb))<0.1&&Math.abs(lint(2300+tb).x1-(4100+tb))<0.1,'lintel from jamb to jamb');
 // короткие стойки над дверью и над / под окном доходят до перемычек
 ok(G.studs.some(s=>s.kind==='short'&&s.x>1050&&s.x<1950&&Math.abs(s.z0-(2100+tb))<0.1&&s.z1===2700),'cripple over the door');
 ok(G.studs.some(s=>s.kind==='short'&&s.x>2900&&s.x<4100&&s.z0===0&&Math.abs(s.z1-(900-tb))<0.1),'cripple under the window');
 // откосы: дверь — 2 бока и верх, окно — 2 бока, верх и низ; свободный торец (x = 0) — полоса; у угла (x = 6000) — нет
 const rb=(op,k)=>G.rev.boards.filter(b=>b.op===op&&b.kind===k);
 ok(rb(d.id,'jamb').length===2&&rb(d.id,'head').length===1&&rb(d.id,'sill').length===0,'door reveals');
 ok(rb(wn.id,'jamb').length===2&&rb(wn.id,'head').length===1&&rb(wn.id,'sill').length===1,'window reveals');
 const ends=G.rev.boards.filter(b=>b.kind==='end');
 ok(ends.length===1&&ends[0].x0===0&&ends[0].x1===tb&&ends[0].z1===2700,'free end closed, the corner is not '+JSON.stringify(ends));
 ok(Math.abs(G.fx0-tb)<1e-6,'the frame starts behind the end board '+G.fx0);
 // полоса откоса лежит вне проёма (проём в свету не уменьшается), по глубине — от основы до листов
 const jl=rb(d.id,'jamb').sort((a,b)=>a.x0-b.x0);
 ok(jl[0].x1===1050&&jl[0].x0===1050-tb&&jl[1].x0===1950&&jl[1].x1===1950+tb,'jamb boards outside the opening');
 ok(jl[0].y0===0&&jl[0].y1===187.5&&jl[0].z0===0&&jl[0].z1===2100+tb&&jl[0].w===187.5,'jamb board size '+JSON.stringify(jl[0]));
 // второй контур на основе: у каждого проёма 2 стойки, перемычка сверху (у окна и снизу); у торца — стойка
 const rs=op=>G.rev.studs.filter(s=>s.op===op),rt=op=>G.rev.tracks.filter(s=>s.op===op);
 ok(rs(d.id).length===2&&rt(d.id).length===1&&rs(wn.id).length===2&&rt(wn.id).length===2&&rs(null).length===1,'second contour '+G.rev.studs.length+' '+G.rev.tracks.length);
 ok(rs(d.id).every(s=>s.y0===0&&s.y1===50),'the second contour stands on the base');
 // контур замкнут: стойки второго контура перекрывают высоту проёма, перемычка — его ширину (с листом)
 for(const [o,x0,x1,z0,z1] of [[d.id,1050,1950,0,2100],[wn.id,2900,4100,900,2300]]){
  ok(rs(o).every(s=>s.z0<=z0&&s.z1>=z1),'closed by height');
  ok(rt(o).every(q=>q.x0<=x0-tb+0.1&&q.x1>=x1+tb-0.1),'closed by width');
 }
 // проход воздуховода: стойка шага 5400 разрезана, сверху и снизу — перемычки обхода между целыми стойками
 const ps=G.passes;ok(ps.length===1&&ps[0].cut&&Math.abs((ps[0].x0+ps[0].x1)/2-5400)<1&&Math.abs((ps[0].z0+ps[0].z1)/2-2300)<1,'pass box '+JSON.stringify(ps));
 // короб обхода — отверстие проходки (не меньше воздуховода Ø160) + 20 мм с каждой стороны
 ok(ps[0].x1-ps[0].x0>=160+40&&ps[0].x1-ps[0].x0<=280&&Math.abs((ps[0].x1-ps[0].x0)-(ps[0].z1-ps[0].z0))<1,'pass box size '+(ps[0].x1-ps[0].x0));
 const at=G.studs.filter(s=>Math.abs(s.x-5400)<=20).sort((a,b)=>a.z0-b.z0);
 ok(at.length===2&&at[0].z0===0&&Math.abs(at[0].z1-ps[0].z0)<0.1&&Math.abs(at[1].z0-ps[0].z1)<0.1&&at[1].z1===2700,'the stud is cut by the pass '+JSON.stringify(at));
 const tr=G.tracks.filter(x=>x.kind==='trim');
 ok(tr.length===2&&tr.every(x=>x.x0<=ps[0].x0&&x.x1>=ps[0].x1&&x.x1-x.x0<=1300),'trimmers '+JSON.stringify(tr));
 ok(tr.some(x=>Math.abs(x.z-ps[0].z1)<0.1&&x.up)&&tr.some(x=>Math.abs(x.z-ps[0].z0)<0.1&&!x.up),'trimmers above and below');
 // ws4: зазор 137,5 мм больше 120 — каркас к основе не крепится (ни подвесов, ни кронштейнов), работает как перегородка
 ok(G.brackets.length===0&&G.brkInfo.length===0&&G.free.length===1&&G.free[0].whole&&G.free[0].gap0===137.5&&!G.free[0].sw,'no brackets, the frame is free '+JSON.stringify(G.brkInfo));
 // листы: откосы вошли в раскрой стороны
 const ly=G.sides[0].layers[0];
 ok(G.sides.length===1&&ly.revArea>0&&Math.abs(ly.revArea-G.rev.boards.reduce((a,b)=>a+b.w*b.h,0)/1e6)<1e-9,'reveals in the sheet count '+ly.revArea);
 ok(ly.count>=packSheets(ly.pieces,G.Ls),'sheet count with the reveals '+ly.count);
 // 3D каркаса: детали второго контура и откосов названы
 const g=gklFrame3D(w);const names=new Set();g.traverse(m=>{if(m.userData&&m.userData.part)names.add(m.userData.part)});
 ok([...names].some(n=>/^Откос нароста/.test(n))&&[...names].some(n=>/обрамление откоса на основе/.test(n)),'3D parts '+[...names].join(' | '));
 // нарост с двух сторон: два каркаса, откосы и второй контур с обеих сторон, листы — по сторонам
 setBuildup(t,'b',{th:100,n:1,p:'ps50'});syncWalls();documentState.docVer++;
 const G2=gklWall(w);
 ok(G2.bu.sides.length===2&&G2.cav.length===2&&G2.sides.length===2,'two build-ups');
 ok(G2.rev.boards.filter(b=>b.side===-1&&b.op===d.id).length===3&&G2.rev.boards.filter(b=>b.side===1&&b.op===d.id).length===3,'reveals of both sides');
 const sB=G2.bu.sides.find(x=>x.side===-1);
 ok(Math.abs(sB.gap-37.5)<1e-6&&!sB.base,'the gap of 37,5 mm holds no second contour');
 // кронштейны — к грани своей основы, а не сквозь кладку: сторона Б (зазор 37,5) — на подвесах, сторона А (137,5) — без крепления
 ok(G2.brackets.length>0&&G2.brackets.every(b=>b.yb===sB.yBase&&b.kind==='direct')&&G2.free.length===1&&G2.free[0].side===1,'hangers of the side Б go to its face of the base, the side А is free');
 // перегородка Кнауф рядом — прежний каркас: без откосов, стойки у двери на кромке проёма
 const wk=addEnt({type:'wall',a:P(0,5000),b:P(4000,5000),th:100,h:2700,z:0,wt:'wt_c111',layer:'Стены'});
 addEnt({type:'door',host:wk.id,t:2000,w:900,h:2100,layer:'Двери'});
 syncWalls();documentState.docVer++;
 const Gk=gklWall(wk);
 ok(Gk&&!Gk.bu&&!Gk.rev&&Gk.passes.length===0,'a partition has no build-up');
 ok(Gk.studs.some(s=>s.x===1550&&s.kind==='door')&&Gk.studs.some(s=>s.x===2450&&s.kind==='door'),'partition door studs at the opening edges');
 ok(Gk.tracks.find(x=>x.kind==='lint').z===2100&&Math.abs(Gk.fx0)<1e-6,'partition lintel at the head, frame from the end');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
