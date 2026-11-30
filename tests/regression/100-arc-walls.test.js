setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const wt=S.wtypes[0].id;const W=(ax,ay,bx,by,o)=>addEnt(Object.assign({type:'wall',a:P(ax,ay),b:P(bx,by),th:200,h:2700,z:0,wt,layer:'Стены'},o||{}));
 // a room 4000×3000 whose top wall bulges out by 600
 W(0,0,4000,0);W(4000,0,4000,3000);const aw=W(4000,3000,0,3000,{arc:-600});W(0,3000,0,0);
 documentState.docVer++;
 const A=arcOf(aw);console.log('R',Math.round(A.R),'L',Math.round(A.L),'C',Math.round(A.C.x),Math.round(A.C.y));
 // the apex is at y = 3600 (bulges away from the room: left of 4000→0 is +y)
 const ap=arcPt(A,A.L/2,0);if(Math.abs(ap.y-3600)>1||Math.abs(ap.x-2000)>1)throw new Error('apex '+ap.x+','+ap.y);
 const wi=wallInfo(aw);console.log('poly pts',wi.poly.length,'L',Math.round(wi.L));
 if(wi.poly.length<30)throw new Error('outline not faceted');
 // the outer face reaches 3700, the inner one 3500
 const ys=wi.poly.map(p=>p.y);if(Math.abs(Math.max(...ys)-3700)>2)throw new Error('outer face '+Math.max(...ys));
 // joints: the corner points of the arc wall meet the side walls' faces (no gap)
 const side=wallInfo(S.ents.find(e=>e.type==='wall'&&e.a.x===4000&&e.a.y===0));
 const cornerOut=P(4100,3000+0);console.log('side poly',side.poly.map(p=>Math.round(p.x)+','+Math.round(p.y)).join(' '));
 // floor by click follows the curve
 const room=roomPolyAt(P(2000,1500));if(!room)throw new Error('no room');
 const top=Math.max(...room.map(p=>p.y));console.log('room pts',room.length,'top',Math.round(top),'area m2',(Math.abs(polyArea(room))/1e6).toFixed(2));
 if(Math.abs(top-3500)>25)throw new Error('floor does not follow the arc: '+top);
 // 3D
 const tris=entTris(aw,0);const n=tris.reduce((s,m)=>s+m.pos.length/9,0);console.log('3d tris',n);if(n<100)throw new Error('3d');
 globalThis.__arcNext&&globalThis.__arcNext();
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);

globalThis.__arcNext=()=>{
 // drawing: start, [Дуга], end, a point on the arc
 S.ents.length=0;documentState.docVer++;mkWall.loc='c';mkWall.arc=false;
 const c=mkWall();c.onPoint(P(0,0));c.onInput('дуга');c.onPoint(P(4000,0));c.onPoint(P(2000,800));c.onInput('прямая');c.onPoint(P(4000,-2000));
 const ws=S.ents.filter(e=>e.type==='wall');console.log('drawn',ws.map(w=>Math.round(w.arc||0)).join(','));
 if(ws.length!==2||Math.abs((ws[0].arc||0)-800)>2||ws[1].arc)throw new Error('arc drawing');
 // a radius instead of a point
 const c2=mkWall();c2.onPoint(P(0,5000));c2.onInput('дуга');c2.onPoint(P(3000,5000));c2.onValue(-2000);
 const w2=S.ents.filter(e=>e.type==='wall').pop();console.log('by radius R',Math.round(arcOf(w2).R));if(Math.abs(arcOf(w2).R-2000)>1)throw new Error('radius');
 // nothing mounted on a curved wall; finishing along it is allowed
 documentState.docVer++;
 if(nearestWallFace(P(2000,700),600))throw new Error('device hosts on arc');
 if(!nearestWallFace(P(2000,700),600,true))throw new Error('moulding cannot find arc');
 const d=addEnt({type:'door',host:ws[1].id,t:800,w:800,h:2000,sill:0,layer:'Двери'});
 fieldSet(ws[1],'arc','500');if(ws[1].arc)throw new Error('bent a wall with a door');
 S.ents.splice(S.ents.indexOf(d),1);
 // a flexible moulding on the arc wall
 const m=moldingAt(P(2000,700),'two');m.id=S.nextId++;S.ents.push(m);documentState.docVer++;
 const mt=entTris(m,0);console.log('moulding tris',mt.reduce((s,x)=>s+x.pos.length/9,0));
 const sp=[];XT.molding.spec(m,(sec,key,def,f)=>{const r={...def,q:0,ids:[]};f(r);sp.push(r.name)});if(!sp.some(n=>/гибкий/.test(n)))throw new Error('flex moulding spec');
};
