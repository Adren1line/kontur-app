// Static check of the module graph with esbuild: every import must be exported, no writes to imported bindings,
// no duplicate declarations. (The runtime build itself is tools/build.js.)
const esbuild=require('esbuild'),fs=require('fs'),path=require('path');const order=require('./graph.js').listModules();
esbuild.build({stdin:{contents:order.map(m=>`import './${m}.js';`).join('\n'),resolveDir:path.resolve('src'),sourcefile:'check-entry.js'},bundle:true,write:false,format:'esm',logLevel:'silent',metafile:false})
 .then(r=>{const w=r.warnings.filter(w=>!/direct-eval/.test(w.id));for(const x of w.slice(0,30))console.log('warning:',x.text,x.location&&x.location.file+':'+x.location.line);console.log(`module graph OK (${order.length} modules, ${w.length} warnings)`)})
 .catch(e=>{for(const x of(e.errors||[]).slice(0,40))console.log('error:',x.text,x.location&&x.location.file+':'+x.location.line);console.log((e.errors||[]).length,'errors');process.exit(1)});
