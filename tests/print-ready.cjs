'use strict';
const assert=require('node:assert/strict');

module.exports=async function printReady(browser,{html}={}){
 const page=await browser.newPage({viewport:{width:390,height:600},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.gravity.place/**',r=>r.abort());
  if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  const epoch=Date.UTC(2026,0,1);
  await page.clock.install({time:epoch});await page.clock.pauseAt(epoch+1000);
  await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
  const run=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>window.__pz.state());
  const wait=async(fn,label)=>{for(let i=0;i<90;i++){if(await fn())return;await run(25)}assert.fail(label)};
  const idle=()=>wait(async()=>{const s=await state();return s.running&&!s.busy&&!s.guarded&&!s.revealing},'playable paper');
  const tap=async(sel,dx=0)=>{
   const {x,y}=await page.locator(sel).evaluate((e,dx)=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2+dx,y=r.y+r.height/2;
    if(!e.contains(document.elementFromPoint(x,y)))throw Error('No touch hit: '+e.id);
    return {x,y};
   },dx);
   await page.touchscreen.tap(x,y);
  };
  const appearance=()=>page.evaluate(()=>{
   const p=document.getElementById('bPrint'),r=p.getBoundingClientRect(),s=getComputedStyle(p,'::after');
   const paper=document.getElementById('paper'),c=getComputedStyle(paper,'::after');
   return {inner:s.content!=='none',width:s.borderTopWidth,inset:s.top,animation:s.animationName,
    aligned:paper.classList.contains('aligned'),corners:c.backgroundImage!=='none',focus:p.matches(':focus-visible'),
    outline:getComputedStyle(p).outlineStyle,box:[r.x,r.y,r.width,r.height],hint:document.getElementById('hint').textContent};
  });
  const dial='#knobs .kn:last-child .dial';
  const almost=()=>page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice();c.v[c.v.length-1]--});
  await wait(()=>page.evaluate(()=>window.__pz?.state().artReady),'art');
  await page.evaluate(()=>window.__pz.rareOff(true));
  await run(435);await tap('#bStart');await run(435);await tap('#companionChoices button[data-cat-id="white"]');await idle();
  const before=await appearance(),timer=await state();assert(!before.inner&&!before.aligned);
  assert.deepEqual([timer.baseTime,timer.tMax,timer.dM,timer.dU],[40,40,40*(1-.8),18]);
  await almost();await tap(dial,15);
  const ready=await appearance();assert(ready.inner&&ready.aligned&&ready.corners,'one-step alignment adds only the print-ready inner frame');
  assert.deepEqual([ready.width,ready.inset,ready.animation,ready.box],['1px','5px','none',before.box]);
  assert.equal(ready.hint,'「刷る」を押しましょう');
  await page.locator('#bHelp').focus();await page.keyboard.press('Tab');
  const focus=await appearance();assert(focus.inner&&focus.focus&&focus.outline!=='none','keyboard outline is retained');
  await tap(dial,-15);assert(!(await appearance()).inner);
  await tap(dial,15);assert((await appearance()).inner);
  await tap('#bPrint');assert(!(await appearance()).inner);assert.equal((await state()).rollMs,420);
  await run(665);await tap('#bPrint');await run(405);await idle();assert(!(await appearance()).inner);

  await almost();await tap(dial,15);assert((await appearance()).inner);
  await page.evaluate(()=>window.__pz.setLives(1));
  const timer2=await state();await run(Math.ceil(timer2.tLeft*1000)+34);
  assert.equal((await state()).lives,0);assert.equal(await page.locator('#over.on').count(),0);
  const deadline=await appearance();
  assert(deadline.aligned&&deadline.corners&&!deadline.inner,'reduced motion keeps legacy paper corners but stops the ready frame at timeout');
  assert.deepEqual(errors,[]);
  console.log('PASS: print-ready frame shows only while aligned, preserves keyboard outline, paper and timing, and clears on print, advance and timeout.');
 }finally{await page.close()}
};
