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

 await startWithCompanion(page);await idle();

 // 11. オルゴールが鳴り始める。
 await page.clock.runFor(300);
 let s=await st();assert(s.music,'music box starts with the game');assert(s.musicNotes>0,'notes are scheduled');

 // 1. ローラー: 刷った直後は左から完成図に替わり、右はまだ合わせた版のまま。
 // 淡い絵の隅は紙と同色でもよいので、任意の1画素ではなく左右の帯全体を確認する。
 const moves=await page.evaluate(()=>window.__pz.cur().sol);
 for(const [j,n] of moves.entries()){
  const k=await page.locator('.kn .dial').nth(j).boundingBox();
  for(let i=0;i<Math.abs(n);i++)await page.mouse.click(k.x+k.width*(n>0?.8:.2),k.y+k.height/2);
 }
 assert.equal(await page.locator('#paper.aligned').count(),1);
 const press=await page.locator('#bPrint').boundingBox();
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1000));
 const part=side=>page.locator('#cv').evaluate((c,side)=>{
  const z=window.__pz,w=c.width,h=c.height,g=c.getContext('2d'),band=Math.ceil(w/8);
  if(side==='before'){window.right=g.getImageData(w-band,0,band,h).data;return}
  const expected=z.frame(z.cur().va,w,side==='during'?0:.62).getContext('2d');
  const same=(x,n,wanted)=>g.getImageData(x,0,n,h).data.every((p,i)=>p===wanted[i]);
  if(side==='during')return [same(0,band,expected.getImageData(0,0,band,h).data),same(w-band,band,window.right)];
  return same(0,w,expected.getImageData(0,0,w,h).data);
 },side);
 await part('before');
 await page.mouse.click(press.x+press.width/2,press.y+press.height/2);
 assert.equal(await page.locator('#paper .roller').count(),1,'a roller crosses the paper');
 await page.clock.runFor(210);
 s=await st();assert(s.roll>0&&s.roll<1,'the roller is midway '+s.roll);
 assert.deepEqual(await part('during'),[true,true],'finished left, matched preview right');
 await page.clock.runFor(410);
 assert.equal((await st()).roll,1);assert.equal(await page.locator('#paper .roller').count(),0,'the roller leaves');
 assert(await part('after'),'the whole sheet is finished');
 await page.clock.resume();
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
