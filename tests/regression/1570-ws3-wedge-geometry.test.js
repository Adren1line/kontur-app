// Клиновидная стена (ws3, п.1): две толщины — в начале и в конце; w.th остаётся толщиной типа, линия привязки держит
// выбранную грань / ось, клин уходит в другую сторону. Контур стены (план, привязки, 3D) — по фактическим граням; угол и
// Т-стык соседних стен подрезаются по наклонной грани; старая стена без w.tp — как была; дуговая и каркасная — запрет.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const near=(a,b,e=0.05)=>Math.abs(a-b)<=e;
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t=S.wtypes.find(x=>x.kind==='layers'&&wallBaseOf(x));ok(t,'a type of layers with masonry');
 const th=computeType(t).total,h=th/2;
 const mk=(a,b,o)=>addEnt({type:'wall',a,b,th,h:2700,z:0,wt:t.id,layer:'Стены',...o});
 const w=mk(P(0,0),P(4000,0),{loc:'fa'});
 syncWalls();documentState.docVer++;
 const rect0=JSON.stringify(wallInfo(w).poly);
 ok(wallTaper(w)===null&&wallThAt(w,1000)===th,'an ordinary wall is not a wedge');
 ok(taperFields(w).length===2&&fieldGet(w,'tw0')===th&&fieldGet(w,'tw1')===th,'fields of the wedge '+fieldGet(w,'tw0'));
 // толщина в конце + 60: поле панели пишет клин в основу
 fieldSet(w,'tw1',String(th+60));documentState.docVer++;
 ok(w.tp&&w.tp.c&&w.tp.c[0]===0&&w.tp.c[1]===60,'tp '+JSON.stringify(w.tp));
 ok(w.th===th,'w.th stays the thickness of the type');
 ok(near(wallThAt(w,0),th)&&near(wallThAt(w,4000),th+60)&&near(wallThAt(w,2000),th+30),'thickness by the place');
 // привязка «чистовая грань наружная»: грань А на месте, клин уходит в сторону Б
 let F0=wallFacesAt(w,0),F1=wallFacesAt(w,4000);
 ok(near(F0.ya,h)&&near(F1.ya,h)&&near(F0.yb,-h)&&near(F1.yb,-h-60),'fa: face A held '+JSON.stringify([F0,F1]));
 let pl=wallInfo(w).poly;
 const has=(pl_,x,y,e=0.6)=>pl_.some(p=>Math.abs(p.x-x)<=e&&Math.abs(p.y-y)<=e);
 ok(pl.length===4&&has(pl,0,h)&&has(pl,4000,h)&&has(pl,0,-h)&&has(pl,4000,-h-60),'outline of the wedge '+JSON.stringify(pl));
 ok(XT.wall.dist(w,P(3900,-h-50))===0&&XT.wall.dist(w,P(100,-h-50))!==0,'picking follows the wedge');
 ok(XT.wall.keys(w).some(k=>near(k.p.x,4000)&&near(k.p.y,-h-60)),'snap point on the corner of the wedge');
 // ось: клин на обе стороны поровну
 w.loc='c';w.ro=0;documentState.docVer++;
 F1=wallFacesAt(w,4000);ok(near(F1.ya,h+30)&&near(F1.yb,-h-30),'c: both faces '+JSON.stringify(F1));
 // чистовая грань внутренняя: грань Б на месте
 w.loc='fb';w.ro=-h;documentState.docVer++;
 F0=wallFacesAt(w,0);F1=wallFacesAt(w,4000);ok(near(F0.yb,-h)&&near(F1.yb,-h)&&near(F1.ya,h+60),'fb: face B held');
 // грань несущего слоя: основа держится своей гранью, наружные слои постоянной толщины
 const cr=coreRangeT(t,th);
 w.loc='ka';w.ro=cr.y1;documentState.docVer++;
 F1=wallFacesAt(w,4000);ok(near(F1.ya,h)&&near(F1.yb,-h-60),'ka: the face of the core held');
 w.loc='kb';w.ro=cr.y0;documentState.docVer++;
 F1=wallFacesAt(w,4000);ok(near(F1.yb,-h)&&near(F1.ya,h+60),'kb: the other face of the core held');
 // слои: полоса основы шире у толстого конца, отделка постоянной толщины
 w.loc='fa';w.ro=h;documentState.docVer++;
 const band=wallBand(w,wallInfo(w).lp,cr.y0,cr.y1),ys=band.filter(p=>Math.abs(p[0]-4000)<1).map(p=>p[1]);
 ok(near(Math.max(...ys)-Math.min(...ys),cr.y1-cr.y0+60,0.2),'the band of the core at the thick end '+JSON.stringify(band));
 // угол: соседняя стена того же типа — стык «на ус» по наклонной грани
 const w2=mk(P(4000,0),P(4000,3000),{loc:'c'});
 // Т-стык: стена упирается в наклонную грань Б
 const w3=mk(P(2000,-2500),P(2000,0),{loc:'c'});
 syncWalls();documentState.docVer++;
 pl=wallInfo(w).poly;
 const xo=4000+h,yo=-h-60*xo/4000;
 ok(has(pl,xo,yo,1.5),'outer corner on the line of the inclined face '+JSON.stringify(pl)+' want '+xo+','+yo);
 ok(has(wallInfo(w2).poly,xo,yo,1.5),'the neighbour meets it at the same point '+JSON.stringify(wallInfo(w2).poly));
 const p3=wallInfo(w3).poly,top=p3.filter(p=>p.y>-1000).map(p=>p.y);
 ok(top.length===2&&top.every(y=>near(y,-h-30,3))&&!near(top[0],top[1],0.5),'T joint cut by the inclined face '+JSON.stringify(p3));
 // 3D: тело по фактическому контуру (вершины на наклонной грани), ключ кэша знает о клине
 ok(JSON.stringify(XT.wall.k3(w)).includes('"c":[0,60]'),'k3 knows the wedge');
 const g=XT.wall.build3(w);ok(g,'3D body');
 // ручки граней: у привязки «грань А» двигается только грань Б — по ручке на конец
 w2.host=null;S.ents=S.ents.filter(e=>e!==w2&&e!==w3);documentState.docVer++;
 const gr=taperGrips(w);
 ok(gr.length===2&&gr.every(q=>q.p.y<0),'grips on the moving face only '+JSON.stringify(gr.map(q=>q.p)));
 const ge=gr.find(q=>near(q.p.x,4000));const n=JSON.parse(JSON.stringify(w));ge.put(n,P(4000,-h-100));
 ok(n.tp.c[1]===100&&n.tp.c[0]===0,'dragging the face sets the thickness '+JSON.stringify(n.tp));
 // сброс: равные толщины — обычная стена, контур как до клина
 fieldSet(w,'tw1',String(th));documentState.docVer++;
 ok(!w.tp&&JSON.stringify(wallInfo(w).poly)===rect0,'back to the plain wall');
 // запреты: дуга, каркасная перегородка
 const wa=mk(P(0,5000),P(4000,5000),{arc:300});
 ok(/дугов/.test(setTaper(wa,'c',1,50))&&!wa.tp&&taperFields(wa).length===0,'no wedge on a curved wall');
 const kt=S.wtypes.find(x=>x.kind==='knauf');const wk=mk(P(0,8000),P(4000,8000),{wt:kt.id});
 ok(setTaper(wk,'c',1,50)!==''&&!wk.tp&&taperFields(wk).length===0,'no wedge on a framed partition');
 ok(/20 мм/.test(setTaper(w,'c',0,-5000)),'the base cannot vanish');
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
