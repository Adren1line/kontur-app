// ws3: старые проекты не меняются. Стена без w.tp — прежний контур (прямоугольник по w.th), прежний каркас (без участков
// выравнивания), прежние строки спецификации; демо-проекты не получают клин; клин сохраняется в файле проекта и
// возвращается при загрузке; копия стены (map) несёт клин с собой, зеркало меняет концы.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 for(const k of ['flat','house','villa']){
  sample(k);
  const ws=S.ents.filter(e=>e.type==='wall');
  ok(ws.length>0&&ws.every(w=>!w.tp&&wallTaper(w)===null),k+': no wedge in the demo');
  for(const w of ws){const G=gklWall(w);if(G)ok(G.lev.length===0&&G.brkInfo.every(b=>!b.lev),k+': no levelling zones')}
  console.log(k,'walls',ws.length);
 }
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const t=S.wtypes.find(x=>x.kind==='layers'&&wallBaseOf(x)),th=computeType(t).total;
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th,h:2700,z:0,wt:t.id,layer:'Стены'});
 syncWalls();documentState.docVer++;
 const pl=wallInfo(w).poly,h=th/2;
 ok(pl.length===4&&pl.every(p=>Math.abs(Math.abs(p.y)-h)<1e-9),'the plain wall is a rectangle by w.th '+JSON.stringify(pl));
 ok(opInfo({host:w.id,t:1000,w:800}).w===w,'openings get the wall itself');
 // клин в файле проекта
 setTaper(w,'c',1,45);documentState.docVer++;
 const js=JSON.stringify(S.ents);ok(js.includes('"tp":{"c":[0,45]}'),'the wedge is saved with the wall');
 const back=JSON.parse(js).find(e=>e.id===w.id);
 ok(back.tp.c[1]===45&&back.th===th,'and read back; th is the thickness of the type');
 // копия и зеркало
 const n={...w,id:-5};XT.wall.map(n,w,p=>P(p.x+100,p.y));ok(n.tp===w.tp||JSON.stringify(n.tp)===JSON.stringify(w.tp),'a copy keeps the wedge');
 const m={...w,id:-6};XT.wall.mirror(m,w,p=>P(-p.x,p.y));ok(m.tp.c[0]===45&&m.tp.c[1]===0&&w.tp.c[1]===45,'a mirror swaps the ends of the wedge '+JSON.stringify(m.tp));
 // переворот вокруг линии привязки: клин остаётся на своём месте в комнате (толстый конец — у x = 4000)
 w.loc='fa';w.ro=h;syncWalls();documentState.docVer++;
 const thick=()=>{const W=wallTaper(w);const x=dist(w.a,P(4000,w.a.y))<1?0:W.L;return W.T(x)};
 ok(Math.abs(thick()-th-45)<0.01,'thick end before');
 flipSelWalls([w]);documentState.docVer++;
 ok(w.a.x===4000&&w.tp.c[0]===45&&w.tp.c[1]===0&&Math.abs(thick()-th-45)<0.01,'a flip keeps the thick end in place '+JSON.stringify([w.a,w.tp]));
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
