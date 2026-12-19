'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const start=html.indexOf('function inkMasks(mi){'),end=html.indexOf('function makePlates(',start);
assert(start>=0&&end>start);
const palette=html.match(/^var INKS=.*?;$/m);
assert(palette);
const red=[215,132,121,255],green=[59,104,99,255],gold=[196,160,82,255],paper=[245,239,222,255];
const transparent=[0,0,0,0],tied=[33,253,251,255]; // Distance 45981 to both green and paper; green comes first.
const pixels=new Uint8ClampedArray([red,green,gold,paper,tied,transparent,[215,132,121,127],[245,239,222,127],tied,red,paper,transparent,gold,green,[0,0,0,128],paper].flat());
const layer=[0,1,2,3,1,1,0,3,1,0,3,1,2,1,1,3];
const blank=[0,0,0,0];
const document={createElement(tag){
 assert.equal(tag,'canvas');
 const canvas={getContext(type){
  assert.equal(type,'2d');
  return {
   drawImage(im){canvas.pixels=im.pixels},
   getImageData(){return {data:canvas.pixels}},
   createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
   putImageData(im){canvas.pixels=im.data},
  };
 }};
 return canvas;
}};
const ctx=vm.createContext({document,artImages:[{naturalWidth:4,pixels}],maskCache:new Map()});
vm.runInContext(palette[0]+'\n'+html.slice(start,end),ctx);
const result=vm.runInContext('inkMasks(0)',ctx);
assert.equal(result.length,3);
for(const [i,ink] of [red,green,gold].entries()){
 assert.deepEqual([result[i].width,result[i].height],[4,4]);
 assert.deepEqual(Array.from(result[i].pixels),layer.flatMap(k=>k===i?ink:blank),
  'exact RGBA in ink '+i+' for four colours, nearest-colour tie and decoded transparent pixels');
}
assert.equal(vm.runInContext('inkMasks(0)',ctx),result,'existing mask cache still returns the same canvases');
console.log('PASS: unchanged RGBA for the four indexed colours, ties, transparency and repeated RGB.');
