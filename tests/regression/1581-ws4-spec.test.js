// ws4, п.5: спецификация. Участок «как перегородка» — ПС / ПН, без подвесов и их крепежа; крепёж к полу, потолку и
// стенам — существующие строки перегородок (дюбель-гвоздь 6×40, дюбель-гвоздь для ПН). У клина: профиль типа и подвесы —
// по участку «на подвесах», стоечный профиль — по участку «как перегородка».
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.011)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const rows=()=>specRowsPriced({thumbs:false});
 const row=(R,re)=>R.find(r=>re.test(r.name));
 const mk=(id,p,th)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);setBuildup(t,'a',{th,n:1,b:'gkl125',p,step:600});return t};
 // 1) пример владельца: газобетон 200 + нарост 200 на ПС 50 (зазор 137,5)
 const t=mk('wt_ws4s1','ps50',200);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;
 let R=rows(),G=gklWall(w);const A=6*2.7;
 ok(near(row(R,/^ПС 50\/50 — стойки \(шаг 600\)/).q,A*1000/600,0.02)&&near(row(R,/^ПН 50\/40 — направляющие/).q,A*0.7,0.02),'ПС / ПН by the area');
 ok(!R.some(r=>/^Подвес|Кронштейн|Анкер-клин|Шуруп LN 9/.test(r.name)),'no hangers, no brackets, no fixings of them: '+R.filter(r=>/Подвес|Кронштейн|Анкер|LN/.test(r.name)).map(r=>r.name));
 ok(near(row(R,/^Дюбель-гвоздь 6×40$/).q,Math.round(A*1.6),1)&&row(R,/^Дюбель-гвоздь для ПН/).q===G.dowels&&G.dowels>0,'fixings to the floor, the ceiling and the walls: the rows of the partitions');
 ok(row(R,/^Профиль ПС 50\/50, L=/).q===G.psCount&&row(R,/^Профиль ПН 50\/40, L=/).q===G.pnCount,'bars');
 // тот же нарост 150 мм (зазор 87,5) — подвесы есть (как раньше)
 setBuildup(t,'a',{th:150,p:'ps50'});syncWalls();documentState.docVer++;R=rows();
 ok(row(R,/^Подвес прямой/)&&row(R,/^Анкер-клин/)&&row(R,/^Шуруп LN 9/),'87,5 mm: hangers and their fixings');
 S.ents.length=0;documentState.docVer++;
 // 2) ПП 60/27 в типе, зазор 160,5: вся стена — на стоечном профиле
 const tp=mk('wt_ws4s2','pp27',200);
 const wp=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:tp.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;R=rows();G=gklWall(wp);
 ok(near(row(R,/^ПС 50\/50 — стойки \(шаг 600\)/).q,A*1000/600,0.02)&&near(row(R,/^ПН 50\/40 — направляющие/).q,A*0.7,0.02),'ПП → ПС / ПН rows');
 ok(!row(R,/^ПП 60\/27 — стойки/)&&!row(R,/^ПН 28\/27 — направляющие/)&&!R.some(r=>/^Подвес|Кронштейн/.test(r.name)),'no ПП rows, no hangers');
 const z=G.free[0];
 ok(row(R,/^Профиль ПС 50\/50, L=/).q===z.psPlan.n&&row(R,/^Профиль ПН 50\/40, L=/).q===z.pnPlan.n,'bars of the stud profile');
 ok(near(row(R,/^Масса профиля ПС 50\/50/).q,profMass('ПС 50/50')*z.psPlan.metres,0.011),'mass of the bars');
 S.ents.length=0;documentState.docVer++;
 // 3) клин 20…300 на ПП: три участка
 const tk=mk('wt_ws4s3','pp27',100);
 const wk=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:300,h:2700,z:0,wt:tk.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(wk,'a',0,20);setTaper(wk,'a',1,300);documentState.docVer++;R=rows();G=gklWall(wk);
 const fH=(159.5-39.5)/280,fF=(300-159.5)/280;
 ok(near(row(R,/^ПП 60\/27 — стойки/).q,A*fH*1000/600,0.02)&&near(row(R,/^ПН 28\/27 — направляющие/).q,A*fH*0.7,0.02),'ПП by the hung part '+row(R,/^ПП 60\/27 — стойки/).q);
 ok(near(row(R,/^ПС 50\/50 — стойки/).q,A*fF*1000/600,0.02)&&near(row(R,/^ПН 50\/40 — направляющие/).q,A*fF*0.7,0.02),'ПС by the free part '+row(R,/^ПС 50\/50 — стойки/).q);
 const h=row(R,/^Подвес прямой/);
 ok(h&&h.q===G.brackets.length&&row(R,/^Анкер-клин/).q===h.q*BRK.direct.dowel&&!R.some(r=>r.name===BRK.director.n||r.name===BRK.long.n),'direct hangers really placed '+(h&&h.q));
 ok(row(R,/^Профиль ПП 60\/27, L=/).q===G.psCount&&row(R,/^Профиль ПС 50\/50, L=/).q===G.free[0].psPlan.n&&row(R,/^Профиль ПН 50\/40, L=/).q===G.free[0].pnPlan.n,'bars of both profiles');
 ok(row(R,/Ротбанд — выравнивающий слой, средняя толщина/),'the plaster part is still there');
 // 4) перегородка Кнауф и облицовка — строки прежние: подвесов у перегородки нет, у С 623 — есть
 S.ents.length=0;documentState.docVer++;
 addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:100,h:2700,z:0,wt:'wt_c111',layer:'Стены'});
 syncWalls();documentState.docVer++;R=rows();
 ok(!R.some(r=>/как перегородка/.test(r.name))&&row(R,/^Профиль ПС/),'a Knauf partition as before');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
