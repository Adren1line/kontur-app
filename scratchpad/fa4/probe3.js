(async()=>{
const {devices}=require('/opt/node-tools/node_modules/playwright');
const env=await require('/home/claude/kontur-src/.claude/worktrees/fa4/tests/regression/_fa4-setup.js')({ctx:{...devices['iPhone 13']}});
const p2=env.pg;
await p2.evaluate(()=>{const K=window.__kontur;K.sample('villa');K.S.ents.length=0;const e=K.cwCreate([{a:K.P(500,300),b:K.P(2300,300)}],'wardrobe',x=>((x.layer='Мебель'),K.addEnt(x)));K.changed();K.openCasework(e.id);});
await p2.waitForTimeout(3000);
await p2.evaluate(()=>document.querySelector('#cwdlg [data-cwm="3d"]').click());
await p2.waitForTimeout(2500);
await p2.evaluate(()=>{const v=window.__kontur.furnView.cw();window.__T=1000;v.nowFn=()=>window.__T;window.__log=[];const o=v.toggleOne;v.toggleOne=g=>{window.__log.push(g);return o(g)};});
const cb=await p2.locator('#cw3').boundingBox();
console.log(cb);
const drag=(x0,y0,x1,y1)=>p2.evaluate(([x0,y0,x1,y1])=>{const c=document.getElementById('cw3');const ev=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{pointerId:7,pointerType:'touch',clientX:x,clientY:y,button:0,bubbles:true,isPrimary:true}));ev('pointerdown',x0,y0);ev('pointermove',(x0+x1)/2,(y0+y1)/2);ev('pointermove',x1,y1);ev('pointerup',x1,y1);},[x0,y0,x1,y1]);
for(let y=0.3;y<0.85;y+=0.1){await drag(cb.x+cb.width*0.3,cb.y+cb.height*y,cb.x+cb.width*0.3+40,cb.y+cb.height*y+10);}
console.log('after drags',await p2.evaluate(()=>window.__log));
for (let y = 0.25; y < 0.85; y += 0.06) for (let x = 0.15; x < 0.85; x += 0.07) { await p2.touchscreen.tap(cb.x + cb.width * x, cb.y + cb.height * y); const n=await p2.evaluate(()=>window.__kontur.furnView.cw().groups().filter(g=>window.__kontur.furnView.cw().oa.target(g)>=.5).length); if(n){console.log('hit at',x,y,n,await p2.evaluate(()=>window.__log));y=9;break;} }
await p2.waitForTimeout(300);
console.log(await p2.evaluate(()=>[window.__log, window.__kontur.furnView.cw().groups().map(g=>window.__kontur.furnView.cw().oa.target(g))]));
await env.b.close();env.srv.close();})();
