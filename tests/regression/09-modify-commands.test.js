setTimeout(()=>{try{
 const E=o=>addEnt(o);const run=(name,pts,ins=[])=>{startCmd(name);for(const x of ins){if(typeof x==='number')finishIf(commandsState.cmd.onValue(x));else finishIf(commandsState.cmd.onInput(x))}for(const p of pts){if(!commandsState.cmd)break;deliverPoint(p)}if(commandsState.cmd)finishIf(commandsState.cmd.onEnter?commandsState.cmd.onEnter():'end');if(commandsState.cmd)endCmd()};
 const n0=S.ents.length;
 // pline with arc
 startCmd('pline');deliverPoint(P(0,-3000));deliverPoint(P(1000,-3000));finishIf(commandsState.cmd.onInput('д'));deliverPoint(P(1000,-2000));finishIf(commandsState.cmd.onInput('от'));deliverPoint(P(0,-2000));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const pl=S.ents[S.ents.length-1];console.log('pline b',JSON.stringify(pl.b),'len',Math.round(prims(pl).reduce((a,q)=>a+primLen(q),0)));
 // rounded pline
 startCmd('pline');finishIf(commandsState.cmd.onInput('ск'));finishIf(commandsState.cmd.onValue(200));deliverPoint(P(2000,-3000));deliverPoint(P(3000,-3000));deliverPoint(P(3000,-2000));finishIf(commandsState.cmd.onInput('з'));if(commandsState.cmd)endCmd();
 const rp=S.ents[S.ents.length-1];console.log('rounded',rp.pts.length,JSON.stringify(rp.b.map(x=>+x.toFixed(3))),'closed',rp.closed,'area',Math.round(plineArea(rp)/1e3));
 // arcs variants
 for(const m of ['3p','sce','sca','cse','sed']){startCmd('arc',mkArc(m));deliverPoint(P(5000,-3000));deliverPoint(P(5500,-2500));if(commandsState.cmd&&m==='sca'){finishIf(commandsState.cmd.onValue(90))}else if(commandsState.cmd)deliverPoint(P(6000,-3000));if(commandsState.cmd)endCmd();const a=S.ents[S.ents.length-1];console.log('arc',m,a.type,a.r&&Math.round(a.r))}
 startCmd('arc',mkArc('ser'));deliverPoint(P(5000,-4000));deliverPoint(P(6000,-4000));finishIf(commandsState.cmd.onValue(800));deliverPoint(P(5500,-3000));if(commandsState.cmd)endCmd();console.log('ser',Math.round(S.ents[S.ents.length-1].r));
 E({type:'line',a:P(7000,-3000),b:P(8000,-3000)});startCmd('arc',mkArc('cont'));deliverPoint(P(8500,-2500));if(commandsState.cmd)endCmd();console.log('cont',S.ents[S.ents.length-1].type,Math.round(S.ents[S.ents.length-1].r));
 // offset
 const L1=E({type:'line',a:P(0,-6000),b:P(3000,-6000)});mkOffset.d=null;startCmd('offset');finishIf(commandsState.cmd.onValue(250));deliverPoint(P(1500,-6000));deliverPoint(P(1500,-5000));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();const of=S.ents[S.ents.length-1];console.log('offset line y',of.a.y);
 startCmd('offset');finishIf(commandsState.cmd.onValue(100));deliverPoint(P(500,-3000));deliverPoint(P(500,-2500));if(commandsState.cmd)endCmd();console.log('offset pline',S.ents[S.ents.length-1].type,JSON.stringify(S.ents[S.ents.length-1].pts[0]));
 // trim: cross lines
 const h=E({type:'line',a:P(0,-8000),b:P(4000,-8000)}),v1=E({type:'line',a:P(1000,-9000),b:P(1000,-7000)}),v2=E({type:'line',a:P(3000,-9000),b:P(3000,-7000)});
 startCmd('trimx');deliverPoint(P(2000,-8000));if(commandsState.cmd)endCmd();const hs=S.ents.filter(e=>e.type==='line'&&Math.abs(e.a.y+8000)<1&&Math.abs(e.b.y+8000)<1);console.log('trim pieces',hs.map(e=>`${e.a.x}-${e.b.x}`).join(' '));
 const c=E({type:'circle',c:P(2000,-8000),r:1500});startCmd('trimx');deliverPoint(P(2000,-6500));if(commandsState.cmd)endCmd();console.log('circle->',S.ents.filter(e=>e.type==='arc'&&Math.abs(e.r-1500)<1).length);
 // extend
 const sh=E({type:'line',a:P(5000,-8000),b:P(5500,-8000)});E({type:'line',a:P(7000,-9000),b:P(7000,-7000)});startCmd('extend');deliverPoint(P(5480,-8000));if(commandsState.cmd)endCmd();console.log('extend to',S.ents.find(e=>e.type==='line'&&e.a.x===5000&&e.a.y===-8000).b.x);
 // pline trim
 const pt=E({type:'pline',pts:[P(0,-11000),P(4000,-11000),P(4000,-10000)],closed:false});E({type:'line',a:P(2000,-12000),b:P(2000,-10500)});startCmd('trimx');deliverPoint(P(1000,-11000));if(commandsState.cmd)endCmd();console.log('pline trim',S.ents.filter(e=>e.type==='pline'&&e.pts.some(p=>p.y===-10000)).map(e=>JSON.stringify(e.pts)).join(' '));
 // fillet two lines
 const f1=E({type:'line',a:P(0,-14000),b:P(2000,-14000)}),f2=E({type:'line',a:P(2000,-15000),b:P(2000,-13000)});startCmd('fillet');finishIf(commandsState.cmd.onInput('р'));finishIf(commandsState.cmd.onValue(300));deliverPoint(P(500,-14000));deliverPoint(P(2000,-14800));if(commandsState.cmd)endCmd();console.log('fillet',JSON.stringify(f1.b),JSON.stringify(f2.b),S.ents[S.ents.length-1].type);
 const g1=E({type:'line',a:P(3000,-14000),b:P(5000,-14000)}),g2=E({type:'line',a:P(5000,-15000),b:P(5000,-13000)});startCmd('chamfer');deliverPoint(P(3500,-14000));deliverPoint(P(5000,-14700));if(commandsState.cmd)endCmd();console.log('chamfer',JSON.stringify(g1.b),S.ents[S.ents.length-1].type);
 const pr=E({type:'pline',pts:[P(0,-17000),P(2000,-17000),P(2000,-16000),P(0,-16000)],closed:true});startCmd('fillet');finishIf(commandsState.cmd.onInput('п'));deliverPoint(P(1000,-17000));if(commandsState.cmd)endCmd();console.log('pline all fillet pts',pr.pts.length,(pr.b||[]).filter(x=>x).length);
 // break, explode, join
 const bl=E({type:'line',a:P(0,-19000),b:P(2000,-19000)});startCmd('break');deliverPoint(P(700,-19000));if(commandsState.cmd)endCmd();console.log('break lines',S.ents.filter(e=>e.type==='line'&&e.a.y===-19000).length);
 S.sel=new Set([pr.id]);startCmd('explode');console.log('explode ->',S.ents.slice(-8).map(e=>e.type).join(','));
 const parts=S.ents.filter(e=>(e.type==='line'||e.type==='arc')&&samplePts(e).every(p=>p.y<=-15900&&p.y>=-17100));S.sel=new Set(parts.map(e=>e.id));startCmd('join');const jn=S.ents.filter(e=>e.type==='pline').pop();console.log('join ->',jn.pts.length,'closed',jn.closed,'bulges',(jn.b||[]).filter(x=>Math.abs(x)>1e-9).length,'area',Math.round(plineArea(jn)/1e3));
 // array
 const sq=E({type:'pline',pts:[P(10000,0),P(10300,0),P(10300,300),P(10000,300)],closed:true});const cs=arrayCopies([sq],{kind:'rect',rows:2,cols:3,dx:500,dy:500});console.log('rect array',cs.length);
 console.log('polar',arrayCopies([sq],{kind:'polar',n:6,ang:360,rot:true,c:P(9000,0)}).length,'path',arrayCopies([sq],{kind:'path',n:5,fill:true,align:true,path:pl,base:P(10150,150)}).length);
 S.sel=new Set([sq.id]);startCmd('array');
 // text
 startCmd('text');deliverPoint(P(0,-22000));console.log('tedit open',!$('#tedit').hidden||'mock');
 const t=E({type:'text',p:P(0,-23000),s:'Строка 1\nСтрока 2',anno:true,ph:3.5,font:'PT Sans',bold:true,align:'center',rot:0});console.log('text box',textBoxE(t).map(p=>`${Math.round(p.x)},${Math.round(p.y)}`).join(' '));
 S.sel=new Set([t.id]);updateProps();fieldSet(t,'anno',false);console.log('anno off h',t.h);
 // views
 console.log('views',viewsList().map(v=>v.type+':'+v.name).join(' | '));openViews();renderViews();
 documentState.docVer++;render();renderSpec();for(const id of WS.map(w=>w.id))setWS(id);
 for(const e of S.ents.slice(n0)){prims(e);keyPts(e);samplePts(e);gripsOf(e);mapEnt(e,q=>add(q,P(1,1)),0.1);key3(e)}
 const js=snapshot();restore(js);console.log('ALL OK');
}catch(e){console.error('TEST ERR',e)}},300);
