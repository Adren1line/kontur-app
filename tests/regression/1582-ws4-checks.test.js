// ws4, п.1, 3: замечания. Прежнего «зазор больше, чем допускает кронштейн… выберите директор или удлинённый» у нароста
// нет; вместо него — сведение «каркас не крепится к основе и работает как перегородка»; замена ПП на стоечный профиль —
// замечанием; каркас без крепления выше предела перегородки — ошибкой.
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mk=(id,p,th)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);setBuildup(t,'a',{th,n:1,b:'gkl125',p,step:600});return t};
 const iss=w=>validate().filter(i=>i.id===w.id);
 // нарост 200 на ПС 50: одно сведение, не ошибка
 const t=mk('wt_ws4c1','ps50',200);
 const w=addEnt({type:'wall',a:P(0,0),b:P(6000,0),th:400,h:2700,z:0,wt:t.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;
 let I=iss(w);
 const free=I.filter(i=>/работает как перегородка/.test(i.msg));
 ok(free.length===1&&free[0].lvl==='info'&&/Нарост стороны А: зазор до основы 137[.,]5 мм больше 120 мм — каркас не крепится к основе и работает как перегородка \(направляющие — к полу и потолку, крайние стойки — к примыкающим стенам\)/.test(free[0].msg),'the remark '+I.map(i=>i.lvl+': '+i.msg).join(' | '));
 ok(!I.some(i=>/больше, чем допускает|директор|удлин/i.test(i.msg)),'no advice to take a director / a long bracket');
 ok(!I.some(i=>i.lvl==='bad'),'2700 is within the limit of ПС 50');
 // выше предела перегородки (ПС 50, шаг 600: 3000) — существующая проверка высоты системы
 w.h=3300;documentState.docVer++;I=iss(w);
 ok(I.some(i=>i.lvl==='bad'&&/Высота .* больше допустимой для системы \(3000 мм/.test(i.msg)),'the height check of a free frame '+I.map(i=>i.msg).join(' | '));
 // нарост 150 (зазор 87,5): на подвесах — ни сведения, ни ошибки высоты
 setBuildup(t,'a',{th:150,p:'ps50'});syncWalls();documentState.docVer++;I=iss(w);
 ok(!I.some(i=>/перегородка|больше допустимой/.test(i.msg)),'hung: no remarks '+I.map(i=>i.msg).join(' | '));
 // ПП 60/27, зазор 160,5: сведение + замечание о замене профиля
 const tp=mk('wt_ws4c2','pp27',200);
 const wp=addEnt({type:'wall',a:P(0,3000),b:P(6000,3000),th:400,h:2700,z:0,wt:tp.id,layer:'Стены',loc:'fa'});
 syncWalls();documentState.docVer++;I=iss(wp);
 const sw=I.filter(i=>/без подвесов к основе не стоит/.test(i.msg));
 ok(I.filter(i=>/работает как перегородка/.test(i.msg)).length===1&&sw.length===1&&sw[0].lvl==='warn','swap remark '+I.map(i=>i.lvl+': '+i.msg).join(' | '));
 ok(/участок собран из стоечного профиля ПС 50\/50 и направляющих ПН 50\/40 \(по высоте стены 2700 мм; держит до 3000 мм/.test(sw[0].msg),'the profile and why: '+sw[0].msg);
 wp.h=3600;documentState.docVer++;
 ok(/ПС 65\/50 и направляющих ПН 65\/40 \(по высоте стены 3600 мм; держит до 4000 мм/.test(iss(wp).find(i=>/не стоит/.test(i.msg)).msg),'taller wall — deeper profile');
 // ни один профиль, что помещается, не держит высоту — ошибка
 wp.h=7000;documentState.docVer++;I=iss(wp);
 ok(I.some(i=>i.lvl==='bad'&&/каркас без крепления к основе из ПС 150\/50 держит высоту до 6500 мм.*стена — 7000 мм/.test(i.msg)),'too tall '+I.map(i=>i.lvl+': '+i.msg).join(' | '));
 // клин 20…300 на ПС 50 (тип на подвесах): участок назван, предел высоты свободного участка проверяется
 const tk=mk('wt_ws4c3','ps50',100);
 const wk=addEnt({type:'wall',a:P(0,6000),b:P(6000,6000),th:300,h:2700,z:0,wt:tk.id,layer:'Стены',loc:'fa'});
 syncWalls();setTaper(wk,'a',0,20);setTaper(wk,'a',1,300);documentState.docVer++;I=iss(wk);
 const fk=I.filter(i=>/работает как перегородка/.test(i.msg));
 ok(fk.length===1&&/на участке 3482…5988 мм от начала стены: зазор до основы 120…236[.,]9 мм больше 120 мм/.test(fk[0].msg),'the part is named '+fk.map(i=>i.msg));
 ok(Math.abs(fk[0].p.x-(3482+5988)/2)<2&&Math.abs(fk[0].p.y-6000)<1,'the mark stands on the part');
 ok(!I.some(i=>/каркас без крепления/.test(i.msg)),'2700: fine');
 wk.h=3300;documentState.docVer++;I=iss(wk);
 ok(I.some(i=>i.lvl==='bad'&&/каркас без крепления к основе из ПС 50\/50 держит высоту до 3000 мм/.test(i.msg))&&!I.some(i=>/больше допустимой для системы/.test(i.msg)),'the free part is too tall '+I.map(i=>i.msg).join(' | '));
 // облицовка (не нарост): прежнее замечание о зазоре кронштейна на месте
 const lin={id:'wt_ws4c4',kind:'custom',name:'x',layers:[{k:'board',b:'gkl125'},{k:'frame',p:'ps50',step:600,ins:'none',fix:'brackets',brk:'direct',bz:1000,bn:1},{k:'air',th:150}]};S.wtypes.push(lin);
 const wl=addEnt({type:'wall',a:P(0,9000),b:P(3000,9000),th:computeType(lin).total,h:2700,z:0,wt:lin.id,layer:'Стены'});
 syncWalls();documentState.docVer++;I=iss(wl);
 ok(I.some(i=>/Зазор от каркаса до основания 150 мм больше, чем допускает «Подвес прямой П-образный»/.test(i.msg))&&!I.some(i=>/как перегородка/.test(i.msg)),'a lining: the old check '+I.map(i=>i.msg).join(' | '));
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
