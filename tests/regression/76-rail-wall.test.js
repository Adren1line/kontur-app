setTimeout(()=>{try{
 // a railing drawn into a wall is cut at the wall face, gets a flange and no post there
 const OX=8300000;
 addEnt({type:'wall',a:P(OX,0),b:P(OX,4000),th:200,h:2700,z:0,wt:S.wtypes[0].id,layer:ensureLayer('Стены')});
 const J=railWallJoin([[OX+3000,2000,900],[OX+50,2000,900]]);console.log('into wall end x',(J.pts[1][0]-OX).toFixed(1),'flange',J.wallEnd.join(','));
 if(Math.abs(J.pts[1][0]-OX-100)>0.5||!J.wallEnd[1]||J.wallEnd[0])throw new Error('cut');
 // stops 100 mm short: brought to the face
 const J2=railWallJoin([[OX+3000,1000,900],[OX+200,1000,900]]);console.log('short end x',(J2.pts[1][0]-OX).toFixed(1),J2.wallEnd.join(','));
 if(Math.abs(J2.pts[1][0]-OX-100)>0.5||!J2.wallEnd[1])throw new Error('extend');
 // free end far from walls: untouched
 const J3=railWallJoin([[OX+3000,1000,900],[OX+1000,1000,900]]);if(J3.wallEnd[1]||J3.pts[1][0]!==OX+1000)throw new Error('free');
 // the rail element: spec counts flanges, the posts skip the wall end
 const r=addEnt({type:'rail',pts:[P(OX+3000,3000),P(OX+20,3000)],h:1000,z:0,kind:'bal',layer:ensureLayer('Лестницы и ограждения')});
 const rows={};XT.rail.spec(r,(sec,k,o,f)=>{rows[k]=rows[k]||{q:0,ids:[]};f(rows[k])});console.log('spec',JSON.stringify(Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,v.q]))));
 if(rows.rf.q!==1||rows.rp.q!==3)throw new Error('spec '+rows.rp.q);
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
