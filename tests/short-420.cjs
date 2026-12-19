'use strict';
const assert=require('node:assert/strict');

// A 34 px safe area plus the game's usual 12 px bottom padding leaves
// 292 working px at 320x420. Use real touch input after the normal tap guard.
module.exports=async function short420(browser,{body}={}){
 const url='http://127.0.0.1:4173/?debug=1&top=74';
 const p=await browser.newPage({viewport:{width:320,height:420},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));
  if(body)await p.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body}));
  await p.route('https://cdn.gravity.place/**',r=>r.abort());
  await p.addInitScript(()=>{let seed=241;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;});
  const epoch=Date.UTC(2026,0,1);
  await p.clock.install({time:epoch});await p.clock.pauseAt(epoch+1000);
  await p.goto(url);await p.addStyleTag({content:'#app{padding-bottom:46px}'});
  const advance=ms=>p.clock.runFor(ms);
  const state=()=>p.evaluate(()=>window.__pz.state());
  const wait=async(fn,label)=>{for(let i=0;i<95;i++){if(await fn())return;await advance(25)}assert.fail(label);};
  const idle=()=>wait(async()=>{const s=await state();return s.running&&!s.busy&&!s.revealing&&!s.guarded},'paper and tap guard');
  const xy=(sel,dx=0)=>p.evaluate(([sel,dx])=>{
   const e=document.querySelector(sel),r=e.getBoundingClientRect(),x=r.left+r.width/2+dx,y=r.top+r.height/2;
   return {x,y,hit:document.elementFromPoint(x,y)?.closest(sel)===e};
  },[sel,dx]);
  const tap=async(sel,dx=0)=>{const q=await xy(sel,dx);assert(q.hit,sel+' '+JSON.stringify(q));await p.touchscreen.tap(q.x,q.y)};
  const layout=()=>p.evaluate(()=>{
   const R=e=>e.getBoundingClientRect(),by=id=>document.getElementById(id),game=by('game'),app=by('app'),paper=R(by('paper')),stage=R(by('stage')),bar=R(game.querySelector('.bar'));
   const cells=[...game.querySelectorAll('.kn')],nodes=[...cells,by('bHelp'),by('bPrint')];
   const fs=getComputedStyle(app),bottom=innerHeight-parseFloat(fs.paddingBottom),available=bottom-parseFloat(fs.paddingTop);
   const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
   const mark={top:paper.top-3,bottom:paper.bottom+3,left:paper.left-3,right:paper.right+3};
   const areas=nodes.map((el,i)=>{
    const r=R(el),v=i<cells.length?R(el.querySelector('.dial')):r,mx=(v.left+v.right)/2,my=(v.top+v.bottom)/2;
    const reaches=[-21,0,21].every(x=>[-21,0,21].every(y=>el.contains(document.elementFromPoint(mx+x,my+y))));
    return {w:r.width,h:r.height,edge:r.bottom,reaches,markOverlap:overlap(r,mark)};
   });
   return {available,bottom,axes:cells.length,rows:new Set(cells.map(e=>Math.round(R(e).top))).size,
    applied:getComputedStyle(game).display==='grid'&&bar.left>=stage.right,
    paper:paper.width,inside:paper.top>=stage.top&&paper.bottom<=stage.bottom,areas};
  });

  await wait(()=>p.evaluate(()=>window.__pz?.state().artReady),'art');
  await advance(435);await tap('#bStart');await advance(435);await tap('#companionChoices button[data-cat-id="white"]');await idle();
  let v=await layout();assert.deepEqual([v.axes,v.applied],[2,false],'early paper is not compacted');
  await p.evaluate(()=>{const t=window.__pz,c=t.cur();t.rareOff(true);t.setPrints(38);t.forceSp(1);c.v=c.sol.slice();});
  await tap('#bPrint');await advance(700);await tap('#bPrint');await idle();
  v=await layout();
  assert.deepEqual([v.available,v.axes,v.rows,v.applied],[292,6,1,true],JSON.stringify(v));
  assert(v.paper>=120&&v.inside&&v.areas.every(q=>q.w>=44&&q.h>=44&&q.reaches&&q.markOverlap===0&&q.edge<=v.bottom),JSON.stringify(v));

  const k='#knobs .kn:last-child .dial',value=()=>p.evaluate(()=>window.__pz.cur().v.at(-1)),before=await value();
  await tap(k,16);assert.equal(await value(),before+1);
  await tap(k,-16);assert.equal(await value(),before);
  const cdp=await p.context().newCDPSession(p),from=await xy(k),to=await xy('#bPrint'),scoreAndInput=async()=>{
   const q=await state();return [q.score,q.prints,q.lives,q.helps];
  };
  const unprinted=await scoreAndInput();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from.x,y:from.y,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:to.x,y:to.y,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.deepEqual(await scoreAndInput(),unprinted,'a captured dial drag must not press a result control');
  await tap('#bHelp');assert.deepEqual(await scoreAndInput(),[...unprinted.slice(0,3),unprinted[3]-1]);
  await p.evaluate(()=>{const {sol}=window.__pz.cur();window.__pz.cur().v=sol.slice();});
  await tap('#bPrint');const special=await state();
  assert.equal(special.rollMs,714);assert.equal(special.prints,unprinted[1]+1);assert(special.score>unprinted[0]);
  await advance(820);await tap('#paper');await idle();
  assert.equal((await state()).score,special.score,'paper tap sends exactly this print forward');

  await p.addStyleTag({content:'#app{padding-bottom:47px}'});await advance(10);
  let below=await layout();assert.deepEqual([below.available,below.applied,below.rows],[291,false,2],JSON.stringify(below));
  await p.addStyleTag({content:'#app{padding-bottom:46px}'});await p.setViewportSize({width:320,height:421});await advance(50);
  below=await layout();assert.deepEqual([below.available,below.applied,below.rows],[293,false,2],JSON.stringify(below));
  await p.setViewportSize({width:320,height:420});await advance(50);
  const restored=await layout();assert.deepEqual([restored.available,restored.applied,restored.rows],[292,true,1],JSON.stringify(restored));
  assert.deepEqual(errors,[]);
  console.log('PASS: 320x420 art, six 44 px dials, help, special print and paper advance; confined to available height and viewport.');
 }finally{await p.close()}
};
