// ws4, п.2: у выравнивающего нароста три участка вдоль стены: «штукатурка» (каркас не встаёт) → «каркас на прямых
// подвесах» (зазор за каркасом до 120 мм) → «каркас как перегородка» (зазор больше 120 мм). Границы — из геометрии.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mk=(id,p,th)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);setBuildup(t,'a',{th,n:1,b:'gkl125',p,step:600});return t};
 const t=mk('wt_ws4z','pp27',100);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w,'a',0,20);setTaper(w,'a',1,300);documentState.docVer++;
 // ПП 60/27 + лист: need = 39,5; граница подвесов: 39,5 + 120 = 159,5
 const xp=6000*(39.5-20)/280,xf=6000*(159.5-20)/280;
 let Z=levelZones(w);
 ok(Z.length===3,'three parts '+JSON.stringify(Z.map(z=>[z.kind,z.free,z.x0,z.x1])));
 ok(Z[0].kind==='plaster'&&!Z[0].free&&near(Z[0].x0,0)&&near(Z[0].x1,xp)&&near(Z[0].t1,39.5),'plaster 20…39,5');
 ok(Z[1].kind==='frame'&&Z[1].free===false&&near(Z[1].x0,xp)&&near(Z[1].x1,xf)&&near(Z[1].t0,39.5)&&near(Z[1].t1,159.5),'on hangers 39,5…159,5');
 ok(Z[2].kind==='frame'&&Z[2].free===true&&near(Z[2].x0,xf)&&near(Z[2].x1,6000)&&near(Z[2].t1,300),'as a partition 159,5…300');
 ok(Z.every(z=>z.side===1&&z.key==='a'&&z.need===39.5),'the side');
 // доли для спецификации
 const LV=levelSpec(w);
 ok(near(LV.frac(1),(6000-xp)/6000,1e-6)&&near(LV.fracFree(1),(6000-xf)/6000,1e-6)&&LV.fracFree(-1)===0,'fractions '+LV.frac(1)+' '+LV.fracFree(1));
 // клин в другую сторону: порядок участков обратный
 setTaper(w,'a',0,300);setTaper(w,'a',1,20);documentState.docVer++;
 Z=levelZones(w);
 ok(Z.length===3&&Z[0].free&&Z[0].kind==='frame'&&Z[1].kind==='frame'&&!Z[1].free&&Z[2].kind==='plaster'&&near(Z[0].x1,6000-xf)&&near(Z[1].x1,6000-xp),'reversed '+JSON.stringify(Z.map(z=>[z.kind,z.free,z.x0,z.x1])));
 // диапазон владельца 20…100 мм: участка «как перегородка» нет (зазор до 60,5 мм)
 setTaper(w,'a',0,20);setTaper(w,'a',1,100);documentState.docVer++;
 Z=levelZones(w);ok(Z.length===2&&Z[0].kind==='plaster'&&Z[1].kind==='frame'&&!Z[1].free,'20…100: plaster + hangers '+JSON.stringify(Z.map(z=>[z.kind,z.free])));
 // весь нарост глубже 159,5: один участок, целиком как перегородка; ровно на границе 159,5 — ещё подвесы
 setTaper(w,'a',0,200);setTaper(w,'a',1,300);documentState.docVer++;
 Z=levelZones(w);ok(Z.length===1&&Z[0].kind==='frame'&&Z[0].free,'200…300: free all along');
 setTaper(w,'a',0,100);setTaper(w,'a',1,159.5);documentState.docVer++;
 Z=levelZones(w);ok(Z.length===1&&Z[0].kind==='frame'&&!Z[0].free,'100…159,5: hangers all along');
 // стоечный профиль: need = 62,5, граница подвесов 182,5
 const t5=mk('wt_ws4y','ps50',100);
 const w5=addEnt({type:'wall',a:P(0,3000),b:P(6000,3000),th:300,h:2700,z:0,wt:t5.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w5,'a',0,20);setTaper(w5,'a',1,300);documentState.docVer++;
 Z=levelZones(w5);
 ok(Z.length===3&&near(Z[0].x1,6000*(62.5-20)/280)&&near(Z[1].x1,6000*(182.5-20)/280)&&Z[2].free,'ПС 50: 62,5 / 182,5 '+JSON.stringify(Z.map(z=>[z.kind,z.free,z.x1])));
 // стена без клина — участков нет, старые проекты не меняются
 const w0=addEnt({type:'wall',a:P(0,6000),b:P(6000,6000),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;
 ok(levelZones(w0).length===0&&levelSpec(w0)===null,'no wedge — no parts');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
