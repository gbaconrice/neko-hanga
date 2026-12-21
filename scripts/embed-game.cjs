/* Embed the authored-frame edition. No external image requests are required. */
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=path.join(root,'index.html');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'art/catalog.json')));
const uri=(file,type)=>'data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
// Protect the literal audio sections; image builds never interpret or update their contents.
function audioBlocks(bytes){
 // Latin-1 preserves byte offsets even if a damaged input isn't valid UTF-8.
 const scopes={AUDIO_DATA:{},VOICE_VARIANTS:{}};
 for(const match of bytes.toString('latin1').matchAll(/\/\*\s*(AUDIO_DATA|VOICE_VARIANTS)_(START|END)\s*\*\//g)){
  const [,name,edge]=match;
  if(scopes[name][edge])throw Error(name+': expected one START and one END');
  scopes[name][edge]=match;
 }
 const blocks=Object.entries(scopes).map(([name,{START:a,END:b}])=>{
  if(!a||!b)throw Error(name+': expected one START and one END');
  const start=a.index,end=b.index+b[0].length;
  if(start+a[0].length>b.index)throw Error(name+': END precedes START');
  return {name,start,end,bytes:bytes.subarray(start,end)};
 });
 const [a,b]=blocks;
 if(a.start<b.end&&b.start<a.end)throw Error('Audio blocks overlap');
 return blocks;
}
const input=fs.readFileSync(html),before=audioBlocks(input);
let source=input.toString('utf8');
const art=[],finish=[],animation=[];
for(const w of catalog){
 art.push(uri('art/'+w.file+'.png','image/png'));
 finish.push(uri('art/finish/'+w.file+'.webp','image/webp'));
 animation.push(uri('art/animation/'+w.file+'.webp','image/webp'));
}
for(const [name,body]of Object.entries({WORKS:'var W='+JSON.stringify(catalog)+';',ART_DATA:'var ART_DATA='+JSON.stringify(art)+';',FINISH_DATA:'var FINISH_DATA='+JSON.stringify(finish)+',ANIMATION_DATA='+JSON.stringify(animation)+';'})){
 const pattern=new RegExp('/\\* '+name+'_START \\*/[\\s\\S]*?/\\* '+name+'_END \\*/');
 if(!pattern.test(source))throw Error('Missing embedded block '+name);
 source=source.replace(pattern,()=>`/* ${name}_START */\n${body}\n/* ${name}_END */`);
}
const output=Buffer.from(source,'utf8'),after=audioBlocks(output);
for(let i=0;i<before.length;i++){
 if(!before[i].bytes.equals(after[i].bytes))throw Error('Image embedding changed '+before[i].name);
}
fs.writeFileSync(html,output);console.log('Embedded',catalog.length,'works:',Buffer.byteLength(source),'bytes');
