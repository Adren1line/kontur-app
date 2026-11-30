setTimeout(()=>{try{
 meshGroup=(m)=>({meshes:m,add(){},traverse(){},position:{set(){},z:0},rotation:{z:0},userData:{}});
 const chk=(n,g)=>{let b=0,c=0;for(const m of g.meshes)for(const v of m.pos){c++;if(!isFinite(v))b++}console.log(n,'verts',c/3,'NaN',b)};
 for(const p of S.ents.filter(e=>e.type==='pipe')){const M=pipeModules(p);console.log('pipe',p.sys,p.d,p.mat.split(' ')[0],'verts',M.verts.map(v=>Math.round(v.deg)+'='+(v.flex?'R'+v.R:v.els.join('+'))).join(' '),'runs',M.runs.map(r=>Math.round(r.L)+':'+r.pieces.map(x=>x.stock||Math.round(x.L)).join('/')+(r.joints.length?'j'+r.joints.length:'')).join(' '));chk(' 3d',build3(p))}
 // draw a sewer pipe with snapping: from sink port
 const sink=S.ents.find(e=>e.type==='fix'&&e.kind==='sink');const q=portsOf(sink).find(x=>x.s==='k');
 startCmd('pipe',mkPipe({sys:'k',d:50,mat:'ПП серый (внутренняя)',z:0}));deliverPoint(q.p);deliverPoint(add(q.p,P(0,600)));deliverPoint(add(q.p,P(500,1000)));deliverPoint(add(q.p,P(1300,1100)));
 commandsState.cmd.onInput('д');finishIf(commandsState.cmd.onValue(110));deliverPoint(add(q.p,P(2500,1150)));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const np=S.ents.filter(e=>e.type==='pipe').slice(-2);for(const p of np){const M=pipeModules(p);console.log('drawn',p.d,'pts',p.pts.map(x=>`${Math.round(x.x)},${Math.round(x.y)}`).join(' '),'verts',M.verts.map(v=>v.deg.toFixed(1)+'='+v.els.join('+')).join(' '));console.log('  fit',pipeFittings(p).map(f=>f.name).join('; '))}
 // PEX flexible
 const fx=np[0];fx.sys='hvs';fx.mat='Металлопластик PE-Al-PE';fx.d=16;documentState.docVer++;const Mf=pipeModules(fx);console.log('flex',Mf.verts.map(v=>'R'+v.R+' occ'+Math.round(v.occ)).join(' '));
 fx.mat='PPR PN20 армированный';fx.d=20;fx.pts=[P(0,0),P(9000,0),P(9000,500)];documentState.docVer++;console.log('ppr joints',pipeModules(fx).runs.map(r=>r.joints.length).join(','),pipeFittings(fx).map(f=>f.name).join('; '));
 // switches
 const sw=S.ents.find(e=>e.type==='dev'&&e.kind==='sw2');console.log('keys',JSON.stringify(switchKeys(sw)),'conn',switchKeys(sw).map(k=>keyConnected(sw,k.id)));
 console.log('wires sw',S.ents.filter(e=>e.type==='wire').map(w=>w.sw?w.sw.key:'-').join(' '));
 // new 3-post switch
 const n0=S.ents.length;startCmd('switch');deliverPoint(P(3000,4200));endCmd();const s3=S.ents[S.ents.length-1];s3.blk.posts=2;s3.blk.mods=['sw2','sw1'];
 startCmd('wire');deliverPoint(s3.p);deliverPoint(P(3000,3600));finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 const lanes=S.ents.slice(n0+1);console.log('lanes',lanes.map(w=>w.sw.key+'@'+w.lane).join(' '));
 const lt=S.ents.find(e=>e.type==='dev'&&e.kind==='lspot');startCmd('wire');deliverPoint(P(3000,3600));deliverPoint(lt.p);finishIf(commandsState.cmd.onEnter());if(commandsState.cmd)endCmd();
 console.log('cont key',S.ents[S.ents.length-1].sw&&S.ents[S.ents.length-1].sw.key);
 issVer=-1;validate().filter(i=>['dev'].includes(byId(i.id).type)).forEach(i=>console.log('  ',i.lvl,i.msg));
 S.sel=new Set([lanes[0].id]);updateProps();documentState.docVer++;render();renderSpec();
 const js=snapshot();restore(js);console.log('ALL OK');
}catch(e){console.error('TEST ERR',e)}},300);
