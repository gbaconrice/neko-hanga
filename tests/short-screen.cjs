'use strict';
const assert=require('node:assert/strict');
const startWithCompanion=require('./choose-companion.cjs');

// The viewport is real Chromium. The URL invokes the shipped upper-inset
// override; the CSS fixture gives desktop Chromium a 34px bottom safe area.
module.exports=async function shortScreens(browser,{body,reportOnly=false}={}){
 const measured=[];
 for(const [width,height,top,next] of [
  [320,480,24,6],[375,480,24,5],[390,480,24,6],[414,480,24,6],
  [320,480,74,6],[390,480,74,6],[320,470,74,6],[414,470,24,6],
  [320,420,74,6],[320,469,74,6],[390,600,74,6],[390,844,98,6]
 ]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://cdn.gravity.place/**',r=>r.abort());
   if(body)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}));
   await page.clock.install();
   await page.addInitScript(()=>{
    let seed=101;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
   });
   await page.goto('http://127.0.0.1:4173/?debug=1&top='+top);
   await page.waitForFunction(()=>window.__pz?.state().artReady);
   await page.addStyleTag({content:'#app{padding-bottom:46px}'});
   await page.evaluate(()=>{window.__pz.rareOff(true);window.__pz.tapGuard(0)});
   await startWithCompanion(page,{touch:true});
   const idle=()=>page.waitForFunction(()=>{const s=window.__pz.state();return s.running&&!s.busy});
   await idle();
   async function geometry(){
    return page.evaluate(()=>{
     const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}};
     const q=s=>document.querySelector(s),paper=rect(q('#paper')),guide=rect(q('#guideLine')),stage=rect(q('#stage')),print=rect(q('#bPrint')),help=rect(q('#bHelp'));
     const els=[...document.querySelectorAll('#knobs .dial')],dials=els.map(rect);
     const nearEdgeHits=dials.every((r,i)=>[-27,-18,0,18,27].every(dx=>document.elementFromPoint(r.x+r.w/2+dx,r.y+r.h/2)?.closest('.kn')===els[i].parentNode));
     const buttonHit=(id,r)=>[[0,0],[-22,0],[22,0],[0,-22],[0,22]].every(([dx,dy])=>document.elementFromPoint(r.x+r.w/2+dx,r.y+r.h/2+dy)?.closest(id)===q(id));
     const printHit=buttonHit('#bPrint',print)&&buttonHit('#bHelp',help);
     const assertBox=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.y,b.y));
     const tagBoxes=[...document.querySelectorAll('#knobs .tags')].map(rect);
     const overlappedTags=dials.some(d=>tagBoxes.some(t=>assertBox(d,t)>0));
     const marked={x:paper.x-3,y:paper.y-3,r:paper.r+3,b:paper.b+3};
     return {paper,guide,stage,print,help,dials,tagBoxes,nearEdgeHits,printHit,
      paperDialMaxOverlap:Math.max(...dials.map(d=>assertBox(paper,d))),
      marksDialMaxOverlap:Math.max(...dials.map(d=>assertBox(marked,d))),
      marksPrintOverlap:assertBox(marked,print)+assertBox(marked,help),
      guideOverlap:assertBox(paper,guide),overlappedTags,
      compact:getComputedStyle(q('.tags')).position==='absolute',
      onSide:q('#game').classList.contains('compact-side')};
    });
   }
   await page.clock.runFor(350);
   const early=await geometry();
   assert.equal(early.dials.length,2);
   assert(!early.compact&&!early.onSide);
   await page.evaluate(n=>{const p=window.__pz,c=p.cur(); p.setPrints(n===6?13:6);c.v=c.sol.slice()},next);
   await page.tap('#bPrint');
   await page.clock.runFor(660);
   await page.tap('#bPrint');
   await page.clock.runFor(550);
   await idle();
   await page.clock.runFor(350);
   const late=await geometry();
   assert.equal(late.dials.length,next);
   const compact=height>=470&&height<=480;
   if(!reportOnly){
    assert.equal(late.compact,compact);
    assert.equal(late.onSide,compact&&top===74);
   }
   if(!reportOnly&&height>=470){
    assert(late.paper.w>=120&&late.paper.y>=late.stage.y&&late.paper.b<=late.stage.b,JSON.stringify({width,height,top,paper:late.paper,stage:late.stage}));
    assert.equal(late.paperDialMaxOverlap,0);
    assert.equal(late.marksDialMaxOverlap,0);
    assert.equal(late.marksPrintOverlap,0);
    assert.equal(late.guideOverlap,0);
    assert(late.nearEdgeHits&&late.printHit);
    assert.equal(late.print.h,54);
    assert(late.print.w>=84&&late.help.w>=84);
    assert(late.dials.every(d=>d.w===(height<=690?58:72)&&d.h===d.w));
    const expectedBottom=height-46; // fixture: 34px safe area plus the app's 12px padding
    if(!(late.print.b<=expectedBottom&&late.help.b<=expectedBottom)){
     const onFailure=await page.evaluate(()=>{
      const print=document.getElementById('bPrint'),help=document.getElementById('bHelp'),app=document.getElementById('app');
      const button=e=>({active:e.matches(':active'),transform:getComputedStyle(e).transform,currentBottom:e.getBoundingClientRect().bottom});
      return {viewport:[innerWidth,innerHeight],visualViewport:[visualViewport.width,visualViewport.height],
       appBottom:app.getBoundingClientRect().bottom,appPaddingBottom:getComputedStyle(app).paddingBottom,
       rowBottom:print.parentElement.getBoundingClientRect().bottom,print:button(print),help:button(help)};
     });
     assert.fail('Safe-area button bounds: '+JSON.stringify({case:[width,height],top,knobs:next,chromium:browser.version(),
      expectedBottom,measured:{print:late.print,help:late.help,stage:late.stage,compact:late.compact,onSide:late.onSide},onFailure}));
    }
    if(compact)assert(!late.overlappedTags);
    if(!late.onSide)assert(late.print.y>=Math.max(...late.dials.map(d=>d.b)));
   }
   const d=late.dials.at(-1),axis=next-1;
   const vector=()=>page.evaluate(i=>window.__pz.cur().v[i],axis);
   const v=await vector();
   await page.touchscreen.tap(d.x+d.w/2+18,d.y+d.h/2);
   const right=(await vector())-v;
   await page.touchscreen.tap(d.x+d.w/2-18,d.y+d.h/2);
   const back=(await vector())-v;
   if(!reportOnly){assert.equal(right,1);assert.equal(back,0);}
   if(!reportOnly&&top===74&&(width===390&&height===480||width===320&&height===470)){
    for(const [w,h,enabled] of [[319,480,false],[320,480,true],[414,480,true],[415,480,false],[width,469,false],[width,470,true],[width,481,false],[width,height,true]]){
     await page.setViewportSize({width:w,height:h});
     await page.waitForFunction(active=>{
      const tag=document.querySelector('#knobs .tags');
      return (getComputedStyle(tag).position==='absolute')===active &&
        document.getElementById('game').classList.contains('compact-side')===active;
     },enabled);
     if(enabled){
      const r=await geometry();
      assert.equal(r.paperDialMaxOverlap,0);
      assert(r.nearEdgeHits&&r.printHit);
     }
    }
    // A captured knob drag remains a knob gesture even after reaching a print button.
    const old=await page.evaluate(()=>{const p=window.__pz,s=p.state();return [s.lives,s.helps,s.prints,s.score]});
    const btn=late.print;
    await page.mouse.move(d.x+d.w/2,d.y+d.h/2);
    await page.mouse.down();
    await page.mouse.move(btn.x+btn.w/2,btn.y+btn.h/2,{steps:5});
    await page.mouse.up();
    for(let i=0;i<6;i++) await page.touchscreen.tap(d.x+d.w/2+16,d.y+d.h/2);
    assert.deepEqual(await page.evaluate(()=>{const s=window.__pz.state();return [s.lives,s.helps,s.prints,s.score]}),old);
    // The production order is unchanged: sound, help, print. Dials are pointer-only.
    await page.focus('#mute');await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'bHelp');
    await page.evaluate(()=>{const p=window.__pz,c=p.cur();c.v=c.sol.slice();c.v[0]--;c.v[1]--});
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>window.__pz.state().helps),old[1]-1);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'bPrint');
    await page.evaluate(()=>window.__pz.setLives(1,true));
    await page.keyboard.press('Space');
    const fitNotice=id=>page.evaluate(id=>{
      const t=document.getElementById(id),r=t.getBoundingClientRect(),s=document.getElementById('stage').getBoundingClientRect();
      return {hidden:t.hidden,text:t.textContent,bounds:r.toJSON(),stage:s.toJSON(),width:t.clientWidth,textWidth:t.firstElementChild.scrollWidth,ok:t.textContent.length>0&&!t.hidden&&r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom&&t.firstElementChild.scrollWidth<=t.clientWidth};
    },id);
    const toast=await fitNotice('toast');assert(toast.ok,JSON.stringify(toast));
    await page.clock.runFor(340);
    const banner=await fitNotice('lastBanner');assert(banner.ok,JSON.stringify(banner));
    await page.clock.runFor(800);await idle();await page.clock.runFor(350);
    const rescue=await geometry();
    assert.equal(rescue.dials.length,2);
    assert(!rescue.compact&&!rescue.onSide);
    assert.equal(rescue.paperDialMaxOverlap,0);
    await page.tap('#bPrint');await page.clock.runFor(520);
    assert(await page.locator('#over').evaluate(e=>e.classList.contains('on')));
    await page.focus('#bRetry');await page.keyboard.press('Enter');await idle();await page.clock.runFor(350);
    const retry=await geometry();
    assert.equal(retry.dials.length,2);assert(!retry.compact&&!retry.onSide);
    assert.equal(await page.evaluate(()=>window.__pz.state().score),0);
   }
   assert.deepEqual(errors,[]);
   measured.push({width,height,top,next,early,late,right,back});
  }finally{await page.close()}
 }
 console.log('PASS: short-screen controls',JSON.stringify(measured.map(({width,height,top,next,late,right,back})=>({
  viewport:[width,height],top,knobs:next,paper:late.paper.w,stage:late.stage.h,overlap:late.paperDialMaxOverlap,
  guide:late.guideOverlap,side:late.onSide,printWidth:late.print.w,tap:[right,back]
 }))));
 return measured;
};
