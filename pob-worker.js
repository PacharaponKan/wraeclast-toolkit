import {LuaFactory} from "wasmoon";
self.onmessage=async e=>{
 try{
 const factory=new LuaFactory(new URL("./glue.wasm",location.href).href);const wasm=await factory.getLuaModule();const lua=await factory.createEngine();
 const response=await fetch("./pob.bin");
 const files=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
 for(const [name,text] of Object.entries(files))factory.mountFileSync(wasm,"/"+name,text);
 factory.mountFileSync(wasm,"/src/request.json",JSON.stringify(e.data));wasm.module.FS.chdir("/src");
 const result=lua.doStringSync('return dofile("bridge.lua")');
 postMessage({result});
 }catch(err){postMessage({error:String(err)})}
};


