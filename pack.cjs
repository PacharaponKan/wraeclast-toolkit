const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const [root,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const files={};
for(const folder of ["src","runtime/lua"]){
 const dir=path.join(root,folder);
 for(const file of fs.readdirSync(dir,{recursive:true})){
   const name=folder+"/"+file.replaceAll("\\","/");
   if(!/\.(lua|txt|json)$/.test(name))continue;
   let source=fs.readFileSync(path.join(dir,file),"utf8");
   if(/^src\/(Modules|Classes)\//.test(name)){
     source=source.replaceAll("line += 1","line = line + 1").replaceAll("lastLine += 1","lastLine = lastLine + 1").replace("data.itemBases[baseTypeId]?.name","(data.itemBases[baseTypeId] or {}).name").replace("?.:lower()",":lower()")
       .replace(/([\w.\[\]]+)\?\.(?=\[)/g,"($1 or {})")
       .replace(/([\w.\[\]]+)\?\./g,"($1 or {}).")
       .replace("depth += 1","depth = depth + 1").replace("depth -= 1","depth = depth - 1")
       .replace("|_, key| -> skillCfg.skillCond[key] or cfg.skillCond[key]","function(_,key) return skillCfg.skillCond[key] or cfg.skillCond[key] end")
       .replace("if not activeGem then continue end","if not activeGem then goto noGem end")
       .replace(/(for _, group in ipairs\(skillSet.socketGroupList\) do[\s\S]*?goto noGem[\s\S]*?\n)\tend/, "$1\t::noGem::\n\tend");
     const lines=source.split(/\r?\n/);
     for(let i=0;i<lines.length;i++){
       if(lines[i].trim()==="continue"){
         let j=i;
         while(j>0&&!/^\s*for .* do$/.test(lines[j]))j--;
         if(!j)throw Error(name);
         let end=j+1;
         while(end<lines.length&&lines[end]!==lines[j].match(/^\s*/)[0]+"end")end++;
         if(end>=lines.length)throw Error(name);
         lines[i]="goto skip"+i;
         lines[end-1]+="\n::skip"+i+"::";
       }
       lines[i]=lines[i].replace(/^(\s*)([\w.\[\]]+) (\.\.|[+*/-])= (.+?)(\s*--.*)?$/,(_,ws,lhs,op,rhs,comment)=>ws+lhs+" = "+lhs+" "+op+" ("+rhs+")"+(comment||""));
     }
     source=lines.join("\n");
   }
   // Match LuaJIT's integer formatting in modifier text. Lua 5.4's "36.0%"
   // can leave unparsed text and cause PoB to discard the entire modifier.
   if(name==="src/Modules/ItemTools.lua"){
     source='local function tostring(x, ...) return _G.tostring(type(x) == "number" and math.tointeger(x) or x, ...) end\n'+source;
   }
   if(name==="src/Modules/Main.lua")source=source.replace("pairsYield(data.uniques)","pairsYield({})").replace("pairsYield(data.rares)","pairsYield({})");
   if(name==="runtime/lua/dkjson.lua")source=source.replace("local _ENV = nil","local table=table; local _ENV = nil");
   // Export PoB's hit modifiers without changing the returned damage.
   if(name==="src/Modules/CalcOffence.lua"){
     // PoB's Lua dialect accepts const declarations, including multiple bindings.
     source=source.replace(/^([ \t]*)const (?=\w)/gm,"$1local ");
     const anchor='local more = skillModList:More(cfg, unpack(modNames))';
     source=source.replace(anchor,anchor+'\n output[damageType.."PlannerInc"]=(inc-1)*100\n output[damageType.."PlannerMore"]=(more-1)*100');
   }
   files[name]=source;
   if(process.argv[4]){
     const target=path.join(process.argv[4],name);
     fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,source);
   }
 }
}
files["src/bridge.lua"]=fs.readFileSync("bridge.lua","utf8");
const pack=zlib.gzipSync(JSON.stringify(files));
console.log(Object.keys(files).length,pack.length);
fs.writeFileSync(path.join(out,"pob.bin"),pack);
const dist="node_modules/wasmoon/dist/";
fs.copyFileSync(dist+"glue.wasm",path.join(out,"glue.wasm"));
require("esbuild").buildSync({entryPoints:["pob-worker.js"],bundle:true,format:"esm",outfile:path.join(out,"pob-worker.js"),platform:"browser",external:["node:*","module","url","fs","path"]});


fs.writeFileSync(path.join(out,"pob-licenses.txt"),[
 "Path of Building Community PoE2 (adapted for headless Lua 5.4)",
 fs.readFileSync(path.join(root,"LICENSE.md"),"utf8"),
 "Wasmoon",fs.readFileSync("node_modules/wasmoon/LICENSE","utf8")
].join("\n"));
