(async()=>{
const env=await require('/home/claude/kontur-src/.claude/worktrees/fa4/tests/regression/_fa4-setup.js')();
const {pg}=env;
await pg.evaluate(()=>{const K=window.__kontur;K.sample('villa');K.S.ents.length=0;const k=K.addEnt({type:'kitchen',runs:[{a:K.P(0,0),b:K.P(3000,0)}],cfg:K.kit.kitDefaults(),mods:[],layer:'Кухня'});K.kit.kitAutofill(k);K.changed();K.openKitchen(k.id);});
await pg.waitForTimeout(2500);
await pg.click('[data-kdm="3d"]');await pg.waitForTimeout(2000);
await pg.click('[data-kdm="xray"]');
console.log(await pg.evaluate(()=>{const v=window.__kontur.furnView.k();const m=v.meshes.filter(x=>!x.hw);return [v.meshes.length,m.length,m.filter(x=>x.e0).length,m.reduce((a,x)=>a+(x.e0?x.e0.length:0),0)]}));
await env.b.close();env.srv.close();})();
