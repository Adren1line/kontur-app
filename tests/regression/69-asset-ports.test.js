setTimeout(()=>{try{const OX=2300000;
 const a={id:'cv_test_vanity',name:'Тумба под раковину',cat:'Сантехника',meshes:[{color:[0.9,0.9,0.9],op:1,pos:new Float32Array([0,0,0,100,0,0,0,100,0])}],bbox:{min:[-400,-460,0],max:[400,0,462]},hull:[[-400,-460],[400,-460],[400,0],[-400,0]],tris:1,mount:'wall',defZ:300,
  ports:[{k:'hvs',n:'ХВС ½″',d:15,x:-80,y:-20,z:300,dir:[0,1,0]},{k:'gvs',n:'ГВС ½″',d:15,x:80,y:-20,z:300,dir:[0,1,0]},{k:'k',n:'Слив Ø50',d:50,x:0,y:-20,z:250,dir:[0,1,0]},{k:'el',n:'230 В',x:300,y:-20,z:400,dir:[0,1,0]}]};
 ASSETS.set(a.id,a);
 const e=addEnt({type:'inst',asset:a.id,p:P(OX,0),rot:Math.PI/2,z:300,layer:'Сантехника'});documentState.docVer++;
 const ps=allInstPorts();console.log('ports',ps.map(q=>q.n+'@'+Math.round(q.p.x-OX)+','+Math.round(q.p.y)+','+Math.round(q.z)).join(' | '));
 if(ps.length!==4)throw new Error('ports');
 const h=ps.find(q=>q.k==='hvs');if(Math.abs(h.p.x-OX-20)>1||Math.abs(h.p.y+80)>1||h.z!==600)throw new Error('transform');
 const q=portAt(P(h.p.x+10,h.p.y),60,'hvs');console.log('pipe snaps to',q&&q.n);if(!q||q.k!=='hvs')throw new Error('portAt');
 const qk=portAt(P(h.p.x+10,h.p.y),200,'k');console.log('sewer snaps to',qk&&qk.n);if(!qk||qk.k!=='k')throw new Error('portAt k');
 drawEnt(e,'#fff',{});
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
