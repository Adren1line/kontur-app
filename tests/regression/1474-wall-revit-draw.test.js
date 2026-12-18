// Стены как в Revit (ws1), п.2, 4, 6, 7: три кнопки (предустановки, тип за кнопкой из настроек, старый проект без
// типа), соглашение сторон (по часовой — утеплитель снаружи), пробел — переворот следующего сегмента, цепочка
// вкл/выкл, смещение, первый Esc — конец цепочки (второй — выход), повтор с тем же типом / привязкой / стороной.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 S.wtypes=defaultWallTypes();S.x.wbtn={};
 const walls=()=>S.ents.filter(e=>e.type==='wall');
 const reset=()=>{S.ents.length=0;documentState.docVer++;mkWall.loc='c';mkWall.flip=false;mkWall.chain=true;mkWall.off=0};
 // 1. панель: три кнопки, привязка (6), ⇄, цепочка, смещение, высота, прямая / дуга
 reset();let c=mkWall();const bar=c.bar();
 const btn=bar.filter(x=>!x.sep&&!x.sel&&!x.chk&&!x.num).map(x=>x.n);
 console.log('bar',JSON.stringify(bar.map(x=>x.sep?'|':x.n)));
 ok(btn[0]==='Наружная 400'&&btn[1]==='Внутренняя 200'&&btn[2]==='Перегородка 100','three buttons '+btn);
 ok(btn.includes('Другой тип…')||btn.some(b=>/▾$/.test(b)),'other type');
 ok(bar.find(x=>x.sel).sel.length===6,'location list of six');
 ok(bar.some(x=>x.chk&&x.n==='Цепочка')&&bar.some(x=>x.num&&x.n==='Смещение')&&bar.some(x=>x.num&&x.n==='Высота'),'chain, offset, height');
 ok(bar.some(x=>x.n==='⇄')&&bar.some(x=>x.n==='Прямая')&&bar.some(x=>x.n==='Дуга'),'flip, line, arc');
 // подсказка короткая (не обрезана)
 c.onPoint(P(0,0));console.log('prompt',c.prompt());ok(c.prompt().length<=90,'prompt short: '+c.prompt().length);c.onEnter();
 // 2. «Наружная» → тип с утеплителем первым слоем; коробка по часовой — утеплитель снаружи
 reset();c=mkWall();c.usePreset('ext');ok(S.curWt==='wt_gb300o','ext preset '+S.curWt);
 ok(c.bar()[0].on&&!c.bar()[1].on,'button on');
 const box=[P(0,0),P(0,5000),P(5000,5000),P(5000,0)];
 for(const p of box)c.onPoint(p);ok(c.onInput('з')==='end','close');
 ok(walls().length===4,'four walls');
 const ctr=P(2500,2500);
 for(const w of walls()){const wi=wallInfo(w),m=mid(w.a,w.b);
  ok(dot(wi.n,sub(m,ctr))>0,'clockwise: side А (insulation, the first layer) outside');
  ok(computeType(typeOf(w)).layers[0].m==='Минеральная вата','first layer insulation')}
 // 3. пробел — переворот следующего сегмента: та же коробка — утеплитель внутри; линия привязки на месте
 reset();mkWall.loc='fa';c=mkWall();c.usePreset('ext');
 ok(c.onSpace()===true&&mkWall.flip===true,'space flips');
 for(const p of box)c.onPoint(p);c.onInput('з');
 for(const w of walls()){const wi=wallInfo(w),m=mid(w.a,w.b);
  ok(dot(wi.n,sub(m,ctr))<0,'flipped: side А inside');
  // линия курсора = наружная чистовая грань стены (сторона А)
  const fa=add(m,mul(wi.n,w.th/2));const dl=Math.min(Math.abs(fa.x),Math.abs(fa.x-5000),Math.abs(fa.y),Math.abs(fa.y-5000));
  ok(dl<0.1,'flipped wall: the location line (side А face) stays on the cursor line '+dl)}
 // 4. переворот одного сегмента в середине цепочки, стык сохраняется
 reset();c=mkWall();c.usePreset('int');c.onPoint(P(0,0));c.onPoint(P(4000,0));c.onSpace();c.onPoint(P(4000,3000));c.onEnter();
 const [s1,s2]=walls();ok(dist(s1.b,s2.b)<0.1||dist(s1.b,s2.a)<0.1,'joint of a flipped segment');
 ok(dist(s2.b,P(4000,0))<200&&dist(s2.a,P(4000,3000))<200,'the flipped segment is stored end → start');
 // 5. цепочка выключена — отдельные стены
 reset();c=mkWall();mkWall.chain=false;
 for(const p of [P(0,0),P(3000,0),P(0,2000),P(3000,2000)])c.onPoint(p);c.onEnter();
 ok(walls().length===2&&dist(walls()[0].b,walls()[1].a)>1000,'chain off: separate walls');
 // 6. смещение: + вправо по ходу
 reset();mkWall.off=50;c=mkWall();c.usePreset('int');c.onPoint(P(0,0));c.onPoint(P(3000,0));c.onEnter();
 ok(Math.abs(walls()[0].a.y+50)<0.1,'offset to the right '+walls()[0].a.y);
 // 7. Esc: первый — конец цепочки (команда идёт), второй — выход
 reset();c=mkWall();c.onPoint(P(0,0));c.onPoint(P(3000,0));
 ok(c.onEsc()===true&&!c.base(),'first Esc ends the chain');
 c.onPoint(P(0,3000));c.onPoint(P(3000,3000));ok(walls().length===2&&dist(walls()[0].b,walls()[1].a)>1000,'a new chain after Esc');
 ok(c.onEsc()===true,'Esc ends the second chain');ok(c.onEsc()===false,'second Esc with nothing started: leave');
 // 8. повтор: тот же тип, привязка, сторона, цепочка
 reset();mkWall.loc='fa';mkWall.flip=true;mkWall.chain=false;setCurWt('wt_gb300o',true);
 const info=CMDS.wall.d();console.log('repeat',info);
 ok(/Наружная 400/.test(info)&&/Чистовая: наружная/.test(info)&&/перевёрнута/.test(info)&&/без цепочки/.test(info),'repeat info '+info);
 c=mkWall();c.onPoint(P(0,0));c.onPoint(P(3000,0));
 ok(walls()[0].wt==='wt_gb300o'&&walls()[0].loc==='fa'&&wallInfo(walls()[0]).n.y<0,'repeat draws the same wall');
 // 9. тип за кнопкой из настроек; старый проект без типа кнопки — тип добавляется из комплекта
 reset();wallBtnSet('int','wt_brick');c=mkWall();
 ok(c.bar()[1].n==='Внутренняя 290','button label from settings '+c.bar()[1].n);
 c.usePreset('int');ok(S.curWt==='wt_brick','preset from settings');wallBtnSet('int','');
 S.wtypes=S.wtypes.filter(t=>t.id!=='wt_gb300o');c=mkWall();
 ok(c.bar()[0].n==='Наружная 400','label of a missing type');
 ok(!S.wtypes.some(t=>t.id==='wt_gb300o'),'the bar does not add the type');
 c.usePreset('ext');ok(S.wtypes.some(t=>t.id==='wt_gb300o')&&S.curWt==='wt_gb300o','old project: the button adds the type');
 mkWall.loc='c';mkWall.flip=false;mkWall.chain=true;
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
