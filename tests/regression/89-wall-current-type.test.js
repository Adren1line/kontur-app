setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t2=S.wtypes.find(t=>t.id!==S.curWt&&t.id!=='wt_gb')||S.wtypes[1];
 // 1. chosen in the panel / menu → new walls are of that type
 setCurWt(t2.id,true);let c=mkWall();c.onPoint(P(0,0));c.onPoint(P(3000,0));c.onEnter();
 const w1=S.ents.filter(e=>e.type==='wall').pop();console.log('drawn with',w1.wt,t2.id);if(w1.wt!==t2.id)throw new Error('current type');
 // 2. changing a wall's type in its properties makes it the drawing type
 const t3=S.wtypes.find(t=>t.id!==t2.id);fieldSet(w1,'wt',t3.id);if(S.curWt!==t3.id)throw new Error('type from properties');
 // 3. the command started with a wall selected draws with its type and height
 const t4=S.wtypes.find(t=>t.id!==t3.id&&t.id!==t2.id)||t2;
 const ws=addEnt({type:'wall',a:P(0,2000),b:P(2000,2000),th:computeType(t4).total,h:3300,z:0,wt:t4.id,layer:'Стены'});
 S.sel=new Set([ws.id]);c=mkWall();S.sel.clear();c.onPoint(P(5000,0));c.onPoint(P(5000,3000));c.onEnter();
 const w2=S.ents.filter(e=>e.type==='wall').pop();console.log('from selected',w2.wt,w2.h);if(w2.wt!==t4.id||w2.h!==3300)throw new Error('type of the selected wall');
 // 4. [Тип] of the command does not throw; remembered for new projects
 c=mkWall();c.onInput('т');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
