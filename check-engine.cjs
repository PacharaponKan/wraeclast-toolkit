const {LuaFactory}=require("wasmoon");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const files=JSON.parse(require("node:zlib").gunzipSync(fs.readFileSync(process.argv[2]+"/pob.bin")));
const samples=require("./fixtures.json");
async function check(input){
 const factory=new LuaFactory();
 const wasm=await factory.getLuaModule();
 for(const [name,text] of Object.entries(files))factory.mountFileSync(wasm,"/"+name,text);
 factory.mountFileSync(wasm,"/src/request.json",JSON.stringify(input));
 wasm.module.FS.chdir("/src");
 const lua=await factory.createEngine();
 try{
  const result=lua.doStringSync('return dofile("bridge.lua")');
  const dps=Number(result.split("|")[0]);
  assert(Number.isFinite(dps)&&dps>0);
  console.log(input.skill,input.level,dps);
  return dps;
 }finally{lua.global.close()}
}
(async()=>{
 const results=[];
 for(const sample of samples)results.push(await check(sample));
 assert(results[1]>results[0]&&results[3]>results[2],"Skill scaling check failed");
})().catch(err=>{console.error(err);process.exitCode=1});
