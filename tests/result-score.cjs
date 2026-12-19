'use strict';
const assert=require('node:assert/strict');

module.exports=async function resultScore(browser,{html}={}){
 for(const reduced of [false,true]){
  const page=await browser.newPage({viewport:{width:reduced?390:320,height:reduced?600:480},
   isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:reduced?'reduce':'no-preference'});
  try{
   await page.route('https://cdn.gravity.place/**',r=>r.abort());
   if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
   const start=Date.UTC(2026,0,1);
   await page.clock.install({time:start});await page.clock.pauseAt(start+1000);
   await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
   await page.addStyleTag({content:'#app{padding-bottom:46px}'});
   const run=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>window.__pz.state());
   const wait=async f=>{
    for(let i=0;i<80;i++){if(await f())return;await run(25)}
    assert.fail('game or asset did not become ready');
   };
   const tap=async sel=>{
    const p=await page.evaluate(sel=>{
     const e=document.querySelector(sel),r=e.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
     if(document.elementFromPoint(x,y)?.closest(sel)!==e)throw Error('blocked hit: '+sel);
     return {x,y};
    },sel);
    await page.touchscreen.tap(p.x,p.y);
   };
   const idle=async()=>{await wait(async()=>{const s=await state();return s.running&&!s.busy});await run(450)};
   const score=()=>page.locator('#oNum').textContent(),row=()=>page.locator('#oTally').textContent();
   const over=()=>page.locator('#over.on').count();
   const finish=async()=>{
    await page.evaluate(()=>{const p=window.__pz,c=p.cur();c.v=c.sol.slice();c.v[0]++;p.setLives(1)});
    await tap('#bPrint');await run(320);assert.equal(await over(),1);
   };
   await wait(()=>page.evaluate(()=>window.__pz?.state().artReady));await run(450);
   await page.evaluate(()=>window.__pz.rareOff(true));
   await tap('#bStart');await run(430);await tap('#companionChoices button[data-cat-id="white"]');await idle();
   await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});
   await tap('#bPrint');await run(665);await tap('#bPrint');await run(400);await idle();
   const final=(await state()).score;assert(final>0);
   await finish();
   assert.equal(await score(),String(final),'first result paint shows the confirmed score');
   if(reduced){
    assert.equal(await row(),'');assert((await state()).tallyDone);
    await run(430);
   }else{
    assert.match(await row(),/^きほん\+/);
    await run(50);await tap('#bRetry');await run(50);await tap('#bRetry');
    assert.equal(await over(),1,'rapid retry taps are still guarded');
    await run(319);assert.match(await row(),/^きほん\+/);
    await run(1);assert.match(await row(),/^はやさ\+/);
    assert.equal(await score(),String(final));
    await run(81); // past the 400ms guard following the last early tap
   }
   await tap('#bRetry');await idle();assert.equal((await state()).score,0);
   await finish();
   assert.equal(await score(),'0');
   assert.equal(await row(),'');assert((await state()).tallyDone);
   console.log('PASS: final result score, tally rows, zero and retry; reducedMotion='+reduced);
  }finally{await page.close()}
 }
};
