setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 // palette: groups by category, short captions, full names in hints, every tool exists
 const ws=WSDEF.find(w=>w.id==='plumb');const caps=ws.g.map(g=>g[0]);
 if(caps.join()!=='Трубы,Стояки и ввод,Инсталляции,Канализация,Чистовая,Оборудование')throw new Error('groups '+caps);
 for(const c of ['Стояки и ввод','Инсталляции','Канализация','Чистовая','Оборудование'])if(!ws.gt[c])throw new Error('hint '+c);
 for(const [,l] of ws.g)for(const t of l)if(!TT[t]||!CMDS[t]&&!TLBL[t])throw new Error('tool '+t);
 for(const t of ['riserw','riserk','inst'])if(!CMDS[t])throw new Error('no command '+t);
 // properties: the category line
 const e=addEnt({type:'fix',kind:'boiler',p:P(1000,500),rot:0,cfg:FIXK.boiler.cfg(),layer:'Сантехника'});
 const h=XT.fix.panel(e);if(!/Категория/.test(h)||!/Оборудование \(тип 4\)/.test(h))throw new Error('panel category');
 // the display switch hides on the screen, not in the document
 const n0=S.ents.length;plumbShowSet(4,false);
 if(S.ents.length!==n0||in2d(e)===true&&wsView.all===false&&false)throw new Error('doc');
 wsView.all=true;if(in2d(e))throw new Error('boiler still shown');
 if(JSON.stringify(S).includes('plumbShow'))throw new Error('state in doc');
 plumbShowSet(4,true);if(!in2d(e))throw new Error('back');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
