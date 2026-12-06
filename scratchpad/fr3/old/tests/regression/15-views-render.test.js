setTimeout(()=>{try{
 init3D();sync3D(true);const sect=S.ents.find(e=>e.type==='sect'&&e.kind!=='elev');VW.sel=sect.id;openViews(sect.id);renderViews();RENDERS.length=0;vwPreview();
 const r=RENDERS[RENDERS.length-1];const parts=r.map(x=>x.part);console.log('render meshes',r.length,'gofra',parts.filter(p=>/Гофра/.test(p)).length,'chase',parts.filter(p=>/Штроба/.test(p)).length,'boxes',parts.filter(p=>/Подрозетник/.test(p)).length);
 sect.vw.eng=false;RENDERS.length=0;vwPreview();console.log('eng off gofra',RENDERS[RENDERS.length-1].filter(x=>/Гофра/.test(x.part)).length);
 sect.vw.eng=true;sect.vw.cats={mep:'off'};RENDERS.length=0;vwPreview();console.log('mep off gofra',RENDERS[RENDERS.length-1].filter(x=>/Гофра/.test(x.part)).length);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
