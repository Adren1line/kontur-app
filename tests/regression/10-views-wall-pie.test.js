setTimeout(()=>{try{
 const E=o=>addEnt(o);
 // pie for every wall type
 for(const t of S.wtypes){const r=wallPie3D(t);if(!r.legend.length)throw new Error('no legend '+t.id)}
 console.log('pie types',S.wtypes.length,'legend knauf',wallPie3D(S.wtypes.find(t=>t.kind==='knauf')).legend.join(' | '));
 openWT&&openWT();
 const ws=S.ents.filter(e=>e.type==='wall');for(const w of ws){const g=wallLayers3D(w,0);if(!g)throw new Error('wl '+w.id)}console.log('layered walls',ws.length);
 // commands
 startCmd('hsect');deliverPoint(P(-3000,-3000));deliverPoint(P(3000,3000));finishIf(commandsState.cmd.onValue(1000));if(commandsState.cmd)endCmd();
 const h=S.ents[S.ents.length-1];console.log('hsect',h.type,h.kind,h.z,h.name);
 startCmd('vbox');deliverPoint(P(-2000,-2000));deliverPoint(P(2000,2000));finishIf(commandsState.cmd.onValue(0));finishIf(commandsState.cmd.onValue(2800));if(commandsState.cmd)endCmd();const b=S.ents[S.ents.length-1];console.log('vbox',b.kind,b.z0,b.z1,b.name);
 startCmd('csect');deliverPoint(P(-3000,0));deliverPoint(P(0,0));deliverPoint(P(0,2000));finishIf(commandsState.cmd.onEnter());deliverPoint(P(-1000,1000));if(commandsState.cmd)endCmd();const c=S.ents[S.ents.length-1];console.log('csect',c.kind,c.orient,c.pts.length,c.flip);
 startCmd('csect');finishIf(commandsState.cmd.onInput('г'));deliverPoint(P(-3000,500));deliverPoint(P(3000,500));finishIf(commandsState.cmd.onEnter());finishIf(commandsState.cmd.onValue(1500));finishIf(commandsState.cmd.onValue(400));if(commandsState.cmd)endCmd();const c2=S.ents[S.ents.length-1];console.log('csect h',c2.orient,c2.z1,c2.z2);
 console.log('views',viewsList().map(v=>v.type).join(','));
 console.log('inside',v3inside(b).length);
 sync3D=()=>{};fitShadow=()=>{};for(const v of viewsList()){VW.sel=v.id;openViews(v.id);renderViews();vwPreview()}
 b.vw.explode=v3inside(b).find(x=>x.type==='wall').id;VW.sel=b.id;renderViews();vwPreview();
 for(const x of v3inside(b)){const g=partsOf(x,0.6);}
 render();view.k=2;render();
 const names=['Лист ГКЛ (тип A), 12,5 мм','Стойки ПС 75/50','Направляющие ПН 75/40','Плита минераловатная','Шуруп TN 25','Дюбель К 6/35','Лента уплотнительная','Шпаклёвка и лента армирующая (стык)','Газобетон D500, 180 мм','Штукатурка гипсовая, 10 мм','Минвата','Листы А1 · ГКЛВ','ПП 60/27 несущий','Подвесы','Основание (перекрытие)','Обшивка ГКЛ, слой 1','Каркас ПС/ПН 50'];console.log(names.map(n=>n.slice(0,14)+'→'+partCat(n)).join(' | '));
 const vb=S.ents.find(e=>e.type==='view3'&&e.kind==='box');VW.sel=vb.id;renderViews();console.log('chips',document.querySelectorAll?'':'');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
