setTimeout(()=>{try{
 // solver: a known similarity is recovered from three point pairs
 const M=[[0,0],[4,0],[0,3]];const s=0.83,phi=0.6,tx=1.2,ty=-2.5;const F=M.map(([x,y])=>[s*(Math.cos(phi)*x-Math.sin(phi)*y)+tx,s*(Math.sin(phi)*x+Math.cos(phi)*y)+ty]);
 const R=arSolve(M,F);console.log('solve s',R.s.toFixed(4),'phi',R.phi.toFixed(4),'t',R.tx.toFixed(3),R.ty.toFixed(3),'rms',R.rms.toExponential(1));
 if(Math.abs(R.s-s)>1e-6||Math.abs(R.phi-phi)>1e-6||Math.abs(R.tx-tx)>1e-6||R.rms>1e-6)throw new Error('solver');
 // noisy points: the error is reported
 const Fn=F.map(([x,y],i)=>[x+(i===1?0.05:0),y]);const Rn=arSolve(M,Fn);console.log('noisy rms',Rn.rms.toFixed(3));if(!(Rn.rms>0.005))throw new Error('rms');
 // anchors on the plan
 const OX=7100000;run('arpt');deliverPoint(P(OX,0));deliverPoint(P(OX+4000,0));deliverPoint(P(OX,3000));
 const A=arAnchors();console.log('anchors',A.map(a=>a.n+':'+a.p.x+','+a.p.y).join(' '));if(A.length!==3||A[0].n!=='A')throw new Error('anchors');
 run('arpt');deliverPoint(P(OX,10));deliverPoint(P(OX+4000,10));deliverPoint(P(OX,3010));console.log('re-placed, count',S.ents.filter(e=>e.type==='arpt').length);if(S.ents.filter(e=>e.type==='arpt').length!==3)throw new Error('replace');
 // GPS groundwork: 10 m north and 5 m east of A with north along +Y of the plan
 const R_=6378137,lat0=55.75,lon0=37.6;const dLat=10/(Math.PI*R_/180),dLon=5/(Math.PI*R_*Math.cos(lat0*Math.PI/180)/180);
 const g=arGeoToPlan({lat:lat0,lon:lon0,north:90},lat0+dLat,lon0+dLon,A[0].p);console.log('gps → plan',Math.round(g.x-A[0].p.x),Math.round(g.y-A[0].p.y));
 if(Math.abs(g.x-A[0].p.x-5000)>5||Math.abs(g.y-A[0].p.y-10000)>5)throw new Error('geo');
 // notes: kinds, states with history
 const n1=arNoteAdd({p:{x:OX+1000,y:1000,z:0},kind:'issue',text:'Трещина в стяжке'});const n2=arNoteAdd({p:{x:OX+2000,y:500,z:1200},kind:'info',text:'Розетка на месте'});
 console.log('notes',arNotes().length,'n1',n1.no,n1.kind,n1.state,'n2',n2.no,n2.kind,JSON.stringify(n2.state));
 if(n1.state!=='open'||n2.state!=='')throw new Error('note state');
 arNoteSet(n1.id,{state:'progress'});arNoteSet(n1.id,{state:'done'});console.log('history',n1.hist.map(h=>h.s).join(' → '));if(n1.hist.length!==3)throw new Error('history');
 // marks on the plan only while the list is open
 openArNotes();uiHooks.planOverlay();console.log('notes list open');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
