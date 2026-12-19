// ws4, п.2: каркас выравнивающего нароста 20…300 мм по участкам. На участке «на подвесах» — профиль типа и прямые
// подвесы по месту; на участке «как перегородка» — ни одного подвеса; если профиль типа потолочный (ПП 60/27) — участок
// собран из стоечного (ПС / ПН), на границе у каждого каркаса своя крайняя стойка, направляющие разрезаны по границе.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mk=(id,p,th)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);setBuildup(t,'a',{th,n:1,b:'gkl125',p,step:600});return t};
 const t=mk('wt_ws4k','pp27',100);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:300,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w,'a',0,20);setTaper(w,'a',1,300);documentState.docVer++;
 const xp=6000*(39.5-20)/280,xf=6000*(159.5-20)/280;
 const G=gklWall(w);
 ok(G.lev.length===3&&near(G.fx0,xp)&&G.fx1>5900,'the frame: from the plaster to the end '+G.fx0+' '+G.fx1);
 // подвесы — только на участке «на подвесах», все прямые, зазор не больше 120
 ok(G.brackets.length>0&&G.brackets.every(b=>b.kind==='direct'&&b.x>xp&&b.x<xf&&Math.abs(b.yb-b.ya)<=120.01),'hangers only where the gap is up to 120 mm '+JSON.stringify(G.brackets.map(b=>[b.x,Math.abs(b.yb-b.ya)])));
 ok(G.brkInfo.length===1&&G.brkInfo[0].kind==='direct'&&G.brkInfo[0].lev&&G.brkInfo[0].count===G.brackets.length&&G.brkInfo[0].gap<=120,'brkInfo '+JSON.stringify(G.brkInfo));
 // участок «как перегородка»
 ok(G.free.length===1,'one free part');
 const z=G.free[0];
 ok(!z.whole&&near(z.x0,xf)&&near(z.x1,G.fx1)&&near(z.gap0,120)&&z.gap1>250,'the free part '+JSON.stringify({...z,c:0,sw:0}));
 ok(z.sw&&z.sw.id==='ps50'&&z.studName==='ПС 50/50'&&z.trackName==='ПН 50/40'&&near(z.y1-z.y0,50)&&near(z.y1,137.5),'ПП → ПС 50 on the free part');
 // на границе — пара крайних стоек: полки в свои стороны
 const zb=G.studs.filter(s=>s.zb);
 ok(zb.length===2&&zb.every(s=>s.kind==='end'&&Math.abs(s.x-xf)<=1&&s.z0===0&&s.z1===2700)&&zb[0].dir===-zb[1].dir,'the pair of end studs at the border '+JSON.stringify(zb));
 ok(!G.studs.some(s=>!s.zb&&Math.abs(s.x-xf)<45),'no other stud within the pair');
 // направляющие пол / потолок разрезаны по границе
 const tr=G.tracks.filter(q=>q.kind==='bot'||q.kind==='top');
 ok(tr.length===4&&tr.filter(q=>near(q.x1,xf)).length===2&&tr.filter(q=>near(q.x0,xf)).length===2,'tracks cut at the border '+JSON.stringify(tr.map(q=>[q.kind,q.x0,q.x1])));
 // хлысты: стойки и направляющие свободного участка — в стоечном профиле, остальное — в профиле типа
 const inZ=G.studs.filter(s=>s.x+s.dir*25>xf);
 ok(z.ps.length===inZ.length&&inZ.length>=5&&z.psPlan.n>=inZ.length,'studs of the free part '+z.ps.length+' / '+inZ.length);
 ok(near(z.pn.reduce((a,b)=>a+b,0),2*(G.fx1-xf)),'tracks of the free part');
 ok(near(G.pnLen,2*(xf-xp)),'tracks of the hung part '+G.pnLen);
 // 3D: обе пары названий, подвесы есть; тела собираются
 const s3=new Set();gklFrame3D(w).traverse(m=>{if(m.userData&&m.userData.part)s3.add(m.userData.part)});const nm=[...s3];
 ok(['Стойки ПП 60/27','Направляющие ПН 28/27','Стойки ПС 50/50','Направляющие ПН 50/40'].every(n=>nm.includes(n))&&nm.some(n=>/^Подвес прямой/.test(n))&&!nm.some(n=>/директор|удлин/i.test(n)),'3D parts '+nm.join(' | '));
 // стоечный профиль в типе: каркас один, замены нет, пары стоек и разреза направляющих нет; подвесы — до границы 182,5
 const t5=mk('wt_ws4m','ps50',100);
 const w5=addEnt({type:'wall',a:P(0,3000),b:P(6000,3000),th:300,h:2700,z:0,wt:t5.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w5,'a',0,20);setTaper(w5,'a',1,300);documentState.docVer++;
 const G5=gklWall(w5),xf5=6000*(182.5-20)/280;
 ok(G5.free.length===1&&!G5.free[0].sw&&near(G5.free[0].x0,xf5)&&G5.free[0].maxH===3000,'ПС 50: free part without a swap');
 ok(!G5.studs.some(s=>s.zb)&&G5.tracks.filter(q=>q.kind==='top').length===1,'one frame: no pair, no cut');
 ok(G5.brackets.length>0&&G5.brackets.every(b=>b.kind==='direct'&&b.x<xf5)&&G5.studs.some(s=>s.x>xf5+100&&s.z1===2700),'hangers stop at the border, the studs go on');
 // тип с зазором «как перегородка» (нарост 200 на ПС 50), стена сведена к 70…200: где зазор до 120 мм — подвесы
 const tF=mk('wt_ws4n','ps50',200);
 ok(computeType(tF).layers.find(l=>l.frame).brk==='none','the type is free');
 const w7=addEnt({type:'wall',a:P(0,6000),b:P(6000,6000),th:400,h:2700,z:0,wt:tF.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(w7,'a',0,70);setTaper(w7,'a',1,200);documentState.docVer++;
 const G7=gklWall(w7),xf7=6000*(182.5-70)/130;
 ok(G7.brackets.length>0&&G7.brackets.every(b=>b.kind==='direct'&&b.x<xf7)&&G7.free.length===1&&near(G7.free[0].x0,xf7),'hangers come back where the gap gets small '+G7.brackets.length);
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
