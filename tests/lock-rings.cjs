'use strict';
const assert=require('node:assert/strict');

module.exports=async function lockRings(browser,{html}={}){
 const p=await browser.newPage({viewport:{width:390,height:470},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 try{
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('https://cdn.gravity.place/**',r=>r.abort());
  if(html)await p.route('http://127.0.0.1:4173/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await p.addInitScript(()=>{
   let seed=419;window.seedRings=s=>seed=s;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
   window.AudioContext=undefined;window.webkitAudioContext=undefined;
  });
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:22,left:0,right:0,topMax:0,bottomMax:22,leftMax:0,rightMax:0}});
  const epoch=Date.UTC(2026,0,1);await p.clock.install({time:epoch});await p.clock.pauseAt(epoch+1000);
  await p.goto('http://127.0.0.1:4173/?debug=1&top=74');
  const run=ms=>p.clock.runFor(ms);
  const wait=async(fn,label)=>{
   for(let i=0;i<160;i++){if(await p.evaluate(fn))return;await run(20);if(i%10===0)await p.waitForTimeout(10)}
   assert.fail(label);
  };
  const idle=()=>wait(()=>{const s=__pz.state();return s.running&&!s.busy&&!s.revealing&&!s.guarded},'paper ready');
  const tap=async(sel,dx=0)=>{
   const pt=await p.locator(sel).evaluate((e,dx)=>{
    const r=e.getBoundingClientRect(),x=r.x+r.width/2+dx,y=r.y+r.height/2;
    if(!e.contains(document.elementFromPoint(x,y)))throw Error('no native touch target '+e.id);
    return {x,y};
   },dx);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...pt,id:1}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const dial=(j,dir)=>tap('#knobs .kn:nth-child('+(j+1)+') .dial',dir*14);
  const snapshot=()=>p.evaluate(()=>{
   const s=__pz.state(),c=__pz.cur(),delta=c.v.map((x,i)=>x-c.sol[i]),off=c.M.map(row=>row.reduce((n,v,i)=>n+v*delta[i],0));
   const rings=[...document.querySelectorAll('#paper .lk')],counts=c.cols.map(color=>{
    const e=document.createElement('i');e.style.color=color;return rings.filter(r=>r.style.color===e.style.color).length;
   });
   return {off,counts,help:s.helps,prints:s.prints,revealing:s.revealing,ms:performance.now()};
  });
  await wait(()=>window.__pz?.state().artReady&&!__pz.state().guarded,'art ready');await tap('#bStart');await wait(()=>!__pz.state().guarded,'companion ready');
  await p.evaluate(()=>{__pz.rareOff(true);window.seedRings(19013)});
  await tap('#companionChoices button[data-cat-id="white"]');await idle();
  await p.evaluate(()=>{__pz.setPrints(11);const c=__pz.cur();c.v=c.sol.slice();window.seedRings(7231)});
  await tap('#bPrint');await run(820);await tap('#bPrint');await idle();
  const link=await p.evaluate(()=>{
   const c=__pz.cur(),links=c.M.flatMap((row,i)=>row.map((n,j)=>[i,j,n]).filter(([i,j,n])=>i!==j&&n));
   const [i,j,k]=links[0];c.v=c.sol.slice();c.v[j]+=4;c.v[i]+=-k*4-1;window.seedRings(1);
   return {i,j,pi:c.ax[i].p,pj:c.ax[j].p,count:links.length};
  });
  const {i,j,pi,pj}=link;assert.equal(link.count,1);assert.notEqual(pi,pj);
  assert.equal((await snapshot()).prints,12);
  await dial(i,1);const first=await snapshot();assert.equal(first.off[i],0);assert.equal(first.counts[pi],4);
  await run(70);await tap('#bHelp');const lost=await snapshot();
  assert.equal(Math.abs(lost.off[i]),4);assert.equal(lost.help,first.help-1);
  assert.equal(lost.counts[pi],0,'the old color ring must disappear when its actual marks separate');
  for(let k=0;k<4;k++){await run(16);await dial(j,-1);}
  const aligned=await snapshot();assert(aligned.off.every(x=>x===0));assert.equal(aligned.counts[pi],4);assert.equal(aligned.counts[pj],4);
  await run(Math.round(first.ms+545-aligned.ms));
  const settled=await snapshot();assert.equal(settled.counts[pi],4,'an old timer must not remove the newly aligned ring');assert.equal(settled.counts[pj],4);
  await tap('#bPrint');const printing=await snapshot();assert(printing.revealing);assert.equal(printing.prints,13);
  assert.equal(printing.counts[pi],4);assert.equal(printing.counts[pj],4);
  await run(565);assert.deepEqual((await snapshot()).counts,[0,0,0]);assert.deepEqual(errors,[]);
  console.log('PASS: linked Help clears only the stale plate rings; re-aligned rings survive their old deadline and immediate print.');
 }finally{await p.close()}
};
