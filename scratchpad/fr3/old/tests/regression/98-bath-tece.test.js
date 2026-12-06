setTimeout(()=>{try{window.__legacySample=false;S.ents.length=0;S.wtypes=defaultWallTypes();documentState.docVer++;
 const kt=S.wtypes.find(t=>t.kind==='knauf');const th=computeType(kt).total;
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th,h:2700,z:0,wt:kt.id,layer:'Стены'});
 // built-in bath: straight rectangular rim, GKL screen by default, outlet under the bowl
 const b=addEnt({type:'fix',kind:'bath',p:P(1000,-th/2),rot:0,cfg:FIXK.bath.cfg(),layer:'Сантехника'});
 if(b.cfg.inst!=='gkl')throw new Error('default screen');
 const hull=fixHull(b);const xs=hull.map(p=>p.x),ys=hull.map(p=>p.y);
 const W=Math.max(...xs)-Math.min(...xs),D=Math.max(...ys)-Math.min(...ys);console.log('bath plan',Math.round(W),Math.round(D));
 if(Math.abs(W-1700)>1||Math.abs(D-750)>1)throw new Error('rim not rectangular: '+W+'×'+D);
 // the corners of the rim are on the outline (sharp corners)
 const corner=LP(b,850,750);if(!hull.some(p=>dist(p,corner)<1))throw new Error('rounded corner');
 const kq=portsOf(b).find(q=>q.s==='k');console.log('outlet z',kq.z);if(kq.z<60||kq.z>200)throw new Error('outlet z');
 const sp=FIXK.bath.spec(b).map(r=>r[1]).join(' | ');console.log(sp.slice(0,300));
 for(const k of ['ПН 28×27','ПП 60×27','ГКЛВ 12,5','Плитка'])if(!sp.includes(k))throw new Error('spec lacks '+k);
 // the screen is light: one board + profile + tiles ≈ 50 mm
 const parts=entTris(b,0).map(m=>m.tag||'').join(',');
 // a vanity load on a framed wall: plasterboard only — then a TECE module behind it carries it
 const L={type:'load',host:w.id,t:2600,z:850,side:Math.sign(wallInfo(w).n.y*-1)||1,kg:60,k:'static',dir:'down',angle:0,ecc:250,n:2,s:200,id:-5,layer:'Усиления'};
 S.ents.push(L);
 const c0=loadCheck(L);console.log('without module:',c0.support,c0.verdict);
 const m=addEnt({type:'fix',kind:'tecemod',p:P(2600,-th/2),rot:0,cfg:FIXK.tecemod.cfg(),layer:'Сантехника'});
 const c1=loadCheck(L);console.log('with module:',c1.support,c1.verdict);
 if(!/TECEprofil/.test(c1.support)||!c1.ok)throw new Error('module does not carry the load');
 if(c0.ok&&/ГКЛ/.test(c0.support)===false)throw new Error('baseline');
 if(!FIXK.tecemod.spec(m).some(r=>/Модуль TECEprofil/.test(r[1])))throw new Error('module spec');
 if(portsOf(m).filter(q=>q.s==='hvs'||q.s==='gvs').length!==2)throw new Error('module water outlets');
 // reinforcement tube of TECE profile
 const r=addEnt({type:'reinf',kind:'tube',size:'TECE',orient:'v',host:w.id,t:3500,z0:0,z1:2700,side:1,fix:'slab',layer:'Усиления'});
 const out={};XT.reinf.spec(r,(sec,key,def,f)=>{out[key]=out[key]||{...def,q:0,ids:[]};f(out[key])});
 console.log('tece reinf:',Object.values(out).map(x=>x.name+' '+x.q.toFixed?.(1)).join(' | '));
 if(!out['tece-p'])throw new Error('TECE profile spec');
 if(Math.abs(tubeSec('TECE').h-33)>0)throw new Error('TECE section');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},150);
