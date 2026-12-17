const {LuaFactory}=require("wasmoon");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const files=JSON.parse(require("node:zlib").gunzipSync(fs.readFileSync(process.argv[2]+"/pob.bin")));
const samples=require("./fixtures.json");
async function check(){
 const factory=new LuaFactory();
 const wasm=await factory.getLuaModule();
 for(const [name,text] of Object.entries(files))factory.mountFileSync(wasm,"/"+name,text);

 wasm.module.FS.chdir("/src");
 const lua=await factory.createEngine();
 try{
  const results=[];
  for(const input of [...samples,samples[2],samples[0]]){
  wasm.module.FS.writeFile("/src/request.json",JSON.stringify(input));
  const result=lua.doStringSync('if plannerRun then return plannerRun(true) end return dofile("bridge.lua")');
  const dps=Number(result.split("|")[0]);
  assert(Number.isFinite(dps)&&dps>0);
  console.log(input.skill,input.level,dps);
  results.push(dps);
  }
  assert(results[1]>results[0]&&results[3]>results[2],"Skill scaling check failed");
  assert.equal(results[4],results[2],"Gear or passive state leaked");
  assert.equal(results[5],results[0],"Previous build leaked");
 }finally{lua.global.close()}
}
check().catch(err=>{console.error(err);process.exitCode=1});
