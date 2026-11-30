setTimeout(()=>{try{
 // wall chain with switching location mid-chain
 mkWall.loc='fa';startCmd('wall');deliverPoint(P(0,30000));deliverPoint(P(4000,30000));commandsState.cmd.setLoc('fb');deliverPoint(P(4000,33000));commandsState.cmd.setLoc('c');deliverPoint(P(0,33000));if(commandsState.cmd)finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const ws=S.ents.filter(e=>e.type==='wall').slice(-3);console.log('chain',ws.map(w=>`${Math.round(w.a.x)},${Math.round(w.a.y)}->${Math.round(w.b.x)},${Math.round(w.b.y)} ${w.loc}`).join(' | '));
 // ctx menu content during command
 startCmd('wall');showCtx(10,10,P(0,0));const html=document.querySelector('#ctxmenu').innerHTML;console.log('ctx in wall', typeof html==='string'?html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,300):'(mock)');endCmd();
 console.log('opts',cmdOptions&&'fn');
 // clipboard
 S.sel=new Set([ws[0].id]);clipCopy(false);const n0=S.ents.length;clipPaste(P(10000,40000));console.log('paste added',S.ents.length-n0,'sel',S.sel.size);
 const w=S.ents.find(e=>e.type==='wall'&&hosted(e.id).length);S.sel=new Set([w.id]);clipCopy(false);const n1=S.ents.length;clipPaste(P(50000,50000));const added=S.ents.slice(n1);console.log('paste wall+openings',added.map(e=>e.type+(e.host?'@'+e.host:'')).join(','),'new wall id',added[0].id);
 dupSel();selectSimilar();console.log('similar',S.sel.size);
 clipCopy(true);console.log('cut ok',S.sel.size);
 // side editor
 S.sel=new Set([w.id]);updateProps();console.log('side ok');
 openWT(w.wt);renderWT();console.log('dlg ok');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
