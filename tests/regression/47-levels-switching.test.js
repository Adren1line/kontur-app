setTimeout(()=>{try{const lv2=addLevel({copyFrom:1});addEnt({type:'stair',kind:'straight',...stairDefaults(),p:P(0,0),rot:0,layer:ensureLayer('Лестницы и ограждения')});switchLevel(1,true);
 const a=xSpec().map(([t,r])=>t+':'+r.length).join(',');const b=specAllLevels(()=>xSpec()).map(([t,r])=>t+':'+r.length).join(',');console.log('cur',a.length,'all',b.length,b.includes('Лестницы'));
 const k=JSON.stringify(S.ents.map(e=>e.id));const j0=joinsAll().size;specAllLevels(()=>joinsAll());console.log('ents intact',JSON.stringify(S.ents.map(e=>e.id))===k,'joins',j0,joinsAll().size,'no __lv',!allEnts().some(e=>'__lv' in e));
 pushUndo();switchLevel(lv2.id,true);undo();console.log('after undo cur',LV().cur,'ents',S.ents.length);
 const snap=snapshot();restore(snap);console.log('restore ok',LV().list.length);console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
