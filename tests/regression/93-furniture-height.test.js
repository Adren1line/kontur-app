setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const W=(a,b)=>addEnt({type:'wall',a,b,th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:'Стены'});
 W(P(-100,0),P(4100,0));W(P(4000,-100),P(4000,3100));W(P(4100,3000),P(-100,3000));W(P(0,3100),P(0,-100));
 // casework generator: a height chosen in the command
 let c=CMDS.casework.m();if(!c.bar||c.bar().length<4)throw new Error('casework bar');
 c.onInput('высота');if(!c.hasValue())throw new Error('ask');c.onValue(2250);
 c.onPoint(P(100,100));c.onPoint(P(2500,100));c.onEnter();const cw=S.ents.find(e=>e.type==='casework');
 console.log('casework H',cw&&cw.cfg.H);if(!cw||cw.cfg.H!==2250)throw new Error('casework height');
 c=CMDS.casework.m();c.bar()[0].a();if(mkCasework.H!==0)throw new Error('to the ceiling');
 // cabinets: a height per kind
 c=CMDS.cab.m();c.onInput('комод');c.onInput('в');c.onValue(1000);c.onPoint(P(2000,2800));
 const cb=S.ents.find(e=>e.type==='cab');console.log('cab',cb.cfg.kind,cb.cfg.h);if(cb.cfg.kind!=='commode'||cb.cfg.h!==1000)throw new Error('cab height');
 c=CMDS.cab.m();c.onPoint(P(3000,2800));const cb2=S.ents.filter(e=>e.type==='cab')[1];if(cb2.cfg.h!==1000)throw new Error('height remembered');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
