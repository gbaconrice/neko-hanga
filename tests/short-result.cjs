'use strict';
const assert=require('node:assert/strict');

module.exports=async function shortResult(browser,{html}={}){
 const page=await browser.newPage({viewport:{width:320,height:420},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.gravity.place/**',r=>r.abort());
  if(html)await page.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  const epoch=Date.UTC(2026,0,1);
  await page.clock.install({time:epoch});await page.clock.pauseAt(epoch+1000);
  await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
  const inset=await page.addStyleTag({content:'#app{padding-bottom:46px}'});
  const run=ms=>page.clock.runFor(ms);
  const wait=async(fn,label)=>{for(let i=0;i<90;i++){if(await fn())return;await run(25)}assert.fail(label)};
  const tap=async sel=>{
   const {x,y}=await page.locator(sel).evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(!e.contains(document.elementFromPoint(x,y)))throw Error('No touch hit: '+e.id);
    return {x,y};
   });
   await page.touchscreen.tap(x,y);
  };
  const geometry=()=>page.evaluate(()=>{
   const by=id=>document.getElementById(id);
   const rect=id=>by(id).getBoundingClientRect().toJSON(),art=rect('bookPage'),book=rect('book'),sheet=rect('bookSheet'),foot=rect('bookFoot'),best=rect('bookBest');
   const readable=id=>{
    const e=by(id),r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);
    const text=range.getBoundingClientRect();
    return !!e.textContent&&r.width>0&&text.left>=r.left-1&&text.right<=r.right+1&&text.top>=foot.top&&text.bottom<=foot.bottom;
   };
   const arrow=id=>{const e=by(id),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return {w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y))};};
   return {active:by('bookSheet').classList.contains('shortResult'),view:[innerWidth,innerHeight],art,book,sheet,foot,best,
    bestParent:by('bookBest').parentNode.id,prev:arrow('bookPrev'),next:arrow('bookNext'),
    labels:['bookName','bookPts','bookCount','bookTags'].map(readable)};
  });
  await wait(()=>page.evaluate(()=>window.__pz?.state().artReady),'art');
  await run(435);await tap('#bStart');await run(435);await tap('#companionChoices button[data-cat-id="white"]');
  await wait(()=>page.evaluate(()=>{const s=window.__pz.state();return s.running&&!s.busy&&!s.guarded}),'playable paper');
  // Two completed pages, then use a real miss to open the results.
  await page.evaluate(()=>{
   const p=window.__pz,c=p.cur(),long=p.W.findIndex(w=>w.n==='パン生地のそばでひと休み');
   p.works().push({mi:0,sp:0,flip:0,pts:120,tags:['うっとり']},{mi:long,sp:5,flip:0,pts:890,tags:['フィーバー','めろめろ']});
   p.setPrints(2);p.setLives(1);c.v=c.sol.slice();c.v[0]++;
  });
  await tap('#bPrint');await run(320);
  const bookPage=label=>wait(()=>page.locator('#bookCount').textContent().then(v=>v===label),label);
  await bookPage('1 / 2');
  const first=await geometry();
  assert(first.active&&first.next.hit&&first.labels.every(Boolean),'readable compact result and touch controls');
  await tap('#bookNext');await bookPage('2 / 2');
  const long=await geometry();
  assert.equal(await page.locator('#bookName').textContent(),'★ パン生地のそばでひと休み');
  assert.equal(await page.locator('#bookPts').textContent(),'+890点');
  assert.equal(await page.locator('#bookTags').textContent(),'フィーバー・めろめろ');
  assert(long.labels.every(Boolean)&&long.prev.hit);
  for(const arrow of [long.prev,long.next])assert.deepEqual([arrow.w,arrow.h],[44,44]);
  assert.equal(long.foot.height,58);
  const s=Math.max(40,Math.floor(Math.min(long.book.width-18,long.book.height-80)));
  assert.deepEqual([long.art.width,long.art.height],[s,s]);
  assert.equal(long.art.left+long.art.width/2,long.book.left+long.book.width/2);
  assert(long.bestParent==='bookSheet'&&long.best.left>=long.art.right&&long.best.bottom<=long.foot.top);
  for(const [width,height,bottom,active] of [
    [320,421,46,true],[321,420,46,true],[391,420,46,true],[391,420,12,true],
    [392,420,46,false],[392,420,12,false],[390,600,46,false]
  ]){
   await inset.evaluate((e,b)=>{e.textContent='#app{padding-bottom:'+b+'px}'},bottom);
   await page.setViewportSize({width,height});
   await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
   await run(60);
   const z=await geometry(),where=width+'×'+height+' bottom '+bottom;
   assert.deepEqual(z.view,[width,height],where);
   assert.equal(z.active,active,'short result scope: '+where);
   if(!active){
    assert.equal(z.bestParent,'bookPage');assert.equal(z.sheet.width,z.art.width);
    for(const arrow of [z.prev,z.next])assert.deepEqual([arrow.w,arrow.h],[42,42]);
    continue;
   }
   assert(z.labels.every(Boolean)&&z.prev.hit,where+' keeps the caption and input visible');
   assert.equal(z.foot.height,58);
   const size=Math.max(40,Math.floor(Math.min(z.book.width-18,z.book.height-80)));
   assert.deepEqual([z.art.width,z.art.height],[size,size]);
   assert.equal(z.art.left+z.art.width/2,z.book.left+z.book.width/2);
   assert(z.bestParent==='bookSheet'&&z.best.left>=z.art.right&&z.best.bottom<=z.foot.top);
   for(const arrow of [z.prev,z.next])assert.deepEqual([arrow.w,arrow.h],[44,44]);
  }
  assert.deepEqual(errors,[]);console.log('PASS: short result caption, full best label, 44px page arrows, and unchanged larger results at the 392px and standard-height boundaries.');
 }finally{await page.close()}
};
