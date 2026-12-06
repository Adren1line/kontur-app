setTimeout(()=>{try{
 meshGroup=(m)=>({meshes:m,add(){},traverse(){},position:{set(){},z:0},rotation:{z:0},userData:{}});
 const chk=(n,g)=>{let b=0,c=0;for(const m of g.meshes)for(const v of m.pos){c++;if(!isFinite(v))b++}console.log(n,'verts',c/3,'NaN',b)};
 // 3D-like pipe with vertical riser: sewer from (0,0) z=300 horizontal then up
 startCmd('pipe',mkPipe({sys:'k',d:110,mat:'ПП серый (внутренняя)',z:150,slope:0.02}));
 const p1=P(-2000,1000);p1.z=150;commandsState.cmd.onPoint(p1);commandsState.cmd.onPoint(P(-1000,1000));const v=P(0,0);v.z=600;v.vert=true;commandsState.cmd.onPoint(v);commandsState.cmd.onPoint(P(-1000,1500));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const pp=S.ents[S.ents.length-1];console.log('pts',JSON.stringify(pp.pts),'zs',pipeZ(pp).map(Math.round));const M=pipeModules(pp);console.log('verts',M.verts.map(v=>v.deg.toFixed(1)+'='+(v.els||[]).join('+')+(v.vert?'v':'')).join(' '),'runs',M.runs.map(r=>(r.vertical?'V':'H')+Math.round(r.L)+':'+r.pieces.map(x=>x.stock).join('/')).join(' '));
 chk('3d',build3(pp));documentState.docVer++;render();console.log('len3',Math.round(pipeLen3(pp)));
 // option Подъём
 startCmd('pipe',mkPipe({sys:'hvs',d:20,mat:'PPR PN20 армированный',z:300}));commandsState.cmd.onPoint(P(-1500,500));commandsState.cmd.onPoint(P(-1000,500));finishIf(commandsState.cmd.onInput('п'));finishIf(commandsState.cmd.onValue(1100));commandsState.cmd.onPoint(P(-1000,900));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const pw=S.ents[S.ents.length-1];console.log('water zs',pipeZ(pw).join(','),pipeFittings(pw).map(f=>f.name).join('; '));
 // move keeps z
 S.sel=new Set([pw.id]);transformSel(q=>add(q,P(10,0)),0,false);console.log('z kept',pw.pts.map(p=>p.z??'-').join(','));
 // wires: binding & joints
 S.elec.joints='fixture';const sw=S.ents.find(e=>e.type==='dev'&&e.kind==='sw2');const sp=S.ents.filter(e=>e.type==='dev'&&e.kind==='lspot');
 const host=S.ents.find(w=>w.type==='wire'&&w.from===sp[0].id&&w.to===sp[1].id)||S.ents.find(w=>w.type==='wire'&&w.from===sp[0].id);
 const mid_=mid(host.pts[0],host.pts[host.pts.length-1]);startCmd('wire');deliverPoint(mid_);deliverPoint(P(mid_.x,mid_.y+600));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const nw=S.ents[S.ents.length-1];console.log('branch wire sw',JSON.stringify(nw.sw),'extra',Math.round(wireExtra(nw)));
 startCmd('wire');deliverPoint(P(4400,2000));deliverPoint(sp[3].p);finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();console.log('to light sw',JSON.stringify(S.ents[S.ents.length-1].sw));
 let T=wireTopo();console.log('fixture: br',T.br.length,'jumpers',T.jumpers.size,'loop',T.lightsLoop);
 S.elec.joints='wago';documentState.docVer++;T=wireTopo();console.log('wago nodes',JSON.stringify(T.nodes.map(n=>n.ports+'/'+n.cores)),'cuts',[...T.cuts.values()]);
 const xs=xSpec().find(x=>x[0].startsWith('Электрика'));console.log(xs&&xs[1].map(r=>r.name+' '+(+r.q).toFixed(2)).join(' | '));
 issVer=-1;validate().filter(i=>byId(i.id).type==='wire'||byId(i.id).type==='dev').forEach(i=>console.log('  ',i.lvl,i.msg.slice(0,100)));
 S.sel=new Set([nw.id]);updateProps();documentState.docVer++;render();renderSpec();setWS('mep');renderWS();
 const js=snapshot();restore(js);console.log('ALL OK');
}catch(e){console.error('TEST ERR',e)}},300);
