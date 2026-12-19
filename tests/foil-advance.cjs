'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start=html.indexOf('function trySkip(){'),end=html.indexOf('function onPrint(){',start);
assert(start>=0&&end>start);
function play({special=false,reducedMotion=false}={}){
  let now=0,id=0,stopped=0;
  const frames=new Map(),sent=[];
  const world=vm.createContext({running:true,revealing:true,revealStarted:0,rollMs:special?714:420,SKIP_AFTER_MS:600,
    reducedMotion,cur:{va:{sp:special?5:0}},sheetRequest:1,document:{hidden:false},performance:{now:()=>now},
    requestAnimationFrame(fn){frames.set(++id,fn);return id;},cancelAnimationFrame(i){frames.delete(i);},
    stopMeows(){stopped++;},skipReveal(){sent.push(now);world.clearPaperAdvance(true);world.skipReveal=null;}
  });
  vm.runInContext(html.slice(start,end),world);
  world.paperAdvanceRequest=1;
  const tap={pointerId:1,button:0,isPrimary:true,clientX:80,clientY:120};
  return {at(t){now=t;},
    complete(){world.paperAdvanceDrawn=1;},
    down(){world.beginPaperTap(tap);},up(){world.endPaperTap(tap);},
    tap(){this.down();this.up();},
    frame(t){now=t;for(const [n,fn] of [...frames]){if(!frames.delete(n))continue;fn();}},
    expect(times){assert.deepEqual(sent,times);assert.equal(stopped,times.length);if(times.length)assert.equal(frames.size,0);}
  };
}
{
  const s=play({special:true});
  s.at(300);s.tap();s.at(730);s.complete();s.frame(730);s.frame(747);s.frame(849);s.expect([]);
  s.frame(850);s.expect([850]);
}
{
  const s=play();
  s.at(300);s.tap();s.at(420);s.complete();s.frame(420);s.frame(599);s.expect([]);
  s.frame(600);s.expect([600]);
}
{
  const s=play({special:true,reducedMotion:true});s.complete();s.at(300);s.tap();s.frame(599);s.expect([]);
  s.frame(600);s.expect([600]);
}
for(const input of ['unreserved','held','second']){
  const s=play({special:true});
  if(input==='held'){s.at(300);s.down();}
  if(input==='second'){s.at(300);s.tap();}
  s.at(730);s.complete();s.frame(730);
  s.at(780);if(input==='held')s.up();else s.tap();
  s.expect([780]);
}
console.log('PASS: only pre-completion reserved specialty advances wait; ordinary, reduced-motion and manual advances retain their timing.');
