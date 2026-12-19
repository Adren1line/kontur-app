// Спецификация клина и выравнивающего нароста (ws3, п.5): основа — объём по фактической (средней) толщине; штукатурка
// выравнивающего слоя — по объёму, со средним слоем и расходом производителя (8,5 кг/м² на 10 мм); листы, стойки,
// направляющие — только на части стены, где стоит каркас; подвесы — по видам, фактически подобранным в точках крепления.
// Обычная стена того же типа — строки как раньше.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.011)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const rows=()=>specRowsPriced({thumbs:false});
 const row=(R,re)=>R.find(r=>re.test(r.name));
 // 1) клин стены из слоёв: объём основы по средней толщине
 const tl=S.wtypes.find(x=>x.kind==='layers'&&wallBaseOf(x));
 const ct=computeType(tl);let core=null;for(const l of ct.layers)if(isMasonryCls(l.cls)&&(!core||l.th>core.th))core=l;
 const wl=addEnt({type:'wall',a:P(0,-5000),b:P(4000,-5000),th:ct.total,h:2700,z:0,wt:tl.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const v0=row(rows(),new RegExp('^'+esc(core.m)+'$')).q;
 ok(near(v0,4*2.7*core.th/1000,0.002),'volume of the plain wall '+v0);
 setTaper(wl,'c',1,60);documentState.docVer++;
 const v1=row(rows(),new RegExp('^'+esc(core.m)+'$')).q;
 ok(near(v1-v0,4*2.7*0.03,0.002),'the wedge adds its mean thickness: '+(v1-v0));
 S.ents.length=0;documentState.docVer++;
 // 2) выравнивающий нарост 20…100 мм на ПП 60/27
 const t={id:'wt_ws3q',kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);
 setBuildup(t,'a',{th:100,n:1,b:'gkl125',p:'pp27',step:600});
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;
 const R0=rows();
 const A=6*2.7;
 const b0=row(R0,/^ГКЛ 12,5 \(\+5 %\)/).q,s0=row(R0,/ПП 60\/27.*стойки/).q,h0=row(R0,/^Подвес прямой/).q;
 ok(!row(R0,/Ротбанд/),'no plaster rows without levelling');
 setTaper(w,'a',0,20);setTaper(w,'a',1,100);documentState.docVer++;
 const R=rows(),G=gklWall(w);
 const xs=6000*19.5/80,f=(6000-xs)/6000;
 // штукатурка: площадь участка, средний слой (20 + 39,5) / 2, объём, расход
 const pa=xs*2700/1e6,avg=(20+39.5)/2;
 const pv=row(R,/Ротбанд — выравнивающий слой переменной толщины, объём/);
 ok(pv&&pv.u==='м³'&&near(pv.q,pa*avg/1000,0.001),'plaster volume '+(pv&&pv.q)+' / '+pa*avg/1000);
 const pm=row(R,/Ротбанд — выравнивающий слой, средняя толщина 29,8 мм/);
 ok(pm&&pm.u==='м²'&&near(pm.q,pa),'plaster area with the mean layer '+JSON.stringify(R.filter(r=>/Ротбанд/.test(r.name)).map(r=>[r.name,r.q])));
 const pk=row(R,/Ротбанд — расход \(8,5 кг\/м² на 10 мм слоя\)/);
 ok(pk&&pk.u==='кг'&&near(pk.q,pa*avg/10*8.5,0.06),'plaster weight '+(pk&&pk.q));
 // листы и стойки — по доле стены с каркасом (листы + откос свободного торца)
 const ra=G.rev?G.rev.boards.reduce((a,b)=>a+b.w*b.h,0)/1e6:0;
 const b1=row(R,/^ГКЛ 12,5 \(\+5 %\)/).q;
 ok(near(b1,(A*f+ra)*1.05,0.02)&&b1<b0,'boards where the frame stands '+b1+' / '+(A*f+ra)*1.05);
 ok(near(row(R,/ПП 60\/27.*стойки/).q,s0*f,0.02),'studs where the frame stands');
 // подвесы: по фактически поставленным
 const h1=row(R,/^Подвес прямой/).q;
 ok(h1===G.brackets.length&&h0>0,'hangers really placed '+h1+' (by the area it was '+h0+')');
 ok(row(R,/Анкер-клин/).q===h1*BRK.direct.dowel,'anchors of the hangers');
 // основа: без клина — объём по типу
 ok(near(row(R,/^Газобетон D500$/).q,A*0.2,0.002),'base volume');
 // 20…300 мм: прямые подвесы — по фактическому числу; директоров и удлинённых кронштейнов нет (ws4: дальше 120 мм каркас как перегородка)
 setTaper(w,'a',1,300);documentState.docVer++;
 const R2=rows(),G2=gklWall(w);
 {const n=G2.brackets.length,r=R2.find(x=>x.name===BRK.direct.n);
  ok(n>0&&G2.brackets.every(b=>b.kind==='direct')&&r&&r.q===n,'row of «'+BRK.direct.n+'»: '+(r&&r.q)+' / '+n);
  ok(!R2.some(x=>x.name===BRK.director.n||x.name===BRK.long.n),'no director / long brackets')}
 // проём на участке штукатурки вычитается из её площади
 setTaper(w,'a',1,100);addEnt({type:'door',host:w.id,t:700,w:900,h:2100,layer:'Двери'});documentState.docVer++;
 const pm2=row(rows(),/Ротбанд — выравнивающий слой, средняя толщина/);
 ok(near(pm2.q,pa-0.9*2.1),'the door is taken out of the plaster '+pm2.q);
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
