setTimeout(()=>{try{
 // wheel: a mouse step zooms, touchpad deltas (X, fractions) pan; the setting forces either way
 themeState.UI.wheel='auto';
 const ev=(dx,dy,o={})=>({deltaX:dx,deltaY:dy,deltaMode:0,shiftKey:false,ctrlKey:false,...o});
 console.log('mouse step',wheelIsPad(ev(0,100)),'mouse step 120',wheelIsPad(ev(0,120)));
 if(wheelIsPad(ev(0,100))||wheelIsPad(ev(0,-120)))throw new Error('mouse');
 const pads=[ev(1.5,-3.2),ev(-0.5,4),ev(0.3,7.75),ev(0,2.5),ev(0,-6.25)].map(wheelIsPad);console.log('touchpad',pads.join(','));
 if(pads.some(x=>!x))throw new Error('pad');
 if(wheelIsPad(ev(0,100)))throw new Error('mouse after pad');
 themeState.UI.wheel='mouse';if(wheelIsPad(ev(2,3)))throw new Error('force mouse');
 themeState.UI.wheel='pad';if(!wheelIsPad(ev(0,100)))throw new Error('force pad');
 themeState.UI.wheel='auto';
 // touch radius: picks and grips are larger
 INPUT.k=2.2;const w=S.ents.find(e=>e.type==='wall');console.log('INPUT.k',INPUT.k);INPUT.k=1;
 // the settings menu has the wheel modes
 if(wheelModeMenu().length!==3)throw new Error('menu');
 console.log('ALL OK')}catch(err){console.log('ERR',err.stack)}},120);
