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
local log=print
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
local gems={input.skill.." "..input.level.."/0 1"}
for _,name in ipairs(input.links) do table.insert(gems,name.." 1/0 1") end
build.skillsTab:PasteSocketGroup(table.concat(gems,"\n"))
build.mainSocketGroup=1
build.buildFlag=true
runCallback("OnFrame")

local function output()
 local o=build.calcsTab.mainOutput
 local group=assert(build.skillsTab.socketGroupList[1])
 assert(#group.gemList==#gems and group.gemList[1].level==input.level,"Missing gems")
 for _,gem in ipairs(group.gemList) do assert(gem.gemData,"Unknown gem") end
 assert(build.calcsTab.mainEnv.player.mainSkill.activeEffect.grantedEffect.name==input.skill,"Wrong active skill")
 local enemy=build.calcsTab.mainEnv.enemy.modDB
 local resist={}
 for _,k in ipairs({"Fire","Cold","Lightning","Chaos"}) do
  if (o[k.."SummedMaxBase"] or 0)>0 then
   table.insert(resist,k.." "..enemy:Sum("BASE",nil,k.."Resist").."%")
  end
 end
 return string.format("%.10f|%.10f|%.10f|%s",o.TotalDPS,o.AverageDamage,o.Speed,table.concat(resist,", "))
end
local result=output()
log(result)
return result
end
return plannerRun(false)
