// ws4, п.1, 3: решение владельца — «Если зазор выше 120 мм, мы уже не крепим к стене, там дальше уже работает как
// перегородка и связки — стены, пол и потолок — достаточно». Тип: зазор от каркаса нароста до основы ≤ 120 мм — прямой
// подвес (как раньше); > 120 мм — крепления к основе нет (каркас «как перегородка»: предел высоты свободного каркаса).
// Кронштейн-директор и удлинённый в подбор нароста не входят; в каталоге BRK (облицовки, потолки) они остались.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 ok(BUILDUP_FREE_GAP===120,'the number of the owner');
 ok(!buildupFree(0)&&!buildupFree(120)&&buildupFree(120.5)&&buildupFree(137.5),'buildupFree');
 ok(buildupBrk(0)==='none'&&buildupBrk(0.5)==='direct'&&buildupBrk(120)==='direct'&&buildupBrk(121)==='none'&&buildupBrk(400)==='none','buildupBrk: direct or nothing');
 // каталог кронштейнов не тронут (облицовки, потолки)
 ok(BRK.direct.maxGap===120&&BRK.director.maxGap===200&&BRK.long.maxGap===400&&BRK.vibro.maxGap===120,'BRK is what it was');
 const mk=(id,s)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);ok(setBuildup(t,'a',s),'build-up');return t};
 // граница: ПС 50 + лист 12,5 = 62,5; нарост 182,5 → зазор ровно 120 — подвес; 183 → 120,5 — как перегородка
 const t120=mk('wt_ws4a',{th:182.5,p:'ps50'}),t121=mk('wt_ws4b',{th:183,p:'ps50'});
 const a=buildupOf(t120).a,b=buildupOf(t121).a;
 ok(a.gap===120&&!a.free&&a.brk==='direct','120 mm: the direct hanger '+JSON.stringify(a));
 ok(b.gap===120.5&&b.free&&b.brk==='none','120,5 mm: as a partition '+JSON.stringify(b));
 ok(t120.layers.find(l=>l.k==='frame').brk==='direct'&&t121.layers.find(l=>l.k==='frame').brk==='none','the layer written by setBuildup');
 const fa=computeType(t120).layers.find(l=>l.frame),fb=computeType(t121).layers.find(l=>l.frame);
 ok(fa.brk==='direct'&&!fa.free&&fb.brk==='none'&&fb.free===120.5&&fb.fix==='free'&&fb.brkHang==='direct','computed layers '+JSON.stringify([fa.brk,fa.free,fb.brk,fb.free,fb.fix]));
 // предел высоты: каркас на подвесах — без предела; свободный — как у каркасной перегородки (ПС 50, шаг 600, 1 лист)
 ok(computeType(t120).info.maxH===null,'a hung frame has no free-span limit');
 ok(computeType(t121).info.maxH===frameMaxH(profsAll().ps50,600,1,1)&&computeType(t121).info.maxH===3000,'the free frame: the limit of a partition '+computeType(t121).info.maxH);
 // пример владельца «газобетон 200 + нарост 200»: зазор 137,5 — как перегородка
 const tp=JSON.parse(JSON.stringify(CTPL.gb200bu200));const T={id:'wt_ws4o',kind:'custom',auto:true,name:'x',layers:tp.layers};S.wtypes.push(T);
 const o=buildupOf(T).a;ok(o.gap===137.5&&o.free&&o.brk==='none','the example of the owner '+JSON.stringify(o));
 // старый тип: в слое записан директор / удлинённый — пересчитывается по новому правилу (без миграции файла)
 for(const k of ['director','long','direct','vibro']){
  const old={id:'wt_ws4_'+k,kind:'custom',name:'x',layers:[{k:'board',b:'gkl125'},{k:'frame',p:'ps50',step:600,ins:'none',fix:'free',brk:k,bz:1000,bn:1},{k:'air',th:137.5,n:'Зазор до основы'},{k:'mat',m:'Газобетон D500',th:200}]};
  S.wtypes.push(old);
  const f=computeType(old).layers.find(l=>l.frame);
  ok(f.brk==='none'&&f.free===137.5&&buildupOf(old).a.brk==='none','old «'+k+'» → not fixed '+f.brk);
  ok(old.layers[1].brk===k,'the file is not rewritten');
 }
 // зазор до 120 мм: записанное крепление остаётся (и на стороне Б)
 const tb={id:'wt_ws4s',kind:'custom',name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200},{k:'air',th:300,n:'Зазор до основы'},{k:'frame',p:'ps75',step:400,ins:'none',fix:'free',brk:'long',bz:1000,bn:1},{k:'board',b:'gkl125'},{k:'board',b:'gkl125'}]};
 S.wtypes.push(tb);
 const sb=buildupOf(tb);ok(!sb.a&&sb.b.free&&sb.b.gap===300&&sb.b.n===2,'side Б '+JSON.stringify(sb.b));
 ok(computeType(tb).layers[2].frame&&computeType(tb).layers[2].brk==='none'&&computeType(tb).layers[2].free===300,'side Б: the frame layer is the free one');
 // облицовка без своей кладки (не нарост): её кронштейн-директор остаётся — «в других местах не трогать»
 const lin={id:'wt_ws4l',kind:'custom',name:'x',layers:[{k:'board',b:'gkl125'},{k:'frame',p:'ps50',step:600,ins:'none',fix:'brackets',brk:'director',bz:1000,bn:1},{k:'air',th:150}]};
 S.wtypes.push(lin);
 const fl=computeType(lin).layers.find(l=>l.frame);ok(fl.brk==='director'&&!fl.free&&buildupOf(lin)===null,'a lining keeps its director bracket');
 const wl=addEnt({type:'wall',a:P(0,0),b:P(3000,0),th:computeType(lin).total,h:2700,z:0,wt:lin.id,layer:'Стены'});
 syncWalls();documentState.docVer++;
 const Gl=gklWall(wl);ok(Gl.brackets.length>0&&Gl.brackets.every(q=>q.kind==='director')&&Gl.free.length===0,'the lining is hung on directors as before');
 // подбор стоечного профиля — по данным каркасных перегородок (PROFS.maxH через frameMaxH), чисел сверх каталога нет
 const P_=profsAll();
 for(const [H,id] of [[2700,'ps50'],[3000,'ps50'],[3001,'ps65'],[4000,'ps65'],[4200,'ps75'],[4800,'ps100'],[5500,'ps125'],[6200,'ps150']]){
  const q=buildupStud(H,600,1);ok(q&&q.id===id&&q.ok&&q.maxH===frameMaxH(P_[id],600,1,1)&&q.maxH>=H,'H '+H+' → '+(q&&q.id));
 }
 ok(buildupStud(7000,600,1).id==='ps150'&&!buildupStud(7000,600,1).ok,'too tall: the deepest, not ok');
 ok(buildupStud(4200,600,1,70).id==='ps65'&&!buildupStud(4200,600,1,70).ok,'only what fits between the boards and the base');
 ok(buildupStud(3200,400,1).id==='ps50'&&buildupStud(3200,400,1).maxH===frameMaxH(P_.ps50,400,1,1),'the pitch counts as in a partition');
 ok(buildupStud(2700,600,1,40)===null,'nothing fits');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
