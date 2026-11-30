setTimeout(()=>{try{const fs=require('fs');
 const mw=S.ents.find(w=>w.type==='wall'&&typeOf(w).kind!=='knauf');const mwi=wallInfo(mw);
 // 1) flush veneer on plastered aerated concrete: chase
 mw.zones=[newZone({w:mw,wi:mwi,side:1},500,1500,0,2000,{k:'veneer',mount:'flush',sub:'Фанера',joint:'shadow',col:'#a7764a'})];changed();
 let C=zoneCalc(mw,mw.zones[0]);console.log('veneer flush on masonry: R',C.R,'chase',C.chase,C.chaseL&&C.chaseL.m,'gap',C.gap,'short',C.short,'outer',C.outer);
 const CAP=[];const _mg=meshGroup;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};wallLayers3D(mw);meshGroup=_mg;
 const z=mw.zones[0];const s=z.side;let coreIn=0,coreDeep=0;for(const m of CAP.filter(m=>/Газобетон/.test(m.tag||'')))for(let i=0;i<m.pos.length;i+=9){let cx=0,cy=0,cz=0;for(let k=0;k<3;k++){cx+=m.pos[i+k*3];cy+=m.pos[i+k*3+1];cz+=m.pos[i+k*3+2]}cx/=3;cy/=3;cz/=3;const t=dot(sub(P(cx,cy),mw.a),mwi.u),sv=dot(sub(P(cx,cy),mw.a),mwi.n);if(t>z.x0+5&&t<z.x1-5&&cz>z.z0+5&&cz<z.z1-5){coreIn++;if(s*sv<mw.th/2-15)coreDeep++}}
 console.log(' core tris in zone',coreIn,'(deep part kept:',coreDeep,') tags',[...new Set(CAP.map(m=>m.tag))].join('|').slice(0,200));
 // 2) tiles
 mw.zones=[newZone({w:mw,wi:mwi,side:1},2000,4600,0,2400,{k:'tile',col:'#e8e4dc',joint:'tile'})];changed();
 const zt=mw.zones[0];for(const [fmtv,ax,reuse,kerf] of [['300x600','auto','factory',2],['300x600','auto','reuse',2],['300x600','left','factory',2],['300x600','auto','reuse',10],['600x1200','auto','factory',3],['600x1200','auto','reuse',3],['100x100','auto','factory',2]]){const[a,b]=fmtv.split('x').map(Number);zt.tile={...tileCfg(zt),w:a,h:b,ax,reuse,kerf};const L=tileLayout(mw,zt);console.log(fmtv,ax.padEnd(6),reuse.padEnd(7),'kerf',kerf,'| full',L.full,'cuts',L.cutN,'tilesCut',L.tilesCut,'total',L.total,'order',L.order,'net',L.net.toFixed(2),'waste',(L.waste*100).toFixed(1)+'%','minCut',Math.round(L.minCut),'slivers',L.slivers,'cuts#',L.nCuts)}
 zt.tile={...tileCfg(zt),w:300,h:600,ax:'auto',reuse:'reuse',kerf:2};zt.th=zt.tile.t+zt.tile.glue;changed();
 const rows=[];const put=(m,k,init,f)=>{const r={...init,q:0,ids:[]};f(r);rows.push(r.name+' = '+(Math.round(r.q*100)/100)+' '+r.u)};zonesSpec(mw,put,null);console.log('spec\n  '+rows.join('\n  '));
 console.log('zcalc P',zoneCalc(mw,zt).P,'issues',validate().filter(x=>/Раскладка|штроба/.test(x.msg)).map(x=>x.lvl+':'+x.msg.slice(0,60)));
 // 3D tile meshes
 CAP.length=0;meshGroup=(ms,o)=>{CAP.push(...ms);return _mg(ms,o)};wallLayers3D(mw);meshGroup=_mg;
 const c=add(mw.a,mul(mwi.u,3300));fs.writeFileSync('tiles.json',JSON.stringify({m:CAP.map(m=>({pos:Array.from(m.pos,v=>Math.round(v*10)/10),nor:[],c:m.color,op:m.op,tag:m.tag||''})),c:[c.x,c.y,1200],n:[mwi.n.x,mwi.n.y]}));
 console.log('panel html ok',/целых/.test(zonesPanel(mw)));
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
