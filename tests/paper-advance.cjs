'use strict';
const assert=require('node:assert/strict');

// Real touch input (through CDP); local HTML is optional for running without a server.
module.exports=async function paperAdvance(browser,{html}={}){
 for(const height of [600,480]){
  const page=await browser.newPage({viewport:{width:390,height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  try{
   await page.route('https://cdn.gravity.place/**',r=>r.abort());
   if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
   const start=Date.UTC(2026,0,1);
   await page.clock.install({time:start});await page.clock.pauseAt(start+1000);
   await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
   await page.addStyleTag({content:'#app{padding-bottom:46px}'}); // 34px reserved at the bottom
   const run=async ms=>{if(ms>0)await page.clock.runFor(ms)};
   const wait=async condition=>{
    for(let i=0;i<80;i++){
     if(await condition())return;
     await run(25);
    }
    assert.fail('mobile transition did not finish');
   };
   const state=()=>page.evaluate(()=>window.__pz.state());
   const hit=async selector=>page.evaluate(selector=>{
    const el=document.querySelector(selector),r=el.getBoundingClientRect();
    const p={x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};
    if(document.elementFromPoint(p.x,p.y)?.closest(selector)!==el)throw Error('blocked hit: '+selector);
    return p;
   },selector);
   const tap=async selector=>{const {x,y}=await hit(selector);await page.touchscreen.tap(x,y)};
   const at=async target=>{
    const {revealAge}=await state();
    assert(revealAge>=0&&revealAge<=target);
    await run(target-revealAge);
   };
   const idle=async()=>{await wait(async()=>{const s=await state();return s.running&&!s.busy});await run(450)};
   const print=async()=>{
    const old=(await state()).prints;
    await page.evaluate(()=>{const p=window.__pz.cur();p.v=p.sol.slice()});
    await tap('#bPrint');
    const s=await state();assert.equal(s.prints,old+1);assert.equal(s.rollMs,420);
    return {score:s.score,prints:s.prints,lives:s.lives};
   };
   const stateOfPaper=()=>page.evaluate(()=>{
    const e=document.querySelector('#paper');return {complete:e.classList.contains('print-settled'),leaving:e.classList.contains('pout')};
   });
   const cdp=await page.context().newCDPSession(page);
   const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
   await wait(()=>page.evaluate(()=>window.__pz?.state().artReady));
   await run(450);await tap('#bStart');await run(430);
   await tap('#companionChoices button[data-cat-id="white"]');await idle();
   await page.evaluate(()=>window.__pz.rareOff(true));
   if(height===480){
    // Next print enters the real two-row layout; no mock styles for the right-hand buttons.
    await page.evaluate(()=>window.__pz.setPrints(13));
    await print();await at(665);await tap('#bPrint');await run(400);await idle();
   }
   assert.equal(await page.locator('#game').evaluate(e=>e.classList.contains('compact-side')),height===480);
   await page.evaluate(()=>{
    window.paperTouchEvents=[];
    const el=document.getElementById('paper');
    for(const type of ['pointermove','pointercancel'])el.addEventListener(type,e=>{if(e.isTrusted)window.paperTouchEvents.push(type)});
   });
   const keep=await print();
   await at(250);
   const p=await hit('#paper');
   await touch('touchStart',[{...p,id:1}]);
   await at(272);await touch('touchMove',[{x:p.x+14,y:p.y,id:1}]);
   await at(292);await touch('touchMove',[{x:p.x+1,y:p.y,id:1}]);
   await touch('touchEnd',[]);
   await at(310);await touch('touchStart',[{...p,id:1}]);await touch('touchCancel',[]);
   await at(665);
   const events=await page.evaluate(()=>window.paperTouchEvents);
   assert(events.filter(x=>x==='pointermove').length>=2&&events.includes('pointercancel'));
   assert.deepEqual(await stateOfPaper(),{complete:true,leaving:false});
   assert.equal((await state()).score,keep.score);
   await tap('#bPrint');await run(400);await idle();

   const queued=await print();
   await at(240);await tap('#paper');
   await at(599);assert(!(await stateOfPaper()).leaving);
   await at(665);assert.deepEqual(await stateOfPaper(),{complete:true,leaving:true});
   await idle();
   for(let i=0;i<3;i++)await tap('#paper');
   const after=await state();
   assert.equal(after.prints,queued.prints);assert.equal(after.score,queued.score);assert.equal(after.lives,queued.lives);
   console.log('PASS: paper tap reservation, return swipe and touchcancel, height '+height);
  }finally{await page.close()}
 }
};
