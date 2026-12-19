"use strict";
const assert = require("node:assert/strict");

function compileAffixes(bases, mods, classIndex) {
  const pool = Object.values(mods).filter(mod => mod.domain === "item" &&
    ["prefix", "suffix"].includes(mod.generation_type) && !mod.is_essence_only && mod.text &&
    mod.spawn_weights.some(entry => entry.weight > 0));
  const profiles = [];
  const profileIds = new Map();
  const byBase = Object.create(null);
  const byTags = new Map();
  const rules = pool.map(mod => [
    mod.name, mod.generation_type === "prefix" ? "P" : "S",
    mod.text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key, label) => label || key)
  ]);
  for (const base of Object.values(bases)) {
    if (!classIndex.has(base.item_class) || base.release_state !== "released") continue;
    const signature = base.tags.join(",");
    if (!byTags.has(signature)) {
      const groups = new Map();
      pool.forEach((mod, index) => {
        const spawn = mod.spawn_weights.find(entry => base.tags.includes(entry.tag));
        if (!spawn?.weight) return;
        const key = [mod.generation_type, mod.type, ...mod.stats.map(stat => stat.id)].join("|");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(index);
      });
      const profile = [];
      for (const group of groups.values()) {
        group.sort((a, b) => pool[b].required_level - pool[a].required_level);
        const levels = new Set(group.map(i => pool[i].required_level));
        group.forEach((i, rank) => profile.push([i, levels.size === group.length ? rank + 1 : null]));
      }
      const key = JSON.stringify(profile);
      if (!profileIds.has(key)) profileIds.set(key, profiles.push(profile) - 1);
      byTags.set(signature, profileIds.get(key));
    }
    byBase[base.name.toLowerCase()] = byTags.get(signature);
  }
  return { rules, profiles, byBase };
}

function damageModel(gem,details,support){
  const effects=(gem.grants_skills||[]).map(id=>details[id]).filter(Boolean);
  if(support){
    const x=effects[0],g=x?.support_gem;
    return {allow:g?.allowed_types||[],deny:g?.excluded_types||[],only:g?.supports_gems_only,
      rules:Object.values(x?.stat_sets?.[0]?.static?.stat_text||{}).map(t=>t.replace(/\[([^\]]+)\]/g,(_,v)=>v.split("|").pop()))};
  }
  const parts=[];
  for(const x of effects)for(const set of x.stat_sets||[]){
    const tags=x.active_skill?.types||[],stats=set.static?.stats||[],levels={};
    const conversion={};
    for(const s of stats){
      const m=s.id?.match(/^active_skill_base_physical_damage_%_to_convert_to_(cold|fire|lightning|chaos)$/);
      if(m&&s.value>0)conversion[m[1]]=s.value;
    }
    for(const [lv,v] of Object.entries(set.per_level||{})){
      const flat={},dot={};
      stats.forEach((s,i)=>{
        const m=s.id?.match(/^(?:spell_)?(minimum|maximum)_base_(fire|cold|physical|lightning|chaos)_damage$/);
        const n=v.stats?.[i]?.value??s.value;
        const periodic=s.id?.match(/^base_(physical|chaos|fire|cold|lightning)_damage_to_deal_per_minute$/);
        if(periodic&&n>0)dot[periodic[1]]=n/60;
        if(m&&n!=null)(flat[m[2]]??=[0,0])[m[1]==="maximum"?1:0]=n;
      });
      const factor=tags.includes("Attack")?v.damage_multiplier:0;
      if(factor>0||Object.keys(flat).length||Object.keys(dot).length)levels[lv]=[factor||0,Object.keys(flat).length?flat:null,x.per_level?.[lv]?.costs?.Mana,Object.keys(dot).length?dot:null];
    }
    if(Object.keys(levels).length)parts.push({name:set.label?.[0]||x.active_skill?.display_name||set.id,tags,levels,conversion,
      speed:100+(x.static?.attack_speed_multiplier||0),cast:x.cast_time,crit:(set.static?.crit_chance||0)/100});
  }
  const reserve=effects[0],spirit=reserve?.static?.reservations?.spirit||0;
  const reservations=Object.fromEntries(Object.entries(reserve?.per_level||{}).filter(([,v])=>v.reservations?.spirit!=null).map(([k,v])=>[k,v.reservations.spirit]));
  return {spirit,reservations,parts,tags:effects[0]?.active_skill?.types||[]};
}

function gemQuality(gem, details) {
  // RePoE stores normal quality in thousandths per point. Alternate quality
  // is a different game mechanic and must not be added to the normal bonus.
  const unique = new Map();
  for (const id of gem.grants_skills || []) {
    for (const set of details[id]?.stat_sets || []) {
      for (const {stat,stats} of set.static?.quality_stats || []) {
        if (!stats || !Object.values(stats).some(Number.isFinite)) continue;
        const text = (stat || "").replace(/\[([^\[\]]+)\]/g, (_,s)=>s.split("|").pop());
        const row = [text,stats];
        unique.set(JSON.stringify(row),row);
      }
    }
  }
  return [...unique.values()];
}


function compileSockets(skills,bases,details) {
  const gems = new Map();
  const placeholder = /\b(?:DNT|UNUSED)\b|^(?:Removed Skill|Coming Soon)$/i;
  const byName = new Map();
  for (const {active_skill: skill} of Object.values(details)) {
    if (skill?.description && !placeholder.test(skill.description)) byName.set(skill.display_name,skill.description);
  }
  for (const [id, s] of Object.entries(skills)) {
    const name = s.base_item?.display_name;
    if (!name || placeholder.test(name) || s.base_item.release_state !== "released" || gems.has(name)) continue;
    const support = s.gem_type === "support";
    const kind = /Ascendancy/.test(id) ? "Ascendancy Skill" :
      !s.crafting_types?.length ? "Item Skill" :
      s.tags?.includes("persistent") ? s.crafting_types.join(" / ") + " Spirit Skill" :
      s.crafting_types.join(" / ") + " Skill";
    const file = s.icon_dds_file?.startsWith("Art/") ? s.icon_dds_file : bases[id]?.visual_identity?.dds_file;
    const icon = file?.replace(/\.dds$/i,"");
    const descriptions = (s.grants_skills||[]).map(k=>details[k]?.active_skill).filter(Boolean);
    if (placeholder.test(s.support_text||descriptions[0]?.description||"")) continue;
    const text = [s.support_text,descriptions.find(x=>x.display_name===name)?.description,
      byName.get(name),...descriptions.map(x=>x.description)].find(t=>t?.trim()&&!placeholder.test(t))||"";
    const clean = text.replace(/\[([^\[\]]+)\]/g,(_,label)=>label.split("|").pop()).trim();
    const effect=details[s.grants_skills?.[0]];
    const primary=effect?.stat_sets?.[0];
    const levels=primary?.per_level||{};
    const types=effect?.active_skill?.types||[];
    const attack=types.includes("Attack")&&!types.some(t=>["Minion","Totem","Trigger","Triggered","Trap","Mine"].includes(t));
    const info=support||!primary?null:{
      min:Math.max(1,s.crafting_level||1),
      max:Math.max(1,...Object.keys(levels).map(Number)),
      part:primary.label?.[0]||"",
      speed:100+(effect.static?.attack_speed_multiplier||0),
      kinds:types.filter(t=>["Bow","Crossbow","Sword","Spear","Mace","Quarterstaff","Dagger"].includes(t)),
      damage:attack?Object.fromEntries(Object.entries(levels).filter(([,v])=>v.damage_multiplier>0).map(([lv,v])=>[lv,v.damage_multiplier])):{}
    };
    gems.set(name,[name,s.color,support ? "" : kind,icon||"",support ? [] :
      (s.recommended_supports||[]).map(key=>skills[key]?.base_item?.display_name).filter(Boolean),(s.tags||[]).join(" ").replaceAll("_"," "),clean,null,info,damageModel(s,details,support),gemQuality(s,details)]);
  }
  for(const gem of gems.values()) gem[4]=gem[4].filter(n=>gems.has(n));
  return [...gems.values()].sort((a,b)=>a[0].localeCompare(b[0]));
}

function itemGrants(bases,skills){
  const fixed={BucklerImplicitDisplayParry1:"Parry",ShieldImplicitDisplayRaiseShield1:"Raise Shield",SpearImplicitDisplaySpearThrow1:"Spear Throw",SwordImplicitDisplayOffHandParry1:"Parry",TrapImplicitDisplayShrapnelTrap1:"Shrapnel Trap"};
  const rows=[];
  for(const base of Object.values(bases)){
    if(!base.name||base.release_state!=="released")continue;
    const implicit=base.implicits?.find(key=>fixed[key]);
    const name=base.skills_granted?.length===1?skills[base.skills_granted[0]]?.base_item?.display_name:fixed[implicit];
    if(name&&!/DNT|UNUSED/i.test(name))rows.push([base.name.toLowerCase(),name,implicit==="SwordImplicitDisplayOffHandParry1"]);
  }
  return rows.sort((a,b)=>b[0].length-a[0].length);
}

function compileCatalogue({ bases, mods, classNames, skills, details, uniques, augments, version }, previous) {
  const referenceClasses = new Set(["One Hand Axe", "Two Hand Axe", "Claw", "Flail", "FishingRod"]);
  const legacyNames = new Set(previous.rows.filter(row => row[7] === 4).map(row => row[0]));
  const groups = [
    ["weapon", "อาวุธ", ["Bow", "Crossbow", "Dagger", "One Hand Sword", "Two Hand Sword", "One Hand Mace", "Two Hand Mace", "One Hand Axe", "Two Hand Axe", "Flail", "Claw", "Spear", "Warstaff", "TrapTool", "Talisman", "Wand", "Staff", "Sceptre", "FishingRod"]],
    ["offhand", "มือรอง", ["Quiver", "Focus", "Buckler", "CrestShield", "TowerShield", "Targe"]],
    ["armour", "เกราะ", ["Helmet", "Body Armour", "Gloves", "Boots"]],
    ["jewellery", "เครื่องประดับ", ["Amulet", "Ring", "Belt"]],
    ["flask", "Flask / Charm", ["LifeFlask", "ManaFlask", "UtilityFlask"]],
    ["socket", "Jewel / Relic", ["Jewel", "Relic", "SanctumSpecialRelic"]]
  ];
  const displayNames = { Warstaff: "Quarterstaves", UtilityFlask: "Charms", TrapTool: "Traps" };
  const classIndex = new Map();
  const classes = [];
  for (const [group, , keys] of groups) {
    for (const key of keys) {
      const name = displayNames[key] || classNames[key]?.name;
      assert.ok(name, "Missing RePoE class " + key);
      classIndex.set(key, classes.length);
      classes.push([name, group, referenceClasses.has(key)]);
    }
  }
  const num = value => Number(value.toFixed(2));
  const range = (min, max) => min === max ? String(min) : min + "–" + max;
  const gameText = text => text.replace(/\[([^|\[\]]+)(?:\|([^\[\]]+))?\]/g, (_, key, label) => label || key);
  const gemName = id => skills[id]?.base_item?.display_name || bases[id]?.name ||
    skills[id.replace("/Gems/", "/Gem/")]?.base_item?.display_name ||
    bases[id.replace("/Gems/", "/Gem/")]?.name;
  function baseDetails(item) {
    const p = item.properties;
    const hints = [];
    const buffs = [];
    const implicitStats = item.implicits.flatMap(id => mods[id]?.stats || []);
    const converted = implicitStats.find(stat => /hidden_%_base_damage_is_/.test(stat.id) && stat.min > 0);
    if (p.physical_damage_min != null && p.physical_damage_max != null) {
      const damage = converted ? "Base Damage" : "Physical";
      hints.push(damage + " " + range(p.physical_damage_min, p.physical_damage_max));
    }
    if (p.attack_time > 0) {
      hints.push(num(1000 / p.attack_time) + " APS");
      if (p.physical_damage_min != null && !converted && item.item_class !== "TrapTool") {
        hints.push(num((p.physical_damage_min + p.physical_damage_max) * 500 / p.attack_time) + " base pDPS");
      }
    }
    if (p.critical_strike_chance > 0) hints.push(num(p.critical_strike_chance / 100) + "% Crit");
    for (const [key, name] of [["armour", "Armour"], ["evasion", "Evasion"], ["energy_shield", "ES"], ["ward", "Ward"]]) {
      if (p[key]) hints.push(name + " " + range(p[key].min, p[key].max));
    }
    if (p.block) hints.push(p.block + "% Block");
    if (p.life_per_use) hints.push("Life +" + p.life_per_use);
    if (p.mana_per_use) hints.push("Mana +" + p.mana_per_use);
    if (p.charges_max && p.charges_per_use) hints.push(p.charges_per_use + "/" + p.charges_max + " Charges");
    if (p.duration && (p.life_per_use || p.mana_per_use || item.item_class === "UtilityFlask")) hints.push(num(p.duration / 10) + " s");
    if (item.item_class === "Relic" || item.item_class === "SanctumSpecialRelic") {
      hints.push(item.inventory_width + "×" + item.inventory_height + " ช่อง");
    }
    for (const id of item.implicits) {
      const mod = mods[id];
      if (mod?.text) buffs.push(gameText(mod.text));
      if (id === "TrapImplicitDisplayShrapnelTrap1") buffs.push("Grants Shrapnel Trap");
      for (const gem of mod?.grants_skill_gems || []) {
        const name = typeof gem === "string" ? gemName(gem) : null;
        if (name) buffs.push("Grants " + name);
      }
    }
    for (const id of item.skills_granted || []) {
      const skill = gemName(id);
      if (skill) buffs.push("Grants " + skill);
    }
    if (converted) buffs.push(converted.min + "% Base Damage as " + converted.id.split("_").at(-1).replace(/^./, c => c.toUpperCase()));
    if (item.item_class === "Sceptre") hints.push("100 Spirit");
    if (item.item_class === "Targe" && !buffs.some(buff => buff.includes("Parry"))) buffs.push("Grants Parry");
    if (item.item_class === "SanctumSpecialRelic") {
      const type = item.tags.find(tag => /^(str|dex|int)_special_relic$/.test(tag));
      if (type) hints.push(type.slice(0, 3).toUpperCase());
    }
    return [hints.join(" · "), [...new Set(buffs)].join("\n")];
  }
  const rows = [];
  for (const [id, item] of Object.entries(bases)) {
    if (!classIndex.has(item.item_class) || !["released", "unique_only"].includes(item.release_state)) continue;
    const req = item.requirements;
    const flag = referenceClasses.has(item.item_class) ? 3 : legacyNames.has(item.name) ? 4 :
      item.release_state === "unique_only" ? 2 : item.tags.includes("runeforged") ? 1 : 0;
    const detail = baseDetails(item);
    rows.push([
      item.name, classIndex.get(item.item_class), req?.level ?? null, item.drop_level,
      [req?.strength ? req.strength + " STR" : "", req?.dexterity ? req.dexterity + " DEX" : "", req?.intelligence ? req.intelligence + " INT" : ""].filter(Boolean).join(" · "),
      detail[0], detail[1], flag
    ]);
    assert.ok(item.name && Number.isInteger(item.drop_level), id);
  }
  for (const [i, group] of classes.entries()) {
    assert.ok(rows.some(row => row[1] === i), "Missing item class " + group[0]);
  }
  assert.ok(rows.length >= previous.rows.length * .75, "Source returned an incomplete catalogue.");
  const art = Object.create(null);
  for (const item of [...Object.values(bases), ...Object.values(uniques)]) {
    if (!classIndex.has(item.item_class) || item.is_alternate_art || !item.name) continue;
    if (item.release_state && !["released", "unique_only"].includes(item.release_state)) continue;
    const path = item.visual_identity?.dds_file;
    if (path?.startsWith("Art/2DItems/") && /\.dds$/i.test(path)) {
      art[item.name] = path.slice("Art/2DItems/".length, -4);
    }
  }
  assert.ok(art["Recurve Bow"] && art.Astramentis, "Missing item artwork");
  const affixes = compileAffixes(bases, mods, classIndex);
  const runes = [];
  for (const [id, augment] of Object.entries(augments)) {
    const base = bases[id];
    const path = base?.visual_identity?.dds_file;
    if (base?.release_state !== "released" || !path?.startsWith("Art/2DItems/")) continue;
    const effects = Object.values(augment.categories).flatMap(category => category.stat_text || [])
      .map(text => text.replace(/\[([^\]|]+)(?:\|([^\]]+))?\]/g, (_, key, label) => label || key).toLowerCase());
    runes.push([base.name, path.slice("Art/2DItems/".length, -4), effects]);
  }
  assert.ok(runes.some(([name]) => name === "Desert Rune"), "Missing rune data");
  return { version, gemThai:previous.gemThai, itemGrants:itemGrants(bases,skills), sockets: compileSockets(skills,bases,details), groups: groups.map(([key, label]) => [key, label]), classes, rows, art, affixes, runes };
}

module.exports = { compileCatalogue, compileSockets, itemGrants, gemQuality };
