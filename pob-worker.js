import { LuaFactory } from "wasmoon";

let runtime;
async function start(){
  const factory=new LuaFactory(new URL("./glue.wasm",location.href).href);
  const wasm=await factory.getLuaModule();
  const response=await fetch("./pob.bin");
  if(!response.ok)throw Error("Missing PoB bundle");
  const files=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
  for(const [name,text] of Object.entries(files))factory.mountFileSync(wasm,"/"+name,text);
  wasm.module.FS.chdir("/src");
  const lua=await factory.createEngine();
  return input=>{
    wasm.module.FS.writeFile("/src/request.json",JSON.stringify(input));
    return lua.doStringSync('if plannerRun then return plannerRun(true) end return dofile("bridge.lua")');
  };
}
self.onmessage=async ({data})=>{
  try{
    const run=await (runtime??=start());
    postMessage({result:run(data)});
  }catch(error){
    postMessage({error:String(error)});
  }
};
