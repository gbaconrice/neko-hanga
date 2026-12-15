const startWithCompanion=require('./choose-companion.cjs');
// 加点の知らせ・結果の表示が、狭い画面でも欠けず、古い値のまま残らないこと。
// 注文とむだなしは外した。おたすけは10枚ごとの記念で1つ増える。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const SDK='window.AgentSDK={user:{getMyUserInfo:()=>Promise.resolve({data:{name:"テスト刷り師"}})}};';
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--no-sandbox']});
 const errors=[];
 for(const [w,h] of [[320,568],[390,844]]){
  const tag=' @'+w+'x'+h;
  const context=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.gravity.place/**',r=>r.fulfill({contentType:'text/javascript',body:SDK}));
  await page.clock.install();
  await page.goto('http://127.0.0.1:4173/?debug=1&top=74');
  await page.waitForFunction(()=>window.__pz?.state().artReady);
  await page.evaluate(()=>{window.__pz.rareOff(true);window.__pz.tapGuard(0)}); // 連打の受け流しは tests/qa.cjs で確かめる
  const st=()=>page.evaluate(()=>window.__pz.state());
  const idle=()=>page.waitForFunction(()=>{const s=window.__pz.state();return s.running&&!s.busy});
  const run=ms=>page.clock.runFor(ms);
  // ぴったり合わせて刷る。wait は刷ったあとに進める時間
  const good=async(wait=3000)=>{await idle();await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});await page.click('#bPrint');await run(wait)};
  const end=async()=>{await idle();await page.evaluate(()=>window.__pz.setLives(1));await page.click('#bPrint');await run(400);await run(6000)};
  const hint=()=>page.locator('#hint').textContent();
  // 最後の目盛りだけを残してタップ。ずらし直すと同じ紙の案内に戻る。
  const checkGuide=async help=>{
   const matches=()=>page.locator('.kn.axisHit').count(),n=await page.locator('.kn').count();
   assert.equal(await matches(),0,'a new sheet starts without ticks'+tag);
   const before=await hint(),b=await page.locator('.kn').first().boundingBox();
   await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice();c.v[0]--});
   const turn=right=>page.touchscreen.tap(b.x+b.width*(right ? .75 : .25),b.y+30);
   await turn(true);assert.equal(await hint(),'「刷る」を押しましょう');
   assert.equal(await matches(),n<=4?n:0,'ticks on simple sheets only'+tag);
   await turn(false);assert.equal(await hint(),before,'keep the instruction after moving away');
   assert.equal(await matches(),n<=4?n-1:0,'turning back clears just that mark'+tag);
   assert.equal(await page.locator('.kn:first-child.axisHit').count(),0,'the moved knob is no longer marked'+tag);
   if(help)await page.click('#bHelp');else await turn(true);
   assert.equal(await matches(),n<=4?n:0,'help and hand adjustment give the same ticks'+tag);
   assert.equal(await hint(),'「刷る」を押しましょう');
  };
  const noOld=t=>assert(!/注文|むだなし/.test(t),'orders and the neat bonus are gone: '+t);

  /* ---- 結果: ベストと同点のとき「あと0点」を出さない ---- */
  await startWithCompanion(page);await idle();
  // 最初におたすけを使っても、合ったつまみに操作の見本を出さず、タイマーを始めない。
  await page.evaluate(()=>{const random=Math.random;try{Math.random=()=>0;document.querySelector('#bHelp').click()}finally{Math.random=random}});
  assert.equal(await page.locator('.kn:first-child.axisHit').count(),1);
  assert.equal(await page.locator('.kn:not(.axisHit) .tip').count(),1);
  assert.equal((await st()).waitTouch,true);
  await end();
  assert.equal(await page.locator('#oCompare').textContent(),'');
  await page.click('#bRetry');await end();
  assert.equal(await page.locator('#oCompare').textContent(),'前回と同じ点','a tie with the best does not say 0 points to go'+tag);

  // 刷れなかった回も選んだ相棒が見える。絵本には作品を追加しない。
  assert(await page.locator('#bookCompanion').isVisible());
  assert(await page.evaluate(()=>{const img=document.querySelector('#bookCompanion');return img.naturalWidth>0&&img.currentSrc===document.querySelector('#companionHud').src}));
  assert(await page.locator('#bookSheet').isHidden());
  assert.equal(await page.evaluate(()=>window.__pz.works().length),0);

  /* ---- 注文の行は出ない。案内がない紙では空 ---- */
  await page.click('#bRetry');await idle();
  assert.equal(await hint(),'つまみを回して、＋印を重ねましょう');
  await checkGuide(false);
  for(let i=0;i<4;i++){await good(1000);noOld(await page.locator('#toast').textContent());await run(2000)}
  await idle();
  assert.equal(await hint(),'','no order line on a sheet without a guide'+tag);
  await checkGuide(false);
  // 背の高い細幅端末では、高さだけでつまみを小さくすると4列目がはみ出す。
  if(w===320){
   for(const [width,height] of [[320,710],[360,740],[375,812],[384,800]]){
    await page.setViewportSize({width,height});await run(100);
    const boxes=await page.locator('.kn.axisHit').evaluateAll(els=>els.map(e=>{
     const cell=e.getBoundingClientRect(),mark=getComputedStyle(e,'::after');
     return {left:cell.left,right:cell.right-parseFloat(mark.right)+2,dial:e.querySelector('.dial').offsetWidth};
    }));
    assert.equal(boxes.length,4);
    for(const b of boxes)assert(b.left>=0&&b.right<=width&&b.dial>=44,'all four dials and ticks fit '+width+' '+JSON.stringify(boxes));
   }
   await page.setViewportSize({width:w,height:h});await run(100);
  }
  /* ---- おたすけは5枚刷るごとに1つ増える(上限3)。記念の加点は10枚ごと ---- */
  let s=await st();assert.equal(s.prints,4);assert.equal(s.helps,1);
  await good(1000);
  let note=await page.locator('#toast span').textContent();
  assert(note.includes('おたすけ+1')&&!note.includes('枚達成'),'the fifth print gives one help '+note);noOld(note);
  assert.equal((await st()).helps,2);assert.equal(await page.locator('#hpN').textContent(),'×2','the help count is shown at once');
  // 連続表示と時間の棒に間を空ける。加点は案内欄から飛び、判定は肉球にだけ残る。
  const layout=await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   return {gap:box('.bar').top-box('#combo').bottom,guide:document.querySelector('#hint').textContent,
    judge:document.querySelector('#stampSlot .judge').alt,toast:document.querySelector('#toast span').textContent,
    space:box('#toast span').top-box('#toast').top};
  });
  assert(layout.gap>=2,'the combo clears the timer '+JSON.stringify(layout)+tag);
  assert.equal(layout.guide,'');assert(layout.judge&&!layout.toast.includes(layout.judge));
  assert(layout.space<=12,'no empty band above the notice text '+JSON.stringify(layout));
  await run(2000);await idle();await page.evaluate(()=>window.__pz.setPrints(9));await good(1000);
  note=await page.locator('#toast span').textContent();
  assert(note.includes('10枚達成')&&note.includes('おたすけ+1'),'the tenth print gives the milestone and one help '+note);
  assert.equal((await st()).helps,3);
  await run(2000);await idle();await page.evaluate(()=>window.__pz.setPrints(14));await good(1000);
  note=await page.locator('#toast span').textContent();
  assert(!note.includes('おたすけ'),'no help beyond the limit '+note);assert.equal((await st()).helps,3);
  /* ---- 後半の制限時間: つまみが6つの段階は下限を上げてある ---- */
  await run(2000);await idle();
  // 従来の下限(32/34/29/20秒)を割らず、重い紙は最速の操作の倍率+4秒まで延びる(詳しくは tests/timing.cjs)
  const base=async(old,fit,msg)=>{const s=await st();assert(s.baseTime>=old-1e-9,msg+' never below the old limit '+s.baseTime);assert(Math.abs(s.baseTime-Math.max(old,fit*s.best+4))<1e-6,msg+' '+s.baseTime+' best '+s.best)};
  await checkGuide(false);
  await base(32,2.4,'16th sheet (two rotations and a link)'+tag);
  await page.evaluate(()=>window.__pz.setPrints(23));await good();await idle();
  await base(34,2.4,'25th sheet (scale knob)'+tag);
  await page.evaluate(()=>window.__pz.setPrints(29));await good();await idle();
  await base(29,2.4,'31st sheet');
  await page.evaluate(()=>window.__pz.setPrints(59));await good();await idle();
  await base(20,2,'60th sheet: 2x the fastest play');
  await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});await page.click('#bPrint');await run(1000);
  await run(2000);await end();
  // 結果: 注文の札と、注文・むだなしの集計行はない。内訳の合計は得点と同じ
  assert.equal(await page.locator('#oOrders').count(),0);
  noOld(await page.locator('#over .head').textContent());
  s=await st();assert.deepEqual(Object.keys(s.tally).sort(),['base','combo','fever','mile','sp','time']);
  assert.equal(Object.values(s.tally).reduce((a,b)=>a+b,0),s.score,'the tally adds up to the score');
  assert.equal(await page.locator('#oNum').textContent(),String(s.score));

  /* ---- 結果の絵本: 見どころが多いページでも、枚数・得点・見どころが崩れない ---- */
  const works=await page.evaluate(()=>window.__pz.works().map(x=>(x.tags||[]).length));
  const rich=works.indexOf(Math.max(...works));assert(works[rich]>=2,'a page with two highlights exists '+JSON.stringify(works));
  noOld(await page.evaluate(()=>window.__pz.works().map(x=>(x.tags||[]).join('・')).join(' ')));
  await page.evaluate(i=>window.__pz.bookTurn(i,false),rich);await run(300);
  let cap=await page.evaluate(()=>{const g=s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right,h:r.height}};
   const tg=document.querySelector('#bookTags');return {foot:g('#bookFoot'),cap:g('#bookFoot .cap'),name:g('#bookName'),count:g('#bookCount'),pts:g('#bookPts'),tags:g('#bookTags'),cut:tg.scrollWidth>tg.clientWidth,text:document.querySelector('#bookFoot .meta').textContent}});
  assert(cap.count.h<=20&&cap.pts.h<=20,'the page number and the points stay on one line '+JSON.stringify(cap)+tag);
  assert(cap.tags.h<=20,'the highlights stay on one line '+JSON.stringify(cap)+tag);
  assert(cap.name.t>=cap.foot.t-1&&cap.tags.b<=cap.foot.b+1,'the caption stays inside the foot of the page '+JSON.stringify(cap)+tag);
  assert(cap.count.l>=cap.cap.l-1&&cap.pts.r<=cap.cap.r+1&&cap.tags.l>=cap.cap.l-1&&cap.tags.r<=cap.cap.r+1,'the caption does not run under the page buttons '+JSON.stringify(cap)+tag);
  assert.equal(cap.cut,false,'highlights are not cut '+cap.text+tag);
  // いちばんの一枚と長い作品名、3桁のページ番号・加点・見どころが重ならない。
  const bookLayout=await page.evaluate(async()=>{
   const q=window.__pz,all=q.works(),best=all.reduce((i,v,j)=>v.pts>all[i].pts?j:i,0);
   await q.bookTurn(best,false);
   const el=id=>document.getElementById(id),box=id=>el(id).getBoundingClientRect();
   const sample={bookCount:'100 / 125',bookName:'★ パン生地のそばでひと休み',bookPts:'+1234点',bookTags:'フィーバー・めろめろ'};
   const old={};for(const [id,v] of Object.entries(sample)){old[id]=el(id).textContent;el(id).textContent=v}
   const result={ribbon:box('bookBest').height>0&&box('bookBest').bottom<=box('bookCanvas').top,
    fits:Object.keys(sample).every(id=>el(id).scrollWidth<=el(id).clientWidth+1),
    arrows:['bookPrev','bookNext'].every(id=>box(id).width>=44&&box(id).height>=44),
    rows:box('bookName').bottom<=box('bookCount').top&&box('bookTags').bottom<=box('bookFoot').bottom&&box('bookFoot').bottom<=box('bRetry').top};
   for(const [id,v] of Object.entries(old))el(id).textContent=v;
   return result;
  });
  assert(Object.values(bookLayout).every(Boolean),'the book remains readable '+JSON.stringify(bookLayout)+tag);
  assert(await page.locator('#bookCompanion').isHidden());
  // 見どころが1つのページは、これまでどおり1行
  const plain=works.findIndex(n=>n===1);
  if(plain>=0){await page.evaluate(i=>window.__pz.bookTurn(i,false),plain);await run(300);
   const one=await page.evaluate(()=>{const a=document.querySelector('#bookCount').getBoundingClientRect(),b=document.querySelector('#bookTags').getBoundingClientRect();return Math.abs(a.bottom-b.bottom)});
   if(w>=390)assert(one<4,'a short caption keeps its single line');}

  /* ---- 加点の知らせ: 項目が多くても画面の外へ出ない ---- */
  await page.click('#bRetry');
  for(let i=0;i<4;i++){if(i===3)await page.evaluate(()=>window.__pz.forceSp(5));await good()}
  await idle();
  // 短い知らせは1行のまま
  await page.evaluate(()=>{window.__pz.setPrints(9);window.__pz.setLives(2,true)});
  await good(80); // 10枚目・5連続・★特色・おたすけ+1・肉球回復・フィーバーが重なる
  let t=await page.evaluate(()=>{const e=document.querySelector('#toast'),sp=e.querySelector('span'),a=e.getBoundingClientRect(),b=sp.getBoundingClientRect(),st=document.querySelector('#stage').getBoundingClientRect();
   return {box:[a.left,a.right],text:[b.left,b.right],h:b.height,stage:[st.left,st.right],msg:sp.textContent}});
  assert(await page.evaluate(()=>Number(getComputedStyle(document.querySelector('#toast')).zIndex)>
   Number(getComputedStyle(document.querySelector('.roller')).zIndex)),'the golden roller must not hide the rewards');
  for(const reward of ['★','10枚達成','おたすけ+1','肉球回復','フィーバー！'])assert(t.msg.includes(reward),'all rewards announced '+t.msg);
  assert(t.text[0]>=0&&t.text[1]<=w,'a long notice is not pushed off the screen '+JSON.stringify(t)+tag);
  assert(t.text[0]>=t.box[0]-1&&t.text[1]<=t.box[1]+1&&t.box[0]>=0&&t.box[1]<=w,'the notice text stays inside its card, and the card inside the screen (the card is mid-bounce here) '+JSON.stringify(t)+tag);
  await run(3000);await good(80);
  t=await page.evaluate(()=>{const sp=document.querySelector('#toast span');return {h:sp.getBoundingClientRect().height,msg:sp.textContent}});
  assert(t.h<=20,'a short notice stays on one line '+JSON.stringify(t)+tag);

  /* ---- 復活した紙に、ラストチャンスの案内が残らない ---- */
  await run(3000);await idle();await page.evaluate(()=>window.__pz.setLives(1,true));await page.click('#bPrint');await run(2200);await idle();
  s=await st();assert.equal(s.lastMode,true);assert.equal(await hint(),'刷れたら復活。時間は5秒です');
  await checkGuide(true);
  await page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});await page.click('#bPrint');await run(1000);
  assert((await page.locator('#toast span').textContent()).includes('復活！'));
  assert.equal(await hint(),'','the last-chance guide is cleared once revived'+tag);
  await context.close();

  // 動きの軽減時は特色の光で絵を隠さない。早送りしても前の紙の札が残らない。
  if(w===320){
   const reduced=await browser.newPage({viewport:{width:w,height:h},reducedMotion:'reduce',hasTouch:true,isMobile:true});
   reduced.on('pageerror',e=>errors.push(e.message));
   await reduced.route('https://cdn.gravity.place/**',r=>r.fulfill({contentType:'text/javascript',body:SDK}));
   await reduced.clock.install();
   await reduced.goto('http://127.0.0.1:4173/?debug=1&top=74');
   await reduced.waitForFunction(()=>window.__pz?.state().artReady);
   await reduced.evaluate(()=>{window.__pz.tapGuard(0);window.__pz.forceSp(2)});
   await startWithCompanion(reduced);
   await reduced.waitForFunction(()=>window.__pz.state().running&&!window.__pz.state().busy);
   await reduced.clock.pauseAt(new Date(await reduced.evaluate(()=>Date.now()+300)));
   await reduced.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice();document.querySelector('#bPrint').click()});
   await reduced.clock.runFor(600);
   assert.equal(await reduced.locator('.flash').isVisible(),false,'the gold flash cannot obscure the still cat');
   assert(await reduced.locator('#toast').isVisible());
   assert(await reduced.locator('#gain').isVisible());
   await reduced.evaluate(()=>document.querySelector('#bPrint').click());
   await reduced.clock.runFor(380);
   await reduced.waitForFunction(()=>!window.__pz.state().busy,null,{polling:50,timeout:4000});
   assert.equal(await reduced.locator('#toast').isVisible(),false,'the new registration marks stay visible');
   assert.equal(await reduced.locator('#gain').isVisible(),false);
   await reduced.close();
  }
 }
 assert.deepEqual(errors,[]);
 await browser.close();
 console.log('PASS: tie with the best, no order line, help gained every fifth print (up to 3), no blank in the notice, longer time limits late in the game, tally without orders and neat bonus, book caption with many highlights, long notices wrap inside the screen, last-chance guide cleared on revival (320x568 and 390x844, touch).');
}
main().catch(e=>{console.error(e);process.exit(1)});
