setTimeout(()=>{try{const w=S.ents.find(w=>w.type==='wall');const wi=wallInfo(w);const pl=placeOnWall(add(w.a,mul(wi.u,1600)),'wall');const out={};
 const e=addEnt({type:'fix',kind:'manifold',p:pl.p,rot:pl.rot,host:pl.host,z:0,cfg:mfDefault('water','plumber'),layer:ensureLayer('Сантехника')});const c=mfCfg(e);
 c.lines.push(mfNewLine(c,'hvs'));c.lines.push(mfNewLine(c,'gvc'));c.lines[0].outs[0].chain.unshift(mfc('gauge',{rot:90}));c.lines[0].inlet[1].rot=180;c.lines[0].inlet.push(mfc('tee',{rot:90}));
 let g=mfLay(e);console.log('lines',c.lines.map(L=>PSYS[L.sys].n).join(','),'clash',mfClash(e).map(x=>x.msg).join(' // ')||'none','ports',mfPorts(e).length);
 const mb=MB();FIXK.manifold.build(mb,e);out.multi=mb.meshes().map(m=>({pos:Array.from(m.pos),color:m.color,op:m.op}));
 c.pipes=[{id:'x',sys:'hvs',d:16,pts:[g.conns.find(q=>q.key==='out:'+c.lines[2].id+':'+c.lines[2].outs[0].id).p,[0,0,0]],rb:null,ra:'out:'+c.lines[2].id+':'+c.lines[2].outs[0].id}];c.pipes[0].pts[1]=[c.pipes[0].pts[0][0],c.pipes[0].pts[0][1],c.pipes[0].pts[0][2]-300];
 c.lines.splice(0,1);g=mfLay(e);const np=g.conns.find(q=>q.key===c.pipes[0].ra);console.log('after deleting line 0: pipe start follows',JSON.stringify(c.pipes[0].pts[0].map(Math.round)),JSON.stringify(np.p.map(Math.round)));
 const ids=MB();mfBuild(ids,e,{ids:true});console.log('rot tags ok',ids.meshes().some(m=>/@/.test(m.tag||'')));
 require('fs').writeFileSync('mf4_mesh.json',JSON.stringify(out));console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
