// ws4, п.1: пример владельца «газобетон 200 + нарост 200» у двери. Зазор от каркаса до основы 137,5 мм > 120 мм — каркас
// нароста к основе не крепится: ни подвесов, ни кронштейнов; это каркас перегородки — направляющие ПН по полу и потолку,
// стойки ПС с шагом, крайние стойки у концов; замкнутый контур у двери (откосы) сохранён. В 3D нет деталей подвесов.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const T={id:'wt_ws4f',kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))};S.wtypes.push(T);
 ok(T.layers[1].brk==='none','the template of the owner asks for no bracket');
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:T.id,layer:'Стены',loc:'fa'});
 const d=addEnt({type:'door',host:w.id,t:2400,w:900,h:2100,layer:'Двери'});
 syncWalls();documentState.docVer++;
 const G=gklWall(w);
 ok(G.hasFrame&&G.bu&&G.bu.sides.length===1&&G.bu.sides[0].gap===137.5,'the build-up '+JSON.stringify(G.bu.sides.map(s=>s.gap)));
 ok(G.brackets.length===0&&G.brkInfo.length===0,'nothing ties the frame to the base');
 ok(G.free.length===1,'one free part');
 const z=G.free[0];
 ok(z.side===1&&z.whole&&z.x0===G.fx0&&z.x1===G.fx1&&z.gap0===137.5&&z.gap1===137.5&&z.sw===null,'the whole frame works as a partition '+JSON.stringify({...z,c:0}));
 ok(z.maxH===frameMaxH(profsAll().ps50,600,1,1),'the height it holds: the limit of a partition of ПС 50');
 // каркас перегородки: ПС / ПН, направляющие по полу (с разрывом у двери) и по потолку, стойки на всю высоту с шагом 600
 ok(G.studName==='ПС 50/50'&&G.trackName==='ПН 50/40','profiles '+G.studName+' / '+G.trackName);
 const bot=G.tracks.filter(t=>t.kind==='bot'),top=G.tracks.filter(t=>t.kind==='top');
 ok(bot.length===2&&top.length===1&&top[0].x0===G.fx0&&top[0].x1===G.fx1,'floor and ceiling tracks');
 const full=G.studs.filter(s=>s.z0===0&&s.z1===2700).sort((a,b)=>a.x-b.x);
 ok(full.length>=9&&full[0].kind==='end'&&full[full.length-1].kind==='end','end studs at both ends '+JSON.stringify(full.map(s=>[s.x,s.kind])));
 for(let i=1;i<full.length;i++)ok(full[i].x-full[i-1].x<=600.5||(full[i-1].kind==='door'&&full[i].kind==='door'),'pitch 600: '+full[i-1].x+' → '+full[i].x);
 ok(G.studs.filter(s=>s.kind==='door').length===2,'jamb studs of the door');
 // замкнутый контур у двери — как раньше: откосы и второй контур на основе
 ok(G.rev&&G.rev.boards.filter(b=>b.op===d.id).length===3&&G.rev.studs.length>=2,'reveals of the door');
 // дюбели — по направляющим пол / потолок (строка перегородок)
 ok(G.dowels===G.tracks.filter(t=>t.kind==='bot'||t.kind==='top').reduce((a,t)=>a+Math.ceil((t.x1-t.x0)/500)+1,0),'dowels along the floor and ceiling tracks '+G.dowels);
 // 3D: ни подвесов, ни кронштейнов, ни их анкеров
 const g=gklFrame3D(w);const names=new Set();g.traverse(m=>{if(m.userData&&m.userData.part)names.add(m.userData.part)});
 const nm=[...names];
 ok(nm.includes('Стойки ПС 50/50')&&nm.includes('Направляющие ПН 50/40'),'3D parts '+nm.join(' | '));
 ok(!nm.some(n=>/Подвес|Кронштейн|Анкер кронштейна/.test(n)),'no hangers in 3D '+nm.join(' | '));
 // тот же нарост 150 мм (зазор 87,5): прямые подвесы к основе — как раньше
 setBuildup(T,'a',{th:150,p:'ps50'});syncWalls();documentState.docVer++;
 const G1=gklWall(w);
 ok(G1.free.length===0&&G1.brackets.length>0&&G1.brackets.every(b=>b.kind==='direct'&&b.yb===G1.bu.sides[0].yBase)&&G1.brkInfo[0].gap===87.5,'87,5 mm: direct hangers '+JSON.stringify(G1.brkInfo));
 const n1=new Set();gklFrame3D(w).traverse(m=>{if(m.userData&&m.userData.part)n1.add(m.userData.part)});
 ok([...n1].some(n=>/^Подвес прямой/.test(n)),'hangers in 3D');
 // и обратно: 300 мм — снова без крепления
 setBuildup(T,'a',{th:300,p:'ps50'});syncWalls();documentState.docVer++;
 ok(gklWall(w).brackets.length===0&&gklWall(w).free.length===1&&gklWall(w).free[0].gap0===237.5,'237,5 mm: free');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
