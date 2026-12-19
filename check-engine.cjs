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
  const results=[],guards=[];
  for(const input of [...samples,samples[2],samples[0]]){
  wasm.module.FS.writeFile("/src/request.json",JSON.stringify(input));
  const result=lua.doStringSync('if plannerRun then return plannerRun(true) end return dofile("bridge.lua")');
  const {dps,dot,total,hits,dots,defence:d}=JSON.parse(result);
  assert([dps,dot,total].every(v=>Number.isFinite(v)&&v>=0)&&total>0);
  assert(Array.isArray(hits)&&Array.isArray(dots));
  if(input.skill==="Ice Shot")assert(hits.some(h=>h.hand==="MH"&&h.kind==="Cold"&&Number.isFinite(h.inc)&&Number.isFinite(h.more)));
  if(input.partIndex===2)assert(dot>0&&dps===0&&total===dot&&hits.some(x=>x.dot>0));
  if(input.skill==="Fireball")assert(dps>0&&dot>0&&total>dps&&dots.some(x=>x.name==="Ignite"));
  if(input.partIndex===1)assert(dps>0);
  console.log(input.skill,input.level,dps,dot,total);
  assert(d.ehp>0&&d.max.length===5&&d.max.every(n=>n>0)&&d.resist.length===4);
  for(const k of ["strength","dex","int","life","lifeInc","mana","regen","spirit","free","es","arm","eva","evade","block","dr","accuracy","move","presence"])assert(Number.isFinite(d[k]),k);
  guards.push(d);
  results.push(total);
  }
  const [base,armour,passive,buff]=guards.slice(7);
  assert(armour.arm>base.arm&&armour.life>base.life&&armour.ehp>base.ehp&&armour.max[1]>base.max[1]&&armour.resist[0]>base.resist[0]);
  assert(passive.eva>base.eva&&passive.life===base.life);
  assert(buff.free<buff.spirit&&guards.at(-1).free===guards[0].free);
  assert(results[1]>results[0]&&results[3]>results[2],"Skill scaling check failed");
  assert.equal(results.at(-2),results[2],"Gear or passive state leaked");
  assert.equal(results.at(-1),results[0],"Previous build leaked");
  function qualityRun(base,skill,quality){
   wasm.module.FS.writeFile("/src/request.json",JSON.stringify({...base,skill,quality}));
   return JSON.parse(lua.doStringSync("return plannerRun(true)"));
  }
  let previous=0;
  for(const q of [0,10,20]){
   const {dps,dot,total}=qualityRun(samples[0],"Flameblast",q);
   console.log("Flameblast",q,dps,dot,total);
   assert(Math.abs(total-dps-dot)<1e-6 && total>previous,"Expected sustained DPS including DoT");
   previous=total;
  }
  assert.equal(qualityRun(samples[2],"Ice Shot",20).total,results[2],"Chill quality should not scale hit damage");
  const sword = "Rarity: Rare\nRune Barb\nDread Longsword\n--------\nQuality: +5% (augmented)\n--------\nSockets: S S\n--------\nItem Level: 70\n--------\n14% increased Physical Damage (rune)\nAdds 1 to 10 Lightning Damage (rune)\n--------\nAdds 10 to 168 Lightning Damage\n25% increased Physical Damage\n+52 to Accuracy Rating\nAdds 10 to 15 Physical Damage\nGain 12 Mana per enemy killed\n20% increased Attack Speed\n36% increased Critical Hit Chance";
  const slash=qualityRun({...samples[2],level:16,items:[["main",sword]],links:["Elemental Armament II","Volt","Chain III","Ancestral Call I"]},"Charged Slash",0);
  assert(Math.abs(slash.defence.weapon-336.24)<1e-6,"Sword local damage modifiers lost");
  assert.equal(slash.base,6.8,"Sword local critical chance lost");
 }finally{lua.global.close()}
}
check().catch(err=>{console.error(err);process.exitCode=1});
