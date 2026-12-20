// saveFile outside claude.ai: a normal browser download (<a download>); «в файл N» only after a real save; a .kmb in «Загрузить библиотеку…» says what is needed.
setTimeout(async()=>{try{
 const ok=(c,m)=>{if(!c)throw new Error(m)};
 const made=[];
 const el=()=>({click(){this.clicked=true},remove(){},set hidden(v){},files:null});
 document.createElement=t=>{const e=el();made.push(e);return e};
 document.body={appendChild(){}};
 document.getElementById=()=>null;
 filesState.downloads=null;
 // 1) project JSON without the host's downloads: an <a download> is clicked
 made.length=0;const r=await saveFile('kontur-project.json',{a:1});
 ok(r===true,'saveFile returns true after the download');
 const a=made.find(x=>x.download==='kontur-project.json');ok(a&&a.clicked&&/^blob:/.test(a.href),'anchor with download name clicked, href '+(a&&a.href));
 // 2) the host path: the file goes through downloads.save, a refusal is not a save
 let saved=null;filesState.downloads={save:async o=>{saved=o}};ok(await saveFile('x.json',{})===true&&saved&&saved.filename==='x.json','host save');
 filesState.downloads={save:async()=>{const e=new Error('no');e.code='declined';throw e}};ok(await saveFile('x.json',{})===false,'declined is not a save');
 filesState.downloads=null;
 // 3) the library: «в файл N элементов» only when saved
 ASSETS.set('t330',{id:'t330',name:'t',inCatalog:true,meshes:[{color:'#fff',op:1,pos:new Float32Array(9),tag:''}]});
 hist.length=0;made.length=0;await exportLibrary('t');ok(made.some(x=>/^kontur-library-.*\.json$/.test(x.download||'')&&x.clicked)&&hist.some(x=>/в файл 1 элемент(?![а-я])/.test(x.t)),'library saved by download');
 filesState.downloads={save:async()=>{throw new Error('x')}};hist.length=0;await exportLibrary('t');ok(!hist.some(x=>/в файл/.test(x.t)),'no «в файл» after a failed save');filesState.downloads=null;ASSETS.delete('t330');
 // 4) a .kmb in «Загрузить библиотеку…»
 const fi={files:null,click(){},set hidden(v){}};document.getElementById=id=>id==='libIn'?fi:null;
 pickLibrary(false);fi.files=[{name:'tece-704016.kmb.txt',text:async()=>'AAAA'}];await fi.onchange();
 const h=hist.map(x=>x.t).join('\n');console.log(h.split('\n').slice(-2).join(' | '));
 ok(/нужен файл каталога \.json/.test(h),'kmb message');
 fi.files=[{name:'broken.json',text:async()=>'not json'}];await fi.onchange();
 ok(/нужен файл каталога \.json/.test(hist[hist.length-1].t),'non-json message: '+hist[hist.length-1].t);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
