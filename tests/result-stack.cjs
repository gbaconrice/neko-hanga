'use strict';
const assert=require('node:assert/strict');

module.exports=async function resultStack(browser,{html}={}){
 for(const complete of [true,false]){
  const page=await browser.newPage({viewport:{width:320,height:480},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const errors=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://cdn.gravity.place/**',r=>r.abort());
   if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
   await page.addInitScript(()=>{
    document.addEventListener('animationend',e=>{
     const stack=document.getElementById('stack');
     if(e.animationName!=='stackIn'||!stack||e.target!==stack.lastElementChild)return;
     window.lastStackLanding={trusted:e.isTrusted,out:stack.classList.contains('out'),
      book:document.getElementById('bookSheet').style.opacity};
    });
   });
   const epoch=Date.UTC(2026,0,1);
   await page.clock.install({time:epoch});await page.clock.pauseAt(epoch+1000);
   await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
   const run=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>window.__pz.state());
   const wait=async(fn,label)=>{for(let i=0;i<80;i++){if(await fn())return;await run(25)}assert.fail(label)};
   const tap=async sel=>{
    const {x,y}=await page.locator(sel).evaluate(e=>{
     const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
     if(!e.contains(document.elementFromPoint(x,y)))throw Error('No touch hit: '+e.id);
     return {x,y};
    });
    await page.touchscreen.tap(x,y);
   };
   await wait(()=>page.evaluate(()=>window.__pz?.state().artReady),'art');
   await run(435);await tap('#bStart');await run(435);await tap('#companionChoices button[data-cat-id="white"]');
   await wait(async()=>{const s=await state();return s.running&&!s.busy&&!s.guarded},'playable paper');
   await page.evaluate(complete=>{
    const p=window.__pz,c=p.cur();
    // Hold a known four-print fixture; enter the result through a real failed print.
    for(let i=0;i<4;i++)p.works().push({...c.va,pts:100,thumb:i===3&&!complete?null:p.frame(c.va,48,0)});
    p.setPrints(4);p.setLives(1);c.v=c.sol.slice();c.v[0]++;
   },complete);
   await tap('#bPrint');await run(320);
   assert.equal(await page.locator('#stack i').count(),complete?4:3);
   await page.waitForFunction(()=>document.getElementById('book').getAttribute('aria-busy')==='false');
   assert.equal(await page.locator('#bookCount').textContent(),'1 / 4');
   if(complete){
    await run(50);await tap('#bRetry');assert(!(await state()).running,'retry under the 400ms result guard stays blocked');
   }
   // JS time is held before the old fallback; let Chromium deliver the actual
   // compositor animationend and observe the handoff inside that event.
   await page.waitForFunction(()=>window.lastStackLanding,{},{timeout:8000});
   assert.deepEqual(await page.evaluate(()=>window.lastStackLanding),
    {trusted:true,out:complete,book:complete?'':'0'},'only a complete stack fades at the real last landing');
   if(complete){
    await run(399);assert((await state()).guarded);
    await run(1);assert(!(await state()).guarded);
    await tap('#bRetry');assert((await state()).running);
    assert.equal(await page.locator('#stack').count(),0);
   }else{
    await run(729);assert.equal(await page.locator('#stack.out').count(),0);
    await run(1);assert.equal(await page.locator('#stack.out').count(),1,'missing thumbnail keeps the original three-thumb 730ms deadline');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS: real last stack landing and result tap guard; four complete thumbnails='+complete);
  }finally{await page.close()}
 }
};
