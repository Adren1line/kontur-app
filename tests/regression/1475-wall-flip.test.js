// Стены как в Revit (ws1), п.9: переворот готовой стены (flipWall / flipSelWalls) — вокруг линии привязки; концы,
// отделка сторон fa↔fb, стыки концов ja↔jb, зоны отделки, двери / окна / проёмы / ниши / розетки остаются на своих
// местах в комнате (Revit: двери и окна не переворачиваются вместе со стеной); стык угла сохраняется.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;S.ceil=2700;documentState.docVer++;
 S.wtypes=defaultWallTypes();
 const RED={k:'paint',ral:'RAL 3012',col:'#c6846d'},WH=defFin();
 // угол: w1 (0,0)→(5000,0), w2 (5000,0)→(5000,4000), привязка w1 — наружная чистовая грань
 setCurWt('wt_gb300o',true);mkWall.loc='fa';mkWall.flip=false;mkWall.chain=true;mkWall.off=0;
 const c=mkWall();c.onPoint(P(0,0));c.onPoint(P(5000,0));c.onPoint(P(5000,4000));c.onEnter();
 const [w1,w2]=S.ents.filter(e=>e.type==='wall');
 w1.fa=RED;w1.fb=WH;w1.ja='butt';
 const n0=wallInfo(w1).n;
 const plane=(w,y)=>{const n=wallInfo(w).n;return P(w.a.x+n.x*y,w.a.y+n.y*y)};
 const fa0=plane(w1,w1.th/2);   // линия привязки — наружная грань
 const door=addEnt({type:'door',host:w1.id,t:1200,w:900,h:2100,flip:false,hand:false,layer:'Двери'});
 const win=addEnt({type:'window',host:w1.id,t:3500,w:1200,h:1400,sill:900,flip:false,layer:'Окна'});
 const nic=addEnt({type:'wniche',host:w1.id,side:-1,t:2400,w:400,h:600,z:900,layer:'Стены'});
 const so=addEnt({type:'dev',kind:'sock1',p:P(2500,-450),rot:0,z:300,group:2,layer:'Электрика'});
 w1.zones=[{id:'z1',side:-1,x0:100,x1:900,z0:0,z1:1200,k:'tile',col:'#fff',th:10}];
 changed();
 ok(so.host===w1.id&&so.hs===-1,'socket on the side Б of w1 '+so.host+' '+so.hs);
 const L=dist(w1.a,w1.b);
 const dc0=opInfo(door).c,wc0=opInfo(win).c,sp0={...so.p},soRot=so.rot;
 // дверь: сторона открывания и петли в мире
 const doorSide=e=>{const I=opInfo(e);return mul(I.wi.n,e.flip?-1:1)};
 const hingeAt=e=>{const I=opInfo(e);return add(I.w.a,mul(I.wi.u,I.t+(e.hand?1:-1)*e.w/2))};
 const ds0=doorSide(door),hg0=hingeAt(door);
 // переворот (пробел при выделенной стене)
 S.sel=new Set([w1.id]);ok(flipSelWalls()===1,'flipped one');S.sel.clear();changed();
 const n1=wallInfo(w1).n;
 ok(n1.x*n0.x+n1.y*n0.y<-0.99,'the outer side is on the other side');
 ok(dist(plane(w1,w1.th/2),fa0)<0.1||Math.abs((plane(w1,w1.th/2).y)-fa0.y)<0.1,'the location line (the outer face) stays: '+JSON.stringify([fa0,plane(w1,w1.th/2)]));
 ok(w1.fa===WH&&w1.fb===RED,'finishes swapped fa↔fb');
 ok(w1.jb==='butt'&&w1.ja===undefined,'end joints swapped');
 ok(w1.zones[0].side===1&&w1.zones[0].x0===Math.round(L-900)&&w1.zones[0].x1===Math.round(L-100),'zone kept in the room '+JSON.stringify(w1.zones[0]));
 ok(dist(opInfo(door).c,dc0)<0.1+Math.abs(w1.th),'door stays along the wall');
 ok(Math.abs(opInfo(door).c.x-dc0.x)<0.1&&Math.abs(opInfo(win).c.x-wc0.x)<0.1,'door / window at the same place along the wall');
 const ds1=doorSide(door),hg1=hingeAt(door);
 ok(ds1.x*ds0.x+ds1.y*ds0.y>0.99,'door swings to the same side of the room');
 ok(Math.abs(hg1.x-hg0.x)<0.1,'door hinges at the same end');
 ok(nic.side===1&&Math.abs(nic.t-(L-2400))<0.1,'niche on the same face of the room');
 ok(so.host===w1.id&&Math.abs(so.p.x-sp0.x)<0.5,'socket at the same place along the wall '+JSON.stringify([sp0,so.p]));
 ok(so.p.y<=0.5&&Math.abs(Math.cos(so.rot-soRot)-1)<1e-6,'socket on the face toward the same room (below the wall), same facing '+so.p.y);
 // стык угла сохранился (конец w1 у начала w2)
 ok(Math.min(dist(w1.a,w2.a),dist(w1.b,w2.a))<0.5,'corner joint kept '+JSON.stringify([w1.a,w1.b,w2.a]));
 // повторный переворот возвращает всё как было
 S.sel=new Set([w1.id]);flipSelWalls();S.sel.clear();changed();
 ok(dist(plane(w1,w1.th/2),fa0)<0.1&&w1.fa===RED&&door.flip===false&&door.hand===false&&nic.side===-1,'double flip = identity');
 // дуговая стена по оси: переворот не меняет её контур
 const wa=addEnt({type:'wall',a:P(0,8000),b:P(4000,8000),arc:600,th:200,h:2700,z:0,wt:'wt_gb',loc:'c',layer:'Стены'});changed();
 const cen=w=>{const q=wallInfo(w).poly;return P(q.reduce((s,p)=>s+p.x,0)/q.length,q.reduce((s,p)=>s+p.y,0)/q.length)};
 const ca=cen(wa);flipWalls([wa]);changed();ok(wa.arc===-600&&dist(cen(wa),ca)<1,'arc wall: same outline '+JSON.stringify([ca,cen(wa)]));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
