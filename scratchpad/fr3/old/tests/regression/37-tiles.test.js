setTimeout(()=>{try{const mw=S.ents.find(w=>w.type==='wall'&&typeOf(w).kind!=='knauf');const mwi=wallInfo(mw);
 mw.zones=[newZone({w:mw,wi:mwi,side:1},2000,3000,0,1000,{k:'tile',col:'#eee'})];const z=mw.zones[0];
 for(const [reuse,kerf,ax,ay] of [['factory',2,'left','bottom'],['reuse',2,'left','bottom'],['factory',0,'left','bottom'],['reuse',0,'left','bottom'],['factory',2,'center','center'],['reuse',2,'center','center']]){z.tile={...tileCfg(z),w:300,h:300,ori:'v',reuse,kerf,ax,ay,waste:0};const L=tileLayout(mw,z);console.log(reuse.padEnd(7),'kerf',kerf,ax.padEnd(6),'| pieces',L.pieces.filter(p=>!p.full).map(p=>Math.round(p.w)+'x'+Math.round(p.h)).join(','),'| full',L.full,'cutTiles',L.tilesCut,'total',L.total)}
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},80);
