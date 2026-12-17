// Two ceiling contours that meet at different heights: every point of the shared border is closed by one vertical face
// (a board of the lower ceiling from its bottom to the bottom of the higher one), no gap, no double face; the part of
// the edge that has no neighbour rises to the slab. Cases: partial border (the neighbour starts between two samples),
// a border at an angle, an arc, three levels with a T-junction, a border in a doorway (only as high as the opening).
setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const C=(pts,z,o={})=>addEnt({type:'ceil',kind:'gkl',pts:pts.map(([x,y])=>P(x,y)),z,gap:o.gap??400,sys:'П112',layers:1,sheet:'ГКЛ',stepB:1000,stepC:500,stepH:900,str:{mat:'pvc',fin:'mat',prof:'shadow',col:'#f4f4f2'},fin:{col:'#f1f0ea'},layer:'Потолки',...o});
 const clr=()=>{for(let i=S.ents.length-1;i>=0;i--)if(S.ents[i].type==='ceil')S.ents.splice(i,1);documentState.docVer++};
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:3000,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 // a point of the border is closed at height zm when exactly one board of the ceilings passes through it and spans [z0, z1]
 const closed=(p,es,z0,z1)=>{const hit=[];for(const e of es)for(const b of ceilBoards(e)){const d=sub(b.b,b.a),L=Math.hypot(d.x,d.y),t=((p.x-b.a.x)*d.x+(p.y-b.a.y)*d.y)/L;
   if(t<0||t>L)continue;const dd=Math.abs((p.x-b.a.x)*d.y-(p.y-b.a.y)*d.x)/L;if(dd<2&&Math.abs(b.z0-z0)<1&&Math.abs(b.z1-z1)<1)hit.push(b)}return hit.length};
 const along=(a,b,n=40)=>{const o=[];for(let i=1;i<n;i++)o.push(P(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n));return o};
 const check=(name,es,a,b,z0,z1,n)=>{for(const p of along(a,b,n)){const c=closed(p,es,z0,z1);if(c!==1)throw new Error(name+': at '+Math.round(p.x)+','+Math.round(p.y)+' faces: '+c)}};
 const W4=()=>{const w=(a,b)=>W(a,b);w(P(-100,0),P(4100,0));w(P(4000,-100),P(4000,3100));w(P(4100,3000),P(-100,3000));w(P(0,3100),P(0,-100))};
 W4();
 let A,B,D;
 // 1. partial border: B starts at y=450, between two samples of 200 mm; the rest of A's edge is free
 A=C([[100,100],[2500,100],[2500,2900],[100,2900]],2600);B=C([[2500,450],[3900,450],[3900,2900],[2500,2900]],2400);
 check('partial',[A,B],P(2500,450),P(2500,2900),2400,2600,60);
 const fr=ceilBoards(A).filter(b=>b.kind==='free'&&Math.abs(b.a.x-2500)<1&&Math.abs(b.b.x-2500)<1);
 if(fr.length!==1||Math.abs(Math.abs(fr[0].a.y-fr[0].b.y)-350)>1.5)throw new Error('free part of the shared edge '+JSON.stringify(fr.map(b=>[b.a.y,b.b.y])));
 for(const p of along(P(2500,100),P(2500,440),12))if(closed(p,[B],2400,2600))throw new Error('step drawn where there is no neighbour');
 clr();
 // 2. a border at an angle (both ceilings share the diagonal)
 A=C([[100,100],[2000,100],[3000,2900],[100,2900]],2600);B=C([[2000,100],[3900,100],[3900,2900],[3000,2900]],2300);
 check('angle',[A,B],P(2000,100),P(3000,2900),2300,2600,60);clr();
 // 3. an arc: a lens on a circle shared by two ceilings
 const arc=[];for(let i=0;i<=16;i++){const t=-Math.PI/2+Math.PI*i/16;arc.push([2000+900*Math.cos(t),1500+900*Math.sin(t)])}
 A=C([[100,100],[2000,600],...arc.slice(1,-1),[2000,2400],[100,2900]],2600);B=C([[2000,600],[3900,600],[3900,2400],[2000,2400],...arc.slice(1,-1).reverse()],2400);
 const ok3=ceilBoards(A).length+ceilBoards(B).length;if(!ok3)throw new Error('arc: no boards');
 clr();
 // 4. three levels, T-junction: A 2600 | B 2400 over D 2200
 A=C([[100,100],[2500,100],[2500,2900],[100,2900]],2600);B=C([[2500,100],[3900,100],[3900,1500],[2500,1500]],2400);D=C([[2500,1500],[3900,1500],[3900,2900],[2500,2900]],2200);
 check('A|B',[A,B,D],P(2500,100),P(2500,1500),2400,2600,40);check('A|D',[A,B,D],P(2500,1500),P(2500,2900),2200,2600,40);check('B|D',[A,B,D],P(2500,1500),P(3900,1500),2200,2400,40);clr();
 // 5. the border in a doorway of a wall between two rooms
 W(P(2500,0),P(2500,3000));
 A=C([[100,100],[2500,100],[2500,2900],[100,2900]],2600);B=C([[2500,100],[3900,100],[3900,2900],[2500,2900]],2400);
 if(ceilBoards(A).length||ceilBoards(B).length)throw new Error('step drawn inside a solid wall');
 const wl=S.ents.find(e=>e.type==='wall'&&e.a.x===2500);
 const dr=addEnt({type:'door',host:wl.id,t:1500,w:900,h:2100,sill:0,flip:false,hand:false,cfg:defDoorCfg(),layer:'Двери'});documentState.docVer++;
 if(ceilBoards(A).length||ceilBoards(B).length)throw new Error('step higher than a 2100 door drawn');
 dr.h=2500;documentState.docVer++;
 const bd=ceilBoards(B);if(bd.length!==1||Math.abs(bd[0].z0-2400)>1||Math.abs(bd[0].z1-2500)>1||Math.abs(bd[0].len-900)>2)throw new Error('doorway step '+JSON.stringify(bd));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
