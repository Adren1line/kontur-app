setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;S.x.screed=20;documentState.docVer++;
 addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 addEnt({type:'gbody',pts:[P(3000,200),P(3600,200),P(3600,500),P(3000,500)],mount:'floor',layer:'Конструкции'});
 documentState.docVer++;
 const run=pts=>{S.ents=S.ents.filter(e=>e.type!=='pipe');const e=addEnt({type:'pipe',sys:'hvs',mat:PMAT.water[0],d:32,ins:13,lay:'screed',z:0,pts,layer:'Сантехника'});documentState.docVer++;const out=[];screedIssues((x,l,m)=>out.push(l+': '+m));return out};
 // in the wall (chase) and in a plasterboard box: no screed message
 let r=run([P(500,0),P(2500,0)]);console.log('wall',r.length);if(r.length)throw new Error('pipe in wall: '+r[0]);
 r=run([P(3100,350),P(3500,350)]);console.log('box',r.length);if(r.length)throw new Error('pipe in box: '+r[0]);
 // along the floor of the room: the check stays
 r=run([P(500,1500),P(2500,1500)]);console.log('dbg',JSON.stringify(floorAt(P(500,1500))),S.ents.filter(e=>e.type==='pipe').length,!!pipeInWallZone(P(500,1500),20));console.log('room',r.join(' | '));if(!r.some(m=>/в стяжке/.test(m)))throw new Error('room check lost');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
