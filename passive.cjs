"use strict";
const assert = require("node:assert/strict");
const repo = "PathOfBuildingCommunity/PathOfBuilding-PoE2";

// Parse only generated data tables. Never execute downloaded Lua.
function compileTree(lua, previous) {
  function section(name) {
    const table = lua.split("\n\t"+name+"=")[1]?.split(/\n\t\w+=/)[0];
    assert(table,"Missing PoB table: "+name);
    return JSON.parse(table.trim().replace(/,$/,"")
      .replace(/^([ \t]*)\["([^"]+)"\]=/gm,'$1"$2":')
      .replace(/^([ \t]*)(?:\[(\d+)\]|(\w+))=/gm,(_,a,b,c)=>a+'"'+(b||c)+'":'));
  }
  const groups=section("groups"), constants=section("constants"), raw=section("nodes");
  const classes=Object.values(section("classes")).map(c=>[c.name,Object.values(c.ascendancies||{}).map(a=>a.name),c.base_str,c.base_dex,c.base_int]);
  const arcs={}, sprites={};
  const values=obj=>Object.values(obj||{});
  const nodes=values(raw).filter(n=>!n.isOnlyImage).map(n=>{
    const g=groups[n.group], r=constants.orbitRadii[n.orbit+1];
    const angle=constants.orbitAnglesByOrbit[n.orbit+1]?.[n.orbitIndex+1];
    const x=Math.round(g.x+r*Math.sin(angle)), y=Math.round(g.y-r*Math.cos(angle));
    assert(Number.isFinite(x)&&Number.isFinite(y)&&Number.isInteger(n.skill),"Invalid node "+n.skill);
    const options={};
    for(const [k,v] of Object.entries(n.options||{}))if(v.name)options[k]=[v.name,values(v.stats).join("\n")];
    const edges=values(n.connections).map(({id,orbit})=>{
      const other=raw[id];
      if(orbit&&other?.group===n.group&&n.orbit&&other.orbit===n.orbit)arcs[n.skill+"-"+id]=[Math.round(g.x),Math.round(g.y)];
      return id;
    });
    const kind=n.classesStart?5:n.isAscendancyStart?4:n.isKeystone?3:n.isNotable?2:n.isJewelSocket?1:0;
    return [n.skill,x,y,n.name,values(n.stats).join("\n"),edges,kind,n.ascendancyName||"",
      n.classesStart?values(n.classesStart):null,n.options?options:null,n.icon?.replace("Art/2DArt/SkillIcons/passives/","").replace(/\.(?:png|dds)$/i,"")];
  });
  if(lua.includes("\n\tddsCoords=")&&!lua.includes("\n\tspriteCoords=")){
    // The game now ships DDS textures. Keep the matching browser-readable atlas and its coordinates together.
    Object.assign(sprites,previous.sprites);
  }else{
    const coords=section("spriteCoords")["skills.webp"];
    for(const [file,{x,y,w,h}] of Object.entries(coords)){
      const key=file.match(/^Art\/2DArt\/SkillIcons\/passives\/(.+)\.png$/)?.[1];
      if(key)sprites[key]=[x,y,w,h];
    }
  }
  assert(nodes.length>=previous.nodes.length*.9&&classes.length>=previous.classes.length,"Incomplete passive tree");
  assert(new Set(nodes.map(n=>n[0])).size===nodes.length,"Duplicate passive IDs");
  assert(nodes.filter(n=>sprites[n[10]]).length>nodes.length*.8&&Object.keys(arcs).length>100,"Incomplete tree art");
  return {classes,nodes,arcs,sprites};
}

async function refreshTree(html,request,commit) {
  const root="https://raw.githubusercontent.com/"+repo+"/"+commit+"/src/TreeData/";
  const folders=JSON.parse(await request("https://api.github.com/repos/"+repo+"/contents/src/TreeData?ref="+commit));
  const version=folders.map(f=>f.name).filter(n=>/^\d+_\d+$/.test(n)).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).pop();
  assert(version,"No PoB tree version");
  const tag=/<script type="application\/json" id="bp-data">([\s\S]*?)<\/script>/;
  const previous=JSON.parse(tag.exec(html)[1]);
  const lua=await request(root+version+"/tree.lua");
  const tree=compileTree(lua,previous);
  const atlas=lua.includes("\n\tspriteCoords=")?root+version+"/skills.webp":previous.atlas;
  assert(atlas?.startsWith("https://raw.githubusercontent.com/"+repo+"/")&&atlas.endsWith("/src/TreeData/"+version+"/skills.webp"),"No matching web atlas for tree "+version);
  const image=await fetch(atlas,{signal:AbortSignal.timeout(25000)});
  assert(image.ok&&Buffer.from(await image.arrayBuffer()).toString("ascii",8,12)==="WEBP","Invalid skill atlas");
  const data=JSON.stringify({...tree,atlas,version,commit}).replaceAll("<","\\u003c");
  console.log("PoB2",version,commit,tree.nodes.length,"nodes");
  return html.replace(tag,()=>'<script type="application/json" id="bp-data">'+data+'</script>');
}
module.exports={compileTree,refreshTree,repo};
