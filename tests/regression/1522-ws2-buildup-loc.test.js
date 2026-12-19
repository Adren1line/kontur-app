// Составная стена (ws2, п.5 и п.3): привязки этапа 1 при смене состава нароста. Несущий слой составной стены — её кладка
// (каркас нароста — наружный слой): по оси — ось на месте; по чистовой грани — грань на месте, смещается остальное; по основе
// (ось / грани несущего слоя) — кладка на месте, смещается нарост. Стена старого проекта, чья привязка считалась по прежнему
// правилу (каркас в несущем слое), при открытии не двигается. Дверная коробка: в плоскости нароста или в основе.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mkT=()=>{const t={id:'wt_w'+Math.random().toString(36).slice(2,7),kind:'custom',auto:true,name:'x',layers:JSON.parse(JSON.stringify(CTPL.gb200bu200.layers))};S.wtypes.push(t);return t};
 // стена 400: сторона А (+) — нарост 200 (лист 12,5, ПС 50, зазор 137,5), основа — газобетон 200 от −200 до 0
 const EXP={c:0,fa:200,fb:-200,core:-100,ka:0,kb:-200};
 const t0=mkT();
 for(const k of Object.keys(EXP))ok(Math.abs(locOffT(t0,k)-EXP[k])<0.01,`locOffT ${k}: ${locOffT(t0,k)} != ${EXP[k]}`);
 // прежнее правило (до ws2): несущий слой = кладка + каркас
 ok(Math.abs(locOffT(t0,'ka',400,true)-187.5)<0.01&&Math.abs(locOffT(t0,'core',400,true)-(-6.25))<0.01,'old rule '+locOffT(t0,'ka',400,true));
 const plane=(w,y)=>{const n=wallInfo(w).n;return w.a.x*n.x+w.a.y*n.y+y};
 for(const loc of Object.keys(EXP)){
  const t=mkT();S.ents.length=0;documentState.docVer++;   // одна стена: совпавшие концы стен разных проходов считались бы стыком
  setCurWt(t.id,true);mkWall.loc=loc;mkWall.flip=false;mkWall.off=0;mkWall.chain=true;
  const c=mkWall();c.onPoint(P(0,0));c.onPoint(P(5000,0));c.onEnter();
  const w=S.ents.filter(e=>e.type==='wall').pop();
  ok(w.loc===loc&&w.th===400,'wall '+loc+' '+w.th);
  ok(Math.abs(plane(w,EXP[loc]))<0.1,`${loc}: the location line is the cursor line ${plane(w,EXP[loc])}`);
  const before={fa:plane(w,200),ka:plane(w,0),kb:plane(w,-200),c:plane(w,0),core:plane(w,-100),fb:plane(w,-200)};
  // смена состава: нарост 200 → 100 (всего 300): грани от оси fa 150, ka 50, kb −150 = fb, core −50
  setBuildup(t,'a',{th:100,n:1,p:'ps50'});syncWalls();documentState.docVer++;
  ok(w.th===300,'new thickness '+w.th);
  const now={fa:plane(w,150),ka:plane(w,50),kb:plane(w,-150),c:plane(w,0),core:plane(w,-50),fb:plane(w,-150)};
  ok(Math.abs(now[loc]-before[loc])<0.1,`${loc}: the location line moved ${before[loc]} → ${now[loc]}`);
  if(['core','ka','kb','fb'].includes(loc)){
   ok(Math.abs(now.ka-before.ka)<0.1&&Math.abs(now.kb-before.kb)<0.1,`${loc}: the base stays`);
   ok(Math.abs(now.fa-before.fa+100)<0.1,`${loc}: only the build-up moves (${before.fa} → ${now.fa})`);
  }
  if(loc==='fa')ok(Math.abs(now.ka-before.ka-100)<0.1&&Math.abs(now.fb-before.fb-100)<0.1,'fa: the finished face stays, the inner part moves');
  if(loc==='c')ok(Math.abs(now.fa-before.fa+50)<0.1&&Math.abs(now.fb-before.fb-50)<0.1,'c: the axis stays');
  // смена основы 200 → 300 при привязке по наружной грани основы: грань основы под наростом на месте
  if(loc==='ka'){const b=wallBaseOf(t);t.layers[b.i0].th=300;tcache.delete(t.id);syncWalls();documentState.docVer++;
   ok(w.th===400&&Math.abs(plane(w,locOffT(t,'ka'))-before.ka)<0.1&&Math.abs(plane(w,200)-now.fa)<0.1,'ka: the base grows inwards, the build-up stays')}
  console.log(loc,'ok');
 }
 // старый проект: стена с привязкой по грани несущего слоя, смещение линии записано по прежнему правилу — не двигается
 S.ents.length=0;documentState.docVer++;
 const tm=mkT();
 const wo=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:400,h:2700,z:0,wt:tm.id,loc:'ka',layer:'Стены'});
 wo.ro=187.5;const a0=JSON.stringify([wo.a,wo.b]);
 xMigrate();
 ok(JSON.stringify([wo.a,wo.b])===a0,'an old wall does not move on opening '+JSON.stringify([wo.a,wo.b]));
 ok(Math.abs(wo.ro-0)<0.01,'the offset of its line is rewritten by the new rule '+wo.ro);
 // …а дальше привязка работает по новому правилу: основа на месте
 const kb0=plane(wo,-200);setBuildup(tm,'a',{th:100,n:1,p:'ps50'});syncWalls();documentState.docVer++;
 ok(Math.abs(plane(wo,-150)-kb0)<0.1,'after the migration the base stays');
 // стена конструктора без кладки (перегородка) — правило прежнее: каркас и есть несущий слой
 const tp={id:'wt_ws2pp',kind:'custom',auto:true,layers:JSON.parse(JSON.stringify(CTPL.part1.layers))};S.wtypes.push(tp);
 ok(Math.abs(locOffT(tp,'ka')-locOffT(tp,'ka',undefined,true))<1e-9&&Math.abs(locOffT(tp,'ka')-37.5)<0.01,'a partition keeps its core '+locOffT(tp,'ka'));
 const tg=S.wtypes.find(x=>x.id==='wt_gb');ok(Math.abs(locOffT(tg,'ka')-90)<0.01,'a layered wall keeps its core');
 // дверь: коробка в плоскости нароста (по умолчанию) — на всю толщину 400; в основе — в кладке 200, со стороны нароста откос
 S.ents.length=0;documentState.docVer++;
 const td=mkT();
 const wd=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:400,h:2700,z:0,wt:td.id,layer:'Стены'});
 const d=addEnt({type:'door',host:wd.id,t:2000,w:900,h:2100,layer:'Двери',cfg:defDoorCfg()});
 syncWalls();documentState.docVer++;
 let M=doorModel(d);const n=wallInfo(wd).n;const yOf=p=>(p.x-wd.a.x)*n.x+(p.y-wd.a.y)*n.y;
 ok(M.T===400&&M.seat.comp&&M.seat.a===0&&M.seat.b===0,'seat face: T '+M.T);
 ok(Math.abs(yOf(M.Wp(0,0))-200)<0.01&&M.casA&&M.casB,'frame in the plane of the build-up, both casings');
 ok(!M.ext||Math.abs(M.ext.width-(M.T+(M.ext.width-400)))<1e-6,'extension over the whole thickness');
 const ew=M.ext?M.ext.width:null;
 d.cfg.seat='core';documentState.docVer++;
 M=doorModel(d);
 ok(M.T===200&&M.seat.a===200&&M.seat.b===0,'seat core: T '+M.T+' '+JSON.stringify(M.seat));
 ok(Math.abs(yOf(M.Wp(0,0))-0)<0.01,'frame face on the face of the base '+yOf(M.Wp(0,0)));
 ok(Math.abs(yOf(M.Wp(0,-M.T))-(-200))<0.01,'the far face of the base');
 ok(!M.casA&&M.casB,'no casing inside the reveal of the build-up, the casing of the base side stays');
 if(ew!=null)ok(M.ext&&Math.abs(ew-M.ext.width-200)<0.01,'extension only across the base '+ew+' → '+(M.ext&&M.ext.width));
 // дверь открывается на другую сторону: коробка у грани основы со стороны Б, нарост позади
 d.flip=true;documentState.docVer++;M=doorModel(d);
 ok(M.T===200&&M.seat.a===0&&M.seat.b===200&&M.casA&&!M.casB&&Math.abs(yOf(M.Wp(0,0))-(-200))<0.01,'flipped door in the base '+JSON.stringify(M.seat));
 // обычная стена: выбор «в основе» ничего не меняет
 const wg=addEnt({type:'wall',a:P(0,3000),b:P(4000,3000),th:200,h:2700,z:0,wt:'wt_gb',layer:'Стены'});
 const dg=addEnt({type:'door',host:wg.id,t:2000,w:900,h:2100,layer:'Двери',cfg:{...defDoorCfg(),seat:'core'}});
 documentState.docVer++;const Mg=doorModel(dg);
 ok(Mg.T===200&&!Mg.seat.comp&&Mg.seat.a===0,'a plain wall ignores the seat');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
