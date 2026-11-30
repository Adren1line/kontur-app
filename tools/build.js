// Build: src/**/*.js (ES modules) → one classic script in one scope, injected into src/index.html → dist/kontur.html
// Modules are concatenated in the order of src/modules.json (evaluation-time dependency order);
// import/export statements are only structure for editors & tooling and are removed here.
const fs=require('fs'),path=require('path'),acorn=require('acorn');
const ROOT=path.join(__dirname,'..');const SRC=path.join(ROOT,'src');
function stripModule(file){const code=fs.readFileSync(file,'utf8');const ast=acorn.parse(code,{ecmaVersion:'latest',sourceType:'module'});const cut=[];
  for(const n of ast.body){if(n.type==='ImportDeclaration')cut.push([n.start,n.end,'']);else if(n.type==='ExportNamedDeclaration'){if(!n.declaration&&n.source){cut.push([n.start,n.end,'']);continue}if(!n.declaration)throw new Error(`${file}: only "export <declaration>" is supported`);cut.push([n.start,n.declaration.start,''])}else if(n.type==='ExportDefaultDeclaration'||n.type==='ExportAllDeclaration')throw new Error(`${file}: default/star exports are not supported`)}
  let s=code;for(const[a,b,t]of cut.sort((x,y)=>y[0]-x[0]))s=s.slice(0,a)+t+s.slice(b);return s}
function bundle(){const order=require('./graph.js').loadOrder();
  let js="(()=>{\n'use strict';\n";for(const m of order)js+=`\n// ===== ${m}.js =====\n`+stripModule(path.join(SRC,m+'.js'));return js+'\n})();'}
function css(){const d=path.join(SRC,'styles');if(!fs.existsSync(d))return null;return fs.readdirSync(d).filter(f=>f.endsWith('.css')).sort().map(f=>fs.readFileSync(path.join(d,f),'utf8')).join('\n')}
// SEC-10/11: the CDN libraries (three.js r128 and its loaders) are built into the page from vendor/three-r128 — no network,
// no localStorage cache of code. fflate.min.js (used by FBXLoader for compressed FBX) → a small built-in stand-in.
const VENDOR=path.join(ROOT,'vendor','three-r128');
function inlineLibs(h){return h.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.128\.0\/([^"]+)"><\/script>/g,(m,rel)=>{const f=path.join(VENDOR,rel==='examples/js/libs/fflate.min.js'?'fflate-shim.js':rel);if(!fs.existsSync(f))throw new Error('vendor library missing: '+f);const t=fs.readFileSync(f,'utf8');if(/<\/script/i.test(t))throw new Error('</script in '+f);return `<script>/* three@0.128.0/${rel} (MIT, vendor/three-r128) */\n${t}\n</script>`})}
/** sha256 (base64) of every inline classic script of a page, as CSP sources. */
function scriptHashes(h){const out=[];h.replace(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi,(m,attr,body)=>{attr=attr||'';if(/\ssrc=/.test(attr)||/type="(text\/plain|application\/json)"/.test(attr))return m;out.push(`'sha256-${require('crypto').createHash('sha256').update(body,'utf8').digest('base64')}'`);return m});return out}
// The converter opens in a srcdoc frame that inherits the page's policy: its scripts (and the host flag the frame gets) are
// hashed into the same policy. DWG import loads LibreDWG from this one path, only after the user agrees (io/cad-import.js).
const CSP_DWG='https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.7.9/';
const KCV_HOST_FLAG='window.__KONTUR_HOST=1';
function csp(h,conv){const hs=[...new Set([...scriptHashes(h),...(conv?scriptHashes(conv):[]),...scriptHashes(`<script>${KCV_HOST_FLAG}</script>`)])];
  return ["default-src 'none'",`script-src ${hs.join(' ')} 'wasm-unsafe-eval' ${CSP_DWG}`,"style-src 'unsafe-inline'","img-src data: blob:","media-src blob: mediastream:","font-src data:",`connect-src 'self' https://api.anthropic.com blob: data: ${CSP_DWG}`,"worker-src blob:","frame-src 'self' blob: about:","base-uri 'none'","form-action 'none'"].join('; ')}
/** CSP in which pages: KONTUR_CSP=offline (default: dist/kontur-offline.html — the published page), all, none. */
const CSP_MODE=process.env.KONTUR_CSP||'offline';
function html(js,withCsp){let h=fs.readFileSync(path.join(SRC,'index.html'),'utf8');const c=css();if(c!=null)h=h.replace('/*__CSS__*/',()=>c);const stF=path.join(ROOT,'library','starter.json');if(fs.existsSync(stF))h=h.replace('/*__STARTER__*/',()=>fs.readFileSync(stF,'utf8').replace(/<\//g,'<\\/'));const cvF=path.join(ROOT,'converter','kontur-converter.html');let conv=null;if(fs.existsSync(cvF)){conv=inlineLibs(fs.readFileSync(cvF,'utf8'));h=h.replace('/*__CONVERTER__*/',()=>Buffer.from(conv).toString('base64'))}h=inlineLibs(h).replace('/*__APP__*/',()=>js);
  const pol=withCsp?`<meta http-equiv="Content-Security-Policy" content="${csp(h,conv)}">`:'';return h.replace('<!--__CSP__-->',()=>pol)}
if(require.main===module){const js=bundle();fs.mkdirSync(path.join(ROOT,'dist'),{recursive:true});fs.writeFileSync(path.join(ROOT,'dist','app.js'),js);fs.writeFileSync(path.join(ROOT,'dist','kontur.html'),html(js,CSP_MODE==='all'));fs.writeFileSync(path.join(ROOT,'dist','kontur-offline.html'),html(js,CSP_MODE!=='none'));console.log('dist/kontur.html',Math.round(fs.statSync(path.join(ROOT,'dist','kontur.html')).size/1024),'KB, CSP:',CSP_MODE)}
module.exports={bundle,html};
