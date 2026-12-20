'use strict';
const assert=require('node:assert/strict');

module.exports=async function printWait(browser){
 const routes=[
  {width:390,height:600,n:4,foil:false,reduce:false,due:600},
  {width:390,height:470,n:8,foil:true,reduce:false,due:714},
  {width:320,height:420,n:8,foil:true,reduce:true,due:600}
 ];
 for(const {width,height,n,foil,reduce,due} of routes){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:reduce?'reduce':'no-preference'});
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://cdn.gravity.place/**',r=>r.abort());
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:22,left:0,right:0,topMax:0,bottomMax:22,leftMax:0,rightMax:0}});
   const epoch=Date.UTC(2026,0,1);
   await page.clock.install({time:epoch});await page.clock.pauseAt(epoch+1000);
   await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
   const run=ms=>page.clock.runFor(ms);
   const wait=async(fn,label)=>{
    for(let i=0;i<160;i++){if(await page.evaluate(fn))return;await run(22);if(i%10===0)await page.waitForTimeout(10)}
    assert.fail(label);
   };
   const idle=()=>wait(()=>{const s=__pz.state();return s.running&&!s.busy&&!s.revealing&&!s.guarded},'expected a playable paper');
   const point=sel=>page.locator(sel).evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    assertHit();return {x,y};
    function assertHit(){if(!e.contains(document.elementFromPoint(x,y)))throw Error(e.id+' does not receive input')}
   });
   const tap=async sel=>{const {x,y}=await point(sel);await page.touchscreen.tap(x,y)};
   const state=()=>page.evaluate(()=>{
    const e=document.getElementById('bPrint'),p=document.getElementById('paper'),r=e.getBoundingClientRect(),s=__pz.state(),g=getComputedStyle(e);
    return {quiet:e.classList.contains('print-wait'),bg:g.backgroundColor,box:[r.x,r.y,r.width,r.height],active:e.matches(':active'),transform:g.transform,label:e.textContent,disabled:e.disabled,
     complete:p.classList.contains('print-settled'),sending:p.classList.contains('pout'),lives:s.lives,prints:s.prints,score:s.score,tLeft:s.tLeft,
     age:s.revealAge,busy:s.busy,guarded:s.guarded,rollMs:s.rollMs,voice:s.voiceIndex,side:document.getElementById('game').classList.contains('compact-side')};
   });
   // The real touch may still paint the old :active depression when this frame is sampled.
   // Check that exact transform separately, and compare the actual box without that known offset.
   const layoutBox=(s,label)=>{
    const dy=s.active?3:0;
    assert.equal(s.transform,dy?'matrix(1, 0, 0, 1, 0, 3)':'none',label+' preserves the existing press depression');
    return [s.box[0],s.box[1]-dy,s.box[2],s.box[3]];
   };
   const age=async ms=>{const t=(await state()).age;assert(t>=0&&t<=ms);await run(Math.round(ms-t))};
   await wait(()=>window.__pz?.state().artReady&&!__pz.state().guarded,'art');
   await page.evaluate(()=>__pz.rareOff(true));
   await tap('#bStart');await wait(()=>!__pz.state().guarded,'companion');
   await tap('#companionChoices button[data-cat-id="white"]');await idle();
   await page.evaluate(({n,foil})=>{__pz.setPrints(n-2);if(foil)__pz.forceSp(1);const c=__pz.cur();c.v=c.sol.slice()},{n,foil});
   await tap('#bPrint');await age(770);await tap('#bPrint');await idle();await run(22);
   await page.evaluate(()=>{const c=__pz.cur();c.v=c.sol.slice()});
   const before=await state();
   assert.equal(before.prints,n-1);assert(!before.quiet&&!before.disabled);
   if(width===390&&height===470)assert(before.side,'test exercises the right-column layout');
   await tap('#bPrint');await age(300);
   const waiting=await state();
   assert(waiting.quiet&&waiting.busy&&!waiting.sending);
   assert.notEqual(waiting.bg,before.bg);
   assert.deepEqual([layoutBox(waiting,'waiting'),waiting.label,waiting.lives,waiting.disabled],[layoutBox(before,'initial'),before.label,before.lives,false]);
   assert.equal(waiting.prints,n);assert(waiting.score>before.score);
   assert.equal(waiting.rollMs,foil?714:420);
   await tap('#bPrint');
   const ignored=await state();
   assert(ignored.quiet&&!ignored.sending);
   assert.deepEqual([ignored.tLeft,ignored.score,ignored.prints,ignored.voice,ignored.lives],
    [waiting.tLeft,waiting.score,waiting.prints,waiting.voice,waiting.lives]);
   await age(due-24);
   const touch=await point('#bPrint');await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...touch,id:1}]});
   assert((await state()).quiet);
   await age(due+34);
   const ready=await state();
   assert(!ready.quiet&&ready.complete&&!ready.sending);
   assert.deepEqual(layoutBox(ready,'ready'),layoutBox(before,'initial'));
   assert.deepEqual([ready.bg,ready.tLeft,ready.score,ready.prints,ready.lives],[before.bg,waiting.tLeft,waiting.score,n,waiting.lives]);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert((await state()).sending,'a touch crossing the threshold still sends on release');
   assert((await state()).quiet);
   await wait(()=>{const s=__pz.state();return !s.revealing&&!s.busy},'next rendered paper');
   const guard=await state();assert(guard.guarded&&guard.quiet);
   await idle();await run(22);
   const next=await state();
   assert(!next.quiet&&!next.disabled);
   assert.deepEqual([next.bg,next.score,next.lives,next.prints],[before.bg,waiting.score,waiting.lives,n]);
   assert.deepEqual(errors,[]);
  }finally{await page.close()}
 }
 console.log('PASS: print-wait is visible only during existing successful-print waits; ordinary, foil, reduced-motion and compact touch routes keep their behaviour.');
};
