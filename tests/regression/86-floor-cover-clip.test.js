setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 // an L-shaped room away from the house (no doors next to it), several patterns
 const L_=[P(40000,0),P(48000,0),P(48000,3000),P(43000,3000),P(43000,7000),P(40000,7000)];
 const A=Math.abs(polyArea(L_));
 for(const [mat,pat,size] of [['parquet','herring','70x350'],['eng','herring','120x600'],['lam','half','193x1380'],['stone','diag','600x600'],['tile','hex','200x200']]){
  const z=addEnt({type:'floorz',pts:L_.map(p=>({...p})),pre:'lam',name:'L',ffl:0,layers:floorLayersOf('lam'),slope:{mode:'none'},cover:{mat,pat,size},layer:'Полы'});
  const R=coverLayout(z);let out=0;
  for(const pc of R.pieces)for(const p of pc.pts)if(!inPoly(p,z.pts)&&distToPoly(p,z.pts)>0.5)out++;
  // 3D: every triangle of the covering inside the room
  const mb=MB();coverMesh(z,mb,()=>0);let badT=0,nT=0;
  for(const m of mb.meshes()){if(!/Покрытие/.test(m.tag||''))continue;const p=m.pos;for(let i=0;i+8<p.length;i+=9){nT++;const c=P((p[i]+p[i+3]+p[i+6])/3,(p[i+1]+p[i+4]+p[i+7])/3);if(!inPoly(c,z.pts))badT++}}
  console.log(mat,pat,size,'pieces',R.pieces.length,'outside points',out,'area',(R.area/A).toFixed(4),'tris',nT,'outside',badT,'colours',mb.meshes().length);
  if(out||badT)throw new Error('covering outside the room: '+mat+' '+pat);
  if(R.area/A>1.0005||R.area/A<0.95)throw new Error('area '+R.area/A);
  if(mb.meshes().length>30)throw new Error('too many 3D groups '+mb.meshes().length);
  // an edit elsewhere keeps the layout
  documentState.docVer++;if(coverLayout(z)!==R)throw new Error('layout rebuilt without a change');
  z.cover.size=size==='70x350'?'90x450':size;documentState.docVer++;if(size==='70x350'&&coverLayout(z)===R)throw new Error('layout not rebuilt after a change');
  S.ents.splice(S.ents.indexOf(z),1);
 }
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
