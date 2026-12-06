// split legacy single-file build into html shell / css / js body
const fs=require('fs');const src=fs.readFileSync(process.argv[2],'utf8');
const i=src.indexOf("(()=>{\n'use strict';");const j=src.lastIndexOf('})();');
fs.writeFileSync('work/legacy.js',src.slice(i,j+5));
fs.writeFileSync('work/shell.html',src.slice(0,i)+'/*__APP__*/'+src.slice(j+5));
console.log('js',j-i,'shell',src.length-(j-i));
