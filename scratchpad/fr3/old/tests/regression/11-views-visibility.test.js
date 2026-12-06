setTimeout(()=>{try{
 init3D();sync3D(true);console.log('objs',V3.objs.size);
 const sect=S.ents.find(e=>e.type==='sect'&&e.kind!=='elev');const v={id:sect.id,type:'sect',e:sect};
 const last=()=>RENDERS[RENDERS.length-1];const gk=r=>r.filter(x=>partCat(x.part)==='gkl');
 VW.sel=sect.id;openViews(sect.id);renderViews();console.log('dbg',JSON.stringify(sect.vw),VW.sel,sect.id);vwOf(v).cats.gkl='off';RENDERS.length=0;vwPreview();console.log('sect: gkl visible',gk(last()).length,'total',last().length);
 vwOf(v).cats.gkl='ghost';vwPreview();console.log('sect ghost: gkl',gk(last()).length,'ghosted',gk(last()).filter(x=>x.ghost).length);
 vwOf(v).cats={frame:'off'};vwPreview();console.log('frame off: frame visible',JSON.stringify(last().filter(x=>partCat(x.part)==='frame')));
 // main 3D
 S.x.cats3={gkl:'off'};render3Main();console.log('main3D gkl off:',gk(last()).length,'total',last().length);S.x.cats3={};render3Main();console.log('main3D none:',last().length);
 S.x.clip=sect.id;vwOf(v).cats={ins:'off'};render3Main();console.log('main3D clip ins visible',last().filter(x=>partCat(x.part)==='ins').length);S.x.clip=null;
 // box
 startCmd('vbox');deliverPoint(P(-6000,-6000));deliverPoint(P(6000,6000));finishIf(commandsState.cmd.onValue(0));finishIf(commandsState.cmd.onValue(2800));if(commandsState.cmd)endCmd();const b=S.ents[S.ents.length-1];const vb={id:b.id,type:'v3box',e:b};
 VW.sel=b.id;renderViews();vwOf(vb).cats.gkl='off';RENDERS.length=0;vwPreview();console.log('box renders',RENDERS.length,'gkl',RENDERS.length&&gk(last()).length,'total',RENDERS.length&&last().length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
