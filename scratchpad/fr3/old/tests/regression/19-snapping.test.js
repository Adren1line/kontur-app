setTimeout(()=>{try{
 const pl=addEnt({type:'pline',pts:[P(50000,0),P(54000,0),P(54000,3000),P(50000,3000)],closed:true,layer:'0'});view.k=0.2;
 const s1=findSnap(P(51000,30),null,null);console.log('near edge ->',s1&&s1.k,s1&&JSON.stringify(s1.p));
 const s2=findSnap(P(52010,1510),null,null);console.log('near center ->',s2&&s2.k);
 const s3=findSnap(P(52000+5/0.2*1.5,1500),null,null);console.log('30px from center ->',s3&&s3.k);
 const s4=findSnap(P(54000-20,10),null,null);console.log('corner ->',s4&&s4.k);
 // hysteresis
 SNAPLAST=null;const a=findSnap(P(54000-30,0),null,null);const capPx=snapCap('end');const b=findSnap(P(54000-(capPx+2)/0.2,0),null,null);console.log('sticky beyond cap',a&&a.k,b&&b.k,'cap',capPx.toFixed(1));
 SNAPLAST=null;const c=findSnap(P(54000-(capPx+2)/0.2,0),null,null);console.log('fresh beyond cap',c&&c.k);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},50);
