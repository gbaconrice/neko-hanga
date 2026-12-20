const startWithCompanion=require('./choose-companion.cjs');
// 楽しさの追加分: ローラー、ヤレ紙、時間の持ち越し、オルゴールのBGM。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const SDK='window.AgentSDK={user:{getMyUserInfo:()=>Promise.resolve({data:{name:"テスト刷り師"}})}};';
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const errors=[];
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://cdn.gravity.place/**',r=>r.fulfill({contentType:'text/javascript',body:SDK}));
 await page.clock.install();
 await page.goto('http://127.0.0.1:4173/?debug=1&top=98');
 await page.waitForFunction(()=>window.__pz?.state().artReady);await page.evaluate(()=>window.__pz.tapGuard(0));
 const st=()=>page.evaluate(()=>window.__pz.state());
 const idle=()=>page.waitForFunction(()=>{const s=window.__pz.state();return s.running&&!s.busy});
 const align=()=>page.evaluate(()=>{const c=window.__pz.cur();c.v=c.sol.slice()});

 await startWithCompanion(page);await idle();

 // 11. オルゴールが鳴り始める。
 await page.clock.runFor(300);
 let s=await st();assert(s.music,'music box starts with the game');assert(s.musicNotes>0,'notes are scheduled');

 // 1. ローラー: 刷った直後は左から完成図に替わり、右はまだ合わせた版のまま。
 await align();
 // Use genuine ink/background contrast on the drawn artwork; a fixed corner can be nearly paper-coloured even after completion.
 const points=await page.locator('#cv').evaluate(c=>{
  const v=__pz.cur().va,px=c.width,dpr=Math.min(2,devicePixelRatio||1);
  const preview=__pz.thumb(v,px/dpr,true).getContext('2d');
  const finished=__pz.frame(v,px,0).getContext('2d');
  const distance=(ctx,x,y)=>{
   const d=ctx.getImageData(x,y,1,1).data;return Math.abs(d[0]-245)+Math.abs(d[1]-239)+Math.abs(d[2]-222);
  };
  return [.04,.96].map(nearSide=>{
   const x=Math.round(px*nearSide);
   return [.03,.13,.22,.35,.50,.65,.78,.87,.97].map(t=>{
    const y=Math.round(px*t);return {x,y,before:distance(preview,x,y),after:distance(finished,x,y)};
   }).filter(p=>p.before<12&&p.after>30).sort((p,q)=>q.after-p.after)[0]||null;
  });
 });
 assert(points.every(Boolean),'both sides must have an artwork landmark contrasting with plain paper');
 const sample=()=>page.locator('#cv').evaluate((c,points)=>{
  const g=c.getContext('2d');
  const pixels=points.map(({x,y})=>{const d=g.getImageData(x,y,1,1).data;return Math.abs(d[0]-245)+Math.abs(d[1]-239)+Math.abs(d[2]-222)});
  return {roll:__pz.state().roll,roller:document.querySelectorAll('#paper .roller').length,left:pixels[0],right:pixels[1]};
 },points);
 await page.click('#bPrint');
 assert.equal(await page.locator('#paper .roller').count(),1,'a roller crosses the paper');
 await page.clock.runFor(190);
 const middle=await sample();
 assert(middle.roll>0&&middle.roll<1,'the roller is midway '+JSON.stringify(middle));
 assert(middle.left>30,'the left side already shows the finished art '+JSON.stringify(middle));
 assert(middle.right<12,'the right side is still the plain plate '+JSON.stringify(middle));
 await page.clock.runFor(400);
 const finished=await sample();
 assert.equal(finished.roll,1);assert.equal(finished.roller,0,'the roller leaves');
 assert(finished.right>30,'the whole sheet is finished '+JSON.stringify(finished));
 // 回帰: ローラーが通り終わったら、合わせ中の版(3枚ぶんの大きなキャンバス)を手放す。
 assert.equal((await st()).prePlates,false,'preview plates are released after the roller passes');
 // 4. 早く刷ると、残り時間の一部が次の紙へ持ち越される。
 const carried=(await st()).carry;assert(carried>0&&carried<=6,'some time is carried '+carried);
 await idle();
assert.equal((await st()).prePlates,false,'and stay released on the next sheet');
 s=await st();assert.equal(s.lastCarry,carried);assert(Math.abs(s.tMax-(s.baseTime+carried))<1e-9);assert(s.tLeft>s.baseTime,'the next sheet starts with extra time');
 assert.equal(await page.locator('#carry').textContent(),'+'+carried.toFixed(1)+'秒');
 // 音を切るとBGMが止まり、戻すとまた鳴る。
 await idle();
 await page.click('#mute');assert(!(await st()).music,'mute stops the music');
 await page.click('#mute');await page.clock.runFor(200);assert((await st()).music,'unmute restarts the music');
 // 2. ずれたまま刷ると、紙を丸めて捨てる。下の紙はそのまま残り、続けて合わせられる。持ち越しは消える。
 const sheet=await page.evaluate(()=>window.__pz.cur().va.mi);
 await page.click('#bPrint');
 assert.equal(await page.locator('#stage .yare canvas').count(),1,'the misprint is crumpled');
 s=await st();assert.equal(s.lives,2);assert.equal(s.carry,0);
 await page.clock.runFor(800);
 assert.equal(await page.locator('#stage .yare').count(),0,'the crumpled sheet is thrown away');
 assert.equal(await page.evaluate(()=>window.__pz.cur().va.mi),sheet,'the same sheet stays to fix');
 assert.equal(await page.locator('#paper').evaluate(e=>getComputedStyle(e).opacity),'1');
 // 時間切れも丸めて捨て、次の紙は持ち越しなしで始まる。
 await page.clock.runFor(Math.round(((await st()).tLeft+.5)*1000));
 await page.waitForFunction(()=>window.__pz.state().lives===1);
 assert.equal(await page.locator('#stage .yare').count(),1);
 await idle();
 s=await st();assert.equal(s.lastCarry,0);
 // 回帰: 持ち越しがない紙では、前の「+N秒」を読み上げ領域に残さない。
 assert.equal(await page.locator('#carry').textContent(),'','no stale carried-time text');assert.equal(await page.locator('#carry.show').count(),0);
assert(!(await page.locator('#paper').evaluate(e=>e.classList.contains('gone'))),'the next sheet is visible');await page.waitForFunction(()=>getComputedStyle(document.querySelector('#paper')).opacity==='1');
 // 結果画面には音ボタンがないので、BGMは止まる。
 await page.evaluate(()=>window.__pz.setLives(1)); // ラストチャンスを使用済みにして終える(ラストチャンスは tests/hook.cjs)
 await page.click('#bPrint');await page.waitForFunction(()=>!window.__pz.state().running);
 assert(!(await st()).music,'the result screen is quiet');
 // 回帰: 狭い画面で★特色の札が出ても、札は1行のまま折り返して並び、画面からはみ出さない。
 for(const w of [320,360,390]){
  await page.setViewportSize({width:w,height:w===390?844:568});
  const stats=await page.evaluate(()=>{document.querySelector('#oPrints').textContent='12枚';document.querySelector('#oStreak').textContent='12回';
   document.querySelector('#oSp').textContent='2枚';document.querySelector('#oSpItem').hidden=false;window.dispatchEvent(new Event('resize'));
   const r=e=>e.getBoundingClientRect(),items=[...document.querySelectorAll('.stats li')].filter(e=>!e.hidden).map(e=>r(e));
   return {vw:innerWidth,vh:innerHeight,tall:Math.max(...items.map(q=>q.height)),left:Math.min(...items.map(q=>q.left)),right:Math.max(...items.map(q=>q.right)),row:r(document.querySelector('#over .row')).bottom,book:r(document.querySelector('#bookPage')).width}});
  assert(stats.tall<=30,'each stat pill stays on one line at '+w+'px '+JSON.stringify(stats));
  assert(stats.left>=0&&stats.right<=stats.vw&&stats.row<=stats.vh,'the stats fit the screen at '+w+'px '+JSON.stringify(stats));
  assert(stats.book>=100,'the storybook keeps a usable size at '+w+'px '+JSON.stringify(stats));
 }
 await page.setViewportSize({width:390,height:844});
 await page.click('#bHome');assert(!(await st()).music,'the title is quiet');
 // 小さい画面でも、持ち越しの表示が上部の余白にかからない。
 await page.setViewportSize({width:320,height:568});
 await startWithCompanion(page);await idle();
 const ct=await page.evaluate(()=>{const c=document.querySelector('#carry').getBoundingClientRect();return {top:c.top,right:c.right,w:innerWidth}});
 assert(ct.top>=74&&ct.right<=ct.w,'the carried-time label fits '+JSON.stringify(ct));
 assert.deepEqual(errors,[]);
 await browser.close();
 console.log('PASS: roller wipe left to right, crumpled misprints and timeouts, carried time, music box (game only, mute/unmute, quiet result and title), small screen fit, released preview plates, cleared carry text, wrapping result stats.');
}
main().catch(e=>{console.error(e);process.exit(1)});
