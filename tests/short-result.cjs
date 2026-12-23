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
  // Record trusted contact/release/click. A UA may draw :active briefly after touchend.
  await page.addInitScript(()=>{
   const wallNow=performance.now.bind(performance);
   window.bookTouchEvidence=[];
   for(const type of ['pointerdown','pointerup','touchend','click']){
    document.addEventListener(type,e=>{
     const t=e.target.closest?.('#bookPrev,#bookNext,#bookCount');if(!t)return;
     const f=e.changedTouches?.[0]||e,x=f.clientX,y=f.clientY;
     bookTouchEvidence.push({id:t.id,type,trusted:e.isTrusted,pointer:e.pointerType,pointerId:e.pointerId,
      count:e.touches?.length,hit:t.contains(document.elementFromPoint(x,y)),at:wallNow()});
    },{capture:true,passive:true});
   }
  });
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
  // In the ordinary book, recover at most 10px for a specialty title only when it fits.
  await page.evaluate(async()=>{
   const p=window.__pz,mi=p.W.findIndex(w=>w.n==='うちわで涼む');
   if(mi<0)throw Error('Missing fixture artwork');
   p.works().push({mi,sp:2,flip:0,pts:240,tags:['うっとり']});
   await p.bookTurn(1,false);await document.fonts.ready;
  });
  await bookPage('2 / 3');
  await inset.evaluate(e=>{e.textContent='#app{padding-bottom:34px}'});
  const caption=()=>page.evaluate(()=>{
   const e=document.getElementById('bookName'),foot=document.getElementById('bookFoot'),r=document.createRange();r.selectNodeContents(e);
   const box=id=>document.getElementById(id).getBoundingClientRect().toJSON();
   return {width:e.getBoundingClientRect().width,natural:r.getBoundingClientRect().width,height:e.offsetHeight,
    gap:getComputedStyle(foot).gap,tight:foot.classList.contains('fitTitle'),prev:box('bookPrev'),next:box('bookNext')};
  });
  const sizeTo=async(width,height)=>{
   await page.setViewportSize({width,height});await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await run(60);
  };
  await sizeTo(390,600);
  await sizeTo(390,600+101-(await caption()).width);
  const wideTitle=await caption();
  assert.equal(wideTitle.width,101,'fixture uses the near-limit ordinary caption');
  assert(wideTitle.natural>111&&!wideTitle.tight&&wideTitle.gap==='8px','a long title retains the default spacing');
  await tap('#bookNext');await bookPage('3 / 3');
  const exact=await caption();
  assert.equal(await page.locator('#bookName').textContent(),'★ うちわで涼む');
  assert.deepEqual([exact.width,exact.gap,exact.tight],[111,'3px',true]);
  assert(wideTitle.width<exact.natural&&exact.natural<=exact.width,'full title fits with no clipping allowance');
  assert.deepEqual([exact.prev,exact.next,exact.height],[wideTitle.prev,wideTitle.next,wideTitle.height]);
  // Exercise the strict fractional boundary without changing the production title or font.
  const setSpacing=value=>page.locator('#bookName').evaluate((e,value)=>{
   e.style.letterSpacing=value;window.dispatchEvent(new Event('resize'));
  },value);
  const length=(await page.locator('#bookName').textContent()).length;
  await setSpacing((111+.25-exact.natural)/length+'px');
  const over=await caption();
  assert(over.natural>111&&over.natural<111.5,'fixture exceeds the budget by a fraction: '+over.natural);
  assert.deepEqual([over.width,over.gap,over.tight],[101,'8px',false],'any overflow keeps the default gap');
  await setSpacing('');
  assert.deepEqual(await caption(),exact,'space returns only once the full original title fits');
  const recordedTap=async id=>{
   const skip=await page.evaluate(()=>bookTouchEvidence.length);
   await tap('#'+id);
   const events=await page.evaluate(n=>bookTouchEvidence.slice(n),skip);
   assert.deepEqual(events.map(e=>e.type),['pointerdown','pointerup','touchend','click'],id+' one contact, release, and click');
   assert(events.every(e=>e.id===id&&e.trusted&&e.hit),id+' trusted input hits its actual element');
   assert.equal(events[2].count,0,'the finger has lifted');
   assert.equal(events[0].pointerId,events[1].pointerId);
   assert(events.filter(e=>e.type!=='touchend').every(e=>e.pointer==='touch'));
   return events.at(-1).at;
  };
  const previousRest=()=>page.evaluate(()=>{
   const by=id=>document.getElementById(id),title=by('bookName'),foot=by('bookFoot'),range=document.createRange();
   range.selectNodeContents(title);
   const arrow=id=>{
    const e=by(id),r=e.getBoundingClientRect();
    return {rect:r.toJSON(),active:e.matches(':active'),transform:getComputedStyle(e).transform,
      hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
   };
   const p=arrow('bookPrev'),n=arrow('bookNext');
   return {page:by('bookCount').textContent,p,n,labels:['bookName','bookPts','bookCount','bookTags'].map(id=>by(id).textContent),caption:{width:title.getBoundingClientRect().width,
    natural:range.getBoundingClientRect().width,height:title.offsetHeight,gap:getComputedStyle(foot).gap,
    tight:foot.classList.contains('fitTitle'),prev:p.rect,next:n.rect}};
  });
  const previousClick=await recordedTap('bookPrev');await bookPage('2 / 3');
  const observed=await previousRest();
  assert.equal(observed.page,'2 / 3');assert(observed.p.hit&&observed.n.hit);
  assert.equal(observed.n.active,false);
  assert.equal(observed.n.transform,'none');
  const pressed={...wideTitle.prev,y:wideTitle.prev.y+2,top:wideTitle.prev.top+2,bottom:wideTitle.prev.bottom+2};
  assert.equal(observed.p.transform,observed.p.active?'matrix(1, 0, 0, 1, 0, 2)':'none');
  assert.deepEqual(observed.caption,{...wideTitle,prev:observed.p.active?pressed:wideTitle.prev},'only the intentional pressed CSS may offset the live rect');
  // Tap an actual neutral label, not an arrow, to observe this same page with neither
  // arrow pressed. This is a different action, not a repeated click or a timing allowance.
  await recordedTap('bookCount');
  const rest=await previousRest();
  assert.equal(rest.page,'2 / 3');assert.deepEqual(rest.labels,observed.labels);
  assert(rest.p.hit&&rest.n.hit&&!rest.p.active&&!rest.n.active);
  assert.deepEqual([rest.p.transform,rest.n.transform],['none','none']);
  assert.deepEqual(rest.caption,wideTitle,'the neutral state restores the entire original caption and both hitboxes exactly');
  // A real subsequent sequence turns exactly one page per tap without a wait for UA :active.
  const nextClick=await recordedTap('bookNext');await bookPage('3 / 3');
  const againClick=await recordedTap('bookPrev');await bookPage('2 / 3');
  const finalClick=await recordedTap('bookNext');await bookPage('3 / 3');
  assert(nextClick>=previousClick&&againClick>=nextClick&&finalClick>=againClick);
  console.log('Book touch sequence ms (observation only): '+JSON.stringify([againClick-nextClick,finalClick-againClick]));
  await sizeTo(320,420);
  const tiny=await geometry(),tinyTitle=await caption();
  assert(tiny.active&&tiny.prev.hit&&!tinyTitle.tight&&tinyTitle.width>=tinyTitle.natural);
  assert.equal(tiny.prev.w,44);
  assert.deepEqual(errors,[]);console.log('PASS: short result caption, 44px arrows, boundary layout, and near-limit specialty titles without changing arrow geometry.');
 }finally{await page.close()}
};
