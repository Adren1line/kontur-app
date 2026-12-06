setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 const n0=S.ents.filter(e=>e.type==='floorz').length;
 // contour mode: the first click inside a room is a corner, not the room fill
 mkFloorZ.mode='contour';let c=mkFloorZ();if(!c.bar||c.bar().length!==2)throw new Error('bar');
 for(const q of [P(5000,2000),P(6000,2000),P(6000,3000),P(5000,3000)])if(c.onPoint(q)==='end')throw new Error('filled instead of contour');
 c.onEnter();const z=S.ents.filter(e=>e.type==='floorz');console.log('contour floor',z.length-n0,z[z.length-1].pts.length);
 if(z.length!==n0+1||z[z.length-1].pts.length!==4)throw new Error('contour floor');
 // fill mode still fills on one click
 mkFloorZ.mode='fill';c=mkFloorZ();if(c.onPoint(P(1500,1500))!=='end')throw new Error('fill');
 // ceiling command bar
 const cc=CMDS.ceil.m();if(!cc.bar||cc.bar().length!==3)throw new Error('ceiling bar');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
