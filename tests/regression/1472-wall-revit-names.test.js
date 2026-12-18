// Стены как в Revit (ws1), п.1: название типа стены начинается с полной толщины — комплект, свой тип (имя
// пересобирается при смене состава, если пользователь не задал своё), старый проект (названия обновляются, геометрия
// стен не меняется).
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const K=defaultWallTypes(),N=id=>K.find(t=>t.id===id).name;
 for(const t of K)console.log(t.id,'|',t.name);
 // 1. комплект: толщина первой, затем состав
 ok(N('wt_gb')==='Стена 200 — газобетон 180, штукатурка 10/10','wt_gb '+N('wt_gb'));
 ok(N('wt_gb300o')==='Наружная 400 — газобетон 300, минвата 100','wt_gb300o '+N('wt_gb300o'));
 ok(N('wt_c111')==='Перегородка 100 — С111, ПС 75, ГКЛ/ГКЛ','wt_c111 '+N('wt_c111'));
 ok(/^Наружная 400 — газобетон 300, минвата 100 \(утеплитель изнутри\)$/.test(N('wt_gb300i')),'wt_gb300i '+N('wt_gb300i'));
 ok(N('wt_c623').startsWith('Облицовка 49,5 — '),'decimal comma '+N('wt_c623'));
 for(const t of K){const tot=computeType(t).total;ok(new RegExp('^\\S+ '+String(Math.round(tot*10)/10).replace('.',',')+' — ').test(t.name),'thickness first: '+t.name)}
 ok(new Set(K.map(t=>t.name)).size===K.length,'names unique');
 // wt_gb300o — утеплитель первым слоем (сторона А — наружная), wt_gb300i не изменён
 ok(K.find(t=>t.id==='wt_gb300o').layers[0].m==='Минеральная вата','outer first');
 ok(K.find(t=>t.id==='wt_gb300i').layers[0].m==='Газобетон D500','gb300i kept');
 // 2. свой тип: имя автоматическое, при смене состава пересобирается (syncWalls — общий путь)
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const u=findOrMakeType({kind:'layers',layers:[{m:'Штукатурка гипсовая',th:15},{m:'Кирпич керамический',th:250},{m:'Штукатурка гипсовая',th:15}]});
 ok(u.auto===true&&u.name==='Стена 280 — кирпич 250, штукатурка 15/15','user auto '+u.name);
 u.layers[1].th=380;tcache.delete(u.id);syncWalls();
 ok(u.name==='Стена 410 — кирпич 380, штукатурка 15/15','renamed on build-up change '+u.name);
 // своё имя пользователя не трогается
 u.name='Моя стена';u.auto=false;u.layers[1].th=250;syncWalls();ok(u.name==='Моя стена','user name kept');
 // 3. старый проект: названия комплекта прежние, стены стоят где стояли
 S.wtypes=defaultWallTypes().filter(t=>t.id!=='wt_gb300o');
 const OLD={wt_gb:'Газобетон D500 180 + штукатурка 10/10',wt_gb300i:'Газобетон D500 300 + минеральная вата 100'};
 for(const t of S.wtypes){delete t.auto;if(OLD[t.id])t.name=OLD[t.id];if(t.kind==='knauf'){t.auto=true;t.name='С 111 · ПС 75 · ГКЛ/ГКЛ · 100 мм'}}
 S.wtypes.push({id:'wt_mine',name:'Своя кладка',kind:'layers',layers:[{m:'Газобетон D500',th:250}]});
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:400,h:2700,z:0,wt:'wt_gb300i',loc:'fa',layer:'Стены'});
 const w2=addEnt({type:'wall',a:P(0,3000),b:P(4000,3000),th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 const old=JSON.parse(snapshot());const g0=JSON.stringify(old.ents.filter(e=>e.type==='wall').map(e=>[e.a,e.b,e.th]));
 restore(JSON.stringify(old));
 const nm=id=>S.wtypes.find(t=>t.id===id).name;
 ok(nm('wt_gb')==='Стена 200 — газобетон 180, штукатурка 10/10','old project renamed '+nm('wt_gb'));
 ok(nm('wt_gb300i').startsWith('Наружная 400'),'old gb300i renamed '+nm('wt_gb300i'));
 ok(nm('wt_c111')==='Перегородка 100 — С111, ПС 75, ГКЛ/ГКЛ','old knauf renamed '+nm('wt_c111'));
 ok(nm('wt_mine')==='Своя кладка','own name of an old project kept');
 const g1=JSON.stringify(S.ents.filter(e=>e.type==='wall').map(e=>[e.a,e.b,e.th]));
 ok(g0===g1,'geometry unchanged '+g0+' / '+g1);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
