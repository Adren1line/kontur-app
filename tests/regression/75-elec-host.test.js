setTimeout(()=>{try{
 // a wall device sits on the wall face and follows the wall when it gets thicker or moves
 const OX=8100000;
 const w=addEnt({type:'wall',a:P(OX,0),b:P(OX+4000,0),th:120,h:2700,z:0,wt:S.wtypes[0].id,layer:ensureLayer('Стены')});
 const pl=placeOnWall(P(OX+1500,300),'wall');console.log('place',Math.round(pl.p.x-OX),Math.round(pl.p.y),'host',pl.host===w.id);
 if(pl.host!==w.id||Math.abs(pl.p.y-60)>0.5)throw new Error('place on face');
 const d=addEnt({type:'dev',kind:'sock1',p:pl.p,rot:pl.rot,z:300,host:pl.host,ht:pl.ht,hs:pl.hs,layer:ensureLayer('Электрика')});
 // a far click: no wall → host null (in the air)
 const far=placeOnWall(P(OX+1500,2500),'wall');console.log('far host',far.host);if(far.host!=null)throw new Error('far');
 // thicker wall: the socket moves with the face
 pushUndo();w.th=200;changed();console.log('after th=200 y',d.p.y.toFixed(1));if(Math.abs(d.p.y-100)>0.5)throw new Error('thicker');
 // the wall moves 500 mm: the socket follows
 pushUndo();w.a=P(OX,500);w.b=P(OX+4000,500);changed();console.log('after move y',d.p.y.toFixed(1),'x',Math.round(d.p.x-OX));if(Math.abs(d.p.y-600)>0.5||Math.abs(d.p.x-OX-1500)>0.5)throw new Error('move');
 // the user drags the socket to the other side: it re-attaches to that face
 pushUndo();d.p=P(OX+2500,300);changed();console.log('dragged y',d.p.y.toFixed(1),'side',d.hs);if(Math.abs(d.p.y-400)>0.5||d.hs!==-1)throw new Error('drag');
 // a socket in the air is reported
 const d2=addEnt({type:'dev',kind:'sock1',p:P(OX+2000,3000),rot:0,z:300,layer:ensureLayer('Электрика')});
 const iss=[];devHostIssues((e,l,m)=>iss.push([e.id,l]));console.log('issues',JSON.stringify(iss));if(!iss.some(x=>x[0]===d2.id))throw new Error('issue');
 // the 3D wire drops inside the wall (engineered route), not on the face
 const d3=addEnt({type:'dev',kind:'sw1',p:P(OX+3500,400),rot:0,z:900,layer:ensureLayer('Электрика')});
 const wr=addEnt({type:'wire',pts:[d.p,d3.p],from:d.id,to:d3.id,method:'wall',cable:'ВВГнг-LS 3×2,5',group:1,layer:ensureLayer('Электрика')});
 const R=wireRoute(wr);const yIn=R.pts3.filter(p=>Math.abs(p[2]-300)<40).map(p=>p[1]);console.log('route pts',R.pts3.length,'drop y',yIn.map(v=>v.toFixed(0)).join(','));
 if(!yIn.length||yIn.some(y=>y<=400.5&&y>=399.5))throw new Error('drop on face');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
