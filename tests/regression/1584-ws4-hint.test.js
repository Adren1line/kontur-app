// ws4, п.4: подсказка конструктора типа («Основа и нарост на каркасе»). Зазор до 120 мм — «крепление к основе: Подвес
// прямой»; больше — «Зазор до основы … мм · каркас не крепится к основе, работает как перегородка»; при ПП 60/27 —
// какой стоечный профиль берётся (по высоте самой высокой стены этого типа; без стен — «подбирается по высоте стены»).
setTimeout(()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 window.__legacySample=false;S.ents.length=0;documentState.docVer++;
 const mk=(id,p,th)=>{const t={id,kind:'custom',auto:true,name:'x',layers:[{k:'mat',m:'Газобетон D500',th:200}]};S.wtypes.push(t);setBuildup(t,'a',{th,n:1,b:'gkl125',p,step:600});return t};
 const hint=t=>{const h=buHTML(t);const m=[...h.matchAll(/<span class="hint"[^>]*>([^<]*)<\/span>/g)].map(x=>x[1]);return m.join(' || ')};
 const t=mk('wt_ws4h1','ps50',200);
 let h=hint(t);
 ok(/Зазор до основы 137[.,]5 мм · каркас не крепится к основе, работает как перегородка$/.test(h),'the hint of the owner: '+h);
 ok(!/крепление к основе|Кронштейн|директор|больше допустимого/.test(h),'no bracket in the hint');
 // до 120 мм — прежняя подсказка
 setBuildup(t,'a',{th:150,p:'ps50'});h=hint(t);
 ok(/Зазор до основы 87[.,]5 мм · крепление к основе: Подвес прямой П-образный$/.test(h),'87,5: '+h);
 setBuildup(t,'a',{th:182.5,p:'ps50'});h=hint(t);
 ok(/Зазор до основы 120 мм · крепление к основе: Подвес прямой/.test(h),'120: '+h);
 setBuildup(t,'a',{th:183,p:'ps50'});h=hint(t);
 ok(/Зазор до основы 120[.,]5 мм · каркас не крепится к основе, работает как перегородка/.test(h),'120,5: '+h);
 // ПП 60/27: без стен — профиль подбирается по высоте; со стеной — назван
 const tp=mk('wt_ws4h2','pp27',200);h=hint(tp);
 ok(/Зазор до основы 160[.,]5 мм · каркас не крепится к основе, работает как перегородка · «ПП 60\/27» без подвесов не стоит — каркас собирается из стоечного профиля \(ПС \/ ПН подбирается по высоте стены\)/.test(h),'ПП, no walls: '+h);
 const w=addEnt({type:'wall',a:P(0,0),b:P(4000,0),th:400,h:2700,z:0,wt:tp.id,layer:'Стены',loc:'fa'});
 const w2=addEnt({type:'wall',a:P(0,3000),b:P(4000,3000),th:400,h:3600,z:0,wt:tp.id,layer:'Стены',loc:'fa'});
 syncWalls();w2.h=3600;documentState.docVer++;h=hint(tp);
 ok(/из стоечного профиля ПС 65\/50 и направляющих ПН 65\/40 \(по высоте стены 3600 мм\)/.test(h),'ПП, the tallest wall 3600: '+h);
 ok(gklWall(w2).free[0].sw.id==='ps65'&&gklWall(w).free[0].sw.id==='ps50','the same profiles as the frames of the walls');
 w2.h=7000;documentState.docVer++;h=hint(tp);
 ok(/ПС 150\/50 и направляющих ПН 150\/40 \(по высоте стены 7000 мм; держит только до 6500 мм\)/.test(h),'too tall: '+h);
 // с двух сторон: у каждой своя подсказка
 setBuildup(t,'a',{th:200,p:'ps50'});setBuildup(t,'b',{th:100,p:'ps50'});h=hint(t);
 ok(/137[.,]5 мм · каркас не крепится к основе, работает как перегородка \|\| Зазор до основы 37[.,]5 мм · крепление к основе: Подвес прямой/.test(h),'two sides: '+h);
 console.log('ALL OK');
}catch(e){console.log('ERR',e.stack||e)}},0);
