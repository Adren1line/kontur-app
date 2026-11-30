setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 view.k=0.1;const z=S.ents.find(e=>e.type==='floorz'&&e.pts.length>2);
 // a piece of furniture / a dimension inside the floor is picked over it; empty floor still picks the floor
 const inner=S.ents.find(e=>e.type==='inst'&&inPoly(e.p,z.pts))||S.ents.find(e=>(e.type==='kitchen'||e.type==='cab')&&inPoly(e.p||e.a||z.pts[0],z.pts));
 const t=addEnt({type:'text',p:polyCentroid(z.pts),s:'Проверка',h:300,rot:0,layer:'Текст'});
 const sp=w2s(add(t.p,P(50,100)));const hit=pickEnt(sp.x,sp.y);console.log('over text inside the floor:',hit&&hit.type);
 if(!hit||hit.type!=='text')throw new Error('text under the floor not picked: '+(hit&&hit.type));
 S.ents.splice(S.ents.indexOf(t),1);documentState.docVer++;
 // an empty spot of the floor
 const L=z.pts;let q=null;for(let i=0;i<200&&!q;i++){const c=P(L[0].x+(L[2].x-L[0].x)*Math.random(),L[0].y+(L[2].y-L[0].y)*Math.random());const s2=w2s(c);const h=pickEnt(s2.x,s2.y);if(h===z)q=c;}
 console.log('empty floor picks the floor:',!!q);if(!q)throw new Error('floor not pickable');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
