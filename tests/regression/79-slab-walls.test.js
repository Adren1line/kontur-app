setTimeout(()=>{try{
 // a slab drawn along the inner faces is built out to the far faces of the walls (half of a wall shared with another slab)
 const OX=9100000,W=t=>ensureLayer('Стены');
 const wall=(a,b,th)=>addEnt({type:'wall',a,b,th,h:2700,z:0,wt:S.wtypes[0].id,layer:W()});
 // two rooms 4000×3000 and 3000×3000, outer walls 300, the partition 120 at x=4000
 wall(P(OX,0),P(OX+7000,0),300);wall(P(OX+7000,0),P(OX+7000,3000),300);wall(P(OX+7000,3000),P(OX,3000),300);wall(P(OX,3000),P(OX,0),300);wall(P(OX+4000,0),P(OX+4000,3000),120);
 const s1=addEnt({type:'slab',pts:[P(OX+150,150),P(OX+3940,150),P(OX+3940,2850),P(OX+150,2850)],th:200,z:-80,layer:ensureLayer('Перекрытия')});
 const o1=slabOutline(s1).map(p=>[Math.round(p.x-OX),Math.round(p.y)]);console.log('alone',JSON.stringify(o1));
 if(o1[0][0]!==-150||o1[0][1]!==-150||o1[1][0]!==4060)throw new Error('alone '+JSON.stringify(o1));
 const s2=addEnt({type:'slab',pts:[P(OX+4060,150),P(OX+6850,150),P(OX+6850,2850),P(OX+4060,2850)],th:200,z:-80,layer:ensureLayer('Перекрытия')});
 const o1b=slabOutline(s1).map(p=>[Math.round(p.x-OX),Math.round(p.y)]),o2=slabOutline(s2).map(p=>[Math.round(p.x-OX),Math.round(p.y)]);console.log('shared',JSON.stringify(o1b),JSON.stringify(o2));
 if(o1b[1][0]!==4000||o2[0][0]!==4000||o2[1][0]!==7150)throw new Error('shared');
 // a free slab edge (no wall) stays
 const s3=addEnt({type:'slab',pts:[P(OX+20000,0),P(OX+21000,0),P(OX+21000,1000)],th:200,z:-80,layer:ensureLayer('Перекрытия')});if(slabOutline(s3)!==s3.pts)throw new Error('free');
 }catch(err){console.log('ERR',err.stack)}},120);
setTimeout(()=>{try{
 // the footprint of the walls: along the outer faces
 const OX=9100000;S.ents=S.ents.filter(e=>e.type!=='wall'||e.a.x>=OX-1000);documentState.docVer++;const fp=wallsFootprint();
 const xs=fp.map(p=>Math.round(p.x-OX)),ys=fp.map(p=>Math.round(p.y));console.log('footprint',fp.length,'x',Math.min(...xs),Math.max(...xs),'y',Math.min(...ys),Math.max(...ys));if(fp.length!==4||Math.min(...xs)!==-150||Math.max(...xs)!==7150||Math.max(...ys)!==3150)throw new Error('footprint');console.log('ALL OK')
}catch(err){console.log('ERR2',err.stack)}},300);
