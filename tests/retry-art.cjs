'use strict';
const assert=require('node:assert/strict');

module.exports=async function retryArt(browser,{html}={}){
 const page=await browser.newPage({viewport:{width:390,height:600},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
 const errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.gravity.place/**',r=>r.abort());
  if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.addInitScript(()=>{
   let seed=281;
   window.setRetryArtSeed=n=>{seed=n};
   Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
  });
  const epoch=Date.UTC(2026,0,1);
  await page.clock.install({time:epoch});await page.clock.pauseAt(epoch+1000);
  await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
  const run=ms=>page.clock.runFor(ms),state=()=>page.evaluate(()=>window.__pz.state());
  const wait=async(fn,label)=>{for(let i=0;i<90;i++){if(await fn())return;await run(25)}assert.fail(label)};
  const idle=()=>wait(async()=>{const s=await state();return s.running&&!s.busy&&!s.revealing&&!s.guarded},'playable paper');
  const tap=async sel=>{
   const {x,y}=await page.locator(sel).evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(!e.contains(document.elementFromPoint(x,y)))throw Error('No touch hit: '+e.id);
    return {x,y};
   });
   await page.touchscreen.tap(x,y);
  };
  const paper=()=>page.evaluate(()=>{
   const p=window.__pz,c=p.cur(),s=p.state();
   return {id:c.va.mi,rules:{ax:c.ax,M:c.M,sol:c.sol,flip:c.va.flip,base:s.baseTime}};
  });
  const result=async()=>{
   await page.evaluate(()=>{const p=window.__pz,c=p.cur();p.setLives(1);c.v=c.sol.slice();c.v[0]++});
   await tap('#bPrint');await run(320);assert.equal(await page.locator('#over.on').count(),1);
  };
  await wait(()=>page.evaluate(()=>window.__pz?.state().artReady),'art');
  await page.evaluate(()=>window.__pz.rareOff(true));
  await run(435);await tap('#bStart');await run(435);
  const count=await page.evaluate(()=>window.__pz.W.length),seed=21239;
  let s=seed;const expected=Array.from({length:count},(_,i)=>i);
  for(let i=count-1;i>0;i--){
   const j=Math.floor(((s=s*16807%2147483647)-1)/2147483646*(i+1));
   [expected[i],expected[j]]=[expected[j],expected[i]];
  }
  expected.reverse();
  await page.evaluate(n=>window.setRetryArtSeed(n),seed);await tap('#companionChoices button[data-cat-id="white"]');await idle();
  const first=await paper();assert.equal(first.id,expected[0],'first game uses the unmodified shuffled draw');
  await result();assert.equal(await page.locator('#oPrints').textContent(),'0枚');
  await run(435);await page.evaluate(n=>window.setRetryArtSeed(n),seed);await tap('#bRetry');await idle();
  const retry=await paper();
  assert.notEqual(retry.id,first.id,'retry skips the visible opening even after zero finished prints');
  assert.deepEqual(retry.rules,first.rules,'only the drawing changes in the same random state');
  const seen=[retry.id];
  for(let i=0;i<4;i++){
   await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});
   await tap('#bPrint');await run(665);await tap('#bPrint');await run(400);await idle();
   seen.push((await paper()).id);
  }
  assert.deepEqual(seen,[...expected.slice(1,5),expected[0]],'move only the repeated art past the four-paper opening');
  assert.deepEqual(errors,[]);
  console.log('PASS: original first draw; four fresh retry pictures after zero prints, with the same puzzle rules.');
 }finally{await page.close()}
};
