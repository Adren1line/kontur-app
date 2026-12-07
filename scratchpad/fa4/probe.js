(async()=>{
const path=require('path');
const env=await require('/home/claude/kontur-src/.claude/worktrees/fa4/tests/regression/_fa4-setup.js')();
const {pg}=env;
await pg.evaluate(()=>{const K=window.__kontur;K.sample('villa');K.S.ents.length=0;const e=K.cwCreate([{a:K.P(500,300),b:K.P(2300,300)}],'wardrobe',x=>((x.layer='Мебель'),K.addEnt(x)));K.changed();K.openCasework(e.id);});
await pg.waitForTimeout(3000);
await pg.screenshot({path:'/home/claude/kontur-src/.claude/worktrees/fa4/scratchpad/fa4/probe.png'});
console.log(await pg.evaluate(()=>[...document.querySelectorAll('#cwdlg [data-cwm]')].map(b=>b.dataset.cwm+':'+JSON.stringify(b.getBoundingClientRect())+':'+getComputedStyle(b).display)));
await env.b.close();env.srv.close();})();
