setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const wt=S.wtypes[0].id;addEnt({type:'wall',a:P(0,0),b:P(3000,0),th:200,h:2700,z:0,wt,layer:'Стены'});
 const f=addEnt({type:'fix',kind:'sink',p:P(1000,100),rot:Math.PI,cfg:FIXK.sink.cfg(),layer:'Сантехника'});
 view.k=0.2;documentState.docVer++;
 const q=portsOf(f).find(x=>x.s==='hvs');
 const r=findSnapAt(P(q.p.x+25,q.p.y+20),null);
 console.log('snap',r&&r.k,r&&Math.round(dist(r.p,q.p)));
 if(!r||r.k!=='port'||dist(r.p,q.p)>0.5)throw new Error('no port snap');
 // can be switched off like the other snaps
 osTypes.port=false;const r2=findSnapAt(P(q.p.x+25,q.p.y+20),null);osTypes.port=true;
 if(r2&&r2.k==='port')throw new Error('port snap not switchable');
 if(!OSN.port||!OVR.port)throw new Error('registry');
 // the converter page is not in the node harness build: opening says so instead of failing
 if(typeof openConverter!=='function')throw new Error('host');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
