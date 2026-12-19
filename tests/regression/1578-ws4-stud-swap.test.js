// ws4, п.1: в типе выбран потолочный профиль ПП 60/27, а зазор до основы больше 120 мм — без подвесов он не стоит:
// программа собирает каркас из стоечного профиля (ПС + ПН), подобранного по высоте стены из данных каркасных
// перегородок (PROFS.maxH, frameMaxH). Плоскость листов на месте, каркас глубже — в сторону основы.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t={id:'wt_ws4p',kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);
 setBuildup(t,'a',{th:200,n:1,b:'gkl125',p:'pp27',step:600});
 const bu=buildupOf(t).a;ok(bu.gap===160.5&&bu.free&&bu.brk==='none','type: ПП 60/27, gap 160,5 '+JSON.stringify(bu));
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 const d=addEnt({type:'door',host:w.id,t:4500,w:900,h:2100,layer:'Двери'});
 syncWalls();documentState.docVer++;
 let G=gklWall(w);
 ok(G.brackets.length===0&&G.free.length===1&&G.free[0].whole,'free all along');
 let z=G.free[0];
 ok(z.sw&&z.sw.id==='ps50'&&z.sw.ok&&z.sw.from.kind==='furring'&&z.studName==='ПС 50/50'&&z.trackName==='ПН 50/40','ПП → ПС 50 at 2700 '+JSON.stringify(z.sw&&z.sw.id));
 ok(z.sw.maxH===frameMaxH(profsAll().ps50,600,1,1)&&z.sw.maxH>=2700,'by the limit of the partitions');
 // каркас: от тыла листов (187,5) в сторону основы на глубину ПС 50
 ok(near(z.y1,187.5)&&near(z.y0,137.5),'the cavity of the stud frame '+z.y0+'…'+z.y1);
 // все стойки и направляющие стены — в хлыстах стоечного профиля; ПП остался только во втором контуре откосов
 const nSt=G.studs.length,revL=G.rev.studs.reduce((a,s)=>a+s.z1-s.z0,0);
 ok(z.ps.length===nSt&&z.psPlan.n>0&&z.pnPlan.n>0,'bars of the stud profile '+z.psPlan.n+' / '+z.pnPlan.n);
 ok(G.psPlan.metres*1000>=revL&&G.psPlan.metres*1000<revL+2750,'the profile of the type: only the second contour '+G.psPlan.metres);
 ok(near(z.pn.reduce((a,b)=>a+b,0),G.tracks.reduce((a,t_)=>a+t_.x1-t_.x0+(t_.kind==='lint'?300:0),0)),'all the tracks');
 // 3D: стойки и направляющие названы стоечным профилем
 const parts=()=>{const s=new Set();gklFrame3D(w).traverse(m=>{if(m.userData&&m.userData.part)s.add(m.userData.part)});return [...s]};
 let nm=parts();
 ok(nm.includes('Стойки ПС 50/50')&&nm.includes('Направляющие ПН 50/40')&&!nm.includes('Стойки ПП 60/27')&&!nm.includes('Направляющие ПН 28/27'),'3D names '+nm.join(' | '));
 ok(!nm.some(n=>/Подвес|Кронштейн/.test(n)),'no hangers');
 // выше стена — глубже профиль (те же числа, что у перегородок)
 for(const [H,id] of [[3000,'ps50'],[3600,'ps65'],[4300,'ps75'],[4900,'ps100']]){
  w.h=H;documentState.docVer++;G=gklWall(w);z=G.free[0];
  ok(z.sw.id===id&&z.sw.ok&&z.sw.maxH>=H&&near(z.y1-z.y0,profsAll()[id].depth),'H '+H+' → '+z.sw.id);
 }
 // слишком высокая: самый глубокий, что помещается (27 + 160,5 = 187,5 → ПС 150), и он не держит
 w.h=7000;documentState.docVer++;z=gklWall(w).free[0];
 ok(z.sw.id==='ps150'&&!z.sw.ok,'7000: '+z.sw.id+' not ok');
 // шаг 400 — предел выше (как у перегородок): 3200 держит ПС 50
 w.h=3200;setBuildup(t,'a',{th:200,n:1,b:'gkl125',p:'pp27',step:400});syncWalls();documentState.docVer++;
 z=gklWall(w).free[0];ok(z.sw.id==='ps50'&&z.sw.maxH===frameMaxH(profsAll().ps50,400,1,1),'step 400 '+z.sw.id+' '+z.sw.maxH);
 // нарост 100 мм на ПП (зазор 60,5): прежний каркас на прямых подвесах, без замены
 w.h=2700;setBuildup(t,'a',{th:100,n:1,b:'gkl125',p:'pp27',step:600});w.th=300;syncWalls();documentState.docVer++;
 G=gklWall(w);nm=parts();
 ok(G.free.length===0&&G.brackets.length>0&&G.brackets.every(b=>b.kind==='direct')&&nm.includes('Стойки ПП 60/27'),'60,5 mm: ПП on hangers '+nm.join(' | '));
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
