'use strict';
const assert=require('node:assert/strict');

module.exports=async function printPointerEpoch(browser,{html}={}){
 const page=await browser.newPage({viewport:{width:390,height:600},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.gravity.place/**',r=>r.abort());
  if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.addInitScript(()=>{
   window.printClicks=[];
   document.addEventListener('click',e=>{
    if(e.isTrusted&&e.target.closest('#bPrint'))window.printClicks.push({
     pointerId:e.pointerId,detail:e.detail,mi:window.__pz?.cur()?.va.mi
    });
   },true);
  });
  const t=Date.UTC(2026,0,1);
  await page.clock.install({time:t});await page.clock.pauseAt(t+1000);
  const run=ms=>page.clock.runFor(ms);
  const wait=async f=>{
   for(let i=0;i<160;i++){
    if(await page.evaluate(f))return;
    await run(20);
   }
   assert.fail('the expected game state did not arrive');
  };
  const ready=()=>wait(()=>{const s=__pz.state();return s.running&&!s.busy&&!s.guarded&&!s.revealing;});
  const p=async(selector,dx=0)=>page.locator(selector).evaluate((el,dx)=>{
   const r=el.getBoundingClientRect(),x=r.left+r.width/2+dx,y=r.top+r.height/2;
   if(!el.contains(document.elementFromPoint(x,y)))throw Error('target is not touchable: '+el.id);
   return {x,y};
  },dx);
  const tap=async(selector,dx)=>{const {x,y}=await p(selector,dx);await page.touchscreen.tap(x,y);};
  const state=()=>page.evaluate(()=>__pz.state());
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function start(){
   await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
   await wait(()=>window.__pz?.state().artReady&&!__pz.state().guarded);
   await tap('#bStart');await wait(()=>!__pz.state().guarded);
   await tap('#companionChoices button[data-cat-id="white"]');await ready();
  }
  await start();
  await tap('#knobs .kn:first-child .dial',15);
  await run(Math.floor(((await state()).tLeft-.24)*1000));
  const old=await page.evaluate(()=>__pz.cur().va.mi);
  const button=await p('#bPrint');
  await touch('touchStart',[{...button,id:1}]);
  await run(1400);await ready();
  const next=await page.evaluate(()=>__pz.cur().va.mi);
  assert.notEqual(next,old);assert.equal((await state()).lives,2,'the old paper timed out');
  await touch('touchEnd');
  const release=await page.evaluate(()=>printClicks.at(-1));
  assert(release?.pointerId>=0&&release.detail>0&&release.mi===next,'a trusted old touch produced a pointer click on the new paper');
  assert.equal((await state()).lives,2,'a release from the old paper must not print the new paper');
  await tap('#bPrint');
  assert.equal((await state()).lives,1,'the next deliberate touch is not consumed');
  await ready();
  await page.locator('#bPrint').focus();await page.keyboard.press('Space');
  assert.equal((await state()).lives,0,'keyboard activation still prints');
  assert.equal(await page.evaluate(()=>printClicks.at(-1).detail),0);

  await start();
  const current=await p('#bPrint');
  await touch('touchStart',[{...current,id:1}]);
  await touch('touchCancel');await run(50);
  assert.equal((await state()).lives,3,'a cancelled contact does not print');
  await page.locator('#bPrint').evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1})));
  assert.equal((await state()).lives,2,'a click with no pointer ID still prints');
  await ready();await tap('#bPrint');
  assert.equal((await state()).lives,1,'new touch after cancellation also has normal effect');
  assert.deepEqual(errors,[]);
  console.log('PASS: old touch cannot print across the paper boundary; new touch, keyboard, pointerless click and cancellation keep their behaviour.');
 }finally{await page.close();}
};
