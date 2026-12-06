setTimeout(()=>{try{window.__legacySample=false;sample();documentState.docVer++;
 const cab=S.ents.find(e=>e.type==='cab');const kit=S.ents.find(e=>e.type==='kitchen');
 for(const[kind,e]of[['cab',cab],['kitchen',kit]]){const M=furnModel(kind,e.id);console.log(kind,M.title,'pos',M.P.length,'parts',M.P.reduce((a,p)=>a+p.qty,0),'area',JSON.stringify(Object.fromEntries(Object.entries(M.area).map(([k,v])=>[k,+v.toFixed(2)]))),'edges',JSON.stringify(M.edges),'sheets',JSON.stringify(Object.fromEntries(Object.entries(M.cut).map(([k,C])=>[k,C.sheets.map(s=>Math.round(s.util*100))]))),'over',Object.values(M.cut).reduce((a,C)=>a+C.over.length,0));
  // overlap check
  for(const C of Object.values(M.cut))for(const s of C.sheets){for(let i=0;i<s.placed.length;i++)for(let j=i+1;j<s.placed.length;j++){const a=s.placed[i],b=s.placed[j];if(a.x<b.x+b.rw&&b.x<a.x+a.rw&&a.y<b.y+b.rh&&b.y<a.y+a.rh)throw new Error('overlap')}for(const p of s.placed)if(p.x+p.rw>C.SW-2*FD_TRIM+0.5||p.y+p.rh>C.SH-2*FD_TRIM+0.5)throw new Error('out of sheet')}
  const SH=furnSheets(M,null);console.log(' sheets:',SH.map(s=>s.n).join(' | '));const html=`<!doctype html><html><body style="margin:0;background:#888">${SH.map(s=>s.svg()).join('')}</body></html>`;require('fs').writeFileSync(`fd_${kind}.html`,html)}
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
