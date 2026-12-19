arg={}
local format=string.format
string.format=function(fmt,...)
 local ok,value=pcall(format,fmt,...)
 if ok then return value end
 local args=table.pack(...)
 local i=0
 for kind in fmt:gmatch("%%[-+ #0%d%.]*([%a%%])") do
  if kind~="%" then
   i=i+1
   if kind:match("[diouxX]") and tonumber(args[i]) then args[i]=math.tointeger(math.modf(tonumber(args[i]))) or 0 end
  end
 end
 return format(fmt,table.unpack(args,1,args.n))
end
local oldRequire=require
require=function(name)return oldRequire((name:gsub("\\","/")))end
local oldLoad=loadfile
loadfile=function(name,...)return oldLoad(name:gsub("\\","/"),...) end
package.loaded["lua-utf8"]=setmetatable({len=utf8.len,char=utf8.char},{__index=string})
local function op(fn)
 return function(a,...)
  local v=math.floor(a)
  for i=1,select("#",...) do v=fn(v,math.floor((select(i,...)))) end
  return ((v+0x80000000)&0xffffffff)-0x80000000
 end
end
bit={band=op(function(a,b)return a&b end),bor=op(function(a,b)return a|b end),bxor=op(function(a,b)return a~b end),bnot=function(a)return ~a end,lshift=op(function(a,b)return a<<b end),rshift=op(function(a,b)return (a&0xffffffff)>>b end)}
package.loaded.bit=bit
unpack=table.unpack
loadstring=load
package.loaded.jit={off=function()end}
math.pow=function(a,b)return a^b end
math.atan2=math.atan
jit={opt={start=function()end},os="Windows"}
package.path="./?.lua;../runtime/lua/?.lua;../runtime/lua/?/init.lua"
io.read=function() error("PoB initialization failed") end
print=function()end
dofile("HeadlessWrapper.lua")
local json=require("dkjson")
function plannerRun(reset)
if reset then newBuild() end
local file=assert(io.open("request.json","r"))
local input=assert(json.decode(file:read("*a")))
file:close()
build.spec:ImportFromNodeList(input.asc and input.asc~="" and input.asc or input.base,nil,nil,0,input.nodes,{}, {}, {})
for _,id in ipairs(input.nodes) do assert(build.spec.allocNodes[id],"Missing passive") end
build.characterLevel=input.character
build.characterLevelAutoMode=false

for _,pair in ipairs(input.items) do
 build.itemsTab:CreateDisplayItemFromRaw(pair[2])
 assert(build.itemsTab.displayItem,"unknown item")
 build.itemsTab:AddDisplayItem()
end
local function socket(skill)
 local gems={skill.skill.." "..skill.level.."/"..(skill.quality or 0).." 1"}
 for i,name in ipairs(skill.links or {}) do
  local meta=(skill.linkMeta or {})[i] or {}
  table.insert(gems,name.." "..math.max(1,meta.level or 1).."/"..(meta.quality or 0).." 1")
 end
 build.skillsTab:PasteSocketGroup(table.concat(gems,"\n"))
 return gems
end
local gems=input.skill and socket(input)
for _,other in ipairs(input.buffs or {}) do socket(other) end
build.mainSocketGroup=1
build.buildFlag=true
runCallback("OnFrame")

-- Select a named PoB stat set when the game exposes multiple damage parts.
local active=build.calcsTab.mainEnv.player.mainSkill.activeEffect
local effect=active.grantedEffect
local group=build.skillsTab.socketGroupList[1]
if gems then
assert(group,"Missing group")
assert(#group.gemList==#gems and group.gemList[1].level==input.level,"Missing gems")
for _,gem in ipairs(group.gemList) do assert(gem.gemData,"Unknown gem") end
assert(effect.name==input.skill,"Wrong active skill")
end
local index=1
if gems and input.part then
 local function key(s) return (s or ""):lower():gsub("[^%w]","") end
 for i,set in ipairs(effect.statSets) do
  if key(set.label)==key(input.part) then index=i; break end
 end
 if input.partIndex>1 and index==1 and key(effect.statSets[1].label)~=key(input.part) then
  error("Unknown skill part")
 end
 if index~=active.statSet.index then
  group.gemList[1].statSet={[effect.id]=index}
  build.buildFlag=true
  runCallback("OnFrame")
  active=build.calcsTab.mainEnv.player.mainSkill.activeEffect
  assert(active.statSet.index==index,"Wrong skill part")
 end
end
local env=build.calcsTab.mainEnv
local o=build.calcsTab.mainOutput
local player=env.player
local hand=o.MainHand or {}
local weapon=player.weaponData1
local defence={
 strength=o.Str,dex=o.Dex,int=o.Int,life=o.Life,lifeInc=o["Spec:LifeInc"],
 mana=o.Mana,regen=o.ManaRegenRecovery or o.ManaRegen,
 spirit=o.Spirit,free=o.SpiritUnreserved,reserved=o.SpiritReserved,
 es=o.EnergyShield,arm=o.Armour,eva=o.Evasion,evade=o.EvadeChance,
 block=o.BlockChance,dr=o.PhysicalDamageReduction,accuracy=hand.Accuracy or o.Accuracy,
 move=o.EffectiveMovementSpeedMod and (o.EffectiveMovementSpeedMod-1)*100,
 presence=o.PresenceRadiusMetres,weapon=weapon and weapon.TotalDPS,
 ci=o.ChaosInoculation,ehp=o.TotalEHP,max={},resist={},
}
for i,k in ipairs({"Physical","Fire","Cold","Lightning","Chaos"}) do
 defence.max[i]=o[k.."MaximumHitTaken"] or false
 if i>1 then defence.resist[i-1]=o[k.."Resist"] or false end
end
local total=assert(o.CombinedDPS)
-- PoB reports per-use damage in average mode. The planner displays per second.
if player.mainSkill.skillData.showAverage then
 local impale=(o.ImpaleDPS or 0)*(o.HitSpeed or o.Speed or 0)
 total=((o.TotalDPS or 0)+(o.TotalDotDPS or 0)+impale)*math.max(1,o.CullMultiplier or 1)*(o.ReservationDpsMultiplier or 1)
end
local result={
 defence=defence,
 part=effect.statSets[index].label,level=active.level,spell=(effect.statSets[index].baseFlags or {}).spell or false,
 dps=o.TotalDPS or 0,dot=o.TotalDotDPS or 0,total=total,
 avg=o.AverageDamage,rate=o.Speed,base=o.PreEffectiveCritChance,crit=o.CritChance,
 multi=o.CritMultiplier and o.CritMultiplier*100,chance=o.HitChance,
 mana=o.ManaCost,manaRate=o.ManaPerSecondCost,duration=o.Duration,
 hits={},dots={}
}
local function collect(h,hand)
for _,k in ipairs({"Physical","Fire","Cold","Lightning","Chaos"}) do
 if (h[k.."SummedMaxBase"] or 0)>0 or (h[k.."Max"] or 0)>0 or (h[k.."Dot"] or 0)>0 then
  table.insert(result.hits,{kind=k,hand=hand,inc=h[k.."PlannerInc"],more=h[k.."PlannerMore"],low=h[k.."SummedMinBase"],high=h[k.."SummedMaxBase"],
   min=h[k.."Min"],max=h[k.."Max"],avg=h[k.."HitAverage"],crit=h[k.."CritAverage"],
   factor=h[k.."EffMult"],dot=h[k.."Dot"],dotFactor=h[k.."DotEffMult"],
   resist=k~="Physical" and env.enemy.modDB:Sum("BASE",nil,k.."Resist") or nil})
 end
end
end
collect(o)
if o.MainHand then collect(o.MainHand,"MH") end
if o.OffHand then collect(o.OffHand,"OH") end
for _,name in ipairs({"TotalDot","Poison","CausticGround","Ignite","BurningGround","Bleed","CorruptingBlood","Decay"}) do
 local value=name=="TotalDot" and (o.TotalDot or 0) or o["Total"..name.."DPS"] or o[name.."DPS"]
 if value and value>0 then table.insert(result.dots,{name=name,value=value}) end
end
return json.encode(result)
end
return plannerRun(false)
